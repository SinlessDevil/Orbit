import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { openTasks } from "./helpers/openTasks";
import { ConstellationsService } from "../src/features/constellations/application/service";
import { SqliteConstellationsRepository } from "../src/features/constellations/infrastructure/SqliteConstellationsRepository";
import { NotesService } from "../src/features/notes/application/service";
import {
  SqliteNotesRepository,
  noteReferences,
  validateNotesBackup,
} from "../src/features/notes/infrastructure/SqliteNotesRepository";
import type { FileStoragePort } from "../src/platform/files/contracts";

const image = {
  hash: "c".repeat(64),
  name: "photo.png",
  size: 90,
  mime: "image/png",
  hasPreview: true,
};
const files: FileStoragePort = {
  ingest: async () => image,
  pasteImage: async () => image,
  open: async () => {},
};
const doc = (text: string) =>
  JSON.stringify({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
function open(directory: string) {
  const store = openTasks(directory);
  new SqliteConstellationsRepository(store.db);
  const notes = new NotesService(
    new SqliteNotesRepository(store.db),
    files,
    randomUUID,
    () => new Date().toISOString(),
  );
  return { store, notes };
}
function fixture() {
  return open(path.resolve("work", "notes-" + randomUUID()));
}
const create = (
  notes: NotesService,
  extra: { title?: string; document?: string } = {},
) => {
  const id = randomUUID();
  notes.execute({ type: "note.create", id, ...extra });
  return id;
};

test("Migration 2 → 3 keeps Tasks and Constellations; notes survive reopening", () => {
  const directory = path.resolve("work", "notes-migration-" + randomUUID());
  const first = openTasks(directory);
  const boards = first.apply("board.create", { title: "Keep tasks" }).boards;
  const ideas = new ConstellationsService(
    new SqliteConstellationsRepository(first.db),
    files,
    randomUUID,
    () => new Date().toISOString(),
  );
  const spaces = ideas.execute({ type: "space.create", title: "Ideas" }).spaces;
  assert.equal(first.db.prepare("PRAGMA user_version").get()?.user_version, 2);
  const notes = new NotesService(
    new SqliteNotesRepository(first.db),
    files,
    randomUUID,
    () => new Date().toISOString(),
  );
  assert.equal(first.db.prepare("PRAGMA user_version").get()?.user_version, 3);
  const id = create(notes, { title: "Shopping", document: doc("milk, eggs") });
  first.close();
  const again = open(directory);
  assert.deepEqual(again.store.snapshot().boards, boards);
  assert.deepEqual(
    new ConstellationsService(
      new SqliteConstellationsRepository(again.store.db),
      files,
      randomUUID,
      () => "",
    ).load().spaces,
    spaces,
  );
  const note = again.notes.load().notes.find((n) => n.id === id)!;
  assert.equal(note.title, "Shopping");
  assert.equal(note.plainText, "milk, eggs");
  again.store.close();
});

test("New notes go on top; reorder stays inside one section", () => {
  const { notes, store } = fixture();
  const a = create(notes, { title: "A" }),
    b = create(notes, { title: "B" });
  assert.deepEqual(
    notes.load().notes.map((n) => n.id),
    [b, a],
  );
  notes.execute({ type: "notes.reorder", ids: [a, b] });
  assert.deepEqual(
    notes.load().notes.map((n) => n.id),
    [a, b],
  );
  notes.execute({ type: "note.pin", id: a, pinned: true });
  assert.throws(
    () => notes.execute({ type: "notes.reorder", ids: [a, b] }),
    /одного раздела/,
  );
  assert.throws(
    () => notes.execute({ type: "notes.reorder", ids: [b, b] }),
    /дважды/,
  );
  store.close();
});

test("Archive, trash and restore keep the note; delete only from the trash", () => {
  const { notes, store } = fixture();
  const id = create(notes, { title: "Plan" });
  notes.execute({ type: "note.pin", id, pinned: true });
  notes.execute({ type: "note.archive", id, archived: true });
  let note = notes.load().notes[0];
  assert.ok(note.archivedAt);
  assert.equal(note.pinned, false);
  assert.throws(
    () => notes.execute({ type: "note.pin", id, pinned: true }),
    /активную/,
  );
  assert.throws(
    () => notes.execute({ type: "note.delete", id }),
    /только из корзины/,
  );
  notes.execute({ type: "note.trash", id });
  assert.throws(
    () => notes.execute({ type: "note.update", id, title: "Edit" }),
    /в корзине/,
  );
  notes.execute({ type: "note.restore", id });
  note = notes.load().notes[0];
  assert.equal(note.trashedAt, null);
  assert.ok(note.archivedAt, "restored into the archive it came from");
  notes.execute({ type: "note.trash", id });
  notes.execute({ type: "note.delete", id });
  assert.equal(notes.load().notes.length, 0);
  store.close();
});

test("Empty trash removes only trashed notes; discard only blank ones", () => {
  const { notes, store } = fixture();
  const keep = create(notes, { title: "Keep" }),
    gone = create(notes, { title: "Gone" }),
    blank = create(notes);
  notes.execute({ type: "note.trash", id: gone });
  assert.throws(
    () => notes.execute({ type: "note.discard", id: keep }),
    /не пустая/,
  );
  notes.execute({ type: "note.discard", id: blank });
  notes.execute({ type: "trash.empty" });
  assert.deepEqual(
    notes.load().notes.map((n) => n.id),
    [keep],
  );
  store.close();
});

test("Labels: unique names, assignment, deleting a label keeps the notes", () => {
  const { notes, store } = fixture();
  const id = create(notes, { title: "Trip" });
  notes.execute({ type: "label.create", name: "Travel", color: "blue" });
  assert.throws(
    () => notes.execute({ type: "label.create", name: "travel" }),
    /уже есть/,
  );
  const label = notes.load().labels[0];
  notes.execute({ type: "note.labels", id, labelIds: [label.id] });
  assert.deepEqual(notes.load().notes[0].labelIds, [label.id]);
  assert.throws(
    () => notes.execute({ type: "note.labels", id, labelIds: [randomUUID()] }),
    /Метка не найдена/,
  );
  notes.execute({ type: "label.delete", id: label.id });
  assert.deepEqual(notes.load().notes[0].labelIds, []);
  assert.equal(notes.load().notes.length, 1);
  store.close();
});

test("Attachments stay referenced in archive and trash; backup validates", async () => {
  const { notes, store } = fixture();
  const id = create(notes, { title: "Photo" });
  await notes.importFiles(id, ["photo.png"]);
  const state = notes.load();
  assert.equal(state.attachments.length, 1);
  assert.equal(state.notes[0].coverId, state.attachments[0].id);
  notes.execute({ type: "note.archive", id, archived: true });
  notes.execute({ type: "note.trash", id });
  assert.deepEqual(noteReferences(store.db), [image.hash]);
  validateNotesBackup(store.db);
  notes.execute({ type: "note.delete", id });
  assert.deepEqual(noteReferences(store.db), []);
  store.close();
});

test("Invalid commands are rejected, not ignored", () => {
  const { notes, store } = fixture();
  assert.throws(() =>
    notes.execute({ type: "note.update", id: randomUUID(), title: "x" }),
  );
  assert.throws(() =>
    notes.execute({
      type: "note.create",
      id: randomUUID(),
      document: "<p>html</p>",
    }),
  );
  const id = create(notes);
  assert.throws(() => notes.execute({ type: "note.create", id }), /уже есть/);
  store.close();
});
