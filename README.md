# My Workspace — 0.2.0

A personal Windows desktop application. Boards, cards, and attachments are stored on this computer. The working project is located at `A:\MyWorkspace`.

This README is the project map: the actual structure, data ownership, startup, and extension approach. Mandatory development rules live in [AGENTS.md](AGENTS.md); implemented capabilities are tracked in [docs/FEATURES.md](docs/FEATURES.md).

The application uses **TypeScript**, which adds checked types to JavaScript; it is not Java. React components build the interface, while Electron provides a desktop window and access to local system capabilities. Keep this README and the agent rules in English.

## Launch

Open **My Workspace** on the desktop, or `My Workspace.lnk` in the project root. The executable is `out\MyWorkspace-win32-x64\MyWorkspace.exe`.

The interface supports **Russian / English**. The language selector is available on the welcome screen and under **Settings and storage**. The choice persists. Existing board/list names and user-authored notes are not translated; a new board's starter lists use the selected language.

Normal use does not require Codex, Node.js, or a terminal to be running. Closing the last window terminates the application; it does not remain in the tray or run background tasks.

## Implemented capabilities

- A welcome screen with an option to open boards directly.
- Multiple boards, favorites, renaming, and archiving.
- Custom lists, renaming, archiving, and list drag and drop.
- Card creation and drag and drop within and between lists.
- A full card editor: formatted text, checklists, labels, due date, completion, personal notes, and activity history.
- Images and files: file picker, drag and drop, clipboard image paste, viewing, and card covers.
- Card templates and copying. New tasks start with unchecked checklist items.
- Search by title and description, plus completion and label filters.
- Card, list, and board archives with restoration; permanent card deletion from the archive.
- Disk usage statistics and cleanup of unused attachments.
- Full ZIP backup and restoration. Restoration automatically backs up the previous state first.
- Separate idea spaces with a real 3D scene, orbit/pan/zoom, fly-to-node, draggable stars, branches and extra links.
- Rich idea text, images/files, covers, a full reading view, search, favorites and a space archive.
- Optional flat map, using the same node data and relationships.

## Using Constellations

Choose **Constellations** in the sidebar, then create an idea space. Each space starts with one main star. Select a node and use **New star** / **Add subsystem** to create children. The root cannot be deleted or reparented; other branches can be moved to another parent, or deleted with confirmation. Reparenting rejects hierarchy cycles. Additional links connect nodes within the same space without changing their parent hierarchy.

In **3D**, drag the background to orbit, use the right mouse button to pan, and the wheel to zoom. Click a sphere or its label to open its text and fly toward it. Drag the sphere itself to reposition it on a plane facing the camera; the result has persisted X/Y/Z coordinates. Double-click or choose **Enter branch** to focus on a subtree, then use breadcrumbs to move back. **Fit all** frames the visible branch. The node list and search provide navigation to small or distant nodes.

The reader supports formatted text, links (Ctrl+click to open externally), image/file import, native file drop, clipboard images, covers, and a full reading view. Images live in shared local storage; they are not embedded as base64 in text. **Map** is an optional flat view of the same X/Y positions; dragging there preserves Z.

The scene shows glowing stars sized by role (main star, hub with children, leaf), colored nebulae around the cluster, dashed extra links, and the node's image attachments floating around it (up to 8, cover first; click one to select its node). Visual effects live in `src/features/constellations/ui/SpaceEffects.tsx` and use additive sprites, not post-processing. The 3D scene renders on demand, during interaction and short camera flights. It does not run a permanent star animation or simulation while idle. The WebGL module loads when the 3D view is used. Unsupported graphics can fall back to the map. Data is local; no external image, font, server, AI or network API is required.

## Functional systems

The application evolves as a **modular monolith**: one local program containing systems with their own models, use cases, and interfaces. An interface workspace is a navigation concept; it does not replace responsibility boundaries in code.

| System | Responsibility and data | Status |
| --- | --- | --- |
| **Tasks** | All boards, lists, cards, checklists, labels, templates, archives, and task representations | Implemented in `src/features/tasks`: contract, domain, application service + repository port, SQLite infrastructure, ViewModel hooks/selectors and views |
| **Constellations** | Idea spaces, hierarchical nodes, documents, links, attachments, positions and camera state | Implemented in `src/features/constellations` |
| **App shell** | Welcome screen, board/mode selection, panels, messages, and interface settings | `src/renderer/main.tsx` (App), `StoragePanel.tsx`, `i18n.tsx`; shared `src/app/presentation` (Panel, SaveCoordinator, interactions) |
| **Storage / files** | Shared originals/previews, disk statistics, backups and restoration | File port/adapter in `src/platform/files`; backup orchestration in `src/main/main.ts` |
| **Localization** | RU/EN, date and unit formatting, system labels, and events | Implemented in `src/shared/i18n.ts`, `src/renderer/i18n.tsx`, and settings |

