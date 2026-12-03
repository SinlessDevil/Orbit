// The four sections together on one demo profile (helpers/demo.cjs): the data
// survives a restart; links open their targets across sections (task → note,
// note → card, star and design); Settings counts every section's archive and
// history; a backup restores all four sections; the window's close handshake
// keeps the last edit and leaves no process; the interface switches to
// English. Isolated data under work/; Design needs npm run build:design-editor.
// For a look by hand: node scripts/demo-profile.cjs --open.
const assert = require("node:assert/strict");
const path = require("node:path");
const { createSession, running } = require("./helpers/app.cjs");
const { seedDemo, demoCounts } = require("./helpers/demo.cjs");

const s = createSession("suite-test");
const chip = (scope, kind, title) =>
  scope.locator(".note-link.kind-" + kind, { hasText: title }).first();

s.run(
  "SUITE (four sections, links, data, backup, close, restart, RU/EN)",
  async () => {
    await s.launch({ welcome: false });
    const ids = await seedDemo(s);
    const seeded = await demoCounts(s.page);
    assert.deepEqual(seeded, {
      cards: 5,
      doneCards: 1,
      archivedCards: 1,
      templates: 1,
      items: 3,
      cardFiles: 1,
      stars: 4,
      links: 1,
      starFiles: 1,
      notes: 3,
      noteTemplates: 1,
      noteFiles: 1,
      designs: 2,
    });

    // 1. Everything is there after a restart; the app opens on the board.
    await s.restart({ welcome: false });
    const page = s.page;
    assert.deepEqual(await demoCounts(page), seeded);
    await page.getByRole("heading", { name: "Космическая игра" }).waitFor();

    // 2. Task → note: the card's description links the note.
    await page.locator(`[data-card-id="${ids.hud}"]`).click();
    const card = page.getByRole("dialog", { name: "Карточка задачи" });
    await chip(card, "note", "План спринта").click();
    await page.getByRole("textbox", { name: "Название заметки" }).waitFor();
    const note = page.getByRole("dialog").filter({
      has: page.getByRole("textbox", { name: "Название заметки" }),
    });

    // 3. Note → star (Worlds selects it), → card (the board opens it), → design.
    await chip(note, "star", "Механики").click();
    await page
      .getByRole("textbox", { name: "Текст идеи", exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Заметки", exact: true }).click();
    await page
      .getByRole("button", { name: /Открыть заметку План спринта/ })
      .click();
    await chip(note, "card", "Интерфейс боя").click();
    await page.getByRole("dialog", { name: "Карточка задачи" }).waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Заметки", exact: true }).click();
    await page
      .getByRole("button", { name: /Открыть заметку План спринта/ })
      .click();
    await chip(note, "design", "Экран входа").click();
    await page
      .locator(".design-editor-title", { hasText: "Экран входа" })
      .waitFor();
    await page.getByRole("button", { name: "К макетам" }).click();

    // 4. Settings count every section's archive and history.
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    const settings = page.getByRole("dialog", { name: "Настройки" });
    const usage = await page.evaluate(() => window.workspace.dataUsage());
    assert.equal(usage.archive.items.tasks, 1);
    assert.equal(usage.archive.items.notes, 1);
    assert.ok(usage.history.entries.tasks > 0);
    // One picture shared by a card, a star and a note, and the two designs.
    assert.equal(usage.main.count, 3);
    await settings.getByText("Основные данные").waitFor();

    // 5. A backup restores all four sections.
    const backup = path.join(s.dataDir, "backups", "suite.room.zip");
    await s.answerSave(backup);
    await settings
      .getByRole("button", { name: "Сохранить копию", exact: true })
      .click();
    await settings.getByText("suite.room.zip").waitFor();
    await page.evaluate(async (ids) => {
      await window.workspace.mutate("card.update", {
        id: ids.done,
        done: false,
      });
      await window.notes.execute({ type: "note.trash", id: ids.plan });
      await window.worlds.execute({ type: "node.delete", id: ids.story });
      await window.design.execute({ type: "document.trash", id: ids.designId });
    }, ids);
    await s.answerOpen(backup);
    await s.app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({
        response: 1,
        checkboxChecked: false,
      });
    });
    await settings
      .getByRole("button", { name: "Восстановить", exact: true })
      .click();
    await page
      .getByText("Данные восстановлены из копии", { exact: true })
      .waitFor();
    assert.deepEqual(await demoCounts(page), seeded);
    const restored = await page.evaluate(async (ids) => {
      const notes = await window.notes.load(),
        design = await window.design.load();
      return {
        planInTrash: !!notes.notes.find((n) => n.id === ids.plan).trashedAt,
        designInTrash: !!design.documents.find((d) => d.id === ids.designId)
          .trashedAt,
      };
    }, ids);
    assert.deepEqual(restored, { planInTrash: false, designInTrash: false });
    await settings.getByRole("button", { name: "Закрыть окно" }).click();

    // 6. The last edit survives the close handshake; no process stays.
    await page.evaluate(
      (id) =>
        window.workspace.mutate("card.update", {
          id,
          title: "Главное меню v2",
        }),
      ids.menu,
    );
    const pids = await s.pids();
    await s.close();
    for (let i = 0; i < 40 && pids.some(running); i++)
      await new Promise((r) => setTimeout(r, 100));
    assert(
      pids.every((p) => !running(p)),
      "an app process stayed after closing",
    );

    // 7. After a restart: the edit, every section, and English.
    await s.launch({ welcome: false });
    const after = await s.page.evaluate(() => window.workspace.load());
    assert.equal(
      after.cards.find((c) => c.id === ids.menu).title,
      "Главное меню v2",
    );
    assert.deepEqual(await demoCounts(s.page), seeded);
    await s.page
      .getByRole("button", { name: "Настройки", exact: true })
      .click();
    await require("./helpers/select.cjs").select(
      s.page,
      "Язык интерфейса",
      "English",
    );
    await s.page
      .getByRole("button", { name: "Close window", exact: true })
      .click();
    for (const name of ["Tasks", "Notes", "Worlds", "Design"])
      await s.page.getByRole("button", { name, exact: true }).waitFor();
  },
);
