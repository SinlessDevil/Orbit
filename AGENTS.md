# Orbit development rules

Orbit is the app formerly called My Workspace: the repository (`A:\MyWorkspace`), the data folder and internal identifiers (`MYWORKSPACE_DATA_DIR`, `window.workspace`, the `my-workspace` MCP server, the Electron app name and the backup manifest) keep the old name on purpose. The visible name comes from `src/shared/brand.ts`.

These instructions apply to the entire repository. Read `README.md` before making changes; its "Implemented capabilities" table is the feature status. The README describes the actual architecture and its intended evolution; this file defines working rules. Direct user instructions take precedence.

Write `AGENTS.md` and `README.md` in English. Chat responses and user-facing reports follow the user's language.

## Mandatory architecture rules

1. **Separate data from the interface.** React components render state and report user intent. Task rules, persistence, SQL, files, and integrations do not belong in a View.
2. **Separate ViewModel from View.** Screen data preparation, commands, the save queue, and result handling belong to a controller or ViewModel hook. Local display state and unsaved editing drafts may remain in the View.
3. **One functional area is one system.** Boards, lists, cards, checklists, and task representations belong to `Tasks`. Worlds belongs to its separate `src/features/worlds` system; standalone notes belong to `src/features/notes`; the Resources library (folders under `data/library`) belongs to `src/features/resources`.
4. **Compose components instead of growing monolithic views.** A board consists of lists and cards; a card editor consists of a description, checklists, labels, and attachments. Every component or service must have one clear responsibility.
5. **Dependencies point toward the model and contracts.** Domain must not depend on React, Electron, SQLite, or the filesystem. Application uses Domain and ports; Infrastructure implements ports. The composition root connects concrete implementations.
6. **Systems communicate through public contracts.** Do not access another system's internal components, tables, or repositories. Link ideas and tasks through stable IDs; do not copy a task into world state.
7. **Maintain one source of truth.** Committed user data belongs to local storage. The renderer snapshot represents that data. Do not create another independent database in React state, localStorage, or interface-owned files.
8. **Changes go through commands and input validation.** UI does not write directly. Related changes must be atomic, and card/list order must persist. Do not infer task completion from a list's name.
9. **Reuse shared capabilities.** Attachments, text editing, settings, localization, and backups evolve through shared services and components with explicit contracts. Do not build a general framework for hypothetical future requirements.
10. **Preserve user data as the application evolves.** Migrations must support existing databases; verify restoration; archived cards and templates retain attachment references. Do not automatically translate or rewrite user-authored text.
11. **Maintain Russian and English together.** Add new system strings, labels, tooltips, and messages through the common localization mechanism. Russian phrases are the translation keys; `tests/i18n-coverage.test.ts` fails when a `t("…")` phrase has no English entry, so change both together. Format dates, units, and numbers according to the language setting.
12. **Keep documentation aligned with code.** Update the README when architecture, paths, contracts, or startup behavior change. Distinguish implemented behavior from plans. Do not describe a target structure as already implemented.

## Project and change boundaries

- This is a local desktop application for **Windows and macOS** (one codebase, one `main` branch; no per-platform branches) using **TypeScript + React + Electron**, **SQLite**, Tiptap, and dnd-kit. Read exact versions from `package.json` and `package-lock.json`. It is neither a Java application nor a Unity project.
- Repository: `A:\MyWorkspace`. Default data directory: `A:\MyWorkspace\data`. Do not relocate it to another drive as a side effect of a task.
- Platform differences stay small and explicit: `process.platform` checks in main (`src/app/main/mainWindow.ts` title bar, `appMenu.ts`, `appLifetime.ts`, `installerEvents.ts`, `forge.config.cjs`) and `src/app/presentation/platform.ts` for the renderer's shortcut wording and modifier keys. Build file URLs with `pathToFileURL`, paths with `path.join`; never hard-code `\\`, drive letters, `Ctrl` in visible text or `Orbit.exe` (scripts use `scripts/helpers/packaged.cjs`). A change must keep both systems working; CI checks both.
- `src/main/main.ts` is the main composition root (window, IPC guard, protocols and backup live in `src/app/main` and `src/platform`); Tasks is layered in `src/features/tasks` (service, repository port, SQLite repository, hooks, views); `src/renderer/main.tsx` is the renderer composition root. This is the initial implementation, not a template for indefinitely expanding these files.
- Apply the rules above to new code. Extract the necessary responsibility in a small, verifiable step within the area being changed. A complete migration of existing code is a separate task; changing one label must not trigger an application-wide rewrite.
- Do not append a new independent system to the shared `App`, `TasksService`, or `shared/types.ts`. Sections (Tasks, Notes, Worlds, Design, Resources) never import each other; they share only presentation (tokens, materials, tints, motion, `src/app/presentation` components, `platform/*/ui`). Follow the module layout in the README; do not create empty modules in advance.
- For a compound feature, define data ownership, the command, its result, and responsibility boundaries before designing its screen.

