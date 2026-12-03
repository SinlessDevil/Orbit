// Captures reference screenshots of the main screens into work/screens/<name>.
// Usage: node scripts/ui-screens.cjs <name>   (requires `npm run build` first)
// Uses an isolated data directory under work/; never opens user data.
const { _electron: electron } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
const root = path.resolve(__dirname, "..");
const name = process.argv[2] || "current";
const out = path.join(root, "work", "screens", name);
const dataDir = path.join(root, "work", "ui-screens-data-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
fs.mkdirSync(out, { recursive: true });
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
    const shot = async (file) => {
      await page.waitForTimeout(900); // let entrance animations finish
      await page.screenshot({ path: path.join(out, file + ".png") });
    };
    const answer = async (title, text) => {
      const d = page.getByRole("dialog", { name: title, exact: true });
      await d.getByRole("textbox").fill(text);
      await d.getByRole("button", { name: "Сохранить", exact: true }).click();
    };
    await page.waitForSelector(".welcome-start", { timeout: 20000 });
    await shot("1-welcome");
    await page.evaluate(() => document.fonts.ready);
    const inter = await page.evaluate(() =>
      [...document.fonts].some(
        (f) =>
          f.family.replace(/"/g, "") === "Inter Variable" &&
          f.status === "loaded",
      ),
    );
    if (!inter)
      throw new Error("Inter Variable font did not load (fallback in use)");
    console.log("Font: Inter Variable loaded from the local bundle");
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page.getByRole("button", { name: "Создать первую доску" }).click();
    await answer("Новая доска", "Моя игра");
    const todo = page.getByRole("region", { name: "Колонка Нужно сделать" });
    await todo
      .getByRole("button", { name: "Добавить карточку", exact: true })
      .click();
    for (const title of ["Прототип боя", "Меню паузы"]) {
      await todo.locator(".new-card textarea").fill(title);
      await todo.locator(".new-card textarea").press("Enter");
    }
    await todo.getByRole("button", { name: "Отменить добавление" }).click();
    // Reference images use the same initial scroll position on both versions.
    await page.locator(".board-canvas").evaluate((e) => {
      e.scrollLeft = 0;
    });
    await shot("2-board");
    await todo
      .getByRole("button", {
        name: "Открыть карточку Прототип боя",
        exact: true,
      })
      .click();
    await page
      .getByRole("dialog", { name: "Карточка задачи", exact: true })
      .waitFor();
    await shot("3-card");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Миры", exact: true }).click();
    await page
      .locator(".world-empty")
      .getByRole("button", { name: "Создать мир" })
      .click();
    await answer("Новый мир", "Моя вселенная");
    await page.locator('[data-testid="space-3d"] canvas').waitFor();
    await shot("4-worlds");
    console.log("Screens saved to", out);
  } finally {
    if (app) await app.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
