// View acceptance: real pointer/keyboard events, command failures and isolated data.
const { _electron: electron, expect } = require("playwright/test");
const assert = require("node:assert/strict");
const path = require("node:path");
const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "work", "tasks-view-" + Date.now());
let app, page;
async function state() {
  return page.evaluate(() => window.workspace.load());
}
async function drag(source, target, cancel = false) {
  const a = await source.boundingBox(),
    b = await target.boundingBox();
  assert(a && b);
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 12, a.y + a.height / 2, {
    steps: 4,
  });
  await expect(page.locator(".drag-preview")).toBeVisible();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 20 });
  if (cancel) await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(page.locator(".drag-preview")).toHaveCount(0);
  await settleDrag();
}
// dnd-kit swallows clicks for 50 ms after a drop or cancel (so releasing the mouse
// does not open a card). Users never click that fast; tests must wait it out.
async function settleDrag() {
  await page.locator('.board-canvas[aria-busy="false"]').waitFor();
  await page.waitForTimeout(120);
}
(async () => {
  try {
    app = await electron.launch({
      executablePath: process.env.ROOM_TEST_EXE || require("electron"),
      args: process.env.ROOM_TEST_EXE ? [] : [root],
      cwd: root,
      env: { ...process.env, MYWORKSPACE_DATA_DIR: dataDir },
    });
    page = await app.firstWindow();
    page.setDefaultTimeout(10000);
    await page.setViewportSize({ width: 1400, height: 860 });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.waitForSelector(".welcome-start");
    await page.evaluate(async () => {
      let s = await window.workspace.mutate("board.create", {
        title: "View tests",
      });
      const list = s.lists[0];
      for (const title of ["Alpha", "Beta", "Gamma"])
        s = await window.workspace.mutate("card.create", {
          listId: list.id,
          title,
        });
      await window.workspace.mutate("settings.update", { showWelcome: false });
    });
    await page.reload();
    await page.locator(".board-canvas").waitFor();
    const initial = await state(),
      todoId = initial.lists[0].id,
      doingId = initial.lists[1].id;
    const alpha = initial.cards.find((c) => c.title === "Alpha").id;
    const tile = () => page.locator(`[data-card-id="${alpha}"]`);
    const doing = page.getByRole("region", {
      name: "Колонка В процессе",
      exact: true,
    });
    await page
      .getByRole("button", { name: "Добавить колонку", exact: true })
      .click();
    await page.locator(".new-list input").fill("Draft");
    await page.locator(".new-list input").press("Escape");
    assert.equal((await state()).lists.length, 3);
    await page
      .getByRole("button", { name: "Добавить колонку", exact: true })
      .click();
    await page.locator(".new-list input").fill("Inline");
    await page.locator(".new-list input").press("Enter");
    const inline = page.getByRole("region", {
      name: "Колонка Inline",
      exact: true,
    });
    await inline.waitFor();
    await page.locator(".new-list input").press("Escape");
    await inline.locator(".column-name").click();
    await inline.locator(".inline-title input").fill("Cancelled");
    await inline.locator(".inline-title input").press("Escape");
    await expect(inline.locator(".column-name")).toHaveText("Inline");
    await inline.locator(".column-name").click();
    await inline.locator(".inline-title input").fill("Renamed");
    await inline.locator(".inline-title input").press("Enter");
    await page
      .getByRole("region", { name: "Колонка Renamed", exact: true })
      .waitFor();
    // Inject a single failed command at the test main-process boundary, never production code.
    await app.evaluate(({ ipcMain }) => {
      const original = ipcMain._invokeHandlers.get("workspace:mutate");
      ipcMain._invokeHandlers.set(
        "workspace:mutate",
        async (event, op, payload) => {
          if (op === "card.create") {
            ipcMain._invokeHandlers.set("workspace:mutate", original);
            throw new Error("Injected save failure");
          }
          return original(event, op, payload);
        },
      );
    });
    await doing
      .getByRole("button", { name: "Добавить карточку", exact: true })
      .click();
    await doing.locator("textarea").fill("Draft survives");
    await doing.locator("textarea").press("Enter");
    await expect(doing.getByRole("alert")).toBeVisible();
    await expect(doing.locator("textarea")).toHaveValue("Draft survives");
    await doing.locator("textarea").press("Enter");
    await expect(doing.locator("textarea")).toHaveValue("");
    assert.equal(
      (await state()).cards.filter((c) => c.title === "Draft survives").length,
      1,
    );
    await doing.getByRole("button", { name: "Отменить добавление" }).click();
    console.log(
      "PASS: inline creation/rename/cancel; failed save preserves draft and retry creates once",
    );
    await tile()
      .getByRole("button", {
        name: "Редактировать карточку Alpha",
        exact: true,
      })
      .click();
    const quick = page.getByRole("dialog", {
      name: "Быстрое редактирование",
      exact: true,
    });
    await quick.waitFor();
    await quick.locator("summary").click();
    await expect(quick.locator(".label-panel")).toBeVisible();
    const bounds = await quick.locator(".label-panel").boundingBox();
    assert(
      bounds.x >= 0 &&
        bounds.x + bounds.width <=
          ((await page.viewportSize()) || { width: 1400 }).width,
    );
    await page.keyboard.press("Escape");
    await expect(quick.locator(".label-panel")).toHaveCount(0);
    await expect(quick).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(quick).toHaveCount(0);
    await expect(tile().locator(".card-quick-edit")).toBeFocused();
    await tile().click();
    const card = page.getByRole("dialog", {
      name: "Карточка задачи",
      exact: true,
    });
    await card.waitFor();
    await card.locator("summary").click();
    await page.keyboard.press("Escape");
    await expect(card).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await expect
      .poll(() => tile().evaluate((el) => el.contains(document.activeElement)))
      .toBe(true);
    await drag(tile(), doing.locator(".column-cards"), true);
    assert.equal(
      (await state()).cards.find((c) => c.id === alpha).listId,
      todoId,
    );
    await app.evaluate(({ ipcMain }) => {
      const original = ipcMain._invokeHandlers.get("workspace:mutate");
      ipcMain._invokeHandlers.set(
        "workspace:mutate",
        async (event, op, payload) => {
          if (op === "card.move") {
            ipcMain._invokeHandlers.set("workspace:mutate", original);
            await new Promise((resolve) => setTimeout(resolve, 150));
            throw new Error("Injected move failure");
          }
          return original(event, op, payload);
        },
      );
    });
    await drag(tile(), doing.locator(".column-cards"));
    assert.equal(
      (await state()).cards.find((c) => c.id === alpha).listId,
      todoId,
    );
    assert.equal(await page.locator(`[data-card-id="${alpha}"]`).count(), 1);
    await drag(tile(), doing.locator(".column-cards"));
    await expect
      .poll(
        async () => (await state()).cards.find((c) => c.id === alpha).listId,
      )
      .toBe(doingId);
    assert.equal(await page.locator(`[data-card-id="${alpha}"]`).count(), 1);
    console.log(
      "PASS: nested Escape, focus return, constrained menus, drag cancellation and cross-list projection",
    );
    await page.locator(".board-filterbar input").fill("No match");
    await expect(
      page.getByText("Карточки скрыты фильтром").first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Сбросить фильтры", exact: true })
      .click();
    await doing
      .getByRole("button", { name: "Свернуть колонку", exact: true })
      .click();
    await expect(doing.locator(".column-cards")).toBeHidden();
    await doing
      .getByRole("button", { name: "Развернуть колонку", exact: true })
      .click();
    await expect(doing.locator(".column-cards")).toBeVisible();
    await tile().focus();
    await page.keyboard.press("e");
    await quick.waitFor();
    await quick
      .getByRole("combobox", { name: "Колонка", exact: true })
      .selectOption(todoId);
    await quick
      .getByRole("button", { name: "Переместить", exact: true })
      .click();
    await expect
      .poll(
        async () => (await state()).cards.find((c) => c.id === alpha).listId,
      )
      .toBe(todoId);
    await tile().focus();
    await page.keyboard.press("c");
    await expect
      .poll(
        async () => (await state()).cards.find((c) => c.id === alpha).archived,
      )
      .toBe(true);
    await page.getByRole("button", { name: "Архив", exact: true }).click();
    const archive = page.getByRole("dialog", { name: "Архив", exact: true });
    await archive
      .getByRole("textbox", { name: "Поиск в архиве" })
      .fill("missing");
    await expect(
      archive.getByText("Ничего не найдено", { exact: true }),
    ).toBeVisible();
    await archive
      .getByRole("textbox", { name: "Поиск в архиве" })
      .fill("Alpha");
    await archive
      .getByRole("button", { name: "Восстановить Alpha", exact: true })
      .click();
    await page.keyboard.press("Escape");
    await expect(archive).toHaveCount(0);
    await tile().focus();
    await page.keyboard.press("Space");
    await expect(page.locator(".drag-preview")).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await expect(page.locator(".drag-preview")).toHaveCount(0);
    await expect
      .poll(
        async () => (await state()).cards.find((c) => c.id === alpha).position,
      )
      .toBe(1);
    await page.evaluate(async (doingId) => {
      for (let i = 0; i < 30; i++)
        await window.workspace.mutate("card.create", {
          listId: doingId,
          title: "Long task " + i,
        });
    }, doingId);
    await page.reload();
    await tile().waitFor();
    const a = await tile().boundingBox(),
      area = await doing.locator(".column-cards").boundingBox();
    await page.mouse.move(a.x + 50, a.y + 15);
    await page.mouse.down();
    await page.mouse.move(a.x + 65, a.y + 15, { steps: 4 });
    await page.mouse.move(area.x + 70, area.y + area.height - 5, { steps: 24 });
    await expect
      .poll(() => doing.locator(".column-cards").evaluate((e) => e.scrollTop))
      .toBeGreaterThan(10);
    await page.screenshot({
      path: path.join(root, "work", "tasks-view-drag.png"),
    });
    await page.mouse.move(1395, 400, { steps: 12 });
    await expect
      .poll(() => page.locator(".board-canvas").evaluate((e) => e.scrollLeft))
      .toBeGreaterThan(10);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await settleDrag();
    assert.equal(
      (await state()).cards.find((c) => c.id === alpha).listId,
      todoId,
    );
    await page.locator(".board-canvas").evaluate((e) => {
      e.scrollLeft = 0;
    });
    console.log(
      "PASS: keyboard drag/drop, long-list vertical and board horizontal autoscroll, Escape after scrolling",
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    await tile().click();
    await card.waitFor();
    assert.equal(
      await card.evaluate((el) => getComputedStyle(el).animationName),
      "none",
    );
    await page.setViewportSize({ width: 740, height: 720 });
    assert.equal(
      await card
        .locator(".card-dialog-columns")
        .evaluate((el) => getComputedStyle(el).display),
      "block",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS: filters, collapse, keyboard quick edit/move/archive, archive search/restore, narrow layout and reduced motion",
    );
    await page.setViewportSize({ width: 1400, height: 860 });
    const checks = await page.evaluate(async (alpha) => {
      await window.workspace.mutate("checklist.create", {
        cardId: alpha,
        title: "Drag source",
      });
      let s = await window.workspace.mutate("checklist.create", {
        cardId: alpha,
        title: "Drag target",
      });
      const a = s.checklists.find((c) => c.title === "Drag source"),
        b = s.checklists.find((c) => c.title === "Drag target");
      s = await window.workspace.mutate("item.create", {
        checklistId: a.id,
        title: "Drag item",
      });
      return {
        source: a.id,
        target: b.id,
        item: s.items.find((i) => i.title === "Drag item").id,
      };
    }, alpha);
    await page.reload();
    await tile()
      .getByRole("button", { name: "Открыть карточку Alpha", exact: true })
      .click();
    await card.waitFor();
    const itemHandle = card.getByRole("button", {
      name: "Переместить пункт Drag item",
      exact: true,
    });
    const dropItems = card.locator(
      `[data-checklist-id="${checks.target}"] .checklist-items`,
    );
    await itemHandle.scrollIntoViewIfNeeded();
    await dropItems.scrollIntoViewIfNeeded();
    const from = await itemHandle.boundingBox(),
      to = await dropItems.boundingBox();
    await page.mouse.move(from.x + 7, from.y + 10);
    await page.mouse.down();
    await page.mouse.move(from.x + 17, from.y + 10, { steps: 4 });
    await page.mouse.move(to.x + 40, to.y + 15, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(120); // dnd-kit click guard after a drop, see settleDrag
    await expect
      .poll(
        async () =>
          (await state()).items.find((i) => i.id === checks.item).checklistId,
      )
      .toBe(checks.target);
    await page.keyboard.press("Escape");
    await expect(card).toHaveCount(0);
    await page.locator(".board-canvas").evaluate((e) => {
      e.scrollLeft = 25;
    });
    await page
      .getByRole("button", { name: "Новая доска", exact: true })
      .click();
    const boardPrompt = page.getByRole("dialog", {
      name: "Новая доска",
      exact: true,
    });
    await boardPrompt.getByRole("textbox").fill("Other board");
    await boardPrompt
      .getByRole("button", { name: "Сохранить", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Other board", exact: true })
      .waitFor();
    await page
      .getByRole("navigation", { name: "Доски", exact: true })
      .getByRole("button", { name: "View tests", exact: true })
      .click();
    await expect
      .poll(() => page.locator(".board-canvas").evaluate((e) => e.scrollLeft))
      .toBe(25);
    console.log(
      "PASS: pointer transfer between checklists and per-board scroll restoration",
    );
    await page.screenshot({
      path: path.join(root, "work", "tasks-view-acceptance.png"),
    });
  } finally {
    if (app) await app.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
