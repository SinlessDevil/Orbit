// Tasks drag-and-drop while a board filter is on: cards move by pointer inside
// a list and to another list with a label filter, hidden cards keep their
// places, and lists still reorder. Isolated data under work/.
const assert = require("node:assert/strict");
const path = require("node:path");
const { select } = require("./helpers/select.cjs");
const { createSession, expect, root } = require("./helpers/tasks.cjs");

const s = createSession("filtered-drag-test");
const titles = (state, listId) =>
  state.cards
    .filter((c) => c.listId === listId && !c.archived && !c.isTemplate)
    .sort((a, b) => a.position - b.position)
    .map((c) => c.title);

s.run("FILTERED DRAG (label filter, hidden cards, lists)", async () => {
  await s.launch();
  const { page } = s;
  // Alpha, Beta, Gamma in "Нужно сделать"; Alpha and Gamma are bugs, Beta not.
  await page.evaluate(async () => {
    let state = await window.workspace.load();
    const board = state.boards.find((b) => b.title === "View tests");
    state = await window.workspace.mutate("label.create", {
      boardId: board.id,
      title: "Баг",
      color: "rose",
    });
    const label = state.labels.find((l) => l.title === "Баг");
    for (const title of ["Alpha", "Gamma"])
      await window.workspace.mutate("card.label", {
        cardId: state.cards.find((c) => c.title === title).id,
        labelId: label.id,
        enabled: true,
      });
  });
  await page.reload();
  await page.locator(".board-canvas").waitFor();
  const initial = await s.state();
  const [todo, doing] = initial.lists.map((l) => l.id);
  const card = (title) =>
    page.locator(
      `[data-card-id="${initial.cards.find((c) => c.title === title).id}"] .task-open`,
    );
  const column = (name) =>
    page.getByRole("region", { name: "Колонка " + name, exact: true });

  await select(page, "Фильтр по метке", "Баг");
  await expect(card("Beta")).toHaveCount(0);
  await expect(card("Gamma")).toBeVisible();

  // Up inside the list: Gamma before Alpha; the hidden Beta stays last.
  await s.drag(card("Gamma"), card("Alpha"));
  assert.deepEqual(titles(await s.state(), todo), ["Gamma", "Alpha", "Beta"]);
  await expect(column("Нужно сделать").locator(".task-title")).toHaveText([
    "Gamma",
    "Alpha",
  ]);
  console.log("PASS: reorder inside a list with a label filter");

  // To another list, dropped on its empty area.
  await s.drag(card("Alpha"), column("В процессе").locator(".column-cards"));
  const moved = await s.state();
  assert.deepEqual(titles(moved, todo), ["Gamma", "Beta"]);
  assert.deepEqual(titles(moved, doing), ["Alpha"]);
  console.log("PASS: move to another list with a label filter");

  // Lists still reorder while the filter is on.
  const lists = moved.lists.map((l) => l.id);
  await s.drag(
    column("Готово").locator(".column-drag"),
    column("Нужно сделать").locator(".column-drag"),
  );
  assert.equal((await s.state()).lists[0].id, lists[2]);
  console.log("PASS: list drag with a label filter");

  await select(page, "Фильтр по метке", "Все метки");
  await expect(column("Нужно сделать").locator(".task-title")).toHaveText([
    "Gamma",
    "Beta",
  ]);
  await page.screenshot({
    path: path.join(root, "work", "filtered-drag.png"),
  });
});
