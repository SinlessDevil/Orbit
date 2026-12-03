// Electron scenario for Notes: quick capture, editor (title, rich text,
// files, labels, pin), blank-note discard, search, keyboard reorder, archive,
// trash/restore/delete, save on window close, restart and RU/EN.
const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  dataDir = path.join(root, "work", "notes-ui-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
fs.mkdirSync(dataDir, { recursive: true });
const image = path.join(dataDir, "rome.png");
fs.writeFileSync(image, require("./fixture.cjs").png());
let app, page;
const errors = [];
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
  await page.getByRole("button", { name: "Заметки", exact: true }).click();
}
const load = () => page.evaluate(() => window.notes.load());
const saved = () =>
  page.waitForFunction(
    () =>
      document
        .querySelector(".autosave-state")
        ?.textContent?.includes("Сохранено") ||
      document.querySelector(".autosave-state")?.textContent?.includes("Saved"),
  );
const card = (title) =>
  page.getByRole("button", { name: "Открыть заметку " + title, exact: true });
async function answer(name, text) {
  const d = page.getByRole("dialog", { name, exact: true });
  await d.getByRole("textbox").fill(text);
  await d.getByRole("button", { name: "Сохранить", exact: true }).click();
}
async function confirm(name, submit) {
  await page
    .getByRole("dialog", { name, exact: true })
    .getByRole("button", { name: submit, exact: true })
    .click();
}

