# Grade 5 Informatics Practice

The owner adopted the [V4 design](../04-architecture/grade5-informatics-v1-design.md) and the [30-task bank](../02-research/grade5-informatics-practice-bank.md). These are original training tasks. The source dossier retains the independently checked answers, ordered hints and explanations.

Home uses the shared subject picker and learner-scoped preference. An explicit `/practice?grade=5&subject=informatics` first resolves existing work. A new session records a canonical start intent before asking the server for three distinct tasks. The server validates the course and owner, reserves a deterministic plan and returns learner-safe problem data. The same Practice surface renders integers and exact option sets across courses.

The browser carries the issued V4 plan through the draft, pending Finish and Summary. IndexedDB remains at version 3. On retry, the outbox resends the original request. Server receipts and XP awards use the shared learner and session identity. Progress and History filter by course, while Journey sums awards across courses. Recovery works for committed server data. Active drafts stay on their original device.

Apply additive migration 0026 on the intended database before admission. Use a reader-capable build throughout rollback. Closing Informatics admission blocks new reservations and still permits issued sessions, Finish replay and history. The independent server flags are `INFORMATICS_PRACTICE_TEST_ENABLED=true` for local development and `INFORMATICS_PRACTICE_HOSTED_ADMISSION=preview` for protected Vercel Preview. Public admission requires a separate decision following human educational acceptance and a Grade 5 learner trial.
