// Markdown and document trees from agents, imports and the database: every
// input ends, and depth is not limited by the call stack (no recursion).
import test from "node:test";
import assert from "node:assert/strict";
import { markdownToDocument } from "../src/platform/text/markdownToDocument";
import { documentToMarkdown } from "../src/platform/text/markdown";
import { documentText, richDocument } from "../src/platform/text/document";
import { markdownToNote } from "../src/features/notes/domain/markdownImport";
import {
  checklistProgress,
  plainTextOf,
} from "../src/features/notes/domain/document";
import { worldDocument } from "../src/features/worlds/presentation/worldDocument";
import type { IdeaNode } from "../src/features/worlds/contracts";

type Node = { type: string; text?: string; content?: Node[] };
const doc = (value: string) => JSON.parse(value) as Node;
const DEEP = 20000;

test("Markdown от агента: «[ ]» без чек-листов остаётся текстом, а не зацикливает разбор", () => {
  // These never returned: the list parser consumed no line and started again.
  const card = doc(markdownToDocument("Шаги:\n- [ ] один\n- [x] два"));
  assert.equal(card.content![1].type, "bulletList");
  assert.equal(
    documentText(JSON.stringify(card.content![1])).trim(),
    "[ ] один   [x] два",
  );
  const numbered = doc(markdownToDocument("1. [ ] один", { tasks: true }));
  assert.equal(numbered.content![0].type, "orderedList");
  // With checklists on, a bullet list and a checklist still split as before.
  const mixed = doc(markdownToDocument("- а\n- [ ] б", { tasks: true }));
  assert.deepEqual(
    mixed.content!.map((n) => n.type),
    ["bulletList", "taskList"],
  );
});

test("Строка-заголовок с U+2028 или одиночным \\r не останавливает разбор", () => {
  assert.equal(
    doc(markdownToDocument("# Заголовок дальше")).content![0].type,
    "paragraph",
  );
  const note = markdownToNote("# A\rB\n\nтекст", "a.md", () => null);
  assert.match(plainTextOf(note.document), /текст/);
  const again = markdownToNote("вступление\n## A B", "a.md", () => null);
  assert.match(plainTextOf(again.document), /вступление/);
});

test("Импорт заметки: путь «50%.png» не ломает импорт", () => {
  const note = markdownToNote(
    "![x](50%.png) [y](a%20b.txt)",
    "a.md",
    () => null,
  );
  assert.deepEqual(note.files, ["50%.png", "a b.txt"]);
});

test("Глубокая вложенность: цитаты и списки агента дают допустимый документ, а не ошибку", () => {
  // Deeper than a document may be: the rest of the nesting stays text, so the
  // result is still a valid document instead of a refused one.
  const quotes = markdownToDocument(">".repeat(DEEP) + " дно");
  assert.ok(richDocument.safeParse(quotes).success);
  assert.match(documentText(quotes), /дно/);
  const nested = Array.from(
    { length: 300 },
    (_, i) => " ".repeat(i) + "- п" + i,
  );
  const list = markdownToDocument(nested.join("\n"));
  assert.ok(richDocument.safeParse(list).success);
  assert.match(documentText(list), /п0 .*п299/);
});

test("Глубокие документы читаются без переполнения стека", () => {
  // Far deeper than the editor ever makes (the validator stops at 40). Built
  // as text: JSON.stringify itself cannot write such a tree.
  const inner = '{"type":"paragraph","content":[{"type":"text","text":"дно"}]}';
  const value =
    '{"type":"doc","content":[' +
    '{"type":"blockquote","content":['.repeat(DEEP) +
    inner +
    "]}".repeat(DEEP) +
    "]}";
  assert.equal(richDocument.safeParse(value).success, false);
  assert.match(documentText(value), /дно/);
  assert.match(plainTextOf(value), /дно/);
  assert.deepEqual(checklistProgress(value), { done: 0, total: 0 });
  assert.match(documentToMarkdown(value), /^(> )+дно/);
});

test("Документ мира заканчивается и на повреждённой цепочке родителей", () => {
  const star = (id: string, parentId: string | null): IdeaNode => ({
    id,
    spaceId: "w",
    parentId,
    title: id,
    document: "",
    color: "violet",
    position: { x: 0, y: 0, z: 0 },
    coverId: null,
    createdAt: id,
    updatedAt: id,
  });
  // b and c are each other's parent; the walk from a reaches the loop.
  const nodes = [
    star("a", null),
    star("b", "c"),
    star("c", "b"),
    star("d", "a"),
  ];
  nodes[1] = { ...nodes[1], parentId: "a" };
  nodes.push(star("e", "b"), { ...star("b2", "e"), id: "b" });
  const view = worldDocument(nodes, [], "a");
  assert.ok(view);
  assert.ok(view.sections.length < 10);
});

test("План мира от агента: глубина и число звёзд ограничены, проверка без рекурсии", async () => {
  const { worldsWriteTools, MAX_PLAN_DEPTH } =
    await import("../src/features/worlds/infrastructure/agentWriteTools");
  const create = worldsWriteTools(() => {
    throw new Error("not used");
  }).find((t) => t.name === "worlds_create")!;
  const chain = (depth: number) => {
    let star: { title: string; children?: unknown[] } = { title: "лист" };
    for (let i = 1; i < depth; i++) star = { title: "ветка", children: [star] };
    return { title: "Мир", stars: [star] };
  };
  assert.ok(create.input.safeParse(chain(MAX_PLAN_DEPTH)).success);
  assert.equal(
    create.input.safeParse(chain(MAX_PLAN_DEPTH + 1)).success,
    false,
  );
  // Far deeper than allowed is refused, not a stack overflow.
  assert.equal(create.input.safeParse(chain(DEEP)).success, false);
  const wide = {
    title: "Мир",
    stars: Array.from({ length: 60 }, () => ({
      title: "ветка",
      children: Array.from({ length: 17 }, () => ({ title: "лист" })),
    })),
  };
  assert.equal(create.input.safeParse(wide).success, false, "60 × 18 > 1000");
});