(async () => {
  try {
    await launch();
    await page.getByText("Здесь будут ваши заметки", { exact: true }).waitFor();

    // Quick capture keeps a thought without opening it.
    const capture = page.getByRole("textbox", { name: "Быстрая заметка" });
    await capture.fill("Купить молоко");
    await capture.press("Enter");
    await card("Купить молоко").waitFor();
    assert.equal(await capture.inputValue(), "");
    let s = await load();
    assert.equal(s.notes.length, 1);
    assert.equal(s.notes[0].plainText, "Купить молоко");

    // A label from the sidebar.
    await page
      .getByRole("button", { name: "Новая метка", exact: true })
      .click();
    await answer("Новая метка", "Путешествия");
    await page
      .getByRole("button", { name: "Путешествия", exact: false })
      .first()
      .waitFor();

    // Full note in the editor.
    await page
      .locator(".notes-toolbar")
      .getByRole("button", { name: "Новая заметка" })
      .click();
    const editor = page.getByRole("dialog", { name: "Заметка", exact: true });
    await editor
      .getByRole("textbox", { name: "Название заметки" })
      .fill("Поездка в Рим");
    await editor
      .getByRole("textbox", { name: "Текст заметки" })
      .fill("Билеты, отель и музеи Ватикана");
    await app.evaluate(({ dialog }, image) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [image],
      });
    }, image);
    await editor.getByRole("button", { name: "Добавить вложения" }).click();
    await page.waitForFunction(
      () =>
        document.querySelector(".note-attachment-thumb img")?.naturalWidth > 0,
    );
    await editor.getByLabel("Метки заметки").click();
    await page.getByRole("menuitemcheckbox", { name: "Путешествия" }).click();
    await page.keyboard.press("Escape");
    await editor
      .getByRole("button", { name: "Закрепить", exact: true })
      .click();
    await editor.getByRole("button", { name: "Закрыть заметку" }).click();
    await editor.waitFor({ state: "detached" });
    await saved();
    s = await load();
    const rome = s.notes.find((n) => n.title === "Поездка в Рим");
    assert.ok(rome, "the editor saved the title");
    assert.equal(rome.plainText, "Билеты, отель и музеи Ватикана");
    assert.equal(rome.pinned, true);
    assert.equal(rome.labelIds.length, 1);
    assert.equal(s.attachments.length, 1);
    assert.equal(rome.coverId, s.attachments[0].id);
    await page.getByRole("heading", { name: "Закреплённые" }).waitFor();

    // A new note closed without content is not kept.
    await page
      .locator(".notes-toolbar")
      .getByRole("button", { name: "Новая заметка" })
      .click();
    await editor.waitFor();
    await page.keyboard.press("Escape");
    await editor.waitFor({ state: "detached" });
    await saved();
    await page.waitForTimeout(300);
    assert.equal((await load()).notes.length, 2);

    // Search with highlights.
    await page.getByRole("textbox", { name: "Поиск заметок" }).fill("ватикан");
    await page.locator(".note-card mark").first().waitFor();
    assert.equal(await page.locator(".note-card").count(), 1);
    await page.getByRole("button", { name: "Очистить поиск" }).click();

    // Keyboard reorder in "Others": Space, arrow, Space.
    await capture.fill("Вторая мысль");
    await capture.press("Enter");
    await card("Вторая мысль").waitFor();
    const others = () =>
      load().then((d) =>
        d.notes
          .filter((n) => !n.pinned && !n.archivedAt && !n.trashedAt)
          .sort((a, b) => a.position - b.position)
          .map((n) => n.plainText),
      );
    assert.deepEqual(await others(), ["Вторая мысль", "Купить молоко"]);
    await card("Купить молоко").focus();
    await page.keyboard.press("Space");
    await page.waitForTimeout(150);
    await page.keyboard.press("ArrowLeft");
    await page.waitForTimeout(250);
    await page.keyboard.press("Space");
    await saved();
    await page.waitForTimeout(300);
    assert.deepEqual(await others(), ["Купить молоко", "Вторая мысль"]);

    // Archive → trash → restore → trash → delete forever.
    await card("Купить молоко")
      .getByRole("button", { name: "В архив", exact: true })
      .click();
    await card("Купить молоко").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Архив заметок" }).click();
    await card("Купить молоко")
      .getByRole("button", { name: "В корзину", exact: true })
      .click();
    await page.getByRole("button", { name: /^Корзина/ }).click();
    await card("Купить молоко")
      .getByRole("button", { name: "Восстановить", exact: true })
      .click();
    await card("Купить молоко").waitFor({ state: "detached" });
    s = await load();
    const milk = s.notes.find((n) => n.plainText === "Купить молоко");
    assert.ok(milk.archivedAt && !milk.trashedAt, "restored into the archive");
    await page.getByRole("button", { name: "Архив заметок" }).click();
    await card("Купить молоко")
      .getByRole("button", { name: "В корзину", exact: true })
      .click();
    await page.getByRole("button", { name: /^Корзина/ }).click();
    await card("Купить молоко")
      .getByRole("button", { name: "Удалить навсегда", exact: true })
      .click();
    await confirm("Удалить заметку навсегда?", "Удалить навсегда");
    await page.getByText("Корзина пуста", { exact: true }).waitFor();
    assert.equal((await load()).notes.length, 2);

    // The last keystroke is saved by the close handshake.
    await page.getByRole("button", { name: "Все заметки" }).click();
    await card("Поездка в Рим").click();
    await editor
      .getByRole("textbox", { name: "Текст заметки" })
      .fill("Последняя правка перед закрытием");
    await page.screenshot({
      path: path.join(root, "work", "tested-notes-editor.png"),
    });
    const closed = app.waitForEvent("close");
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].close();
    });
    await closed;
    app = null;
    await launch();
    s = await load();
    assert.equal(
      s.notes.find((n) => n.id === rome.id).plainText,
      "Последняя правка перед закрытием",
    );
    await card("Поездка в Рим").waitFor();
    await page.waitForTimeout(500); // toolbar entrance animation
    await page.screenshot({
      path: path.join(root, "work", "tested-notes-grid.png"),
    });

    // English interface.
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    await require("./helpers/select.cjs").select(
      page,
      "Язык интерфейса",
      "English",
    );
    await page
      .getByRole("button", { name: "Close window", exact: true })
      .click();
    await page.getByRole("button", { name: "All notes" }).waitFor();
    await page.getByRole("textbox", { name: "Quick note" }).waitFor();
    assert.equal(
      /Все заметки|Записать мысль|Закреплённые/.test(
        await page.locator(".app-shell").innerText(),
      ),
      false,
    );
    assert.deepEqual(errors, []);
    console.log(
      "NOTES TESTS PASSED: capture, editor, files, labels, pin, discard, search, reorder, archive/trash/restore/delete, close/restart and RU/EN.",
      dataDir,
    );
  } catch (e) {
    if (page)
      await page
        .screenshot({ path: path.join(root, "work", "notes-ui-failure.png") })
        .catch(() => {});
    throw e;
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
