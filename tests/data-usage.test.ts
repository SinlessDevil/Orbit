// Data overview and cleanup (Settings, Data): every stored file counts once,
// in main data, archive, history or unused; clearing history keeps content
// and files still in use; the cache is rebuilt; only backups are deleted.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { NotesService } from "../src/features/notes/application/service";
import { SqliteNotesRepository } from "../src/features/notes/infrastructure/SqliteNotesRepository";
import { tasksDataUsage } from "../src/features/tasks/infrastructure/dataUsage";
import { notesDataUsage } from "../src/features/notes/infrastructure/dataUsage";
import { worldsDataUsage } from "../src/features/worlds/infrastructure/dataUsage";
import { designDataUsage } from "../src/features/design/infrastructure/dataUsage";
import { taskFileReferences } from "../src/features/tasks/infrastructure/fileReferences";
import { noteReferences } from "../src/features/notes/infrastructure/notesSchema";
import { worldReferences } from "../src/features/worlds/infrastructure/SqliteWorldsRepository";
import { designReferences } from "../src/features/design/infrastructure/SqliteDesignRepository";
import {
  dataUsage,
  folderSizeAsync,
  listBackups,
} from "../src/platform/files/main/dataUsage";
import {
  clearCache,
  clearHistory,
  deleteBackups,
} from "../src/platform/files/main/dataMaintenance";
import { noFiles, open, testClock } from "./helpers/openDesign";

// The same sources composeModules registers (it imports Electron).
const dataUsageSources = [
  tasksDataUsage,
  notesDataUsage,
  worldsDataUsage,
  designDataUsage,
];
const references = [
  taskFileReferences,
  noteReferences,
  worldReferences,
  designReferences,
];
const fileReferenceSources = references.map((r) => ({
  references: r,
  validate: () => {},
}));
const hash = (n: number) => String(n).repeat(64).slice(0, 64);
const A = hash(1), // an active card and an archived board's card
  B = hash(2), // only an archived card
  U = hash(3); // nothing references it

/** Writes a stored file of `size` bytes into the data folder. */
function put(dir: string, h: string, size: number) {
  fs.mkdirSync(path.join(dir, "attachments"), { recursive: true });
  fs.writeFileSync(path.join(dir, "attachments", h), Buffer.alloc(size, 7));
}

/** Active and archived cards, a note with history, a design with history. */
async function seed() {
  const dir = path.resolve("work", "data-usage-" + randomUUID());
  const clock = testClock();
  const { store, design } = open(dir, clock.now);
  let s = store.apply("board.create", { title: "Game" });
  const board = s.boards[0],
    list = s.lists.find((l) => l.boardId === board.id)!;
  s = store.apply("card.create", { listId: list.id, title: "Menu" });
  s = store.apply("card.create", { listId: list.id, title: "Old" });
  const [menu, old] = ["Menu", "Old"].map(
    (t) => s.cards.find((c) => c.title === t)!.id,
  );
  store.apply("card.update", { id: menu, done: true });
  s = store.apply("checklist.create", { cardId: menu, title: "Steps" });
  store.apply("item.create", { checklistId: s.checklists[0].id, title: "One" });
  store.apply("comment.add", { cardId: menu, text: "My note" });
  store.addAttachment(menu, A, "a.png", 100, "image/png", true);
  store.addAttachment(old, B, "b.pdf", 200, "application/pdf", false);
  store.apply("card.update", { id: old, archived: true });
  s = store.apply("board.create", { title: "Archived" });
  const other = s.boards.find((b) => b.title === "Archived")!,
    otherList = s.lists.find((l) => l.boardId === other.id)!;
  s = store.apply("card.create", { listId: otherList.id, title: "Shared" });
  store.addAttachment(
    s.cards.find((c) => c.title === "Shared")!.id,
    A,
    "a.png",
    100,
    "image/png",
    true,
  );
  store.apply("board.update", { id: other.id, archived: true });

  const notes = new NotesService(
    new SqliteNotesRepository(store.db),
    noFiles,
    randomUUID,
    clock.now,
  );
  const noteId = randomUUID();
  notes.execute({ type: "note.create", id: noteId, title: "Plan" });
  clock.advance(11);
  notes.execute({ type: "note.update", id: noteId, title: "Plan 2" });

  const designId = randomUUID();
  await design.create(designId, "Screen");
  const blank = design.load().documents[0].fileHash;
  clock.advance(11);
  await design.save(designId, new Uint8Array([9, 9, 9, 9]));
  const current = design.load().documents[0].fileHash;

  for (const [h, size] of [
    [A, 100],
    [B, 200],
    [U, 50],
    [blank, 3],
    [current, 4],
  ] as const)
    put(dir, h, size);
  return { dir, store, design, notes, menu, noteId, designId, blank, current };
}

test("Every section's categories cover exactly the files it references", async () => {
  const { store } = await seed();
  for (const [i, source] of dataUsageSources.entries()) {
    const files = source.files(store.db);
    assert.deepEqual(
      new Set([...files.active, ...files.archived, ...files.history]),
      new Set(references[i](store.db)),
      source.section,
    );
  }
  store.db.close();
});

