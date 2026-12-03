const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  dataDir = path.join(root, "work", "space-ui-" + Date.now());
fs.mkdirSync(dataDir, { recursive: true });
const image = path.join(dataDir, "reference.png");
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
  await page.getByRole("button", { name: "Созвездия", exact: true }).click();
}
async function answer(name, text) {
  const d = page.getByRole("dialog", { name, exact: true });
  await d.getByRole("textbox").fill(text);
  await d.getByRole("button", { name: "Сохранить", exact: true }).click();
}
const load = () => page.evaluate(() => window.constellations.load());
const saved = () =>
  page.waitForFunction(
    () => !document.querySelector(".constellations-workspace .spinner"),
  );
(async () => {
  try {
    await launch();
    await page
      .locator(".const-empty")
      .getByRole("button", { name: "Создать пространство" })
      .click();
    await answer("Новое пространство", "Моя игровая вселенная");
    await page.locator('[data-testid="space-3d"] canvas').waitFor();
    await page
      .getByRole("button", {
        name: "Открыть узел Моя игровая вселенная",
        exact: true,
      })
      .waitFor();
    await page
      .getByRole("textbox", { name: "Текст идеи", exact: true })
      .fill(
        "Приключение в космосе. Большую идею разбиваем на небольшие системы.",
      );
    await page
      .getByRole("button", { name: "Новая звезда", exact: true })
      .click();
    await answer("Новая звезда", "Механики");
    await page
      .getByRole("textbox", { name: "Название узла" })
      .fill("Механики игры");
    await page
      .getByRole("textbox", { name: "Текст идеи", exact: true })
      .fill("Исследование планет, строительство базы и развитие экипажа.");
    await app.evaluate(({ dialog }, image) => {
      dialog.showOpenDialog = async () => ({
        canceled: false,
        filePaths: [image],
      });
    }, image);
    await page
      .getByRole("button", { name: "Добавить файл", exact: true })
      .click();
    await page.waitForFunction(
      () => document.querySelector(".const-attachment img")?.naturalWidth > 0,
    );
    await saved();
    let s = await load();
    const space = s.spaces[0],
      mechanics = s.nodes.find((n) => n.parentId);
    assert.equal(s.attachments.length, 1);
    assert.equal(mechanics.title, "Механики игры");
    // Real orbit controls update all three camera axes in persisted data.
    await page
      .getByRole("button", { name: "Закрыть узел", exact: true })
      .click();
    await page.waitForTimeout(800);
    const beforeRotation = (await load()).spaces[0].camera;
    const canvas = page.locator('[data-testid="space-3d"] canvas'),
      box = await canvas.boundingBox();
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.75);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * 0.6, {
      steps: 20,
    });
    await page.mouse.up();
    for (
      let i = 0;
      i < 50 &&
      JSON.stringify((await load()).spaces[0].camera) ===
        JSON.stringify(beforeRotation);
      i++
    )
      await page.waitForTimeout(100);
    const rotated = (await load()).spaces[0].camera;
    assert(rotated.position.every(Number.isFinite));
    assert.notDeepEqual(rotated, beforeRotation);
    await page.getByRole("button", { name: "Общий вид", exact: true }).click();
    await page.waitForTimeout(900);
    // Add siblings using the root reader.
    await page
      .getByRole("button", { name: "Список узлов", exact: false })
      .first()
      .click();
    await page
      .getByRole("button", {
        name: "Найти узел Моя игровая вселенная",
        exact: true,
      })
      .click();
    await page
      .getByRole("button", { name: "Новая звезда", exact: true })
      .click();
    await answer("Новая звезда", "Мир и история");
    await page
      .getByRole("textbox", { name: "Текст идеи", exact: true })
      .fill("Заброшенные станции, далёкие звёзды и история цивилизации.");
    await page
      .getByRole("button", { name: "Связать с узлом", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Найти узел Механики игры", exact: true })
      .click();
    await page.waitForFunction(() =>
      window.constellations.load().then((s) => s.links.length === 1),
    );
    await page
      .getByRole("button", { name: "Добавить подсистему", exact: true })
      .click();
    await answer("Новая звезда", "Исследование");
    await page
      .getByRole("textbox", { name: "Текст идеи", exact: true })
      .fill(
        "Корабль открывает новые маршруты. Каждая планета хранит свою историю.",
      );
    await page
      .getByRole("button", { name: "Развернуть для чтения", exact: true })
      .click();
    assert(await page.locator(".const-inspector.reading").isVisible());
    await page
      .getByRole("button", { name: "Вернуться к космосу", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Войти в ветку", exact: true })
      .click();
    assert.equal(await page.locator(".const-breadcrumbs>span").count(), 3);
    await page.locator(".const-breadcrumbs button").first().click();
    await page
      .getByRole("button", { name: "Закрыть узел", exact: true })
      .click();
    // Arrange lays out the branches in one command; undo restores them.
    const positionsOf = (state) =>
      JSON.stringify(
        state.nodes
          .map((n) => [n.id, n.position.x, n.position.y, n.position.z])
          .sort(),
      );
    const beforeArrange = positionsOf(await load());
    await page.getByRole("button", { name: "Разложить", exact: true }).click();
    await page.waitForFunction(
      (before) =>
        window.constellations
          .load()
          .then(
            (s) =>
              JSON.stringify(
                s.nodes
                  .map((n) => [n.id, n.position.x, n.position.y, n.position.z])
                  .sort(),
              ) !== before,
          ),
      beforeArrange,
    );
    await page
      .getByRole("button", { name: "Отменить раскладку", exact: true })
      .click();
    await page.waitForFunction(
      (before) =>
        window.constellations
          .load()
          .then(
            (s) =>
              JSON.stringify(
                s.nodes
                  .map((n) => [n.id, n.position.x, n.position.y, n.position.z])
                  .sort(),
              ) === before,
          ),
      beforeArrange,
    );
    assert.equal(
      await page
        .getByRole("button", { name: "Отменить раскладку", exact: true })
        .count(),
      0,
    );
    await page.getByRole("button", { name: "Общий вид", exact: true }).click();
    await page.waitForTimeout(1100);
    await saved();
    // Drag a real sphere, projecting its committed world coordinates through the saved camera.
    const THREE = await import("three"),
      view = (await load()).spaces[0].camera,
      bounds = await canvas.boundingBox();
    const camera3 = new THREE.PerspectiveCamera(
      43,
      bounds.width / bounds.height,
      0.05,
      5000,
    );
    camera3.position.fromArray(view.position);
    camera3.lookAt(new THREE.Vector3(...view.target));
    camera3.updateMatrixWorld();
    const original = (await load()).nodes.find(
      (n) => n.id === mechanics.id,
    ).position;
    const point = new THREE.Vector3(
      original.x / 50,
      -original.y / 50,
      original.z / 50,
    ).project(camera3);
    const sx = bounds.x + ((point.x + 1) * bounds.width) / 2,
      sy = bounds.y + ((1 - point.y) * bounds.height) / 2;
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    await page.mouse.move(sx + 75, sy + 40, { steps: 15 });
    await page.mouse.up();
    for (
      let i = 0;
      i < 30 &&
      JSON.stringify(
        (await load()).nodes.find((n) => n.id === mechanics.id).position,
      ) === JSON.stringify(original);
      i++
    )
      await page.waitForTimeout(100);
    assert.notDeepEqual(
      (await load()).nodes.find((n) => n.id === mechanics.id).position,
      original,
    );
    await page.getByRole("button", { name: "Общий вид", exact: true }).click();
    await page.waitForTimeout(1100);
    await page.screenshot({
      path: path.join(root, "work", "tested-constellations-3d.png"),
    });
    // Map mode uses the same positions and hierarchy.
    await page.getByRole("button", { name: "Карта", exact: true }).click();
    await page.locator(".react-flow__node").first().waitFor();
    assert.equal(await page.locator(".react-flow__node").count(), 4);
    await page.getByRole("button", { name: "3D", exact: true }).click();
    await canvas.waitFor();
    // Independent spaces, favorites, archive and restoration.
    await page
      .getByRole("button", { name: "Новое пространство", exact: true })
      .click();
    await answer("Новое пространство", "Вторая идея");
    await page.getByRole("button", { name: "Избранное", exact: true }).click();
    await page.getByLabel("Меню пространства", { exact: true }).click();
    await page
      .locator(".const-toolbar .popover-panel")
      .getByRole("button", { name: "В архив", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "Архивировать пространство?", exact: true })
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
      .getByRole("navigation", { name: "Пространства идей" })
      .getByRole("button", { name: "Моя игровая вселенная", exact: true })
      .click();
    assert.equal((await load()).spaces.length, 2);
    // Backup and cleanup include idea-only images.
    const backup = path.join(dataDir, "ideas.room.zip");
    await app.evaluate(({ dialog }, backup) => {
      dialog.showSaveDialog = async () => ({
        canceled: false,
        filePath: backup,
      });
    }, backup);
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    let settings = page.getByRole("dialog", { name: "Настройки" });
    await settings
      .getByRole("button", { name: "Сохранить копию", exact: true })
      .click();
    await page.waitForFunction(() => !document.querySelector(".save-state"));
    assert(fs.existsSync(backup));
    let stats = await page.evaluate(() => window.workspace.storage());
    assert.equal(stats.unusedCount, 0);
    const cleaned = await page.evaluate(() => window.workspace.cleanStorage());
    assert.equal(cleaned.unusedCount, 0);
    assert(
      fs.existsSync(
        path.join(dataDir, "attachments", (await load()).attachments[0].hash),
      ),
    );
    await settings.getByRole("button", { name: "Закрыть окно" }).click();
    s = await load();
    await page.evaluate(
      (space) =>
        window.constellations.execute({
          type: "node.create",
          spaceId: space.id,
          parentId: space.rootId,
          title: "Created after backup",
        }),
      space,
    );
    assert.equal((await load()).nodes.length, s.nodes.length + 1);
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
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    settings = page.getByRole("dialog", { name: "Настройки" });
    await settings
      .getByRole("button", { name: "Восстановить", exact: true })
      .click();
    await page
      .getByText("Данные восстановлены из копии", { exact: true })
      .waitFor();
    await settings.getByRole("button", { name: "Закрыть окно" }).click();
    assert.equal((await load()).nodes.length, s.nodes.length);
    assert.equal((await load()).attachments[0].hash, s.attachments[0].hash);
    // Save in the last keystroke, then close using the actual window close handshake.
    await page
      .getByRole("button", { name: "Список узлов", exact: false })
      .first()
      .click();
    await page
      .getByRole("button", { name: "Найти узел Механики игры", exact: true })
      .click();
    await page
      .getByRole("textbox", { name: "Текст идеи", exact: true })
      .fill("Текст перед закрытием приложения");
    await page.waitForTimeout(800);
    await page.screenshot({
      path: path.join(root, "work", "tested-constellations-reader.png"),
    });
    const pids = await app.evaluate(({ app }) =>
      app.getAppMetrics().map((m) => m.pid),
    );
    await page
      .getByRole("textbox", { name: "Текст идеи", exact: true })
      .fill("Текст перед закрытием приложения — последняя правка");
    const closed = app.waitForEvent("close");
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0].close();
    });
    await closed;
    app = null;
    const running = (pid) => {
      try {
        process.kill(pid, 0);
        return true;
      } catch {
        return false;
      }
    };
    for (let i = 0; i < 40 && pids.some(running); i++)
      await new Promise((r) => setTimeout(r, 100));
    assert(
      pids.every((p) => !running(p)),
      "A 3D application process remained after closing",
    );
    await launch();
    s = await load();
    assert(
      s.nodes
        .find((n) => n.id === mechanics.id)
        .document.includes("Текст перед закрытием приложения"),
    );
    assert(s.spaces[0].camera);
    assert.equal(s.links.length, 1);
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    await require("./helpers/select.cjs").select(
      page,
      "Язык интерфейса",
      "English",
    );
    await page
      .getByRole("button", { name: "Close window", exact: true })
      .click();
    await page.getByRole("button", { name: "New star", exact: true }).waitFor();
    assert.equal(
      await page
        .locator(".constellations-workspace")
        .innerText()
        .then((s) => /Созвездия|Список узлов|Новая звезда/.test(s)),
      false,
    );
    assert.deepEqual(errors, []);
    console.log(
      "CONSTELLATIONS TESTS PASSED: genuine 3D orbit, nodes, rich text, files, links, branches, map, backup/restore, close/restart and RU/EN.",
      dataDir,
    );
  } catch (e) {
    if (page)
      await page
        .screenshot({ path: path.join(root, "work", "space-ui-failure.png") })
        .catch(() => {});
    throw e;
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
