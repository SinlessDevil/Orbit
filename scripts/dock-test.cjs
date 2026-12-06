// macOS lifecycle: closing the window keeps the app in the Dock (no window,
// data kept), the Dock icon opens a new window on the same data, and Quit
// (Cmd+Q) with an unsaved edit still goes through the close handshake, so the
// edit survives and no process remains. Windows quits on close instead
// (packaged-test.cjs, the helpers' closeWindow).
const assert = require("node:assert/strict");
const { createSession, running } = require("./helpers/app.cjs");

if (process.platform !== "darwin") {
  console.log("dock-test: macOS only, skipped on " + process.platform);
  process.exit(0);
}

const s = createSession("dock-test", { section: "tasks" });
const windows = () =>
  s.app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length);

s.run("Dock lifecycle", async () => {
  await s.launch();
  const id = await s.page.evaluate(async () => {
    let state = await window.workspace.mutate("board.create", {
      title: "Dock",
    });
    state = await window.workspace.mutate("card.create", {
      listId: state.lists[0].id,
      title: "Before closing",
    });
    return state.cards[0].id;
  });

  // Close the window: the app keeps running without one.
  await s.app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].close();
  });
  for (let i = 0; i < 50 && (await windows()) > 0; i++)
    await new Promise((r) => setTimeout(r, 100));
  assert.equal(await windows(), 0, "the window did not close");
  assert.equal(
    await s.app.evaluate(({ app }) => app.isReady()),
    true,
    "the app quit with its window",
  );

  // Click on the Dock icon: a new window on the same data.
  const reopened = s.app.waitForEvent("window");
  await s.app.evaluate(({ app }) => app.emit("activate"));
  s.page = await reopened;
  s.page.on("pageerror", (e) => s.errors.push(e.message));
  await s.page.getByRole("button", { name: "Начать", exact: true }).click();
  const state = await s.page.evaluate(() => window.workspace.load());
  assert.equal(state.cards.find((c) => c.id === id)?.title, "Before closing");

  // Quit with an edit still in the renderer's save queue.
  await s.page
    .getByRole("button", { name: "Открыть карточку Before closing" })
    .click();
  await s.page
    .getByRole("textbox", { name: "Название задачи", exact: true })
    .fill("Saved by Quit");
  const pids = await s.pids();
  const exited = s.app.waitForEvent("close");
  await s.app.evaluate(({ app }) => app.quit());
  await exited;
  s.app = null;
  for (let i = 0; i < 40 && pids.some(running); i++)
    await new Promise((r) => setTimeout(r, 100));
  assert(
    pids.every((p) => !running(p)),
    "a process remained after Quit",
  );

  await s.launch();
  const after = await s.page.evaluate(() => window.workspace.load());
  assert.equal(after.cards.find((c) => c.id === id)?.title, "Saved by Quit");
});
