// Electron scenario for the resizable left column: dragging the handle
// changes the width and keeps it after a restart, arrow keys move it in
// steps, a double-click restores the default, the width stays in its range,
// a narrow column shows the sections as icons (they keep their names), and a
// narrow window keeps at most a third of its width for the column.
// Isolated data under work/.
const assert = require("node:assert/strict");
const { createSession } = require("./helpers/app.cjs");

const s = createSession("sidebar-test", { section: "tasks" });
const width = () =>
  s.page.locator(".sidebar").evaluate((el) => el.getBoundingClientRect().width);
const saved = () =>
  s.page.evaluate(
    async () => (await window.workspace.load()).settings.sidebarWidth,
  );
const handle = () =>
  s.page.getByRole("separator", { name: "Ширина левой колонки" });
async function drag(dx) {
  const box = await handle().boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await s.page.mouse.move(x, y);
  await s.page.mouse.down();
  await s.page.mouse.move(x + dx, y, { steps: 8 });
  await s.page.mouse.up();
}
async function until(fn, value) {
  for (let i = 0; i < 50 && (await fn()) !== value; i++)
    await s.page.waitForTimeout(100);
  assert.equal(await fn(), value);
}

s.run("SIDEBAR (drag, keys, reset, range, icons, narrow window)", async () => {
  await s.launch();
  await s.page.setViewportSize({ width: 1440, height: 900 });
  assert.equal(Math.round(await width()), 272);

  // 1. Dragging widens the column and the width is kept.
  await drag(60);
  await until(saved, 332);
  assert.equal(Math.round(await width()), 332);
  await s.restart();
  await s.page.setViewportSize({ width: 1440, height: 900 });
  assert.equal(Math.round(await width()), 332);

  // 2. Keys: ArrowLeft steps 16 px; End goes to the maximum; the range holds.
  await handle().focus();
  await s.page.keyboard.press("ArrowLeft");
  await until(saved, 316);
  await s.page.keyboard.press("End");
  await until(saved, 420);
  await drag(200);
  await s.page.waitForTimeout(400);
  assert.equal(await saved(), 420);

  // 3. Double-click restores the default.
  await handle().dblclick();
  await until(saved, 272);

  // 4. Narrow column: icons only, the buttons keep their names.
  await handle().focus();
  await s.page.keyboard.press("Home");
  await until(saved, 200);
  assert.equal(
    await s.page
      .locator(".workspace-mode-label")
      .first()
      .evaluate((el) => el.getBoundingClientRect().width),
    1,
  );
  await s.page.getByRole("button", { name: "Заметки", exact: true }).click();
  await s.page.getByRole("heading", { name: "Все заметки" }).waitFor();

  // 5. A narrow window keeps at most a third of its width for the column.
  await handle().focus();
  await s.page.keyboard.press("End");
  await until(saved, 420);
  await s.page.setViewportSize({ width: 900, height: 650 });
  assert.ok((await width()) <= 900 * 0.34 + 1);
});
