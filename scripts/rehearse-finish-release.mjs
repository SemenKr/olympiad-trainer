import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import pg from "pg";
import { runtimeGrants } from "./clean-database.mjs";

const root = process.cwd();
const fixture =
  "src/modules/practice/server/finish-release.integration.test.ts";
const tmp = mkdtempSync(resolve(tmpdir(), "ot-finish-rehearsal-"));
const url = new URL(process.env.DATABASE_TEST_URL);
assert(
  ["127.0.0.1", "localhost"].includes(url.hostname) && !url.search && !url.hash,
);
const suffix = randomUUID().replaceAll("-", "");
const name = `finish_release_${suffix}`;
const role = `runtime_${suffix}`;
const admin = new pg.Client({ connectionString: url.href });
const database = new URL(url);
database.pathname = "/" + name;
const runtime = new URL(database);
runtime.username = role;
runtime.password = suffix;

const env = {
  PATH: process.env.PATH,
  DATABASE_URL: runtime.href,
  DATABASE_MIGRATION_URL: database.href,
  FINISH_RELEASE_OWNER: database.href,
  FINISH_RELEASE_LEARNER: randomUUID(),
};
const execute = (cwd, cmd, args, extra = {}) =>
  execFileSync(cmd, args, {
    cwd,
    env: { ...env, ...extra },
    timeout: 120_000,
    stdio: "inherit",
  });
function checkout(label, revision) {
  const cwd = resolve(tmp, label);
  mkdirSync(cwd);
  if (revision) {
    const archive = resolve(tmp, `${label}.tar`);
    execute(root, "git", ["archive", "-o", archive, revision]);
    execute(root, "tar", ["-xf", archive, "-C", cwd]);
  } else {
    for (const name of [
      "src",
      "db",
      "package.json",
      "tsconfig.json",
      "vitest.config.mjs",
      "vitest.integration.config.mjs",
    ])
      cpSync(resolve(root, name), resolve(cwd, name), { recursive: true });
  }
  symlinkSync(
    resolve(root, "node_modules"),
    resolve(cwd, "node_modules"),
    "dir",
  );
  copyFileSync(
    resolve(root, "scripts/fixtures/finish-release.integration.ts.txt"),
    resolve(cwd, fixture),
  );
  return cwd;
}
const test = (cwd, mode) =>
  execute(
    cwd,
    process.execPath,
    [
      resolve(root, "node_modules/vitest/vitest.mjs"),
      "run",
      "--config",
      "vitest.integration.config.mjs",
      fixture,
    ],
    { FINISH_RELEASE_REHEARSAL: mode, DATABASE_TEST_URL: database.href },
  );

let connected = false;
try {
  const p2 = checkout("p2", "d4649e0e73789930360649abca5d2531a8703254");
  const xp = checkout("xp", "afce3ea955a12b56d4782e2a833c250b4a6b55c3");
  const current = checkout("current");
  await admin.connect();
  connected = true;
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.query(`CREATE ROLE ${role} LOGIN PASSWORD '${suffix}'`);
  const owner = new pg.Client({ connectionString: database.href });
  await owner.connect();
  try {
    execute(p2, process.execPath, ["scripts/migrate-db.mjs"]);
    for (const [table, privileges] of Object.entries(runtimeGrants)) {
      if (privileges)
        await owner.query(
          `GRANT ${privileges.replaceAll(" ", ", ")} ON public.${table} TO ${role}`,
        );
    }
    test(p2, "seed");
    execute(xp, process.execPath, ["scripts/migrate-db.mjs"]);
    const before = (
      await owner.query("SELECT name FROM schema_migrations ORDER BY name")
    ).rows.map((row) => row.name);
    const sql = "0030_finish_writer_compatibility.sql";
    const digest = createHash("sha256")
      .update(readFileSync(resolve(root, "db/migrations", sql)))
      .digest("hex");
    const migrate = (checksum) =>
      execute(root, process.execPath, ["scripts/migrate-db.mjs"], {
        RELEASE_MIGRATIONS: JSON.stringify({
          before,
          pending: [{ name: sql, digest: checksum }],
        }),
      });
    // A different approved digest or a conflicting legacy transaction must
    // leave the ledger and compatibility schema untouched.
    const rejectMigration = (checksum) => {
      assert.throws(
        () =>
          execFileSync(process.execPath, ["scripts/migrate-db.mjs"], {
            cwd: root,
            env: {
              ...env,
              RELEASE_MIGRATIONS: JSON.stringify({
                before,
                pending: [{ name: sql, digest: checksum }],
              }),
            },
            stdio: "pipe",
            timeout: 15_000,
          }),
        (error) => error.status === 1,
      );
    };
    rejectMigration("0".repeat(64));
    await owner.query("BEGIN");
    try {
      await owner.query(
        "LOCK TABLE practice_finish_receipts IN ROW EXCLUSIVE MODE",
      );
      rejectMigration(digest);
    } finally {
      await owner.query("ROLLBACK");
    }
    assert.deepEqual(
      (
        await owner.query(
          "SELECT to_regclass('public.practice_finish_policy') AS policy",
        )
      ).rows,
      [{ policy: null }],
    );
    migrate(digest);
    assert.deepEqual(
      (
        await owner.query(
          "SELECT active_protocol, paused, revision FROM practice_finish_policy",
        )
      ).rows,
      [{ active_protocol: 1, paused: true, revision: 0 }],
    );
    test(p2, "legacy");
    test(xp, "legacy");
    test(current, "activate");
    execute(
      current,
      process.execPath,
      [
        resolve(root, "node_modules/vitest/vitest.mjs"),
        "run",
        "--config",
        "vitest.integration.config.mjs",
        "practice-finish-reliability.integration.test.ts",
      ],
      { FINISH_RELEASE_REHEARSAL: "browser", DATABASE_TEST_URL: runtime.href },
    );

    test(p2, "legacy");
    test(xp, "legacy");
    console.log(
      "Archived P2 and XP writer rejection, exact replay, activation ordering and connection reset passed",
    );
  } finally {
    await owner.end();
  }
} finally {
  try {
    if (connected) {
      await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.query(`DROP ROLE IF EXISTS ${role}`);
    }
  } finally {
    await admin.end();
    rmSync(tmp, { recursive: true, force: true });
  }
}
