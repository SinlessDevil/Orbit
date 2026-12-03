import test from "node:test";
import assert from "node:assert/strict";
import type { Note, NotesSnapshot } from "../src/features/notes/contracts";
import {
  highlightParts,
  labelCounts,
  matchesQuery,
  previewText,
  selectNotes,
  viewCounts,
} from "../src/features/notes/presentation/noteSelectors";
import { plainTextOf } from "../src/features/notes/domain/rules";

let seq = 0;
function note(patch: Partial<Note> = {}): Note {
  seq++;
  return {
    id: "n" + seq,
    title: "",
    document: "",
    plainText: "",
    color: "default",
    pinned: false,
    position: seq,
    labelIds: [],
    coverId: null,
    archivedAt: null,
    trashedAt: null,
    createdAt: "2026-12-03T10:00:00.000Z",
    updatedAt: "2026-12-03T10:00:00.000Z",
    ...patch,
  };
}
const at = "2026-12-03T11:00:00.000Z";

test("Views split notes by state; pinned only in live views", () => {
  const pinned = note({ pinned: true, title: "Pinned" }),
    plain = note({ title: "Plain", labelIds: ["l1"] }),
    archived = note({ archivedAt: at }),
    trashed = note({ trashedAt: at, archivedAt: at });
  const data: NotesSnapshot = {
    notes: [trashed, archived, plain, pinned],
    labels: [{ id: "l1", name: "Work", color: "blue", position: 0 }],
    attachments: [],
  };
  const all = selectNotes(data, { kind: "all" }, "");
  assert.deepEqual(all.pinned, [pinned]);
  assert.deepEqual(all.others, [plain]);
  assert.deepEqual(selectNotes(data, { kind: "archive" }, "").others, [
    archived,
  ]);
  assert.deepEqual(selectNotes(data, { kind: "trash" }, "").others, [trashed]);
  assert.deepEqual(selectNotes(data, { kind: "label", id: "l1" }, "").others, [
    plain,
  ]);
  assert.deepEqual(viewCounts(data), { all: 2, archive: 1, trash: 1 });
  assert.equal(labelCounts(data).get("l1"), 1);
});

test("Search matches every word in title or text, case-insensitively", () => {
  const n = note({ title: "Отпуск", plainText: "Билеты в Рим и музеи" });
  assert.ok(matchesQuery(n, "рим отпуск"));
  assert.ok(!matchesQuery(n, "рим париж"));
  assert.ok(matchesQuery(n, "  "));
});

test("Highlights keep the text and mark only the matches", () => {
  const parts = highlightParts("Plan a trip (Rome)", "rome plan");
  assert.equal(parts.map((p) => p.text).join(""), "Plan a trip (Rome)");
  assert.deepEqual(
    parts.filter((p) => p.match).map((p) => p.text),
    ["Plan", "Rome"],
  );
  assert.deepEqual(highlightParts("a+b", "+"), [
    { text: "a", match: false },
    { text: "+", match: true },
    { text: "b", match: false },
  ]);
});

test("Preview text is cut on a word boundary", () => {
  const long = note({ plainText: "word ".repeat(100).trim() });
  const preview = previewText(long, 50);
  assert.ok(preview.endsWith("…"));
  assert.ok(preview.length <= 51);
  assert.ok(!preview.includes("wo…"));
});

test("Plain text keeps one line per paragraph and list item", () => {
  const document = JSON.stringify({
    type: "doc",
    content: [
      { type: "heading", content: [{ type: "text", text: "Книги" }] },
      {
        type: "bulletList",
        content: ["Дюна", "Гиперион"].map((text) => ({
          type: "listItem",
          content: [{ type: "paragraph", content: [{ type: "text", text }] }],
        })),
      },
      { type: "paragraph" },
      {
        type: "paragraph",
        content: [{ type: "text", text: "  много   пробелов " }],
      },
    ],
  });
  assert.equal(plainTextOf(document), "Книги\nДюна\nГиперион\nмного пробелов");
  assert.equal(plainTextOf("not json"), "");
});
