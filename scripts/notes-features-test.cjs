// Electron scenario for the Notes extensions: built-in template with a
// checklist and card progress, [[links]] to notes and task cards with
// backlinks, version history restore, saving and using a template, and
// Markdown export/import. Isolated data under work/.
const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  dataDir = path.join(root, "work", "notes-features-" + Date.now()),
  exportDir = path.join(dataDir, "export"),
  importFile = path.join(dataDir, "import", "Идеи уровня.md");
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
fs.mkdirSync(exportDir, { recursive: true });
fs.mkdirSync(path.dirname(importFile), { recursive: true });
fs.writeFileSync(
  importFile,
  "---\nlabels: [Игра]\n---\n# Идеи уровня\n\n- [x] Пещера\n- [ ] Мост\n",
);
let app, page;
const errors = [];
const load = () => page.evaluate(() => window.notes.load());
const card = (title) =>
  page.getByRole("button", { name: "Открыть заметку " + title, exact: true });
const editor = () => page.getByRole("dialog", { name: "Заметка", exact: true });
const text = () => editor().getByRole("textbox", { name: "Текст заметки" });
const saved = () =>
  page.waitForFunction(() =>
    document
      .querySelector(".autosave-state")
      ?.textContent?.includes("Сохранено"),
  );
async function close() {
  await editor().getByRole("button", { name: "Закрыть заметку" }).click();
  await editor().waitFor({ state: "detached" });
  await saved();
}
async function mockDialog(paths) {
  await app.evaluate(({ dialog }, paths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
  }, paths);
}

(async () => {
  try {
    app = await electron.launch({
      executablePath: process.env.ROOM_TEST_EXE || require("electron"),
      args: process.env.ROOM_TEST_EXE ? [] : [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
    });
    page = await app.firstWindow();
    page.on("pageerror", (e) => errors.push(e.message));
    // A task card to link to, created through the Tasks bridge.
    await page.evaluate(async () => {
      const s = await window.workspace.mutate("board.create", {
        title: "Игра",
      });
      const list = s.lists.find((l) => l.boardId === s.boards[0].id);
      await window.workspace.mutate("card.create", {
        listId: list.id,
        title: "Прототип боя",
      });
    });
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page.getByRole("button", { name: "Заметки", exact: true }).click();
    await page.getByText("Здесь будут ваши заметки").waitFor();

    // 1. Built-in template → checklist → progress on the card.
    await page.getByLabel("Новая заметка из шаблона").click();
    await page
      .locator(".new-note-panel")
      .getByRole("button", { name: /^План с прогрессом/ })
      .click();
    await editor().waitFor();
    await editor()
      .locator('ul[data-type="taskList"] input[type="checkbox"]')
      .first()
      .check();
    await close();
    await card("План").locator(".note-progress").getByText("1/3").waitFor();

    // 2. A second note linking to the plan and to the task card.
    await page
      .getByRole("textbox", { name: "Быстрая заметка" })
      .fill("Ретро недели");
    await page.getByRole("textbox", { name: "Быстрая заметка" }).press("Enter");
    await card("Ретро недели").click();
    await text().click();
    await page.keyboard.press("End");
    await page.keyboard.type(" см. [[Пла");
    await page.getByRole("option", { name: /План/ }).waitFor();
    await page.keyboard.press("Enter");
    await page.keyboard.type("и [[Прото");
    await page.getByRole("option", { name: /Прототип боя/ }).waitFor();
    await page.keyboard.press("Enter");
    await editor().locator(".note-link.kind-note").getByText("План").waitFor();
    await editor()
      .locator(".note-link.kind-card")
      .getByText("Прототип боя")
      .waitFor();
    await page.waitForTimeout(600);
    await saved();
    await page.screenshot({
      path: path.join(root, "work", "tested-notes-links.png"),
    });
    // Following the note link opens the plan; it shows the backlink.
    await editor().locator(".note-link.kind-note").click();
    await editor()
      .getByRole("region", { name: "Ссылаются сюда" })
      .getByRole("button", { name: "Ретро недели" })
      .waitFor();
    // Back to the retro and follow the card link into Tasks.
    await editor()
      .getByRole("region", { name: "Ссылаются сюда" })
      .getByRole("button", { name: "Ретро недели" })
      .click();
    await editor().locator(".note-link.kind-card").click();
    await page
      .getByRole("dialog", { name: "Карточка задачи", exact: true })
      .waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Заметки", exact: true }).click();

    // 3. History: the first edit kept the previous text; restore it.
    await page
      .getByRole("button", { name: /^Открыть заметку Ретро недели/ })
      .click();
    await editor().getByRole("button", { name: "История версий" }).click();
    const history = editor().getByRole("complementary", {
      name: "История версий",
    });
    await history.locator("li button").first().click();
    await history.getByText("Ретро недели").first().waitFor();
    await history.getByRole("button", { name: "Вернуть эту версию" }).click();
    await page.waitForFunction(
      () => !document.querySelector(".note-dialog .note-link"),
    );
    await close();
    let s = await load();
    const retro = s.notes.find((n) => n.plainText.startsWith("Ретро недели"));
    assert.equal(retro.plainText, "Ретро недели", "the earlier text is back");

    // 4. Save the plan as a template and create a note from it.
    await card("План").click();
    await editor()
      .getByRole("button", { name: "Сохранить как шаблон" })
      .click();
    await page.getByText("Шаблон сохранён", { exact: false }).waitFor();
    await close();
    await page.getByRole("button", { name: /^Шаблоны/ }).click();
    await card("План")
      .getByRole("button", { name: "Создать заметку из шаблона" })
      .click();
    await editor().waitFor();
    await close();
    s = await load();
    const plans = s.notes.filter((n) => n.title === "План" && !n.isTemplate);
    assert.equal(plans.length, 2);
    assert.ok(plans.some((n) => n.plainText.includes("☐ Шаг 1")));
    assert.equal(s.notes.filter((n) => n.isTemplate).length, 1);

    // 5. Markdown export and import.
    await mockDialog([exportDir]);
    await page.getByLabel("Меню заметок").click();
    await page.getByRole("button", { name: "Экспорт в Markdown" }).click();
    await page.getByText("Экспортировано заметок", { exact: false }).waitFor();
    const folder = fs
      .readdirSync(exportDir)
      .find((n) => n.startsWith("MyWorkspace notes"));
    const exported = fs.readdirSync(path.join(exportDir, folder));
    assert.ok(exported.includes("План.md"), exported.join(", "));
    const retroMd = fs.readFileSync(
      path.join(exportDir, folder, "Ретро недели.md"),
      "utf8",
    );
    assert.match(retroMd, /^---\ntitle: ""\n[\s\S]*---\n\nРетро недели\n$/);
    await mockDialog([importFile]);
    await page.getByLabel("Меню заметок").click();
    await page.getByRole("button", { name: "Импорт из Markdown" }).click();
    await card("Идеи уровня")
      .locator(".note-progress")
      .getByText("1/2")
      .waitFor();
    s = await load();
    assert.ok(s.labels.some((l) => l.name === "Игра"));
    await page.screenshot({
      path: path.join(root, "work", "tested-notes-features.png"),
    });
    assert.deepEqual(errors, []);
    console.log(
      "NOTES FEATURES PASSED: template + checklist progress, [[links]] to notes and cards, backlinks, history restore, save/use template, Markdown export/import.",
      dataDir,
    );
  } catch (e) {
    if (page)
      await page
        .screenshot({
          path: path.join(root, "work", "notes-features-failure.png"),
        })
        .catch(() => {});
    throw e;
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
