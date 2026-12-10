# Grade 5 Informatics Practice

The owner adopted the [V4 design](../04-architecture/grade5-informatics-v1-design.md) and the [30-task bank](../02-research/grade5-informatics-practice-bank.md). These are original training tasks. The source dossier retains the independently checked answers, ordered hints and explanations.

Home uses the shared subject picker and learner-scoped preference. An explicit `/practice?grade=5&subject=informatics` first resolves existing work. A new session records a canonical start intent before asking the server for three distinct tasks. The server validates the course and owner, reserves a deterministic plan and returns learner-safe problem data. The same Practice surface renders integers and exact option sets across courses.

The browser carries the issued V4 plan through the draft, pending Finish and Summary. IndexedDB remains at version 3. On retry, the outbox resends the original request. Server receipts and XP awards use the shared learner and session identity. Progress and History filter by course, while Journey sums awards across courses. Recovery works for committed server data. Active drafts stay on their original device.

Apply additive migration 0026 on the intended database before admission. Use a reader-capable build throughout rollback. Closing Informatics admission blocks new reservations and still permits issued sessions, Finish replay and history. The independent server flags are `INFORMATICS_PRACTICE_TEST_ENABLED=true` for local development and `INFORMATICS_PRACTICE_HOSTED_ADMISSION=preview` for protected Vercel Preview. Public admission requires a separate decision following human educational acceptance and a Grade 5 learner trial.

## Beta continuation regression

On baseline `4fd86e6`, Chrome reproduced the reported symptom with a synthetic learner. Open the correctly answered first Informatics task in two tabs. Save and exit in the second tab. This increments the canonical IndexedDB revision while preserving the exact Practice draft. Continue in the first tab reports a transition error on repeated clicks. Reloading that tab lets it continue with the saved correct answer. Continue itself makes no server request. This reproduces the symptom under a known condition. The original learner's tab state is unknown.

Before an active snapshot save, the client now refreshes its canonical view under the Practice mutation lock only if the current Practice draft bytes match its captured view. The write still checks the revision, identity lease and Finish markers. A changed draft remains protected across retries.

Run `scripts/rehearse-informatics-continuation.mjs` against a migrated disposable PostgreSQL database and the local app with Informatics admission enabled. Set `CANONICAL_TEST_ORIGIN`, `DATABASE_TEST_URL`, `PLAYWRIGHT_MODULE` and, if using system Chrome, `CHROME_EXECUTABLE`. The script checks continuation across an identical save in another tab, preservation of a newer draft across stale retries, and byte-identical Finish replay after losing the response. The replay produces one receipt and one 20-XP award for two correct answers.

The [anonymous feedback and educational audit](../02-research/grade5-beta-feedback-v1.md) records proposed progression and hint improvements.
