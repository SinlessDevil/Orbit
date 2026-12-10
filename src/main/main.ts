// Electron main composition root: data paths, database and modules,
// protocols, guarded IPC and the app window. Behaviour lives in the modules.
import { app, dialog, protocol, type BrowserWindow } from "electron";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { backup as sqliteBackup, type DatabaseSync } from "node:sqlite";
import { translate, localeFor } from "../shared/i18n";
import {
  composeModules,
  fileReferenceSources,
} from "../app/main/composeModules";
import { createDataServices } from "../app/main/dataServices";
import { createAppLog } from "../app/main/appLog";
import { openWorkspaceDatabase } from "../app/main/openWorkspaceDatabase";
import { resolveDataDir, startupLanguage } from "../app/main/paths";
import { createIpcGuard } from "../app/main/ipcGuard";
import { createMainWindow } from "../app/main/mainWindow";
import {
  APP_SCHEME_PRIVILEGES,
  registerAppProtocol,
} from "../app/main/appProtocol";
import { registerShellIpc } from "../app/main/shellIpc";
import { createAgentAccess } from "../app/main/agentAccess";
import type { TasksService } from "../features/tasks/application/TasksService";
import { createTasksService } from "../features/tasks/infrastructure/createTasksService";
import { registerTasksIpc } from "../features/tasks/infrastructure/registerIpc";
import { registerWorldIpc } from "../features/worlds/infrastructure/registerIpc";
import { registerDesignIpc } from "../features/design/infrastructure/registerIpc";
import { createImagePreviewCache } from "../features/design/infrastructure/imagePreviewCache";
import { createDesignEditorAgent } from "../features/design/infrastructure/editorAgent";
import { registerNotesIpc } from "../features/notes/infrastructure/registerIpc";
import { registerResourcesIpc } from "../features/resources/infrastructure/registerIpc";
import { serveLibraryMedia } from "../features/resources/infrastructure/libraryMedia";
import { LIBRARY_FOLDER } from "../features/resources/contracts";
import {
  DESIGN_SCHEME_PRIVILEGES,
  designEditorDir,
  registerDesignProtocol,
} from "../platform/design-editor/main/registerDesignProtocol";
import { registerPreviewProtocol } from "../platform/preview/main/registerPreviewProtocol";
import {
  isHtmlPreviewable,
  PREVIEW_SCHEME,
} from "../platform/preview/contracts";
import {
  extractBackup,
  removeRestoreStage,
  stageRestore,
  writeBackupArchive,
} from "../platform/backup/main/backupArchive";
import { APP_NAME } from "../shared/brand";
import { answerInstallerEvent } from "../app/main/installerEvents";
import { installAppMenu } from "../app/main/appMenu";
import { manageAppLifetime } from "../app/main/appLifetime";

// Started by the Windows installer: answer it and quit before touching data.
if (answerInstallerEvent()) process.exit(0);

const DATA = resolveDataDir();
app.commandLine.appendSwitch("lang", localeFor(startupLanguage(DATA)));
fs.mkdirSync(path.join(DATA, "runtime"), { recursive: true });
// Internal name (kept as before the rename to Orbit); paths below are set
// explicitly, so it decides no folder. The visible name is APP_NAME.
app.setName("MyWorkspace");
app.setPath("userData", path.join(DATA, "runtime"));
app.setPath("sessionData", path.join(DATA, "runtime", "session"));
app.setPath("crashDumps", path.join(DATA, "runtime", "crashes"));
protocol.registerSchemesAsPrivileged([
  APP_SCHEME_PRIVILEGES,
  // HTML previews: own origin, no fetch/CORS privileges.
  { scheme: PREVIEW_SCHEME, privileges: { standard: true, secure: true } },
  // The bundled design editor on its own origin.
  DESIGN_SCHEME_PRIVILEGES,
]);

