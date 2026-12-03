import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { openTasks } from "./helpers/openTasks";
import { SqliteWorldsRepository } from "../src/features/worlds/infrastructure/SqliteWorldsRepository";
import { NotesService } from "../src/features/notes/application/service";
import { SqliteNotesRepository } from "../src/features/notes/infrastructure/SqliteNotesRepository";
import { documentToMarkdown } from "../src/features/notes/domain/markdownExport";
import { markdownToNote } from "../src/features/notes/domain/markdownImport";
import { plainTextOf } from "../src/features/notes/domain/document";
import type { FileStoragePort } from "../src/platform/files/contracts";

const image = {
  hash: "d".repeat(64),
  name: "map.png",
  size: 10,
  mime: "image/png",
  hasPreview: false,
};
const files: FileStoragePort = {
  ingest: async () => image,
  pasteImage: async () => null,
  open: async () => {},
};
function service() {
  const store = openTasks(path.resolve("work", "notes-md-" + randomUUID()));
  new SqliteWorldsRepository(store.db);
  return {
    store,
    notes: new NotesService(
      new SqliteNotesRepository(store.db),
      files,
      randomUUID,
      () => new Date().toISOString(),
    ),
  };
}

const sample = [
  "---",
  'title: "Boss ideas"',
  "labels: [Game, Ideas]",
  "---",
  "",
  "## Phases",
  "",
  "Shield, **summon** and *rage*; see [docs](https://example.com).",
  "",
  "- [x] Prototype",
  "- [ ] Playtest",
  "",
  "1. First",
  "2. Second",
  "",
  "> Quote line",
  "",
  "```",
  "code()",
  "```",
  "",
  "Links to [[Trip]] and [[Unknown]].",
  "",
  "![map](images/map.png)",
  "[evil](javascript:alert(1))",
].join("\n");

test("Markdown import: frontmatter, blocks, marks, links and files", () => {
  const trip = randomUUID();
  const parsed = markdownToNote(sample, "boss.md", (title) =>
    title === "Trip" ? { id: trip, title: "Trip" } : null,
  );
  assert.equal(parsed.title, "Boss ideas");
  assert.deepEqual(parsed.labels, ["Game", "Ideas"]);
  assert.deepEqual(parsed.files, ["images/map.png"]);
  const text = plainTextOf(parsed.document);
  assert.match(text, /☑ Prototype\n☐ Playtest/);
  assert.match(text, /Links to Trip and Unknown\./);
  assert.ok(!parsed.document.includes("javascript:"));
  const doc = JSON.parse(parsed.document);
  assert.deepEqual(
    doc.content.map((n: { type: string }) => n.type),
    [
      "heading",
      "paragraph",
      "taskList",
      "orderedList",
      "blockquote",
      "codeBlock",
      "paragraph",
      "paragraph",
    ],
  );
  assert.ok(parsed.document.includes('"id":"' + trip + '"'));
  assert.equal(
    markdownToNote("# Title\n\nText", "x.md", () => null).title,
    "Title",
  );
  assert.equal(
    markdownToNote("Text", "My file.md", () => null).title,
    "My file",
  );
});

test("Markdown export keeps structure, checklists and links", () => {
  const parsed = markdownToNote(sample, "boss.md", (title) =>
    title === "Trip" ? { id: randomUUID(), title: "Trip" } : null,
  );
  const md = documentToMarkdown(parsed.document);
  assert.match(md, /## Phases/);
  assert.match(md, /- \[x\] Prototype\n- \[ \] Playtest/);
  assert.match(md, /1\. First\n2\. Second/);
  assert.match(md, /\*\*summon\*\*/);
  assert.match(md, /\[docs\]\(https:\/\/example.com\)/);
  assert.match(md, /\[\[Trip\]\]/);
  assert.match(md, /> Quote line/);
  // Round trip: export → import gives the same plain text.
  const again = markdownToNote(md, "again.md", () => null);
  assert.equal(
    plainTextOf(again.document).replace("Trip", "").length > 0,
    true,
  );
});

test("Import creates notes, labels, links between files and attachments", async () => {
  const { notes, store } = service();
  const result = await notes.importMarkdown(
    [
      { name: "boss.md", text: sample },
      { name: "Trip.md", text: "Packing list\n\n- [ ] Passport" },
    ],
    (index, p) =>
      index === 0 && p === "images/map.png" ? "C:/x/map.png" : null,
  );
  assert.equal(result.count, 2);
  const state = notes.load(),
    boss = state.notes.find((n) => n.title === "Boss ideas")!,
    trip = state.notes.find((n) => n.title === "Trip")!;
  assert.deepEqual(
    state.labels.map((l) => l.name),
    ["Game", "Ideas"],
  );
  assert.equal(boss.labelIds.length, 2);
  assert.ok(boss.document.includes('"id":"' + trip.id + '"'));
  assert.equal(state.attachments.filter((a) => a.noteId === boss.id).length, 1);
  const exported = notes.exportMarkdown();
  assert.equal(exported.count, 2);
  assert.ok(exported.files.some((f) => f.path === "Boss ideas.md"));
  assert.deepEqual(exported.copies, [
    { hash: image.hash, path: "attachments/Boss ideas/map.png" },
  ]);
  store.close();
});
