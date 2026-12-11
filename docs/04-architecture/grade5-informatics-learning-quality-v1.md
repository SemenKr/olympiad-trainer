# OT-INFORMATICS-LEARNING-QUALITY-V1

**Proposed for adoption.** Baseline `6c52bef`, the merge of PR #144. This slice covers Grade 5 Informatics Practice. It combines one earlier executor transfer, two original Data and Sequence tasks, and three revisions to existing hint ladders. [Anonymized beta feedback and audit](../02-research/grade5-beta-feedback-v1.md) · [Adopted Informatics design](grade5-informatics-v1-design.md)

## Earlier transfer

Keep the introductory first session, INF5-01, INF5-07 and INF5-13. After a completed session records an unaided correct first valid submission on INF5-07, offer the existing intermediate INF5-08 in the next fresh plan whose normal selection includes an executor slot, if INF5-08 has never appeared in a completed result. INF5-07 asks learners to trace an executor forward. INF5-08 asks them to infer the starting number and check it by running the commands forward. This changes the direction of reasoning while keeping the representation and arithmetic familiar.

Keep the existing 30 tasks as the input to ordinary Informatics selection. Make INF5-31 and INF5-32 available through the transfer rule in this slice. After ordinary selection, allow one eligible same-skill substitution at its existing position. In order, consider INF5-07 → INF5-08, INF5-04 → INF5-31 and INF5-31 → INF5-32. In every pair, require the same first-valid-submission success without hints or a solution on the prerequisite, and a target absent from completed results. If the target already occupies its slot, keep it there and count it as the session's transfer. If the prerequisite, target or same-skill slot makes the pair ineligible, consider the next pair. Use completed course history as evidence and evaluate only on a new reservation. Preserve skill rotation, three distinct tasks, and the existing selections for other courses. A skipped task, assisted solve, or correct retry keeps ordinary access to the existing breadth and reinforcement path. The transfer rule leaves those paths available without an extra assessment, setting or time requirement.

## Data and Sequence tasks

The current strand contains six introductory tasks. Add the following two intermediate tasks with new IDs and retain all six entry points. Both tasks ask the learner to record how the state changes, building on the simple distinct-letter archive in INF5-04.

| Proposed task | Learner example and checked result | Hint ladder in reveal order |
| --- | --- | --- |
| INF5-31 · Filter, then keep first occurrences | «Датчик прислал 2, 5, 2, 7, 6, 5, 4, 7, 8. Записывай только числа от 4 до 7 включительно. Каждое подходящее число записывай один раз, при первом появлении. Выбери итоговую строку.» Offer `5 7 6 4` (correct), `4 5 6 7` (sorted), `6 5 4 7` (last occurrences), and `5 7 6 5 4 7` (repeats retained). One option ID forms the exact answer set. | «Найди первое число, которое проходит фильтр.» → «Иди слева направо. Для каждого числа проверь границы и есть ли оно уже в записи.» → «Начало записи — 5, 7. Продолжи с числа 6 и отдельно проверь вторую пятёрку.» |
| INF5-32 · Trace a two-entry store | «Приходят запросы А, Б, А, В, Б, А. Память пуста и хранит результаты для двух букв. Если результат уже есть, вычислять его не нужно, а буква становится самой недавно использованной. Если результата нет, вычисли и сохрани его как самый недавний. Если оба места заняты, сначала убери результат буквы, которую использовали раньше другой. Сколько вычислений потребуется?» Correct integer is **5**. Only the third request reuses a result. After that request, the order from most recent is А, Б. The next three orders are В, А → Б, В → А, Б. | «После каждого запроса записывай, результаты каких букв остались в памяти.» → «В первом столбце пиши самую недавнюю букву. Рядом отмечай, пришлось ли вычислять результат.» → «После первых двух запросов порядок Б, А. Третий запрос использует готовый результат и меняет порядок на А, Б. Реши, для какой буквы освободить место при следующем запросе.» |

INF5-31 combines two familiar rules and checks their order of application. INF5-32 adds a changing order and distinguishes reusing a result from computing one. Both can be solved on paper using the supplied rules and familiar words.

## Existing hint revisions

| Task | Proposed focus → strategy → next step |
| --- | --- |
| INF5-08 | «Начни с 19. Какая команда была последней?» → «Отмени её обратным действием, затем отмени удвоение.» → «После отмены последней команды получишь 19 − 5. Какое число нужно удвоить, чтобы получить этот промежуточный результат? Проверь его прямым ходом.» |
| INF5-21 | «Через какие две вершины можно сделать последний шаг в Г?» → «Сделай две строки, через Б и через В. В каждой запиши длину пути до этой вершины и длину последнего участка.» → «Чтобы дойти до В, сравни 5 и 2 + 1. Добавь длину В–Г к меньшему числу и сравни результат со строкой через Б.» |
| INF5-30 | «При промахе останется только одна из двух частей отрезка. Как не оставить слишком большую часть?» → «На отрезке от 1 до 3 сначала назови 2. После промаха останется одно число, которое можно назвать второй попыткой.» → «Сделай таблицу с числом попыток и числом кандидатов, для которых можно гарантировать победу. Начни с одной попытки и одного кандидата. В каждой новой строке учти названное число и две части, на которых действует предыдущая строка. Примени таблицу к отрезку задачи.» |

Each ladder moves from identifying what matters to constructing a representation to doing one useful step. The learner still performs the decisive calculation or comparison. Keep the existing reveal order, retry gates and separate full solution.

## Acceptance before release consideration

1. **Selection.** Pin the current first session. With its three first-valid-submission unassisted successes, the next plan includes INF5-08 in its executor slot while the other two slots match the baseline. Test no qualifying result, assisted success, success after retry, an already-seen target, a missing same-skill slot, and simultaneous eligible pairs. The planner issues a deterministic three-task plan with distinct skills and one transfer at most. Demonstrate INF5-04 → INF5-31 → INF5-32 with completed history and confirm other courses return their pinned plans.
2. **Content and accessibility.** Independently solve each new task and check the distractors, keys and revised hints. Confirm both response types work with keyboard and on a narrow phone. In a small supervised trial, include at least two beginners and two learners comfortable with the starter tasks. Ask learners to explain their next action after each hint. Require each new task to be completed by at least one learner after at most the third hint, with an explanation of the decisive step. Revise any hint that gives away the answer or repeatedly leaves learners unsure what to do. Record first attempts, hint level reached and observed sticking points without identifiers. Treat the trial as a comprehension check.
3. **Compatibility.** Keep existing task IDs, titles, answer keys and hint IDs and levels. Use the existing response formats and V4 plan and Finish contracts, with issued plans remaining authoritative on resume and replay. Exercise old drafts, pending Finish, history and XP, including byte-identical replay and one award. New IDs require compatible readers before the course can issue them. A rollback must retain a reader that recognizes any already-issued IDs. Preserve learner-safe payloads, server-side grading and original provenance. Keep Practice and Simulation behavior separate.

## Adoption decision

Adopt the selection rule, both task drafts and the five hint ladders as one bounded slice. Educator and learner checks precede any release decision.
