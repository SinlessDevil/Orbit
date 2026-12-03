// Shared steps of the Design Electron scenarios (design-test, design-files-test,
// design-memory): launch on isolated data, wait for the bundled editor, draw,
// wait for saves, answer the save/open dialogs. Needs the editor
// (npm run build:design-editor).
const { _electron: electron } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..", "..");
const shots = path.join(root, "work", "screens", "design");

function createSession(name) {
  const dataDir = path.join(root, "work", name + "-" + Date.now());
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(shots, { recursive: true });
  const s = { app: null, page: null, dataDir, errors: [] };

  s.launch = async () => {
    s.app = await electron.launch({
      executablePath: process.env.ROOM_TEST_EXE || require("electron"),
      args: process.env.ROOM_TEST_EXE ? [] : [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
    });
    s.page = await s.app.firstWindow();
    s.page.on("pageerror", (e) => s.errors.push(e.message));
    await s.page.getByRole("button", { name: "Начать", exact: true }).click();
    await s.page.getByRole("button", { name: "Дизайн", exact: true }).click();
  };
  s.docs = () => s.page.evaluate(() => window.design.load());
  s.doc = async (id) => (await s.docs()).documents.find((d) => d.id === id);
  s.frame = () => s.page.locator(".design-editor-stage iframe");
  /** The editor's own document (Playwright frame). */
  s.editorFrame = () =>
    s.page.frames().find((f) => f.url().startsWith("room-design://editor"));
  s.card = (title) =>
    s.page.locator(".design-card", {
      has: s.page.getByRole("heading", { name: title }),
    });
  s.shot = (file) => s.page.screenshot({ path: path.join(shots, file) });

  s.editorReady = async () => {
    await s.page.locator(".design-editor-stage iframe.is-ready").waitFor({
      timeout: 30000,
    });
    await s.page.waitForTimeout(1500);
  };
  s.createDesign = async (title) => {
    await s.page
      .locator(".design-tools")
      .getByRole("button", { name: "Новый макет" })
      .click();
    const name = s.page.getByRole("textbox", { name: "Название" });
    await name.fill(title);
    await name.press("Enter");
    await s.editorReady();
    return (await s.docs()).documents.find((d) => d.title === title);
  };
  s.backToList = async () => {
    await s.page.getByRole("button", { name: "К макетам" }).click();
    await s.page.locator(".design-grid").waitFor();
  };
  /** Draws a rectangle with the R tool in the middle of the canvas. */
  s.drawRectangle = async (offset = 0) => {
    const box = await s.frame().boundingBox();
    const x = box.x + box.width * 0.5 + offset,
      y = box.y + box.height * 0.45 + offset;
    await s.page.mouse.click(x - 120, y - 120);
    await s.page.keyboard.press("r");
    await s.page.mouse.move(x, y);
    await s.page.mouse.down();
    await s.page.mouse.move(x + 140, y + 90, { steps: 8 });
    await s.page.mouse.up();
  };
  /** Waits until the design points to a file other than `before`. */
  s.hashChanges = async (id, before, timeout = 15000) => {
    const until = Date.now() + timeout;
    for (;;) {
      const d = await s.doc(id);
      if (d.fileHash !== before) return d;
      if (Date.now() > until) throw new Error("The design was not saved");
      await s.page.waitForTimeout(300);
    }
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

  /** Runs the scenario, keeps a screenshot of a failure and closes the app. */
  s.run = (name, steps) =>
    (async () => {
      try {
        await steps();
        if (s.errors.length) throw new Error("Page errors: " + s.errors);
        console.log(name + " PASSED", dataDir);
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

module.exports = { createSession, root, shots };
