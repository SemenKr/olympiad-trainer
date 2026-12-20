# Production delivery

The owner approved GitHub Flow on December 18, 2026: feature branch → PR → `main` → automatic Vercel Production delivery. The current live release is Grade 5 Early Access.

## Routine delivery

1. Branch from `main` for a scoped change. Verify locally with synthetic data and open a PR to `main`.
2. Record the affected learner path, applicable evidence, and a compatible rollback target. Before merging, require a successful `quality` check on the current PR revision and explicit owner approval. Keep `main` stable and use PRs for changes.
3. Let the existing Vercel Git integration build the merged commit and assign the Production domains. Local verification and GitHub CI are the routine gates. Routine changes need no cloud Preview, staged artifact upload, or manual promotion.
4. Check that the canonical domain maps to the successful deployment of the merged SHA. Smoke the changed learner path and check recent runtime errors. For a change to practice, use a synthetic browser profile to check the affected course, Finish, and saved progress as applicable. Record the deployment ID, tested behavior, and result in existing task evidence.

Apply [content gates](content-sources-attribution-v1.md) and preserve local-only and supervised-only boundaries. Use a disposable local PostgreSQL database on loopback or the synthetic CI PostgreSQL service. Apply migrations to that isolated database when needed. Keep Production credentials and learner data out of local tests and CI. If a specific change needs hosted verification, use an authorized protected Preview with a distinct database endpoint and scoped runtime credentials.

## Local release command

Use Node 24, authenticated Vercel and Neon CLIs, and a local `GH_TOKEN` with repository metadata, branch protection, PR and Actions read access and permission to squash-merge when executing. Use an exclusive owner release window. Main protection must require a PR and strict up-to-date `quality` from the GitHub Actions app, enforced for administrators too. Verify protection in GitHub before opening the release window. The CLI checks this before planning and before merge.

Run the operator from a trusted checkout with reviewed dependencies. For the **first** release, the owner separately verifies the exact reviewed CLI and runner in this PR before supplying operator credentials. For subsequent releases run the executable from trusted main, with the reviewed PR commit fetched into the same object database. The CLI reads the candidate migration plan and SQL as Git objects. It runs the migration runner from the trusted checkout with only the approved SQL copied into a private temporary directory.

Provide a private options file with a list of public GET smoke paths in `paths`. For schema changes, set `expires` to an explicit UTC timestamp including milliseconds. Check branch and storage headroom in the Neon Console when reviewing the plan. Set `rollback` to true only if the currently serving deployment is an eligible and compatible reader for the proposed release. This includes compatibility with records written after release. The resulting plan binds the prior deployment ID as the sole rollback target.

```sh
node scripts/release.mjs plan PR_NUMBER EXACT_HEAD options.json > release-plan.json
node scripts/release.mjs execute release-plan.json OWNER_APPROVED_DIGEST
```

Planning is read-only. The owner authorizes the displayed plan by its exact digest after reviewing the Git revision, CI, routes, migration hashes, recovery expiry and rollback option. Execution checks the plan again, applies approved migrations, squash-merges only the approved head, and verifies the Git-triggered deployment and aliases. The adjacent checkpoint contains identifiers and status fields only. Preserve it and rerun the same command after an interruption. It reconciles the ledger, policy revision, exact Git merge and serving deployment. If the plan or reviewed inputs change, obtain authorization for the revised release. Keep the files outside Git.

If the approved plan includes rollback, run `node scripts/release.mjs rollback release-plan.json OWNER_APPROVED_DIGEST`. The command pauses new Finish writes when a protocol transition is involved, returns the aliases to the pinned compatible reader and verifies the Vercel rollback job. If the candidate has yet to auto-assign and there is no matching rollback job, the command stops with Finish paused for protocol releases. Once the candidate is assigned, rerun rollback. The database stays on the expanded schema. After a rollback, use a separately authorized incident recovery before returning to routine delivery. Verify and promote the compatible main artifact, or use a reviewed fix-forward through GitHub Flow with Vercel staging while automatic assignment is off. Verify the exact compatible deployment, aliases and policy before resuming Finish and automatic delivery. A failed smoke never automatically reactivates a historical protocol.

