// Electron scenario for the Design section: create a design, draw in the
// bundled editor, autosave and Ctrl+S, leaving the section keeps unsaved
// edits, export/import .fig, trash/restore, and the design reopens after a
// restart. Needs the editor (npm run build:design-editor). Isolated data
// under work/.
const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  dataDir = path.join(root, "work", "design-test-" + Date.now()),
  shots = path.join(root, "work", "screens", "design"),
  exported = path.join(dataDir, "export", "Экран входа.fig");
fs.mkdirSync(path.dirname(exported), { recursive: true });
fs.mkdirSync(shots, { recursive: true });
let app, page;
const errors = [];
const docs = () => page.evaluate(() => window.design.load());
const frame = () => page.locator(".design-editor-stage iframe");
const card = (title) =>
  page.locator(".design-card", {
    has: page.getByRole("heading", { name: title }),
  });

async function launch() {
  app = await electron.launch({
    executablePath: process.env.ROOM_TEST_EXE || require("electron"),
    args: process.env.ROOM_TEST_EXE ? [] : [root],
    cwd: root,
    env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
  });
  page = await app.firstWindow();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.getByRole("button", { name: "Начать", exact: true }).click();
  await page.getByRole("button", { name: "Дизайн", exact: true }).click();
}
async function editorReady() {
  await page.locator(".design-editor-stage iframe.is-ready").waitFor({
    timeout: 30000,
  });
  await page.waitForTimeout(1500);
}
/** Draws a rectangle with the R tool in the middle of the canvas. */
async function drawRectangle(offset = 0) {
  const box = await frame().boundingBox();
  const x = box.x + box.width * 0.5 + offset,
    y = box.y + box.height * 0.45 + offset;
  await page.mouse.click(x - 120, y - 120);
  await page.keyboard.press("r");
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 140, y + 90, { steps: 8 });
  await page.mouse.up();
}
async function hashChanges(id, before, timeout = 15000) {
  const until = Date.now() + timeout;
  for (;;) {
    const d = (await docs()).documents.find((x) => x.id === id);
    if (d.fileHash !== before) return d;
    if (Date.now() > until) throw new Error("The design was not saved");
    await page.waitForTimeout(300);
  }
}

