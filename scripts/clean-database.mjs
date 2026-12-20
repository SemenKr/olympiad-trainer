import { readFile } from "node:fs/promises";
import pg from "pg";
import { migrationTarget } from "./migration-target.mjs";

const role = "ot_learning_runtime";
const database = "ot_learning";
export const runtimeGrants = {
  practice_finish_policy: "",
  learners: "SELECT INSERT UPDATE",
  practice_finish_receipts: "SELECT INSERT",
  practice_selected_receipts: "SELECT INSERT",
  practice_completed_episodes: "SELECT INSERT DELETE",
  practice_adaptive_target_usage: "SELECT INSERT",
  practice_journey_awards: "SELECT INSERT",
  practice_review_assignments: "SELECT INSERT",
  practice_russian_plans: "SELECT INSERT UPDATE DELETE",
  simulation_attempts: "SELECT INSERT UPDATE",
  knowledge_support_attempts: "SELECT INSERT UPDATE",
  learner_credential_changes: "SELECT INSERT UPDATE DELETE",
  identity_rate_limit_buckets: "SELECT INSERT UPDATE DELETE",
  schema_migrations: "",
};

export function cleanTarget(env, runtime = false) {
  const { target, connectionString } = migrationTarget(env, {
    requireReleaseGate: true,
  });
  const owner = new URL(connectionString);
  const url = runtime ? new URL(env.DATABASE_URL) : owner;
  const production = target === "production";
  const host = owner.hostname;
  if (
    !["local", "production"].includes(target) ||
    env.MIGRATION_PHASE !== "contract" ||
    !env.DATABASE_MIGRATION_URL ||
    !owner.username ||
    owner.username === role ||
    (runtime && url.username !== role) ||
    !["postgresql:", "postgres:"].includes(url.protocol) ||
    url.pathname !== "/" + database ||
    owner.pathname !== "/" + database ||
    url.port !== owner.port ||
    (url.hostname !== host &&
      !(production && url.hostname === host.replace(".", "-pooler."))) ||
    url.hash ||
    [...url.searchParams.keys()].some(
      (key) => !["sslmode", "channel_binding"].includes(key),
    ) ||
    (production &&
      (!/^ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech$/.test(host) ||
        host.startsWith("ep-green-breeze-b83kwqyf.") ||
        (url.port && url.port !== "5432") ||
        !url.password ||
        url.searchParams.getAll("sslmode").length !== 1 ||
        url.searchParams.get("sslmode") !== "verify-full"))
  )
    throw new Error("Invalid clean database target");
  return url.href;
}

const onlyPublicSchema = `NOT EXISTS (
  SELECT FROM pg_namespace WHERE nspname NOT IN ('information_schema','public')
    AND nspname !~ '^pg_'
)`;

export async function requireEmpty(client, { neon = false } = {}) {
  const {
    rows: [state],
  } = await client.query(
    `
    SELECT current_database() = 'ot_learning' AND current_schema() = 'public'
      AND current_user = session_user
      AND EXISTS (SELECT FROM pg_database WHERE datname=current_database()
        AND datdba=current_user::regrole)
      AND ${onlyPublicSchema}
      AND NOT EXISTS (SELECT FROM pg_default_acl
        WHERE defaclrole=current_user::regrole AND defaclnamespace=0)
      AND NOT EXISTS (
        SELECT FROM pg_depend d
        LEFT JOIN pg_default_acl a ON d.classid='pg_default_acl'::regclass AND a.oid=d.objid
        WHERE d.refclassid='pg_namespace'::regclass AND d.refobjid='public'::regnamespace
          AND NOT COALESCE(
            $1::boolean AND d.deptype='a' AND a.defaclnamespace='public'::regnamespace
            AND a.defaclrole::regrole::text='cloud_admin'
            AND ((a.defaclobjtype='S' AND a.defaclacl::text='{neon_superuser=r*w*U*/cloud_admin}')
              OR (a.defaclobjtype='r' AND a.defaclacl::text='{neon_superuser=a*r*w*d*D*m*/cloud_admin}')), false))
      AND NOT EXISTS (SELECT FROM pg_extension WHERE extname <> 'plpgsql')
      AND NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ot_learning_runtime')
      AS empty`,
    [neon],
  );
  if (!state.empty)
    throw new Error(
      "Clean initialization requires an empty target and unused role",
    );
}

