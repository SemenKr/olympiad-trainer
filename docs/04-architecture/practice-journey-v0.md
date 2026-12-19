# Practice Journey v0

## Product contract

Practice Journey records participation in explicitly finished Practice
sessions. It is separate from capability evidence, `adaptiveFacts`, adaptive
precedence and Durable Practice History. XP never describes mastery or skill.
No XP appears in an active problem. The same rules apply in recommended, self-selected, Pack, Review, Transfer and Exploration Practice. Simulation remains outside the XP ledger.

A correct answer earns 10 XP without pre-answer assistance, including after incorrect retries, or 5 XP with hints. Unsolved, skipped and pre-answer solution-assisted tasks earn zero. Optional explanations viewed after a correct answer leave the reward intact. Checkpoints and Knowledge Support do not add XP. A repeat earns the positive difference from the best reward already recorded for that learner, course and task.

Milestones are derived from cumulative XP at 10 (`Первый шаг`), 50 (`50 XP
практики`) and 100 (`100 XP практики`). XP continues after 100; v0 has no later
milestone.

## Persistence and Finish

The existing explicit Finish validates the completed episode, locks the learner
and writes its immutable Finish receipt in one transaction. The same transaction
inserts one `practice_journey_awards` row keyed by learner and session. The
award is calculated from the validated episode facts, and the row stores the
earned amount, the cumulative total at Finish and any newly crossed milestone.
An identical receipt retry returns that same row, so it cannot award XP twice.
Failed transactions commit neither receipt nor reward. Sessions without a
completed episode receive no Journey award.

The award table is independent of completed-episode retention. Its rows are not
pruned when Durable Practice History drops older episodes. Current Home and
Progress totals sum the award ledger; Summary reads the immutable per-session
reward snapshot. No XP is written to capability buckets or adaptive learner
columns, and Journey reads do not participate in adaptive selection.

New server-backed latest local Summary records store the completed session ID
alongside their task results. Capability verification and Journey lookup use that
same record; the URL session query cannot select a different reward. Home links
carry the persisted completed session ID. Legacy array-only Summary records remain
readable without attaching a Journey reward, including during pending Finish
recovery.

Migration: `db/migrations/0008_practice_journey.sql`.

## Outcome-sensitive XP transition

Migration [0029](../../db/migrations/0029_practice_task_xp.sql) adds nullable task details to the existing award row. Every newly accepted Finish with an episode uses the new policy, including Practice opened before the release. Selected Practice also checks recorded server activity and uses its hint count when the reported facts omit an exposure. Other modes retain their existing validated Finish facts, including the assistance state carried by open drafts. Each row lists the task-level increments actually paid and any newly recognized historical caps for its course. The existing authenticated learner row lock serializes Finish across sessions and modes. The award and receipt commit in the same transaction. The receipt hash and replay contract stay unchanged.

A null detail identifies a pre-policy award. Its original award, total and receipt are preserved. Before pruning history, the first qualifying new Finish for that course recognizes a historical task cap of 10 only when the retained episode or selected receipt identifies the eligible tasks and the old aggregate exactly matches the expected participation awards. A positive old aggregate without matching facts remains in total XP and contributes no task cap. The recognized caps are persisted in the new award row, so later history pruning cannot restore reward eligibility. A task with no attributable earlier reward can earn its first outcome-based XP under the new rule.

On application rollback, leave the additive column in place. The P2 reader keeps reading existing History and XP totals and replaying original awards. The old writer implements the participation policy. Before activating the new reward policy, confirm that only a compatible writer can accept new Finishes. If rolling back to P2, pause Finish writes until a compatible writer is restored. Existing awards remain readable during rollback.
