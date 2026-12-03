// Removing a section's archive or all of its data (Settings): each section's
// own command removes only what it should, and the shared step makes a backup
// first and deletes only files nothing refers to any more.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { NotesService } from "../src/features/notes/application/service";
import { SqliteNotesRepository } from "../src/features/notes/infrastructure/SqliteNotesRepository";
import { WorldsService } from "../src/features/worlds/application/service";
import { SqliteWorldsRepository } from "../src/features/worlds/infrastructure/SqliteWorldsRepository";
import { tasksDataUsage } from "../src/features/tasks/infrastructure/dataUsage";
import { notesDataUsage } from "../src/features/notes/infrastructure/dataUsage";
import { worldsDataUsage } from "../src/features/worlds/infrastructure/dataUsage";
import { designDataUsage } from "../src/features/design/infrastructure/dataUsage";
import { taskFileReferences } from "../src/features/tasks/infrastructure/fileReferences";
import { noteReferences } from "../src/features/notes/infrastructure/notesSchema";
import { worldReferences } from "../src/features/worlds/infrastructure/SqliteWorldsRepository";
import { designReferences } from "../src/features/design/infrastructure/SqliteDesignRepository";
import { removeSectionData } from "../src/platform/files/main/dataMaintenance";
import { noFiles, open } from "./helpers/openDesign";

function setup() {
  const dir = path.resolve("work", "data-removal-" + randomUUID());
  const { store, design } = open(dir);
  const notes = new NotesService(
    new SqliteNotesRepository(store.db),
    noFiles,
    randomUUID,
    () => new Date().toISOString(),
  );
  const worlds = new WorldsService(
    new SqliteWorldsRepository(store.db),
    noFiles,
    randomUUID,
    () => new Date().toISOString(),
  );
  return { dir, store, design, notes, worlds };
}

test("Tasks: the archive goes for good, active cards, templates and settings stay", () => {
  const { store } = setup();
  let s = store.apply("board.create", { title: "Active" });
  const active = s.boards[0],
    lists = s.lists.filter((l) => l.boardId === active.id);
  s = store.apply("card.create", { listId: lists[0].id, title: "Keep" });
  s = store.apply("card.create", { listId: lists[0].id, title: "Old card" });
  s = store.apply("card.create", { listId: lists[1].id, title: "In old list" });
  s = store.apply("card.create", { listId: lists[0].id, title: "Template" });
  const id = (t: string) => s.cards.find((c) => c.title === t)!.id;
  store.apply("card.update", { id: id("Old card"), archived: true });
  store.apply("card.update", { id: id("Template"), isTemplate: true });
  store.apply("list.update", { id: lists[1].id, archived: true });
  s = store.apply("board.create", { title: "Archived board" });
  const old = s.boards.find((b) => b.title === "Archived board")!;
  store.apply("card.create", {
    listId: s.lists.find((l) => l.boardId === old.id)!.id,
    title: "On archived board",
  });
  store.apply("board.update", { id: old.id, archived: true });
  store.apply("settings.update", { lastBoardId: old.id, sidebarWidth: 300 });

  s = store.apply("archive.purge", {});
  assert.deepEqual(
    s.boards.map((b) => b.title),
    ["Active"],
  );
  assert.deepEqual(s.cards.map((c) => c.title).sort(), ["Keep", "Template"]);
  assert.equal(
    s.lists.some((l) => l.id === lists[1].id),
    false,
  );
  assert.equal(s.settings.lastBoardId, null);
  assert.equal(s.settings.sidebarWidth, 300);

  s = store.apply("data.clear", {});
  assert.deepEqual(
    [s.boards.length, s.lists.length, s.cards.length],
    [0, 0, 0],
  );
  assert.equal(s.settings.sidebarWidth, 300);
  store.close();
});

