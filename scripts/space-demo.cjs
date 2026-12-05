// Builds a demo idea space (hubs, leaves, links, generated images) in an isolated
// data directory and screenshots the 3D view and the document view into
// work/screens/<name>.
// Usage: node scripts/space-demo.cjs <name>   (requires `npm run build` first)
const { _electron: electron } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
const root = path.resolve(__dirname, "..");
const name = process.argv[2] || "space";
const out = path.join(root, "work", "screens", name);
const dataDir = path.join(root, "work", "space-demo-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(dataDir, { recursive: true });

const TREE = {
  Каунтеры: {
    color: "violet",
    children: { Валюта: 3, Значки: 2, Ключи: 4, Бустеры: 3 },
  },
  Персонажи: {
    color: "amber",
    children: { Молодые: 2, Взрослые: 2, Концепты: 3 },
  },
  "Логотипы ивентов": { color: "mint", children: { Летние: 3, Зимние: 2 } },
};
const HUES = [300, 200, 40, 140, 0, 260, 180, 20];

(async () => {
  let app;
  try {
    app = await electron.launch({
      executablePath: require("electron"),
      args: [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
      timeout: 30000,
    });
    const page = await app.firstWindow({ timeout: 30000 });
    await page.setViewportSize({ width: 1400, height: 860 });
    await page.waitForSelector(".welcome-start", { timeout: 20000 });
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page.getByRole("button", { name: "Миры", exact: true }).click();
    await page
      .locator(".world-empty")
      .getByRole("button", { name: "Создать мир" })
      .click();
    const d = page.getByRole("dialog", {
      name: "Новый мир",
      exact: true,
    });
    await d.getByRole("textbox").fill("Библиотека стиля");
    await d.getByRole("button", { name: "Сохранить", exact: true }).click();
    await page.locator('[data-testid="space-3d"] canvas').waitFor();

    // Generate small "icon" images in the renderer and save them to disk.
    let imageIndex = 0;
    const makeImage = async () => {
      const hue = HUES[imageIndex % HUES.length];
      const dataUrl = await page.evaluate((hue) => {
        const c = document.createElement("canvas");
        c.width = c.height = 160;
        const g = c.getContext("2d");
        const grad = g.createRadialGradient(60, 55, 10, 80, 80, 78);
        grad.addColorStop(0, `hsl(${hue},95%,78%)`);
        grad.addColorStop(1, `hsl(${(hue + 40) % 360},85%,42%)`);
        g.fillStyle = grad;
        g.beginPath();
        g.roundRect(14, 14, 132, 132, 34);
        g.fill();
        g.fillStyle = "rgba(255,255,255,0.85)";
        g.beginPath();
        g.arc(80, 80, 26, 0, Math.PI * 2);
        g.fill();
        return c.toDataURL("image/png");
      }, hue);
      const file = path.join(dataDir, `icon-${imageIndex++}.png`);
      fs.writeFileSync(file, Buffer.from(dataUrl.split(",")[1], "base64"));
      return file;
    };
    const execute = (command) =>
      page.evaluate((c) => window.worlds.execute(c), command);
    const addImage = async (nodeId) => {
      const file = await makeImage();
      await app.evaluate(({ dialog }, f) => {
        dialog.showOpenDialog = async () => ({
          canceled: false,
          filePaths: [f],
        });
      }, file);
      await page.evaluate((id) => window.worlds.addFiles(id), nodeId);
    };

    let s = await page.evaluate(() => window.worlds.load());
    const space = s.spaces[0];
    const rootId = space.rootId;
    await execute({ type: "node.update", id: rootId, color: "rose" }).catch(
      () => {},
    );
    const hubIds = [];
    let h = 0;
    for (const [hubTitle, hub] of Object.entries(TREE)) {
      const angle = (h++ / 3) * Math.PI * 2;
      s = await execute({
        type: "node.create",
        spaceId: space.id,
        parentId: rootId,
        title: hubTitle,
        position: {
          x: Math.cos(angle) * 420,
          y: Math.sin(angle) * 260,
          z: (h - 2) * 120,
        },
      });
      const hubNode = s.nodes.find((n) => n.title === hubTitle);
      hubIds.push(hubNode.id);
      await execute({
        type: "node.update",
        id: hubNode.id,
        color: hub.color,
      }).catch(() => {});
      let c = 0;
      const total = Object.keys(hub.children).length;
      for (const [leafTitle, images] of Object.entries(hub.children)) {
        const a = angle + ((c++ - total / 2) / total) * 1.9;
        s = await execute({
          type: "node.create",
          spaceId: space.id,
          parentId: hubNode.id,
          title: leafTitle,
          position: {
            x: hubNode.position.x + Math.cos(a) * 190,
            y: hubNode.position.y + Math.sin(a) * 160,
            z: hubNode.position.z + ((c % 2) * 2 - 1) * 60,
          },
        });
        const leaf = s.nodes.find((n) => n.title === leafTitle);
        for (let i = 0; i < images; i++) await addImage(leaf.id);
      }
    }
    await execute({
      type: "link.create",
      sourceId: hubIds[0],
      targetId: hubIds[2],
    }).catch(() => {});
    // Reload the space so the view shows the seeded data, then frame everything.
    await page.reload();
    await page.waitForSelector(".welcome-start, .app-shell", {
      timeout: 20000,
    });
    if (await page.locator(".welcome-start").count())
      await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page.getByRole("button", { name: "Миры", exact: true }).click();
    await page.locator('[data-testid="space-3d"] canvas').waitFor();
    await page.getByRole("button", { name: "Общий вид" }).click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(out, "overview.png") });
    await page
      .getByRole("button", { name: "Открыть узел Каунтеры", exact: true })
      .click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: path.join(out, "hub.png") });
    // Arranged layout ("Arrange"), framed after the camera fits it.
    await page
      .getByRole("button", { name: "Закрыть узел", exact: true })
      .click();
    await page.getByRole("button", { name: "Разложить", exact: true }).click();
    await page.waitForTimeout(1800);
    await page.screenshot({ path: path.join(out, "arranged.png") });
    // The same world read as a document (texts, images and links by star).
    await page.getByRole("button", { name: "Документ", exact: true }).click();
    await page.locator('[data-testid="world-document"]').waitFor();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(out, "document.png") });
    console.log("Space demo saved to", out);
  } finally {
    if (app) await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
