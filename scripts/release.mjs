import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkServerIdentity } from "node:tls";
import pg from "pg";
import { runtimeGrants } from "./clean-database.mjs";

const repo = "SemenKr/olympiad-trainer";
const team = "team_7Ch25B92YNT32llUPhWRM6KQ";
const githubRepositoryId = 1371753735;
const project = "prj_QTpMXQXHEPz5a5fLlJ9stBqSRTbb";
const canonical = "olympiad-trainer-v1.vercel.app";
const neonProject = "cold-term-51552787";
const primary = "br-orange-hat-avwbh983";
const host = "ep-winter-meadow-avbe2kcf.c-11.us-east-1.aws.neon.tech";
const bootstrap = "0030_finish_writer_compatibility.sql";
const tables = [
  "practice_finish_receipts",
  "practice_journey_awards",
  "practice_selected_receipts",
];
const sha = /^[a-f0-9]{40}$/;
const migration = /^\d{4}_[a-z0-9_]+\.sql$/;
const digest = (value) => createHash("sha256").update(value).digest("hex");
const sorted = (values) => [...values].sort();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
class ReleaseRefusal extends Error {}
function requireRelease(condition, message) {
  if (!condition) throw new ReleaseRefusal(message);
}
let stage = "arguments";
const root = fileURLToPath(new URL("..", import.meta.url));
const git = (...args) => command("git", args, { cwd: root }).trim();
const blob = (revision, path) =>
  command("git", ["show", `${revision}:${path}`], { cwd: root });
