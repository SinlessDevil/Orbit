// Electron scenario for Settings, data on disk: the categories show what the
// sections hold; clearing history removes card events but keeps the card's
// completion; clearing the cache rebuilds an image preview; a chosen backup
// in the data folder is deleted; the Tasks archive is cleared and all notes
// are deleted (after typing the name), each after a backup. Isolated data
// under work/.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSession } = require("./helpers/app.cjs");

const s = createSession("data-test", { section: "tasks" });
const image = path.join(s.dataDir, "picture.png");
fs.writeFileSync(image, require("./fixture.cjs").png());

const settings = () => s.page.getByRole("dialog", { name: "Настройки" });
const row = (name) => settings().locator(".data-row", { hasText: name });
/** Confirms the app's own dialog `title` with its `submit` button. */
const confirm = (title, submit) =>
  s.page
    .getByRole("dialog", { name: title })
    .getByRole("button", { name: submit, exact: true })
    .click();

s.run(
  "DATA (categories, clear history, clear cache, delete backups)",
  async () => {
    await s.launch();
    const page = s.page;
    const cardId = await page.evaluate(async () => {
      let st = await window.workspace.mutate("board.create", { title: "Demo" });
      st = await window.workspace.mutate("card.create", {
        listId: st.lists[0].id,
        title: "Card",
      });
      const id = st.cards[0].id;
      await window.workspace.mutate("card.update", { id, done: true });
      return id;
    });
    await s.answerOpen(image);
    const snap = await page.evaluate(
      (id) => window.workspace.addFiles(id),
      cardId,
    );
    const hash = snap.attachments[0].blobHash;
    const preview = path.join(s.dataDir, "previews", hash + ".png");
    assert.ok(fs.existsSync(preview), "the image got a preview");

    // A backup in the data folder, made through Settings.
    const backup = path.join(s.dataDir, "backups", "data-test.room.zip");
    await s.answerSave(backup);
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    await settings()
      .getByRole("button", { name: "Сохранить копию", exact: true })
      .click();
    await settings().getByText("data-test.room.zip").waitFor();

    // 1. Categories: the image is main data, the card has history.
    await row("Основные данные").getByText("файлов в работе: 1").waitFor();
    await row("История изменений")
      .getByText(/События карточек: [1-9]/)
      .waitFor();
    await page.screenshot({ path: path.join(s.dataDir, "settings.png") });

    // 2. Clearing history keeps the card done.
    await row("История изменений").getByRole("button").click();
    await confirm("Очистить историю изменений?", "Очистить историю");
    await page.getByText("История изменений очищена").waitFor();
    const after = await page.evaluate(() => window.workspace.load());
    assert.equal(after.cards.find((c) => c.id === cardId).done, true);
    assert.equal(after.activity.filter((a) => a.cardId === cardId).length, 0);
    await row("История изменений").getByText("События карточек: 0").waitFor();

    // 3. Clearing the cache makes the preview again from the original.
    const before = fs.statSync(preview).mtimeMs;
    await page.waitForTimeout(50);
    await row("Кэш").getByRole("button").click();
    await confirm("Очистить кэш?", "Очистить кэш");
    await page.getByText("Кэш очищен").waitFor();
    assert.ok(fs.existsSync(preview), "the preview was rebuilt");
    assert.notEqual(fs.statSync(preview).mtimeMs, before);

    // 4. Deleting a chosen backup.
    await settings()
      .getByRole("checkbox", { name: "data-test.room.zip" })
      .check();
    await settings()
      .getByRole("button", { name: "Удалить выбранные", exact: true })
      .click();
    await confirm("Удалить выбранные копии?", "Удалить");
    await page.getByText("Копии удалены").waitFor();
    assert.equal(fs.existsSync(backup), false);
    await settings().getByText("В папке данных копий нет.").waitFor();

    // 5. Clearing the Tasks archive: the archived card goes, a backup comes first.
    const archived = await page.evaluate(
      async (listId) => {
        const st = await window.workspace.mutate("card.create", {
          listId,
          title: "Old",
        });
        const id = st.cards.find((c) => c.title === "Old").id;
        await window.workspace.mutate("card.update", { id, archived: true });
        await window.notes.execute({
          type: "note.create",
          id: crypto.randomUUID(),
          title: "A note",
        });
        return id;
      },
      (await page.evaluate(() => window.workspace.load())).lists[0].id,
    );
    await settings().getByRole("button", { name: "Закрыть окно" }).click();
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    await settings()
      .getByRole("button", { name: "Очистить архив: Задачи" })
      .click();
    await confirm(
      "Удалить архив раздела «Задачи» навсегда?",
      "Удалить навсегда",
    );
    await page.getByText(/Удалено\. Копия до удаления:/).waitFor();
    const tasks = await page.evaluate(() => window.workspace.load());
    assert.equal(
      tasks.cards.some((c) => c.id === archived),
      false,
    );
    assert.equal(tasks.cards.find((c) => c.id === cardId).done, true);
    const backups = () =>
      fs
        .readdirSync(path.join(s.dataDir, "backups"))
        .filter((n) => n.startsWith("before-"));
    assert.equal(backups().length, 1);

    // 6. "Delete everything" in Notes needs the section's name typed.
    const typeName = async (text) => {
      await settings()
        .getByRole("button", { name: "Удалить всё…: Заметки" })
        .click();
      const dialog = page.getByRole("dialog", {
        name: "Удалить все данные раздела «Заметки»?",
      });
      await dialog.getByRole("textbox").fill(text);
      await dialog
        .getByRole("button", { name: "Удалить всё", exact: true })
        .click();
    };
    await typeName("Задачи");
    await page.getByText("Название не совпало — ничего не удалено.").waitFor();
    assert.equal(
      (await page.evaluate(() => window.notes.load())).notes.length,
      1,
    );
    await typeName("заметки");
    await page
      .getByText(/Удалено\. Копия до удаления:/)
      .last()
      .waitFor();
    assert.equal(
      (await page.evaluate(() => window.notes.load())).notes.length,
      0,
    );
    assert.equal(
      (await page.evaluate(() => window.workspace.load())).cards.length,
      tasks.cards.length,
    );
    assert.equal(backups().length, 2);
  },
);
