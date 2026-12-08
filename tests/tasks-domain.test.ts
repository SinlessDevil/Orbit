import test from "node:test";
import assert from "node:assert/strict";
import {
  dropIndex,
  moveInOrder,
  placeAt,
} from "../src/features/tasks/domain/ordering";
import {
  isTasksCommandName,
  parseTasksCommand,
} from "../src/features/tasks/contracts";

test("placeAt: вставка в начало, середину, за конец; без дублей", () => {
  assert.deepEqual(placeAt(["a", "b", "c"], "x", 0), ["x", "a", "b", "c"]);
  assert.deepEqual(placeAt(["a", "b", "c"], "x", 2), ["a", "b", "x", "c"]);
  assert.deepEqual(placeAt(["a", "b"], "x", 99), ["a", "b", "x"]);
  assert.deepEqual(placeAt(["a", "x", "b"], "x", 0), ["x", "a", "b"]);
  assert.deepEqual(placeAt([], "x", 3), ["x"]);
  assert.throws(() => placeAt(["a"], "x", -1));
  assert.throws(() => placeAt(["a"], "x", 1.5));
});

test("dropIndex + placeAt: вниз — после цели, вверх — перед целью, на колонку — в конец", () => {
  const list = ["a", "b", "c", "d"];
  const move = (dragged: string, over: string | null) =>
    placeAt(
      list.filter((id) => id !== dragged),
      dragged,
      dropIndex(list, dragged, over),
    );
  assert.deepEqual(move("a", "c"), ["b", "c", "a", "d"]);
  assert.deepEqual(move("d", "b"), ["a", "d", "b", "c"]);
  assert.deepEqual(move("b", null), ["a", "c", "d", "b"]);
  assert.deepEqual(move("b", "b"), list);
  // From another list: the dragged card is not in the target order.
  assert.equal(dropIndex(["a", "b"], "z", "b"), 1);
  assert.equal(dropIndex(["a", "b"], "z", null), 2);
});

test("Контракт команд: известные имена, валидация и значения по умолчанию", () => {
  assert(isTasksCommandName("card.move"));
  assert(!isTasksCommandName("card.updte"));
  assert(!isTasksCommandName("toString"));
  const id = "00000000-0000-4000-8000-000000000000";
  assert.equal(
    parseTasksCommand("card.copy", { id, listId: id }).asTemplate,
    false,
  );
  assert.throws(() =>
    parseTasksCommand("card.move", { id, listId: id, index: -1 }),
  );
  assert.throws(() => parseTasksCommand("board.create", { title: "   " }));
  assert.throws(() =>
    parseTasksCommand("label.create", {
      boardId: id,
      title: "x",
      color: "pink",
    }),
  );
});

test("moveInOrder: перетаскивание по отфильтрованной доске не сдвигает скрытые карточки", () => {
  // h1, h2, h3 are hidden by a label filter; a, b, c, x are visible.
  const order = { todo: ["a", "h1", "b", "h2", "c"], done: ["h3", "x"] };
  // Within a list: up lands before the card, down lands after it.
  assert.deepEqual(moveInOrder(order, "c", "todo", "b").todo, [
    "a",
    "h1",
    "c",
    "b",
    "h2",
  ]);
  assert.deepEqual(moveInOrder(order, "a", "todo", "b").todo, [
    "h1",
    "b",
    "a",
    "h2",
    "c",
  ]);
  // To another list: above or below the hovered card, or onto the list's end.
  const above = moveInOrder(order, "b", "done", "x");
  assert.deepEqual(above.todo, ["a", "h1", "h2", "c"]);
  assert.deepEqual(above.done, ["h3", "b", "x"]);
  assert.deepEqual(moveInOrder(order, "b", "done", "x", true).done, [
    "h3",
    "x",
    "b",
  ]);
  assert.deepEqual(moveInOrder(order, "a", "done", null).done, [
    "h3",
    "x",
    "a",
  ]);
  // No change keeps the same object; unknown cards and lists are ignored.
  assert.equal(moveInOrder(order, "c", "todo", null), order);
  assert.equal(moveInOrder(order, "b", "todo", "b"), order);
  assert.equal(moveInOrder(order, "zz", "todo", "a"), order);
  assert.equal(moveInOrder(order, "a", "gone", null), order);
});

test("visibleInOrder: порядок перетаскивания через фильтр по метке", async () => {
  const { visibleInOrder } =
    await import("../src/features/tasks/presentation/boardSelectors");
  const card = (id: string) =>
    ({ id, title: id, description: "", done: false }) as never;
  const data = {
    cards: ["a", "h", "b"].map(card),
    cardLabels: [
      { cardId: "a", labelId: "bug" },
      { cardId: "b", labelId: "bug" },
    ],
  } as never;
  const ids = (labelId: string) =>
    visibleInOrder(data, ["b", "h", "a"], {
      search: "",
      status: "all",
      labelId,
    }).map((c) => c.id);
  assert.deepEqual(ids("bug"), ["b", "a"]);
  assert.deepEqual(ids(""), ["b", "h", "a"]);
});