Code-only releases skip Neon, recovery creation, migrations and writer activation. Use GET route checks and deployment-scoped runtime and 5xx logs. No synthetic learner data is written to Production.

### One-time Finish bootstrap

1. Bind the eventual release to the reviewed PR head, green CI and base `afce3ea955a12b56d4782e2a833c250b4a6b55c3`. Confirm the current XP deployment `dpl_9C56LEuuF3RmyMH8ZD3S4TJZqA7n` is serving and is the approved reader for rollback. Verify the existing Recovery rule and `rule_deny_post_on_retired_p2_deployment_aQsRpd` in read-only inspection.
2. Plan the single additive migration `0030_finish_writer_compatibility.sql`, the 27-to-28 ledger transition, one fresh expiring compute-free recovery point and protocol 1. Include Practice, Progress and the four affected catalog routes as applicable. Approve the digest and a window allowing the initial Finish pause while Vercel builds.
3. Execute once. The CLI verifies the pinned Neon owner, direct TLS and recovery point, then installs the gate paused. Existing XP and P2 writers can read and replay matching receipts. A new Finish from either is refused and retains its browser outbox. Recovery and Simulation continue separately.
4. After exact deployment and alias readback and the protocol 1 readiness check, the CLI activates protocol 1 atomically and runs smoke and log verification. If deployment fails, retain the pause. Resume the authorized release once the stopped phase is resolved, or use the authorized rollback with Finish paused.

Verify locally with the existing CI commands and `node scripts/rehearse-finish-release.mjs` using `DATABASE_TEST_URL` for a disposable loopback PostgreSQL service with database and role creation permissions. The rehearsal builds an isolated database from Git-archived P2 and XP sources, checks paused upgrade and exact receipt replay, then proves activation ordering and pooled connection isolation. See the [Finish compatibility decision](../04-architecture/finish-writer-compatibility.md).

## Adoption

The [GitHub CI workflow](../../.github/workflows/ci.yml) runs `quality` on PRs into `main` with disposable PostgreSQL. The December 18 GitHub readback found `main` unprotected and no required checks. Before the first routine release, enable protection on `main` that requires a PR and the GitHub Actions `quality` check. Use zero required GitHub approving reviews so a sole owner can merge their own PR. Record explicit owner approval separately and keep it as a release gate. These controls are available on the existing public repository.

