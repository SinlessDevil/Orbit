import { translate, localeFor } from "../shared/i18n";
import {
  app,
  BrowserWindow,
  protocol,
  ipcMain,
  dialog,
  shell,
  clipboard,
  nativeImage,
  net,
} from "electron";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { DatabaseSync, backup as sqliteBackup } from "node:sqlite";
import * as yazl from "yazl";
import * as yauzl from "yauzl";
import { z } from "zod";
import { WorkspaceStore } from "./store";
import type { StorageStats } from "../shared/types";
function findHome() {
  let cursor = app.isPackaged
    ? path.dirname(process.execPath)
    : app.getAppPath();
  for (let i = 0; i < 7; i++) {
    if (fs.existsSync(path.join(cursor, ".room-home"))) return cursor;
    const parent = path.dirname(cursor);
    if (parent === cursor) break;
    cursor = parent;
  }
  return app.isPackaged ? path.dirname(process.execPath) : app.getAppPath();
}
const HOME = findHome();
const DATA = path.resolve(
  process.env.MYWORKSPACE_DATA_DIR || path.join(HOME, "data"),
);
function startupLanguage(): "ru" | "en" {
  const filename = path.join(DATA, "workspace.sqlite");
  if (!fs.existsSync(filename)) return "ru";
  let reader: DatabaseSync | undefined;
  try {
    reader = new DatabaseSync(filename, { readOnly: true });
    return reader
      .prepare("SELECT value FROM settings WHERE key='language'")
      .get()?.value === JSON.stringify("en")
      ? "en"
      : "ru";
  } catch {
    return "ru";
  } finally {
    reader?.close();
  }
}
app.commandLine.appendSwitch("lang", localeFor(startupLanguage()));
fs.mkdirSync(path.join(DATA, "runtime"), { recursive: true });
app.setName("MyWorkspace");
app.setPath("userData", path.join(DATA, "runtime"));
app.setPath("sessionData", path.join(DATA, "runtime", "session"));
app.setPath("crashDumps", path.join(DATA, "runtime", "crashes"));
protocol.registerSchemesAsPrivileged([
  {
    scheme: "room",
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);
let win: BrowserWindow | null = null,
  store: WorkspaceStore,
  restoring = false;
function t(message: string) {
  return translate(store?.language || "ru", message);
}
const MAX_FILE = 100 * 1024 * 1024;
const safeHash = /^[a-f0-9]{64}$/;
const key = z.string().uuid();
const imageMimes = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const executableExtensions = new Set([
  ".exe",
  ".com",
  ".bat",
  ".cmd",
  ".ps1",
  ".vbs",
  ".vbe",
  ".js",
  ".jse",
  ".msi",
  ".scr",
  ".lnk",
  ".url",
  ".hta",
  ".reg",
  ".wsf",
  ".dll",
]);
function log(error: unknown) {
  try {
    fs.appendFileSync(
      path.join(DATA, "runtime", "app.log"),
      new Date().toISOString() +
        " " +
        String(error instanceof Error ? error.stack : error) +
        "\n",
    );
  } catch {}
}
function fail(error: unknown) {
  log(error);
  if (error instanceof z.ZodError)
    return new Error(
      t(error.issues[0]?.message || "Проверьте введённые данные."),
    );
  return new Error(
    error instanceof Error
      ? t(error.message)
      : t("Не удалось выполнить действие."),
  );
}
async function hashFile(file: string) {
  const h = createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest("hex");
}
async function sniffMime(file: string) {
  const h = await fsp.open(file, "r");
  try {
    const b = Buffer.alloc(16);
    await h.read(b, 0, 16, 0);
    if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
      return "image/png";
    if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
    if (b.toString("ascii", 0, 6).match(/^GIF8[79]a$/)) return "image/gif";
    if (
      b.toString("ascii", 0, 4) === "RIFF" &&
      b.toString("ascii", 8, 12) === "WEBP"
    )
      return "image/webp";
    return "application/octet-stream";
  } finally {
    await h.close();
  }
}
async function importFile(cardId: string, source: string, name?: string) {
  key.parse(cardId);
  store.require("cards", cardId);
  const st = await fsp.stat(source);
  if (!st.isFile() || st.size > MAX_FILE)
    throw new Error(t("Можно добавлять файлы размером до 100 МБ."));
  const hash = await hashFile(source),
    destination = path.join(DATA, "attachments", hash),
    mime = await sniffMime(source);
  if (!fs.existsSync(destination))
    await fsp.copyFile(source, destination, fs.constants.COPYFILE_EXCL);
  let preview = fs.existsSync(path.join(DATA, "previews", hash + ".png"));
  if (!preview && imageMimes.has(mime) && st.size < 25 * 1024 * 1024) {
    try {
      const image = nativeImage.createFromPath(destination);
      if (!image.isEmpty()) {
        const s = image.getSize();
        const thumb = image.resize({
          width: Math.min(560, s.width),
          quality: "good",
        });
        await fsp.writeFile(
          path.join(DATA, "previews", hash + ".png"),
          thumb.toPNG(),
        );
        preview = true;
      }
    } catch (e) {
      log(e);
    }
  }
  store.addAttachment(
    cardId,
    hash,
    path.basename(name || source),
    st.size,
    mime,
    preview,
  );
}
function sumFiles(folder: string): number {
  if (!fs.existsSync(folder)) return 0;
  let bytes = 0;
  for (const e of fs.readdirSync(folder, { withFileTypes: true })) {
    const p = path.join(folder, e.name);
    try {
      if (e.isFile()) bytes += fs.statSync(p).size;
      else if (e.isDirectory() && !e.isSymbolicLink()) bytes += sumFiles(p);
    } catch {}
  }
  return bytes;
}
function stats(): StorageStats {
  const database = [
    "workspace.sqlite",
    "workspace.sqlite-wal",
    "workspace.sqlite-shm",
  ].reduce(
    (s, n) =>
      s +
      (fs.existsSync(path.join(DATA, n))
        ? fs.statSync(path.join(DATA, n)).size
        : 0),
    0,
  );
  const attachments = sumFiles(path.join(DATA, "attachments")),
    previews = sumFiles(path.join(DATA, "previews")),
    runtime =
      sumFiles(path.join(DATA, "runtime")) +
      sumFiles(path.join(DATA, "opened")),
    backups = sumFiles(path.join(DATA, "backups"));
  const referenced = new Set(
    store
      .all("SELECT DISTINCT blobHash FROM attachments")
      .map((b) => b.blobHash),
  );
  let unused = 0,
    unusedCount = 0;
  for (const name of fs.readdirSync(path.join(DATA, "attachments"))) {
    if (safeHash.test(name) && !referenced.has(name)) {
      unused += fs.statSync(path.join(DATA, "attachments", name)).size;
      unusedCount++;
    }
  }
  return {
    dataPath: DATA,
    database,
    attachments,
    previews,
    runtime,
    backups,
    unused,
    unusedCount,
    total: database + attachments + previews + runtime + backups,
    attachmentCount: store.all("SELECT id FROM attachments").length,
  };
}
async function writeBackup(destination: string) {
  const stage = path.join(
    DATA,
    "runtime",
    "backup-" + randomUUID() + ".sqlite",
  );
  await sqliteBackup(store.db, stage);
  try {
    const zip = new yazl.ZipFile();
    zip.addFile(stage, "workspace.sqlite");
    zip.addBuffer(
      Buffer.from(
        JSON.stringify({
          format: 1,
          application: "MyWorkspace",
          version: app.getVersion(),
          createdAt: new Date().toISOString(),
        }),
      ),
      "manifest.json",
    );
    for (const b of store.all(
      "SELECT DISTINCT b.* FROM blobs b JOIN attachments a ON a.blobHash=b.hash",
    )) {
      if (!safeHash.test(b.hash))
        throw new Error(t("Повреждён идентификатор вложения."));
      zip.addFile(
        path.join(DATA, "attachments", b.hash),
        "attachments/" + b.hash,
      );
      const thumb = path.join(DATA, "previews", b.hash + ".png");
      if (fs.existsSync(thumb))
        zip.addFile(thumb, "previews/" + b.hash + ".png");
    }
    const stream = fs.createWriteStream(destination + ".partial", {
      flags: "w",
    });
    const done = pipeline(zip.outputStream, stream);
    zip.on("error", (e) => stream.destroy(e));
    zip.end();
    await done;
    await fsp.rename(destination + ".partial", destination);
  } finally {
    await fsp.unlink(stage).catch(() => {});
    await fsp.unlink(destination + ".partial").catch(() => {});
  }
}
async function extractBackup(file: string, stage: string) {
  await fsp.mkdir(stage, { recursive: true });
  return new Promise<void>((resolve, reject) => {
    yauzl.open(
      file,
      { lazyEntries: true, validateEntrySizes: true },
      (err, zip) => {
        if (err || !zip) return reject(err);
        let total = 0,
          count = 0;
        const seen = new Set<string>();
        const abort = (e: unknown) => {
          zip.close();
          reject(e);
        };
        zip.on("error", abort);
        zip.on("end", resolve);
        zip.on("entry", async (entry) => {
          try {
            const name = entry.fileName;
            if (
              !/^(workspace\.sqlite|manifest\.json|attachments\/[a-f0-9]{64}|previews\/[a-f0-9]{64}\.png)$/.test(
                name,
              ) ||
              seen.has(name)
            )
              throw new Error(
                t("Архив содержит недопустимый или повторяющийся путь."),
              );
            seen.add(name);
            total += entry.uncompressedSize;
            if (
              ++count > 100000 ||
              total > 4 * 1024 ** 3 ||
              entry.uncompressedSize > 512 * 1024 ** 2 ||
              ((entry.externalFileAttributes >>> 16) & 0o170000) === 0o120000
            )
              throw new Error(
                t("Архив превышает допустимый размер или содержит ссылку."),
              );
            const target = path.join(stage, ...name.split("/"));
            await fsp.mkdir(path.dirname(target), { recursive: true });
            zip.openReadStream(entry, async (err, stream) => {
              if (err || !stream) return abort(err);
              try {
                let actual = 0;
                const limiter = new Transform({
                  transform(chunk, _encoding, callback) {
                    actual += chunk.length;
                    if (actual > entry.uncompressedSize)
                      callback(
                        new Error(t("Некорректный размер файла в архиве.")),
                      );
                    else callback(null, chunk);
                  },
                });
                await pipeline(
                  stream,
                  limiter,
                  fs.createWriteStream(target, { flags: "wx" }),
                );
                zip.readEntry();
              } catch (e) {
                abort(e);
              }
            });
          } catch (e) {
            abort(e);
          }
        });
        zip.readEntry();
      },
    );
  });
}
async function restoreArchive(file: string) {
  const stage = path.join(DATA, "runtime", "restore-" + randomUUID());
  await extractBackup(file, stage);
  const manifest = JSON.parse(
    await fsp.readFile(path.join(stage, "manifest.json"), "utf8"),
  );
  if (manifest.format !== 1 || manifest.application !== "MyWorkspace")
    throw new Error(t("Это не резервная копия MyWorkspace."));
  const dbPath = path.join(stage, "workspace.sqlite");
  const probe = new DatabaseSync(dbPath, { readOnly: true });
  try {
    if (
      (probe.prepare("PRAGMA integrity_check").get() as any).integrity_check !==
        "ok" ||
      probe.prepare("PRAGMA foreign_key_check").all().length ||
      (probe.prepare("PRAGMA user_version").get() as any).user_version !== 1
    )
      throw new Error(t("Резервная копия повреждена или имеет другую версию."));
    if (
      probe
        .prepare(
          "SELECT name FROM sqlite_master WHERE type IN ('trigger','view')",
        )
        .all().length
    )
      throw new Error(t("Архив содержит неподдерживаемую структуру базы."));
    for (const table of [
      "boards",
      "lists",
      "cards",
      "checklists",
      "items",
      "labels",
      "card_labels",
      "blobs",
      "attachments",
      "comments",
      "activity",
      "settings",
    ])
      probe.prepare("SELECT * FROM " + table + " LIMIT 1").all();
    for (const b of probe
      .prepare(
        "SELECT DISTINCT b.* FROM blobs b JOIN attachments a ON a.blobHash=b.hash",
      )
      .all() as any[]) {
      if (!safeHash.test(b.hash))
        throw new Error(t("Некорректное вложение в резервной копии."));
      const source = path.join(stage, "attachments", b.hash);
      if ((await hashFile(source)) !== b.hash)
        throw new Error(t("Вложение в архиве повреждено."));
      const dest = path.join(DATA, "attachments", b.hash);
      if (!fs.existsSync(dest))
        await fsp.copyFile(source, dest, fs.constants.COPYFILE_EXCL);
      const preview = path.join(stage, "previews", b.hash + ".png");
      if (fs.existsSync(preview))
        await fsp.copyFile(
          preview,
          path.join(DATA, "previews", b.hash + ".png"),
        );
    }
  } finally {
    probe.close();
  }
  const backups = path.join(DATA, "backups");
  await fsp.mkdir(backups, { recursive: true });
  const at = new Date().toISOString().replace(/[:.]/g, "-");
  await writeBackup(path.join(backups, "before-restore-" + at + ".room.zip"));
  store.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
  store.close();
  const current = path.join(DATA, "workspace.sqlite"),
    old = path.join(backups, "before-restore-" + at + ".sqlite");
  await fsp.rename(current, old);
  try {
    await fsp.rename(dbPath, current);
    store = new WorkspaceStore(DATA);
  } catch (e) {
    await fsp.unlink(current).catch(() => {});
    await fsp.rename(old, current);
    store = new WorkspaceStore(DATA);
    throw e;
  }
  // Only known extracted regular files are removed; failed restores remain available for diagnosis.
  for (const dir of ["attachments", "previews"]) {
    const folder = path.join(stage, dir);
    if (fs.existsSync(folder)) {
      for (const entry of fs.readdirSync(folder))
        await fsp.unlink(path.join(folder, entry));
      await fsp.rmdir(folder);
    }
  }
  await fsp.unlink(path.join(stage, "manifest.json"));
  await fsp.rmdir(stage).catch(() => {});
}
function isAppUrl(value: string) {
  try {
    const u = new URL(value);
    return u.protocol === "room:" && u.hostname === "app" && !u.port;
  } catch {
    return false;
  }
}
let activeOperations = 0,
  closeRequested = false,
  frontendReady = false,
  allowClose = false;
function finishClose() {
  if (closeRequested && frontendReady && activeOperations === 0 && win) {
    allowClose = true;
    win.close();
  }
}
function handle(channel: string, fn: (...args: any[]) => unknown) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (
      event.sender !== win?.webContents ||
      !event.senderFrame ||
      event.senderFrame !== event.sender.mainFrame ||
      !isAppUrl(event.senderFrame.url)
    )
      throw new Error(t("Источник команды не разрешён."));
    if (restoring && channel !== "workspace:restore")
      throw new Error(t("Дождитесь завершения восстановления."));
    activeOperations++;
    try {
      return await fn(...args);
    } catch (e) {
      throw fail(e);
    } finally {
      activeOperations--;
      finishClose();
    }
  });
}
function setupHandlers() {
  ipcMain.on("workspace:ready-close", (event) => {
    if (
      event.sender === win?.webContents &&
      event.senderFrame === event.sender.mainFrame &&
      isAppUrl(event.senderFrame!.url)
    ) {
      frontendReady = true;
      finishClose();
    }
  });
  handle("workspace:load", () => store.snapshot());
  handle("workspace:mutate", (op, input) => {
    z.string().max(50).parse(op);
    const result = store.apply(op, input);
    if (op === "settings.update") win?.setTitle(t("Моё рабочее место"));
    return result;
  });
  handle("workspace:add-files", async (cardId) => {
    key.parse(cardId);
    store.require("cards", cardId);
    const result = await dialog.showOpenDialog(win!, {
      title: t("Добавить вложения"),
      properties: ["openFile", "multiSelections"],
    });
    if (result.canceled) return null;
    if (result.filePaths.length > 30)
      throw new Error(t("Добавьте не больше 30 файлов за один раз."));
    for (const p of result.filePaths) await importFile(cardId, p);
    return store.snapshot();
  });
  handle("workspace:drop-files", async (cardId, files) => {
    key.parse(cardId);
    z.array(z.string().min(1).max(32768)).max(30).parse(files);
    for (const p of files) {
      if (!path.isAbsolute(p))
        throw new Error(t("Нужен абсолютный путь к файлу."));
      await importFile(cardId, p);
    }
    return store.snapshot();
  });
  handle("workspace:paste-image", async (cardId) => {
    key.parse(cardId);
    store.require("cards", cardId);
    const entries = await clipboard.read(),
      entry = entries.find((e) => e.types.some((t) => imageMimes.has(t)));
    if (!entry) return null;
    const type = entry.types.find((t) => imageMimes.has(t))!;
    const blob = (await entry.getType(type)) as Blob;
    if (blob.size > MAX_FILE)
      throw new Error(t("Изображение слишком большое."));
    const image = nativeImage.createFromBuffer(
      Buffer.from(await blob.arrayBuffer()),
    );
    if (image.isEmpty()) return null;
    const bytes = image.toPNG();
    if (bytes.length > MAX_FILE)
      throw new Error(t("Изображение слишком большое."));
    const temp = path.join(
      DATA,
      "runtime",
      "clipboard-" + randomUUID() + ".png",
    );
    await fsp.writeFile(temp, bytes);
    try {
      await importFile(
        cardId,
        temp,
        t("Изображение ") +
          new Date().toLocaleDateString(localeFor(store.language)) +
          ".png",
      );
    } finally {
      await fsp.unlink(temp).catch(() => {});
    }
    return store.snapshot();
  });
  handle("workspace:open-attachment", async (attachmentId) => {
    const a = store.require("attachments", key.parse(attachmentId));
    const ext = path.extname(a.name).toLowerCase();
    if (executableExtensions.has(ext))
      throw new Error(t("Запуск программ и сценариев из вложений отключён."));
    if (!safeHash.test(a.blobHash)) throw new Error(t("Некорректный файл."));
    const opened = path.join(DATA, "opened");
    await fsp.mkdir(opened, { recursive: true });
    const destination = path.join(opened, a.blobHash + ext);
    await fsp.copyFile(path.join(DATA, "attachments", a.blobHash), destination);
    const error = await shell.openPath(destination);
    if (error) throw new Error(t("Windows не смогла открыть этот тип файла."));
  });
  handle("workspace:external", async (url) => {
    const parsed = new URL(z.string().max(8000).parse(url));
    if (!["https:", "http:", "mailto:"].includes(parsed.protocol))
      throw new Error(t("Этот тип ссылки запрещён."));
    await shell.openExternal(parsed.toString());
  });
  handle("workspace:storage", stats);
  handle("workspace:open-data", async () => {
    await shell.openPath(DATA);
  });
  handle("workspace:clean", async () => {
    const referenced = new Set(
      store
        .all("SELECT DISTINCT blobHash FROM attachments")
        .map((r) => r.blobHash),
    );
    for (const name of fs.readdirSync(path.join(DATA, "attachments"))) {
      if (safeHash.test(name) && !referenced.has(name)) {
        await fsp.unlink(path.join(DATA, "attachments", name));
        await fsp
          .unlink(path.join(DATA, "previews", name + ".png"))
          .catch(() => {});
        store.run("DELETE FROM blobs WHERE hash=?", name);
      }
    }
    return stats();
  });
  handle("workspace:backup", async () => {
    const folder = path.join(DATA, "backups");
    await fsp.mkdir(folder, { recursive: true });
    const result = await dialog.showSaveDialog(win!, {
      title: t("Сохранить резервную копию"),
      defaultPath: path.join(
        folder,
        "MyWorkspace-" + new Date().toISOString().slice(0, 10) + ".room.zip",
      ),
      filters: [{ name: t("Копия MyWorkspace"), extensions: ["zip"] }],
    });
    if (result.canceled || !result.filePath) return null;
    await writeBackup(result.filePath);
    return result.filePath;
  });
  handle("workspace:restore", async () => {
    const result = await dialog.showOpenDialog(win!, {
      title: t("Восстановить из резервной копии"),
      properties: ["openFile"],
      filters: [{ name: t("Копия MyWorkspace"), extensions: ["zip"] }],
    });
    if (result.canceled) return false;
    const confirm = await dialog.showMessageBox(win!, {
      type: "question",
      buttons: [t("Отмена"), t("Восстановить")],
      defaultId: 0,
      cancelId: 0,
      title: t("Восстановление"),
      message: t("Заменить текущие доски данными из копии?"),
      detail: t(
        "Перед заменой приложение сохранит полную резервную копию текущих данных.",
      ),
    });
    if (confirm.response !== 1) return false;
    restoring = true;
    try {
      await restoreArchive(result.filePaths[0]);
      return true;
    } finally {
      restoring = false;
    }
  });
}
function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 900,
    minHeight: 650,
    backgroundColor: "#101113",
    title: t("Моё рабочее место"),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
    },
  });
  win.setMenu(null);
  win.on("close", (event) => {
    if (
      allowClose ||
      win!.webContents.isCrashed() ||
      win!.webContents.isLoading()
    )
      return;
    event.preventDefault();
    if (!closeRequested) {
      closeRequested = true;
      win!.webContents.send("workspace:before-close");
    }
    finishClose();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e, url) => {
    if (!isAppUrl(url)) e.preventDefault();
  });
  win.webContents.session.setPermissionRequestHandler(
    (_wc, _permission, callback) => callback(false),
  );
  win.webContents.session.setPermissionCheckHandler(() => false);
  win.webContents.session.webRequest.onBeforeRequest(
    { urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] },
    (_details, callback) => callback({ cancel: true }),
  );
  win.on("closed", () => {
    win = null;
  });
  win.webContents.on("render-process-gone", (_e, details) => log(details));
  win.loadURL("room://app/index.html");
}
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app
    .whenReady()
    .then(() => {
      store = new WorkspaceStore(DATA);
      protocol.handle("room", async (request) => {
        try {
          const u = new URL(request.url);
          if (u.hostname === "media") {
            const hash = u.pathname.slice(1).replace(/\.png$/, "");
            if (!safeHash.test(hash))
              return new Response("Not found", { status: 404 });
            const blob = store.get("SELECT * FROM blobs WHERE hash=?", hash);
            if (!blob || !imageMimes.has(blob.mime))
              return new Response("Not found", { status: 404 });
            const preview =
              u.searchParams.get("preview") === "1" && blob.hasPreview;
            const filename = path.join(
              DATA,
              preview ? "previews" : "attachments",
              hash + (preview ? ".png" : ""),
            );
            return net.fetch("file:///" + filename.replace(/\\/g, "/"));
          }
          if (u.hostname !== "app")
            return new Response("Not found", { status: 404 });
          const base = path.join(app.getAppPath(), "dist"),
            file = path.resolve(base, "." + decodeURIComponent(u.pathname));
          if (
            !file.startsWith(base + path.sep) ||
            !fs.existsSync(file) ||
            !fs.statSync(file).isFile()
          )
            return new Response("Not found", { status: 404 });
          return net.fetch("file:///" + file.replace(/\\/g, "/"));
        } catch (e) {
          log(e);
          return new Response("Not found", { status: 404 });
        }
      });
      setupHandlers();
      createWindow();
    })
    .catch((e) => {
      log(e);
      dialog.showErrorBox(t("Не удалось открыть рабочее место"), String(e));
      app.quit();
    });
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", () => {
    try {
      store?.close();
    } catch {}
  });
}
