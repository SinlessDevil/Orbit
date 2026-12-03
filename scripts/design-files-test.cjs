// Electron scenario for Design files: export and import .fig, trash and
// restore, rename, a design on Figma's light default page opens dark, and the
// editor frame's limits (designFramePolicy): its own exports download through
// a save dialog, other downloads and navigations are refused.
// Isolated data under work/; needs npm run build:design-editor.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSession, root } = require("./design/helpers.cjs");

const s = createSession("design-files-test");
const exportDir = path.join(s.dataDir, "export"),
  exported = path.join(exportDir, "Экран входа.fig");
fs.mkdirSync(exportDir, { recursive: true });

/** Starts a download of a small blob from `frame` (page or editor). */
const downloadFrom = (frame, name) =>
  frame.evaluate((file) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["exported"]));
    a.download = file;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }, name);
const waitForFile = async (file, timeout = 5000) => {
  const until = Date.now() + timeout;
  while (!fs.existsSync(file) || fs.statSync(file).size === 0) {
    if (Date.now() > until) return false;
    await s.page.waitForTimeout(200);
  }
  return true;
};

s.run("DESIGN FILES", async () => {
  await s.launch();
  const page = s.page;
  let doc = await s.createDesign("Экран входа");
  await s.drawRectangle();
  doc = await s.hashChanges(doc.id, doc.fileHash);

  // 1. The editor's own export downloads through a save dialog; a download
  // from the app page is refused; the frame cannot leave its origin.
  const png = path.join(exportDir, "shape.png"),
    refused = path.join(exportDir, "page.png");
  await s.answerSave(png);
  await downloadFrom(s.editorFrame(), "shape.png");
  assert.ok(await waitForFile(png), "the editor export was not saved");
  await s.answerSave(refused);
  await downloadFrom(page.mainFrame(), "page.png");
  assert.equal(await waitForFile(refused, 2000), false);
  const navigate = (url) =>
    s
      .editorFrame()
      .evaluate((target) => {
        location.href = target;
      }, url)
      .catch(() => {})
      .then(() => page.waitForTimeout(800));
  // Our policy keeps it off other origins of the app...
  await navigate("room-preview://html/x");
  assert.ok(s.editorFrame(), "the editor frame left its origin");
  // ...and Chromium refuses the app page itself (an error page, no app).
  await navigate("room://app/index.html");
  assert.deepEqual(
    page
      .frames()
      .slice(1)
      .filter((f) => f.url().startsWith("room://")),
    [],
  );

  await s.backToList();

  // 2. Export and import .fig.
  await s.answerSave(exported);
  await s.card("Экран входа").hover();
  await s
    .card("Экран входа")
    .getByRole("button", { name: "Экспорт в .fig" })
    .click();
  await page.getByText("Макет сохранён: Экран входа.fig").waitFor();
  assert.equal(fs.statSync(exported).size, doc.size);
  await s.answerOpen(exported);
  await page.getByRole("button", { name: "Импорт .fig" }).click();
  await page.locator(".design-card").nth(1).waitFor();
  assert.equal((await s.docs()).documents.length, 2);

  // 3. Trash and restore the imported copy (the newest, first in the list),
  // then rename it so the two designs differ.
  const copy = page.locator(".design-card").first();
  await copy.hover();
  await copy.getByRole("button", { name: "В корзину" }).click();
  await page.locator(".design-card").nth(1).waitFor({ state: "detached" });
  await page.getByRole("button", { name: /^Корзина/ }).click();
  await s
    .card("Экран входа")
    .getByRole("button", { name: "Восстановить" })
    .click();
  await page.getByRole("button", { name: /^Все макеты/ }).click();
  await page.locator(".design-card").nth(1).waitFor();
  const restored = page.locator(".design-card").first();
  await restored.hover();
  await restored.getByRole("button", { name: "Переименовать" }).click();
  const rename = page.getByRole("textbox", { name: "Название" });
  await rename.fill("Копия");
  await rename.press("Enter");
  await s.card("Копия").waitFor();

  // 4. A design on Figma's light default page opens dark (saved with the next edit).
  await s.answerOpen(path.join(root, "tests", "fixtures", "light-page.fig"));
  await page.getByRole("button", { name: "Импорт .fig" }).click();
  await s.card("light-page").click();
  await s.editorReady();
  assert.ok(
    await s
      .editorFrame()
      .evaluate(() =>
        [...document.querySelectorAll("input")].some((i) =>
          i.value.includes("121722"),
        ),
      ),
  );
  await s.backToList();
});
