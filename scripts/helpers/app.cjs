// Shared harness of the Electron scenarios: launch the app (or ROOM_TEST_EXE)
// on isolated data under work/, open a section, answer main's file dialogs,
// read process memory, and run a scenario with a failure screenshot.
const { _electron: electron } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const { removeOnPass } = require("./cleanup.cjs");

const root = path.resolve(__dirname, "..", "..");

/** Section buttons in the sidebar (Russian interface). */
const SECTIONS = {
  tasks: "Задачи",
  notes: "Заметки",
  worlds: "Миры",
  design: "Дизайн",
};

/**
 * Closes the window as the user does, through the app's close handshake
 * (saves first), and waits for the process to end. On macOS the app stays in
 * the Dock without a window, so it is then quit as with Cmd+Q.
 */
async function closeWindow(app) {
  const exited = app.waitForEvent("close");
  await app.evaluate(({ app, BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (process.platform === "darwin") win.once("closed", () => app.quit());
    win.close();
  });
  await exited;
}

/**
 * One app session. `section` is opened after the welcome screen; `dataDir`
 * reuses a directory (another scenario's data), otherwise a fresh one is made
 * and removed when the run passes (helpers/cleanup.cjs).
 */
function createSession(name, { section, dataDir } = {}) {
  const dir = dataDir || path.join(root, "work", name + "-" + Date.now());
  fs.mkdirSync(dir, { recursive: true });
  // A fresh folder goes when the run passes; a given one (another
  // scenario's data, the demo profile) is the caller's.
  if (!dataDir) removeOnPass(dir);
  const s = { app: null, page: null, dataDir: dir, errors: [] };

  s.launch = async ({ welcome = true } = {}) => {
    s.app = await electron.launch({
      executablePath: process.env.ROOM_TEST_EXE || require("electron"),
      args: process.env.ROOM_TEST_EXE ? [] : [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dir },
    });
    s.page = await s.app.firstWindow();
    s.page.on("pageerror", (e) => s.errors.push(e.message));
    if (welcome)
      await s.page.getByRole("button", { name: "Начать", exact: true }).click();
    if (section) await s.open(section);
  };
  s.open = (key) =>
    s.page.getByRole("button", { name: SECTIONS[key], exact: true }).click();
  /** Closes the window through the app's close handshake (saves first). */
  s.close = async () => {
    await closeWindow(s.app);
    s.app = null;
  };
  s.restart = async (options) => {
    if (s.app) await s.close();
    await s.launch(options);
  };
  /** The next save or open dialog in main answers with `file`. */
  s.answerSave = (file) =>
    s.app.evaluate(({ dialog }, target) => {
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: target,
      });
      dialog.showSaveDialogSync = () => target;
    }, file);
  s.answerOpen = (file) =>
    s.app.evaluate(({ dialog }, target) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [target],
      });
    }, file);
  /** A prompt dialog (new world, new star...) answered with `text`. */
  s.answerPrompt = async (dialogName, text) => {
    const d = s.page.getByRole("dialog", { name: dialogName, exact: true });
    await d.getByRole("textbox").fill(text);
    await d.getByRole("button", { name: "Сохранить", exact: true }).click();
  };
  /** Memory of every app process, in MB (Windows working set). */
  s.memory = () =>
    s.app.evaluate(({ app }) => {
      const byType = {};
      let total = 0;
      for (const m of app.getAppMetrics()) {
        const mb = m.memory.workingSetSize / 1024;
        total += mb;
        byType[m.type] = Math.round((byType[m.type] || 0) + mb);
      }
      return { total: Math.round(total), byType };
    });
  s.pids = () =>
    s.app.evaluate(({ app }) => app.getAppMetrics().map((m) => m.pid));

  /** Runs the scenario, keeps a screenshot of a failure and closes the app. */
  s.run = (title, steps) =>
    (async () => {
      try {
        await steps();
        if (s.errors.length) throw new Error("Page errors: " + s.errors);
        console.log(title + " PASSED", dir);
      } catch (e) {
        if (s.page)
          await s.page
            .screenshot({
              path: path.join(root, "work", name + "-failure.png"),
            })
            .catch(() => {});
        throw e;
      } finally {
        if (s.app) await s.app.close().catch(() => {});
      }
    })().catch((e) => {
      console.error(e);
      process.exitCode = 1;
    });
  return s;
}

/** True while a process with this id is running. */
function running(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

module.exports = { createSession, closeWindow, running, root, SECTIONS };
