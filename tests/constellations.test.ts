import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { openTasks } from "./helpers/openTasks";
import { ConstellationsService } from "../src/features/constellations/application/service";
import {
  SqliteConstellationsRepository,
  constellationReferences,
  validateConstellationBackup,
} from "../src/features/constellations/infrastructure/SqliteConstellationsRepository";
import { layoutBranches } from "../src/features/constellations/domain/layout";
import { taskFileReferences } from "../src/features/tasks/infrastructure/fileReferences";
import { referencedHashes } from "../src/platform/files/main/references";
import type { FileStoragePort } from "../src/platform/files/contracts";

const file = {
  hash: "b".repeat(64),
  name: "image.png",
  size: 80,
  mime: "image/png",
  hasPreview: true,
};
const files: FileStoragePort = {
  ingest: async () => file,
  pasteImage: async () => file,
  open: async () => {},
};
function fixture() {
  const directory = path.resolve("work", "constellations-" + randomUUID()),
    store = openTasks(directory);
  return {
    directory,
    store,
    service: new ConstellationsService(
      new SqliteConstellationsRepository(store.db),
      files,
      randomUUID,
      () => new Date().toISOString(),
    ),
  };
}
test("Schema migration preserves Tasks; spaces, documents and 3D views survive reopening", () => {
  const directory = path.resolve("work", "migration-" + randomUUID());
  let store = openTasks(directory);
  const before = store.apply("board.create", { title: "Keep my tasks" });
  assert.equal(store.db.prepare("PRAGMA user_version").get()?.user_version, 1);
  let service = new ConstellationsService(
    new SqliteConstellationsRepository(store.db),
    files,
    randomUUID,
    () => new Date().toISOString(),
  );
  assert.deepEqual(store.snapshot().boards, before.boards);
  const space = service.execute({ type: "space.create", title: "Game" })
    .spaces[0];
  assert.equal(space.mode, "space");
  const child = service
    .execute({
      type: "node.create",
      spaceId: space.id,
      parentId: space.rootId,
      title: "Mechanics",
    })
    .nodes.find((n) => n.parentId)!;
  const document = JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "An idea", marks: [{ type: "bold" }] }],
      },
    ],
  });
  service.execute({ type: "node.update", id: child.id, document });
  service.execute({
    type: "node.move",
    id: child.id,
    position: { x: 123, y: -234, z: 345 },
  });
  service.execute({
    type: "space.view",
    id: space.id,
    camera: { position: [1, 2, 13], target: [0, 0, 1] },
    viewport: { x: 12, y: 23, zoom: 0.8 },
  });
  store.close();
  store = openTasks(directory);
  service = new ConstellationsService(
    new SqliteConstellationsRepository(store.db),
    files,
    randomUUID,
    () => new Date().toISOString(),
  );
  assert.equal(
    service.load().nodes.find((n) => n.id === child.id)!.document,
    document,
  );
  assert.deepEqual(
    service.load().nodes.find((n) => n.id === child.id)!.position,
    { x: 123, y: -234, z: 345 },
  );
  assert.deepEqual(service.load().spaces[0].camera, {
    position: [1, 2, 13],
    target: [0, 0, 1],
  });
  assert.deepEqual(store.snapshot().boards, before.boards);
  validateConstellationBackup(store.db);
  store.close();
});
test("Hierarchy rejects cycles, foreign parents, invalid links and deleting the root", () => {
  const { store, service } = fixture();
  const a = service.execute({ type: "space.create", title: "A" }).spaces[0];
  const b = service.execute({ type: "space.create", title: "B" }).spaces[1];
  const child = service
    .execute({
      type: "node.create",
      spaceId: a.id,
      parentId: a.rootId,
      title: "Child",
    })
    .nodes.find((n) => n.parentId)!;
  const grandchild = service
    .execute({
      type: "node.create",
      spaceId: a.id,
      parentId: child.id,
      title: "Subtree",
    })
    .nodes.find((n) => n.parentId === child.id)!;
  const sibling = service
    .execute({
      type: "node.create",
      spaceId: a.id,
      parentId: a.rootId,
      title: "Sibling",
    })
    .nodes.find((n) => n.title === "Sibling")!;
  assert.notDeepEqual(child.position, sibling.position);
  for (const command of [
    { type: "node.reparent", id: child.id, parentId: grandchild.id },
    { type: "node.reparent", id: child.id, parentId: b.rootId },
    { type: "node.reparent", id: a.rootId, parentId: child.id },
    { type: "node.create", spaceId: a.id, parentId: b.rootId, title: "Bad" },
    { type: "node.delete", id: a.rootId },
    { type: "link.create", sourceId: child.id, targetId: child.id },
    { type: "link.create", sourceId: child.id, targetId: b.rootId },
    { type: "node.move", id: child.id, position: { x: Infinity, y: 0, z: 0 } },
    {
      type: "node.update",
      id: child.id,
      document: JSON.stringify({ type: "doc", content: [{ type: "script" }] }),
    },
  ])
    assert.throws(() => service.execute(command));
  service.execute({
    type: "link.create",
    sourceId: grandchild.id,
    targetId: sibling.id,
  });
  service.execute({
    type: "link.create",
    sourceId: sibling.id,
    targetId: grandchild.id,
  });
  assert.equal(service.load().links.length, 1);
  service.execute({ type: "node.delete", id: child.id });
  assert(!service.load().nodes.some((n) => n.id === grandchild.id));
  assert.equal(service.load().links.length, 0);
  assert(service.load().nodes.some((n) => n.id === sibling.id));
  validateConstellationBackup(store.db);
  store.close();
});
test("Image references survive archive and participate in shared cleanup/backup inventory", async () => {
  const { store, service } = fixture();
  const space = service.execute({ type: "space.create", title: "Images" })
    .spaces[0];
  await service.importFiles(space.rootId, ["one.png", "duplicate.png"]);
  const attachment = service.load().attachments[0];
  assert.equal(service.load().attachments.length, 1);
  assert.equal(service.load().nodes[0].coverId, attachment.id);
  service.execute({ type: "space.update", id: space.id, archived: true });
  const sources = [
    { references: taskFileReferences, validate: () => {} },
    {
      references: constellationReferences,
      validate: validateConstellationBackup,
    },
  ];
  assert(referencedHashes(store.db, sources).has(file.hash));
  const board = store.apply("board.create", { title: "Tasks" });
  const task = store.apply("card.create", {
    listId: board.lists[0].id,
    title: "Shared image",
  }).cards[0];
  store.addAttachment(
    task.id,
    file.hash,
    file.name,
    file.size,
    file.mime,
    file.hasPreview,
  );
  service.execute({ type: "attachment.remove", id: attachment.id });
  assert.equal(service.load().nodes[0].coverId, null);
  assert(referencedHashes(store.db, sources).has(file.hash));
  assert.equal(store.db.prepare("SELECT count(*) AS n FROM blobs").get()?.n, 1);
  validateConstellationBackup(store.db);
  store.db
    .prepare("UPDATE c_nodes SET parentId=id WHERE id=?")
    .run(space.rootId);
  assert.throws(() => validateConstellationBackup(store.db));
  store.close();
});

