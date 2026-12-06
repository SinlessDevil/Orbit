---
name: verify
description: Choose and run the right checks for a change in Orbit (formerly My Workspace) (build, unit tests, Electron scenarios, screenshots, packaged EXE) and report what was and was not verified. Use before saying a task is done, before committing, or when the user asks to test or rebuild the exe.
---

# Verify a change

Always isolated: every script below uses its own directory under `work/` via `MYWORKSPACE_DATA_DIR`. Never open, copy or clean `data/`. A passed run deletes its folder; to inspect the data of a passing run, set `MYWORKSPACE_KEEP_TEST_DATA=1`.

## 1. Always
```
npm run verify          # Prettier check + tsc + vite + main bundle + unit tests
npm run format          # fix formatting if the check fails
```

## 2. By area (run the ones the change touches)
| Changed | Run |
| --- | --- |
| Tasks UI, cards, drag and drop, backup/restore, close | `node scripts/ui-test.cjs` |
| Strings, language, dialogs | `node scripts/language-test.cjs` |
| Worlds, 3D, ideas, idea files | `node scripts/worlds-test.cjs` (scene) and `node scripts/worlds-data-test.cjs` (worlds, archive, backup, close/restart, RU/EN) |
| Tasks view interactions | `node scripts/tasks-view-test.cjs` and `node scripts/tasks-view-keyboard-test.cjs` |
| Design section, editor build, editor frame | `node scripts/design-test.cjs`, `node scripts/design-files-test.cjs`, `node scripts/design-memory.cjs` (need `npm run build:design-editor`) |
| Links between sections | `node scripts/links-test.cjs` |
| Several sections at once, storage, backup, lifecycle | `npm run test:suite` (all four sections on one demo profile) |
| macOS window, menu, Dock lifecycle | `node scripts/dock-test.cjs` (macOS only; CI job `macos-app` runs it with the other macOS scenarios) |
| Clipboard paste, native file drop | `node scripts/io-test.cjs` |
| Migrations, schema, backup format, restore | `node scripts/compatibility-test.cjs` |
| HTML previews, CSP, protocols | `node scripts/preview-test.cjs` |
| Visual/CSS | `node scripts/ui-screens.cjs before` → change → `npm run build` → `node scripts/ui-screens.cjs after`, compare `work/screens/*`; for 3D also `node scripts/space-demo.cjs <name>` |

After a pointer drag or a cancelled drag, dnd-kit swallows clicks for ~50 ms (so the release does not open a card). Scenarios must wait (`settleDrag()` in `ui-test.cjs` / `scripts/helpers/tasks.cjs`) before the next click; a "first click after drag does nothing" failure is this, not an app bug — measure the window before changing the app.

A UI scenario that fails once and passes on rerun is not "flaky" by default: rerun 3 times and, if it keeps failing, compare against the previous commit before blaming the test.

New scenarios build on `scripts/helpers/app.cjs` (launch on isolated data, dialogs, close handshake, memory) and its section helpers (`tasks.cjs`, `design.cjs`).

## 3. Rebuilding the packaged app (EXE on Windows, Orbit.app on macOS)
1. `Get-Process Orbit` must return nothing (before the rename the process was `MyWorkspace`). If the app is running, ask the user to close it — never kill it.
2. Never `cd` into `out/` (a shell inside it locks the folder).
3. `npm run package`, then on the packaged build:
   - `node scripts/packaged-test.cjs`
   - `ROOM_TEST_EXE=<abs path to out/Orbit-win32-x64/Orbit.exe> node scripts/worlds-test.cjs` (also accepted by language and preview tests; on macOS the path is `out/Orbit-darwin-arm64/Orbit.app/Contents/MacOS/Orbit`)
4. On macOS: quit the running Orbit (Cmd+Q, not only closing its window: it stays in the Dock) before packaging.

## 4. Report
State exactly which commands ran and passed, which were skipped and why, and whether the EXE was rebuilt. A successful build does not update the user's EXE.