export async function grantRuntime(client) {
  await client.query(`CREATE ROLE ot_learning_runtime NOLOGIN NOINHERIT`);
  await client.query(`REVOKE ALL ON DATABASE ot_learning FROM PUBLIC;
    REVOKE ALL ON SCHEMA public FROM PUBLIC;
    GRANT CONNECT ON DATABASE ot_learning TO ot_learning_runtime;
    GRANT USAGE ON SCHEMA public TO ot_learning_runtime`);
  for (const [table, privileges] of Object.entries(runtimeGrants)) {
    if (privileges)
      await client.query(
        `GRANT ${privileges.replaceAll(" ", ", ")} ON public.${table} TO ot_learning_runtime`,
      );
  }
}

export async function verifyCleanDatabase(env) {
  const plan = JSON.parse(
    await readFile(
      new URL("../db/migration-plan.json", import.meta.url),
      "utf8",
    ),
  );
  const expected = [...plan.base, ...plan.expansion, plan.contract].sort();
  const owner = new pg.Client({
    connectionString: cleanTarget(env),
    connectionTimeoutMillis: 10000,
  });
  const runtime = new pg.Client({
    connectionString: cleanTarget(env, true),
    connectionTimeoutMillis: 10000,
  });
  try {
    for (const client of [owner, runtime]) {
      await client.connect();
      await client.query("BEGIN READ ONLY");
      await client.query("SET LOCAL statement_timeout = '10s'");
    }
    const ledger = await owner.query(
      "SELECT name FROM public.schema_migrations",
    );
    if (
      JSON.stringify(ledger.rows.map((row) => row.name).sort()) !==
      JSON.stringify(expected)
    )
      throw new Error("Migration ledger mismatch");
    const {
      rows: [state],
    } = await runtime.query(`
      SELECT current_user = 'ot_learning_runtime' AND session_user = current_user
        AND current_database() = 'ot_learning' AND current_schema() = 'public'
        AND ${onlyPublicSchema}
        AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
        AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member = r.oid)
        AND NOT EXISTS (SELECT FROM pg_class c WHERE relnamespace='public'::regnamespace
          AND relkind IN ('r','p') AND (has_table_privilege(c.oid, 'MAINTAIN')
            OR EXISTS (SELECT FROM pg_attribute a WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped AND a.attacl IS NOT NULL)))
        AND NOT has_database_privilege(current_database(), 'CREATE,TEMP')
        AND NOT has_schema_privilege('public','CREATE')
        AND NOT EXISTS (SELECT FROM pg_attribute WHERE attrelid='public.learners'::regclass
          AND attname IN ('brothers_ages_attempted','brothers_ages_solution_exposed',
            'parrots_attempted','parrots_solution_exposed','pages_attempted','pages_solution_exposed') AND NOT attisdropped)
        AS valid FROM pg_roles r WHERE rolname=current_user`);
    if (!state?.valid) throw new Error("Unsafe role or incomplete contract");
    const permissions = await runtime.query(`
      SELECT relname, privilege, has_table_privilege(c.oid, privilege) AS allowed
      FROM pg_class c CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) AS privilege
      WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p')`);
    if (
      permissions.rows.length !== Object.keys(runtimeGrants).length * 7 ||
      permissions.rows.some(
        ({ relname, privilege, allowed }) =>
          !Object.hasOwn(runtimeGrants, relname) ||
          allowed !== runtimeGrants[relname].split(" ").includes(privilege),
      )
    )
      throw new Error("Runtime privileges mismatch");
    await runtime.query(
      "SELECT grade, subject, course_plan FROM practice_finish_receipts LIMIT 0",
    );
    await runtime.query(
      "SELECT grade, subject FROM practice_completed_episodes LIMIT 0",
    );
    if (env.RELEASE_SMOKE_SESSION_ID !== undefined) {
      const result = await runtime.query(
        "SELECT 1 FROM public.practice_finish_receipts WHERE session_id = $1::uuid",
        [env.RELEASE_SMOKE_SESSION_ID],
      );
      if (result.rowCount !== 1)
        throw new Error("Expected one synthetic Finish receipt");
    }
    return expected.length;
  } finally {
    await Promise.all([runtime.end(), owner.end()]);
  }
}