test("A file counts once: main before archive before history; unused apart", async () => {
  const { dir, store, blank, current } = await seed();
  // The Resources library is measured on its own line (without blocking).
  for (const [file, size] of [
    ["library/FX/Pack/Item/preview.gif", 30],
    ["library/FX/_Shared/Spark.png", 12],
  ] as const) {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), Buffer.alloc(size));
  }
  assert.equal(await folderSizeAsync(path.join(dir, "library")), 42);
  assert.equal(await folderSizeAsync(path.join(dir, "missing")), 0);
  const usage = await dataUsage({
    dataDir: dir,
    db: store.db,
    sources: dataUsageSources,
  });
  assert.deepEqual(usage.main, { count: 2, bytes: 100 + 4 }); // A, current design
  assert.deepEqual(
    { count: usage.archive.count, bytes: usage.archive.bytes },
    { count: 1, bytes: 200 }, // B only
  );
  assert.deepEqual(usage.archive.items, {
    tasks: 2,
    notes: 0,
    worlds: 0,
    design: 0,
  });
  assert.equal(usage.history.count, 1); // the blank design file
  assert.equal(usage.history.bytes, 3);
  assert.ok(usage.history.entries.tasks > 0);
  assert.equal(usage.history.entries.notes, 1);
  assert.equal(usage.history.entries.design, 1);
  assert.deepEqual(usage.unused, { count: 1, bytes: 50 });
  assert.equal(usage.library, 42);
  assert.notEqual(blank, current);
  store.db.close();
});

test("Clearing history keeps content, completion, checklists and files in use", async () => {
  const { dir, store, design, notes, menu, noteId, designId, blank, current } =
    await seed();
  await clearHistory({
    dataDir: dir,
    db: store.db,
    references: fileReferenceSources,
    sources: dataUsageSources,
  });
  const s = store.snapshot();
  const card = s.cards.find((c) => c.id === menu)!;
  assert.equal(card.done, true);
  assert.equal(s.items.length, 1);
  assert.equal(s.comments.length, 1);
  assert.equal(
    Number(
      (
        store.db.prepare("SELECT COUNT(*) AS n FROM activity").get() as {
          n: number;
        }
      ).n,
    ),
    0,
  );
  assert.equal(
    notes.load().notes.find((n) => n.id === noteId)!.title,
    "Plan 2",
  );
  assert.deepEqual(await notes.versions(noteId), []);
  assert.deepEqual(await design.versions(designId), []);
  assert.equal(design.load().documents[0].fileHash, current);
  const stored = (h: string) => fs.existsSync(path.join(dir, "attachments", h));
  assert.equal(stored(blank), false); // only the history kept it
  for (const h of [A, B, U, current]) assert.equal(stored(h), true);
  store.db.close();
});

test("Clearing the cache rebuilds previews of referenced files only", async () => {
  const { dir, store, current } = await seed();
  const previews = path.join(dir, "previews"),
    opened = path.join(dir, "opened");
  fs.mkdirSync(previews, { recursive: true });
  fs.mkdirSync(opened, { recursive: true });
  fs.writeFileSync(path.join(previews, A + ".png"), "old");
  fs.writeFileSync(path.join(previews, U + ".png"), "stale");
  fs.writeFileSync(path.join(opened, B + ".pdf"), "copy");
  const made: string[] = [];
  const result = await clearCache(
    { dataDir: dir, db: store.db, references: fileReferenceSources },
    async (h) => {
      made.push(h);
      fs.writeFileSync(path.join(previews, h + ".png"), "new");
      return true;
    },
  );
  // The image A and the design's current .fig have previews; U is unused.
  assert.deepEqual(made.sort(), [A, current].sort());
  assert.equal(result.rebuilt, 2);
  assert.deepEqual(
    fs.readdirSync(previews).sort(),
    [A + ".png", current + ".png"].sort(),
  );
  assert.deepEqual(fs.readdirSync(opened), []);
  store.db.close();
});

test("Only named backups in the backups folder are deleted", async () => {
  const dir = path.resolve("work", "data-backups-" + randomUUID()),
    folder = path.join(dir, "backups");
  fs.mkdirSync(folder, { recursive: true });
  for (const name of ["a.room.zip", "before-notes-1.sqlite", "readme.txt"])
    fs.writeFileSync(path.join(folder, name), name);
  assert.deepEqual(
    listBackups(dir)
      .map((b) => b.name)
      .sort(),
    ["a.room.zip", "before-notes-1.sqlite"],
  );
  await assert.rejects(deleteBackups(dir, ["../workspace.sqlite"]));
  await assert.rejects(deleteBackups(dir, ["readme.txt"]));
  await deleteBackups(dir, ["a.room.zip"]);
  assert.deepEqual(fs.readdirSync(folder).sort(), [
    "before-notes-1.sqlite",
    "readme.txt",
  ]);
});
