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
  isAllowedFrameNavigation,
  isEditorDownload,
  isEditorPermission,
} from "../src/platform/design-editor/frameRules";
import {
  documentsIn,
  viewCounts,
} from "../src/features/design/presentation/designSelectors";
import type { FileStoragePort } from "../src/platform/files/contracts";
import {
  designState,
  needsVersion,
  titleFromFileName,
} from "../src/features/design/domain/rules";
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
      // Like the real port: a saved file carries a picture, the blank does not.
      hasPreview: bytes.length > 3,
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
    extractPreview: async (hash) => (blobs.get(hash)?.length ?? 0) > 3,
  };
  return port;
}
const now = () => new Date().toISOString();
/** A clock the test moves forward. */
function testClock(start = "2026-12-03T10:00:00.000Z") {
  let at = Date.parse(start);
  return {
    now: () => new Date(at).toISOString(),
    advance: (minutes: number) => {
      at += minutes * 60 * 1000;
    },
  };
}
function open(directory: string, clock: () => string = now) {
  const store = openTasks(directory);
  new SqliteWorldsRepository(store.db);
  new SqliteNotesRepository(store.db);
  const design = new DesignService(
    new SqliteDesignRepository(store.db),
    memoryFiles(),
    clock,
    randomUUID,
  );
  return { store, design };
}
const fixture = (clock?: () => string) =>
  open(path.resolve("work", "design-" + randomUUID()), clock);
const version = (db: DatabaseSync) =>
  db.prepare("PRAGMA user_version").get()?.user_version;
async function create(design: DesignService, title = "Screen") {
  const id = randomUUID();
  await design.create(id, title);
  return id;
}