// Reassigned by restore; everything else reads them through closures.
let db: DatabaseSync,
  tasks: TasksService,
  modules: ReturnType<typeof composeModules>,
  mainWindow: ReturnType<typeof createMainWindow> | null = null,
  agents: ReturnType<typeof createAgentAccess> | null = null;
const win = () => mainWindow?.win ?? null;
const window = () => win() as BrowserWindow;

function openWindow() {
  mainWindow = createMainWindow({
    title: APP_NAME,
    preloadDir: __dirname,
    isIdle: () => guard.state.active === 0,
    log,
  });
  mainWindow.win.on("closed", () => {
    mainWindow = null;
  });
}
/** The macOS menu follows the interface language. */
function installMenu() {
  installAppMenu({
    appName: APP_NAME,
    version: app.getVersion(),
    t: (message, values) =>
      translate(tasks?.language() || "ru", message, values),
  });
}

function openStore() {
  db = openWorkspaceDatabase(DATA);
  tasks = createTasksService(db);
  modules = composeModules(db, DATA, log, blankDesign, language);
}
const language = () => tasks?.language() || "ru";
function t(message: string) {
  return translate(tasks?.language() || "ru", message);
}
const log = createAppLog(path.join(DATA, "runtime"));
// A crashed GPU process leaves the window black without any page error.
app.on("child-process-gone", (_e, details) =>
  log({ event: "child-process-gone", ...details }),
);
// A promise nobody waits for must not end the app; it is recorded instead.
process.on("unhandledRejection", (reason) =>
  log({
    event: "unhandled-rejection",
    reason: reason instanceof Error ? reason.stack : String(reason),
  }),
);
const blankDesign = () => path.join(designEditorDir(), "blank.fig");
// Agents' calls on a design's layers run in the window's editor.
const designAgent = createDesignEditorAgent({
  send: (request) => {
    const w = win();
    if (!w || w.isDestroyed()) return false;
    w.webContents.send("design:agent-request", request);
    return true;
  },
});

const guard = createIpcGuard({
  window: win,
  t,
  log,
  onSettled: () => mainWindow?.finishClose(),
});
const backupContext = () => ({
  dataDir: DATA,
  sources: fileReferenceSources,
  t,
});
async function writeBackup(destination: string) {
  guard.state.backupReaders++;
  try {
    await writeBackupArchive(
      { ...backupContext(), db, version: app.getVersion() },
      destination,
    );
  } finally {
    guard.state.backupReaders--;
  }
}

/** Validates the archive, saves the current state, then swaps the database. */
async function restore(archive: string) {
  const stage = path.join(DATA, "runtime", "restore-" + randomUUID());
  await extractBackup(archive, stage, t);
  const staged = await stageRestore(backupContext(), stage);
  const backups = path.join(DATA, "backups");
  await fsp.mkdir(backups, { recursive: true });
  const at = new Date().toISOString().replace(/[:.]/g, "-");
  await writeBackup(path.join(backups, "before-restore-" + at + ".room.zip"));
  db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  db.close();
  const current = path.join(DATA, "workspace.sqlite"),
    old = path.join(backups, "before-restore-" + at + ".sqlite");
  await fsp.rename(current, old);
  try {
    await fsp.rename(staged, current);
    openStore();
  } catch (e) {
    await fsp.unlink(current).catch(() => {});
    await fsp.rename(old, current);
    openStore();
    throw e;
  }
  await removeRestoreStage(stage);
}

function registerIpc() {
  registerWorldIpc(guard.handle, () => modules.worlds, window, t);
  registerNotesIpc(
    guard.handle,
    () => modules.notes,
    window,
    t,
    (hash) => path.join(DATA, "attachments", hash),
  );
  registerDesignIpc(
    guard.handle,
    () => modules.design,
    window,
    t,
    () => path.join(designEditorDir(), "index.html"),
    designAgent,
    createImagePreviewCache(
      path.join(DATA, "runtime", "design-image-previews"),
      undefined,
      log,
    ),
  );
  registerResourcesIpc(guard.handle, () => modules.resources, window, t);
  registerTasksIpc({
    register: guard.handle,
    tasks: () => tasks,
    files: () => modules.files,
    window,
    t,
    onSettingsChanged: () => {
      win()?.setTitle(APP_NAME);
      installMenu();
    },
  });
  registerShellIpc({
    guard,
    dataDir: DATA,
    window,
    t,
    log,
    ...createDataServices({
      dataDir: DATA,
      db: () => db,
      tasks: () => tasks,
      modules: () => modules,
      writeBackup,
    }),
    writeBackup,
    restore,
  });
}