function command(name, args, options = {}) {
  return execFileSync(name, args, {
    timeout: 45_000,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    ...options,
  });
}
async function api(origin, path, token, method = "GET", body) {
  requireRelease(token, "Operator token missing");
  const response = await fetch(origin + path, {
    method,
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  requireRelease(response.ok, "Provider request failed");
  return response.json();
}
const github = (path, method, body) =>
  api(
    "https://api.github.com",
    `/repos/${repo}${path}`,
    process.env.GH_TOKEN,
    method,
    body,
  );
const vercel = async (path) =>
  JSON.parse(command("vercel", ["api", path, "--scope", "semenkrs-projects"]));
const deployment = (id) =>
  vercel(`/v13/deployments/${encodeURIComponent(id)}?withGitRepoInfo=true`);
const neon = (path) =>
  JSON.parse(command("neon", ["api", `/projects/${neonProject}${path}`]));
const commitOf = (d) => d.gitSource?.sha;
const validDeployment = (d) =>
  d.projectId === project &&
  d.ownerId === team &&
  d.target === "production" &&
  d.readyState === "READY" &&
  d.source === "git" &&
  d.gitSource?.type === "github" &&
  d.gitSource.repoId === githubRepositoryId &&
  d.gitSource.ref === "main" &&
  sha.test(d.gitSource.sha);
const save = (path, value) => {
  writeFileSync(`${path}.tmp`, JSON.stringify(value, null, 2) + "\n", {
    mode: 0o600,
  });
  renameSync(`${path}.tmp`, path);
};
async function requireProtectedMain() {
  const protection = await github("/branches/main/protection");
  const checks = protection.required_status_checks;
  requireRelease(
    protection.enforce_admins?.enabled === true &&
      protection.required_pull_request_reviews &&
      checks?.strict === true &&
      checks.checks?.some(
        ({ context, app_id }) => context === "quality" && app_id === 15368,
      ),
    "Main requires an up-to-date PR and GitHub Actions quality for admins too",
  );
}
async function githubGate(number, head, base) {
  const [pr, main, runs] = await Promise.all([
    github(`/pulls/${number}`),
    github("/git/ref/heads/main"),
    github(
      `/actions/workflows/ci.yml/runs?head_sha=${head}&event=pull_request&per_page=20`,
    ),
  ]);
  requireRelease(
    pr.head.sha === head &&
      pr.base.ref === "main" &&
      pr.base.repo.full_name === repo,
    "PR changed",
  );
  const run = runs.workflow_runs[0];
  requireRelease(
    run?.head_sha === head && run.conclusion === "success",
    "Latest PR CI must pass",
  );
  const jobs = await github(
    `/actions/runs/${run.id}/attempts/${run.run_attempt}/jobs`,
  );
  requireRelease(
    jobs.jobs.some(
      (job) =>
        job.name === "quality" &&
        job.conclusion === "success" &&
        job.head_sha === head,
    ),
    "Quality job missing",
  );
  if (pr.merged) {
    const commit = await github(`/git/commits/${pr.merge_commit_sha}`);
    requireRelease(
      main.object.sha === commit.sha &&
        same(
          commit.parents.map(({ sha: parent }) => parent),
          [base],
        ),
      "Unexpected merged revision",
    );
    return { run: run.id, merged: commit };
  }
  requireRelease(
    pr.state === "open" && !pr.draft && main.object.sha === base,
    "Main or PR changed",
  );
  return { run: run.id };
}
async function projectDomains({ rollback = false } = {}) {
  const [settings, domains] = await Promise.all([
    vercel(`/v9/projects/${project}`),
    vercel(`/v9/projects/${project}/domains`),
  ]);
  requireRelease(
    settings.id === project &&
      settings.accountId === team &&
      settings.link?.repoId === githubRepositoryId &&
      settings.link?.org === "SemenKr" &&
      settings.link?.repo === "olympiad-trainer" &&
      settings.link?.productionBranch === "main" &&
      (rollback || settings.autoAssignCustomDomains === true) &&
      !domains.pagination?.next,
    "Unexpected Vercel project settings",
  );
  const aliases = sorted(
    new Set([
      canonical,
      ...(settings.targets?.production?.alias ?? []),
      ...domains.domains
        .filter((d) => d.verified && !d.gitBranch && !d.customEnvironmentId)
        .map((d) => d.name),
    ]),
  );
  requireRelease(
    aliases.every((alias) => /^[a-z0-9.-]+$/.test(alias)),
    "Unexpected alias",
  );
  return aliases;
}
function readProtocol(revision, files) {
  const path = "src/modules/practice/server/finish-protocol.ts";
  if (!files.includes(path)) return null;
  const match = blob(revision, path).match(
    /^export const FINISH_PROTOCOL = ([1-9]\d{0,8});$/m,
  );
  requireRelease(match, "Finish protocol declaration missing");
  return Number(match[1]);
}
const tracked = (rev) => git("ls-tree", "-r", "--name-only", rev).split("\n");
function inputs(base, head) {
  const before = JSON.parse(blob(base, "db/migration-plan.json"));
  const after = JSON.parse(blob(head, "db/migration-plan.json"));
  requireRelease(
    same(before.expansion, after.expansion) &&
      before.contract === after.contract &&
      same(before.base, after.base.slice(0, before.base.length)),
    "Only additive migration plans supported",
  );
  const ledger = sorted([...before.base, ...before.expansion]);
  const pending = after.base.slice(before.base.length);
  const changed = git("diff", "--name-only", base, head, "--", "db/migrations")
    .split("\n")
    .filter(Boolean);
  requireRelease(
    same(
      sorted(changed),
      sorted(pending.map((name) => `db/migrations/${name}`)),
    ),
    "Migration file changes do not match plan",
  );
  requireRelease(
    pending.every((name) => migration.test(name)) &&
      new Set(after.base).size === after.base.length,
    "Invalid migration names",
  );
  const previous = readProtocol(base, tracked(base));
  const next = readProtocol(head, tracked(head));
  requireRelease(
    previous === next ||
      (previous === null &&
        next === 1 &&
        pending.length === 1 &&
        pending[0] === bootstrap) ||
      (previous !== null && next === previous + 1),
    "Invalid Finish protocol transition",
  );
  return {
    ledger,
    pending: pending.map((name) => ({
      name,
      digest: digest(blob(head, `db/migrations/${name}`)),
    })),
    previous,
    next,
  };
}
function smokePath(path) {
  requireRelease(
    typeof path === "string" &&
      /^\/[a-z0-9/_-]*$/.test(path) &&
      !path.startsWith("//"),
    "Invalid smoke path",
  );
  return path;
}
async function planRelease(number, head, options) {
  await requireProtectedMain();
  const base = (await github("/git/ref/heads/main")).object.sha;
  requireRelease(sha.test(base) && sha.test(head), "Expected full commit SHA");
  git("merge-base", "--is-ancestor", base, head);
  const [gate, aliases, live] = await Promise.all([
    githubGate(number, head, base),
    projectDomains(),
    deployment(canonical),
  ]);
  requireRelease(
    !gate.merged && validDeployment(live) && commitOf(live) === base,
    "Expected main to be serving Production",
  );
  requireRelease(
    (await Promise.all(aliases.map(deployment))).every((d) => d.id === live.id),
    "Production aliases disagree",
  );
  const data = inputs(base, head);
  const expires = options.expires ?? null;
  requireRelease(
    !data.pending.length ||
      (Number.isFinite(Date.parse(expires)) &&
        new Date(expires).toISOString() === expires),
    "Supply a UTC recovery expiry including milliseconds",
  );
  const paths = options.paths ?? [];
  requireRelease(
    Array.isArray(paths) && paths.length > 0,
    "Specify changed learner smoke paths",
  );
  const checkPaths = paths.map(smokePath);
  return {
    number,
    head,
    base,
    tree: git("rev-parse", `${head}^{tree}`),
    run: gate.run,
    aliases,
    prior: live.id,
    rollback: options.rollback === true,
    expires,
    paths: checkPaths,
    ...data,
  };
}
async function ownerConnection() {
  const uri = new URL(
    command("neon", [
      "connection-string",
      primary,
      "--project-id",
      neonProject,
      "--database-name",
      "ot_learning",
      "--role-name",
      "ot_learning_owner",
      "--endpoint-type",
      "read_write",
      "--ssl",
      "verify-full",
    ]).trim(),
  );
  requireRelease(
    uri.protocol === "postgresql:" &&
      uri.hostname === host &&
      (!uri.port || uri.port === "5432") &&
      uri.pathname === "/ot_learning" &&
      uri.username === "ot_learning_owner" &&
      uri.password &&
      !uri.hash &&
      same(uri.searchParams.getAll("sslmode"), ["verify-full"]) &&
      [...uri.searchParams.keys()].every((key) =>
        ["sslmode", "channel_binding"].includes(key),
      ),
    "Unexpected credential target",
  );
  const db = new pg.Client({
    connectionString: uri.href,
    connectionTimeoutMillis: 10_000,
    statement_timeout: 20_000,
  });
  try {
    await db.connect();
    const tls = db.connection.stream;
    requireRelease(
      tls.encrypted &&
        tls.authorized &&
        !checkServerIdentity(host, tls.getPeerCertificate()),
      "TLS verification failed",
    );
    const {
      rows: [row],
    } = await db.query(`SELECT current_database() = 'ot_learning'
      AND current_user = 'ot_learning_owner' AND current_user = session_user
      AND current_schema() = 'public' AND EXISTS (SELECT FROM pg_database
        WHERE datname = current_database() AND datdba = current_user::regrole)
      AND pg_try_advisory_lock(24199603) AS ok`);
    requireRelease(row.ok, "Database identity or release lock failed");
    return { db, uri: uri.href };
  } catch (error) {
    await db.end();
    throw error;
  }
}
async function recovery(plan, checkpoint, record) {
  const { branch: parent } = neon(`/branches/${primary}`);
  requireRelease(
    parent.id === primary &&
      (parent.default === true || parent.primary === true) &&
      parent.current_state === "ready",
    "Unexpected primary branch",
  );
  const name = `pre-release-${digest(JSON.stringify(plan)).slice(0, 24)}`;
  const { branches, pagination } = neon("/branches?limit=10");
  requireRelease(!pagination?.cursor, "Incomplete branch inventory");
  const matches = branches.filter((branch) => branch.name === name);
  requireRelease(matches.length <= 1, "Ambiguous recovery branch");
  if (!matches.length) {
    requireRelease(!checkpoint.recovery, "Recorded recovery point disappeared");
    requireRelease(
      branches.length < 10 &&
        branches.every(({ logical_size }) => Number.isFinite(logical_size)) &&
        branches.reduce((size, b) => size + b.logical_size, 0) < 1_000_000_000,
      "Insufficient confirmed Neon capacity",
    );
    requireRelease(
      Date.parse(plan.expires) >= Date.now() + 30 * 60_000,
      "Recovery expiry too soon",
    );
    command("neon", [
      "branches",
      "create",
      "--project-id",
      neonProject,
      "--parent",
      primary,
      "--name",
      name,
      "--no-compute",
      "--no-secrets",
      "--expires-at",
      plan.expires,
      "-o",
      "json",
    ]);
  }
  const branchId =
    matches[0]?.id ??
    neon("/branches?limit=10").branches.find((branch) => branch.name === name)
      ?.id;
  requireRelease(
    /^br-[a-z0-9-]+$/.test(branchId ?? ""),
    "Recovery point missing",
  );
  const { branch } = neon(`/branches/${branchId}`);
  requireRelease(
    branch.parent_id === primary &&
      branch.name === name &&
      /^[a-f0-9]+\/[a-f0-9]+$/i.test(branch.parent_lsn ?? "") &&
      branch.current_state === "ready" &&
      Date.parse(branch.expires_at) === Date.parse(plan.expires) &&
      Date.parse(branch.expires_at) > Date.now() &&
      (!checkpoint.recovery || checkpoint.recovery === branch.id) &&
      neon(`/branches/${branchId}/endpoints`).endpoints.length === 0,
    "Recovery point verification failed",
  );
  record({ recovery: branch.id, lsn: branch.parent_lsn });
}
function runMigration(owner, plan, checkpoint) {
  const work = mkdtempSync(resolve(tmpdir(), "ot-release-"));
  try {
    mkdirSync(resolve(work, "db/migrations"), { recursive: true });
    writeFileSync(
      resolve(work, "db/migration-plan.json"),
      blob(plan.head, "db/migration-plan.json"),
    );
    for (const { name, digest: checksum } of plan.pending) {
      const sql = blob(plan.head, `db/migrations/${name}`);
      requireRelease(digest(sql) === checksum, "Migration changed");
      writeFileSync(resolve(work, "db/migrations", name), sql);
    }
    const result = spawnSync(
      process.execPath,
      [resolve(root, "scripts/migrate-db.mjs")],
      {
        cwd: work,
        timeout: 300_000,
        stdio: ["ignore", "pipe", "pipe"],
        env: {
          MIGRATION_TARGET: "production",
          MIGRATION_PHASE: "expand",
          PRODUCTION_DATABASE_HOST: host,
          PRODUCTION_DATABASE_NAME: "ot_learning",
          DATABASE_MIGRATION_URL: owner.uri,
          RELEASE_RECOVERY_POINT_ID: checkpoint.recovery,
          RELEASE_MIGRATIONS: JSON.stringify({
            before: plan.ledger,
            pending: plan.pending,
          }),
        },
      },
    );
    requireRelease(result.status === 0, "Migration runner failed");
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
const policy = async (db) =>
  (
    await db.query(
      "SELECT active_protocol, paused, revision FROM public.practice_finish_policy WHERE singleton",
    )
  ).rows[0];
async function databaseReadback(db, plan) {
  const access =
    await db.query(`SELECT has_database_privilege('ot_learning_runtime', current_database(), 'CONNECT')
    AND has_schema_privilege('ot_learning_runtime', 'public', 'USAGE')
    AND NOT has_schema_privilege('ot_learning_runtime', 'public', 'CREATE') AS ok`);
  requireRelease(access.rows[0]?.ok === true, "Runtime access mismatch");
  const acl = await db.query(`SELECT relname, privilege,
    has_table_privilege('ot_learning_runtime',c.oid,privilege) AS allowed
    FROM pg_class c CROSS JOIN unnest(ARRAY['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER','MAINTAIN']) AS privilege
    WHERE relnamespace='public'::regnamespace AND relkind IN ('r','p')`);
  // Releases may add tables. An undeclared table must confer no runtime grants.
  requireRelease(
    acl.rows.every(
      ({ relname, privilege, allowed }) =>
        allowed ===
        (runtimeGrants[relname]?.split(" ").includes(privilege) ?? false),
    ),
    "Runtime privilege mismatch",
  );
  if (plan.next === null) return;
  const { rows } =
    await db.query(`SELECT c.relname FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
    WHERE c.relnamespace='public'::regnamespace AND t.tgname='require_finish_writer'
    AND t.tgenabled IN ('O','A') AND t.tgtype=7 AND t.tgfoid='public.require_finish_writer()'::regprocedure
    ORDER BY c.relname`);
  requireRelease(
    same(
      rows.map(({ relname }) => relname),
      tables,
    ) && (await policy(db)),
    "Finish gate is incomplete",
  );
}
const ledger = async (db) =>
  (
    await db.query("SELECT name FROM public.schema_migrations ORDER BY name")
  ).rows.map(({ name }) => name);
async function changePolicy(db, expected, protocol, paused) {
  await db.query("BEGIN");
  try {
    await db.query("SET LOCAL lock_timeout = '5s'");
    const result = await db.query(
      `UPDATE public.practice_finish_policy SET active_protocol=$1, paused=$2, revision=revision+1
      WHERE singleton AND active_protocol=$3 AND paused=$4 AND revision=$5`,
      [
        protocol,
        paused,
        expected.active_protocol,
        expected.paused,
        expected.revision,
      ],
    );
    requireRelease(result.rowCount === 1, "Policy state changed");
    await db.query("COMMIT");
  } catch (error) {
    await db.query("ROLLBACK");
    throw error;
  }
}
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
async function waitAliases(plan, match) {
  for (let attempt = 0; attempt < 60; attempt++) {
    const found = await Promise.all(plan.aliases.map(deployment));
    if (
      found.every((d) => validDeployment(d) && match(d) && d.id === found[0].id)
    )
      return found[0];
    await sleep(5000);
  }
  throw new Error("Deployment did not become ready");
}
async function smoke(paths) {
  for (const path of paths) {
    const response = await fetch(`https://${canonical}${smokePath(path)}`, {
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    requireRelease(response.status === 200, "Route smoke failed");
    await response.body?.cancel();
  }
}
function verifyLogs(deploymentId, since) {
  for (const [source, query] of [
    ["runtime", "level:error OR level:fatal"],
    ["requests", "httpStatus >= 500"],
  ]) {
    const output = command("vercel", [
      "logs",
      source,
      "--scope",
      "semenkrs-projects",
      "--project",
      project,
      "--deployment",
      deploymentId,
      "--environment",
      "production",
      "--since",
      since,
      "--query",
      query,
      "--limit",
      "1",
      "--non-interactive",
    ]);
    const lines = output
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    requireRelease(
      lines.length === 1 &&
        lines[0].type === "summary" &&
        lines[0].recordsReturned === 0,
      "Deployment error check failed",
    );
  }
}

async function execute(plan, checkpoint, record, rollback) {
  stage = "revalidate approved plan";
  requireRelease(
    same(inputs(plan.base, plan.head), {
      ledger: plan.ledger,
      pending: plan.pending,
      previous: plan.previous,
      next: plan.next,
    }) && git("rev-parse", `${plan.head}^{tree}`) === plan.tree,
    "Approved Git objects changed",
  );
  const [gate, aliases, current] = await Promise.all([
    githubGate(plan.number, plan.head, plan.base),
    projectDomains({ rollback }),
    deployment(canonical),
  ]);
  requireRelease(
    gate.run === plan.run &&
      same(aliases, plan.aliases) &&
      validDeployment(current),
    "Release preflight drift",
  );
  requireRelease(
    gate.merged
      ? gate.merged.tree.sha === plan.tree &&
          (current.id === plan.prior || commitOf(current) === gate.merged.sha)
      : current.id === plan.prior && commitOf(current) === plan.base,
    "Unexpected serving artifact",
  );
  requireRelease(
    !rollback || (gate.merged && plan.rollback),
    "Rollback outside approved plan",
  );
  const serving = await Promise.all(plan.aliases.map(deployment));
  requireRelease(
    serving.every(
      (d) =>
        validDeployment(d) &&
        ((d.id === plan.prior && commitOf(d) === plan.base) ||
          (gate.merged && commitOf(d) === gate.merged.sha)),
    ),
    "Production alias drift",
  );
  if (rollback && !checkpoint.rollbackStarted)
    record({ rollbackStarted: true });
  if (!gate.merged) await requireProtectedMain();
  const transition = plan.previous !== plan.next;
  const database = plan.pending.length > 0 || transition;
  let owner;
  try {
    if (database) {
      stage = "Neon identity and writer state";
      owner = await ownerConnection();
      const applied = await ledger(owner.db);
      const after = sorted([
        ...plan.ledger,
        ...plan.pending.map(({ name }) => name),
      ]);
      requireRelease(
        same(applied, plan.ledger) ||
          (same(applied, after) &&
            (!plan.pending.length || checkpoint.recovery)),
        "Unexpected migration ledger",
      );
      requireRelease(
        !gate.merged || same(applied, after),
        "Merged before migrations completed",
      );
      if (transition && plan.previous !== null && !checkpoint.initialPolicy) {
        const initialPolicy = await policy(owner.db);
        requireRelease(
          initialPolicy?.active_protocol === plan.previous &&
            !initialPolicy.paused &&
            !gate.merged,
          "Unexpected previous policy",
        );
        record({ initialPolicy });
      }
      if (!rollback && plan.pending.length && !same(applied, after)) {
        stage = "recovery point";
        await recovery(plan, checkpoint, record);
        stage = "migration";
        runMigration(owner, plan, checkpoint);
        requireRelease(
          same(await ledger(owner.db), after),
          "Migration ledger readback failed",
        );
      }
      if (
        !rollback &&
        plan.pending.length &&
        !gate.merged &&
        same(applied, after)
      ) {
        stage = "reverify recovery before merge";
        await recovery(plan, checkpoint, record);
      }
      stage = "database readback";
      await databaseReadback(owner.db, plan);
      if (transition) {
        const initialPolicy = checkpoint.initialPolicy ?? {
          active_protocol: 1,
          paused: true,
          revision: 0,
        };
        const state = await policy(owner.db);
        const activated = {
          active_protocol: plan.next,
          paused: false,
          revision: initialPolicy.revision + 1,
        };
        const paused = { ...state, paused: true };
        const emergencyPaused = checkpoint.rollbackPolicy;
        requireRelease(
          same(state, initialPolicy) ||
            (gate.merged && same(state, activated)) ||
            (rollback && emergencyPaused && same(state, emergencyPaused)),
          "Unexpected Finish state",
        );
        if (rollback && !state.paused) {
          record({
            rollbackPolicy: { ...paused, revision: state.revision + 1 },
          });
          await changePolicy(owner.db, state, state.active_protocol, true);
        }
      }
    }

    if (rollback) {
      stage = "application rollback";
      requireRelease(
        gate.merged && plan.rollback,
        "Rollback outside approved plan",
      );
      const rollbackJob = async () =>
        (await vercel(`/v9/projects/${project}`)).lastAliasRequest;
      const matchingJob = (job) =>
        checkpoint.rollbackRequestedAt &&
        job?.type === "rollback" &&
        job.toDeploymentId === plan.prior &&
        job.requestedAt >= checkpoint.rollbackRequestedAt;
      const job = await rollbackJob();
      if (!matchingJob(job) || ["failed", "skipped"].includes(job.jobStatus)) {
        requireRelease(
          current.id !== plan.prior && commitOf(current) === gate.merged.sha,
          "Candidate may still auto-assign. Finish remains paused on protocol releases",
        );
        record({ rollbackRequestedAt: Date.now() - 5000 });
        command("vercel", [
          "rollback",
          plan.prior,
          "--scope",
          "semenkrs-projects",
          "--yes",
          "--timeout",
          "35s",
        ]);
      }
      const restored = await waitAliases(
        plan,
        (d) => d.id === plan.prior && commitOf(d) === plan.base,
      );
      const confirmed = await rollbackJob();
      requireRelease(
        matchingJob(confirmed) && confirmed.jobStatus === "succeeded",
        "Rollback job not confirmed",
      );
      await smoke(["/"]);
      record({ rolledBack: restored.id });
      return;
    }

    stage = "merge approved PR";
    const latest = await githubGate(plan.number, plan.head, plan.base);
    requireRelease(latest.run === plan.run, "CI changed before merge");
    if (!latest.merged) {
      requireRelease(
        (await Promise.all(plan.aliases.map(deployment))).every(
          (d) => validDeployment(d) && d.id === plan.prior,
        ),
        "Production changed before merge",
      );
      await requireProtectedMain();
      const result = await github(`/pulls/${plan.number}/merge`, "PUT", {
        sha: plan.head,
        merge_method: "squash",
      });
      requireRelease(
        result.merged === true,
        "GitHub did not merge approved PR",
      );
    }
    const merged = (await githubGate(plan.number, plan.head, plan.base)).merged;
    requireRelease(
      merged?.tree.sha === plan.tree,
      "Merged tree differs from approved tree",
    );
    record({ merged: merged.sha });

    stage = "verify deployment and learner routes";
    const deployed = await waitAliases(plan, (d) => commitOf(d) === merged.sha);
    record({ deployment: deployed.id });
    requireRelease(
      same(await projectDomains(), plan.aliases),
      "Domain settings changed",
    );
    const since = checkpoint.smokeSince ?? new Date().toISOString();
    record({ smokeSince: since });
    await smoke(plan.paths);
    if (transition) {
      stage = "writer readiness and activation";
      const response = await fetch(
        `https://${canonical}/api/release-readiness`,
        {
          redirect: "error",
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        },
      );
      requireRelease(
        response.ok && (await response.json()).protocol === plan.next,
        "New Finish writer is unavailable",
      );
      requireRelease(
        (await Promise.all(plan.aliases.map(deployment))).every(
          (d) => validDeployment(d) && d.id === deployed.id,
        ),
        "Deployment changed before activation",
      );
      const initialPolicy = checkpoint.initialPolicy ?? {
        active_protocol: 1,
        paused: true,
        revision: 0,
      };
      const active = {
        active_protocol: plan.next,
        paused: false,
        revision: initialPolicy.revision + 1,
      };
      if (same(await policy(owner.db), initialPolicy))
        await changePolicy(owner.db, initialPolicy, plan.next, false);
      requireRelease(
        same(await policy(owner.db), active),
        "Activation readback failed",
      );
      record({ activePolicy: active });
      await smoke(plan.paths);
    }
    stage = "deployment error checks";
    await sleep(10_000);
    verifyLogs(deployed.id, since);
    requireRelease(
      (await Promise.all(plan.aliases.map(deployment))).every(
        (d) => validDeployment(d) && d.id === deployed.id,
      ),
      "Production aliases changed",
    );
    record({ completed: true });
  } finally {
    await owner?.db.end();
  }
}

async function main() {
  const [mode, arg, headOrDigest, optionsPath] = process.argv.slice(2);
  if (mode === "plan") {
    requireRelease(
      /^[1-9]\d*$/.test(arg ?? "") && optionsPath,
      "Use plan PR HEAD OPTIONS.json",
    );
    stage = "read-only planning";
    const plan = await planRelease(
      Number(arg),
      headOrDigest,
      JSON.parse(readFileSync(optionsPath, "utf8")),
    );
    process.stdout.write(
      JSON.stringify({ plan, digest: digest(JSON.stringify(plan)) }, null, 2) +
        "\n",
    );
    return;
  }
  requireRelease(
    ["execute", "rollback"].includes(mode) &&
      arg &&
      /^[a-f0-9]{64}$/.test(headOrDigest ?? ""),
    "Use execute|rollback PLAN.json APPROVED_DIGEST",
  );
  const { plan } = JSON.parse(readFileSync(arg, "utf8"));
  requireRelease(
    digest(JSON.stringify(plan)) === headOrDigest,
    "Plan differs from owner authorization",
  );
  requireRelease(
    mode !== "rollback" || plan.rollback,
    "Rollback was not authorized",
  );
  const path = resolve(arg + ".checkpoint");
  let checkpoint;
  try {
    checkpoint = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    checkpoint = { digest: headOrDigest };
  }
  requireRelease(
    checkpoint.digest === headOrDigest,
    "Checkpoint is for another plan",
  );
  if (mode === "execute")
    requireRelease(
      !checkpoint.rollbackStarted &&
        !checkpoint.rollbackRequestedAt &&
        !checkpoint.rollbackPolicy &&
        !checkpoint.rolledBack,
      "Release is in rollback",
    );
  const record = (data) => {
    Object.assign(checkpoint, data);
    save(path, checkpoint);
  };
  await execute(plan, checkpoint, record, mode === "rollback");
  console.log(JSON.stringify(checkpoint, null, 2));
}
main().catch((error) => {
  // Command failures may contain URLs, environment variables or real request logs.
  console.error(
    `Release stopped at ${stage}.${error instanceof ReleaseRefusal ? " " + error.message + "." : ""} Reconcile the approved plan and checkpoint before retrying.`,
  );
  process.exitCode = 1;
});
