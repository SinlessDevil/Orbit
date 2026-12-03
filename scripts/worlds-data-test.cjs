// Electron scenario for Worlds data: independent worlds, favorites, archive
// and restore; backup and cleanup keep star images; restoring a backup brings
// back the saved stars; the last keystroke survives closing the window, no
// app process stays behind; after a restart the world, camera and links are
// there and the interface switches to English. The 3D scene itself:
// worlds-test.cjs. Isolated data under work/.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSession, running, root } = require("./helpers/app.cjs");

const s = createSession("worlds-data-test", { section: "worlds" });
const image = path.join(s.dataDir, "reference.png");
fs.writeFileSync(image, require("./fixture.cjs").png());
const load = () => s.page.evaluate(() => window.worlds.load());

/** A world with a root, a star with an image, a second star and a link. */
async function seed() {
  await s.page
    .locator(".world-empty")
    .getByRole("button", { name: "Создать мир" })
    .click();
  await s.answerPrompt("Новый мир", "Моя игровая вселенная");
  await s.page.locator('[data-testid="space-3d"] canvas').waitFor();
  const { spaces } = await load();
  const ids = await s.page.evaluate(async (space) => {
    const create = async (title) => {
      const before = new Set(
        (await window.worlds.load()).nodes.map((n) => n.id),
      );
      const after = await window.worlds.execute({
        type: "node.create",
        spaceId: space.id,
        parentId: space.rootId,
        title,
      });
      return after.nodes.find((n) => !before.has(n.id)).id;
    };
    const mechanics = await create("Механики игры"),
      story = await create("Мир и история");
    await window.worlds.execute({
      type: "link.create",
      sourceId: story,
      targetId: mechanics,
    });
    return { mechanics };
  }, spaces[0]);
  await s.answerOpen(image);
  await s.page.evaluate((id) => window.worlds.addFiles(id), ids.mechanics);
  // The scene shows what the bridge created after a restart.
  await s.restart();
  return ids;
}

s.run(
  "WORLDS DATA (spaces, archive, backup/restore, close/restart, RU/EN)",
  async () => {
    await s.launch();
    const { mechanics } = await seed();
    const page = s.page;
    await page.locator('[data-testid="space-3d"] canvas').waitFor();

    // 1. Independent worlds, favorites, archive and restoration.
    await page.getByRole("button", { name: "Новый мир", exact: true }).click();
    await s.answerPrompt("Новый мир", "Вторая идея");
    await page.getByRole("button", { name: "Избранное", exact: true }).click();
    await page.getByLabel("Меню мира", { exact: true }).click();
    await page
      .locator(".world-toolbar .popover-panel")
      .getByRole("button", { name: "В архив", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Архивировать мир?", exact: true })
      .getByRole("button", { name: "В архив", exact: true })
      .click();
    await page.getByRole("button", { name: "Архив", exact: true }).click();
    await page
      .getByRole("button", { name: "Восстановить Вторая идея", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Архив", exact: true })
      .getByRole("button", { name: "Закрыть окно", exact: true })
      .click();
    await page
      .getByRole("navigation", { name: "Миры" })
      .getByRole("button", { name: "Моя игровая вселенная", exact: true })
      .click();
    assert.equal((await load()).spaces.length, 2);

    // 2. Backup and cleanup include idea-only images.
    const backup = path.join(s.dataDir, "ideas.room.zip");
    await s.answerSave(backup);
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    let settings = page.getByRole("dialog", { name: "Настройки" });
    await settings
      .getByRole("button", { name: "Сохранить копию", exact: true })
      .click();
    await page.waitForFunction(() => !document.querySelector(".save-state"));
    assert(fs.existsSync(backup));
    assert.equal(
      (await page.evaluate(() => window.workspace.storage())).unusedCount,
      0,
    );
    const cleaned = await page.evaluate(() => window.workspace.cleanStorage());
    assert.equal(cleaned.unusedCount, 0);
    const saved = await load();
    assert(
      fs.existsSync(
        path.join(s.dataDir, "attachments", saved.attachments[0].hash),
      ),
    );
    await settings.getByRole("button", { name: "Закрыть окно" }).click();

    // 3. Restoring the backup brings back the saved stars.
    const space = saved.spaces.find((x) => x.title === "Моя игровая вселенная");
    await page.evaluate(
      (space) =>
        window.worlds.execute({
          type: "node.create",
          spaceId: space.id,
          parentId: space.rootId,
          title: "Created after backup",
        }),
      space,
    );
    assert.equal((await load()).nodes.length, saved.nodes.length + 1);
    await s.answerOpen(backup);
    await s.app.evaluate(({ dialog }) => {
      dialog.showMessageBox = async () => ({
        response: 1,
        checkboxChecked: false,
      });
    });
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    settings = page.getByRole("dialog", { name: "Настройки" });
    await settings
      .getByRole("button", { name: "Восстановить", exact: true })
      .click();
    await page
      .getByText("Данные восстановлены из копии", { exact: true })
      .waitFor();
    await settings.getByRole("button", { name: "Закрыть окно" }).click();
    assert.equal((await load()).nodes.length, saved.nodes.length);
    assert.equal((await load()).attachments[0].hash, saved.attachments[0].hash);

    // 4. The last keystroke is saved by the window's close handshake.
    await page
      .getByRole("button", { name: "Список узлов", exact: false })
      .first()
      .click();
    await page
      .getByRole("button", { name: "Найти узел Механики игры", exact: true })
      .click();
    const text = page.getByRole("textbox", { name: "Текст идеи", exact: true });
    await text.fill("Текст перед закрытием приложения");
    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(root, "work", "tested-worlds-reader.png"),
    });
    const pids = await s.pids();
    await text.fill("Текст перед закрытием приложения — последняя правка");
    await s.close();
    for (let i = 0; i < 40 && pids.some(running); i++)
      await new Promise((r) => setTimeout(r, 100));
    assert(
      pids.every((p) => !running(p)),
      "An application process remained after closing",
    );

    // 5. After a restart: the text, camera and link; then English.
    await s.launch();
    const after = await load();
    assert(
      after.nodes
        .find((n) => n.id === mechanics)
        .document.includes(
          "Текст перед закрытием приложения — последняя правка",
        ),
    );
    assert(after.spaces[0].camera);
    assert.equal(after.links.length, 1);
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
    await s.page
      .getByRole("button", { name: "New star", exact: true })
      .waitFor();
    assert.equal(
      /Миры|Список узлов|Новая звезда/.test(
        await s.page.locator(".worlds-workspace").innerText(),
      ),
      false,
    );
  },
);