function registerProtocols() {
  registerDesignProtocol(log);
  registerAppProtocol({
    dataDir: DATA,
    blob: (hash) => {
      const row = db
        .prepare("SELECT mime,hasPreview FROM blobs WHERE hash=?")
        .get(hash) as { mime: string; hasPreview: number } | undefined;
      return row && { mime: row.mime, hasPreview: Boolean(row.hasPreview) };
    },
    library: (url, request) =>
      serveLibraryMedia(path.join(DATA, LIBRARY_FOLDER), url, request),
    log,
  });
  registerPreviewProtocol({
    dataDir: DATA,
    isPreviewable: (hash) =>
      tasks
        .snapshot()
        .attachments.some(
          (a) => a.blobHash === hash && isHtmlPreviewable(a.name),
        ) ||
      modules.worlds
        .load()
        .attachments.some(
          (a) => a.hash === hash && isHtmlPreviewable(a.name),
        ) ||
      modules.notes
        .load()
        .attachments.some((a) => a.hash === hash && isHtmlPreviewable(a.name)),
    log,
  });
}

/** Keeps a raw SQLite copy before a schema migration (1 → … → 5). */
async function backupBeforeMigration(existed: boolean, database: DatabaseSync) {
  const version = Number(
    database.prepare("PRAGMA user_version").get()?.user_version,
  );
  const name = {
    1: "before-constellations-",
    2: "before-notes-",
    3: "before-note-history-",
    4: "before-design-",
    5: "before-design-history-",
  }[version];
  if (!existed || !name) return;
  const backups = path.join(DATA, "backups");
  await fsp.mkdir(backups, { recursive: true });
  await sqliteBackup(
    database,
    path.join(
      backups,
      name + new Date().toISOString().replace(/[:.]/g, "-") + ".sqlite",
    ),
  );
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  let started = false;
  app.on("second-instance", () => {
    const w = win();
    if (w) {
      if (w.isMinimized()) w.restore();
      w.focus();
    } else if (started) openWindow();
  });
  manageAppLifetime({
    started: () => started,
    hasWindow: () => mainWindow !== null,
    openWindow,
  });
  app
    .whenReady()
    .then(async () => {
      const existed = fs.existsSync(path.join(DATA, "workspace.sqlite"));
      // Tasks migrations run first; Worlds 1 → 2, Notes 2 → 4, Design 4 → 6.
      db = openWorkspaceDatabase(DATA);
      tasks = createTasksService(db);
      await backupBeforeMigration(existed, db);
      modules = composeModules(db, DATA, log, blankDesign, language);
      registerProtocols();
      registerIpc();
      installMenu();
      openWindow();
      started = true;
      // Agents (MCP) reach the sections through scripts/mcp.cjs.
      agents = createAgentAccess({
        dataDir: DATA,
        version: app.getVersion(),
        guard,
        tasks: () => tasks,
        modules: () => modules,
        designAgent,
        editorTools: () => path.join(designEditorDir(), "agent-tools.json"),
        t,
        log,
        changed: (section) =>
          win()?.webContents.send("shell:data-changed", section),
      });
      await agents.start().catch(log);
    })
    .catch((e) => {
      log(e);
      dialog.showErrorBox(t("Не удалось открыть рабочее место"), String(e));
      app.quit();
    });
  app.on("will-quit", () => {
    void agents?.stop();
    try {
      db?.close();
    } catch {}
  });
}