test("Migration 4 → 6 keeps Tasks, Worlds and Notes; designs survive reopening", async () => {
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
    randomUUID,
  );
  assert.equal(version(first.db), 6);
  const id = await create(design, "Login");
  first.db.close();

  const second = open(directory);
  assert.equal(version(second.store.db), 6);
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
    hasPreview: false,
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

test("Migration 5 → 6 keeps existing designs and adds the history", async () => {
  const { store, design } = fixture();
  const id = await create(design, "Kept");
  store.db.exec("DROP TABLE d_versions;PRAGMA user_version=5;");
  new SqliteDesignRepository(store.db);
  assert.equal(version(store.db), 6);
  assert.deepEqual(
    design.load().documents.map((d) => d.title),
    ["Kept"],
  );
  assert.deepEqual(await design.versions(id), []);
  store.db.close();
});

test("Saving keeps the replaced file in the history at most every 10 minutes", async () => {
  const clock = testClock();
  const { store, design } = fixture(clock.now);
  const id = await create(design);
  const blank = design.load().documents[0].fileHash;
  await design.save(id, new Uint8Array([1, 1, 1, 1]));
  const first = design.load().documents[0].fileHash;
  clock.advance(3);
  await design.save(id, new Uint8Array([2, 2, 2, 2]));
  assert.deepEqual(
    (await design.versions(id)).map((v) => v.fileHash),
    [blank],
  );
  clock.advance(10);
  await design.save(id, new Uint8Array([3, 3, 3, 3]));
  const history = await design.versions(id);
  assert.equal(history.length, 2);
  assert.notEqual(history[0].fileHash, first); // the 3-minute file was replaced
  assert.equal(history[1].fileHash, blank);
  store.db.close();
});

test("Restoring a version keeps the current file in the history", async () => {
  const clock = testClock();
  const { store, design } = fixture(clock.now);
  const id = await create(design);
  const blank = design.load().documents[0].fileHash;
  await design.save(id, new Uint8Array([5, 5, 5, 5]));
  const edited = design.load().documents[0].fileHash;
  const [old] = await design.versions(id);
  clock.advance(1);
  design.execute({ type: "version.restore", id, versionId: old.id });
  assert.equal(design.load().documents[0].fileHash, blank);
  assert.ok((await design.versions(id)).some((v) => v.fileHash === edited));
  assert.throws(
    () =>
      design.execute({
        type: "version.restore",
        id,
        versionId: randomUUID(),
      }),
    /Версия макета не найдена/,
  );
  design.execute({ type: "document.trash", id });
  assert.throws(
    () => design.execute({ type: "version.restore", id, versionId: old.id }),
    /в корзине/,
  );
  store.db.close();
});

test("History files stay referenced and leave with their design", async () => {
  const clock = testClock();
  const { store, design } = fixture(clock.now);
  const id = await create(design);
  const blank = design.load().documents[0].fileHash;
  await design.save(id, new Uint8Array([7, 7, 7, 7]));
  assert.ok(designReferences(store.db).includes(blank));
  validateDesignBackup(store.db);
  design.execute({ type: "document.trash", id });
  design.execute({ type: "document.delete", id });
  assert.deepEqual(designReferences(store.db), []);
  assert.equal(
    store.db.prepare("SELECT COUNT(*) AS n FROM d_versions").get()?.n,
    0,
  );
  store.db.close();
});

test("Loading adds pictures the stored files carry", async () => {
  const { store, design } = fixture();
  await create(design);
  assert.equal(design.load().documents[0].hasPreview, false); // blank: none
  const id = design.load().documents[0].id;
  await design.save(id, new Uint8Array([8, 8, 8, 8]));
  assert.equal(design.load().documents[0].hasPreview, true);
  store.db
    .prepare("UPDATE blobs SET hasPreview=0 WHERE hash=?")
    .run(design.load().documents[0].fileHash);
  assert.equal((await design.refreshPreviews()).documents[0].hasPreview, true);
  store.db.close();
});

test("Rules: titles from file names, the 10-minute history interval, states", () => {
  assert.equal(titleFromFileName("Home page.fig"), "Home page");
  assert.equal(titleFromFileName("  .fig"), "Design");
  assert.equal(titleFromFileName("x".repeat(300) + ".fig").length, 200);
  assert.equal(needsVersion(null, "2026-12-03T10:00:00.000Z"), true);
  assert.equal(
    needsVersion("2026-12-03T10:00:00.000Z", "2026-12-03T10:09:59.000Z"),
    false,
  );
  assert.equal(
    needsVersion("2026-12-03T10:00:00.000Z", "2026-12-03T10:10:00.000Z"),
    true,
  );
  assert.equal(designState({ archivedAt: "a", trashedAt: "b" }), "trashed");
  assert.equal(designState({ archivedAt: "a", trashedAt: null }), "archived");
});

test("Commands reject bad input and keep the data unchanged", async () => {
  const { store, design } = fixture();
  const id = await create(design, "Kept");
  for (const bad of [
    { type: "document.rename", id, title: "   " },
    { type: "document.rename", id, title: "x".repeat(201) },
    { type: "document.rename", id: "not-an-id", title: "X" },
    { type: "document.archive", id, archived: "yes" },
    { type: "document.unknown", id },
    { type: "document.trash", id, extra: 1 },
  ])
    assert.throws(() => design.execute(bad));
  await assert.rejects(design.create(randomUUID(), ""));
  await assert.rejects(design.save(id, "bytes"));
  assert.deepEqual(
    design.load().documents.map((d) => [d.title, d.trashedAt]),
    [["Kept", null]],
  );
  store.db.close();
});

test("Archive twice is a no-op; restore from the trash puts the design on top", async () => {
  const { store, design } = fixture();
  const a = await create(design, "A"),
    b = await create(design, "B");
  design.execute({ type: "document.archive", id: a, archived: true });
  const archived = design.load().documents.find((d) => d.id === a)!;
  design.execute({ type: "document.archive", id: a, archived: true });
  assert.equal(
    design.load().documents.find((d) => d.id === a)!.archivedAt,
    archived.archivedAt,
  );
  design.execute({ type: "document.trash", id: b });
  design.execute({ type: "document.restore", id: b });
  const docs = design.load().documents;
  assert.equal(
    docs.find((d) => d.id === b)!.position,
    Math.min(...docs.map((d) => d.position)),
  );
  assert.throws(
    () => design.execute({ type: "document.restore", id: b }),
    /не в корзине/,
  );
  store.db.close();
});

test("only the design editor frame gets clipboard, fonts and its own downloads", () => {
  assert.equal(
    isEditorPermission("clipboard-read", "room-design://editor/"),
    true,
  );
  assert.equal(
    isEditorPermission("local-fonts", "room-design://editor/?lang=ru"),
    true,
  );
  assert.equal(
    isEditorPermission("clipboard-read", "room://app/index.html"),
    false,
  );
  assert.equal(
    isEditorPermission("clipboard-read", "room-preview://html/abc"),
    false,
  );
  assert.equal(isEditorPermission("media", "room-design://editor/"), false);
  assert.equal(isEditorPermission("local-fonts", undefined), false);
  assert.equal(isEditorDownload("blob:room-design://editor/1f2e"), true);
  assert.equal(isEditorDownload("blob:room://app/1f2e"), false);
  assert.equal(isEditorDownload("https://example.com/a.png"), false);
  const editor = "room-design://editor/?embedder=room%3A%2F%2Fapp";
  assert.equal(isAllowedFrameNavigation("about:blank", editor), true);
  assert.equal(isAllowedFrameNavigation("", "room-preview://html/abc"), true);
  assert.equal(
    isAllowedFrameNavigation(editor, "room-design://editor/?x=1"),
    true,
  );
  assert.equal(
    isAllowedFrameNavigation(editor, "room-preview://html/abc"),
    false,
  );
  assert.equal(
    isAllowedFrameNavigation(editor, "room://app/index.html"),
    false,
  );
  assert.equal(isAllowedFrameNavigation(editor, "https://example.com/"), false);
  assert.equal(isAllowedFrameNavigation("about:blank", "file:///C:/"), false);
  assert.equal(isAllowedFrameNavigation(editor, "about:blank"), true);
});
