// Electron scenario for links between sections: [[ in a note and in a task
// description offers a design; the link chip shows the design's live title
// and opens it in the Design section; a task description also links a note.
// Star texts use the same editor wiring (covered by tests/links.test.ts).
// Isolated data under work/. Needs the design editor (build:design-editor).
const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  dataDir = path.join(root, "work", "links-test-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
let app, page;
const errors = [];
const noteEditor = () =>
  page.getByRole("dialog", { name: "Заметка", exact: true });
const cardDialog = () =>
  page.getByRole("dialog", { name: "Карточка задачи", exact: true });
async function designOpens(title) {
  await page.locator(".design-editor-title", { hasText: title }).waitFor();
  await page.locator(".design-editor-stage iframe").waitFor();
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
    // A design and a task card, created through the bridges before start.
    const designId = await page.evaluate(async () => {
      const id = crypto.randomUUID();
      await window.design.create(id, "Экран входа");
      const s = await window.workspace.mutate("board.create", {
        title: "Игра",
      });
      const list = s.lists.find((l) => l.boardId === s.boards[0].id);
      await window.workspace.mutate("card.create", {
        listId: list.id,
        title: "Сверстать вход",
      });
      return id;
    });
    await page.getByRole("button", { name: "Начать", exact: true }).click();

    // 1. A note links to the design and the chip opens it.
    await page.getByRole("button", { name: "Заметки", exact: true }).click();
    const capture = page.getByRole("textbox", { name: "Быстрая заметка" });
    await capture.fill("Идеи для входа");
    await capture.press("Enter");
    await page
      .getByRole("button", { name: "Открыть заметку Идеи для входа" })
      .click();
    await noteEditor().getByRole("textbox", { name: "Текст заметки" }).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" макет [[Экран");
    await page.getByRole("option", { name: /Экран входа/ }).waitFor();
    await page.keyboard.press("Enter");
    const noteChip = noteEditor().locator(".note-link.kind-design");
    await noteChip.getByText("Экран входа").waitFor();
    await page.waitForTimeout(600);
    await noteChip.click();
    await designOpens("Экран входа");

    // 2. Renaming the design changes the chip's title (links store the id).
    await page.evaluate(
      (id) =>
        window.design.execute({
          type: "document.rename",
          id,
          title: "Экран входа v2",
        }),
      designId,
    );
    await page.getByRole("button", { name: "К макетам" }).click();
    await page.reload();
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page.getByRole("button", { name: "Заметки", exact: true }).click();
    await page
      .getByRole("button", { name: "Открыть заметку Идеи для входа" })
      .click();
    await noteEditor()
      .locator(".note-link.kind-design")
      .getByText("Экран входа v2")
      .waitFor();
    await page.keyboard.press("Escape");

    // 3. A task description links to the design and the chip opens it.
    await page.getByRole("button", { name: "Задачи", exact: true }).click();
    await page
      .getByRole("button", {
        name: "Открыть карточку Сверстать вход",
        exact: true,
      })
      .click();
    await cardDialog()
      .getByRole("textbox", { name: "Описание задачи" })
      .click();
    await page.keyboard.type("Макет: [[входа v2");
    await page.getByRole("option", { name: /Экран входа v2/ }).waitFor();
    await page.keyboard.press("Enter");
    await page.keyboard.type("и заметка [[Идеи");
    await page.getByRole("option", { name: /Идеи для входа/ }).waitFor();
    await page.keyboard.press("Enter");
    const cardChip = cardDialog().locator(".note-link.kind-design");
    await cardChip.getByText("Экран входа v2").waitFor();
    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(root, "work", "tested-links-card.png"),
    });
    await cardChip.click();
    await cardDialog().waitFor({ state: "detached" });
    await designOpens("Экран входа v2");

    // 4. The description kept both links after reloading.
    const description = await page.evaluate(async () => {
      const s = await window.workspace.load();
      return s.cards.find((c) => c.title === "Сверстать вход").description;
    });
    assert.match(description, /"kind":"design"/);
    assert.match(description, /"kind":"note"/);

    assert.deepEqual(errors, []);
    console.log(
      "LINKS PASSED: [[ to designs from notes and task descriptions, live titles, opening the design, note link from a task.",
      dataDir,
    );
  } catch (e) {
    if (page)
      await page
        .screenshot({ path: path.join(root, "work", "links-failure.png") })
        .catch(() => {});
    throw e;
  } finally {
    if (app) await app.close().catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