test("Фильтр доски: статус, метка и поиск по тексту описания", async () => {
  const { cardMatches } =
    await import("../src/features/tasks/presentation/boardSelectors");
  const doc = JSON.stringify({
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "Босс Дракон" }] },
    ],
  });
  const card = {
    id: "c1",
    title: "Бой",
    description: doc,
    done: false,
  } as never;
  const labels = [{ cardId: "c1", labelId: "L" }];
  const f = (search = "", status = "all", labelId = "") => ({
    search,
    status,
    labelId,
  });
  assert(cardMatches(card, f(), labels));
  assert(cardMatches(card, f("дракон"), labels));
  assert(!cardMatches(card, f("меню"), labels));
  assert(!cardMatches(card, f("", "done"), labels));
  assert(cardMatches(card, f("", "open"), labels));
  assert(cardMatches(card, f("", "all", "L"), labels));
  assert(!cardMatches(card, f("", "all", "X"), labels));
});

test("Журнал карточки и прогресс чек-листа", async () => {
  const { cardJournal, checklistProgress, cardLabels } =
    await import("../src/features/tasks/presentation/cardSelectors");
  const data = {
    comments: [
      { id: "n1", cardId: "c", text: "заметка", createdAt: "2026-01-02" },
    ],
    activity: [
      {
        id: "e1",
        cardId: "c",
        message: "Карточка создана",
        createdAt: "2026-01-01",
      },
      { id: "e2", cardId: "other", message: "x", createdAt: "2026-01-03" },
    ],
    items: [
      { id: "i1", checklistId: "k", done: true },
      { id: "i2", checklistId: "k", done: false },
      { id: "i3", checklistId: "k", done: false },
    ],
    labels: [{ id: "L", title: "Важно", color: "rose" }],
    cardLabels: [
      { cardId: "c", labelId: "L" },
      { cardId: "c", labelId: "gone" },
    ],
  } as never;
  assert.deepEqual(
    cardJournal(data, "c").map((e) => [e.id, e.kind]),
    [
      ["n1", "comment"],
      ["e1", "event"],
    ],
  );
  const p = checklistProgress(data, "k");
  assert.equal(p.done, 1);
  assert.equal(p.percent, 33);
  assert.equal(checklistProgress(data, "empty").percent, 0);
  assert.deepEqual(
    cardLabels(data, "c").map((l) => l.id),
    ["L"],
  );
});

test("События карточки: кодирование, старые записи и перевод", async () => {
  const { encodeCardEvent, decodeCardEvent } =
    await import("../src/features/tasks/domain/events");
  const { activityText } =
    await import("../src/features/tasks/presentation/activityText");
  const moved = encodeCardEvent({ type: "moved", list: "Готово «финал»" });
  assert.deepEqual(decodeCardEvent(moved), {
    type: "moved",
    list: "Готово «финал»",
  });
  // Names with quote characters survive (the legacy prefix parser could not do this).
  assert.equal(activityText("en", moved), "Moved to “Готово «финал»”");
  assert.equal(activityText("ru", moved), "Перемещено в «Готово «финал»»");
  // Malformed or unknown JSON and legacy text are not events.
  assert.equal(decodeCardEvent('{"v":1,"type":"moved"}'), null);
  assert.equal(decodeCardEvent('{"v":1,"type":"hack"}'), null);
  assert.equal(decodeCardEvent("Карточка создана"), null);
  assert.equal(activityText("en", "Карточка создана"), "Card created");
  // Due dates are formatted per language instead of raw ISO.
  const due = encodeCardEvent({ type: "dueSet", due: "2026-12-15" });
  assert.match(activityText("en", due), /^Due date set: December 15, 2026$/);
  assert.match(activityText("ru", due), /^Установлен срок: 15 декабря 2026/);
});

test("Сводка плитки карточки: обложка, прогресс, просрочка, индикаторы", async () => {
  const { cardSummary } =
    await import("../src/features/tasks/presentation/cardSelectors");
  const doc = (text: string) =>
    JSON.stringify({
      type: "doc",
      content: [
        { type: "paragraph", content: text ? [{ type: "text", text }] : [] },
      ],
    });
  const data = {
    attachments: [
      { id: "a1", cardId: "c", blobHash: "h", hasPreview: true },
      { id: "a2", cardId: "c", blobHash: "h2", hasPreview: false },
    ],
    checklists: [
      { id: "k", cardId: "c" },
      { id: "k2", cardId: "other" },
    ],
    items: [
      { id: "i1", checklistId: "k", done: true },
      { id: "i2", checklistId: "k", done: false },
      { id: "i3", checklistId: "k2", done: true },
    ],
    labels: [],
    cardLabels: [],
  } as never;
  const now = new Date("2026-12-10T12:00:00");
  const card = {
    id: "c",
    coverId: "a1",
    description: doc("Текст"),
    due: "2026-12-09",
  } as never;
  const s = cardSummary(data, card, now);
  assert.equal(s.cover?.id, "a1");
  assert.equal(s.attachmentCount, 2);
  assert.deepEqual([s.checklistDone, s.checklistTotal], [1, 2]);
  assert.equal(s.overdue, true);
  assert.equal(s.hasDescription, true);
  const empty = cardSummary(
    { ...(data as object), attachments: [], items: [] } as never,
    {
      id: "c",
      coverId: null,
      description: doc(""),
      due: "2026-12-10",
    } as never,
    now,
  );
  assert.equal(empty.overdue, false, "due today is not overdue");
  assert.equal(empty.hasDescription, false);
  assert.equal(empty.hasIndicators, true, "a due date alone is an indicator");
});
