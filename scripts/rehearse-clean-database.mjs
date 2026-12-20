// Run only against the isolated PostgreSQL service created for this CI job.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { requireEmpty, verifyCleanDatabase } from "./clean-database.mjs";

const host = "127.0.0.1";
const port = Number(process.env.CI_POSTGRES_PORT ?? 5432);
const owner = "ci_test_user";
const admin = new pg.Client({
  host,
  port,
  user: owner,
  password: "ci_test_password",
  database: "olympiad_trainer_ci",
});
const env = {
  PATH: process.env.PATH,
  DATABASE_MIGRATION_URL: `postgresql://ci_test_user:ci_test_password@${host}:${port}/ot_learning`,
  DATABASE_URL: `postgresql://ot_learning_runtime:ci_fixture@${host}:${port}/ot_learning`,
  MIGRATION_TARGET: "local",
  MIGRATION_PHASE: "contract",
  RELEASE_OLD_WRITERS_RETIRED: "confirmed",
};
const initialize = () =>
  spawnSync(process.execPath, ["scripts/migrate-db.mjs", "--clean-init"], {
    env,
  }).status;
await admin.connect();
try {
  await admin.query("CREATE DATABASE ot_learning");
} finally {
  await admin.end();
}
const db = new pg.Client({ connectionString: env.DATABASE_MIGRATION_URL });
const runtime = new pg.Client({ connectionString: env.DATABASE_URL });
try {
  await db.connect();
  await db.query("CREATE SCHEMA prior");
  assert.equal(initialize(), 1);
  await db.query("DROP SCHEMA prior");
  await db.query("CREATE TYPE public.prior AS ENUM ('fixture')");
  assert.equal(initialize(), 1);
  await db.query("DROP TYPE public.prior");
  await db.query("ALTER DEFAULT PRIVILEGES GRANT SELECT ON TABLES TO PUBLIC");
  await assert.rejects(requireEmpty(db, { neon: true }), /empty target/);
  await db.query(
    "ALTER DEFAULT PRIVILEGES REVOKE SELECT ON TABLES FROM PUBLIC",
  );
  await db.query("CREATE ROLE cloud_admin; CREATE ROLE neon_superuser");
  await db.query(`ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin IN SCHEMA public
    GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, MAINTAIN ON TABLES TO neon_superuser WITH GRANT OPTION;
    ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin IN SCHEMA public
    GRANT SELECT, UPDATE, USAGE ON SEQUENCES TO neon_superuser WITH GRANT OPTION`);
  await requireEmpty(db, { neon: true });
  await assert.rejects(requireEmpty(db), /empty target/);
  await db.query("CREATE TYPE public.prior AS ENUM ('fixture')");
  await assert.rejects(requireEmpty(db, { neon: true }), /empty target/);
  await db.query("DROP TYPE public.prior");
  await db.query(`ALTER DEFAULT PRIVILEGES FOR ROLE cloud_admin IN SCHEMA public
    GRANT TRIGGER ON TABLES TO neon_superuser`);
  await assert.rejects(requireEmpty(db, { neon: true }), /empty target/);
  await db.query(
    "DROP OWNED BY cloud_admin; DROP ROLE cloud_admin, neon_superuser",
  );
  assert.equal(initialize(), 0);
  assert.equal(initialize(), 1);
  await db.query("ALTER ROLE ot_learning_runtime LOGIN PASSWORD 'ci_fixture'");
  await verifyCleanDatabase(env);
  await db.query("CREATE SCHEMA unrelated");
  await assert.rejects(verifyCleanDatabase(env), /Unsafe role/);
  await db.query("DROP SCHEMA unrelated");
  await runtime.connect();
  await runtime.query("BEGIN");
  const learner = randomUUID();
  const session = randomUUID();
  await runtime.query(
    `INSERT INTO learners(id, anonymous_token_hash, guarantee_evidence,
    impossibility_evidence, browser_credential_expires_at)
    VALUES($1, $2, '{}', '{}', now() + interval '1 day')`,
    [learner, randomUUID()],
  );
  await runtime.query("SELECT id FROM learners WHERE id=$1 FOR UPDATE", [
    learner,
  ]);
  await runtime.query("SELECT set_config('ot.finish_protocol', '1', true)");
  await runtime.query(
    "INSERT INTO practice_finish_receipts(learner_id, session_id, contribution_hash) VALUES($1,$2,$3)",
    [learner, session, "a".repeat(64)],
  );
  await runtime.query("COMMIT");
  await verifyCleanDatabase({ ...env, RELEASE_SMOKE_SESSION_ID: session });
  await assert.rejects(
    verifyCleanDatabase({ ...env, RELEASE_SMOKE_SESSION_ID: randomUUID() }),
    /synthetic Finish/,
  );
  await runtime.query("BEGIN");
  await assert.rejects(runtime.query("SELECT name FROM schema_migrations"), {
    code: "42501",
  });
  await runtime.query("ROLLBACK");
  await db.query("GRANT DELETE ON learners TO ot_learning_runtime");
  await assert.rejects(verifyCleanDatabase(env), /privileges mismatch/);
  await db.query("REVOKE DELETE ON learners FROM ot_learning_runtime");
  await verifyCleanDatabase(env);
  console.log(
    "Clean initialization, repeat refusal, synthetic writes and runtime restrictions passed",
  );
} finally {
  await Promise.all([db.end(), runtime.end()]);
}
