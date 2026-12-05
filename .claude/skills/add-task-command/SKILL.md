---
name: add-task-command
description: Add or change a Tasks command (boards, lists, cards, checklists, labels, comments, attachments, settings) in Orbit (formerly My Workspace) following the layered architecture, with invariant tests and RU/EN strings. Use whenever a Tasks feature needs new persisted behaviour.
---

# Add or change a Tasks command

Order matters; each step has one home.

1. **Contract** — `src/features/tasks/contracts.ts`: add the zod schema to `tasksCommandSchemas` under a `noun.verb` name. The renderer gets the payload type from here; main validates with the same schema.
2. **Pure rule (if any)** — `src/features/tasks/domain/`: functions without React/SQLite/Electron (see `ordering.ts`, `events.ts`). History entries are typed `CardEvent`s, never concatenated text.
3. **Use case** — a handler in `src/features/tasks/application/commands/<area>.ts` (`boards`, `cards`, `checklists`), added to that file's `Pick<TaskHandlers, …>` list. It receives the already validated command and `{ repo, clock, event }`: `need(repo.findX(id))` for existence (from `commands/context.ts`), rules, then repository calls. `TasksService.apply()` parses the input and runs the handler in one transaction. No SQL here. Reject invalid state with `throw new Error("<Russian message>")` — never a silent no-op.
4. **Persistence** — if the service needs a new query, add a method to `TasksRepository` in `application/ports.ts` and implement it in `infrastructure/SqliteTasksRepository.ts`. Schema changes go in `infrastructure/migrations.ts` and must migrate existing databases (`compatibility-test.cjs`).
5. **Strings** — every new message and label in both languages: English in `src/shared/translations/tasks.ts` (merged into the `english` map of `src/shared/i18n.ts`). `tests/tasks-invariants.test.ts` fails if a service error has no English text.
6. **ViewModel/View** — call `act("<name>", payload)` from a hook or component under `src/features/tasks/{presentation,ui}`; derived screen data in `presentation/*Selectors.ts`, not inline in JSX. A control committed asynchronously (checkbox, toggle) shows its new value locally until the command settles.
7. **Tests** — one test per rule in `tests/tasks-invariants.test.ts` using `openTasks(dir)` from `tests/helpers/openTasks.ts`; pure rules in `tests/tasks-domain.test.ts`. Test the invariant (order, ownership, rollback, preserved data), not the implementation.
8. **Verify and document** — run the `verify` skill; update README/FEATURES when a contract, path or capability changes.
