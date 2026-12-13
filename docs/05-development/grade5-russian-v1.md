# Grade 5 Russian Practice V1

The owner adopted the independently reviewed R2 design and all 30 tasks in the implementation task. The frozen documents preserve the approved wording and keys. [Architecture](../04-architecture/grade5-multi-subject-foundation.md) · [Original problem dossier](../02-research/grade5-russian-practice-bank.md)

## Frontend walkthrough

1. The Home subject picker uses native radios. The device remembers the course for the current learner credential. An explicit /practice?grade=5&subject=russian starts a three-task session. An unqualified Practice URL resumes the saved session or offers the existing math length selector.
2. Practice resolves the existing shared slot before starting. A new Russian start records the session UUID in canonical IndexedDB before requesting a server reservation. On a lost reply it retries that UUID. A cancelled start clears the plan and leaves a server marker to block delayed requests. The task shell renders integer and choice-set responses and three hints through the existing action boundary.
3. Russian Finish uses request version 3 and carries its original course plan. Math keeps its existing request versions and hashes. A Finish receipt and its original XP award survive history pruning. The Russian receipt retains the issued plan so a lost acknowledgement can still restore the opened task after pruning. The owner-scoped outbox preserves replay bytes until acknowledgement.
4. Progress filters observations and History by course. Russian shows recent activity and unaided answer counts. Math continues to explain its verified checkpoint evidence. The Journey total spans Practice in both subjects. Recovery restores the same learner and durable history on a new browser.

## Protected rehearsal

Apply the existing migration runner to a disposable local database through migration 0025. Run the app bound to loopback with `RUSSIAN_PRACTICE_TEST_ENABLED=true`, the isolated database connection and both math V2 admission flags off. The existing development Recovery seam accepts synthetic local settings for testing enrolment and restore.

Hosted Russian admission defaults to closed. An explicitly authorized, deployment-protected Vercel Preview opens new starts with the server variable `RUSSIAN_PRACTICE_HOSTED_ADMISSION=preview` at both build and runtime. Production stays closed for every value. Verify the isolated Preview database binding and migration 0025 before learner writes. Keep an admission-off build of the same reader-capable source on the same database for rollback. Closing admission blocks new starts and keeps issued plans, pending Finish, History and shared XP readable.

The existing local test mode includes six rehearsal tasks on word meaning, sentence roles and evidence in a text. The V3 reader recognizes all 36 IDs, while hosted Preview keeps its 30-task selection. Record an educator's decision and permitted use for the six tasks before requesting any further admission. [Rehearsal dossier](../02-research/grade5-russian-practice-bank.md#локальная-репетиция--чтение-формулировок-и-связного-текста)

The combined content and PostgreSQL checks cover all 30 independent keys, format validation, subject isolation, concurrent reservation, Finish replay after reservation cleanup and course-scoped pruning. The Chrome rehearsal uses actual Next actions, canonical IndexedDB and PostgreSQL.

## Remaining release gates

Before any public activation, obtain recorded human acceptance from a Russian-language educator and run the supervised Grade 5 learner trial in the adopted design. Establish the compatible reader release and rehearse the upgrade and rollback on the target release surface. The additive database migration and later admission each require the owner's separate release authorization.

## Compatibility decision during implementation

The owner approved keeping the canonical browser database on version 3 and using the pinned math client's existing unsupported-plan checks. Chrome can leave a blocked version upgrade queued even when the requester closes. The Russian intent, draft and Summary carry the new top-level plan. Pending Finish retains the original draft bytes so the older reader can detect and preserve them. The older application remains a test fixture for browser state. The reader-capable release remains the safe server rollback target after Russian writes.

In the shared-origin Chrome rehearsal, the actual baseline client at `54a0ff2` preserved the Russian start intent, active draft, pending Finish and Summary byte for byte. A current tab started math with the older tab still open.
