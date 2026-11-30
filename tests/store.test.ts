import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { openTasks } from "./helpers/openTasks";
const folder = path.resolve("work", "store-test-" + randomUUID());
const store = openTasks(folder);
test("Доски, порядок, полный цикл карточки, шаблон и сохранение после перезапуска", () => {
  let s = store.snapshot();
  assert.equal(s.boards.length, 0);
  s = store.apply("board.create", { title: "Моя игра" });
  const board = s.boards[0];
  assert.deepEqual(
    s.lists.map((l) => l.title),
    ["Нужно сделать", "В процессе", "Готово"],
  );
  const [todo, doing, done] = s.lists;
  store.apply("board.update", { id: board.id, favorite: true });
  store.apply("list.create", { boardId: board.id, title: "Идеи" });
  s = store.apply("list.move", { id: done.id, index: 0 });
  assert.equal(s.lists[0].id, done.id);
  s = store.apply("card.create", {
    listId: todo.id,
    title: "Сделать прототип",
  });
  const card = s.cards[0];
  const description = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "Сохранённое описание",
            marks: [{ type: "bold" }],
          },
        ],
      },
    ],
  });
  store.apply("card.update", {
    id: card.id,
    description,
    done: true,
    due: "2026-12-15",
  });
  s = store.apply("checklist.create", { cardId: card.id, title: "Шаги" });
  const checklist = s.checklists[0];
  store.apply("item.create", {
    checklistId: checklist.id,
    title: "Первый шаг",
  });
  s = store.apply("item.create", {
    checklistId: checklist.id,
    title: "Второй шаг",
  });
  store.apply("item.update", { id: s.items[0].id, done: true });
  s = store.apply("item.move", { id: s.items[1].id, index: 0 });
  assert.equal(s.items[0].title, "Второй шаг");
  s = store.apply("label.create", {
    boardId: board.id,
    title: "Важно",
    color: "rose",
  });
  store.apply("card.label", {
    cardId: card.id,
    labelId: s.labels[0].id,
    enabled: true,
  });
  store.addAttachment(
    card.id,
    "a".repeat(64),
    "картинка.png",
    10,
    "image/png",
    true,
  );
  store.addAttachment(
    card.id,
    "a".repeat(64),
    "копия.png",
    10,
    "image/png",
    true,
  );
  s = store.apply("comment.add", { cardId: card.id, text: "Моя запись" });
  assert.equal(s.attachments.length, 1);
  s = store.apply("card.copy", {
    id: card.id,
    listId: todo.id,
    asTemplate: true,
  });
  const template = s.cards.find((c) => c.isTemplate)!;
  assert.equal(template.description, description);
  assert.equal(template.done, false);
  assert.equal(template.due, null);
  assert(
    s.items
      .filter((i) =>
        s.checklists.some(
          (c) => c.id === i.checklistId && c.cardId === template.id,
        ),
      )
      .every((i) => !i.done),
  );
  assert.equal(s.attachments.length, 2);
  assert.equal(store.db.prepare("SELECT * FROM blobs").all().length, 1);
  assert(template.coverId && template.coverId !== card.coverId);
  s = store.apply("card.copy", {
    id: template.id,
    listId: doing.id,
    asTemplate: false,
  });
  const copy = s.cards.find((c) => c.id !== card.id && !c.isTemplate)!;
  assert.equal(copy.listId, doing.id);
  assert.equal(copy.description, description);
  store.apply("card.move", { id: card.id, listId: done.id, index: 0 });
  s = store.apply("card.update", { id: card.id, archived: true });
  assert.equal(s.cards.find((c) => c.id === card.id)!.archived, true);
  assert.equal(
    store.db
      .prepare(
        "SELECT 1 FROM blobs b WHERE NOT EXISTS(SELECT 1 FROM attachments a WHERE a.blobHash=b.hash)",
      )
      .all().length,
    0,
  );
  store.close();
  const reopened = openTasks(folder);
  s = reopened.snapshot();
  assert.equal(s.boards[0].favorite, true);
  assert.equal(s.cards.find((c) => c.id === card.id)!.description, description);
  assert.equal(s.comments[0].text, "Моя запись");
  assert.equal(s.items.length, 6);
  assert.equal(s.attachments.length, 3);
  reopened.close();
});
test("Валидация не позволяет сломать данные или подставить исполняемую ссылку", () => {
  const db = openTasks(path.resolve("work", "validation-" + randomUUID()));
  let s = db.apply("board.create", { title: "Проверка" });
  s = db.apply("card.create", { listId: s.lists[0].id, title: "Задача" });
  const id = s.cards[0].id;
  assert.throws(() =>
    db.apply("card.update", { id, title: "", unexpected: "field" }),
  );
  assert.throws(() => db.apply("card.update", { id, due: "2026-02-31" }));
  assert.throws(() =>
    db.apply("card.update", {
      id,
      description: JSON.stringify({
        type: "doc",
        content: [
          {
            type: "text",
            text: "x",
            marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
          },
        ],
      }),
    }),
  );
  assert.throws(() =>
    db.apply("card.move", { id, listId: randomUUID(), index: 0 }),
  );
  assert.equal(db.snapshot().cards[0].listId, s.lists[0].id);
  assert.throws(() => db.apply("card.delete", { id }));
  assert.equal(db.snapshot().cards.length, 1);
  db.apply("card.update", { id, archived: true });
  db.apply("card.delete", { id });
  assert.equal(db.snapshot().cards.length, 0);
  db.close();
});
test("Перенос между досками снимает чужие метки и сохраняет содержимое", () => {
  const db = openTasks(path.resolve("work", "move-" + randomUUID()));
  let s = db.apply("board.create", { title: "Одна" });
  const b1 = s.boards[0],
    list = s.lists[0];
  s = db.apply("card.create", { listId: list.id, title: "С контекстом" });
  const c = s.cards[0];
  s = db.apply("label.create", {
    boardId: b1.id,
    title: "Метка",
    color: "sage",
  });
  db.apply("card.label", {
    cardId: c.id,
    labelId: s.labels[0].id,
    enabled: true,
  });
  s = db.apply("board.create", { title: "Другая" });
  const b2 = s.boards.find((b) => b.id !== b1.id)!;
  s = db.apply("card.move", {
    id: c.id,
    listId: s.lists.find((l) => l.boardId === b2.id)!.id,
    index: 0,
  });
  assert.equal(s.cardLabels.length, 0);
  assert.equal(s.cards[0].title, "С контекстом");
  db.close();
});
