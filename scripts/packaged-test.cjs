const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, ".."),
  exe =
    process.env.ROOM_TEST_EXE ||
    path.join(root, "out", "MyWorkspace-win32-x64", "MyWorkspace.exe");
const dataDir = path.join(root, "work", "packaged-test-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
const launch = () =>
  electron.launch({
    executablePath: exe,
    cwd: root,
    env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
  });
(async () => {
  let app;
  try {
    app = await launch();
    let page = await app.firstWindow();
    await page.waitForSelector(".welcome-start");
    assert.equal(await app.evaluate(({ app }) => app.isPackaged), true);
    const id = await page.evaluate(async () => {
      let s = await window.workspace.mutate("board.create", {
        title: "Проверка EXE",
      });
      s = await window.workspace.mutate("card.create", {
        listId: s.lists[0].id,
        title: "До изменения",
      });
      return s.cards[0].id;
    });
    await page.reload();
    await page.getByRole("button", { name: "Начать", exact: true }).click();
    await page
      .getByRole("button", {
        name: "Открыть карточку До изменения",
        exact: true,
      })
      .click();
    await page
      .getByRole("textbox", { name: "Название задачи", exact: true })
      .fill("Последняя правка перед закрытием");
    await page
      .getByRole("textbox", { name: "Описание задачи", exact: true })
      .fill("Этот текст тоже должен пережить немедленное закрытие.");
    const pids = await app.evaluate(({ app }) =>
      app.getAppMetrics().map((m) => m.pid),
    );
    const closed = app.waitForEvent("close");
    await app.evaluate(({ BrowserWindow }) =>
      BrowserWindow.getAllWindows()[0].close(),
    );
    await closed;
    app = null;
    app = await launch();
    page = await app.firstWindow();
    await page.waitForSelector(".welcome-start");
    const s = await page.evaluate(() => window.workspace.load());
    assert.equal(
      s.cards.find((c) => c.id === id).title,
      "Последняя правка перед закрытием",
    );
    assert(
      s.cards
        .find((c) => c.id === id)
        .description.includes("немедленное закрытие"),
    );
    await app.close();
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
      "A process remained after closing",
    );
    console.log(
      "OK: packaged EXE, immediate-close persistence, complete process exit.",
    );
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