test("Notes, Worlds and Design: archive and trash go, the rest stays; clear removes all", async () => {
  const { store, design, notes, worlds } = setup();
  const keep = randomUUID(),
    archived = randomUUID(),
    trashed = randomUUID();
  for (const [id, title] of [
    [keep, "Keep"],
    [archived, "Archived"],
    [trashed, "Trashed"],
  ])
    notes.execute({ type: "note.create", id, title });
  notes.execute({ type: "note.archive", id: archived, archived: true });
  notes.execute({ type: "note.trash", id: trashed });
  notes.execute({ type: "label.create", name: "Game" });
  let n = notes.execute({ type: "archive.purge" });
  assert.deepEqual(
    n.notes.map((x) => x.title),
    ["Keep"],
  );
  assert.equal(n.labels.length, 1);
  n = notes.execute({ type: "data.clear" });
  assert.deepEqual([n.notes.length, n.labels.length], [0, 0]);

  let w = worlds.execute({ type: "space.create", title: "Keep" });
  w = worlds.execute({ type: "space.create", title: "Old" });
  const old = w.spaces.find((s) => s.title === "Old")!;
  worlds.execute({ type: "space.update", id: old.id, archived: true });
  worlds.execute({ type: "space.select", id: old.id });
  w = worlds.execute({ type: "archive.purge" });
  assert.deepEqual(
    w.spaces.map((s) => s.title),
    ["Keep"],
  );
  assert.equal(w.nodes.length, 1);
  assert.equal(w.lastSpaceId, null);
  w = worlds.execute({ type: "data.clear" });
  assert.deepEqual([w.spaces.length, w.nodes.length], [0, 0]);

  const ids = [randomUUID(), randomUUID(), randomUUID()];
  for (const [i, id] of ids.entries()) await design.create(id, "D" + i);
  design.execute({ type: "document.archive", id: ids[1], archived: true });
  design.execute({ type: "document.trash", id: ids[2] });
  let d = design.execute({ type: "archive.purge" });
  assert.deepEqual(
    d.documents.map((x) => x.id),
    [ids[0]],
  );
  d = design.execute({ type: "data.clear" });
  assert.equal(d.documents.length, 0);
  store.close();
});

test("Removal makes a backup first and deletes only files nothing else uses", async () => {
  const { dir, store, notes } = setup();
  const shared = "a".repeat(64),
    own = "b".repeat(64);
  let s = store.apply("board.create", { title: "Board" });
  s = store.apply("card.create", { listId: s.lists[0].id, title: "Card" });
  const card = s.cards[0].id;
  store.addAttachment(card, shared, "shared.png", 4, "image/png", false);
  store.addAttachment(card, own, "own.pdf", 4, "application/pdf", false);
  const note = randomUUID();
  notes.execute({
    type: "note.create",
    id: note,
    title: "Uses the shared file",
  });
  store.db
    .prepare(
      "INSERT INTO n_attachments(id,noteId,blobHash,name,createdAt) VALUES(?,?,?,?,?)",
    )
    .run(randomUUID(), note, shared, "shared.png", new Date().toISOString());
  fs.mkdirSync(path.join(dir, "attachments"), { recursive: true });
  for (const h of [shared, own])
    fs.writeFileSync(path.join(dir, "attachments", h), "data");

  const seen: string[] = [];
  const backup = await removeSectionData(
    {
      dataDir: dir,
      db: store.db,
      references: [
        taskFileReferences,
        noteReferences,
        worldReferences,
        designReferences,
      ].map((references) => ({ references, validate: () => {} })),
      sources: [
        tasksDataUsage,
        notesDataUsage,
        worldsDataUsage,
        designDataUsage,
      ],
      stamp: "test",
      writeBackup: async (destination) => {
        // The backup is written while the data is still there.
        seen.push(destination, String(store.snapshot().cards.length));
      },
      removals: [
        { section: "tasks", remove: () => void store.apply("data.clear", {}) },
        {
          section: "notes",
          remove: () => assert.fail("notes were not chosen"),
        },
      ],
    },
    "all",
    ["tasks"],
  );
  assert.deepEqual(seen, [backup, "1"]);
  assert.match(backup, /backups[\\/]before-delete-test\.room\.zip$/);
  assert.equal(store.snapshot().cards.length, 0);
  assert.equal(notes.load().notes.length, 1);
  const stored = (h: string) => fs.existsSync(path.join(dir, "attachments", h));
  assert.equal(stored(own), false);
  assert.equal(stored(shared), true); // the note still uses it
  store.close();
});
