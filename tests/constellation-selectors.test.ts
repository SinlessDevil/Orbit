import test from "node:test";
import assert from "node:assert/strict";
import type {
  ConstellationSnapshot,
  IdeaNode,
  IdeaSpace,
} from "../src/features/constellations/contracts";
import {
  breadcrumbsOf,
  openSpace,
  scopeNodesOf,
  scopeOf,
  searchNodes,
  selectConstellationView,
} from "../src/features/constellations/presentation/constellationSelectors";

const node = (id: string, parentId: string | null, title = id): IdeaNode => ({
  id,
  spaceId: "s1",
  parentId,
  title,
  document: "",
  color: "violet",
  position: { x: 0, y: 0, z: 0 },
  coverId: null,
  createdAt: "",
  updatedAt: "",
});
const space = (id: string, archived = false): IdeaSpace => ({
  id,
  title: id,
  favorite: false,
  archived,
  rootId: "root",
  createdAt: "",
  updatedAt: "",
  viewport: { x: 0, y: 0, zoom: 1 },
  camera: null,
  mode: "space",
});
// root -> hub -> leaf, root -> other
const nodes = [
  node("root", null),
  node("hub", "root", "Персонажи"),
  node("leaf", "hub", "Молодые"),
  node("other", "root"),
];
const data: ConstellationSnapshot = {
  spaces: [space("old", true), space("s1")],
  nodes,
  links: [
    { id: "l1", spaceId: "s1", sourceId: "leaf", targetId: "other" },
    { id: "l2", spaceId: "s1", sourceId: "hub", targetId: "leaf" },
  ],
  attachments: [],
  lastSpaceId: null,
} as ConstellationSnapshot;

test("Открытое пространство пропускает архивные", () => {
  assert.equal(openSpace(data, "old")?.id, "s1");
  assert.equal(openSpace(data, "s1")?.id, "s1");
});

test("Область по умолчанию — корень; крошки от корня до области", () => {
  const sp = openSpace(data, "s1");
  assert.equal(scopeOf(nodes, null, sp)?.id, "root");
  const hub = scopeOf(nodes, "hub", sp);
  assert.deepEqual(
    breadcrumbsOf(nodes, hub).map((n) => n.id),
    ["root", "hub"],
  );
  assert.deepEqual(
    scopeNodesOf(nodes, hub).map((n) => n.id),
    ["hub", "leaf"],
  );
});

test("Поиск без учёта регистра; пустой запрос ничего не находит", () => {
  assert.deepEqual(
    searchNodes(nodes, " молод ").map((n) => n.id),
    ["leaf"],
  );
  assert.deepEqual(searchNodes(nodes, "  "), []);
});

test("Узел нельзя перенести под себя или своих потомков; связи — в пределах области", () => {
  const scopeNodes = scopeNodesOf(nodes, nodes[1]);
  const view = selectConstellationView(
    data,
    { spaceId: "s1", selectedId: "hub", scopeId: "hub", query: "" },
    nodes,
    scopeNodes,
  );
  assert.deepEqual(
    view.parentOptions.map((n) => n.id),
    ["root", "other"],
  );
  assert.deepEqual(
    view.links.map((l) => l.id),
    ["l2"],
  );
  assert.deepEqual(
    view.selectedLinks.map((l) => l.id),
    ["l2"],
  );
});
