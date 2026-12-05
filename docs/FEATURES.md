# Feature status — 0.2.0

## Implemented and verified

Orbit (formerly My Workspace) is a local Windows application with separate Tasks, Notes, Worlds and Design modes, a Russian/English interface, and the **Orbit** desktop shortcut.

| Area | Capabilities | Verification |
| --- | --- | --- |
| Local shell | Electron window, SQLite, no background/tray process after close | Development and packaged lifecycle checks |
| Sidebar and layout | The left column is resized by dragging its edge or with arrow keys (200–420 px, double-click for 272), the width is kept in the settings; a narrow column shows the sections as icons; a narrow window gives it at most a third of its width; the four sections fit a 900 px window; boards and worlds are renamed from the list by a double click or the right-click menu (which also marks them favorite); a long section name stays on one line | `tests/tasks-invariants.test.ts` (range, default, kept after reopening), `scripts/sidebar-test.cjs`, `scripts/layout-screens.cjs`; the list rename and menu in `scripts/sidebar-test.cjs` |
| Tasks | Multiple boards, favorites, custom lists, readable card/list drag and drop, archive/restoration and permanent deletion from the editor or archive | Model tests and Electron scenarios |
| Task content | Rich text, checklists, labels, due dates, independent completion, personal notes/activity | Model tests and Electron scenarios |
| Templates | Copy text/checklists/labels/attachments; reset task completion | Model and UI checks |
| Notes | Standalone notes: quick capture line, rich-text editor (Tiptap JSON), optional title, colors, labels with colors and counters, pin, drag/keyboard reorder, grid/list layout, search with highlights, image/file attachments with cover, archive, trash with restore and permanent delete (only from trash, manual emptying); blank new notes are discarded on close | `tests/notes.test.ts` invariants (migration 2 → 3, sections, lifecycle, labels, attachment references), `tests/note-selectors.test.ts`, `scripts/notes-test.cjs` |
| Design | Design documents in the bundled open-source design editor (MIT, `.fig` format) inside the app: create, open, draw, autosave 1.5 s after an edit and on Ctrl+S, edits kept when leaving the section or closing the window, rename, archive, trash with restore and permanent delete, import/export `.fig`, search; card thumbnails from the picture each saved `.fig` carries; save history (at most every 10 minutes, 30 per design) with restore; offline (no network in the editor frame); Orbit colors and the app language inside the editor; menus and settings trimmed to one embedded offline document; Figma-like layout: dark dotted canvas for new designs (a page on Figma's light default opens dark too), one header row, Design and Prototype tabs only, no comments, icons, minimap or rulers by default; a main menu button (≡) with nested submenus instead of the menubar; Find layers (Ctrl+F) by name and text with Select all / Rename and Replace / Replace all in text layers (styles kept, one undo step); local styles of the file with nothing selected; the computer's fonts; a fast wheel zoom shows no empty areas on designs with many images (tiles stay as stand-ins while image previews sharpen); image previews are kept between openings, so a design with many images reopens faster (a bounded cache in `data/runtime`, outside backups); Prototype tab: "on click, navigate to" a top-level frame (stored as Figma stores it; links keep their targets across saves) and a click-through preview; agents (MCP) read and change a design's layers with the editor's own tools (`design_inspect`, `design_edit`; the design opens in the window, an edit is one new version) | `tests/design-agent.test.ts` (requests to the window, call checks, local images), `tests/design-image-previews.test.ts` (kept previews, damaged files, size limit), `scripts/design-agent-test.cjs` (a real MCP client edits and reads layers in the window; a failing call keeps nothing); `tests/design.test.ts` (migrations 4 → 6 keep Tasks/Worlds/Notes, file versions, history interval and restore, trash rules, references incl. history, previews, import limits, backup validation, list selectors), frame policy (permissions, downloads, frame navigation); `tests/design-editor-build.test.mjs` (theme from tokens, anchored edits); `scripts/design-test.cjs` (editing), `scripts/design-files-test.cjs` (files, trash, frame limits, styles, find/replace, prototype links), `scripts/design-memory.cjs` (editor memory is released) — all need `npm run build:design-editor` |
| Links between sections | `[[` in notes, task descriptions and star texts links a note, task card, world star or design; the chip shows the live title and state (done, archived, deleted) and opens the target in its section | `tests/links.test.ts` (documents accept links, task description and star text keep a design link, resolve/search), `scripts/links-test.cjs` |
| Notes 2 | Checklists in text with progress on the card; built-in and own templates; `[[links]]` to notes, task cards and world stars with live titles and "Linked from"; automatic version history with restore; Markdown export (frontmatter, attachments) and import (labels, links, local images) | `tests/notes.test.ts` (schema 4, templates, history), `tests/note-selectors.test.ts`, `tests/notes-markdown.test.ts`, `scripts/notes-features-test.cjs` |
| Idea spaces | Multiple spaces, favorites, archive and restoration; shared Archive button in the sidebar footer and the same side-panel layout as Tasks | Model and packaged UI checks |
| Worlds | Real WebGL 3D scene with nebulae, glowing stars, branch-colored glowing links (selected branch highlighted), glass label pills, all shown under their stars and scaled by distance (nearer on top) and floating image attachments; stars drawn together (about ten draw calls per frame for hundreds of stars) and labels that move without repainting, so orbiting and zooming a large world stay smooth; baked procedural nebula sky, twinkling stars and optional "Living space" (dust, asteroids, shooting stars, branch particles; ≤30 fps, paused when hidden/unfocused/reduced motion); "Arrange" force layout saved atomically with undo; orbit/pan/zoom, fly to selection, draggable spheres with persisted XYZ; three views — 3D, 2D and Document (the open branch read as a numbered design document with each star's text, images, files and links both ways, built from the stars; a heading opens its star) | Packaged Electron test projects a node through the saved camera and drags the actual sphere |
| Idea structure | Main star, child nodes, nested subsystems, parent changes, additional links, subtree deletion | Cycle/cross-space/root-protection/deletion tests; UI branch navigation |
| Navigation | Search titles/text, node list, branch breadcrumbs, optional flat map | Electron scenarios |
| Reading | Shared formatted editor, side reader and expanded reading view | Text persistence and UI scenarios |
| Files | Native chooser, native File drop, clipboard images, SHA-256 deduplication, previews, covers and viewing | Tasks UI, file I/O test and idea image scenarios |
| HTML previews | Attach a self-contained `.html` to a card or idea and preview it at phone/tablet/desktop width, offline and sandboxed | `scripts/preview-test.cjs` checks scripts run while app bridges, parent, storage, network and non-HTML blobs are unreachable |
| Storage | Reference registry covers every section, including archived data and history; data on disk by category (main data, archive and trash, history, unused, cache, runtime, backups), each file counted once; clear history (content, completion and current files stay), clear cache (previews rebuilt), remove unused files, delete chosen backups; per section, delete the archive and trash for good or all data (typed name), each after an automatic backup | `tests/data-removal.test.ts` (each section's archive.purge/data.clear, backup first, shared files kept), `tests/data-usage.test.ts` (categories cover the references, one count per file, history clearing keeps content and shared files, cache rebuild, backup names), `scripts/data-test.cjs`, cleanup/backup UI checks |
| Agents (MCP) | Claude Code / Codex reach the sections through `scripts/mcp.cjs` (`.mcp.json`); the running app serves read tools for Tasks, Worlds, Notes and Design and a workspace overview on 127.0.0.1 with a token; writing for every section — Tasks (a board from a plan in one transaction, cards, edits, checklists, moves, archive), Notes (notes with checklists, labels and links), Worlds (a world from a tree of stars, branches, links, moves, images on stars — attach, detach, choose the cover — archive), Design (import a `.fig`, rename, archive, read and change layers with the editor's own tools) — with each section's screen reloading; section guides (`workspace-*` skills, `workspace_guide`); closed app: "open the app"; Settings switch (on by default) | `tests/agents.test.ts`, `tests/design-agent.test.ts`; `scripts/agents-test.cjs` (real MCP client, a board made by the agent appears in the window, Settings switch, closed app), `scripts/design-agent-test.cjs` (layers of a design) |
| Backups | Format-2 ZIP contains both systems; full restoration, automatic before-restore backup | Round trips with idea images and data changes |
| Compatibility | Schema-1 to schema-2 migration preserves Tasks, saves pre-migration database; format-1 restore supported | Dedicated compatibility scenario on isolated legacy fixtures |
| Localization | RU/EN labels, dark keyboard-controlled language listbox, editor controls, events/dialogs and persisted choice; user content unchanged | Language and Worlds UI checks |
| Lifecycle | Flush both save queues and camera state before closing; no remaining application processes | Immediate-close and process-exit checks for Tasks and 3D in packaged EXE |
| Isolation | Sandbox/context isolation, no renderer Node API, sender checks, validated commands, blocked outgoing HTTP/WS | Existing Electron isolation checks preserved |

The 3D scene uses on-demand rendering, with no continuous idle animation. Images and text remain local, and user data is excluded from the application package. These are functional checks, not an independent security audit.

## Tasks View update

The `feature/tasks-view-polish` branch adds inline/collapsible lists, quick edit and explicit movement, projected DnD with keyboard support and auto-scroll, draft preservation after errors, per-board scroll positions, focus-safe layers, archive search and template previews. Checklist transfers are restricted to one card and template copies can receive a title atomically.

The quick-fix batch unifies sidebar spacing and the **Settings** label, adds direct confirmed card deletion, and keeps sortable columns at full opacity instead of dimming or replaying an opacity entrance. The deletion command preserves shared blobs and neighboring data. Local `.lnk` shortcuts are ignored by Git; README screenshots show isolated app data.

The next controls patch adds the shared Orbit listbox to Welcome/Settings language and board filters. Cards also stay at full opacity during drag/drop; completion retains title contrast and immediate pending feedback. Delayed and failed saves are covered. See [control responsibilities and keyboard behavior](UI-CONTROLS.md).

## Verification commands

- `npm run build` — TypeScript, renderer and main/preload bundles.
- `node scripts/space-background-test.cjs` — rendered stars in all quadrants at maximum zoom, reverse view and long pan; accepts `ROOM_TEST_EXE`.
- `node scripts/space-demo.cjs <name>` — seeds a demo idea space with generated images in an isolated directory and screenshots the 3D view into `work/screens/<name>`.
- `node scripts/ui-screens.cjs <name>` — reference screenshots of welcome, board, card and 3D screens into `work/screens/<name>`.
- `node scripts/orbit-compare.cjs <name>` — Welcome and a reference-like Tasks board at the Orbit reference window size, plus side-by-side `compare-*.png` (reference | app); needs Python with Pillow.
- `python -I scripts/palette.py <image> [--box X0,Y0,X1,Y1] [--pick X,Y]` — dominant colors of a mockup region with the nearest token and ΔE.
- `npm test` — 30 persistence, validation, localization, relationship, Tasks invariant and color-token tests, including active/archived deletion and shared attachments after restart.
- `npm run verify` — Prettier check + build + unit tests (`npm run format` fixes formatting); also runs in GitHub Actions (`.github/workflows/verify.yml`) on every push to `main`.
- `node scripts/preview-test.cjs` — HTML preview isolation, widths and Escape with toolbar/iframe focus; accepts `ROOM_TEST_EXE`.
- `node scripts/tasks-view-test.cjs` and `node scripts/tasks-view-keyboard-test.cjs` — inline forms, injected save error, focus/Escape, drag/cancel, keyboard movement, auto-scroll, filters/archive, narrow layout, reduced motion and checklist transfer; accepts `ROOM_TEST_EXE`.
- `node scripts/quick-fixes-test.cjs` — Settings RU/EN, equal sidebar geometry, card/list opacity during drag/drop/cancel, pending completion/move, failures/retry, direct deletion and restart; accepts `ROOM_TEST_EXE`.
- `node scripts/package-preview.mjs` — after building, creates a new isolated preview EXE and data root under `work/previews`.
- `node scripts/ui-test.cjs` — Tasks, rich text, drag and drop, templates, images, backups and restart.
- `node scripts/language-test.cjs` — RU/EN, listbox keyboard/mouse/Escape/Tab/typeahead, resized window, failed save/retry, persisted choice and preserved user text.
- `node scripts/io-test.cjs` — native clipboard image paste and native File drop; restores previous clipboard.
- `node scripts/compatibility-test.cjs` — migration and legacy backup restoration.
- `node scripts/design-test.cjs` — Design: create, draw + autosave, edits kept when leaving the section, export/import `.fig`, trash/restore, reopen after restart, card thumbnail, history restore.
- `node scripts/links-test.cjs` — `[[` to a design from a note and a task description, live title after a rename, opening the design, note link from a task.
- `node scripts/notes-features-test.cjs` — templates and checklist progress, `[[links]]` to notes and task cards, backlinks, version restore, save/use template, Markdown export/import.
- `node scripts/notes-test.cjs` — Notes quick capture, editor with files/labels/pin, blank-note discard, search, keyboard reorder, archive/trash/restore/permanent delete, save on window close, restart and RU/EN.
- `npm run test:suite` — the four sections together on the demo profile: data after a restart, task → note → star/card/design links, archive and history counts, backup/restore of all four sections, close handshake and English.
- `node scripts/worlds-test.cjs` — 3D camera and sphere drag, hierarchy/links, reading, Arrange/undo, 2D view, document view (sections, links at both stars, heading opens the star, view remembered).
- `node scripts/worlds-data-test.cjs` — independent worlds, favorites/archive, image cleanup, backup/restore, close/restart and RU/EN.
- `node scripts/packaged-test.cjs` — packaged Tasks saves and process termination, always isolated.

Worlds and language scripts accept `ROOM_TEST_EXE`. All supported tests use dedicated `work` directories via `MYWORKSPACE_DATA_DIR`; they never open the user's database for testing.

## Later stages

- Links between ideas and Tasks through public commands and stable IDs.
- Advanced task fields, Inbox, mirror cards, calendar/table/timeline views.
- Bulk actions, additional shortcuts and automations.
- GitHub and other external APIs, with deliberate secret storage.

- Design: one ≡ menu instead of the menu row (needs nested submenus), system fonts (needs the `local-fonts` permission).

There is no collaboration/account system, cloud synchronization, internet integration or AI generation in this version. True 3D is implemented; it is more than a flat map with a cosmic background.