(async () => {
  try {
    await launch();
    await page.getByText("Здесь будут ваши макеты").waitFor();

    // 1. Create → the editor opens the blank document.
    await page
      .locator(".design-tools")
      .getByRole("button", { name: "Новый макет" })
      .click();
    const name = page.getByRole("textbox", { name: "Название" });
    await name.fill("Экран входа");
    await name.press("Enter");
    await editorReady();
    let [doc] = (await docs()).documents;
    const blankHash = doc.fileHash;
    assert.equal(doc.title, "Экран входа");
    await page.screenshot({ path: path.join(shots, "1-editor.png") });

    // The editor shows Orbit colors, the app language and trimmed menus.
    const editorFrame = page
      .frames()
      .find((f) => f.url().startsWith("room-design://editor"));
    const panel = await editorFrame.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--color-panel")
        .trim(),
    );
    assert.equal(panel, "#1a1f29");
    // Figma-like: a dark page for a new design, one header row, no Code tab,
    // statuses or document section, no comment tool.
    const editorUi = await editorFrame.evaluate(() => ({
      text:
        document.body.innerText +
        [...document.querySelectorAll("input")].map((i) => i.value).join(" "),
      logo: !!document.querySelector("[data-test-id=app-logo]"),
      toggle: !!document.querySelector("[data-test-id=app-toggle-ui]"),
      code: !!document.querySelector("[data-test-id=properties-tab-code]"),
      lint: !!document.querySelector("[data-test-id=properties-tab-lint]"),
    }));
    assert.match(editorUi.text, /121722/);
    assert.equal(editorUi.logo, false);
    assert.equal(editorUi.toggle, true);
    assert.equal(editorUi.code, false);
    assert.equal(editorUi.lint, false);
    assert.doesNotMatch(editorUi.text, /Ready for dev|Цветовой профиль/);
    assert.equal(
      await editorFrame.getByRole("button", { name: "Комментарий" }).count(),
      0,
    );
    // The editor bar starts where every section's header does.
    const barPadding = await page
      .locator(".design-editor-bar")
      .evaluate((el) => getComputedStyle(el).paddingLeft);
    assert.equal(barPadding, "36px");
    const menuItems = async (name) => {
      await editorFrame
        .getByRole("menuitem", { name, exact: true })
        .first()
        .click();
      await page.waitForTimeout(300);
      const items = await editorFrame.evaluate(() =>
        [...document.querySelectorAll("[role=menuitem]")].map((m) =>
          m.textContent.trim(),
        ),
      );
      await page.keyboard.press("Escape");
      return items.join(" | ");
    };
    const file = await menuItems("Файл");
    assert.match(file, /Сохранить/);
    assert.doesNotMatch(file, /Новый дизайн|Открыть|Новая вкладка/);
    assert.doesNotMatch(await menuItems("Вид"), /чат AI|Тема|Язык/);
    await page.keyboard.press("Control+Comma");
    const sections = await editorFrame
      .locator("[data-test-id^=settings-section-]")
      .evaluateAll((els) => els.map((e) => e.getAttribute("data-test-id")));
    assert.deepEqual(sections, [
      "settings-section-general",
      "settings-section-editor",
      "settings-section-fonts",
    ]);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(300);

    // 2. Drawing autosaves shortly after the edit.
    await drawRectangle();
    doc = await hashChanges(doc.id, doc.fileHash);
    await page.getByText("Все изменения сохранены").waitFor({ timeout: 10000 });
    await page.screenshot({ path: path.join(shots, "2-drawn.png") });

    // 3. An edit followed at once by leaving the section is still kept.
    await drawRectangle(60);
    await page.getByRole("button", { name: "Задачи", exact: true }).click();
    doc = await hashChanges(doc.id, doc.fileHash, 5000);
    // Coming back shows the design that was open.
    await page.getByRole("button", { name: "Дизайн", exact: true }).click();
    await editorReady();
    await page.getByRole("button", { name: "К макетам" }).click();

    // The card shows the picture the editor saved into the .fig.
    await page.waitForFunction(() => {
      const img = document.querySelector(".design-card-cover img");
      return img instanceof HTMLImageElement && img.naturalWidth > 0;
    });

    // 4. Export and import .fig.
    await app.evaluate(({ dialog }, file) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: file });
    }, exported);
    await card("Экран входа").hover();
    await card("Экран входа")
      .getByRole("button", { name: "Экспорт в .fig" })
      .click();
    await page.getByText("Макет сохранён: Экран входа.fig").waitFor();
    assert.equal(fs.statSync(exported).size, doc.size);
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      });
    }, exported);
    await page.getByRole("button", { name: "Импорт .fig" }).click();
    await page.locator(".design-card").nth(1).waitFor();
    assert.equal((await docs()).documents.length, 2);

    // 5. Trash and restore the imported copy (the newest, first in the list).
    const copy = page.locator(".design-card").first();
    await copy.hover();
    await copy.getByRole("button", { name: "В корзину" }).click();
    await page.locator(".design-card").nth(1).waitFor({ state: "detached" });
    await page.getByRole("button", { name: /^Корзина/ }).click();
    await card("Экран входа")
      .getByRole("button", { name: "Восстановить" })
      .click();
    await page.getByRole("button", { name: /^Все макеты/ }).click();
    await page.locator(".design-card").nth(1).waitFor();
    // Rename the copy through the UI so the two designs differ.
    const restored = page.locator(".design-card").first();
    await restored.hover();
    await restored.getByRole("button", { name: "Переименовать" }).click();
    const rename = page.getByRole("textbox", { name: "Название" });
    await rename.fill("Копия");
    await rename.press("Enter");
    await card("Копия").waitFor();

    // 5a. A design on Figma's light default page opens dark (saved with the next edit).
    const lightFig = path.join(root, "tests", "fixtures", "light-page.fig");
    await app.evaluate(({ dialog }, file) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [file],
      });
    }, lightFig);
    await page.getByRole("button", { name: "Импорт .fig" }).click();
    await card("light-page").waitFor();
    const light = (await docs()).documents.find(
      (d) => d.title === "light-page",
    );
    await card("light-page").click();
    await editorReady();
    assert.ok(light);
    const lightFrame = page
      .frames()
      .find((f) => f.url().startsWith("room-design://editor"));
    assert.ok(
      await lightFrame.evaluate(() =>
        [...document.querySelectorAll("input")].some((i) =>
          i.value.includes("121722"),
        ),
      ),
    );
    await page.getByRole("button", { name: "К макетам" }).click();
    await page.locator(".design-grid").waitFor();

    // 6. After a restart the design opens with its last saved file.
    await app.close();
    await launch();
    await page.locator(".design-card").first().waitFor();
    const reopened = (await docs()).documents.find((d) => d.id === doc.id);
    assert.equal(reopened.fileHash, doc.fileHash);
    await card("Экран входа").click();
    await editorReady();
    await page.screenshot({ path: path.join(shots, "3-reopened.png") });

    // 7. History: the blank file was kept on the first save; restore it.
    await page.getByRole("button", { name: "История", exact: true }).click();
    const restore = page
      .locator(".design-history")
      .getByRole("button", { name: /^Вернуть версию/ });
    await restore.first().waitFor();
    await page.screenshot({ path: path.join(shots, "5-history.png") });
    await restore.last().click();
    await page.waitForFunction(
      async ([id, hash]) =>
        (await window.design.load()).documents.find((d) => d.id === id)
          ?.fileHash === hash,
      [doc.id, blankHash],
    );
    await editorReady();
    const history = await page.evaluate(
      (id) => window.design.versions(id),
      doc.id,
    );
    assert.ok(history.some((v) => v.fileHash === doc.fileHash));
    await page.getByRole("button", { name: "К макетам" }).click();
    await page.locator(".design-grid").waitFor();
    await page.screenshot({ path: path.join(shots, "4-list.png") });

    assert.deepEqual(errors, []);
    console.log(
      "DESIGN PASSED: create, draw + autosave, keep edits on leaving, export/import .fig, trash/restore, reopen after restart, card thumbnail, history restore.",
      dataDir,
    );
  } catch (e) {
    if (page)
      await page
        .screenshot({ path: path.join(root, "work", "design-failure.png") })
        .catch(() => {});
    throw e;
  } finally {
    if (app) await app.close().catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
