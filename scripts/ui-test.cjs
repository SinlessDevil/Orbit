const { _electron: electron, expect } = require("playwright/test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "work", "ui-test-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
fs.mkdirSync(dataDir, { recursive: true });
let app, page;
const pageErrors = [];
async function launch() {
  app = await electron.launch({
    executablePath: require("electron"),
    args: [root],
    cwd: root,
    env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
    timeout: 30000,
  });
  page = await app.firstWindow();
  page.on("pageerror", (e) => pageErrors.push(e.message));
  await page.waitForSelector(".welcome-start");
}
async function dialog(title, text) {
  const modal = page.getByRole("dialog", { name: title, exact: true });
  await modal.getByRole("textbox").fill(text);
  await modal.getByRole("button", { name: "Сохранить", exact: true }).click();
}
async function snapshot() {
  return page.evaluate(() => window.workspace.load());
}
async function waitFor(fn) {
  await page.waitForFunction(fn);
}
async function addCard(list, title) {
  await list
    .getByRole("button", { name: "Добавить карточку", exact: true })
    .click();
  const field = list.locator(".new-card textarea");
  await field.fill(title);
  await field.press("Enter");
  await list.getByRole("button", { name: "Отменить добавление" }).click();
  await page
    .getByRole("button", { name: "Открыть карточку " + title, exact: true })
    .waitFor();
}
async function drag(source, target) {
  const a = await source.boundingBox(),
    b = await target.boundingBox();
  assert(a && b);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2, {
    steps: 4,
  });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 24 });
  await page.mouse.up();
  await settleDrag();
}
// dnd-kit swallows clicks for 50 ms after a drop or cancel (so releasing the mouse
// does not open a card). Users never click that fast; tests must wait it out.
async function settleDrag() {
  await page.locator('.board-canvas[aria-busy="false"]').waitFor();
  await page.waitForTimeout(120);
}
(async () => {
  try {
    await launch();
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page.getByRole("button", { name: "Создать первую доску" }).click();
    await dialog("Новая доска", "Моя игра");
    await page.locator(".board-column").first().waitFor();
    await page
      .getByRole("button", { name: "Добавить доску в избранное" })
      .click();
    let todo = page.getByRole("region", { name: "Колонка Нужно сделать" }); // semantic section has an accessible name
    await addCard(todo, "Спроектировать главное окно");
    await addCard(todo, "Собрать редактор задач");
    await page
      .getByRole("button", { name: "Добавить колонку", exact: true })
      .click();
    await page.locator(".new-list input").fill("Идеи");
    await page.locator(".new-list button.primary").click();
    await page.locator(".new-list input").press("Escape");
    await page
      .getByRole("button", {
        name: "Открыть карточку Спроектировать главное окно",
        exact: true,
      })
      .click();
    let card = page.getByRole("dialog", {
      name: "Карточка задачи",
      exact: true,
    });
    await card
      .getByRole("textbox", { name: "Описание задачи" })
      .fill("Главный экран и локальные доски.\nВсё сохраняется на компьютере.");
    await card.getByRole("button", { name: "Чек-лист", exact: true }).click();
    await dialog("Новый чек-лист", "Интерфейс");
    const field = card.getByRole("textbox", { name: "Новый пункт: Интерфейс" });
    await field.fill("Приветственный экран");
    await field.press("Enter");
    await field.fill("Несколько досок");
    await field.press("Enter");
    await field.fill("Редактор карточки");
    await field.press("Enter");
    await card
      .getByRole("checkbox", { name: "Приветственный экран", exact: true })
      .check();
    await card.getByRole("textbox", { name: "Срок задачи" }).fill("2026-12-15");
    await card.locator("summary").filter({ hasText: "Метки" }).click();
    await card.getByRole("textbox", { name: "Название метки" }).fill("Дизайн");
    await card.getByRole("button", { name: "Цвет violet" }).click();
    await card
      .getByRole("button", { name: "Создать метку", exact: true })
      .click();
    await card
      .locator(".label-choice")
      .getByRole("button", { name: "Дизайн", exact: true })
      .click();
    await card.locator("summary").filter({ hasText: "Метки" }).click();
    await card
      .getByRole("textbox", { name: "Личная запись к задаче" })
      .fill("Оставить интерфейс спокойным и компактным.");
    await card.getByRole("button", { name: "Добавить", exact: true }).click();
    const fixture = path.join(dataDir, "reference.png");
    fs.writeFileSync(fixture, require("./fixture.cjs").png());
    await app.evaluate(({ dialog }, fixture) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [fixture],
      });
    }, fixture);
    await card.getByRole("button", { name: "Вложение", exact: true }).click();
    await card.locator(".attachment").waitFor();
    await card.locator(".attachment-preview img").waitFor();
    await page.waitForFunction(
      () => document.querySelector(".attachment-preview img")?.naturalWidth > 0,
    );
    const s1 = await snapshot();
    assert.equal(s1.attachments.length, 1);
    assert.equal(s1.attachments[0].hasPreview, true);
    await card.getByRole("button", { name: "Вложение", exact: true }).click();
    await page.getByText("Сохранено на компьютере", { exact: true }).waitFor();
    assert.equal((await snapshot()).attachments.length, 1);
    fs.unlinkSync(fixture);
    await card.locator(".attachment-preview").click();
    await page.getByRole("dialog", { name: "Просмотр изображения" }).waitFor();
    await page.waitForFunction(
      () => document.querySelector(".lightbox img")?.naturalWidth > 0,
    );
    await page.getByRole("button", { name: "Закрыть изображение" }).click();
    console.log(
      "OK: full card, rich text, date, checklist, label, note, image import, deduplication and independence from source file.",
    );
    await card
      .getByRole("button", { name: "Сохранить шаблон", exact: true })
      .click();
    await page.getByText("Шаблон сохранён", { exact: true }).waitFor();
    await card.getByRole("button", { name: "Закрыть карточку" }).click();
    await page.getByRole("button", { name: "Шаблоны", exact: true }).click();
    const templates = page.getByRole("dialog", { name: "Шаблоны карточек" });
    await templates
      .getByRole("button", { name: "Использовать", exact: true })
      .click();
    await templates
      .getByRole("button", { name: "Создать карточку", exact: true })
      .click();
    card = page.getByRole("dialog", { name: "Карточка задачи", exact: true });
    await card.waitFor();
    const copied = await snapshot();
    const newCard = copied.cards.find(
      (c) => !s1.cards.some((old) => old.id === c.id) && !c.isTemplate,
    );
    assert(newCard);
    assert(
      copied.items
        .filter((i) =>
          copied.checklists.some(
            (c) => c.cardId === newCard.id && c.id === i.checklistId,
          ),
        )
        .every((i) => !i.done),
    );
    await card.getByRole("button", { name: "Закрыть карточку" }).click();
    const source = page.locator(`[data-card-id="${s1.cards[0].id}"]`),
      doing = page
        .getByRole("region", { name: "Колонка В процессе" })
        .locator(".column-cards");
    await drag(source, doing);
    await page.waitForFunction(
      (id) =>
        window.workspace.load().then((s) => {
          const c = s.cards.find((c) => c.id === id);
          return s.lists.find((l) => l.id === c.listId).title === "В процессе";
        }),
      s1.cards[0].id,
    );
    await drag(
      page.getByRole("button", {
        name: "Переместить колонку Готово",
        exact: true,
      }),
      page.getByRole("button", {
        name: "Переместить колонку Нужно сделать",
        exact: true,
      }),
    );
    await page.waitForFunction(() =>
      window.workspace
        .load()
        .then(
          (s) =>
            s.lists
              .filter((l) => !l.archived)
              .sort((a, b) => a.position - b.position)[0].title === "Готово",
        ),
    );
    console.log(
      "OK: template resets checkboxes; mouse drag moves cards and columns.",
    );
    await page
      .getByRole("button", {
        name: "Открыть карточку Собрать редактор задач",
        exact: true,
      })
      .click();
    await page
      .getByRole("button", { name: "Отметить выполненной", exact: true })
      .click();
    await page.getByRole("button", { name: "Закрыть карточку" }).click();
    await require("./helpers/select.cjs").select(
      page,
      "Фильтр по метке",
      "Дизайн",
    );
    assert((await page.locator(".board-canvas .task-card").count()) > 0);
    await require("./helpers/select.cjs").select(
      page,
      "Фильтр по метке",
      "Все метки",
    );
    await require("./helpers/select.cjs").select(
      page,
      "Фильтр выполнения",
      "Выполненные",
    );
    assert.equal(await page.locator(".task-card").count(), 1);
    await require("./helpers/select.cjs").select(
      page,
      "Фильтр выполнения",
      "Все задачи",
    );
    await page.screenshot({
      path: path.join(root, "work", "tested-board.png"),
    });
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    let settings = page.getByRole("dialog", { name: "Настройки" });
    await settings.getByText("Основные данные", { exact: true }).waitFor();
    const backup = path.join(dataDir, "roundtrip.room.zip");
    await app.evaluate(({ dialog }, backup) => {
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: backup,
      });
    }, backup);
    await settings
      .getByRole("button", { name: "Сохранить копию", exact: true })
      .click();
    await page.waitForFunction(() => !document.querySelector(".save-state"));
    assert(fs.existsSync(backup));
    const before = await snapshot();
    await page.evaluate(
      (listId) =>
        window.workspace.mutate("card.create", {
          listId,
          title: "Задача после резервной копии",
        }),
      before.lists[0].id,
    );
    assert.equal((await snapshot()).cards.length, before.cards.length + 1);
    await app.evaluate(({ dialog }, backup) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [backup],
      });
      dialog.showMessageBox = async () => ({
        response: 1,
        checkboxChecked: false,
      });
    }, backup);
    await settings
      .getByRole("button", { name: "Восстановить", exact: true })
      .click();
    await page
      .getByText("Данные восстановлены из копии", { exact: true })
      .waitFor();
    assert.equal((await snapshot()).cards.length, before.cards.length);
    await settings.getByRole("button", { name: "Закрыть окно" }).click();
    console.log(
      "OK: storage statistics, ZIP backup and full restore after data changes.",
    );
    const security = await app.evaluate(({ BrowserWindow }) => {
      const p =
        BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();
      return {
        sandbox: p.sandbox,
        nodeIntegration: p.nodeIntegration,
        contextIsolation: p.contextIsolation,
      };
    });
    assert.deepEqual(security, {
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
    });
    assert.equal(await page.evaluate(() => typeof window.require), "undefined");
    assert.equal(
      await page.evaluate(() =>
        fetch("https://example.com").then(
          () => false,
          () => true,
        ),
      ),
      true,
    );
    const persisted = await snapshot();
    await app.close();
    app = null;
    await launch();
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    const reloaded = await snapshot();
    assert.equal(reloaded.cards.length, persisted.cards.length);
    assert.equal(
      reloaded.comments[0].text,
      "Оставить интерфейс спокойным и компактным.",
    );
    assert.equal(reloaded.boards[0].favorite, true);
    assert.equal(reloaded.attachments.length, persisted.attachments.length);
    await page.locator(`[data-card-id="${s1.cards[0].id}"]`).click();
    await page
      .getByRole("checkbox", { name: "Приветственный экран", exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("checkbox", { name: "Приветственный экран", exact: true })
        .isChecked(),
      true,
    );
    await page.waitForFunction(
      () => document.querySelector(".attachment-preview img")?.naturalWidth > 0,
    );
    await page.screenshot({ path: path.join(root, "work", "tested-card.png") });
    assert.deepEqual(pageErrors, []);
    console.log(
      "OK: restart preserves content and images; Node isolation, sandbox and outbound request blocking verified.",
    );
    console.log("UI TESTS PASSED. Test data:", dataDir);
  } catch (e) {
    if (page)
      await page
        .screenshot({ path: path.join(root, "work", "ui-failure.png") })
        .catch(() => {});
    throw e;
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
