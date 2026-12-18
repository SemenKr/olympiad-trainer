# Olympiad Trainer — Codex Guide

## Mission

Olympiad Trainer is a portfolio-quality web application for systematic olympiad preparation.
Start with the four Grade 5 courses, preserve the mathematics curriculum and Archive First strategy, and help learners solve independently.
The project must be useful to students and demonstrate strong frontend/fullstack engineering.
The primary user is a school student; calm, accessible mobile UX is a product requirement.

## Source of truth

This file is global guidance and navigation, not complete project documentation.

- [README.md](README.md): repository overview.
- [docs/README.md](docs/README.md): documentation index.
- [Product roadmap](docs/00-project/product-roadmap.md): canonical product priorities and next implementation task.
- [Production delivery](docs/05-development/production-release.md): approved Git and release workflow, including its adoption status.
- [Project vision](docs/00-project/project-vision.md): product goals and scope.
- Relevant docs/: research, product, architecture and decisions.
- [Agent System v2](docs/05-development/agent-system.md): roles, orchestrated workflow, handoffs and preserved project conventions.
- [Skill sources](tools/codex/skills/): focused reusable workflows; repository-local, not globally installed.

Search headings/symbols first, then read relevant sections; load large documents/logs in full only for a concrete need. Reuse unchanged references already in context.
On coordinated resume, discover `.agent-tasks/<TaskID>.md` before reporting missing context and apply the [resume procedure](docs/05-development/agent-system.md#local-task-capsule-and-resume).
Use supplied evidence and targeted searches before repeating exploration.
Current explicit task instructions take precedence over this guide and skill procedures.
Report conflicts between authoritative documents instead of silently choosing one.
Skills do not approve scope, product requirements, architecture or Git actions.

## Working style

Check repository state, relevant evidence and task scope before changes.
Read the product roadmap before relevant product or delivery work. Follow its approved priorities and deliver the smallest complete, independently reviewable slice of learner value. Obtain owner approval for significant scope or strategic changes.
Within that slice, keep the diff focused: use existing conventions and avoid unrelated changes.
Prefer simple production-like solutions and explicit trade-offs over artificial task fragmentation.
Do not expand scope, invent requirements, add unrelated refactors or speculative abstractions.
Do not create hypothetical placeholder files, duplicate concepts or unnecessary boilerplate.
Do not add dependencies without a concrete demonstrated requirement and authorization.
Continue useful authorized work; ask only for missing decisions that block dependent work.
Routine choices inside approved scope do not require repeated approval.
Report unrelated issues or concurrent changes; never overwrite another worker's work.

## Architecture principles

Prefer a modular monolith until separate services have a demonstrated need.
Domain/business logic must not depend on React, Next.js APIs, database clients or browser APIs.
Separate framework, application, domain and persistence concerns only where useful.
Avoid layers created only to satisfy patterns and empty architectural scaffolding.
Stack, persistence and implementation conventions are in [Agent System v2](docs/05-development/agent-system.md#preserved-project-conventions), not reusable skills.
Architectural proposals require human adoption before dependent implementation.

## Domain and content

Keep four categories distinct:

- Source metadata: facts from the original source, including year, stage, region and task number.
- Content: statement, media, answer options and official answer/solution.
- Semantics: our domain, skill, method and concept interpretation.
- Training data: hints, training difficulty, mastery/recommendation information.

Our classification is not official VSOSh metadata unless the source explicitly establishes it.
Preserve provenance; never derive training difficulty from official numbering.
Do not assume one simple answer format or one canonical answer without evidence.
Do not convert interpretation into fact or present provisional taxonomy as final.
AI is not the source of truth for mathematical correctness.
Prefer references and short descriptions; bulk copying needs explicit scope and rights review.
Full copyrighted statements require a permitted, explicit need.
Training and simulation differ; preserve applicable official constraints in simulation.
Help the learner think, encourage retries, and avoid premature full solutions.
Learning/UX details remain authoritative in Agent System v2 and project vision.

## Quality expectations

Validate inputs at system boundaries and never rely solely on client validation.
Accessibility, responsive behavior and loading/error/empty states are requirements.
Test relevant business behavior and regressions; do not add meaningless coverage tests.
Run checks appropriate to the change and report tested, inferred and untested areas honestly.
Do not invent APIs, tool capabilities, facts, completed work or test results.
Follow the [implementation conventions](docs/05-development/agent-system.md#implementation-quality) for types, components, forms and test selection.

Use English for developer-facing code and documentation and Russian for learner-facing UI. Explain significant frontend decisions and trade-offs concisely so the owner can learn from them.

## Hosted Preview operations

Routine delivery uses local verification and CI. For an authorized hosted Preview, check the linked Vercel project and team IDs against the intended existing project and confirm the Preview target. For database checks, pass credentials through a child process environment, capture both output streams and emit only allowlisted status fields. Use a scoped runtime role and keep database owner and migration credentials outside deployments.

## Git safety

Work in the existing repository directory opened in WebStorm by default. Make all edits there so changes are immediately visible in the IDE.
Before each new implementation task, check Git status and create or switch to a dedicated task branch from the correct baseline. Never implement directly on main. Base feature branches on `main` and open PRs back to `main`. Require green GitHub CI and explicit owner approval before merging. The merge triggers automatic Vercel Production delivery.
Do not create separate Git worktrees unless explicitly requested.
Never discard, reset, stash or overwrite uncommitted changes without owner approval. If the working tree is dirty and switching branches is unsafe, stop and report the conflict.
Do not commit, push, merge or create PRs without authorization in the current task. Do not delete branches or rewrite/amend history without explicit authorization.
Verify the active branch before Git mutations; protect unrelated work and stage or commit only authorized files.
Never force-push without explicit authorization.
At completion, show the active branch, changed files, Git diff and verification results.
A role handoff or READY/PASS status is not Git authorization.
Do not send messages or publish externally without explicit authorization.

## Documentation and roles

Keep durable product and architecture decisions in docs/, not skills or code comments.
Use research documents for evidence, product documents for behavior, architecture docs for design.
Use ADRs for consequential durable choices, not trivial details.
At completion, update affected roadmap status, evidence links, blockers, and next action. Reuse applicable evidence and keep documentation consistent with the shipped behavior.
Choose [execution mode](docs/05-development/agent-system.md#execution-mode): small low-risk work is direct, without orchestration/capsule/Reviewer; normal implementation uses root worker + one narrow independent Reviewer. Explicit review/resume requirements take precedence. Direct work follows this guide without loading workflow docs unless needed.
Planner and Reviewer are strictly read-only. Reviewers report required documentation corrections for the root worker to make.
Researcher, Architect and QA are read-only by default with only their documented scoped exceptions.
Implementer changes only approved files and cannot change product requirements. When independent review is required, author validation cannot replace it.
Multi-agent work requires explicit authorization and safe task/file ownership. Invoking [orchestrate-task](tools/codex/skills/orchestrate-task/SKILL.md) authorizes Coordinator delegation and routine handoffs only inside the original task's scope and permissions; role permissions remain unchanged.
The Coordinator follows the [bounded correction loop and human gates](docs/05-development/agent-system.md#correction-loop). No automatic merge or worktrees. This system defines a session workflow, not a runtime or external orchestrator.

## Definition of Done

- Requested scope and acceptance criteria are satisfied.
- Unrelated files, history and external state remain untouched.
- Relevant validation ran; unresolved limitations and decisions are explicit.
- Documentation and implementation are consistent.
- Diff/status contain no accidental work.
- Final report states what changed, evidence/checks and unresolved issues concisely.

## Neon tooling

Check Neon agent skills, MCP and CLI when the task requires Neon database work, or when the user explicitly requests a tooling audit. For those tasks, fetch [the official Neon skill](https://neon.com/.well-known/agent-skills/neon/SKILL.md) and follow its setup instructions. Preserve existing configuration and report any authorized tooling changes. The repository's CI checks still apply.
