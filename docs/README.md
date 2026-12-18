# Документация Olympiad Trainer

Start with the [canonical product roadmap](00-project/product-roadmap.md) and the [Production delivery runbook](05-development/production-release.md). Earlier release and research documents retain evidence for their own versions.

- [00-project](00-project/) — [видение многопредметной платформы](00-project/project-vision.md), [Archive First and learning strategy](00-project/product-strategy-v1.md) и [план Mathematics V2](00-project/grade5-curriculum-roadmap-v1.md).
- [02-research](02-research/) — исследование задач ВсОШ, навыков, learning evidence, recommendation/review моделей и [Learner Validation v0](02-research/learner-validation-v0.md).
- [03-ux](03-ux/) — пользовательские сценарии и актуальные UX-контракты, включая [Finish & Encouragement UX v0](03-ux/finish-encouragement-v0.md) и [сравнение интерфейса до и после UI polish v1](03-ux/ui-polish-v1.md).
- [04-architecture](04-architecture/) — принятые domain/architecture контракты, включая Durable Practice History, Knowledge Support, [Practice Journey v1](04-architecture/practice-journey-v1.md), Review / Reconfirmation и Olympiad Simulation.
- [05-development](05-development/) — процесс разработки и Agent System.

Learning Path v1: [архитектурный контракт](04-architecture/learning-path-v1.md), [UX-контракт](03-ux/learning-path-v1.md). Merged в `main` (PR #72, `979887b`); статус конкретного деплоя проверяется отдельно.

Adaptive Practice v1: [принятый контракт следующей полезной задачи](04-architecture/adaptive-practice-v1.md) — три существующих носителя, объяснимый детерминированный выбор, фактические Finish-маркеры и совместимость со старой историей. Заменяет правила выбора adaptive v0; результат не является оценкой знаний.

Adaptive Practice v2: [реестр навыков и совместимость планов](04-architecture/adaptive-practice-v2-foundation.md) и [правила подбора и обратной связи](04-architecture/adaptive-practice-v2-policy.md). Адаптивный старт в Production выключен.

Adaptive v1 release: [expand–migrate–contract procedure](05-development/adaptive-v1-expand-release.md) and [Stage A evidence](05-development/adaptive-v1-stage-a-evidence.md).

Olympiad Foundations: [исследовательский прототип v0.1](02-research/olympiad-foundations-prototype-v0.1.md) и [карточки примеров](02-research/olympiad-foundations-learner-cards-v0.1.md). Кандидат для проверки понятности подхода; не принятая учебная программа или production-функция.

Следующее наблюдение за новичком: [полевой лист LV-03](02-research/learner-validation-lv03-field-sheet.md) для печати и краткой записи по действующим протоколам.

Learner Identity & Recovery v1: [принятый архитектурный и продуктовый контракт](04-architecture/learner-identity-recovery-v1.md) и [production runbook](05-development/recovery-production-runbook.md). Recovery v1 выпущен в controlled canonical-host production; конфигурация и результаты релиза: [production runbook](05-development/recovery-production-runbook.md#current-production-release-record).

Content authoring: [Content Pipeline v1](05-development/content-pipeline-v1.md).

v1 technical RC: [release rehearsal and minimum suite](05-development/v1-technical-rc-runbook.md).

M2 local integration: [scalability and canonical lifecycle acceptance](05-development/m2-integration-scalability-acceptance.md).

Public attribution and rights gates: [Content Sources & Attribution v1](05-development/content-sources-attribution-v1.md).

Математика 5 класса — первый полный учебный маршрут для олимпиад и вступительных испытаний. Исторические материалы включают [матрицу для 60 задач](02-research/grade5-curriculum-coverage-v1.md) и [анализ пробелов](02-research/grade5-curriculum-gap-analysis-v1.md). Учебная приёмка и выпуск учитывают [карту прав и замен](02-research/grade5-math-v2-eligibility.md).

Visual Reasoning v1 (local Pack S integration; human release gates open): [three problems, SVG prototypes and learner criteria](02-research/visual-reasoning-v1.md), [adopted technical direction](04-architecture/original-content-visual-slice-v1.md), [implementation evidence and release gates](05-development/visual-reasoning-v1-implementation.md).

Grade 5 S/T beta: [learner-journey hardening and supervised pilot checklist](05-development/grade5-beta-journey-hardening.md).

Реализованная основа предметных тренировок 5 класса. [subject selection, architecture and acceptance criteria](04-architecture/grade5-multi-subject-foundation.md) and [30 original Russian language problems with solutions](02-research/grade5-russian-practice-bank.md).

Grade 5 Informatics Practice V1. [implementation walkthrough and release gates](05-development/grade5-informatics-v1.md).

Grade 5 Literature Practice V1. [approved design and research](04-architecture/grade5-literature-v1-design.md) and [30 tasks with sources, hints and answers](02-research/grade5-literature-practice-bank.md).

Grade 5 Russian Practice V1. [implementation walkthrough and release gates](05-development/grade5-russian-v1.md).

[Сводка готовности четырёх курсов 5 класса](05-development/grade5-four-subject-release.md) содержит инвентарь, ограничения публикации и сценарий локальной проверки.

Предметные тренировки имеют отдельные технические проверки, решения об учебной приёмке и допуски к выпуску. Статусы Informatics и Literature V2 описаны в [сценарии защищённой проверки](05-development/grade5-v2-beta-readiness.md). Будущие классы и симуляции вступительных испытаний указаны в [видении платформы](00-project/project-vision.md#направления-развития-платформы).

Сопровождение документации при существенных изменениях описано в [навыке Implementer](../tools/codex/skills/maintain-documentation/SKILL.md).
