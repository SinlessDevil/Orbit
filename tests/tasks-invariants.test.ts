import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { openTasks, type OpenTasks } from "./helpers/openTasks";
import { translate } from "../src/shared/i18n";

function fresh() {
  const dir = path.resolve("work", "invariants-" + randomUUID());
  const store = openTasks(dir);
  const s = store.apply("board.create", { title: "Доска" });
  return { dir, store, board: s.boards[0], lists: s.lists };
}

const activeOrder = (store: OpenTasks, listId: string) =>
  store
    .snapshot()
    .cards.filter((c) => c.listId === listId && !c.archived && !c.isTemplate)
    .map((c) => c.position);

test("Перенос пункта между чек-листами сохраняет содержимое и отклоняет чужую карточку", () => {
  const { store, lists, dir } = fresh();
  let s = store.apply("card.create", { listId: lists[0].id, title: "A" });
  const a = s.cards[0].id;
  s = store.apply("card.create", { listId: lists[0].id, title: "B" });
  const b = s.cards.find((c) => c.id !== a)!.id;
  store.apply("checklist.create", { cardId: a, title: "Source" });
  store.apply("checklist.create", { cardId: a, title: "Target" });
  s = store.apply("checklist.create", { cardId: b, title: "Foreign" });
  const source = s.checklists.find((c) => c.title === "Source")!.id;
  const target = s.checklists.find((c) => c.title === "Target")!.id;
  const foreign = s.checklists.find((c) => c.title === "Foreign")!.id;
  store.apply("item.create", { checklistId: source, title: "Keep" });
  s = store.apply("item.create", { checklistId: source, title: "Move" });
  const id = s.items.find((i) => i.title === "Move")!.id;
  store.apply("item.update", { id, done: true });
  store.apply("item.move", { id, checklistId: target, index: 0 });
  const before = store.snapshot();
  assert.equal(before.items.find((i) => i.id === id)!.checklistId, target);
  assert.equal(before.items.find((i) => i.id === id)!.done, true);
  assert.deepEqual(
    before.items.filter((i) => i.checklistId === source).map((i) => i.position),
    [0],
  );
  assert.throws(() =>
    store.apply("item.move", { id, checklistId: foreign, index: 0 }),
  );
  assert.deepEqual(store.snapshot(), before);
  store.close();
  const reopened = openTasks(dir);
  assert.deepEqual(reopened.snapshot().items, before.items);
  reopened.close();
});

test("Создание из шаблона с новым названием атомарно и не изменяет источник", () => {
  const { store, lists } = fresh();
  let s = store.apply("card.create", {
    listId: lists[0].id,
    title: "Template",
  });
  const id = s.cards[0].id;
  store.apply("card.update", { id, isTemplate: true, done: true });
  s = store.apply("card.copy", { id, listId: lists[1].id, title: "New task" });
  const copy = s.cards.find((c) => c.title === "New task")!;
  assert(copy && !copy.done && !copy.isTemplate);
  assert.equal(s.cards.find((c) => c.id === id)!.title, "Template");
  const before = store.snapshot();
  assert.throws(() =>
    store.apply("card.copy", { id, listId: lists[1].id, title: " " }),
  );
  assert.deepEqual(store.snapshot(), before);
  store.close();
});

test("Позиции карточек после перемещений непрерывны и переживают перезапуск", () => {
  const { dir, store, lists } = fresh();
  const [a, b] = lists;
  const ids: string[] = [];
  for (const title of ["1", "2", "3", "4"]) {
    const s = store.apply("card.create", { listId: a.id, title });
    ids.push(s.cards.find((c) => c.title === title)!.id);
  }
  store.apply("card.move", { id: ids[3], listId: a.id, index: 0 });
  store.apply("card.move", { id: ids[1], listId: b.id, index: 5 });
  store.apply("card.move", { id: ids[0], listId: a.id, index: 99 });
  assert.deepEqual(activeOrder(store, a.id), [0, 1, 2]);
  assert.deepEqual(activeOrder(store, b.id), [0]);
  const titles = () =>
    store
      .snapshot()
      .cards.filter((c) => c.listId === a.id)
      .map((c) => c.title);
  const before = titles();
  assert.deepEqual(before, ["4", "3", "1"]);
  store.close();
  const reopened = openTasks(dir);
  assert.deepEqual(
    reopened
      .snapshot()
      .cards.filter((c) => c.listId === a.id)
      .map((c) => c.title),
    before,
  );
  reopened.close();
});

test("Перенос в колонку «Готово» не отмечает задачу выполненной", () => {
  const { store, lists } = fresh();
  const done = lists[2];
  let s = store.apply("card.create", { listId: lists[0].id, title: "Задача" });
  const id = s.cards[0].id;
  s = store.apply("card.move", { id, listId: done.id, index: 0 });
  assert.equal(s.cards[0].done, false);
  store.close();
});

