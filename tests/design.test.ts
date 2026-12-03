import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { openTasks } from "./helpers/openTasks";
import { WorldsService } from "../src/features/worlds/application/service";
import { SqliteWorldsRepository } from "../src/features/worlds/infrastructure/SqliteWorldsRepository";
import { NotesService } from "../src/features/notes/application/service";
import { SqliteNotesRepository } from "../src/features/notes/infrastructure/SqliteNotesRepository";
import { DesignService } from "../src/features/design/application/service";
import type { DesignFilesPort } from "../src/features/design/application/ports";
import {
  SqliteDesignRepository,
  designReferences,
  validateDesignBackup,
} from "../src/features/design/infrastructure/SqliteDesignRepository";
import {
  documentsIn,
  viewCounts,
} from "../src/features/design/presentation/designSelectors";
import type { FileStoragePort } from "../src/platform/files/contracts";
import type { DatabaseSync } from "node:sqlite";

const noFiles: FileStoragePort = {
  ingest: async () => {
    throw new Error("unused");
  },
  pasteImage: async () => null,
  open: async () => {},
};
/** In-memory .fig storage addressed by SHA-256, like the shared storage. */
function memoryFiles() {
  const blobs = new Map<string, Uint8Array>();
  const keep = (bytes: Uint8Array, name: string) => {
    const hash = createHash("sha256").update(bytes).digest("hex");
    blobs.set(hash, bytes);
    return {
      hash,
      name,
      size: bytes.length,
      mime: "application/x-figma",
      hasPreview: false,
    };
  };
  const port: DesignFilesPort = {
    blank: async () => keep(new Uint8Array([1, 2, 3]), "blank.fig"),
    store: async (bytes, name) => keep(bytes, name),
    ingest: async (source) => {
      if (!source.endsWith(".fig"))
        throw new Error("Можно импортировать только файлы .fig.");
      return keep(new TextEncoder().encode(source), path.basename(source));
    },
    read: async (hash) => blobs.get(hash)!,
    copyTo: async () => {},
  };
  return port;
}
const now = () => new Date().toISOString();
function open(directory: string) {
  const store = openTasks(directory);
  new SqliteWorldsRepository(store.db);
  new SqliteNotesRepository(store.db);
  const design = new DesignService(
    new SqliteDesignRepository(store.db),
    memoryFiles(),
    now,
  );
  return { store, design };
}
const fixture = () => open(path.resolve("work", "design-" + randomUUID()));
const version = (db: DatabaseSync) =>
  db.prepare("PRAGMA user_version").get()?.user_version;
async function create(design: DesignService, title = "Screen") {
  const id = randomUUID();
  await design.create(id, title);
  return id;
}

test("Migration 4 → 5 keeps Tasks, Worlds and Notes; designs survive reopening", async () => {
  const directory = path.resolve("work", "design-migration-" + randomUUID());
  const first = openTasks(directory);
  const boards = first.apply("board.create", { title: "Keep tasks" }).boards;
  const worlds = new WorldsService(
    new SqliteWorldsRepository(first.db),
    noFiles,
    randomUUID,
    now,
  ).execute({ type: "space.create", title: "Ideas" }).spaces;
  const notes = new NotesService(
    new SqliteNotesRepository(first.db),
    noFiles,
    randomUUID,
    now,
  );
  const noteId = randomUUID();
  notes.execute({ type: "note.create", id: noteId, title: "Keep note" });
  assert.equal(version(first.db), 4);
  const design = new DesignService(
    new SqliteDesignRepository(first.db),
    memoryFiles(),
    now,
  );
  assert.equal(version(first.db), 5);
  const id = await create(design, "Login");
  first.db.close();

  const second = open(directory);
  assert.equal(version(second.store.db), 5);
  assert.deepEqual(
    second.store.apply("settings.update", {}).boards.map((b) => b.title),
    boards.map((b) => b.title),
  );
  assert.equal(
    new WorldsService(
      new SqliteWorldsRepository(second.store.db),
      noFiles,
      randomUUID,
      now,
    ).load().spaces.length,
    worlds.length,
  );
  assert.ok(
    new NotesService(
      new SqliteNotesRepository(second.store.db),
      noFiles,
      randomUUID,
      now,
    )
      .load()
      .notes.some((n) => n.id === noteId),
  );
  assert.deepEqual(
    second.design.load().documents.map((d) => [d.id, d.title]),
    [[id, "Login"]],
  );
  second.store.db.close();
});

