// Electron scenario for Settings, data on disk: the categories show what the
// sections hold; clearing history removes card events but keeps the card's
// completion; clearing the cache rebuilds an image preview; a chosen backup
// in the data folder is deleted. Isolated data under work/.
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
  },
);