test("Arrange: deterministic layout, root stays, positions saved atomically and undoable", () => {
  const { store, service } = fixture();
  const a = service.execute({ type: "space.create", title: "A" }).spaces[0];
  const b = service.execute({ type: "space.create", title: "B" }).spaces[1];
  let state = service.load();
  for (let i = 0; i < 3; i++) {
    state = service.execute({
      type: "node.create",
      spaceId: a.id,
      parentId: a.rootId,
      title: "Hub " + i,
    });
    const hub = state.nodes.find((n) => n.title === "Hub " + i)!;
    for (let j = 0; j < 4; j++)
      state = service.execute({
        type: "node.create",
        spaceId: a.id,
        parentId: hub.id,
        title: `Leaf ${i}.${j}`,
      });
  }
  const nodes = state.nodes.filter((n) => n.spaceId === a.id);
  const root = nodes.find((n) => !n.parentId)!;
  const layout = layoutBranches(nodes);
  assert.deepEqual(layoutBranches(nodes), layout, "same input, same layout");
  assert.equal(layout.length, nodes.length);
  assert.deepEqual(
    layout.find((p) => p.id === root.id)!.position,
    root.position,
    "the root keeps its place",
  );
  for (const p of layout)
    for (const q of layout)
      if (p !== q)
        assert(
          Math.hypot(
            p.position.x - q.position.x,
            p.position.y - q.position.y,
            p.position.z - q.position.z,
          ) > 100,
          "spheres do not overlap",
        );

  const before = nodes.map((n) => ({ id: n.id, position: n.position }));
  // A node of another space makes the whole command fail: nothing moves.
  assert.throws(() =>
    service.execute({
      type: "nodes.move",
      spaceId: a.id,
      positions: [...layout, { id: b.rootId, position: { x: 1, y: 1, z: 1 } }],
    }),
  );
  assert.throws(() =>
    service.execute({
      type: "nodes.move",
      spaceId: a.id,
      positions: [layout[1], layout[1]],
    }),
  );
  const unchanged = service.load().nodes;
  for (const p of before)
    assert.deepEqual(
      unchanged.find((n) => n.id === p.id)!.position,
      p.position,
    );

  service.execute({ type: "nodes.move", spaceId: a.id, positions: layout });
  for (const p of layout)
    assert.deepEqual(
      service.load().nodes.find((n) => n.id === p.id)!.position,
      p.position,
    );
  // Undo is the same command with the previous positions.
  service.execute({ type: "nodes.move", spaceId: a.id, positions: before });
  for (const p of before)
    assert.deepEqual(
      service.load().nodes.find((n) => n.id === p.id)!.position,
      p.position,
    );
  store.close();
});
