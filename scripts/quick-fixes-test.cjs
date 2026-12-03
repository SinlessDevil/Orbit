// Acceptance for the quick-fix batch. Always isolated from the user's workspace.
const { _electron: electron, expect } = require("playwright/test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { select } = require("./helpers/select.cjs");
const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "work", "quick-fixes-" + Date.now());
require("./helpers/cleanup.cjs").removeOnPass(dataDir);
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
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1400, height: 860 });
}
const snapshot = () => page.evaluate(() => window.workspace.load());
const settle = async () => {
  await page.locator('.board-canvas[aria-busy="false"]').waitFor();
  await expect(page.locator(".drag-preview")).toHaveCount(0);
  await page.waitForTimeout(120); // dnd-kit suppresses the release click briefly.
};
async function sidebarGeometry() {
  return page.locator(".sidebar").evaluate((sidebar) =>
    [".sidebar-section-label", ".board-nav-item.selected", ".sidebar-add"].map(
      (selector) => {
        const rect = sidebar.querySelector(selector).getBoundingClientRect();
        return { x: rect.x, y: rect.y, height: rect.height, width: rect.width };
      },
    ),
  );
}
async function assertReadableColumns() {
  assert(
    (
      await page
        .locator(".board-column, .board-canvas .task-card")
        .evaluateAll((columns) =>
          columns.map((column) => getComputedStyle(column).opacity),
        )
    ).every((opacity) => opacity === "1"),
    "columns and cards keep their normal brightness",
  );
}
async function startDrag(source, target) {
  const a = await source.boundingBox(),
    b = await target.boundingBox();
  assert(a && b);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 15, a.y + a.height / 2, {
    steps: 4,
  });
  await expect(page.locator(".drag-preview")).toBeVisible();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 15 });
  await assertReadableColumns();
}
async function pauseCommand(op, fail = false) {
  await app.evaluate(
    ({ ipcMain }, { op, fail }) => {
      const original = ipcMain._invokeHandlers.get("workspace:mutate");
      ipcMain._invokeHandlers.set(
        "workspace:mutate",
        async (event, name, ...args) => {
          if (name === op) {
            ipcMain._invokeHandlers.set("workspace:mutate", original);
            await new Promise((resolve) => {
              globalThis.__releaseFeedback = resolve;
            });
            if (fail) throw new Error("Test feedback failure");
          }
          return original(event, name, ...args);
        },
      );
    },
    { op, fail },
  );
}
(async () => {
  try {
    await launch();
    await page.waitForSelector(".welcome-start");
    await page.evaluate(async () => {
      let s = await window.workspace.mutate("board.create", {
        title: "Quick fixes",
      });
      for (const title of ["Delete me", "Keep me"])
        s = await window.workspace.mutate("card.create", {
          listId: s.lists[0].id,
          title,
        });
      await window.workspace.mutate("settings.update", { showWelcome: false });
    });
    await page.reload();
    await page.locator(".board-canvas").waitFor();
    const initial = await snapshot();
    const deletedId = initial.cards.find((c) => c.title === "Delete me").id;
    const taskGeometry = await sidebarGeometry();
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    let settings = page.getByRole("dialog", { name: "Настройки", exact: true });
    await select(page, "Язык интерфейса", "English");
    await page.getByRole("dialog", { name: "Settings", exact: true }).waitFor();
    await select(page, "Interface language", "Русский");
    await settings
      .getByRole("button", { name: "Закрыть окно", exact: true })
      .click();
    await settings.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Миры", exact: true }).click();
    await page
      .locator(".world-empty")
      .getByRole("button", { name: "Создать мир" })
      .click();
    const prompt = page.getByRole("dialog", {
      name: "Новый мир",
      exact: true,
    });
    await prompt.getByRole("textbox").fill("Quick ideas");
    await prompt
      .getByRole("button", { name: "Сохранить", exact: true })
      .click();
    await page
      .locator(".board-nav-item.selected")
      .filter({ hasText: "Quick ideas" })
      .waitFor();
    assert.deepEqual(
      await sidebarGeometry(),
      taskGeometry,
      "sidebar controls align in both modes",
    );
    await page.getByRole("button", { name: "Настройки", exact: true }).click();
    settings = page.getByRole("dialog", { name: "Настройки", exact: true });
    await settings
      .getByRole("button", { name: "Закрыть окно", exact: true })
      .click();
    await settings.waitFor({ state: "hidden" });
    await page.getByRole("button", { name: "Задачи", exact: true }).click();
    console.log(
      "PASS: Settings RU/EN and matching sidebar geometry in Tasks/Worlds",
    );

    const first = page.getByRole("region", {
      name: "Колонка Нужно сделать",
      exact: true,
    });
    const second = page.getByRole("region", {
      name: "Колонка В процессе",
      exact: true,
    });
    const originalOrder = (await snapshot()).lists.map((list) => list.id);
    await startDrag(first.locator(".column-drag"), second);
    await expect(first).toHaveClass(/list-drag-source/);
    await page.screenshot({
      path: path.join(root, "work", "quick-fixes-list-drag.png"),
    });
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await settle();
    assert.deepEqual(
      (await snapshot()).lists.map((list) => list.id),
      originalOrder,
    );
    await expect(page.locator(".list-drag-source")).toHaveCount(0);
    const third = page.getByRole("region", {
      name: "Колонка Готово",
      exact: true,
    });
    await startDrag(
      third.locator(".column-drag"),
      first.locator(".column-drag"),
    );
    await page.mouse.up();
    await page.waitForTimeout(50); // sample the drop animation, not just its end
    await assertReadableColumns();
    await settle();
    assert.equal((await snapshot()).lists[0].id, originalOrder[2]);
    await assertReadableColumns();
    await startDrag(
      page.locator(`[data-card-id="${deletedId}"] .task-open`),
      second,
    );
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await settle();
    await assertReadableColumns();

    const tile = () => page.locator(`[data-card-id="${deletedId}"]`);
    const completion = () => tile().locator(".completion");
    const titleColor = await tile()
      .locator(".task-title")
      .evaluate((el) => getComputedStyle(el).color);
    await pauseCommand("card.update");
    await completion().click();
    await expect(completion()).toHaveAttribute("aria-busy", "true");
    await expect(completion()).toHaveAttribute("aria-pressed", "true");
    await expect(completion()).toHaveCSS("opacity", "1");
    await assertReadableColumns();
    assert.equal(
      (await snapshot()).cards.find((c) => c.id === deletedId).done,
      false,
    );
    await page.screenshot({
      path: path.join(root, "work", "card-completion-pending.png"),
    });
    await app.evaluate(() => globalThis.__releaseFeedback());
    await expect(completion()).toHaveAttribute("aria-busy", "false");
    assert.equal(
      (await snapshot()).cards.find((c) => c.id === deletedId).done,
      true,
    );
    await expect(tile().locator(".task-title")).toHaveCSS("color", titleColor);
    await pauseCommand("card.update", true);
    await completion().click();
    await expect(completion()).toHaveAttribute("aria-pressed", "false");
    await expect(completion()).toHaveCSS("opacity", "1");
    await app.evaluate(() => globalThis.__releaseFeedback());
    await expect(page.locator(".toast")).toContainText("Test feedback failure");
    await expect(completion()).toHaveAttribute("aria-busy", "false");
    await expect(completion()).toHaveAttribute("aria-pressed", "true");
    await completion().click();
    await expect(completion()).toHaveAttribute("aria-busy", "false");
    await expect(completion()).toHaveAttribute("aria-pressed", "false");

    await startDrag(
      tile().locator(".task-open"),
      second.locator(".column-cards"),
    );
    await expect(tile()).toHaveClass(/card-drag-source/);
    await expect(page.locator(".drag-preview .completion")).toHaveCSS(
      "opacity",
      "1",
    );
    await page.screenshot({
      path: path.join(root, "work", "card-drag-readable.png"),
    });
    await pauseCommand("card.move");
    await page.mouse.up();
    await page.locator('.board-canvas[aria-busy="true"]').waitFor();
    await page.waitForTimeout(50); // sample the actual drop, including a slow save
    await assertReadableColumns();
    await app.evaluate(() => globalThis.__releaseFeedback());
    await settle();
    assert.equal(
      (await snapshot()).cards.find((c) => c.id === deletedId).listId,
      initial.lists[1].id,
    );
    await assertReadableColumns();
    console.log(
      "PASS: readable cards/lists during drag/drop/cancel, delayed completion/move, error/retry and persisted order",
    );

    await page.locator(`[data-card-id="${deletedId}"] .task-open`).click();
    const card = page.getByRole("dialog", {
      name: "Карточка задачи",
      exact: true,
    });
    const confirmation = page.getByRole("dialog", {
      name: "Удалить карточку навсегда?",
      exact: true,
    });
    await card.getByRole("button", { name: "Удалить", exact: true }).click();
    await confirmation
      .getByRole("button", { name: "Отмена", exact: true })
      .click();
    assert((await snapshot()).cards.some((c) => c.id === deletedId));
    await expect(card).toBeVisible();
    await app.evaluate(({ ipcMain }) => {
      const original = ipcMain._invokeHandlers.get("workspace:mutate");
      ipcMain._invokeHandlers.set("workspace:mutate", (event, op, ...args) => {
        if (op === "card.delete") {
          ipcMain._invokeHandlers.set("workspace:mutate", original);
          throw new Error("Test deletion failure");
        }
        return original(event, op, ...args);
      });
    });
    await card.getByRole("button", { name: "Удалить", exact: true }).click();
    await confirmation
      .getByRole("button", { name: "Удалить навсегда", exact: true })
      .click();
    await expect(page.locator(".toast")).toContainText("Test deletion failure");
    await expect(card).toBeVisible();
    assert((await snapshot()).cards.some((c) => c.id === deletedId));
    await card.getByRole("button", { name: "Удалить", exact: true }).click();
    await confirmation
      .getByRole("button", { name: "Удалить навсегда", exact: true })
      .click();
    await card.waitFor({ state: "hidden" });
    await expect(page.locator(`[data-card-id="${deletedId}"]`)).toHaveCount(0);
    const final = await snapshot();
    assert(!final.cards.some((c) => c.id === deletedId));
    assert(final.cards.some((c) => c.title === "Keep me"));
    await app.close();
    app = null;
    await launch();
    await page.locator(".board-canvas").waitFor();
    assert.deepEqual((await snapshot()).cards, final.cards);
    assert.deepEqual((await snapshot()).lists, final.lists);
    assert.deepEqual(errors, [], "no renderer errors");
    console.log(
      "PASS: delete confirmation/cancellation, error recovery and persistence after restart",
    );
  } finally {
    if (app) await app.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
