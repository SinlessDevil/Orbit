// Tasks view acceptance, part 1: inline list creation, rename and cancel; a
// failed card save keeps the draft and a retry creates it once; quick edit and
// card dialog with nested Escape and focus return; drag cancel, a failed move
// and a cross-list drag. Part 2: tasks-view-keyboard-test.cjs. Real pointer
// and keyboard events, isolated data under work/.
const assert = require("node:assert/strict");
const { createSession, expect } = require("./helpers/tasks.cjs");

const s = createSession("tasks-view-test");
const state = () => s.state();

s.run("TASKS VIEW (inline lists, failed save, dialogs, drag)", async () => {
  await s.launch();
  const { page } = s;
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
  await s.failOnce("card.create", "Injected save failure");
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
  await s.drag(tile(), doing.locator(".column-cards"), true);
  assert.equal(
    (await state()).cards.find((c) => c.id === alpha).listId,
    todoId,
  );
  await s.failOnce("card.move", "Injected move failure", 150);
  await s.drag(tile(), doing.locator(".column-cards"));
  assert.equal(
    (await state()).cards.find((c) => c.id === alpha).listId,
    todoId,
  );
  assert.equal(await page.locator(`[data-card-id="${alpha}"]`).count(), 1);
  await s.drag(tile(), doing.locator(".column-cards"));
  await expect
    .poll(async () => (await state()).cards.find((c) => c.id === alpha).listId)
    .toBe(doingId);
  assert.equal(await page.locator(`[data-card-id="${alpha}"]`).count(), 1);
  console.log(
    "PASS: nested Escape, focus return, constrained menus, drag cancellation and cross-list projection",
  );
});