Tasks is one system: a future calendar, table, or additional screen uses the same tasks and commands rather than creating independent card copies.

Constellations is a separate system. A future integration such as creating a task from an idea would call a public Tasks command and store an `ideaId ↔ taskId` relationship. Task status would be read from Tasks. This integration is not implemented yet. A star component neither accesses task tables nor maintains its own copy of task business state. Systems may physically share one SQLite file with explicit table ownership.

## Current architecture

### Process boundaries

```text
Tasks View -> useTasksController ViewModel -> window.workspace
Ideas View -> useConstellations ViewModel -> window.constellations
                                    |
                        restricted preload / validated IPC
                                    |
Tasks: Service -> Domain + repository port    Ideas: Service -> Domain + repository port
                                    |
                     SQLite repositories + shared file adapter
```

Renderer does not import `fs`, SQLite, or main-process modules. Preload exposes specific methods through `window.workspace` and `window.constellations` rather than an unrestricted `ipcRenderer`. Main validates request data and checks that the sender is the main `room://app` window. The interface loads locally and needs no HTTP server.

### Current file map

```text
MyWorkspace/
├─ AGENTS.md                       project development rules
├─ CLAUDE.md                       imports AGENTS.md for Claude Code
├─ .github/workflows/verify.yml    CI: build + unit tests on Windows
├─ README.md                       architecture and project workflow
├─ docs/FEATURES.md                 feature status
├─ src/
│  ├─ main/
│  │  ├─ main.ts                    startup, window, IPC, files, backup/restore
│  │  └─ preload.ts                 restricted window.workspace API
│  ├─ app/                         main/renderer composition and save coordination
│  ├─ features/
│  │  ├─ constellations/            contracts, domain, application, infrastructure, ViewModel, UI
│  │  └─ tasks/
│  │     ├─ contracts.ts             typed command names + zod schemas (main validates, renderer type-checks)
│  │     ├─ domain/                  ordering.ts (reorder/drop index), events.ts (versioned card events)
│  │     ├─ application/             TasksService (command rules, no SQL), ports.ts (TasksRepository, clock)
│  │     ├─ presentation/            TasksContext, useTasksController, useCardEditor, board/card selectors, activityText
│  │     ├─ infrastructure/          SqliteTasksRepository, migrations, readTasksSnapshot, createTasksService, file references
│  │     └─ ui/                      Board, CardDialog + card-editor/ sections, DescriptionEditor, Templates/Archive panels
│  ├─ platform/
│  │  ├─ files/                    shared file port, Electron adapter, reference registry, media URLs
│  │  ├─ editor/ui/                shared Tiptap editor
│  │  ├─ text/                     shared document validator
│  │  └─ localization/             language provider for independent modules
│  ├─ shared/
│  │  ├─ types.ts                   snapshot entities, DTOs, and Bridge
│  │  └─ i18n.ts                    translations, locales, and system events
│  └─ renderer/
│     ├─ main.tsx                   App: welcome, sidebar, navigation, prompts; composes Tasks and Ideas
│     ├─ StoragePanel.tsx           settings, storage statistics, backup and restore
│     ├─ i18n.tsx                   useT (shell) and language selector
│     ├─ env.d.ts                   Vite declarations
│     └─ styles.css                 current styling
├─ tests/                          model, persistence, localization, and Tasks invariant checks
├─ scripts/                        build tools, Electron checks, ui-screens.cjs reference screenshots
├─ assets/app.ico                  application icon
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

Tasks follows the same layering as Constellations: `TasksService` applies command rules through the `TasksRepository` port, `SqliteTasksRepository` holds the Tasks SQL, and `createTasksService` wires them onto the shared connection from `src/app/main/openWorkspaceDatabase.ts`. The shared `blobs` table is file storage used by both systems; main accesses it directly for cleanup and media. `App` (`src/renderer/main.tsx`, ~700 lines) still combines the welcome screen, sidebar and navigation state.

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
| `settings` | RU/EN, welcome-screen preference, and last selected board |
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

On close, main requests pending saves to finish, the shared `SaveCoordinator` flushes both system queues and the debounced camera/viewport save, and main waits for active operations. The window then closes, SQLite is released, and application processes exit. Preserve this order when extracting controllers.

## Extension direction: Model / ViewModel / View

The layer separation below is implemented for Constellations and remains the extraction direction for legacy Tasks code.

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
    constellations/               implemented: contracts + all five layers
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
6. Verify affected invariants and behavior, then update this README and `docs/FEATURES.md`.

For a small existing feature change, extract the affected responsibility next to its current module. A new calendar does not need another task database, and a new label does not require restructuring every layer.

## Storage

All working data lives in `A:\MyWorkspace\data`:

| Path | Contents |
| --- | --- |
| `workspace.sqlite` | Text, boards, cards, checklists, and settings |
| `attachments` | Original imported files |
| `previews` | Reduced-size images |
| `backups` | Backups saved in the default suggested location |
| `runtime` | Electron support files and the error log |
| `opened` | Attachment copies for opening in external programs |

Importing copies the file into storage: moving its source does not break the attachment. Identical file contents share one original. Archived cards, templates, and archived idea spaces retain their references; cleanup does not remove their attachments. A registry in the main composition root aggregates references from both systems.

The first version limits one attachment to 100 MB. For images below 25 MB, the app attempts to create a lightweight preview; originals remain unchanged. Text is stored in SQLite, not browser localStorage. Schema version 2 adds the idea tables without changing Tasks records. Before upgrading an existing version-1 database, startup saves a `backups/before-constellations-*.sqlite` copy. ZIP format 2 contains both systems and shared blobs; restore also accepts format-1/schema-1 backups and migrates them. Restoring an older Tasks-only backup replaces the current ideas too; the automatic before-restore ZIP preserves the previous complete state.

Settings show the size of the **data directory**. Application files, source code, `node_modules`, installation caches, and test data under `work` are not included. Backups saved to another selected location are counted separately as well.

Data is not sent to the cloud. There is no local HTTP server, and normal launches do not open a debugging port. The interface is isolated from Node.js and system operations use restricted, validated commands. Local storage does not itself encrypt data or protect it from other programs running under the same Windows account.

## Development

Stack: Electron 45.5, React 19, TypeScript, Vite, built-in SQLite, Tiptap, dnd-kit, Three.js / React Three Fiber / Drei, and React Flow. Exact versions are pinned in `package-lock.json`.

```powershell
Set-Location 'A:\MyWorkspace'
npm run dev       # build and open the window
npm test          # model, persistence, and rule checks
npm run test:ui   # Electron integration scenarios
npm run make      # package the application and portable ZIP
```

`scripts\io-test.cjs` verifies image paste and native File drag and drop. It restores the clipboard's previous contents. Tests use separate databases under `work`, not the user's `data` directory, including the packaged test.

### Build and additional checks

| Command | Purpose |
| --- | --- |
| `npm run build` | TypeScript checking, Vite -> `dist`, esbuild -> `dist-electron` |
| `npm start` | Opens the previously built sources; without rebuilding it may show the previous version |
| `npm run dev` | Builds and launches Electron; there is currently no persistent dev server/HMR |
| `npm test` | Model/SQLite and localization Node tests using separate test databases |
| `npm run test:ui` | Electron card, drag and drop, template, backup, restore, and restart scenarios |
| `node scripts/language-test.cjs` | RU/EN switching, persisted selection, text, and dialog titles |
| `node scripts/io-test.cjs` | Image paste and importing a real File through drag and drop |
| `node scripts/constellations-test.cjs` | Real 3D camera/drag, ideas, images, branches, reading, map, backup/restore, restart and RU/EN |
| `node scripts/compatibility-test.cjs` | Existing schema-1 data migration and restoring a format-1 backup |
| `node scripts/packaged-test.cjs` | Packaged EXE, immediate-close saves and complete process exit; isolated data only |
| `npm run package` | Source checking/building and standalone EXE packaging |
| `npm run make` | The same steps plus a portable ZIP through Electron Forge |

`scripts/language-test.cjs` and `scripts/constellations-test.cjs` support `ROOM_TEST_EXE`: when set, it tests the selected packaged `.exe`; otherwise it tests the local development build. An isolated data directory is supplied through `MYWORKSPACE_DATA_DIR`.

**Legacy test:** `scripts/ui-smoke.cjs` uses a fixed `work/ui-smoke-data` directory and assumes a first launch. Prefer `npm run test:ui`. The packaged test now always uses isolated test data and never opens the real user database.

Documentation checks do not require launching the application. For source changes, choose verification based on affected layers. Passing TypeScript/tests does not update the user's EXE: that requires packaging and separate verification of the result. Do not rebuild over a running user application or terminate it forcibly at the risk of losing drafts.

The project root is found through the `.room-home` marker; without it, the application location is used. `MYWORKSPACE_DATA_DIR` explicitly overrides the data directory, primarily for tests. Build artifacts and user storage must remain separate.

### Sources of the development rules

The composition-root, feature-service, and Model / ViewModel / View approach was adapted from the local Battle City project's rules and [AI Unity Pipeline](https://github.com/SinlessDevil/AI-UnityPipeline/blob/main/AGENTS.md). Following the [Pipeline adaptation principles](https://github.com/SinlessDevil/AI-UnityPipeline#step-2-adapt-the-rules-to-the-current-project), these documents describe this application's actual technologies and commands. Unity, Zenject, Addressables, and game-build constraints are not carried over.

Tasks and Constellations are implemented. Advanced task views, automations, idea-to-task integration, and GitHub integrations belong to later stages.
