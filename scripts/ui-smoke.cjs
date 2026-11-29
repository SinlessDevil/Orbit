const { _electron: electron } = require("playwright");
const path = require("node:path");
const fs = require("node:fs");
const root = path.resolve(__dirname, "..");
(async () => {
  let app;
  try {
    app = await electron.launch({
      executablePath: require("electron"),
      args: [root],
      cwd: root,
      env: {
        ...process.env,
        MYWORKSPACE_DATA_DIR: path.join(root, "work", "ui-smoke-data"),
      },
      timeout: 30000,
    });
    app.process().stderr.on("data", (c) => process.stderr.write(c));
    const page = await app.firstWindow({ timeout: 30000 });
    page.on("pageerror", (e) => console.error("PAGE ERROR", e));
    await page.waitForSelector(".welcome-start", { timeout: 20000 });
    console.log("Welcome ready:", await page.title());
    await page.screenshot({ path: path.join(root, "work", "welcome.png") });
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page.getByRole("button", { name: "Создать первую доску" }).click();
    await page
      .getByRole("dialog", { name: "Новая доска" })
      .getByRole("textbox")
      .fill("Моя игра");
    await page.getByRole("button", { name: "Сохранить", exact: true }).click();
    await page.waitForSelector(".board-column");
    console.log("Columns:", await page.locator(".board-column").count());
    await page.screenshot({ path: path.join(root, "work", "board.png") });
    console.log(
      "SECURITY",
      await app.evaluate(({ BrowserWindow }) => {
        const w = BrowserWindow.getAllWindows()[0];
        const p = w.webContents.getLastWebPreferences();
        return {
          nodeIntegration: p.nodeIntegration,
          contextIsolation: p.contextIsolation,
          sandbox: p.sandbox,
          url: w.webContents.getURL(),
          versions: process.versions,
        };
      }),
    );
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