test("Ошибка команды откатывает транзакцию целиком", () => {
  const { store, lists } = fresh();
  let s = store.apply("card.create", { listId: lists[0].id, title: "Задача" });
  const card = s.cards[0];
  s = store.apply("board.create", { title: "Чужая" });
  const other = s.boards.find((b) => b.title === "Чужая")!;
  s = store.apply("label.create", {
    boardId: other.id,
    title: "Чужая метка",
    color: "sage",
  });
  const before = store.snapshot();
  assert.throws(() =>
    store.apply("card.label", {
      cardId: card.id,
      labelId: s.labels[0].id,
      enabled: true,
    }),
  );
  assert.deepEqual(store.snapshot(), before);
  store.close();
});

test("Удаление несуществующих объектов — ошибка, а не тихий успех", () => {
  const { store } = fresh();
  for (const op of [
    "card.delete",
    "item.delete",
    "label.delete",
    "comment.delete",
  ])
    assert.throws(() => store.apply(op, { id: randomUUID() }), /не найден/, op);
  store.close();
});

test("Карточку нельзя переместить в архивную колонку", () => {
  const { store, lists } = fresh();
  let s = store.apply("card.create", { listId: lists[0].id, title: "Задача" });
  const id = s.cards[0].id;
  store.apply("list.update", { id: lists[1].id, archived: true });
  assert.throws(() =>
    store.apply("card.move", { id, listId: lists[1].id, index: 0 }),
  );
  s = store.snapshot();
  assert.equal(s.cards[0].listId, lists[0].id);
  store.close();
});

test("Задача из шаблона: всё снято, метки копируются только в пределах доски", () => {
  const { store, board, lists } = fresh();
  let s = store.apply("card.create", { listId: lists[0].id, title: "Шаблон" });
  const source = s.cards[0];
  s = store.apply("checklist.create", { cardId: source.id, title: "Шаги" });
  s = store.apply("item.create", {
    checklistId: s.checklists[0].id,
    title: "Шаг",
  });
  store.apply("item.update", { id: s.items[0].id, done: true });
  store.apply("card.update", { id: source.id, done: true });
  s = store.apply("label.create", {
    boardId: board.id,
    title: "Метка",
    color: "sage",
  });
  store.apply("card.label", {
    cardId: source.id,
    labelId: s.labels[0].id,
    enabled: true,
  });
  s = store.apply("card.copy", { id: source.id, listId: lists[1].id });
  const copy = s.cards.find((c) => c.id !== source.id)!;
  assert.equal(copy.done, false);
  const copyItems = s.items.filter((i) =>
    s.checklists.some((c) => c.id === i.checklistId && c.cardId === copy.id),
  );
  assert.equal(copyItems.length, 1);
  assert(copyItems.every((i) => !i.done));
  assert.equal(s.cardLabels.filter((l) => l.cardId === copy.id).length, 1);

  s = store.apply("board.create", { title: "Другая" });
  const foreign = s.lists.find((l) => l.boardId !== board.id)!;
  s = store.apply("card.copy", { id: source.id, listId: foreign.id });
  const foreignCopy = s.cards.find((c) => c.listId === foreign.id)!;
  assert.equal(
    s.cardLabels.filter((l) => l.cardId === foreignCopy.id).length,
    0,
  );
  store.close();
});

test("Обложка — только изображение этой же карточки", () => {
  const { store, lists } = fresh();
  let s = store.apply("card.create", { listId: lists[0].id, title: "A" });
  s = store.apply("card.create", { listId: lists[0].id, title: "B" });
  const [a, b] = s.cards;
  store.addAttachment(
    a.id,
    "b".repeat(64),
    "doc.pdf",
    5,
    "application/pdf",
    false,
  );
  store.addAttachment(b.id, "c".repeat(64), "img.png", 5, "image/png", true);
  s = store.snapshot();
  const pdf = s.attachments.find((x) => x.cardId === a.id)!;
  const foreignImage = s.attachments.find((x) => x.cardId === b.id)!;
  assert.throws(() =>
    store.apply("attachment.cover", { cardId: a.id, attachmentId: pdf.id }),
  );
  assert.throws(() =>
    store.apply("attachment.cover", {
      cardId: a.id,
      attachmentId: foreignImage.id,
    }),
  );
  store.close();
});

