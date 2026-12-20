import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import pg from "pg";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { migrationTarget } from "./migration-target.mjs";

import { cleanTarget, grantRuntime, requireEmpty } from "./clean-database.mjs";

const clean = process.argv.includes("--clean-init");
const { connectionString, target } = migrationTarget(process.env, {
  requireReleaseGate: true,
});
const client = new pg.Client({
  connectionString: clean ? cleanTarget(process.env) : connectionString,
});
const plan = JSON.parse(
  await readFile(resolve("db/migration-plan.json"), "utf8"),
);
await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SET LOCAL lock_timeout = '5s'");
  await client.query("SET LOCAL statement_timeout = '120s'");
  const {
    rows: [timeouts],
  } = await client.query(`SELECT
    current_setting('lock_timeout')::interval = interval '5 seconds' AS lock_ok,
    current_setting('statement_timeout')::interval = interval '120 seconds' AS statement_ok`);
  if (!timeouts.lock_ok || !timeouts.statement_ok)
    throw new Error("Migration transaction timeouts could not be verified.");
  await client.query("SELECT pg_advisory_xact_lock(24199601)");
  if (clean) await requireEmpty(client, { neon: target === "production" });
  await client.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)",
  );
  if (
    !clean &&
    process.env.MIGRATION_PHASE !== "contract" &&
    (target === "production" ||
      (target === "local" && process.env.RELEASE_MIGRATIONS))
  ) {
    const { before, pending } =
      JSON.parse(process.env.RELEASE_MIGRATIONS ?? "null") ?? {};
    assert(
      Array.isArray(before) && Array.isArray(pending) && pending.length > 0,
    );
    if (target === "production") {
      assert.equal(
        (
          await client.query(
            "SELECT current_user = 'ot_learning_owner' AND session_user = current_user AS ok",
          )
        ).rows[0].ok,
        true,
      );
    }
    const ledger = async () =>
      (
        await client.query(
          "SELECT name FROM public.schema_migrations ORDER BY name",
        )
      ).rows.map(({ name }) => name);
    assert.deepEqual(await ledger(), before);
    assert.deepEqual(
      plan.base.filter((name) => !before.includes(name)),
      pending.map(({ name }) => name),
    );
    for (const { name, digest } of pending) {
      assert.match(name, /^\d{4}_[a-z0-9_]+\.sql$/);
      const sql = await readFile(resolve("db/migrations", name), "utf8");
      assert.equal(createHash("sha256").update(sql).digest("hex"), digest);
      await client.query(sql);
      if (name === "0030_finish_writer_compatibility.sql") {
        const result = await client.query(
          "UPDATE public.practice_finish_policy SET paused = true WHERE singleton AND revision = 0 AND active_protocol = 1",
        );
        assert.equal(result.rowCount, 1);
      }
      await client.query(
        "INSERT INTO public.schema_migrations (name) VALUES ($1)",
        [name],
      );
    }
    assert.deepEqual(
      await ledger(),
      [...before, ...pending.map(({ name }) => name)].sort(),
    );
  } else {
    await migrateHistory();
  }
  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  await client.end();
}

async function migrateHistory() {
  const superseded = await client.query(
    "SELECT 1 FROM schema_migrations WHERE name = '0014_adaptive_finish_problem_identity.sql'",
  );
  if (superseded.rowCount)
    throw new Error(
      "Receipt-based 0014 was already applied; a forward migration is required.",
    );
  const receiptColumn = await client.query(
    "SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'practice_finish_receipts' AND column_name = 'adaptive_problem_id'",
  );
  if (receiptColumn.rowCount)
    throw new Error(
      "Receipt-based adaptive identity exists without the 0014 marker; inspect schema and use a forward migration.",
    );
  for (const name of plan.base) {
    const prior = await client.query(
      "SELECT 1 FROM schema_migrations WHERE name = $1",
      [name],
    );
    if (prior.rowCount === 0) {
      const sql = await readFile(resolve("db/migrations", name), "utf8");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
        name,
      ]);
    }
  }
  const applied = async (name) =>
    (
      await client.query("SELECT 1 FROM schema_migrations WHERE name = $1", [
        name,
      ])
    ).rowCount > 0;
  const contracted = await applied("0014_adaptive_target_usage.sql");
  const legacyExpanded = await applied("0015_adaptive_compat_expand.sql");
  const correctedExpanded = await applied(plan.expansion[0]);
  const expanded = legacyExpanded || correctedExpanded;
  const captured = await applied("0016_adaptive_compat_capture.sql");
  const fullyContracted = await applied("0017_adaptive_compat_contract.sql");
  const shape = (
    await client.query(`SELECT
    to_regclass('practice_adaptive_target_usage') IS NOT NULL AS ledger,
    (SELECT count(*)::integer FROM information_schema.columns
     WHERE table_schema=current_schema() AND table_name='learners'
       AND column_name IN ('brothers_ages_attempted','brothers_ages_solution_exposed',
         'parrots_attempted','parrots_solution_exposed','pages_attempted',
         'pages_solution_exposed')) AS flags`)
  ).rows[0];
  if ((contracted && expanded) || (legacyExpanded && correctedExpanded))
    throw new Error("Both adaptive schema histories are marked applied.");
  if (contracted && (!shape.ledger || shape.flags !== 0))
    throw new Error("Applied 0014 does not have its contracted schema.");
  if (expanded && (!shape.ledger || shape.flags !== (fullyContracted ? 0 : 6)))
    throw new Error(
      "Applied additive expansion does not have its expected schema.",
    );
  if (fullyContracted && !captured)
    throw new Error("Contract marker exists without capture migration.");
  if (!contracted && !expanded) {
    if (shape.ledger || shape.flags !== 6)
      throw new Error("0013 schema is not eligible for additive expansion.");
    const name = plan.expansion[0];
    await client.query(await readFile(resolve("db/migrations", name), "utf8"));
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
      name,
    ]);
  }
  if (!captured) {
    const name = "0016_adaptive_compat_capture.sql";
    await client.query(await readFile(resolve("db/migrations", name), "utf8"));
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
      name,
    ]);
  }
  // Applied migrations stay immutable; repair only the still-installed bridge.
  if (!fullyContracted && !(await applied(plan.expansion[2]))) {
    const name = plan.expansion[2];
    await client.query(await readFile(resolve("db/migrations", name), "utf8"));
    await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
      name,
    ]);
  }
  if (process.env.MIGRATION_PHASE === "contract") {
    if (process.env.RELEASE_OLD_WRITERS_RETIRED !== "confirmed")
      throw new Error(
        "Contract requires explicit old-writer retirement confirmation.",
      );
    if (!fullyContracted) {
      const name = "0017_adaptive_compat_contract.sql";
      await client.query(
        await readFile(resolve("db/migrations", name), "utf8"),
      );
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
        name,
      ]);
    }
  } else if (
    process.env.MIGRATION_PHASE !== undefined &&
    process.env.MIGRATION_PHASE !== "expand"
  ) {
    throw new Error("MIGRATION_PHASE must be expand or contract.");
  }
  if (clean) await grantRuntime(client);
}
