# Orbit — 0.4.1

Orbit (formerly My Workspace) is the app's name since 0.2.0; the repository, the data folder and internal identifiers keep the old one.

A personal desktop application for Windows and macOS (Apple Silicon), built from one codebase. Boards, cards, and attachments are stored on this computer. The working project is located at `A:\MyWorkspace` on Windows.

**Tasks** organizes work into boards and cards. **Notes** keeps standalone everyday notes with checklists and progress, templates, `[[links]]` to notes, task cards and world stars, version history, labels, files, archive, trash and Markdown export/import. **Worlds** (formerly Constellations) lays out a game world — scenarios, mechanics and ideas, like a game design document — as connected stars with text and images in a navigable 3D space. **Design** keeps Figma-format `.fig` designs in a bundled open-source editor. **Resources** is a library of reusable assets — first the Unity VFX from purchased packs, each with an animated preview, its variants and all its files — kept as ordinary folders, so an agent can drop a chosen effect into a Unity project; a separate Unity lab project (not in this repository) records the previews and lays the folders out. The sections share local files, backups (the Resources library stays outside them) and a Russian/English interface, with the dark Orbit visual style.

[Launch](#launch) · [Screenshots](#screenshots) · [Features](#implemented-capabilities) · [Architecture](#current-architecture) · [Development](#development) · [Agent tools](#agent-skills-and-tools) · [Sources](#sources)

This README is the project map: the actual structure, data ownership, startup, and extension approach. Mandatory development rules live in [AGENTS.md](AGENTS.md); implemented capabilities are listed in [Implemented capabilities](#implemented-capabilities).

The application uses **TypeScript**, which adds checked types to JavaScript; it is not Java. React components build the interface, while Electron provides a desktop window and access to local system capabilities. Keep this README and the agent rules in English.

## Launch

Install Orbit from the project's GitHub Releases: on Windows `Orbit-<version>-Setup.exe`, opened from the Start menu (see [Windows installer and releases](#windows-installer-and-releases)); on a Mac `Orbit-<version>-arm64.dmg`, dragged into Applications (see [macOS disk image](#macos-disk-image)). In this repository, run `out\Orbit-win32-x64\Orbit.exe` or `out/Orbit-darwin-arm64/Orbit.app`. Windows `.lnk` shortcuts are local files excluded from Git; removing them from version control does not remove the installed desktop shortcut.

1. Choose Russian or English on the welcome screen and click **Get started**.
2. In **Tasks**, create a board, add cards to its lists, and open a card for text, checklists and attachments.
3. Switch to **Notes** to capture a thought in the top line, or open a full note with text, labels, color and files. Pinned notes stay on top; drag cards to reorder. The arrow next to **New note** starts from a template (checklist, plan with progress, game mechanic, retro, trip, or your own); in a note, type `[[` to link another note, a task card or a world star, and use **Version history** to bring back earlier text. The **⋯** menu exports all notes as Markdown files or imports `.md` files.
4. Switch to **Worlds** to create a world, add stars for scenarios and mechanics, and connect them. Rotate the background, right-drag to pan, and scroll to zoom. **2D** shows the same stars flat, and **Document** reads the world as a numbered design document: each star's text, images and links, built from the stars.
5. Switch to **Design** to keep design files (screens, icons, diagrams): **New design** opens a vector editor inside the app, edits save on their own a moment later (and on Ctrl+S), **History** in the editor brings back an earlier save, and **Import .fig** / **Export to .fig** move Figma files in and out. Cards show a picture of each design. The editor is a bundled open-source editor; see [Design editor](#design-editor).
6. Open **Resources** (the wide button under the sections) to browse the library: a catalog groups items by pack, a tile plays its preview under the pointer, an item shows its variants, files, tags and note, and **Copy request for the agent** gives an agent the text to put it into a Unity project. **Refresh** reads folders laid out while Orbit is open.
7. Use **Settings** for language, the data on disk by category (main data, archive and trash, change history, unused files, cache, backups) with a cleanup for each safe category, and ZIP backup/restore.

Drag the right edge of the sidebar to make it narrower or wider (200–420 px; arrow keys, Home and End on the focused edge; a double-click restores 272 px); the width is kept in the settings. Under the four section buttons a wide **Resources** button opens the library. A narrow sidebar shows the sections as icons, and a narrow window gives the sidebar at most a third of its width.

All modes use the same **Archive** action above Settings in the sidebar footer. It opens the active system's archive: the side panel for Tasks and idea spaces, the Notes archive view for notes, the Design archive view for designs.

The interface supports **Russian / English**. The language selector is available on the welcome screen and under **Settings**. The choice persists. Existing board/list names and user-authored notes are not translated; a new board's starter lists use the selected language.

Language and board filters use the shared dark Orbit listbox with mouse and keyboard control. Escape cancels navigation, Enter/Space confirm, and Tab confirms and moves focus. The control is `src/app/presentation/Select.tsx`: it renders the options and reports a confirmed choice, and never touches settings or storage itself.

Normal use does not require Codex, Node.js, or a terminal to be running. On Windows, closing the last window terminates the application; it does not remain in the tray or run background tasks. On macOS, as Mac apps do, Orbit stays in the Dock after its window closes (everything is saved by then, the window and its renderer are gone); clicking the Dock icon opens a new window and **Quit Orbit** (Cmd+Q) ends it. Shortcuts written in the interface follow the system (⌘V on a Mac, Ctrl+V on Windows), and links in rich text open with Cmd+click on a Mac.

## Screenshots

Actual application screens in English, captured on isolated demonstration data rather than taken from the design mockups.

| Tasks | Notes | Worlds |
| --- | --- | --- |
| ![Tasks board](docs/screenshots/tasks.png) | ![Notes grid with labels, colors and a pinned note](docs/screenshots/notes.png) | ![A game world as a 3D star map](docs/screenshots/worlds.png) |

| Worlds as a document | Design |
| --- | --- |
| ![The same world read as a numbered design document with links and images](docs/screenshots/worlds-document.png) | ![The bundled design editor with a board of the app screens](docs/screenshots/design.png) |

| Resources | A resource with its variants |
| --- | --- |
| ![The VFX library: Unity particle effects grouped by pack, each with a recorded preview](docs/screenshots/resources.png) | ![An open effect: its preview player, variants, facts, tags and files](docs/screenshots/resources-item.png) |

All of them are made by `node scripts/readme-screens.cjs` (after `npm run build`): it seeds an English demo board, notes and a game world and writes `docs/screenshots/`; the Design shot is a board built from the other screenshots (needs the editor build and `work/op`). The Resources shots show a real VFX catalog: `README_LIBRARY=data/library/VFX` copies only its manifests and previews into the isolated data (tags and variant names stay as the library has them).

![Welcome screen](docs/screenshots/welcome.png)

## Implemented capabilities

What works today and what checks it (the commands are in [Build and additional checks](#build-and-additional-checks)). The 3D scene renders on demand with no idle animation; images and text stay local and user data is never packaged. These are functional checks, not a security audit.

| Area | Capabilities | Verification |
| --- | --- | --- |
| Local shell | Electron window, SQLite, no background/tray process after close | Development and packaged lifecycle checks |
| Sidebar and layout | The left column is resized by dragging its edge or with arrow keys (200–420 px, double-click for 272), the width is kept in the settings; a narrow column shows the sections as icons; a narrow window gives it at most a third of its width; the four sections fit a 900 px window; boards and worlds are renamed from the list by a double click or the right-click menu (which also marks them favorite); a long section name stays on one line | `tests/tasks-invariants.test.ts` (range, default, kept after reopening), `scripts/sidebar-test.cjs`, `scripts/layout-screens.cjs`; the list rename and menu in `scripts/sidebar-test.cjs` |
| Tasks | Multiple boards, favorites, custom lists, readable card/list drag and drop (also with a search, status or label filter on: hidden cards keep their places), archive/restoration and permanent deletion from the editor or archive | Model tests (`moveInOrder`, `visibleInOrder` in `tests/tasks-domain.test.ts`) and Electron scenarios (`scripts/filtered-drag-test.cjs`, `scripts/drag-loop-test.cjs`) |
| Task content | Rich text, checklists, labels, due dates, independent completion, personal notes/activity | Model tests and Electron scenarios |
| Templates | Copy text/checklists/labels/attachments; reset task completion | Model and UI checks |
| Notes | Standalone notes: quick capture line, rich-text editor (Tiptap JSON), optional title, colors, labels with colors and counters, pin, drag/keyboard reorder, grid/list layout, search with highlights, image/file attachments with cover, archive, trash with restore and permanent delete (only from trash, manual emptying); blank new notes are discarded on close | `tests/notes.test.ts` invariants (migration 2 → 3, sections, lifecycle, labels, attachment references), `tests/note-selectors.test.ts`, `scripts/notes-test.cjs` |
| Design | Design documents in the bundled open-source design editor (MIT, `.fig` format) inside the app: create, open, draw, autosave 1.5 s after an edit and on Ctrl+S, edits kept when leaving the section or closing the window, rename, archive, trash with restore and permanent delete, import/export `.fig`, search; card thumbnails from the picture each saved `.fig` carries; save history (at most every 10 minutes, 30 per design) with restore; offline (no network in the editor frame); Orbit colors and the app language inside the editor; menus and settings trimmed to one embedded offline document; Figma-like layout: dark dotted canvas for new designs (a page on Figma's light default opens dark too), one header row, Design and Prototype tabs only, no comments, icons, minimap or rulers by default; a main menu button (≡) with nested submenus instead of the menubar; Find layers (Ctrl+F) by name and text with Select all / Rename and Replace / Replace all in text layers (styles kept, one undo step); local styles of the file with nothing selected; the computer's fonts; a fast wheel zoom shows no empty areas on designs with many images (tiles stay as stand-ins while image previews sharpen); image previews are kept between openings, so a design with many images reopens faster (a bounded cache in `data/runtime`, outside backups); Prototype tab: "on click, navigate to" a top-level frame (stored as Figma stores it; links keep their targets across saves) and a click-through preview; agents (MCP) read and change a design's layers with the editor's own tools (`design_inspect`, `design_edit`; the design opens in the window, an edit is one new version) | `tests/design-agent.test.ts` (requests to the window, call checks, local images), `tests/design-image-previews.test.ts` (kept previews, damaged files, size limit), `scripts/design-agent-test.cjs` (a real MCP client edits and reads layers in the window; a failing call keeps nothing); `tests/design.test.ts` (migrations 4 → 6 keep Tasks/Worlds/Notes, file versions, history interval and restore, trash rules, references incl. history, previews, import limits, backup validation, list selectors), frame policy (permissions, downloads, frame navigation); `tests/design-editor-build.test.mjs` (theme from tokens, anchored edits); `scripts/design-test.cjs` (editing), `scripts/design-files-test.cjs` (files, trash, frame limits, styles, find/replace, prototype links), `scripts/design-memory.cjs` (editor memory is released) — all need `npm run build:design-editor` |
| Resources | A library of reusable assets (Unity VFX first) kept as ordinary folders under `data/library`: catalogs (one folder each, `catalog.json`, `instruction.md`, a `_Shared` folder) and items (any folder with a `manifest.json`); a wide **Resources** button under the four sections; per catalog a grid grouped by pack with search, loop/one-shot/UI and pack filters, S/M/L tiles (the grid draws only the rows near the screen, so a catalog of 5000 items keeps about 30 tiles in the page) and previews (PNG/JPG/WebP still, GIF, WebM/MP4) that show a poster and play under the pointer or while visible (pictures load lazily and decode off the main thread; a preview URL carries `?v=<size>-<mtime>`, so a replaced file is not shown from the cache); the window receives items without their file lists (an open card reads its own), the library is read whole when the section first opens and by **Refresh** in its header (items laid out outside Orbit appear), and kept current by Orbit's own and agents' changes, each of which reads again only the item it touched; an item's card with a player (restart, pause, timeline, 0.5–2× for video; dark, checkered or light background), variants, facts, tags (shown as edited until written, so quick edits add up) and a note written into its `manifest.json` (other fields kept), its files with shared ones marked, open the folder, copy a request for the agent (a whole instruction built from the manifest: the item's folder on disk and where it goes, the shared files it needs by path, the GUID and no-overwrite rule, pipeline, shaders, prefab, variants and note, so an agent in a Unity project needs no skill, MCP server or disk search); the shared files with how many items use each; the instruction read as text and edited as Markdown; new catalogs; **New resource** by hand (name, pack, pipeline, repeat, duration, UI, moved by a script, tags; a folder of files copied with its `.meta` files, a preview and a still frame picked in main's file dialog — the page gets only a token — and a manifest written with the files' kinds and GUIDs) and **Edit resource** (the same fields, a new preview or still frame; a replaced `preview.*`/`poster.*` file is removed); a new item inside another item's folder is refused; manifests read tolerantly (a UTF-8 BOM, `null` for any optional field, an empty GUID, an unknown file kind read as other), broken ones listed, not fatal; the library size in Settings (measured without blocking main), outside backups; agents list items (with a total and a truncation flag) and read one as it is on disk with its absolute folders, and change tags and note | `tests/resources.test.ts` (catalog reading, shared-file uses, broken and escaping manifests, BOM/null/empty-GUID/unknown-kind manifests, tags/note keep other fields, catalog names, paths stay in the library, preview protocol with ranges and `?v=`, grid filters, a new item from a folder with GUIDs and named previews, nothing copied from or around the library, no item inside another, replaced previews get a new URL, fields set and cleared, shared reads and one-item rereads, an item laid out after the last read found, `resources_list` total), `tests/data-usage.test.ts` (library size), grid layout and rows on screen, an item read from its manifest's file list without walking its folder, `scripts/resources-perf.cjs` (a synthetic library of N items: time to open, snapshot size, long tasks while scrolling, memory after hovering, cards and leaving and coming back; measured on 2026-12-10 with 5000 items: section back in 0.06 s, a card in 0.3 s, page about 0.5 GB, no growth round after round; leaving the section drops the decoded previews through `window.resources.releaseImages` (`webFrame.clearCache`), about 120 MB), `scripts/resources-test.cjs` (posters through `room://library`, GIF under the pointer, two quick tag edits and the note in the manifest, clipboard request, shared files, instruction, Refresh shows an item laid out outside and a replaced poster, a recorded WebM plays and seeks, a new resource from picked files and its edit, an agent's MCP change shows in the open section, new catalog) |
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
| Lifecycle | Flush both save queues and camera state before closing (a save that fails is written to the log and the window still closes); no remaining application processes after quitting; on macOS the app stays in the Dock without a window, reopens one from the Dock and quits through the same close handshake (Cmd+Q) | Immediate-close and process-exit checks for Tasks and 3D in the packaged app; `scripts/dock-test.cjs` on macOS (close keeps the app, Dock reopens on the same data, Quit saves a pending edit and leaves no process) |
| Errors and robustness | `data/runtime/app.log` records page errors (with React's component stack), uncaught errors and rejected promises of the page, rejected promises of main, and a renderer, GPU or other child process that dies or a window that stops responding; an error while rendering shows a recovery screen with "Reload window" instead of a blank window; Markdown from agents and imported files cannot hang the app, and documents and trees of stars are walked without recursion (no stack overflow at any depth); a card dragged through the gaps of a list no longer jumps between two places (a gap means the card below; a move undone within 50 ms is skipped) | `scripts/error-log-test.cjs`, `tests/text-trees.test.ts` (inputs that used to hang, 20 000-level documents, world plan limits), `scripts/drag-loop-test.cjs` |
| macOS | One codebase with Windows: the menu bar (app, Edit, Window menus, RU/EN) gives Cmd+C/V/X/Z/A, Cmd+Q/H/W/M; traffic lights in the Orbit title strip; data in `~/Library/Application Support/MyWorkspace/data`; `Orbit-<version>-arm64.dmg` and a ZIP for Apple Silicon, ad-hoc signed, not notarized; CI builds and tests it on every push | `.github/workflows/verify.yml` `macos-app` job: Electron scenarios (`dock-test`, `ui-test`, `notes-test`, `suite-test`), `npm run make`, `scripts/packaged-test.cjs`; the DMG is kept as the run's artifact. By hand on a Mac: first launch, the menus, clipboard, drag and drop, 3D, the Design editor |
| Windows installer | `Orbit-<version>-Setup.exe` (Squirrel.Windows) installs for the current user without administrator rights, adds Start menu and desktop shortcuts, appears in "Installed apps" and uninstalls from there; data stays in `%APPDATA%\MyWorkspace\data` through install, update and uninstall; a pushed `v*` tag builds the installer and ZIP and attaches them to a draft GitHub Release; not code-signed | `tests/installer.test.ts` (data folder outside the program folder, installer events); by hand on the built installer: install (shortcuts, entry with icon), `scripts/packaged-test.cjs` on the installed EXE, update 0.2.0 → 0.2.1 keeps a board, default data folder, uninstall keeps data |
| Isolation | Sandbox/context isolation, no renderer Node API, sender checks, validated commands, blocked outgoing HTTP/WS | Existing Electron isolation checks preserved |

## Tasks View interaction update

The `feature/tasks-view-polish` branch adds inline list creation/renaming, collapsible lists, quick card editing and explicit cross-board movement, projected card drag and drop, keyboard movement, per-board scroll restoration, constrained popovers, dialog focus ownership, archive search and template previews. Card completion responds immediately while saving; creation drafts survive a failed command. Checklist items can move between checklists of the same card. The card dialog uses one column on narrow windows and honors reduced motion.

Shared interaction primitives live in `src/app/presentation` (`useDialogLayer`, `Popover`, `useMotionClose`). Task-specific view state remains under `features/tasks/ui/board`. `CardFace` shares visual composition with the drag preview; `CardQuickActions` composes the editor toolbar. The optional `checklistId` in `item.move` and `title` in `card.copy` retain compatibility with existing calls; service transactions own persistence and invariants, with no schema change.

Run `node scripts/tasks-view-test.cjs` and `node scripts/tasks-view-keyboard-test.cjs` after building for the interaction acceptance scenarios. For an isolated packaged preview, run `node scripts/package-preview.mjs` after the build: it creates a fresh directory below `work/previews`, with its own `.room-home` and data directory. `work/latest-tasks-preview.json` records the EXE path. `packaged-test.cjs` and `tasks-view-test.cjs` accept `ROOM_TEST_EXE`. This preview leaves the installed `out/` application and desktop shortcut intact.

## HTML previews

Save a self-contained `.html` file (for example a UI mockup generated by an AI assistant) and attach it to a card or an idea node. **Preview** opens it inside the app with phone (390 px), tablet (820 px) and desktop widths, a light/dark stage and reload. Escape closes only the preview, including when its document has keyboard focus; native keyboard routing keeps the iframe isolated. Previews are offline: inline scripts and styles run, but external scripts, fonts, images and requests are blocked, so the file must be self-contained.

Isolation: main serves only blobs attached under an `.html`/`.htm` name on `room-preview://html/<sha256>` with a strict CSP (`default-src 'none'`, inline script/style only, no connections, forms or frames). The renderer shows it in `<iframe sandbox="allow-scripts">` (opaque origin, no `window.workspace`, parent, storage or top navigation); the main window CSP allows frames only from `room-preview:`. Code: `src/platform/preview`.

## Design editor

The Design section embeds an open-source vector editor (MIT, see [Sources](#sources)) that reads and writes Figma `.fig` files. `npm run build:design-editor` (`scripts/build-design-editor.mjs`) checks out the pinned release (`v0.18.0-beta.1`), applies our changes (`scripts/design-editor/`: `changes.mjs` composes one file per topic — embedding, menus, theme, canvas, panels, prototype, agents, tiles, previewCache — of small anchored edits, `edit.mjs`; our own Vue components and modules, such as the main menu, Find layers, local styles and the Prototype tab, are in `files/` and copied in) and builds it into `design-editor/` with its license and `BUILD.json`. Our changes are switched on only in this build (`VITE_MYWORKSPACE=1`): the embed accepts the `room://app` page, no service worker, no AI welcome, usage/crash/update prompts, home tab bar, sharing/collaboration panel, voice call (it listed microphones and started Chromium's audio and video services) or AI tab, online font catalogs or the probe for a local automation (MCP) server, which the frame's CSP refused anyway; the cloud is off (`VITE_OPENPENCIL_CLOUD=off`). The menus, their shortcuts and the command palette come from one schema, filtered to what one embedded offline document needs (no other documents or tabs, versions, split views, theme or language, AI chat, icons from the internet, links to the editor's site); Settings keep General, Editor and Fonts. Like Figma, the editor has one header row: a main menu button (≡) whose submenus are File, Edit, View and the rest (nested submenus such as Export Selection included), **Find layers** (Ctrl+F: layer names and text on the current page; a result selects its layer, *Select all* and *Rename…* use the editor's own batch rename; *Replace* / *Replace all* change the text of text layers through the editor's Figma API, keeping styled ranges, resizing boxes, as one undo step) and the panel toggle — the document name is in our bar; only the Design and **Prototype** tabs on the right (no Code or Lint, statuses or document section; Prototype: a layer leads "on click" to a top-level frame, stored in Figma's `prototypeInteractions`, and *Preview* clicks through the frames; the `.fig` writer maps each link's target to the GUID that frame is saved under, so links keep their targets), no comment tool or minimap, rulers off by default, and a dot grid on the canvas (the editor's board grid, dim on dark pages); with nothing selected the right panel lists the file's **local styles** (text, color, effect and grid styles from imported Figma files; a style selects its layers); the computer's fonts are listed at once (the frame gets `local-fonts`); a new design starts on a dark page (`#121722`, written into `blank.fig` by the build script). The dark theme uses Orbit colors (`src/myworkspace-theme.css` generated by `scripts/design-editor/theme.mjs` from `00-tokens.css`) with Orbit mint as the accent (always, whatever an earlier build stored), so selection, rulers and focus match the app; the page passes the app language as `?lang=ru|en`. The canvas draws from cached tiles and, while a zoom's tiles render, shows other levels' tiles scaled; `tiles.mjs` keeps a fast wheel zoom from showing empty page color on designs with many images (over 128 images or 32 MB the editor draws image previews sized to the zoom): a decoded sharper preview marks the tiles under the image stale instead of dropping them, so they stand in until rendered again; the wheel's settling spell between notches renders the quantized level rather than exact levels the next notch discards; a moving frame spends up to 5 ms on tiles (2 in the release). Image previews requested beyond the decoder's 64 at once wait for a place instead of being dropped (they stayed empty until a zoom). `previewCache.mjs` keeps those previews between openings: before decoding an original the editor asks the page for a kept copy by the SHA-256 of the image's bytes (computed in the frame) and the copy's edge (embed methods `imagePreview` / `keepImagePreview`), and hands the page each copy it makes; the page passes them to `window.design.imagePreview` / `keepImagePreview`, and main validates them and keeps them in `data/runtime/design-image-previews/` (`features/design/infrastructure/imagePreviewCache.ts`: a cache outside backups, at most 256 MB, least recently used copies dropped, a damaged file is not found). Reopening a design with 150 images shows them in about 0.5 s instead of 2.8 s.

Isolation: main serves the folder on `room-design://editor` with a CSP that allows only its own files, WebAssembly and blob workers — no network (font and local-agent requests are blocked and the editor works without them) — and `frame-ancestors room://app`. The page shows it in an iframe (`sandbox="allow-scripts allow-same-origin allow-downloads"`: same-origin means its own `room-design:` origin, which it needs for storage, workers and WebAssembly); preload runs only in the main frame, so the editor has no bridge. The app denies every permission, download and child-frame navigation except what `designFramePolicy.ts` lets this origin do: clipboard and local fonts, PNG/SVG/PDF exports from its own `blob:` URLs through a save dialog, navigation within its own origin. The two talk only through the embed protocol (`src/platform/design-editor/presentation/designFrame.ts`): the page opens a `.fig`, runs one of the editor's own tools on it for an agent (`tool`), the editor reports unsaved edits, asks the page to save on Ctrl+S and for kept image previews, and the page exports the document 1.5 s after the last edit and before the section closes (`useDesignEditor`, registered with the `SaveCoordinator`). Saved bytes go through `window.design.save`, which stores a new blob and points the design to it. The frame is unmounted when the design closes: an open editor adds about 400 MB, and Chromium ends its process 5–15 s after closing (`scripts/design-memory.cjs` measures it).

Updating the editor: `node scripts/build-design-editor.mjs --check <tag>` applies our changes to that release in `work/op-check` and lists every change whose anchor moved; fix those anchors, then change `TAG`/`COMMIT` and rebuild.

Thumbnails and history: every `.fig` the editor saves carries a `thumbnail.png` it rendered itself. Main reads it from the ZIP (`infrastructure/figThumbnail.ts`, `yauzl`), re-encodes it with Electron and writes it to the shared `previews/<hash>.png`, so cards show `room://media/<hash>?preview=1` (the media protocol serves previews for any blob, originals only for images). Loading the section adds pictures missing for older files. A save keeps the replaced file in `d_versions` at most every 10 minutes (30 per design, `domain/rules.ts`); `version.restore` keeps the current file there first and the editor reopens the restored file. Without `design-editor/` the list still works and the section explains how to build the editor.

## Agents (MCP)

Agents such as Claude Code and Codex work with the sections through MCP. The app is the source of truth: it serves its sections' tools only on this computer, and agents reach them through a small MCP server over stdio, `scripts/mcp.cjs`, which they start themselves. Nothing writes to SQLite past the sections' services.

- **In the app** (`src/platform/agents`): while the app runs and agent access is on, `agentServer.ts` listens on `127.0.0.1` on a random port with a fresh token per start, refuses requests with an `Origin` header (browser pages) or a non-local `Host`, and validates every call with the tool's zod schema. It writes the port and token to `data/runtime/agents.json` (removed on exit) and the tool list to `data/runtime/agent-tools.json`; `runtime/` is not part of backups. A call runs like an IPC operation (`ipcGuard.run`): refused during restore or cleanup, counted for the close handshake.
- **Tools** live with their section (`features/<section>/infrastructure/agentTools.ts`, writing tools in `agentWriteTools.ts`) and are composed with `workspace_overview` in `src/app/main/agentAccess.ts`. Reading: `workspace_overview`, `tasks_list_boards`, `tasks_get_board`, `tasks_get_card`, `worlds_list`, `worlds_get` (the world as a tree of stars with links; `withFiles` lists each star's files with ids), `notes_list`, `notes_get`, `design_list`. Texts go both ways as Markdown (`platform/text/markdown.ts`, shared with the Notes export; `platform/text/markdownToDocument.ts` back to Tiptap documents). The Markdown readers and writers and every walk over a document or a tree of stars use explicit stacks, not recursion, and each parsing step consumes input: no text can make them loop or overflow the stack (`tests/text-trees.test.ts`). Quotes and lists from an agent nest at most as deep as a document may be (deeper ones stay text), "[ ]" outside a checklist stays item text, and a world plan holds at most 12 levels and 1000 stars per call.
- **Writing Tasks**: `tasks_create_board` (a whole board from a plan: lists, cards with Markdown descriptions, due dates, labels by name, checklists), `tasks_create_list`, `tasks_add_cards`, `tasks_update_card`, `tasks_move_card`, `tasks_add_checklist`, `tasks_update_items`, `tasks_rename`, `tasks_archive` ("delete" is archive; `restore` brings it back), `tasks_add_comment`. A plan applies through the ordinary Tasks commands inside one transaction (`TasksService.batch`, `application/agentPlans.ts`): all or nothing. After a writing tool the window reloads that section (`shell:data-changed`, `window.shell.onDataChanged`). Tasks has no undo; the archive keeps what an agent removed. **Writing Notes**: `notes_create` (several notes in one transaction; Markdown with `- [ ]` checklists, `[[Note title]]` and `[[kind:id|Title]]` links; labels by name), `notes_update`, `notes_archive`. **Writing Worlds**: `worlds_create` (a whole world from a tree of stars with Markdown texts, colors and links by star title, laid out like "Arrange"; `WorldsService.batch`, all or nothing), `worlds_add_stars`, `worlds_update_star` (also moves a star with its branch), `worlds_link`, `worlds_attach_images` (images from this computer by absolute path become a star's files through the ordinary validated import; the first becomes the cover when the star has none), `worlds_remove_files` (detaches a star's own files, all or none, like the panel's Remove; ids from `worlds_get { withFiles: true }`), `worlds_set_cover`, `worlds_update` (rename, archive); agents do not delete stars (`application/agentStarFiles.ts`, `application/agentWorlds.ts`). **Writing Design**: `design_import` (a `.fig` by absolute path, through the ordinary validated import), `design_update` (rename, archive), and the layers of a design through the bundled editor's own tools: `design_editor_tools` lists them (their manifest `design-editor/agent-tools.json` is written by the editor build), `design_inspect` runs reading ones and `design_edit` any of them (`set_image_fill` also takes a local `image_path`). Main sends the calls to the window (`design:agent-request`, `features/design/infrastructure/editorAgent.ts`); the Design section opens the design (`useDesignAgentRequests.ts`), runs each call through the embed protocol's `tool` method (`scripts/design-editor/agents.mjs`) and answers on `design:agent-reply`; an edit is kept as one new version, and a failed call reopens the last saved file. A board of screens from images is built with `scripts/design-editor/board-from-images.ts`, and screens laid out from layers (sprites placed by coordinates, live text, outlines) with `scripts/design-editor/screens-from-layers.ts`, both on the editor's packages, and then imported. Every section's screen reloads after an agent's change (`app/presentation/useAgentChanges.ts`).
- **Resources**: `resources_list` (items of the library by catalog and words of the name, pack or tags, read anew; `{ total, items, truncated }`, 300 by default), `resources_get` (one item as it is on disk now, with its files, the shaders its materials use when the manifest lists them — `builtin`, `file`, `package` or `missing`, written by the lab —, the absolute item folder and the catalog's `_Shared` folder, and the catalog's instruction), `resources_update` (fields, tags and note, written into the item's `manifest.json`), `resources_add` (a new item from absolute paths of an asset folder, a preview and a still frame: copied with `.meta`, manifest with GUIDs written — how the lab lays out effects); `workspace_overview` lists the catalogs. Putting an item into a Unity project is the agent's own file work, guided by the instruction and the `workspace-resources` skill; the app never writes outside its data folder.
- **Guides**: each section's instructions are a project skill, `.claude/skills/workspace-<section>/SKILL.md` (Claude Code loads it); the bridge serves the same text as the tool `workspace_guide` for other agents, also while the app is closed. Written: `tasks`, `notes`, `worlds`, `design`, `resources`.
- **The bridge** `scripts/mcp.cjs` (`@modelcontextprotocol/sdk`) reads `runtime/agents.json` of the data folder (`MYWORKSPACE_DATA_DIR`, else `<project>/data`) and forwards calls. While the app is closed it lists the tools from `agent-tools.json`, and every call answers that the app must be opened; it never starts the app. With access off, calls say so.
- **Settings → Agents (MCP)**: on by default; the switch takes effect at once and is remembered in `runtime/agent-access.json`.

Connecting: Claude Code opened in this folder picks up `.mcp.json` and asks once to allow the `my-workspace` server. Codex: add to `~/.codex/config.toml`

```toml
[mcp_servers.my-workspace]
command = "node"
args = ["A:/MyWorkspace/scripts/mcp.cjs"]
```

Checked by `tests/agents.test.ts` (token, local-only requests, protocol, read tools on real services) and `node scripts/agents-test.cjs` (a real MCP client starts the bridge, reads the running app, the Settings switch, the closed app); design layers by `tests/design-agent.test.ts` and `node scripts/design-agent-test.cjs` (needs the built editor).

## Using Worlds

Choose **Worlds** in the sidebar, then create a world (stored as an idea space). Each world starts with one main star. Select a node and use **New star** / **Add subsystem** to create children. The root cannot be deleted or reparented; other branches can be moved to another parent, or deleted with confirmation. Reparenting rejects hierarchy cycles. Additional links connect nodes within the same space without changing their parent hierarchy.

In **3D**, drag the background to orbit, use the right mouse button to pan, and the wheel to zoom. Click a sphere or its label to open its text and fly toward it. Drag the sphere itself to reposition it on a plane facing the camera; the result has persisted X/Y/Z coordinates. Double-click or choose **Enter branch** to focus on a subtree, then use breadcrumbs to move back. **Fit all** frames the visible branch. The node list and search provide navigation to small or distant nodes.

The reader supports formatted text, links (Ctrl+click to open externally), image/file import, native file drop, clipboard images, covers, and a full reading view. Images live in shared local storage; they are not embedded as base64 in text. **2D** (formerly Map) is an optional flat view of the same X/Y positions; dragging there preserves Z. **Document** reads the open branch top to bottom like a design document (`WorldDocument.tsx`, built by the pure `presentation/worldDocument.ts`): the scope star is the title and introduction, then a table of contents and numbered sections (branches, their leaves and deeper stars, in the order they were made) with each star's text, its images (cover first; click to enlarge), other files and its extra links both ways ("→ требует 1.4 …", "← …"; a click goes to that section, or opens a star outside the open branch). It is read-only and built from the stars every time, so it never drifts from the constellation; a heading opens its star in the panel for editing. Texts are drawn by the shared `platform/editor/ui/RichTextView.tsx` as React elements (no HTML strings, no editor instance per star). The view a world was left in (3D, 2D or document) is stored with the world (`space.view` command, `mode`).

The scene shows glowing stars sized by role (main star, hub with children, leaf), dashed extra links, and the node's image attachments floating around it (up to 8, cover first; click one to select its node). The distant sky is a sphere that follows camera translation, so zooming and panning cannot expose background boundaries: a nebula painted once by a noise shader into a texture, after the shader compiles in the background (it takes seconds on Direct3D; `SpaceNebula.tsx`: violet, magenta, teal and blue clouds, dust lanes, filaments and a galactic band) and three layers of twinkling stars. "Living space" adds drifting dust, a dozen asteroids on far orbits, rare shooting stars and lights travelling along the selected branch (`SpaceAmbient.tsx`, `BranchParticles`). Visual effects live in `src/features/worlds/ui/SpaceEffects.tsx` and `SpaceBackground.tsx` and use additive sprites and screen-space lines (a thin core over a faint halo), not post-processing. Selecting a node keeps its branch (ancestors and children) bright and dims other links. Labels and floating images are an HTML layer projected from node positions (`SpaceLabels.tsx`); every label is shown and stays right under its star (no moving to avoid others), smaller the farther its star is; where labels overlap, the nearer one is drawn on top and the selected one above all. Every star is drawn with all the others (`SpaceStars.tsx`): the cores as one instanced mesh and the glows and rings as instanced camera-facing quads, so a frame costs about ten draw calls whatever the number of stars (a world of 247 stars took about 1250 when each star was its own sprites); each `SpacePlanet` keeps only an invisible hit sphere for clicks and drags and reports where it shows its star. Labels sit on their own compositing layers and a frame writes only the label styles that changed, so moving the camera composites them instead of repainting. Styles are split into `worlds.css` (tokens, toolbar, stage), `-inspector`, `-space`, `-map` and `-document` parts. The 3D scene renders on demand, during interaction and short camera flights. "Living space" (on by default, toggled next to the camera controls) requests at most 30 frames per second and pauses while the window is hidden or unfocused or the system asks for reduced motion; dust and twinkle move in shaders, so the CPU only updates a few asteroid matrices. "Arrange" lays out every branch with a 3D force layout (`domain/layout.ts`, `d3-force-3d` as used by 3d-force-graph; the root keeps its place, the result is deterministic) and saves all positions in one `nodes.move` command; the undo button restores the previous positions with the same command. The WebGL module loads when the 3D view is used. Unsupported graphics can fall back to the map. Data is local; no external image, font, server, AI or network API is required. The interface font is Inter, bundled from `@fontsource-variable/inter` (SIL OFL 1.1) into `dist`, with Segoe UI as the fallback.

## Functional systems

The application evolves as a **modular monolith**: one local program containing systems with their own models, use cases, and interfaces. An interface workspace is a navigation concept; it does not replace responsibility boundaries in code.

| System | Responsibility and data | Status |
| --- | --- | --- |
| **Tasks** | All boards, lists, cards, checklists, labels, templates, archives, and task representations | Implemented in `src/features/tasks`: contract, domain, application service + repository port, SQLite infrastructure, ViewModel hooks/selectors and views |
| **Notes** | Standalone notes (Tiptap documents), labels, colors, pins, custom order, attachments, archive and trash | Implemented in `src/features/notes`: contract, domain rules, service + repository port, SQLite repository (schema 3), IPC/preload `window.notes`, store/ViewModel/selectors and views |
| **Design** | Design documents (`.fig` files in the shared storage), archive and trash; editing happens in the bundled design editor | Implemented in `src/features/design`: contract, domain rules, service + repository/file ports, SQLite repository (schemas 5–6: documents and save history), IPC/preload `window.design`, store/ViewModel/editor controller and views; the editor frame protocol is in `src/platform/design-editor` |
| **Worlds** | Idea spaces, hierarchical nodes, documents, links, attachments, positions and camera state | Implemented in `src/features/worlds` |
| **Resources** | The library under `data/library`: catalogs, items described by `manifest.json`, shared files, instructions; the folders are the source of truth (no tables, not in backups) | Implemented in `src/features/resources`: contract, domain rules (`domain/manifestSchema.ts`: manifest schema, safe paths, tolerant reading; `domain/manifest.ts`: file kinds, preview URLs, item and shared-use building, manifest updates), service + `LibraryStore` port (`application/service.ts` keeps the snapshot, runs operations one after another, shares a whole read between callers and reads again only a changed item or catalog, built by `application/snapshot.ts`; an id it does not know triggers one new read), file-system store (`infrastructure/fsLibraryStore.ts`, explicit stacks, folders listed a level at a time and items 32 at once; an item whose manifest lists its files is not walked, only its previews are looked at; atomic writes), `toView` (items without file lists for the window, `resources:files` for an open card), the `room://library` preview server (`libraryMedia.ts`), IPC/preload `window.resources`, agent tools, ViewModel/selectors and views |
| **App shell** | Welcome screen, board/mode selection, resizable sidebar, panels, messages, and interface settings | `src/renderer/main.tsx` (composition root), `AppSidebar.tsx` (+ `useSidebarWidth.ts`: local width while dragging, one `settings.update { sidebarWidth }` when it ends), `settings/` (data on disk, backup list), `BrandMark.tsx`, `OrbitBackdrop.tsx`, `WindowTitleBar.tsx`, `WelcomeScreen.tsx`, `WelcomeOrbits.tsx`, `StoragePanel.tsx`, `i18n.tsx`; shared `src/app/presentation` (Panel, PromptDialog/usePrompt, Toast, SaveCoordinator, PageErrorBoundary (recovery screen and page error reports), interactions, WorkspaceArchiveAction, useStorageActions for the Settings storage part, externalLinks) |
| **Storage / files** | Shared originals/previews, data categories and their cleanup, backups and restoration | File port/adapter, `storageMaintenance.ts`, `dataUsage.ts` (categories from each section's `infrastructure/dataUsage.ts`) and `dataMaintenance.ts` (history, cache, backups) in `src/platform/files`; ZIP backup/restore staging in `src/platform/backup/main/backupArchive.ts`; the live database swap in `src/main/main.ts` |
| **Localization** | RU/EN, date and unit formatting, system labels, and events | Implemented in `src/shared/i18n.ts` (English parts in `src/shared/translations/`), `src/renderer/i18n.tsx`, and settings |

Tasks is one system: a future calendar, table, or additional screen uses the same tasks and commands rather than creating independent card copies.

The sidebar uses the same navigation spacing in both modes. Sortable cards and columns retain their normal opacity while moving and dropping; a dashed border marks the source. Completion keeps card titles and the pending check readable. `useDeleteTaskCard` shares the confirmation and pending/error interaction between the editor and archive. `card.delete` accepts active and archived cards, removes owned records in a transaction and normalizes the remaining active card order. Shared attachment blobs remain available to other references and are reclaimed only by explicit unused-file cleanup. No database migration is needed.

Worlds is a separate system. A future integration such as creating a task from an idea would call a public Tasks command and store an `ideaId ↔ taskId` relationship. Task status would be read from Tasks. This integration is not implemented yet. A star component neither accesses task tables nor maintains its own copy of task business state. Systems may physically share one SQLite file with explicit table ownership.

## Current architecture

### Process boundaries

```text
Tasks View -> useTasksController ViewModel -> window.workspace
Notes View -> useNotes ViewModel -> window.notes
Ideas View -> useWorlds ViewModel -> window.worlds
Design View -> useDesign ViewModel -> window.design   (+ editor iframe on room-design://editor)
Resources View (ResourceGrid draws rows from presentation/gridLayout) -> useResources ViewModel (+ useLibrarySnapshot) -> window.resources   (+ previews on room://library)
Settings, links, close -> useStorageActions / App -> window.shell
                                    |
                        restricted preload / validated IPC
                                    |
Tasks: Service -> Domain + repository port    Ideas: Service -> Domain + repository port
                                    |
                     SQLite repositories + shared file adapter
```

The Notes ViewModel (`useNotes`) holds the open view (all, label, archive, trash), search, grid/list layout and the open note; `useNotesStore` serializes commands, merges title/text drafts per note for 400 ms and flushes them through the `SaveCoordinator`; lifecycle commands send pending drafts first. Pure `noteSelectors` split a view into pinned and other notes, search every word in the title and text, and highlight matches. A new note closed while still blank is removed with `note.discard`; permanent deletion is possible only from the trash.

Notes documents allow two node types beyond the shared base: checklists (`taskList`/`taskItem` from `@tiptap/extension-list`) and the link node, checked by `noteDocument` (`richDocumentWith` in `platform/text/document.ts`). The shared `RichTextEditor` takes extra `extensions`, toolbar `actions` and an overlay (`children`).

Links between sections live in `src/platform/links`: the `noteLink` node (kind `note`/`card`/`star`/`design` + id + title; the node keeps its original name so stored notes stay valid), its chip view, the `[[` suggestion list, pure `resolveLink`/`searchTargets`, and `linkedDocument`, the validator Tasks descriptions and star texts use (base nodes plus links; no schema change). A link stores only the target id; the chip shows the live title and state through `LinkResolverContext`. Sections never import each other for this: each section's `presentation/linkTargets.ts` decides which of its items are linkable (no templates, trash; archived with their list, board or world) and where one opens, and `app/presentation/LinkedSections.tsx` only gathers them and opens a target in its section (`SectionNavigation.toCard` / `toSection`, which closes an open task card). Notes receive cards, stars and designs and resolve notes themselves; task descriptions and star texts receive every target through `WorkspaceLinksProvider` and `useEditorLinks`. All sections load once the workspace starts, so links resolve everywhere.

Notes templates are notes with `isTemplate` (built-in presets in `presentation/builtInTemplates.ts` are written in the interface language when used). Before an edit changes the title or text, the previous state is kept in `n_versions` at most every 10 minutes (50 per note). Markdown conversion is pure (`domain/markdownExport.ts`, `domain/markdownImport.ts`); `infrastructure/markdownFiles.ts` writes the export folder and reads picked files.

The Worlds ViewModel is a facade over `useWorldStore` (load, serialized save queue, debounced camera/viewport saves, flush) and pure `worldSelectors` (open space, scope, breadcrumbs, search, parent options). The 3D view is split into `SpaceCanvas3D` (scene and links), `SpaceCamera`, `SpacePlanet` (hit target and drag), `SpaceStars` (how every star looks) and `SpaceLabels`; the inspector into `NodeInspector` and `NodeInspectorSections`.

Sections never import each other (`features/tasks`, `features/notes`, `features/worlds`, `features/design`, `features/resources`); only the composition roots know all of them. What they share is presentation: tokens, materials and tints, motion, and shared components — `WorkspaceTopbar` (section / item and save state), `ContextMenu` (the right-click menu of a list item), `SectionLoading`, dialogs and popovers in `src/app/presentation`, and `ImageLightbox` in `src/platform/files/ui`. 3D resources created in code go through `useDisposable` so replaced GPU buffers are released; `data/runtime/app.log` rotates at 1 MB (`src/app/main/appLog.ts`). It records main-process errors, a renderer, GPU or other child process that dies (`render-process-gone`, `child-process-gone`), an unresponsive window, and page errors as JSON lines (`"event":"page-error"`): `PageErrorBoundary` (`src/app/presentation`) reports an error while rendering through `window.shell.reportError` and shows a reload screen instead of a blank window, and `reportPageErrors` reports uncaught errors and rejected promises. The page is minified; the build keeps hidden source maps in `dist/` (not packaged) to read those stacks.

Renderer does not import `fs`, SQLite, or main-process modules. Preload exposes specific methods through `window.workspace` (Tasks), `window.shell` (links, clipboard text, storage and cleanup, backup/restore, page error reports, close handshake; `src/shared/shell.ts`, `src/app/infrastructure/shellPreload.ts`), `window.notes`, `window.worlds`, `window.design` and `window.resources`, and a receive-only `window.htmlPreview.onEscape` (main forwards Escape from a focused preview frame via `before-input-event`), rather than an unrestricted `ipcRenderer`. Preload runs only in the main frame, so previews get no bridge. Main validates request data and checks that the sender is the main `room://app` window. The interface loads locally and needs no HTTP server.

### Current file map

```text
MyWorkspace/
├─ AGENTS.md                       project development rules
├─ CLAUDE.md                       imports AGENTS.md for Claude Code
├─ .github/workflows/verify.yml    CI: build + unit tests on Windows and macOS, the macOS app (scenarios, package, DMG)
├─ .github/workflows/release.yml   tag v* → Windows installer + ZIP and macOS DMG + ZIP on a draft GitHub Release
├─ README.md                       architecture and project workflow
├─ docs/design/orbit/              Orbit design references (style guide and screen mockups, images)
├─ docs/screenshots/               README screenshots
├─ src/
│  ├─ main/
│  │  ├─ main.ts                    main composition root: paths, database, modules, protocols, IPC, window, restore swap
│  │  └─ preload.ts                 restricted window.workspace API (Tasks); exposes window.shell, window.notes, window.worlds and window.design
│  ├─ app/                         main/renderer composition and save coordination
│  │  └─ main/                     paths, ipcGuard (sender checks, operation counting), mainWindow (security, close handshake, crash logging), appLog (data/runtime/app.log), appProtocol (room://), shellIpc (links, storage, backup, restore, page error reports)
│  ├─ features/
│  │  ├─ notes/                     contracts, domain, application, infrastructure, ViewModel, UI
│  │  ├─ design/                    design documents: contracts, domain, application, infrastructure, ViewModel + editor controller, UI
│  │  ├─ resources/                 the library under data/library: contracts, manifest rules, service + store port, file-system store, room://library previews, IPC, agent tools, ViewModel, UI
│  │  ├─ worlds/            contracts, domain, application, infrastructure, ViewModel, UI
│  │  └─ tasks/
│  │     ├─ contracts.ts             typed command names + zod schemas (main validates, renderer type-checks)
│  │     ├─ domain/                  ordering.ts (reorder/drop index), events.ts (versioned card events)
│  │     ├─ application/             TasksService (validation + transaction), commands/ (typed handler table: boards, cards, checklists; no SQL), ports.ts (TasksRepository, clock)
│  │     ├─ presentation/            TasksContext, useTasksController, useCardEditor, board/card selectors, activityText
│  │     ├─ infrastructure/          SqliteTasksRepository, migrations, readTasksSnapshot, createTasksService, file references
│  │     └─ ui/                      Board (+ board/: Column, CardTile, NewCardForm, useBoardDnd), CardDialog + card-editor/, DescriptionEditor, TasksWorkspace, BoardNavigation, Templates/Archive panels
│  ├─ platform/
│  │  ├─ preview/                  HTML preview contract, room-preview protocol (main), viewer dialog (ui)
│  │  ├─ design-editor/            room-design protocol serving the bundled editor and its frame policy (main), pure frame rules, embed protocol client (presentation)
│  │  ├─ links/                    links between sections: link node + [[ suggestions (ui), targets resolve/search, linkedDocument validator
│  │  ├─ files/                    shared file port, Electron adapter, reference registry, media URLs
│  │  ├─ editor/ui/                shared Tiptap editor
│  │  ├─ text/                     shared document validator
│  │  └─ localization/             language provider for independent modules
│  ├─ shared/
│  │  ├─ types.ts                   the window.workspace Bridge (Tasks commands and card files); shell.ts — the window.shell bridge
│  │  ├─ i18n.ts                    locales, translator and system events; merges the English parts
│  │  └─ translations/              English for each system: common, tasks, notes, worlds, design
│  └─ renderer/
│     ├─ main.tsx                   App composition root: loading, mode, panels; composes Tasks, Notes, Worlds, Design and Resources
│     ├─ AppSidebar.tsx             brand, mode switch, system navigation slot, archive/settings
│     ├─ BrandMark.tsx              Orbit brand mark (SVG, currentColor), drawn after the brand tile that is the app icon
│     ├─ OrbitBackdrop.tsx          decorative SVG orbits, stars and bloom (main area, sidebar)
│     ├─ WelcomeOrbits.tsx          decorative Welcome constellation of the four sections; drawn 1:1 from 1440 x 760, scaled continuously by the shorter side below (welcomeOrbitLayout.ts), tiles and chips fade out before they reach the card
│     ├─ assets/orbit/              local Welcome preview images (cropped from docs/design/orbit)
│     ├─ WindowTitleBar.tsx         own title strip (drag area); native caption buttons via titleBarOverlay
│     ├─ WelcomeScreen.tsx          welcome card, decorative orbits, "open boards directly" preference
│     ├─ StoragePanel.tsx           settings, storage statistics, backup and restore
│     ├─ i18n.tsx                   useT (shell) and language selector
│     ├─ env.d.ts                   Vite declarations
│     ├─ styles.css                 imports styles/ parts in cascade order (02-sidebar holds the sidebar and its resize handle)
│     └─ styles/                    00-tokens … 12-motion: Orbit tokens, base, 01-materials (six layered materials: panel, surface, card, control, accent, primary), 01-tints (shared label/item colors), shell, 03-section-toolbar (shared section header), SVG orbit colors, welcome + its world, Tasks toolbar/board/tiles/card, editor, panels, responsive, preview, motion
├─ tests/                          model, persistence, localization, and Tasks invariant checks
├─ scripts/                        build tools, Electron checks, ui-screens.cjs reference screenshots, orbit-compare.cjs design comparison
│  └─ vfx-lab/                     fills the Resources library with Unity effects: Unity editor code, pack and project scripts, checks (own README)
├─ assets/app.ico                  application icon
├─ design-editor/                  bundled editor build (generated by npm run build:design-editor; not in Git, packaged)
├─ index.html                      local renderer entry point and CSP
├─ vite.config.ts                  renderer build
├─ forge.config.cjs                Electron packaging
├─ package.json / package-lock.json commands and dependency versions
├─ .room-home                      root marker used to locate application data
├─ data/                           user data; excluded from Git and packages
├─ work/                           temporary files and isolated test databases
├─ dist/                           generated Vite output
├─ dist-electron/                  main.cjs / preload.cjs generated by esbuild
└─ out/                            packaged application and ZIP
```

Tasks follows the same layering as Worlds: `TasksService` validates each command and runs its handler from `application/commands` (one typed table, one transaction) through the `TasksRepository` port, `SqliteTasksRepository` holds the Tasks SQL, and `createTasksService` wires them onto the shared connection from `src/app/main/openWorkspaceDatabase.ts`. The shared `blobs` table is file storage used by both systems; main accesses it directly for cleanup and media. `App` (`src/renderer/main.tsx`) only composes: Tasks navigation lives in `useBoardNavigation`, the Tasks main area in `features/tasks/ui/TasksWorkspace.tsx`, and prompts/toasts in `src/app/presentation`.

Future feature changes should extract the relevant responsibility instead of expanding these files without boundaries. An application-wide refactor is separate work, not an effect of this documentation change.

### Data model and ownership

| Entity / table | Relationship and meaning |
| --- | --- |
| `boards` | Board name, favorite flag, and archive state |
| `lists` | Belongs to a board through `boardId`; has a persisted order |
| `cards` | Belongs to a list through `listId`; description, completion, due date, order, archive state, and template flag |
| `checklists` / `items` | A checklist belongs to a card, an item to a checklist; item order and completion |
| `labels` / `card_labels` | A label belongs to a board; a separate relationship assigns it to a card |
| `comments` / `activity` | Personal notes and a card's system activity history. New `activity.message` values hold a versioned JSON event (`{"v":1,"type":...}`) formatted per language by `activityText`; older plain Russian records are kept unchanged and shown as legacy text |
| `blobs` / `attachments` | Hash-addressed original and its card relationship; name, MIME type, size, and preview flag |
| `settings` | RU/EN, welcome-screen preference, last selected board and the sidebar width (`sidebarWidth`, absent until first changed) |
| `c_spaces` / `c_state` | Idea space, root ID, archive/favorite state, flat viewport, 3D camera, preferred view, last space |
| `c_nodes` | Parent/space ownership, title, Tiptap document, color, XYZ position, cover |
| `c_links` | Additional same-space links beyond the parent hierarchy |
| `c_attachments` | Node-to-shared-blob attachment ownership |

Descriptions are serialized **Tiptap JSON documents**, not arbitrary HTML. A card's `coverId` references one of its attachments. A template uses the same card structure with `isTemplate`; creating a task copies content and resets completion. This is a model rule, not a visual-component rule.

Card completion and list position are independent data. A list named “Done” does not determine completion. Archiving preserves data; permanent deletion is a separate command.

### Mutation and persistence flow

1. A component reports intent: create a card, edit text, move an item, and so on.
2. `useTasksController` (`src/features/tasks/presentation`) serializes commands sent through `window.workspace` and registers its queue with the shared `SaveCoordinator`.
3. `preload.ts` forwards the specific call through IPC.
4. Main validates the sender; `TasksService.apply()` validates the command and executes the mutation in a transaction. Separate main handlers execute file-related use cases.
5. A confirmed `Snapshot` returns to renderer and updates `WorkspaceContext`. Attachment originals do not travel in the snapshot; only their metadata does.
6. React renders the new state. A draft or operation state must not become an independent committed entity before confirmation.

`Bridge.mutate` is typed by `src/features/tasks/contracts.ts`: the command name selects its payload type in the renderer, and `TasksService` parses the same zod schema in main. A TypeScript signature alone does not replace that main-process validation. New Tasks commands are added to the contract first.

On close, main requests pending saves to finish, the shared `SaveCoordinator` flushes both system queues and the debounced camera/viewport save, and main waits for active operations. The window then closes, SQLite is released, and application processes exit. Preserve this order when extracting controllers. A flush that fails is written to `data/runtime/app.log` and the window still answers the handshake, so a broken save cannot keep the window from closing.

## Extension direction: Model / ViewModel / View

The layer separation below is implemented for Worlds and remains the extraction direction for legacy Tasks code.

| Layer | Responsibility | Must not depend on |
| --- | --- | --- |
| **Model / Domain** | Entities and invariants: ownership, completion, copying, allowed relationships | React, Electron, SQL, DOM |
| **Application** | Use case/command, model and port coordination, transaction boundary | JSX or a concrete external adapter |
| **Infrastructure** | SQLite repository, file service, IPC, or external API implementation | Interface components |
| **ViewModel / controller** | Reads the model, prepares screen selectors and commands, manages loading/errors and the queue | SQL or unrestricted disk access |
| **View** | Renders props, available actions, and local interface state; emits events | Business rules or storage implementation |

Dependency direction is `View -> ViewModel -> client contract`; across IPC it is `Application -> Domain + ports`. Infrastructure implements ports, and the composition root connects concrete implementations. The model must not import UI code.

In React, a ViewModel can be a regular hook or a controller with a command interface; there is no need to import Zenject, C# classes, or a Unity state machine. Menus, focus, hover, and editing drafts may remain in the View. A persistent card or a template-copying rule may not.

Composition example: `BoardView` receives prepared lists and handlers, `ColumnView` receives cards and actions, and `CardPreview` renders one card. The editor composes `DescriptionEditor`, `ChecklistView`, `AttachmentsView`, and `LabelsView`. Changing a layout should not rewrite persistence or task rules.

### Directory layout as modules are extracted

```text
src/
  app/                            renderer composition, navigation, shared providers
  main/                           Electron composition root and IPC registration
  features/
    tasks/
      domain/                     pure task types and rules
      application/                use cases, commands, and ports
      infrastructure/             system-specific SQLite/IPC adapters
      presentation/               view models, controllers, and hooks
      ui/                         React views and composed components
      contracts.ts                public serializable DTOs and commands
    notes/                        implemented: contracts + all five layers
    worlds/               implemented: contracts + all five layers
  platform/                       shared file, backup, and settings adapters
  integrations/                   cross-system use cases and external adapters
  shared/                         genuinely shared contracts and utilities only
```

Create directories together with their implementations. Infrastructure requiring Node/Electron belongs only in the main build; renderer uses an IPC client adapter instead of importing a backend service. Relative imports must not bypass process boundaries.

### Adding a feature

1. Identify its owner: Tasks, another system, or a shared platform capability. Define the invariants and use case.
2. Specify command input and result; add a validated contract and ports. Do not replace stable IDs with names or array indices.
3. Implement the rule in Domain/Application and concrete persistence in Infrastructure. Schema changes need compatibility, migration, and a backup before transforming existing data.
4. Assemble dependencies in the composition root and expose a restricted IPC method. Do not instantiate persistence services in React components.
5. Add the ViewModel and composed Views, RU/EN, loading state, and error presentation. Reuse shared editing and attachment capabilities through their contracts; extract the current task-bound implementation behind an adapter first if another system needs it.
6. Verify affected invariants and behavior, then update this README (its capabilities table included).

For a small existing feature change, extract the affected responsibility next to its current module. A new calendar does not need another task database, and a new label does not require restructuring every layer.

## Storage

All working data lives in one data directory: `A:\MyWorkspace\data` for this repository (development and its `out\` build), `%APPDATA%\MyWorkspace\data` for an installed copy on Windows and `~/Library/Application Support/MyWorkspace/data` on macOS (see [Data directory](#data-directory)):

| Path | Contents |
| --- | --- |
| `workspace.sqlite` | Text, boards, cards, checklists, and settings |
| `attachments` | Original imported files |
| `previews` | Reduced-size images |
| `backups` | Backups saved in the default suggested location |
| `runtime` | Electron support files and the error log |
| `opened` | Attachment copies for opening in external programs |
| `library` | The Resources library: one folder per catalog, one per item with its `manifest.json`, previews and asset files (`.meta` included); ordinary readable folders, not in backups |

Importing copies the file into storage: moving its source does not break the attachment. Identical file contents share one original. Archived cards, templates, and archived idea spaces retain their references; cleanup does not remove their attachments. A registry in the main composition root aggregates references from both systems.

The first version limits one attachment to 100 MB. For images below 25 MB, the app attempts to create a lightweight preview; originals remain unchanged. Electron cannot decode WebP for previews, so WebP and GIF thumbnails show the original directly; the choice is one rule, `thumbnailUrl()` in `src/platform/files/presentation/media.ts`. Text is stored in SQLite, not browser localStorage. Schema version 2 adds the idea tables, schema version 3 the Notes tables (`n_notes`, `n_labels`, `n_note_labels`, `n_attachments`) schema version 4 note templates (`isTemplate`) and history (`n_versions`), schema version 5 the Design table (`d_documents`) and schema version 6 its save history (`d_versions`), each without changing earlier records. Before upgrading an existing database, startup saves a raw copy: `backups/before-constellations-*.sqlite` (from schema 1) `backups/before-notes-*.sqlite` (from schema 2) `backups/before-note-history-*.sqlite` (from schema 3) `backups/before-design-*.sqlite` (from schema 4) or `backups/before-design-history-*.sqlite` (from schema 5). Design files are `.fig` blobs in the same storage; every design (active, archived or trashed) keeps its current file and its history referenced. Notes attachments, including archived and trashed notes, are part of the file reference registry, so cleanup keeps them. ZIP format 2 contains both systems and shared blobs; restore also accepts format-1/schema-1 backups and migrates them. Restoring an older Tasks-only backup replaces the current ideas too; the automatic before-restore ZIP preserves the previous complete state.

Settings show the size of the **data directory** by category. Each section reports its own files as active, archived/trashed or history only, its archived items and history records (`features/*/infrastructure/dataUsage.ts`, registered in `composeModules`); `platform/files/main/dataUsage.ts` counts a file shared by several categories once (main → archive → history). **Clear history** deletes card events, note versions and design save history in one transaction and then only the files no longer referenced; titles, texts, completion, checklists, personal notes and every design's current file stay. **Clear cache** deletes previews and opened copies and rebuilds the previews of referenced files at once (images in `LocalFileStorage.imagePreview`, `.fig` pictures in Design). Backups in `backups/` (ZIP copies and raw copies before migrations) can be deleted by name; nothing outside that folder. The Resources library (`library/`) is shown as its own line: it is the user's own folders, rebuilt from asset packs by the lab, so ZIP backups and restore neither include nor touch it, and no cleanup deletes anything in it. **Delete data** removes one section's archive (and trash) for good or all of its data (the name typed to confirm); each section does it with its own command (`archive.purge`, `data.clear`), and `platform/files/main/dataMaintenance.ts` first saves a ZIP backup to `backups/before-…room.zip`, then deletes only the section's files nothing refers to any more (`app/main/dataServices.ts` wires the sections in). Other sections and the settings stay. The data folder is counted Application files, source code, `node_modules`, installation caches, and test data under `work` are not included. Backups saved to another selected location are counted separately as well.

Data is not sent to the cloud. There is no local HTTP server, and normal launches do not open a debugging port. The interface is isolated from Node.js and system operations use restricted, validated commands. Local storage does not itself encrypt data or protect it from other programs running under the same Windows account.

## Development

Stack: Electron 45.5, React 19, TypeScript, Vite, built-in SQLite, Tiptap, dnd-kit, Three.js / React Three Fiber / Drei, and React Flow. Exact versions are pinned in `package-lock.json`.

```powershell
Set-Location 'A:\MyWorkspace'
npm ci            # install the dependencies pinned in package-lock.json
npm run dev       # build and open the window
npm test          # model, persistence, and rule checks
npm run test:ui   # Electron integration scenarios
npm run test:suite # the four sections together on one demo profile
npm run make      # package the application, the installer and a portable ZIP
```

On a Mac the same commands run in Terminal from the repository folder (`cd` to it instead of `Set-Location`); `npm run make` there builds the macOS app, DMG and ZIP. `.npmrc` keeps the npm cache in `.cache/npm` of the repository on both systems.

`scripts\io-test.cjs` verifies image paste and native File drag and drop. It restores the clipboard's previous contents. Tests use separate databases under `work`, not the user's `data` directory, including the packaged test.

### Build and additional checks

| Command | Purpose |
| --- | --- |
| `npm run build` | TypeScript checking, Vite -> `dist`, esbuild -> `dist-electron` |
| `npm start` | Opens the previously built sources; without rebuilding it may show the previous version |
| `npm run dev` | Builds and launches Electron; there is currently no persistent dev server/HMR |
| `npm test` | Model/SQLite and localization Node tests using separate test databases |
| `npm run test:ui` | Electron card, drag and drop, template, backup, restore, and restart scenarios |
| `npm run test:suite` | `scripts/suite-test.cjs`: the four sections on one demo profile (`scripts/helpers/demo.cjs`) — data after a restart, links across sections, data categories, backup/restore of all four, close handshake, RU/EN |
| `node scripts/demo-profile.cjs [--open]` | The same demo profile in `work/demo-profile` for a look by hand; `--open` starts the app on it |
| `node scripts/language-test.cjs` | RU/EN, keyboard listbox, viewport bounds, failed save/retry, persisted choice and dialog titles |
| `node scripts/io-test.cjs` | Image paste and importing a real File through drag and drop |
| `node scripts/space-background-test.cjs` | Rendered sky at maximum zoom, reverse view and long pan; accepts `ROOM_TEST_EXE` |
| `node scripts/readme-screens.cjs` | The README screenshots in English on isolated demo data: Welcome, Tasks, Notes, Worlds 3D and document, Design (a board of the other shots) into `docs/screenshots/` |
| `node scripts/notes-features-test.cjs` | Notes templates and checklist progress, `[[links]]` to notes and task cards, backlinks, version restore, saving/using templates, Markdown export/import |
| `npm run build:design-editor` | Builds the pinned editor release with our changes into `design-editor/` (needs Git and Bun 1.4.4) |
| `node scripts/design-test.cjs` | Design editing: Orbit look and trimmed menus, draw + autosave, edits kept when leaving the section, card thumbnail, reopen after restart, history restore; screenshots in `work/screens/design` |
| `node scripts/design-files-test.cjs` | Design files: export/import `.fig`, trash/restore, rename, light page opens dark, editor downloads and frame navigation limits |
| `node scripts/design-memory.cjs` | Memory of the app with the editor open, after closing it and after opening five designs |
| `node scripts/build-design-editor.mjs --check <tag>` | Lists which of our editor changes no longer apply to another release (nothing is built) |
| `node scripts/sidebar-test.cjs` | Resizable sidebar: drag, keys, double-click reset, range, kept after restart, icons in a narrow sidebar, a narrow window |
| `node scripts/layout-screens.cjs <name>` | Screenshots of the four sections at 900/1100/1440 px and sidebar widths 200/272/420 into `work/screens/<name>` |
| `node scripts/data-test.cjs` | Settings, data on disk: categories, clear history keeps completion, clear cache rebuilds a preview, delete a chosen backup |
| `node scripts/links-test.cjs` | Links between sections: `[[` to a design from a note and a task description, live titles after a rename, opening the design, a note link from a task |
| `node scripts/notes-test.cjs` | Notes: quick capture, editor with files/labels/pin, blank-note discard, search, keyboard reorder, archive/trash/restore/delete, save on close, restart and RU/EN |
| `node scripts/worlds-test.cjs` | Worlds scene: real 3D camera/drag, stars, images, links, branches, reading, Arrange/undo, map |
| `node scripts/worlds-data-test.cjs` | Worlds data: worlds, favorites, archive, backup/cleanup/restore, last keystroke on close, no process left, restart and RU/EN |
| `node scripts/tasks-view-test.cjs` / `tasks-view-keyboard-test.cjs` | Tasks view: inline lists, failed save/move, dialogs and drag; keyboard, filters, archive, autoscroll, narrow layout, checklist transfer, scroll restore |
| `node scripts/error-log-test.cjs` | Page errors and rejected promises reach `data/runtime/app.log`; the report channel refuses unknown fields |
| `node scripts/drag-loop-test.cjs` | A tall last card dragged up through the gaps of a list of cards of different heights: no render loop (the gap between cards means the card below), it lands on top |
| `node scripts/resources-test.cjs` | Resources on a seeded library: posters through `room://library`, GIF under the pointer, two quick tag edits and the note in `manifest.json`, the agent request on the clipboard (restored after), shared files, instruction edit, Refresh shows an item laid out outside and a replaced poster under a new URL, a recorded WebM plays and seeks, a new resource from picked files and its edit, an agent's change through the MCP bridge shows in the open section, a new catalog |
| `node scripts/resources-perf.cjs [N]` | Resources at scale on a synthetic library of N items (default 1000; needs `ffmpeg` to draw the previews, items link to them): time to the first tile, snapshot size, read times, long tasks while scrolling, memory after scrolling, hovering 150 tiles, opening 30 cards, search, "always" play and five round trips to another section; fails when memory grows from round to round; pictures of the grid and a card in `work/screens/resources-perf` |
| `node scripts/filtered-drag-test.cjs` | Card and list drag with a label filter on: reorder in a list, move to another list, hidden cards keep their places |
| `node scripts/compatibility-test.cjs` | Existing schema-1 data migration and restoring a format-1 backup |
| `node scripts/packaged-test.cjs` | Packaged app (`out/Orbit-<platform>-<arch>`, `scripts/helpers/packaged.cjs`), immediate-close saves and complete process exit; isolated data only |
| `node scripts/dock-test.cjs` | macOS only (skips elsewhere): closing the window keeps the app, the Dock reopens a window on the same data, Quit saves a pending edit and leaves no process |
| `node scripts/quick-fixes-test.cjs` | Settings/sidebar, readable card/list drag/drop and pending completion, failures/retry, direct deletion/restart; accepts `ROOM_TEST_EXE` |
| `npm run package` | Source checking/building and standalone EXE packaging |
| `npm run make` | The same steps plus, on Windows, the installer (`out\make\squirrel.windows\x64\Orbit-<version>-Setup.exe`) and a portable ZIP (`out\make\zip\win32\x64\`); on macOS the disk image (`out/make/dmg/arm64/Orbit-<version>-arm64.dmg`) and a ZIP (`out/make/zip/darwin/arm64/`) through Electron Forge |

`scripts/language-test.cjs`, `scripts/worlds-test.cjs` and the scenarios built on `scripts/helpers/app.cjs` (shared launch on isolated data, dialogs, close handshake, memory; section helpers `tasks.cjs`, `design.cjs`) support `ROOM_TEST_EXE`: when set, it tests the selected packaged `.exe`; otherwise it tests the local development build. An isolated data directory is supplied through `MYWORKSPACE_DATA_DIR`. A passed run removes its folders under `work/` (`scripts/helpers/cleanup.cjs`; `npm test` removes what the run added); a failed run keeps them, and `MYWORKSPACE_KEEP_TEST_DATA=1` keeps them always. `work/op` (the design editor checkout) and the screenshots in `work/screens` stay.

**Legacy test:** `scripts/ui-smoke.cjs` uses a fixed `work/ui-smoke-data` directory and assumes a first launch. Prefer `npm run test:ui`. The packaged test now always uses isolated test data and never opens the real user database.

Documentation checks do not require launching the application. For source changes, choose verification based on affected layers. Passing TypeScript/tests does not update the user's EXE: that requires packaging and separate verification of the result. Do not rebuild over a running user application or terminate it forcibly at the risk of losing drafts.

### Data directory

`resolveDataDir()` (`src/app/main/paths.ts`, rule in `src/app/main/installation.ts`) decides it once at startup, in this order:

1. `MYWORKSPACE_DATA_DIR`, if set (tests, experiments under `work/`; an installed copy can be pointed elsewhere with it too).
2. `<root>\data`, where `<root>` is the nearest folder holding the `.room-home` marker, up to 7 levels above the app: the repository, so development and `out\Orbit-win32-x64\Orbit.exe` (or `out/Orbit-darwin-arm64/Orbit.app`) use the repository's `data`.
3. A packaged copy without the marker (the installed app, an unpacked ZIP): `%APPDATA%\MyWorkspace\data` (Roaming) on Windows, `~/Library/Application Support/MyWorkspace/data` on macOS (Electron's `appData` on each system). It is outside the program folder `%LOCALAPPDATA%\Orbit`, which the installer replaces on every update and removes on uninstall, so installing, updating and uninstalling keep the user's data; removing it is a separate, manual step.
4. Development without the marker: `<app>\data`.

Electron's own files (`userData`, session, crash dumps) live in `<data>\runtime`, so the single-instance lock follows the data directory. The installed copy does not see this repository's data; to move data into it, use a ZIP backup and restore in Settings. The internal name stays `MyWorkspace` (the `%APPDATA%` folder, `MYWORKSPACE_DATA_DIR`, the backup manifest), while the program, its shortcuts and its "Installed apps" entry are called Orbit. Build artifacts and user storage must remain separate.

### Windows installer and releases

`npm run make` builds, next to the portable ZIP, a per-user installer with Electron Forge's Squirrel.Windows maker (`forge.config.cjs`): `Orbit-<version>-Setup.exe`. Squirrel was chosen because it is Forge's own Windows maker (no second build system as with electron-builder/NSIS, no WiX Toolset to install as for an MSI) and installs without administrator rights. What it does:

- installs into `%LOCALAPPDATA%\Orbit` (`app-<version>\Orbit.exe` plus Squirrel's `Update.exe`) and opens Orbit once installed;
- Squirrel starts the installed EXE with `--squirrel-install`, `--squirrel-updated`, `--squirrel-uninstall` or `--squirrel-obsolete`; `src/app/main/installerEvents.ts` answers before any data folder or window exists: Start menu and desktop shortcuts on install, the Start menu one renewed on an `Update.exe` update, both removed on uninstall (with the then empty Start menu folder), then quits. It also puts the app icon at `%LOCALAPPDATA%\Orbit\app.ico` and names it as `DisplayIcon` in the app's "Installed apps" entry (`HKCU\…\Uninstall\Orbit`), so the list shows Orbit's icon and Squirrel downloads nothing;
- an update is the newer `Setup.exe` run over the old one: Squirrel installs it like a first install (shortcuts made again), puts `app-<new version>` in place of the old folder and keeps the data; there is no automatic update check (the app makes no network requests). Uninstall from Settings → Apps → Installed apps → Orbit;
- uninstall removes the program, shortcuts and entry; Squirrel cannot delete its own running `Update.exe`, so `%LOCALAPPDATA%\Orbit` keeps it and a `.dead` marker (a few files) until the next install clears them or they are deleted by hand;
- the data directory is not touched by any of this (see [Data directory](#data-directory)). Close Orbit before updating or uninstalling, so its last edits are saved.

The installer is **not code-signed**. Windows SmartScreen shows "Windows protected your PC" on first run of the downloaded `Setup.exe`; the user clicks **More info → Run anyway**. Signing needs a code-signing certificate (`windowsSign` in the Squirrel maker config); none is configured.

`forge.config.cjs` refuses to package without `design-editor/BUILD.json`, so a release never ships without the Design editor (`npm run build:design-editor` first).

**Releasing a version:**

1. Raise `version` in `package.json` (and the `# Orbit — <version>` heading here), run `npm install` so `package-lock.json` follows, commit on `main`.
2. Tag the commit with the same version and push it: `git tag v0.3.0`, `git push origin main v0.3.0`.
3. `.github/workflows/release.yml` runs on `windows-latest` and `macos-latest`: checks that the tag equals `v` + `package.json` version, `npm ci`, builds the design editor (Bun 1.4.4), `npm run verify`, `npm run make`, and creates a **draft** GitHub Release for the tag with the installers attached and generated notes (a re-run uploads the files again).
4. Open the draft under Releases on GitHub, edit the notes and **Publish release**.

The workflow builds each system on its own runner (`windows-latest`, `macos-latest`) and a last job attaches all four files (Windows `Setup.exe` and ZIP, macOS DMG and ZIP) to the one draft.

The same installer can be built locally with `npm run make` (close the running `out\` app first: packaging replaces `out\Orbit-win32-x64`). To try an installed copy without touching real data, set `MYWORKSPACE_DATA_DIR` to a folder under `work\` in the shell that runs `Setup.exe` and the installed `Orbit.exe`, and uninstall afterwards.

### macOS disk image

On a Mac (Apple Silicon), `npm run make` builds a ZIP of `Orbit.app` with Electron Forge and `Orbit-<version>-arm64.dmg` in `postMake` (`forge.config.cjs`, `scripts/make-dmg.cjs`; Forge's DMG maker depends on native modules that do not build on current Node). The disk image window is laid out like other Mac installers by [dmgbuild](https://github.com/dmgbuild/dmgbuild) (Python 3.11+, pinned in `scripts/dmg-requirements.txt`: `pip install -r scripts/dmg-requirements.txt`): Orbit on the left, the Applications link on the right, the background `assets/dmg/background.png` (+ `@2x`) with an arrow between them and the first-launch steps, drawn by `node scripts/dmg-background.cjs` (it also holds the icon positions). Without dmgbuild a plain image with the same two items is made by `hdiutil` and a warning says so; CI requires it and keeps a Finder screenshot of the window as the `dmg-window-screenshot` artifact.

- Install: open the DMG and drag Orbit into Applications. There is no updater; a newer DMG replaces the app the same way, and the data stays in `~/Library/Application Support/MyWorkspace/data`.
- The app is **ad-hoc signed and not notarized** (no Apple Developer account). Apple Silicon runs no unsigned app, so `postPackage` in `forge.config.cjs` signs it with `codesign --sign -`. macOS still blocks the first launch of a downloaded copy: open Orbit from Applications and close the warning with **Done** (not *Move to Trash*); then, within about an hour, **System Settings → Privacy & Security**, scroll down to **Security**, click **Open Anyway** next to the line about Orbit and confirm with the password (this is not *Screen Time → Content & Privacy*). Or, in Terminal: `xattr -dr com.apple.quarantine /Applications/Orbit.app`. Notarization would need an Apple Developer ID (`osxSign` and `osxNotarize` in `packagerConfig`); none is configured.
- To move data from Windows, make a ZIP backup in Settings there and restore it in Settings on the Mac.

### Sources of the development rules

The composition-root, feature-service, and Model / ViewModel / View approach was adapted from the local Battle City project's rules and [AI Unity Pipeline](https://github.com/SinlessDevil/AI-UnityPipeline/blob/main/AGENTS.md). Following the [Pipeline adaptation principles](https://github.com/SinlessDevil/AI-UnityPipeline#step-2-adapt-the-rules-to-the-current-project), these documents describe this application's actual technologies and commands. Unity, Zenject, Addressables, and game-build constraints are not carried over.

Tasks, Notes and Worlds are implemented. Advanced task views, automations, idea-to-task integration, and GitHub integrations belong to later stages.

## Sources

Projects whose code or ideas the application uses (to be completed):

- Design editor: [OpenPencil](https://github.com/open-pencil/open-pencil), MIT — built from source with our changes; its license ships as `design-editor/LICENSE-OpenPencil.txt`.

## License

Orbit is released under the [MIT License](LICENSE). Bundled third-party code keeps its own license (see Sources).

## Agent skills and tools

Everything an AI agent (Claude Code, Codex, ...) can use when working on this repository. Project skills live in `.claude/skills/<name>/SKILL.md`; Claude Code loads them automatically, other agents should read the matching file before such a task.

### Project skills

| Skill | Use it for |
| --- | --- |
| `verify` | Choosing and running checks (build, unit tests, Electron scenarios, screenshots, packaged EXE) and reporting what was verified |
| `add-task-command` | Adding or changing a persisted Tasks command through contracts → domain → service → repository, with invariant tests and RU/EN strings |
| `ui-preview` | Self-contained HTML mockups for the in-app preview, app screenshots, Orbit comparison images |
| `mockup-to-ui` | Matching a mockup or reference image: measure colors, map them to tokens, implement with the material system (`01-materials.css`), compare side by side |
| `workspace-tasks` | Working with the user's boards through the my-workspace MCP tools: plans as boards, card style, labels, edits, archive (also served as `workspace_guide`) |
| `workspace-notes` | Notes through MCP: one topic per note, checklists, labels, colors, links, importing from Keep or documents (secrets are never copied) |
| `workspace-worlds` | Decomposing an idea into a world: branches, leaves, star texts, colors with meaning, cross links, one call |
| `workspace-design` | Design through MCP: boards of screens and asset sheets from images (`board-from-images.ts`), screens laid out from layers (`screens-from-layers.ts`), importing `.fig`, archive |
| `workspace-resources` | The Resources library through MCP: finding items, putting one into a Unity project (own files with `.meta`, shared files by GUID, never overwriting), tags and note, the `manifest.json` format for laying out new items, adding a whole pack through the Unity lab (job file, plan, recording), and collecting from the user's Unity projects every effect the library lacks (`scripts/vfx-lab/harvest` scripts: index, select, stage, record, check) |

### Design and comparison scripts

| Command | Purpose |
| --- | --- |
| `python -I scripts/palette.py <image> [--box X0,Y0,X1,Y1] [--pick X,Y]` | Dominant colors of an image or region, nearest token in `00-tokens.css` and ΔE (local, Pillow) |
| `node scripts/orbit-compare.cjs <name>` | Welcome and a reference-like Tasks board at the Orbit reference size, side-by-side `compare-*.png` |
| `node scripts/ui-screens.cjs <name>` | Screenshots of Welcome, board, card and 3D into `work/screens/<name>` |
| `node scripts/space-demo.cjs <name>` | Populated idea space screenshots: 3D overview, a hub, the arranged layout and the document view |
| `python -I scripts/make-icon.py [--preview <png>]` | Regenerates `assets/app.ico` from the Orbit brand tile of `docs/design/orbit/01-style-guide.png` itself: the tile is cut out of the mockup, the panel around it becomes transparent and its mint light a soft halo; 16–32 px without the halo (local, Pillow) |

### VFX lab: filling the Resources library

`scripts/vfx-lab` holds everything that records Unity particle effects into `data/library/VFX`. The recording runs in a separate Unity project (the lab), whose `Assets/Lab` is a link to `scripts/vfx-lab/unity`; the assets themselves are never in Git. Steps, settings and the usual causes of a pink or empty preview are in [scripts/vfx-lab/README.md](scripts/vfx-lab/README.md).

| Folder | Use it for |
| --- | --- |
| `scripts/vfx-lab/packs` | Adding a `.unitypackage` pack: `unpack.sh`, `make-job.mjs`, `run-job.sh` |
| `scripts/vfx-lab/harvest` | Collecting from Unity projects every effect the library lacks: `index.py`, `select_fx.py`, `stage.py`, `run.sh`, `revive.py`, `annotate.py` |
| `scripts/vfx-lab/checks` | Checking the library: `check.py` (empty, pink, cropped previews), `holes.py` (see-through GIF frames), `validate.mjs` (manifests and missing files), `relabel.py` (pipeline labels) |
| `scripts/vfx-lab/unity` | The Unity editor code that records a prefab; the look of all previews is in `Editor/LabSettings.cs` |

The lists of the user's own packs and projects (`packs/list.json`, `harvest/packs.json`) stay out of Git; `*.example.json` shows their format.

### Built-in Claude Code commands worth using

| Command | When |
| --- | --- |
| `/code-review` | Correctness review of the current diff before a larger commit |
| `/security-review` | Changes to IPC, preload, protocols, previews, file import or anything touching the sandbox/CSP |
| `/simplify` | Cleanup pass on changed code (reuse, duplication) |

### Recommended plugins (claude.ai plugin directory)

| Plugin | Why | Status |
| --- | --- | --- |
| `figma` | Read Figma files and tokens when a design comes from Figma | enabled |
| `frontend-design` (Anthropic) | UI implementation guidance: composition, typography, states | enabled |
| `Design` (Anthropic) | Design critique, accessibility/contrast review, design-system work | enabled |

Not recommended here: palette services that upload images to an external API (keep design data local), large third-party React skill packs (broad permissions, mostly irrelevant), a Playwright MCP server (Playwright is already used directly by the scripts above).