test("A new design starts from the blank file and saving replaces its file", async () => {
  const { store, design } = fixture();
  const id = await create(design);
  const blank = design.load().documents[0];
  assert.equal(blank.size, 3);
  await design.save(id, new Uint8Array([9, 9, 9, 9]));
  const saved = design.load().documents[0];
  assert.notEqual(saved.fileHash, blank.fileHash);
  assert.equal(saved.size, 4);
  assert.deepEqual([...(await design.file(id))], [9, 9, 9, 9]);
  await assert.rejects(design.save(id, new Uint8Array()), /пустой файл/);
  await assert.rejects(design.create(id, "Again"), /уже есть/);
  store.db.close();
});

test("A design in the trash cannot change; delete works only from the trash", async () => {
  const { store, design } = fixture();
  const id = await create(design);
  assert.throws(
    () => design.execute({ type: "document.delete", id }),
    /только из корзины/,
  );
  design.execute({ type: "document.trash", id });
  assert.throws(
    () => design.execute({ type: "document.rename", id, title: "New" }),
    /в корзине/,
  );
  await assert.rejects(design.save(id, new Uint8Array([1])), /в корзине/);
  design.execute({ type: "document.restore", id });
  design.execute({ type: "document.rename", id, title: "Renamed" });
  assert.equal(design.load().documents[0].title, "Renamed");
  design.execute({ type: "document.trash", id });
  design.execute({ type: "document.delete", id });
  assert.equal(design.load().documents.length, 0);
  store.db.close();
});

test("Archive keeps the design; emptying the trash removes only trashed ones", async () => {
  const { store, design } = fixture();
  const kept = await create(design, "Kept"),
    archived = await create(design, "Archived"),
    trashed = await create(design, "Trashed");
  design.execute({ type: "document.archive", id: archived, archived: true });
  design.execute({ type: "document.trash", id: trashed });
  assert.deepEqual(viewCounts(design.load().documents), {
    all: 1,
    archive: 1,
    trash: 1,
  });
  design.execute({ type: "trash.empty" });
  assert.deepEqual(
    design
      .load()
      .documents.map((d) => d.id)
      .sort(),
    [kept, archived].sort(),
  );
  store.db.close();
});

test("Files of active, archived and trashed designs stay referenced", async () => {
  const { store, design } = fixture();
  const a = await create(design, "A"),
    b = await create(design, "B");
  await design.save(a, new Uint8Array([4, 5]));
  design.execute({ type: "document.archive", id: a, archived: true });
  design.execute({ type: "document.trash", id: b });
  const hashes = design.load().documents.map((d) => d.fileHash);
  assert.deepEqual(
    designReferences(store.db).sort(),
    [...new Set(hashes)].sort(),
  );
  store.db.close();
});

test("Import accepts only .fig and at most 30 files", async () => {
  const { store, design } = fixture();
  await design.importFiles(["C:/designs/Home page.fig"], randomUUID);
  assert.equal(design.load().documents[0].title, "Home page");
  await assert.rejects(
    design.importFiles(["C:/designs/notes.txt"], randomUUID),
    /только файлы .fig/,
  );
  await assert.rejects(
    design.importFiles(
      Array.from({ length: 31 }, (_, i) => "C:/" + i + ".fig"),
      randomUUID,
    ),
    /30/,
  );
  store.db.close();
});

test("Backup validation rejects a damaged design row", async () => {
  const { store, design } = fixture();
  const id = await create(design);
  validateDesignBackup(store.db);
  store.db.prepare("UPDATE d_documents SET title='' WHERE id=?").run(id);
  assert.throws(() => validateDesignBackup(store.db), /Повреждён макет/);
  store.db.close();
});

test("The list shows a view's designs, newest edit first, filtered by title", () => {
  const d = (id: string, updatedAt: string, extra = {}) => ({
    id,
    title: id,
    fileHash: "a".repeat(64),
    size: 1,
    position: 0,
    archivedAt: null,
    trashedAt: null,
    createdAt: updatedAt,
    updatedAt,
    ...extra,
  });
  const docs = [
    d("Old screen", "2026-01-01"),
    d("New screen", "2026-02-01"),
    d("Icon", "2026-03-01", { archivedAt: "2026-03-02" }),
  ];
  assert.deepEqual(
    documentsIn(docs, "all").map((x) => x.id),
    ["New screen", "Old screen"],
  );
  assert.deepEqual(
    documentsIn(docs, "all", "old").map((x) => x.id),
    ["Old screen"],
  );
  assert.deepEqual(
    documentsIn(docs, "archive").map((x) => x.id),
    ["Icon"],
  );
});
