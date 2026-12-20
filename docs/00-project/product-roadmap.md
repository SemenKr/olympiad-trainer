# Product roadmap

The owner approved this priority order on December 18, 2026. Production Early Access serves four Grade 5 courses. The [released scope](../05-development/grade5-four-subject-release.md) contains 412 tasks across mathematics (102), Russian (60), informatics (150), and literature (100). [PR #162](https://github.com/SemenKr/olympiad-trainer/pull/162), its [CI run](https://github.com/SemenKr/olympiad-trainer/actions/runs/50135104847), and the [live artifact](https://vercel.com/semenkrs-projects/olympiad-trainer-v1/DAmrNnGpwW1QY16ZYES8hoyUARvZ) record the release evidence.

| Priority | Outcome | Status and next action |
| --- | --- | --- |
| P0 | Stable Production and simple, frequent releases | Automatic delivery verified. [PR #164](https://github.com/SemenKr/olympiad-trainer/pull/164) passed [CI](https://github.com/SemenKr/olympiad-trainer/actions/runs/50301500341) and merged to `main` at `0a60eb2`. The matching [automatic Production deployment](https://vercel.com/semenkrs-projects/olympiad-trainer-v1/dpl_6kKgB3RVmuH4r2MsQyFzQEe9MCu3) reached READY with the canonical domain assigned on December 18, 2026. Follow the [GitHub Flow delivery workflow](../05-development/production-release.md). Current enforcement of `main` branch protection could not be independently confirmed. |
| P1 | Unified experience across all four subjects | Complete. [PR #166](https://github.com/SemenKr/olympiad-trainer/pull/166) passed [CI](https://github.com/SemenKr/olympiad-trainer/actions/runs/50332196396) and is live at `e95987c7c98349bbeaa3eda8a84c7276746b1a8f`. [Production verification](#p1-production-verification). |
| P2 | Task catalog and individual task selection | Complete in Production. All four Grade 5 courses have catalog filters, individual starts and repeat practice. [Scope and release evidence](#p2-task-catalog). |
| P3 | Learning quality | Planned. Improve feedback and explanations, audit existing reinforcement, and build optional post-solution questions around the methods in reviewed tasks. [Metadata and review backlog](#p3-metadata-and-review-backlog). |
| P4 | Adaptive practice and personalized trajectories | Planned. Use reviewed reinforcement and transfer evidence to offer suitable next practice. Adaptive Mathematics V2 remains pending and Production uses fixed Mathematics V1. [Transfer practice](#p4-transfer-practice). |
| P5 | Preparation for specific olympiads and selective school entrance examinations | Planned. Build around verified requirements from the target competition or school and year. |
| P6 | Gradual expansion to additional subjects and grades | Planned. Expand when evidence of learner demand, curriculum coverage, and delivery capacity supports it. |

Prioritize educational value, learner engagement, and observed use. Use consented, anonymized observations such as where learners get stuck, whether they can resume, and what they do after a hint. Keep subject-specific assessment and feedback where the learning goals differ. Follow [Archive First](product-strategy-v1.md) and retain the [Grade 5 mathematics curriculum roadmap](grade5-curriculum-roadmap-v1.md) for topic coverage and sequencing. Its remaining 18 Mathematics V2 tasks (MA01–18) are pending and do not block routine releases. Their public admission still requires compatible Resume and first Finish when issuance is paused.

## P1 learner experience

The `OT-LEARNER-EXPERIENCE-V2` discovery walked all four courses in local Chromium at 1440 × 960 and 360 × 800. Home made the courses easy to find. The shared solver supported retries, on-demand hints, explanations, and saving and resuming. The walkthrough identified four gaps:

- Summary sent ordinary mathematics learners back to the course picker and offered the other subjects an immediate start outside the course tabs.
- A saved Russian session appeared by name on the literature overview, while the literature Practice tab showed a generic conflict message. Home's current-session link also opened mathematics setup in a fresh profile.
- Mathematics offered 3, 5, or 10 tasks and a separate topic-pack chooser. The other subjects issued three-task plans with no topic chooser and gave little indication of how tasks were selected.
- On mobile, the sampled literature passage pushed the question and answer controls below the first viewport.

### Prioritized slices

1. **P1.1 Finish loop.** Return from Summary to the same course overview or Progress tab. Keep All courses, mathematics pack actions, and saved Summary URLs. Returning to the overview leaves the next start to the learner. [Summary navigation checks](../../src/modules/practice/ui/session-summary.test.tsx).
2. **P1.2 Resume across courses.** Show the saved subject and position on Home, course overviews and Practice conflicts. Reopen the existing draft through the current owner and storage checks.
3. **P1.3 Course starts.** Give saved work priority and explain new practice before it begins. Ordinary mathematics offers 3, 5 or 10 tasks and retains the separate three-task pack chooser. The other courses explain their three-task skill mix and use of completed practice. Individual task browsing remains P2.
4. **P1.4 Mobile tasks.** Show the position in the task header in all courses. Put the literature question above the passage so learners can read with the question in mind.

### P1 Production verification

On December 18, 2026, the exact GitHub `main` SHA `e95987c7c98349bbeaa3eda8a84c7276746b1a8f` was READY in [deployment `dpl_FPXQRFD2JbnDjW3Spi9eSyF7a1bH`](https://vercel.com/semenkrs-projects/olympiad-trainer-v1/dpl_FPXQRFD2JbnDjW3Spi9eSyF7a1bH), project `olympiad-trainer-v1`. The [canonical domain](https://olympiad-trainer-v1.vercel.app) resolved to that deployment. Cookie-free GET requests returned HTTP 200 with expected course labels on Home and all four course overviews. Scoped Vercel queries found zero runtime error/fatal rows and zero HTTP 5xx responses in the checked 30-minute window. The accepted pre-merge Chromium evidence on the same tree covered all four courses at 360 and 1440 px, including Resume, Finish and saved awards. Production verification used read-only requests. The owner accepted this evidence for P1 closure. Legacy project decommissioning is deferred.

## P2 task catalog

Each Grade 5 course links to its catalog from the course overview and navigation. Learners filter by topic, primary skill, training difficulty and completion, then choose a single task or repeat a previous task. Catalog completion uses successful answers from retained recommended history and selected receipts. A correct answer after a full solution has been opened does not mark the task solved. The catalog uses “Без отметки” for tasks without a saved success. Progress links to the solved filter, and History labels self-selected work. Selected work stays separate from recommendation and mastery evidence.

Observed learner feedback after an Informatics Finish was a desire to continue directly from Summary. Summary now offers a prominent same-course action. Russian, Informatics and Literature use their existing recommended planners once the learner follows the link. Ordinary Mathematics opens its length chooser, and completed path packs lead to the next pack or the chooser when the path is complete. The existing Practice boundary resolves any active draft before issuance. Self-selected Summary also offers repeat and catalog navigation. Paused courses retain navigation and Resume through the course overview.

After a correct answer in any course, learners can choose “Разобрать решение” to open the existing reviewed explanation and can continue or Finish without opening it. The server checks the correct answer before returning the explanation. Viewing the explanation after success leaves the original assessment, pre-answer assistance, saved results and XP intact. In Mathematics, opening the explanation closes any unanswered reasoning checkpoint for that task. A checkpoint already saved before the explanation keeps its result.

The [server projection](../../src/modules/practice/server/task-catalog.ts) uses existing bank admission and stable task IDs. It exposes the title and filter metadata. The [selected Practice persistence contract](../04-architecture/server-backed-learner-persistence.md#selected-practice) describes issuance, XP, upgrade and rollback.

### Catalog metadata review

The inventory matches Early Access at 102 mathematics, 60 Russian, 150 informatics and 100 literature tasks. The 18 local mathematics tasks and superseded `lit5-18` remain out of the public catalog. Literature topics come from the reading works used in the task. The other courses group existing skill families under learner-facing topics. Existing Russian, Informatics and Literature training bands are provisional. Mathematics uses the existing editorial capability registry. Its provisional catalog difficulty bands cover supported examples, and other tasks are searchable under “Уровень уточняется”.

| ID or subset | Evidence and catalog decision |
| --- | --- |
| `alternating-queue-swaps` | Each of the eight girls crosses the boys initially ahead of her. A legal adjacent swap removes one such pair, so exhaustive counting by girl gives the number without simulating the queue. Use the counting skill for catalog discovery. |
| `winter-day-number` | Subtract complete months from the given winter day number, then interpret the remainder as a date. This is a conversion between accumulated and component quantities. Use quantity relationships for catalog discovery. |
| `coinciding-seats`, `exact-coin-payments`, `table-impossible-sums` | Numeric patterns with one repeating interval are introductory. Organizing distinct coin-denomination cases is middle. The table problem requires both ruling out an endpoint and constructing the remaining cases, so it is advanced. The levels reflect reasoning demand in the training adaptations. Learner calibration remains open. |
| `inf5-16`, `inf5-28`, `lit5-18` / `lit5-101` | Preserve the reviewed Informatics band changes in the [bank coverage](../02-research/grade5-informatics-olympiad-bank-v2/coverage.md). Keep the earlier Literature ID readable and use the revised interpretation task for new selection, following the [baseline audit](../02-research/grade5-literature-olympiad-bank-v2/baseline-audit.md). |

The two Mathematics catalog corrections preserve the existing planner inputs, task content, assessment, provenance and historical IDs. Broader difficulty calibration, pedagogy and bank changes are deferred to P3.

### P2 verification

Local Chromium covered all four courses at 360 and 1440 px. The walkthrough checked compound filters, keyboard selection, active draft conflicts, Resume from Summary, explicit next Practice, repeat, Finish awards, History, Progress and viewport width. Post-success explanation opened on demand in all four courses without changing the saved answer or assistance facts. Focused mobile checks confirmed that an unanswered Mathematics checkpoint closes across tabs and reload after explanation, and that a selected task can recover a lost solution response and Finish with its recorded assistance. The migration rehearsal used disposable PostgreSQL. Eight historical receipts, episodes and award rows from the released reader had identical pre- and post-upgrade fingerprints. The same reader retained its historical server projections and XP totals after P2 writes and preserved version 6 browser state for reopening in P2.

### P2 Production release

On December 19, 2026, the owner authorized migration 0028 and [PR #167](https://github.com/SemenKr/olympiad-trainer/pull/167) at `b4c751fcfd7f50af910ecfc06279aad9886055b4`. [CI run 50374877900](https://github.com/SemenKr/olympiad-trainer/actions/runs/50374877900) passed. The release recovered from the initial access blocker using the existing Neon owner role and direct verified TLS. The canonical primary branch had a fresh, compute-free recovery branch `br-summer-unit-avx2x90n` at LSN `0/21DCD48`, with expiry on December 20 at 19:08 UTC.

The migration runner added only `0028_selected_practice.sql` to the ledger. Readback confirmed the new table constraints and index, runtime `SELECT` and `INSERT` on the new table, unchanged privileges on existing tables and identical row fingerprints across 11 historical tables. The squash merge `d4649e0e73789930360649abca5d2531a8703254` has the reviewed tree and the expected parent. Git integration deployed it to the canonical [Production domain](https://olympiad-trainer-v1.vercel.app) as [`dpl_FtCQ73nA9KCv75Efq7xjBDm7rLu8`](https://vercel.com/semenkrs-projects/olympiad-trainer-v1/dpl_FtCQ73nA9KCv75Efq7xjBDm7rLu8) in READY state.

Anonymous Production smoke returned HTTP 200 for all four catalogs. Mathematics, Russian, Informatics and Literature returned 102, 60, 150 and 100 task entries respectively, each confined to the five catalog metadata fields. Served client bundles contained Mathematics path continuation, same-course continuation and on-demand explanation. The reviewed mobile and desktop walkthroughs above establish the interactive behavior. Production smoke used GET requests only. The recent deployment-scoped runtime error and HTTP 5xx queries returned no entries.

### Post-P2 Practice rewards

Learner feedback showed that an unsuccessful attempt earned 10 XP under the original participation rule. The follow-up uses [outcome-sensitive XP](../04-architecture/practice-journey-v0.md) across all four courses and Practice modes. Rewards stay separate from mastery and recommendations. Deployment requires the additive 0029 migration via the [Production migration procedure](../05-development/production-release.md#additive-production-migrations-on-neon).

**OT-RELEASE-HARDENING.** The adopted operator workflow and Finish compatibility gate are implemented on the release-hardening branch. Production adoption requires green PR CI, strict main protection and the one-time paused bootstrap. See the [bootstrap and rehearsal](../05-development/production-release.md#one-time-finish-bootstrap).

## P3 metadata and review backlog

The [four-subject release record](../05-development/grade5-four-subject-release.md) documents the 412 released tasks and existing subject reviews. The [mathematics curriculum coverage](../02-research/grade5-curriculum-coverage-v1.md), [Russian practice bank](../02-research/grade5-russian-practice-bank.md), [informatics coverage](../02-research/grade5-informatics-olympiad-bank-v2/coverage.md) and [literature coverage](../02-research/grade5-literature-olympiad-bank-v2/coverage.md) record the current mappings and limits. The [content validator](../../src/modules/practice/server/content-validation.ts) checks structure and hint order. Difficulty calibration, explanatory quality and transfer require educational evidence.

Start P3 from the released versions and existing review records. Prioritize tags that affect selection or progress, difficulty boundaries and prerequisite gaps, then hint steps and explanations where the released review identified friction. Evaluate the documented informatics transfer paths and cross-text literature targets with unaided learner evidence. Record evidence by affected ID and reuse unchanged reviewed material. The [educational review criteria](../../tools/codex/skills/educational-review/SKILL.md) fit the existing Reviewer role, and the [documentation maintenance skill](../../tools/codex/skills/maintain-documentation/SKILL.md) fits the root worker. The audit found no missing skill required for this work.

### P3 explanations and reinforcement

Audit the decisive steps, named methods, typical misconceptions, useful alternative approaches and links to transferable ideas in existing explanations. Start with observed points of friction and keep the reviewed content that already supports those goals.

For each reviewed task, aim for one concise, optional post-solution question about its underlying reasoning method. Inventory the existing reasoning checkpoints, Review tasks, Knowledge Support prompts and cross-task reinforcement pairs before authoring. Reuse items only where their assessed operation, timing and subject conventions fit. The question must have its own assessable response and feedback. It must leave the result and XP of the original task intact. Use subject-specific demands such as a valid mathematical justification, a language counterexample, an algorithm trace or a textual anchor. Avoid repeating the original answer or attaching a generic quiz. Record coverage and gaps by task ID, method and evidence type. Apply the [educational review criteria](../../tools/codex/skills/educational-review/SKILL.md#acceptance-criteria).

### P4 transfer practice

Distinguish four evidence levels. Recall retrieves a fact or step. Conceptual understanding explains when and why the method works. Near transfer uses the same reasoning on a new representation, example or constraint. Independent mastery requires consistent unaided reasoning on new tasks, with appropriate coverage and delayed evidence. Keep assistance and prior exposure visible in the evidence. A post-solution question supports learning and remains separate from mastery.

After reinforcement, offer a reviewed transfer task where a suitable unseen target exists and the learner chooses to continue. Reuse existing transfer links, confirm the invariant and changed demand, and assess the transfer attempt separately. Keep recommendations, mastery and reward rules separate. P3 defines and reviews the content and evidence types. P4 uses those evidence types for eligibility and next-work suggestions under the approved subject policies.
