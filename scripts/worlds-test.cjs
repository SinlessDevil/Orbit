// Electron scenario for the Worlds scene: a world with stars, rich text and
// an image, real 3D orbit controls saving the camera, links and branches,
// reading view, Arrange with undo, dragging a sphere, and the flat map.
// Spaces, archive, backup, close/restart and RU/EN: worlds-data-test.cjs.
// Isolated data under work/.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createSession, root } = require("./helpers/app.cjs");

const s = createSession("worlds-test", { section: "worlds" });
const image = path.join(s.dataDir, "reference.png");
fs.writeFileSync(image, require("./fixture.cjs").png());
const load = () => s.page.evaluate(() => window.worlds.load());
const saved = () =>
  s.page.waitForFunction(
    () => !document.querySelector(".worlds-workspace .spinner"),
  );

s.run(
  "WORLDS (3D orbit, nodes, rich text, files, links, branches, arrange, drag, 2D, document)",
  async () => {
    await s.launch();
    const page = s.page,
      app = s.app;
    await page
      .locator(".world-empty")
      .getByRole("button", { name: "Создать мир" })
      .click();
    await s.answerPrompt("Новый мир", "Моя игровая вселенная");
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
    await s.answerPrompt("Новая звезда", "Механики");
    await page
      .getByRole("textbox", { name: "Название узла" })
      .fill("Механики игры");
    await page
      .getByRole("textbox", { name: "Текст идеи", exact: true })
      .fill("Исследование планет, строительство базы и развитие экипажа.");
    await s.answerOpen(image);
    await page
      .getByRole("button", { name: "Добавить файл", exact: true })
      .click();
    await page.waitForFunction(
      () => document.querySelector(".world-attachment img")?.naturalWidth > 0,
    );
    await saved();
    const state = await load();
    const mechanics = state.nodes.find((n) => n.parentId);
    assert.equal(state.attachments.length, 1);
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
    await s.answerPrompt("Новая звезда", "Мир и история");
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
      window.worlds.load().then((s) => s.links.length === 1),
    );
    await page
      .getByRole("button", { name: "Добавить подсистему", exact: true })
      .click();
    await s.answerPrompt("Новая звезда", "Исследование");
    await page
      .getByRole("textbox", { name: "Текст идеи", exact: true })
      .fill(
        "Корабль открывает новые маршруты. Каждая планета хранит свою историю.",
      );
    await page
      .getByRole("button", { name: "Развернуть для чтения", exact: true })
      .click();
    assert(await page.locator(".world-inspector.reading").isVisible());
    await page
      .getByRole("button", { name: "Вернуться к космосу", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Войти в ветку", exact: true })
      .click();
    assert.equal(await page.locator(".world-breadcrumbs>span").count(), 3);
    await page.locator(".world-breadcrumbs button").first().click();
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
        window.worlds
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
        window.worlds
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
      path: path.join(root, "work", "tested-worlds-3d.png"),
    });
    // 2D mode uses the same positions and hierarchy.
    await page.getByRole("button", { name: "2D", exact: true }).click();
    await page.locator(".react-flow__node").first().waitFor();
    assert.equal(await page.locator(".react-flow__node").count(), 4);
    // Document mode reads the same stars as numbered sections with their
    // texts; a heading opens its star in the panel.
    await page.getByRole("button", { name: "Документ", exact: true }).click();
    const doc = page.locator('[data-testid="world-document"]');
    await doc.waitFor();
    assert.equal(await doc.locator("section").count(), 3);
    assert.match(
      await doc.locator("header").innerText(),
      /Моя игровая вселенная[\s\S]*Приключение в космосе/,
    );
    // The extra link shows at both of its stars, under "Links".
    assert.equal(await doc.locator(".world-document-links li").count(), 2);
    await doc.locator("section h2 button").first().click();
    await page.locator(".world-inspector").waitFor();
    assert.equal((await load()).spaces[0].mode, "document");
    await page.screenshot({
      path: path.join(root, "work", "tested-worlds-document.png"),
    });
    await page.getByRole("button", { name: "3D", exact: true }).click();
    await canvas.waitFor();
  },
);