test("У каждой ошибки Tasks есть английский перевод", () => {
  const source = fs.readFileSync(
    path.resolve("src/features/tasks/application/TasksService.ts"),
    "utf8",
  );
  const messages = [...source.matchAll(/new Error\(\s*"([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert(messages.length > 0);
  const missing = messages.filter((m) => translate("en", m) === m);
  assert.deepEqual(missing, []);
});

test("История пишет структурные события; повторное переименование за минуту не дублируется", async () => {
  const { decodeCardEvent } =
    await import("../src/features/tasks/domain/events");
  const { store, lists } = fresh();
  let s = store.apply("card.create", { listId: lists[0].id, title: "A" });
  const id = s.cards[0].id;
  store.apply("card.update", { id, title: "B" });
  store.apply("card.update", { id, title: "C" });
  s = store.apply("card.move", { id, listId: lists[1].id, index: 0 });
  const types = s.activity
    .filter((a) => a.cardId === id)
    .map((a) => decodeCardEvent(a.message)?.type)
    .sort();
  assert.deepEqual(types, ["created", "moved", "renamed"]);
  store.close();
});

for (const archived of [false, true]) {
  test(`Deleting an ${archived ? "archived" : "active"} card removes only its owned data and survives reopening`, () => {
    const { dir, store, board, lists } = fresh();
    let s = store.apply("card.create", {
      listId: lists[0].id,
      title: "Before",
    });
    const beforeId = s.cards[0].id;
    s = store.apply("card.create", { listId: lists[0].id, title: "Delete me" });
    const targetId = s.cards.find((c) => c.title === "Delete me")!.id;
    s = store.apply("card.create", { listId: lists[0].id, title: "Keep me" });
    const keepId = s.cards.find((c) => c.title === "Keep me")!.id;
    const hash = "d".repeat(64);
    for (const id of [targetId, keepId]) {
      store.addAttachment(id, hash, "shared.png", 123, "image/png", true);
      store.apply("comment.add", { cardId: id, text: "Note" });
    }
    s = store.apply("checklist.create", { cardId: targetId, title: "Steps" });
    const checkId = s.checklists.find((c) => c.cardId === targetId)!.id;
    store.apply("item.create", { checklistId: checkId, title: "Step" });
    s = store.apply("label.create", {
      boardId: board.id,
      title: "Keep label",
      color: "sage",
    });
    const labelId = s.labels[0].id;
    for (const cardId of [targetId, keepId])
      store.apply("card.label", { cardId, labelId, enabled: true });
    s = store.apply("card.copy", {
      id: targetId,
      listId: lists[0].id,
      asTemplate: true,
    });
    const templateId = s.cards.find((c) => c.isTemplate)!.id;
    store.apply("card.update", { id: targetId, archived });
    const before = store.snapshot();
    const after = store.apply("card.delete", { id: targetId });
    assert(!after.cards.some((c) => c.id === targetId));
    assert(!after.checklists.some((c) => c.id === checkId));
    assert(!after.items.some((i) => i.checklistId === checkId));
    for (const rows of [
      after.comments,
      after.activity,
      after.attachments,
      after.cardLabels,
    ])
      assert(rows.every((row) => row.cardId !== targetId));
    for (const id of [keepId, templateId]) {
      assert(
        after.attachments.some((a) => a.cardId === id && a.blobHash === hash),
      );
      assert(
        after.cardLabels.some((l) => l.cardId === id && l.labelId === labelId),
      );
    }
    assert.deepEqual(after.labels, before.labels);
    assert.deepEqual(after.boards, before.boards);
    assert.deepEqual(
      after.comments.filter((c) => c.cardId === keepId),
      before.comments.filter((c) => c.cardId === keepId),
    );
    assert.equal(
      store.db
        .prepare("SELECT count(*) AS n FROM blobs WHERE hash=?")
        .get(hash)!.n,
      1,
    );
    assert.deepEqual(
      after.cards.filter((c) => !c.isTemplate).map((c) => c.id),
      [beforeId, keepId],
    );
    if (!archived)
      assert.deepEqual(
        after.cards.filter((c) => !c.isTemplate).map((c) => c.position),
        [0, 1],
      );
    store.close();
    const reopened = openTasks(dir);
    assert.deepEqual(reopened.snapshot(), after);
    reopened.close();
  });
}

test("Ширина левой колонки: по умолчанию 272, хранится после перезапуска, вне диапазона отклоняется", () => {
  const { dir, store } = fresh();
  assert.equal(store.snapshot().settings.sidebarWidth, 272);
  for (const sidebarWidth of [199, 421, 250.5])
    assert.throws(() => store.apply("settings.update", { sidebarWidth }));
  assert.equal(store.snapshot().settings.sidebarWidth, 272);
  store.apply("settings.update", { sidebarWidth: 320 });
  store.close();
  const reopened = openTasks(dir);
  assert.equal(reopened.snapshot().settings.sidebarWidth, 320);
  assert.equal(reopened.snapshot().settings.showWelcome, true);
  reopened.close();
});

test("Пакет команд атомарен: ошибка в середине не оставляет ничего, id созданного возвращается первым", () => {
  const { store, lists } = fresh();
  const before = store.snapshot();
  assert.throws(() =>
    store.service.batch((run) => {
      run("card.create", { listId: lists[0].id, title: "Первая" });
      run("card.create", { listId: lists[0].id, title: "" });
    }),
  );
  assert.deepEqual(store.snapshot().cards, before.cards);
  const ids = store.service.batch((run) =>
    run("card.create", { listId: lists[0].id, title: "Есть" }),
  );
  assert.equal(
    store.snapshot().cards.find((c) => c.id === ids[0])?.title,
    "Есть",
  );
  store.close();
});