Vercel project `olympiad-trainer-v1` (`prj_QTpMXQXHEPz5a5fLlJ9stBqSRTbb`, team `team_7Ch25B92YNT32llUPhWRM6KQ`) is linked to `SemenKr/olympiad-trainer` on Production branch `main`. Its canonical domain is [olympiad-trainer-v1.vercel.app](https://olympiad-trainer-v1.vercel.app). The December 18 Vercel readback confirmed Ignored Build Step `test "$VERCEL_ENV" != production` (exit 0 skips the build) and automatic Production domain assignment enabled. Legacy project decommissioning is deferred. See [Vercel project settings](https://vercel.com/docs/project-configuration/project-settings#ignored-build-step).

For the first owner-approved merge, verify the exact merged SHA in the successful Git-triggered Production deployment, the canonical domain assignment, and the smoke checks above. Record the deployment ID and result. Keep the existing database, environment variables, access protection, and Recovery schedules.

## Rollback and higher-risk changes

For a failed smoke, stop further releases and assess the scope. If the previous known-good Production artifact can safely read and preserve records written since release, use Vercel rollback to that exact artifact with owner authorization and verify the domain and affected path. Keep the same database. If the previous reader is incompatible, use an approved compatible pause artifact or fix forward. Preserve learner records, Recovery state, and pending Finish data. Early Access retained a [pause artifact with V3–V5 readers](https://vercel.com/semenkrs-projects/olympiad-trainer-v1/H8zGannv7nH4sbwvCwTbZA92eDeL) as release evidence. Recheck its compatibility before using it after later changes. Verify automatic assignment before resuming normal delivery after rollback.

For persistence, migration, security, authentication or infrastructure changes, add only the verification needed for that risk. Rehearse schema changes on disposable PostgreSQL, confirm backup or recovery access and reader/writer compatibility, and follow the relevant approved migration or [Recovery procedure](recovery-production-runbook.md). Keep migrations outside the application build. New persisted grades or subjects outside the checks in migration 0027 require a reviewed additive migration before enabling writers. Reserve `--clean-init` for an empty database. Use a protected hosted check or explicit cutover only when local and CI evidence cannot establish safety.

P2 requires owner authorization for the additive [selected Practice migration](../04-architecture/server-backed-learner-persistence.md#selected-practice) before any P2 deployment. Apply migration 0028 separately from the build. An application rollback retains the new table. The P1 reader preserves version 6 browser state, and a P2 reader is required to reopen it.

## Additive Production migrations on Neon

The manual credential and recovery commands below document the proven procedure reused by the local operator. The current runner requires an exact approved migration manifest for additive Production execution. Use the [P2 release record](../00-project/product-roadmap.md#p2-production-release) as the rehearsal and Production evidence for this procedure. Work from the exact owner-approved PR revision. Verify green CI, the expected base, the migration plan, and compatibility with the current Production reader on disposable PostgreSQL. Reserve each Production mutation for its explicit approval. Stop at any unexpected target, ledger, schema, or privilege result.

1. **Identify the target.** Use the authenticated Neon CLI with an explicit project and branch on every command. The current canonical project is `cold-term-51552787`, its primary branch is `br-orange-hat-avwbh983`, and its direct endpoint is `ep-winter-meadow-avbe2kcf.c-11.us-east-1.aws.neon.tech`. Verify primary status, database `ot_learning`, its existing owner `ot_learning_owner`, and the endpoint against current release evidence. Check branch count, project usage and current plan limits before creating a recovery point.
2. **Retrieve the existing credential privately.** From a local Node process, spawn the following Neon command with both output streams captured. The CLI can return a plain URI even with JSON output selected. Parse it in memory, reject unexpected query parameters and require the expected user, direct hostname, database, and `sslmode=verify-full`. Confirm authenticated owner identity, including database ownership, and verify the client TLS certificate and hostname. Use the client connection for TLS evidence because the backend view reports the backend connection. Print only allowlisted pass or fail fields. Keep the URI out of arguments, shell history, files, logs, Vercel and tool output.
3. **Pin a fresh recovery point.** Use one expiring copy-on-write child of the canonical primary with no compute. On Free, verify the existing project has room for the branch and storage. Give it an explicit UTC expiry that covers the release and verification window, following the existing retention policy. Read back the branch ID, parent, parent LSN, expiry and ready state. Use that ID in `RELEASE_RECOVERY_POINT_ID`. Keep the branch available for recovery until expiry.
4. **Run once.** Compare the live ledger to the reviewed pre-migration ledger and require the exact expected pending set. Check prerequisites and collect read-only preservation evidence over affected historical records and their privileges. From the verified checkout use the existing `node scripts/migrate-db.mjs` with the environment below. Pass the URI only through the runner child's environment, capture both output streams and report bounded outcomes. A failed or uncertain runner result stops the release. Inspect the ledger read-only before deciding whether any retry is safe.
5. **Read back before merging.** Require the exact expected new ledger markers, schema and effective runtime privileges. Compare historical row evidence before and after. Account for ordinary learner activity when interpreting the comparison. After migration verification, reconfirm the Git gate and merge only under owner authorization. Verify the exact automatically deployed SHA, canonical alias and scoped runtime logs. Keep the verified rollback reader and recovery point available per the release plan.

Use this read-only credential and identity check from the repository root with Node 24 and the existing Neon CLI profile. This captures every CLI output stream and prints only the result. For the runner, reuse the verified URI inside the controlled Node process as `DATABASE_MIGRATION_URL` in the runner child's environment. Invoke the runner only after verifying the exact pending migration set and recovery point.

```sh
node --input-type=module <<'NODE'
import { spawnSync } from "node:child_process";
import { checkServerIdentity } from "node:tls";
import pg from "pg";

const host = "ep-winter-meadow-avbe2kcf.c-11.us-east-1.aws.neon.tech";
const result = spawnSync("neon", [
  "connection-string", "br-orange-hat-avwbh983", "--project-id", "cold-term-51552787",
  "--database-name", "ot_learning", "--role-name", "ot_learning_owner",
  "--endpoint-type", "read_write", "--ssl", "verify-full",
], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 30000 });

let client;
try {
  if (result.status !== 0) throw new Error();
  const uri = new URL(result.stdout.trim());
  if (uri.protocol !== "postgresql:" || uri.hostname !== host ||
      (uri.port && uri.port !== "5432") || uri.pathname !== "/ot_learning" ||
      uri.username !== "ot_learning_owner" || !uri.password || uri.hash ||
      uri.searchParams.getAll("sslmode").join() !== "verify-full" ||
      [...uri.searchParams.keys()].some((key) => !["sslmode", "channel_binding"].includes(key)))
    throw new Error();
  client = new pg.Client({ connectionString: uri.href, connectionTimeoutMillis: 10000 });
  await client.connect();
  const tls = client.connection.stream;
  if (!tls.encrypted || !tls.authorized ||
      checkServerIdentity(host, tls.getPeerCertificate())) throw new Error();
  const { rows: [identity] } = await client.query(
    `SELECT current_database() = 'ot_learning' AND current_user = 'ot_learning_owner'
       AND session_user = current_user AND current_schema() = 'public'
       AND EXISTS (SELECT FROM pg_database WHERE datname = current_database()
                    AND datdba = current_user::regrole) AS verified`,
  );
  if (!identity.verified) throw new Error();
  console.log("Production owner identity and TLS verified");
} catch {
  console.error("Production owner identity or TLS verification failed");
  process.exitCode = 1;
} finally {
  await client?.end().catch(() => { process.exitCode = 1; });
}
NODE
```

Set an explicit RFC 3339 UTC `RECOVERY_EXPIRES_AT` after checking capacity.

```sh
neon branches create --project-id cold-term-51552787 \
  --parent br-orange-hat-avwbh983 --name "pre-release-$(date -u +%Y%m%dT%H%M%SZ)" \
  --no-compute --no-secrets --expires-at "${RECOVERY_EXPIRES_AT:?}" -o json
neon branches get "${RELEASE_RECOVERY_POINT_ID:?}" --project-id cold-term-51552787 -o json
```

Set `MIGRATION_TARGET=production`, `MIGRATION_PHASE=expand`, `PRODUCTION_DATABASE_NAME=ot_learning`, and `PRODUCTION_DATABASE_HOST` to the pinned direct hostname. Inject `DATABASE_MIGRATION_URL` and the verified `RELEASE_RECOVERY_POINT_ID` into the runner child. The historical clean cutover below uses a different phase and requires separate authorization. For 0029, verify the nullable award detail column and unchanged XP totals and receipts before promotion. Require a compatible Finish writer at policy activation and pause Finish writes if rolling back to the P2 reader.

## Historical clean database cutover

This record preserves the one-time migration and release procedure from integrated main `2008907`. Its manual staging, isolated database creation, and promotion steps apply to that cutover.

1. Review the exact GitHub PR head and green CI. Check the merged tree equals the reviewed tree. Keep automatic Production domain assignment off, the existing Production build hold active and generated URLs protected. Use the existing Vercel project `prj_QTpMXQXHEPz5a5fLlJ9stBqSRTbb` in `team_7Ch25B92YNT32llUPhWRM6KQ`. Record current aliases, cron destination and previous deployment. Reuse the isolated protected Preview. Close public ingress during the switch. Preserve the old Neon project and credentials privately, with existing Recovery expiry and cleanup obligations. Confirm who controls access, the retention review date, and the fallback writer fence. Old cookies, Recovery codes and server history belong to the old database. Communicate that boundary before opening. Preserve IndexedDB, pending Finish and Simulation work, respect the existing invalid-identity boundary and explicit learner choice. Never reset a browser automatically or import old records into a new identity.
2. Within existing free capacity, create one isolated Neon PostgreSQL 17+ project and an empty database named `ot_learning` owned by the direct migration login. Stop if capacity requires payment. A normal child of the old branch would copy learner records. Record new project, branch and direct endpoint, verify separation from both the retained project and Preview, and confirm restore access and retention. Take a recovery point on the new target and record evidence that no legacy writers have credentials there. The old rehearsal proves the procedure only. Use the new project's actual credentials and evidence.
3. In a private Node 24 shell at the reviewed checkout, pass the direct owner URI as `DATABASE_MIGRATION_URL` with `sslmode=verify-full`. Supply `PRODUCTION_DATABASE_HOST` as the confirmed direct hostname, `RELEASE_RECOVERY_POINT_ID` and `RELEASE_WRITER_DENY_ID` from step 2. Run the following once. The normal runner applies the complete plan in one transaction, including 0025–0027 and contract 0017. Clean initialization rejects an occupied target and creates a restricted NOLOGIN role. On an uncertain commit inspect the ledger and role before proceeding.

```sh
export MIGRATION_TARGET=production PRODUCTION_DATABASE_NAME=ot_learning
export MIGRATION_PHASE=contract RELEASE_OLD_WRITERS_RETIRED=confirmed
node scripts/migrate-db.mjs --clean-init
```

4. Using the direct owner connection in private psql, run `\password ot_learning_runtime` with an independently generated random password, then `ALTER ROLE ot_learning_runtime LOGIN;`. Supply the pooled runtime URI for the same endpoint and database as `DATABASE_URL` with `sslmode=verify-full`. Run `node scripts/verify-clean-database.mjs`. Require exact ledger equality (25 names at that cutover), authenticated runtime role, contracted shape and restricted permissions. Keep migration and recovery evidence variables out of Vercel. Set only this verified runtime URI as the Production-only sensitive `DATABASE_URL`, prevent integration overrides and update the Preview guard `PRODUCTION_DATABASE_HOST` to the new direct host. Keep Preview on its own distinct endpoint. Preserve the Recovery secrets, enabled state, firewall ceiling, four schedules, adaptive rollback and all educational gates. Record a fresh recovery point before opening to learners.
5. Release the existing build hold for the approved Git commit only after configuration is ready. Use a single Git-triggered staged Production build with automatic domain assignment disabled. If a held merge was skipped, trigger that exact Git revision once through Vercel. Confirm READY/STAGED, correct team/project, Production target, exact Git SHA, generated hostname, authentication challenge and zero candidate aliases. Check the old pointer and cron destination. Use the normal protected browser flow with a fresh synthetic profile. Verify Home, admitted mathematics, hint/retry, Finish and History after reload, plus admission boundaries including /admissions. Capture the synthetic session UUID in memory from the existing canonical IndexedDB binding before Finish, using the approach in `scripts/rehearse-canonical-lifecycle-ui.mjs`. After Finish and retry, pass it privately as `RELEASE_SMOKE_SESSION_ID` to `node scripts/verify-clean-database.mjs --receipt` and require exactly one matching receipt on the new database. This connects an ordinary application write to the intended target. Never run the local destructive rehearsal harness against Production. Require both the synthetic receipt and the verified runtime credential. Keep operator identifiers and payloads out of logs.
6. Under promotion approval, run `vercel promote "$VERIFIED_DEPLOYMENT_ID" --scope semenkrs-projects` for this staged artifact. Keep ingress restricted while checking canonical origin, protected identity initialization, saved-code Recovery and revocation, reload, learner isolation, and the existing [Recovery controls](recovery-production-runbook.md). Verify the four cleanup jobs at 00/06/12/18 UTC point at this deployment, observe bounded authenticated cleanup and scheduled delivery. Before switching the scheduler, the release owner must fence old learner writers and confirm a bounded cleanup plan. While any legacy operational entries remain, the owner runs the existing bounded cleanup on the retained database at 00/06/12/18 UTC through a restricted maintenance connection. Use the Recovery runbook aggregate checks for both operational tables and stop this temporary duty only after both are empty with writers fenced. Preserve learner records and active credential state. Verify cron credentials, expiry, firewall and alias routing before opening. Obtain separate educational, rights and owner public-release acceptance. Retain the old database until a separate disposition decision.
7. On failure, keep ingress closed and prevent concurrent writers. Before real new writes or irreversible client state transitions, an authorized rollback may restore the previous deployment with its original database, project settings and matching scheduler after confirming browser compatibility. After any real learner write, credential rotation or incompatible client transition, preserve new records, revocations and outboxes. Fix forward or use a compatible build on the new database. A stale database rollback can lose progress or revive credentials.
