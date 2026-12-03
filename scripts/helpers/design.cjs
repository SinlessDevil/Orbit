// Design steps of the Electron scenarios (design-test, design-files-test,
// design-memory) on top of the shared harness (app.cjs): wait for the bundled
// editor, create a design, draw, wait for saves. Needs the editor
// (npm run build:design-editor).
const fs = require("node:fs");
const path = require("node:path");
const app = require("./app.cjs");

const { root } = app;
const shots = path.join(root, "work", "screens", "design");

function createSession(name) {
  fs.mkdirSync(shots, { recursive: true });
  const s = app.createSession(name, { section: "design" });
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
  return s;
}

module.exports = { createSession, root, shots };
