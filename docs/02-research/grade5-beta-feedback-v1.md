# Grade 5 beta feedback and Informatics audit

## Learner feedback

One Grade 5 learner reported a positive overall experience and found Literature engaging. They found some Informatics tasks too easy and some hints insufficient. They reported that, after a correct Informatics answer, continuing failed repeatedly until they reloaded the session. The report did not name the tasks or hints involved.

## Informatics progression

The [30-task bank](grade5-informatics-practice-bank.md) contains 12 introductory, 11 intermediate and 7 advanced tasks by the current training bands. All six data and sequence tasks are introductory. The first three-task session asks learners to read the third signal (INF5-01), trace three commands (INF5-07), and substitute three codes (INF5-13). All three tasks are introductory.

The [current planner](../../src/modules/practice/application/russian-practice-planner.ts) rotates skills and favors unseen tasks, then lower bands within a skill. An unassisted success makes advanced tasks eligible in that skill, but the sort still places unseen lower-band tasks first. In a deterministic walkthrough on `4fd86e6` with each planned task answered correctly on the first try without hints, the first advanced task is INF5-27 in session 5. This illustrates the selection policy. It does not measure how long actual learners take to reach harder tasks.

## Hint quality

The bank has three ordered hints per task. Some already offer an executable method. INF5-14 reduces the code-counting task to moving the single zero. INF5-28 asks the learner to split paths by first move, then shows why one branch is blocked. Other ladders offer less help at the point where a learner may be stuck. INF5-01 largely repeats the operation of counting to three. INF5-21 says to compare routes into В but leaves the learner to decide what to record and how to combine that cost with the final edge. INF5-30 points to the midpoint and mentions remaining capacity, but gives no small worked case for reasoning about a guarantee.

## Proposals for adoption

1. **Introduce one transfer task earlier.** Keep an introductory entry point, then pilot an earlier intermediate task after a first-try unassisted success in the same skill. For example, after INF5-07 (trace the commands forward), offer INF5-08 (reverse the commands from a known output) at the next executor slot. For the introductory-only data strand, prototype a task with requests А, Б, А, В, Б, А and a store that can hold results for two letters. On a miss, store the new result and, if full, remove the result used least recently. On a hit, mark that result as most recently used. Ask learners to record the two letters after each request and count the misses. Compare first-attempt success and hint use during a pilot before changing selection.
2. **Make the later hint a concrete step the learner can finish.** For INF5-21, an example ladder is “От какой из двух вершин можно сделать последний шаг в Г?” → “Сделай две строки: через Б и через В. Запиши в каждой длину пути до вершины и длину последнего участка.” → “Для строки через В сравни 5 и 2 + 1. Прибавь длину В–Г к меньшему числу и сравни со строкой через Б.” For INF5-30, use the range 1–3 as a worked parallel case. Guess 2 first and name the only remaining number if the first guess misses. Then ask the learner to work out how many candidates fit on each side with three attempts left. Check whether learners can explain their next step after each hint, and keep the full answer for the solution.

Both proposals are pending adoption. The audit uses the current repository bank and planner together with the single anonymized report.
