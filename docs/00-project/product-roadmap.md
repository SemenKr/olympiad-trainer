# Product roadmap

The owner approved this priority order on December 18, 2026. Production Early Access serves four Grade 5 courses. The [released scope](../05-development/grade5-four-subject-release.md) contains 412 tasks across mathematics (102), Russian (60), informatics (150), and literature (100). [PR #162](https://github.com/SemenKr/olympiad-trainer/pull/162), its [CI run](https://github.com/SemenKr/olympiad-trainer/actions/runs/50135104847), and the [live artifact](https://vercel.com/semenkrs-projects/olympiad-trainer-v1/DAmrNnGpwW1QY16ZYES8hoyUARvZ) record the release evidence.

| Priority | Outcome | Status and next action |
| --- | --- | --- |
| P0 | Stable Production and simple, frequent releases | Early Access is live. Use the approved [GitHub Flow delivery workflow](../05-development/production-release.md). Confirm branch protection and verify the first owner-approved automatic release. |
| P1 | Unified experience across all four subjects | Next. Investigate course navigation, recommended practice, topic selection, Resume, and mobile usability. Plan the smallest complete improvement from observed learner friction. |
| P2 | Task catalog and individual task selection | Planned. Make tasks discoverable through difficulty and progress filters while preserving existing course routes. |
| P3 | Learning quality | Planned. Improve progressive hints, meaningful error feedback, reinforcement, and knowledge transfer. Continue pedagogical calibration during Early Access. |
| P4 | Adaptive practice and personalized trajectories | Planned. Adaptive Mathematics V2 remains pending. Production uses fixed Mathematics V1. V2 does not block routine releases. |
| P5 | Preparation for specific olympiads and selective school entrance examinations | Planned. Build around verified requirements from the target competition or school and year. |
| P6 | Gradual expansion to additional subjects and grades | Planned. Expand when evidence of learner demand, curriculum coverage, and delivery capacity supports it. |

Prioritize educational value, learner engagement, and observed use. Use consented, anonymized observations such as where learners get stuck, whether they can resume, and what they do after a hint. Keep subject-specific assessment and feedback where the learning goals differ. Follow [Archive First](product-strategy-v1.md) and retain the [Grade 5 mathematics curriculum roadmap](grade5-curriculum-roadmap-v1.md) for topic coverage and sequencing. Its remaining 18 Mathematics V2 tasks (MA01–18) are pending and do not block routine releases. Their public admission still requires compatible Resume and first Finish when issuance is paused.

## Next implementation task

`OT-LEARNER-EXPERIENCE-V2` starts after delivery adoption. Walk the actual desktop and mobile experience in all four courses, including choosing a course, starting recommended practice, finding available topic choices, resuming, completing a session, and reading progress. Record what learners can do today and the most consequential gaps. Propose a minimal vertical slice grounded in those observations before implementation.

Update the affected roadmap row after meaningful work. Record its actual status, link to relevant verification evidence, and state any blocker and the next action. The existing curriculum and research documents keep their detailed evidence.
