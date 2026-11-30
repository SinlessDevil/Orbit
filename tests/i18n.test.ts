import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { TasksStore } from "../src/features/tasks/infrastructure/SqliteTasksStore";
import {
  english,
  translate,
  translateActivity,
  cardCount,
} from "../src/shared/i18n";
test("Обе локали сохраняются, старые данные не переименовываются", () => {
  const dir = path.resolve("work", "locale-test-" + randomUUID());
  let store = new TasksStore(dir);
  let state = store.apply("board.create", { title: "Личная доска" });
  const boardId = state.boards[0].id;
  assert.equal(state.settings.language, "ru");
  store.run("DELETE FROM settings WHERE key='language'");
  store.close();
  store = new TasksStore(dir);
  assert.equal(store.snapshot().settings.language, "ru");
  const oldNames = store.snapshot().lists.map((l) => l.title);
  store.apply("settings.update", { language: "en" });
  state = store.apply("board.create", { title: "English board" });
  assert.deepEqual(
    state.lists.filter((l) => l.boardId === boardId).map((l) => l.title),
    oldNames,
  );
  assert.deepEqual(
    state.lists.filter((l) => l.boardId !== boardId).map((l) => l.title),
    ["To do", "In progress", "Done"],
  );
  store.close();
  store = new TasksStore(dir);
  assert.equal(store.snapshot().settings.language, "en");
  assert.equal(store.snapshot().boards[0].title, "Личная доска");
  assert.throws(() => store.apply("settings.update", { language: "de" }));
  assert.equal(store.snapshot().settings.language, "en");
  store.close();
});
test("Системные сообщения и старые события переводятся без изменения пользовательского текста", () => {
  assert.equal(translate("en", "Моё рабочее место"), "My Workspace");
  assert.equal(translate("ru", "Моё рабочее место"), "Моё рабочее место");
  assert.equal(
    translate("en", "{0} неиспользуемых вложений", { "0": "2 MB" }),
    "2 MB of unused attachments",
  );
  assert.equal(
    translateActivity("en", "Добавлен чек-лист «Моя идея»"),
    "Added checklist “Моя идея”",
  );
  assert.equal(
    translateActivity("en", "Установлен срок: 2026-12-15"),
    "Due date set: 2026-12-15",
  );
  assert.equal(cardCount("en", 1), "1 card");
  assert.equal(cardCount("ru", 22), "22 карточки");
  for (const [source, value] of Object.entries(english)) {
    assert(value.trim(), "Missing translation: " + source);
    assert(
      !/[а-яё]/i.test(value),
      "Russian text in English translation: " + source,
    );
  }
});
