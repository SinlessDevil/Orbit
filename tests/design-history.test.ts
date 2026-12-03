// Design save history: migration 5 → 6, the 10-minute interval, restoring a
// version, history references and pictures of stored files.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  SqliteDesignRepository,
  designReferences,
  validateDesignBackup,
} from "../src/features/design/infrastructure/SqliteDesignRepository";
import { create, fixture, now, testClock, version } from "./helpers/openDesign";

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
