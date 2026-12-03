// Each section decides which of its items can be linked (presentation/
// linkTargets.ts); the shell only gathers them.
import test from "node:test";
import assert from "node:assert/strict";
import type { Snapshot } from "../src/features/tasks/model";
import type { WorldSnapshot } from "../src/features/worlds/contracts";
import type { DesignDocument } from "../src/features/design/contracts";
import type { Note } from "../src/features/notes/contracts";
import {
  cardLinkTargets,
  cardLocation,
} from "../src/features/tasks/presentation/linkTargets";
import {
  starLinkTargets,
  starLocation,
} from "../src/features/worlds/presentation/linkTargets";
import {
  designLinkTargets,
  isLinkableDesign,
} from "../src/features/design/presentation/linkTargets";
import {
  isLinkableNote,
  noteLinkTargets,
} from "../src/features/notes/presentation/linkTargets";

test("Cards: no templates; archived with their list or board; open on their board", () => {
  const tasks = {
    boards: [
      { id: "b1", title: "Game", archived: false },
      { id: "b2", title: "Old", archived: true },
    ],
    lists: [
      { id: "l1", boardId: "b1", title: "To do", archived: false },
      { id: "l2", boardId: "b2", title: "Done", archived: false },
    ],
    cards: [
      {
        id: "c1",
        listId: "l1",
        title: "Menu",
        done: true,
        archived: false,
        isTemplate: false,
      },
      {
        id: "c2",
        listId: "l2",
        title: "Intro",
        done: false,
        archived: false,
        isTemplate: false,
      },
      {
        id: "c3",
        listId: "l1",
        title: "Bug report",
        done: false,
        archived: false,
        isTemplate: true,
      },
    ],
  } as unknown as Snapshot;
  assert.deepEqual(cardLinkTargets(tasks), [
    {
      kind: "card",
      id: "c1",
      title: "Menu",
      context: "Game / To do",
      done: true,
      archived: false,
    },
    {
      kind: "card",
      id: "c2",
      title: "Intro",
      context: "Old / Done",
      done: false,
      archived: true,
    },
  ]);
  assert.deepEqual(cardLocation(tasks, "c2"), { boardId: "b2", cardId: "c2" });
  assert.equal(cardLocation(tasks, "gone"), null);
});

test("Stars, designs and notes: archived with their world; trash and templates are not linkable", () => {
  const world = {
    spaces: [{ id: "s1", title: "Space game", rootId: "n1", archived: true }],
    nodes: [{ id: "n1", spaceId: "s1", title: "Root" }],
  } as unknown as WorldSnapshot;
  assert.deepEqual(starLinkTargets(world), [
    {
      kind: "star",
      id: "n1",
      title: "Root",
      context: "Space game",
      archived: true,
    },
  ]);
  assert.deepEqual(starLocation(world, "n1"), {
    spaceId: "s1",
    rootId: "n1",
    nodeId: "n1",
  });

  const designs = [
    { id: "d1", title: "Login", archivedAt: null, trashedAt: null },
    {
      id: "d2",
      title: "Old",
      archivedAt: "2026-12-01",
      trashedAt: "2026-12-02",
    },
  ] as unknown as DesignDocument[];
  assert.deepEqual(
    designLinkTargets(designs, "Design").map((d) => d.id),
    ["d1"],
  );
  assert.equal(isLinkableDesign(designs, "d2"), false);

  const notes = [
    {
      id: "a",
      title: "",
      plainText: "",
      isTemplate: false,
      archivedAt: "x",
      trashedAt: null,
    },
    {
      id: "b",
      title: "Template",
      plainText: "",
      isTemplate: true,
      archivedAt: null,
      trashedAt: null,
    },
    {
      id: "c",
      title: "Gone",
      plainText: "",
      isTemplate: false,
      archivedAt: null,
      trashedAt: "x",
    },
  ] as unknown as Note[];
  assert.deepEqual(
    noteLinkTargets(notes, { untitled: "Untitled", context: "Note" }),
    [
      {
        kind: "note",
        id: "a",
        title: "Untitled",
        context: "Note",
        archived: true,
      },
    ],
  );
  assert.equal(isLinkableNote(notes, "c"), false);
});
