# Olympiad Trainer

## Что это

A multi-subject platform for olympiad and selective school entrance preparation. Mathematics was the first Grade 5 route, based on VSOSh and selective school entrance tasks. Learners work independently and open help when needed.

## Основной пользовательский цикл

Ученик выбирает обычную тренировку или доступное действие на Главной/в Прогрессе → решает задачу → при желании использует поддержку или подсказки → проверяет ответ → при необходимости открывает разбор → завершает эпизод и видит результат. История, адаптивные предложения и Review используют отдельные ограниченные правила и не означают mastery или забывание.

Отдельно доступна олимпиадная симуляция: фиксированные четыре задачи на 45 минут, свободные черновики рассуждений, навигация между задачами, серверный дедлайн и восстановление попытки. До Finish в ней нет подсказок, решений, автоматической проверки, Progress-вклада или XP; после завершения доступны защищённые эталонные разборы.

## Состояние проекта

### Реализовано

- **Fullstack MVP:** production-продукт с PostgreSQL persistence и Progress, основанным на проверенных свидетельствах.
- **Контент и обычные Packs:** в каталоге на `bec3fec` 102 задачи по математике для 5 класса. Из них 96 входят в 32 набора, шесть относятся к отдельным маршрутам. Поддерживаются числовой ответ и точный выбор вариантов.
- **Practice и адаптивность:** Durable Practice History; [Adaptive Practice v1](../04-architecture/adaptive-practice-v1.md) выбирает одну объяснимую следующую задачу на Главной и в Прогрессе из двух путей переноса и одного пути исследования. Выбор опирается на сохранённые факты, не означает mastery; ручной выбор Pack и Learning Path остаются доступны.
- **Поддержка и участие:** Knowledge Support v0 для одного носителя; Practice Journey v1 показывает XP, уровни пути и медали участия, отдельно от свидетельств способностей.
- **Review / Reconfirmation v0:** отдельная попытка по одному носителю с серверной связью с исходным эпизодом; без вклада в адаптивность или mastery.
- **Olympiad Simulation v0:** отдельная 45-минутная попытка из четырёх задач со свободными рассуждениями, серверным временем, resume/recovery и защищёнными разборами после Finish; она не изменяет Practice evidence, Review, adaptive facts или Journey XP.
- **Learner UX v1:** Главная и выбор Pack, Practice shell, Summary/Progress и Simulation приведены к единой адаптивной структуре без изменения принятых learning/domain контрактов.
- **Finish & Encouragement UX v0:** завершение Practice сделано явным в основном flow, а Summary получил process-focused encouragement без оценки способностей.

Подробные принятые границы описаны в [архитектурных контрактах](../04-architecture/), а актуальные интерфейсные решения — в [UX-документации](../03-ux/).

### Early Access and product priorities

Grade 5 Early Access is live across mathematics, Russian, informatics, and literature. See the [canonical product roadmap](product-roadmap.md) for current priorities and the [release scope and evidence](../05-development/grade5-four-subject-release.md) for task admission. Compatibility checks cover saved progress, Finish, history, and rollback. Subject-specific assessment and learning behavior remain in their individual contracts.

The original Product 1.0 mathematics launch and its 100-task admission criterion are recorded in the [historical strategy](product-strategy-v1.md#historical-product-10-record). The [Mathematics V2 curriculum roadmap](grade5-curriculum-roadmap-v1.md) retains its 120, 156, 198, and 240 task milestones as coverage targets. Use the [Production runbook](../05-development/production-release.md) for the current delivery policy.

### Направления развития платформы

- Сверять навыки для олимпиад и вступительных испытаний с материалами организаторов и школ. Учитывать требуемый ход решения, формат ответа и критерии оценки.
- Развивать информатику, русский язык и литературу с отдельными учебными целями. Следующие классы включать по принятой программе после предметной приёмки.
- Развивать симуляции с правилами конкретного испытания для времени, помощи и завершения. Согласовывать новые форматы по предметам и вступительным испытаниям отдельно от математической практики.

## Неизменные принципы

- AI не является источником математической истины; происхождение задачи и наша учебная интерпретация различаются.
- Ученик сохраняет самостоятельность: поддержка открывается явно, полное решение не показывается преждевременно.
- Подсказки и факт открытия решения сохраняются как факты поддержки; корректность отдельно от самостоятельности.
- История, вовлечённость, адаптивные факты и знания имеют разный смысл. Не заявлять mastery, слабость или забывание без соответствующего принятого основания.
- Journey XP, уровни и награды отражают участие, а не математический уровень.
- Simulation остаётся отдельным режимом честной практики, а не источником автоматической оценки или скрытой аттестации.
- Сохранять спокойный доступный мобильный UX, проверку на границах системы и простую архитектуру без преждевременных абстракций.

Текущие границы поведения и принятые решения: [индекс документации](../README.md).