## Layers and composition

- **View:** React JSX, accessibility, styles, props rendering, user events, and local animation. Business rules must not be implemented in JSX or click handlers.
- **ViewModel / controller:** selectors, presentation filters, action availability, loading/error state, commands, and save serialization. A regular React hook is sufficient; a class or DI container is not required.
- **Domain / Model:** entities, invariants, and pure system rules. Application data exists independently of the currently open window.
- **Application:** use cases and ports for persistence, files, and neighboring systems. Transactions and operations are coordinated here.
- **Infrastructure:** Electron adapters, SQLite repositories, files, IPC, and external APIs. These implementations must not import UI code.
- **Composition roots:** main assembles and registers application dependencies; renderer creates the provider, command adapter, and screen controllers. Do not introduce hidden global service locators or instantiate repositories inside components.
- Send serializable DTOs and explicit commands between processes, not service or component instances. Type new commands; treat the existing `mutate(string, Record<string, unknown>)` as a compatible legacy entry point, not a reason to weaken new contracts.

## Data safety, security, and lifecycle

- Renderer accesses system capabilities only through the restricted `window.workspace` (Tasks), `window.notes`, `window.worlds`, `window.design`, `window.resources` and `window.shell` (links, clipboard text, storage, backup, agent access, page error reports, close handshake) APIs, plus the receive-only `window.htmlPreview.onEscape` (main forwards Escape pressed inside a preview frame; the preview itself has no bridge). Do not expose arbitrary IPC channels, SQL execution, path reads, or process launches.
- Preserve `nodeIntegration: false`, `contextIsolation: true`, sandboxing, CSP, IPC sender checks, and parameter validation in main. Do not disable protections to fix UI behavior.
- Add internet capabilities through the appropriate main adapter as part of the user's task. Do not silently introduce a server, cloud synchronization, telemetry, or a background service. The one local server is agent access (MCP, README "Agents (MCP)"): `127.0.0.1` only, token, no browser origins, switchable in Settings; agent tools live in `features/<section>/infrastructure/agentTools.ts`, validate input with zod and change data only through the section's commands.
- HTML previews stay on `room-preview://` with their offline CSP and `sandbox="allow-scripts"` only; never add `allow-same-origin`, popups, forms or network access to previews.
- The bundled design editor (open source, built into `design-editor/`; its license file must ship with it) stays on `room-design://editor` with its offline CSP (`connect-src 'self' data: blob:`, `frame-ancestors room://app`). It talks to the page only through the embed protocol (`platform/design-editor/presentation/designFrame.ts`, origin-checked both ways) and gets no bridge. Its frame is `sandbox="allow-scripts allow-same-origin allow-downloads"`: `allow-same-origin` keeps it on its own `room-design:` origin (never the page's), and `platform/design-editor/main/designFramePolicy.ts` is the only exception to the app lockdown — clipboard and `local-fonts` for that origin only, downloads only of its own `blob:` exports through a save dialog, child frames stay on their origin. Do not widen it for previews or the app page. Its changes live in `scripts/design-editor/` (one file per topic, composed by `changes.mjs`) behind `IS_MYWORKSPACE`; do not edit the build output. Before moving to a newer OpenPencil run `node scripts/build-design-editor.mjs --check <tag>`.
- Load the local interface through the existing `room://app` protocol. Open external sites separately following an explicit user action. Untrusted content must not receive Node.js access.
- World camera motion and node dragging are View state; committed XYZ/camera/viewport values go through typed commands. Keep 3D/flat views on the same node model. Render on demand; the only continuous motion is the optional "Living space" clock (at most 30 fps, paused when the window is hidden or unfocused, off under `prefers-reduced-motion`), and heavy work such as the nebula is baked once. Preserve the save-coordinator flush on close, workspace changes, backup and restore.
- On window close, wait for the save queue and active operations. On Windows the app then closes SQLite and terminates every application process; on macOS it stays in the Dock without a window (no renderer, no work besides agent access) until Quit, which goes through the same handshake. Do not bypass the existing close handshake.
- Card descriptions are Tiptap JSON documents. Do not replace them with arbitrary HTML or render user content with `dangerouslySetInnerHTML`.
- Attachments are copied into storage and addressed by SHA-256; their user-visible names are stored separately. Cleanup and backups must use the composed reference registry for active cards, archived cards, templates, and idea spaces (including archived spaces). Previews and reproducible caches are not originals.
- Never include `data/`, test databases, attachments, secrets, or backups in Git, ASAR, or the application ZIP. User data export is a separate operation.
- Tests and experiments must use a dedicated directory under `work/` through `MYWORKSPACE_DATA_DIR`. Do not open or clean the real database for verification; the packaged test must remain isolated too. A new scenario creates its folder through `helpers/app.cjs` or registers it with `helpers/cleanup.cjs` `removeOnPass`, so passed runs leave nothing behind.

## Code and changes

- Use TypeScript in `src/`; `.cjs` / `.mjs` are retained for build and launch tools. Follow the existing style: two-space indentation, Prettier formatting (pinned in `package.json`; run `npm run format`, checked by `npm run verify`), `PascalCase` for components/types, and `camelCase` for functions/variables.
- Prefer composition, small functions, and explicit dependencies over deep class hierarchies. Introduce interfaces at real boundaries, not for every visual element.
- Use specific types and validated `unknown` instead of `any` in new external contracts. Do not spread existing technical exceptions such as SQL `Row` into new layers.
- A control whose value is committed through an async command (checkbox, toggle) shows the toggled value locally until the command settles, then follows the snapshot again; it must not depend on IPC timing to look correct.
- Do not mutate received props or snapshots in place. A new result updates the model; local drafts are committed through commands. Do not turn errors into silent success.
- Missing-data checks must represent valid product states. Validate files, IPC, and imports; do not conceal an internal wiring error behind an empty screen or fabricated data.
- Keep dependency versions pinned by the lockfile. Do not upgrade the stack, add a dependency framework, or change the platform unless required for the agreed task.

## Styles and color tokens

- Every color in `src/renderer/styles/*.css` comes from `src/renderer/styles/00-tokens.css`, and in `worlds.css` from the token block at its top (`--gray-07`, `--green-15`, `--space-blue-04`, ...). Steps go from dark (`01`) to light. Semantic aliases (`--bg`, `--panel`, `--raised`, `--line`, `--text`, `--muted`, `--accent`) reference the scale.
- Do not write literal hex colors in rules; `tests/styles.test.ts` enforces this. Retheme by changing token values, not individual rules.
- Before and after a visual change, capture `node scripts/ui-screens.cjs <name>` (after `npm run build`) and compare `work/screens/<name>`.

## Size limits

- A source file above ~400 lines or a React component above ~250 lines must not grow further. Before adding code there, extract the responsibility you are touching (a hook, a section component, a domain function) in the same task.
- `src/renderer/styles.css` only imports `styles/` parts; their order is the cascade order. Add rules to the part that owns the area, not to a new catch-all file.

## Recipe: adding or changing a Tasks command

A Tasks command goes through these places, in this order:

1. Input schema in `src/features/tasks/contracts.ts`; pure rules in `domain/`; the use case as a handler in `application/commands/<area>.ts` (boards, cards or checklists; the typed `TaskHandlers` table makes a missing handler a compile error, no SQL); new persistence needs as a method on the `TasksRepository` port implemented in `infrastructure/SqliteTasksRepository.ts`. Card history entries are typed `CardEvent`s, never concatenated text. Reject invalid state with an error, never a silent no-op.
2. Invariant test in `tests/tasks-invariants.test.ts` via `tests/helpers/openTasks.ts` (one test per rule, isolated `work/` directory); pure rules in `tests/tasks-domain.test.ts`.
3. Views in `features/tasks/ui` call `act("<operation>", payload)` via `TasksContext`; screen data comes from `presentation/*Selectors.ts` or hooks, not inline filters in JSX.
4. New user-visible strings in both languages: the Russian phrase is the key, the English text goes into the owning part of `src/shared/translations/` (`tasks`, `notes`, `worlds` or `common`).
5. README update (the capabilities table included) when a contract, path, or capability changes.

## Glossary for Unity developers

| Here | Unity analogue |
| --- | --- |
| Domain | Plain C# classes without `MonoBehaviour` |
| Port | An interface the domain/application needs |
| Infrastructure | Its implementation (SQLite instead of `PlayerPrefs`/files) |
| ViewModel / controller hook | Presenter/controller between model and view |
| View (React component) | UI prefab script that only displays and forwards input |
| Composition root | Zenject installer / bootstrap scene |
| Snapshot | Read-only state the view renders |

## Project skills

`.claude/skills/` holds step-by-step recipes: `verify` (which checks to run, EXE rebuild precautions), `add-task-command` (layered Tasks command with tests), `ui-preview` (self-contained HTML mockups for the in-app preview, app screenshots) `mockup-to-ui` (match a mockup: measure colors with `scripts/palette.py`, map to tokens, compare side by side) and `workspace-<section>` (how an agent works with the user's content through the my-workspace MCP tools; the bridge serves the same text as `workspace_guide`). The full list of skills, scripts, commands and recommended plugins is in README, "Agent skills and tools". Claude Code loads them automatically; other agents should read the matching `SKILL.md` before such a task.

## Definition of Done

A task is finished only when every applicable item holds:

- [ ] `npm run verify` passes (build + unit tests); for UI, files, localization or lifecycle changes the relevant Electron scenario (README "Build and additional checks", or the `verify` skill) also passes.
- [ ] New system strings exist in Russian and English.
- [ ] Persistence changes have invariant tests; migrations preserve existing data.
- [ ] `data/` and the user's database were not opened, modified, or committed.
- [ ] No unrelated system, dependency version, global style, or schema was changed.
- [ ] README reflects changed paths, contracts, or capabilities; planned work is not described as implemented.
- [ ] The report states what was verified and what was not.

## Verification and Git

- Check `git status` before working and preserve unrelated changes. The current main branch is `main`; inspect actual branches before switching. Use `feature/<short-name>` for a substantial independent feature, without creating a new worktree by default.
- Use concise English local commit titles with `feat:`, `fix:`, `edit:`, `add:`, `upd:`, or `opt:`. Do not push, publish, or replace user data without a corresponding task.
- Verify the affected areas: `npm run verify` (build + unit tests) for source changes; `npm test` for model/persistence changes; the relevant Electron scenarios in the README for UI, files, localization, and lifecycle.
- Documentation changes require code/document consistency, existing paths/commands, and `git diff --check`; do not rebuild the EXE for Markdown changes.
- Do not add tests that merely mirror implementation. Changes to persistence, migrations, deletion, templates, and relationships require invariant and data-preservation checks. Repeat unchanged checks only when there is a new reason.
- Distinguish source verification from packaged-application verification. A successful build does not automatically update the user's `.exe`.
- Report the change, actual verification, and remaining work briefly. Do not claim a module is implemented or behavior is verified when it is only documented or planned.
