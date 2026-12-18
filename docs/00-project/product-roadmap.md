# Product roadmap

The owner approved this priority order on December 18, 2026. Production Early Access serves four Grade 5 courses. The [released scope](../05-development/grade5-four-subject-release.md) contains 412 tasks across mathematics (102), Russian (60), informatics (150), and literature (100). [PR #162](https://github.com/SemenKr/olympiad-trainer/pull/162), its [CI run](https://github.com/SemenKr/olympiad-trainer/actions/runs/50135104847), and the [live artifact](https://vercel.com/semenkrs-projects/olympiad-trainer-v1/DAmrNnGpwW1QY16ZYES8hoyUARvZ) record the release evidence.

| Priority | Outcome | Status and next action |
| --- | --- | --- |
| P0 | Stable Production and simple, frequent releases | Automatic delivery verified. [PR #164](https://github.com/SemenKr/olympiad-trainer/pull/164) passed [CI](https://github.com/SemenKr/olympiad-trainer/actions/runs/50301500341) and merged to `main` at `0a60eb2`. The matching [automatic Production deployment](https://vercel.com/semenkrs-projects/olympiad-trainer-v1/dpl_6kKgB3RVmuH4r2MsQyFzQEe9MCu3) reached READY with the canonical domain assigned on December 18, 2026. Follow the [GitHub Flow delivery workflow](../05-development/production-release.md). Current enforcement of `main` branch protection could not be independently confirmed. |
| P1 | Unified experience across all four subjects | P1.1 is live after [PR #165](https://github.com/SemenKr/olympiad-trainer/pull/165) and its [verified Production release](https://vercel.com/semenkrs-projects/olympiad-trainer-v1/dpl_hiFcUP4dZCCHdG9v62fWxhipnDH9). P1.2–P1.4 are the integrated candidate for review and CI. [Findings and slices](#p1-learner-experience). |
| P2 | Task catalog and individual task selection | Planned. Make tasks discoverable through difficulty and progress filters while preserving existing course routes. |
| P3 | Learning quality | Planned. Improve progressive hints, meaningful error feedback, reinforcement, and knowledge transfer. Continue pedagogical calibration during Early Access. [Metadata and review backlog](#p3-metadata-and-review-backlog). |
| P4 | Adaptive practice and personalized trajectories | Planned. Adaptive Mathematics V2 remains pending. Production uses fixed Mathematics V1. V2 does not block routine releases. |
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

After the integrated candidate passes review and CI, the next action is owner approval for release. Keep the existing curriculum and Archive First strategy throughout P1.

## P3 metadata and review backlog

The [four-subject release record](../05-development/grade5-four-subject-release.md) documents the 412 released tasks and existing subject reviews. The [mathematics curriculum coverage](../02-research/grade5-curriculum-coverage-v1.md), [Russian practice bank](../02-research/grade5-russian-practice-bank.md), [informatics coverage](../02-research/grade5-informatics-olympiad-bank-v2/coverage.md) and [literature coverage](../02-research/grade5-literature-olympiad-bank-v2/coverage.md) record the current mappings and limits. The [content validator](../../src/modules/practice/server/content-validation.ts) checks structure and hint order. Difficulty calibration, explanatory quality and transfer require educational evidence.

Start P3 from the released versions and existing review records. Prioritize tags that affect selection or progress, difficulty boundaries and prerequisite gaps, then hint steps and explanations where the released review identified friction. Evaluate the documented informatics transfer paths and cross-text literature targets with unaided learner evidence. Record evidence by affected ID and reuse unchanged reviewed material. The [educational review criteria](../../tools/codex/skills/educational-review/SKILL.md) fit the existing Reviewer role, and the [documentation maintenance skill](../../tools/codex/skills/maintain-documentation/SKILL.md) fits the root worker. The audit found no missing skill required for this work.
