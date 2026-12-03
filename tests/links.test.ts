import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { openTasks } from "./helpers/openTasks";
import { WorldsService } from "../src/features/worlds/application/service";
import {
  SqliteWorldsRepository,
  validateWorldBackup,
} from "../src/features/worlds/infrastructure/SqliteWorldsRepository";
import { noteDocument } from "../src/features/notes/domain/document";
import { linkedDocument } from "../src/platform/links/document";
import { resolveLink, searchTargets } from "../src/platform/links/targets";
import type { WorkspaceLinkTarget } from "../src/platform/links/contracts";
import type { FileStoragePort } from "../src/platform/files/contracts";

const noFiles: FileStoragePort = {
  ingest: async () => {
    throw new Error("unused");
  },
  pasteImage: async () => null,
  open: async () => {},
};
const withLink = (kind: string, id = randomUUID(), title = "Login screen") =>
  JSON.stringify({
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "See " },
          { type: "noteLink", attrs: { kind, id, title } },
        ],
      },
    ],
  });

test("Task, star and note documents accept links to every section, nothing else", () => {
  for (const kind of ["note", "card", "star", "design"]) {
    assert.ok(linkedDocument.safeParse(withLink(kind)).success, kind);
    assert.ok(noteDocument.safeParse(withLink(kind)).success, kind);
  }
  assert.equal(linkedDocument.safeParse(withLink("board")).success, false);
  assert.equal(
    linkedDocument.safeParse(withLink("design", "not-an-id")).success,
    false,
  );
  assert.equal(
    linkedDocument.safeParse(withLink("design", randomUUID(), "x".repeat(201)))
      .success,
    false,
  );
});

test("A task description keeps a link to a design through save and reopening", () => {
  const directory = path.resolve("work", "links-tasks-" + randomUUID());
  const store = openTasks(directory);
  const s = store.apply("board.create", { title: "Game" });
  const list = s.lists.find((l) => l.boardId === s.boards[0].id)!;
  const card = store
    .apply("card.create", { listId: list.id, title: "Build login" })
    .cards.find((c) => c.title === "Build login")!;
  const description = withLink("design");
  store.apply("card.update", { id: card.id, description });
  assert.throws(() =>
    store.apply("card.update", {
      id: card.id,
      description: withLink("design", "bad"),
    }),
  );
  store.db.close();
  const reopened = openTasks(directory);
  assert.equal(
    reopened.apply("settings.update", {}).cards.find((c) => c.id === card.id)
      ?.description,
    description,
  );
  reopened.db.close();
});

test("A star text keeps a link to a design and the backup stays valid", () => {
  const store = openTasks(path.resolve("work", "links-worlds-" + randomUUID()));
  const worlds = new WorldsService(
    new SqliteWorldsRepository(store.db),
    noFiles,
    randomUUID,
    () => new Date().toISOString(),
  );
  const space = worlds.execute({ type: "space.create", title: "Ideas" })
    .spaces[0];
  const star = worlds
    .execute({
      type: "node.create",
      spaceId: space.id,
      parentId: space.rootId,
      title: "Menu",
    })
    .nodes.find((n) => n.parentId)!;
  const document = withLink("design");
  worlds.execute({ type: "node.update", id: star.id, document });
  assert.equal(
    worlds.load().nodes.find((n) => n.id === star.id)?.document,
    document,
  );
  validateWorldBackup(store.db);
  store.db.close();
});

test("Links resolve to the live title; search skips archived items and the item itself", () => {
  const card = randomUUID(),
    design = randomUUID(),
    archived = randomUUID();
  const targets: WorkspaceLinkTarget[] = [
    { kind: "card", id: card, title: "Login flow", context: "Game / Doing" },
    { kind: "design", id: design, title: "Login screen", context: "Design" },
    {
      kind: "design",
      id: archived,
      title: "Old login",
      context: "Design",
      archived: true,
    },
  ];
  assert.deepEqual(resolveLink(targets, "design", design, "old"), {
    title: "Login screen",
    state: "ok",
  });
  assert.equal(resolveLink(targets, "design", archived, "x").state, "archived");
  assert.deepEqual(resolveLink(targets, "design", randomUUID(), "Gone"), {
    title: "Gone",
    state: "missing",
  });
  assert.deepEqual(
    searchTargets(targets, "LOGIN", { kind: "card", id: card }).map(
      (x) => x.id,
    ),
    [design],
  );
});
