// Tasks view acceptance, part 2: filters and collapsed lists, keyboard quick
// edit, move and archive, archive search and restore, keyboard drag, long-list
// and board autoscroll, reduced motion and the narrow card layout, moving a
// checklist item by pointer, per-board scroll restoration. Part 1:
// tasks-view-test.cjs. Isolated data under work/.
const assert = require("node:assert/strict");
const path = require("node:path");
const { createSession, expect, root } = require("./helpers/tasks.cjs");

const s = createSession("tasks-view-keyboard-test");
const state = () => s.state();

s.run(
  "TASKS VIEW KEYBOARD (filters, keyboard, archive, autoscroll, layout, checklists)",
  async () => {
    await s.launch();
    const { page } = s;
    const initial = await state(),
      todoId = initial.lists[0].id,
      doingId = initial.lists[1].id;
    const alpha = initial.cards.find((c) => c.title === "Alpha").id;
    // Where part 1 leaves the card: Alpha in "Doing".
    await page.evaluate(
      ([id, listId]) =>
        window.workspace.mutate("card.move", { id, listId, index: 0 }),
      [alpha, doingId],
    );
    await page.reload();
    const tile = () => page.locator(`[data-card-id="${alpha}"]`);
    await tile().waitFor();
    const doing = page.getByRole("region", {
      name: "Колонка В процессе",
      exact: true,
    });
    const quick = page.getByRole("dialog", {
      name: "Быстрое редактирование",
      exact: true,
    });
    const card = page.getByRole("dialog", {
      name: "Карточка задачи",
      exact: true,
    });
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
    // Columns slide in on load; measure where they settle, not mid-animation,
    // or the pointer ends below the list.
    await page
      .locator(".board-canvas")
      .evaluate((el) =>
        Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
      );
    const a = await tile().boundingBox(),
      area = await doing.locator(".column-cards").boundingBox();
    await page.mouse.move(a.x + 50, a.y + 15);
    await page.mouse.down();
    await page.mouse.move(a.x + 65, a.y + 15, { steps: 4 });
    await page.mouse.move(area.x + 70, area.y + area.height - 5, { steps: 24 });
    // A still pointer near the bottom keeps scrolling to the end of the list,
    // also while the gaps between cards pass under it.
    await expect
      .poll(() =>
        doing
          .locator(".column-cards")
          .evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop),
      )
      .toBeLessThan(2);
    await page.screenshot({
      path: path.join(root, "work", "tasks-view-drag.png"),
    });
    await page.mouse.move(1395, 400, { steps: 12 });
    await expect
      .poll(() => page.locator(".board-canvas").evaluate((e) => e.scrollLeft))
      .toBeGreaterThan(10);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await s.settleDrag();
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
  },
);
