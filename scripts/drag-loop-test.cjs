// A tall last card dragged up a list of cards of different heights crosses
// the gaps between cards. A gap used to mean "the list" (drop at the end), so
// the card jumped between the end and the card above on every frame until
// React stopped with "Maximum update depth exceeded" (a blank window). The
// gap now means the card below the pointer. Isolated data under work/.
const assert = require("node:assert/strict");
const path = require("node:path");
const { createSession, expect, root } = require("./helpers/tasks.cjs");

const s = createSession("drag-loop-test");

s.run("DRAG LOOP (tall card through gaps)", async () => {
  await s.launch();
  const { page } = s;
  // The shape of the list where it happened: short and tall cards, the
  // tallest (description and two labels) last.
  await page.evaluate(async () => {
    let state = await window.workspace.load();
    const board = state.boards.find((b) => b.title === "View tests");
    const done = state.lists.filter((l) => l.boardId === board.id)[2];
    for (const [title, color] of [
      ["UI", "sage"],
      ["Код", "blue"],
      ["Баг", "rose"],
    ])
      state = await window.workspace.mutate("label.create", {
        boardId: board.id,
        title,
        color,
      });
    const label = (title) => state.labels.find((l) => l.title === title).id;
    const description = JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Описание" }] },
      ],
    });
    const cards = [
      ["Доверстать настройки по мокапу", ["UI"], false],
      ["Проверить и поправить HUD Пасьянса", ["UI", "Баг"], true],
      ["Доверстать окно выбора режимов", ["UI"], false],
      ["Пересобрать главное меню со слайдером превью игр", ["UI"], true],
      ["Починить систему ТВ", ["Код", "Баг"], true],
    ];
    for (const [title, labels, withDescription] of cards) {
      state = await window.workspace.mutate("card.create", {
        listId: done.id,
        title,
      });
      const id = state.cards.find((c) => c.title === title).id;
      for (const name of labels)
        await window.workspace.mutate("card.label", {
          cardId: id,
          labelId: label(name),
          enabled: true,
        });
      if (withDescription)
        state = await window.workspace.mutate("card.update", {
          id,
          description,
        });
    }
  });
  // Tall enough that the whole list is visible without scrolling it.
  await page.setViewportSize({ width: 1400, height: 1100 });
  await page.reload();
  await page.locator(".board-canvas").waitFor();
  const state = await s.state();
  const id = (title) => state.cards.find((c) => c.title === title).id;
  const done = page.getByRole("region", {
    name: "Колонка Готово",
    exact: true,
  });
  const tile = page.locator(`[data-card-id="${id("Починить систему ТВ")}"]`);
  const first = page.locator(
    `[data-card-id="${id("Доверстать настройки по мокапу")}"]`,
  );

  // Slowly, so the pointer rests in every gap on the way up.
  const a = await tile.boundingBox(),
    b = await first.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + 12);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 15, a.y + 12, { steps: 4 });
  await expect(page.locator(".drag-preview")).toBeVisible();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.2, {
    steps: 25,
  });
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(300);
  // The recovery screen (PageErrorBoundary) replaces the board on a loop.
  if (await page.getByRole("alert").count())
    assert.fail(
      "render loop: " + (await page.locator(".page-error pre").textContent()),
    );
  await s.settleDrag();
  await expect(done).toBeVisible();
  const order = (await s.state()).cards
    .filter(
      (c) =>
        c.listId ===
        state.cards.find((x) => x.id === id("Починить систему ТВ")).listId,
    )
    .sort((x, y) => x.position - y.position)
    .map((c) => c.title);
  assert.equal(order[0], "Починить систему ТВ", order.join(", "));
  console.log("PASS: a tall card dragged up through gaps lands on top");
  await page.screenshot({ path: path.join(root, "work", "drag-loop.png") });
});
