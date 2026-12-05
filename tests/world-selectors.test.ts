import test from "node:test";
import assert from "node:assert/strict";
import type {
  WorldSnapshot,
  IdeaNode,
  IdeaSpace,
} from "../src/features/worlds/contracts";
import {
  breadcrumbsOf,
  openSpace,
  scopeNodesOf,
  scopeOf,
  searchNodes,
  selectWorldView,
} from "../src/features/worlds/presentation/worldSelectors";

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
const data: WorldSnapshot = {
  spaces: [space("old", true), space("s1")],
  nodes,
  links: [
    { id: "l1", spaceId: "s1", sourceId: "leaf", targetId: "other" },
    { id: "l2", spaceId: "s1", sourceId: "hub", targetId: "leaf" },
  ],
  attachments: [],
  lastSpaceId: null,
} as WorldSnapshot;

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
  const view = selectWorldView(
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

test("A world reads as a document: numbered sections in tree order, cover image first", async () => {
  const { worldDocument } =
    await import("../src/features/worlds/presentation/worldDocument");
  const at = (n: IdeaNode, createdAt: string) => ({ ...n, createdAt });
  const nodes = [
    node("root", null, "Игра"),
    at(node("b2", "root", "Экономика"), "2"),
    at(node("b1", "root", "Концепция"), "1"),
    at(node("l1", "b1", "Аудитория"), "3"),
    at(node("d1", "l1", "Возраст"), "4"),
    { ...at(node("l2", "b2", "Монеты"), "5"), coverId: "a2" },
    node("other", null, "Другой мир"),
  ];
  const file = (id: string, nodeId: string, mime: string, name = id) => ({
    id,
    nodeId,
    hash: id.padStart(64, "0"),
    name,
    size: 1,
    mime,
    hasPreview: true,
    createdAt: "",
  });
  const doc = worldDocument(
    nodes,
    [
      file("a1", "l2", "image/png"),
      file("a2", "l2", "image/png"),
      file("a3", "l2", "application/pdf", "rules.pdf"),
    ],
    "root",
  )!;
  assert.equal(doc.title.node.title, "Игра");
  assert.deepEqual(
    doc.sections.map((s) => [s.number, s.node.title, s.depth]),
    [
      ["1", "Концепция", 1],
      ["1.1", "Аудитория", 2],
      ["1.1.1", "Возраст", 3],
      ["2", "Экономика", 1],
      ["2.1", "Монеты", 2],
    ],
  );
  const coins = doc.sections.find((s) => s.node.id === "l2")!;
  assert.deepEqual(
    coins.images.map((a) => a.id),
    ["a2", "a1"],
  );
  assert.deepEqual(
    coins.files.map((a) => a.name),
    ["rules.pdf"],
  );
  // A branch reads on its own; an unknown star has no document.
  assert.deepEqual(
    worldDocument(nodes, [], "b1")!.sections.map((s) => s.number),
    ["1", "1.1"],
  );
  assert.equal(worldDocument(nodes, [], "missing"), null);
});

test("A document section lists its star's extra links both ways, with section numbers", async () => {
  const { worldDocument } =
    await import("../src/features/worlds/presentation/worldDocument");
  const at = (n: IdeaNode, createdAt: string) => ({ ...n, createdAt });
  const nodes = [
    node("root", null, "Игра"),
    at(node("b1", "root", "Структура"), "1"),
    at(node("l1", "b1", "Переход"), "2"),
    at(node("l2", "b1", "3D-финал"), "3"),
    at(node("b2", "root", "Вопросы"), "4"),
    at(node("l3", "b2", "Грани"), "5"),
  ];
  const link = (
    id: string,
    sourceId: string,
    targetId: string,
    label = "",
  ) => ({
    id,
    spaceId: "s1",
    sourceId,
    targetId,
    label,
  });
  const links = [
    link("k1", "l1", "l2", "требует"),
    link("k2", "l3", "l2", "уточняет"),
    link("k3", "l2", "root"),
  ];
  const doc = worldDocument(nodes, [], "root", links)!;
  const of = (id: string) =>
    (id === "root"
      ? doc.title
      : doc.sections.find((s) => s.node.id === id)!
    ).links.map((l) => [l.direction, l.label, l.number, l.node.title]);
  assert.deepEqual(of("l1"), [["out", "требует", "1.2", "3D-финал"]]);
  assert.deepEqual(of("l2"), [
    ["out", "", "", "Игра"],
    ["in", "требует", "1.1", "Переход"],
    ["in", "уточняет", "2.1", "Грани"],
  ]);
  assert.deepEqual(of("root"), [["in", "", "1.2", "3D-финал"]]);
  // Read from a branch, a star outside it has no number.
  const branch = worldDocument(nodes, [], "b1", links)!;
  assert.deepEqual(
    branch.sections
      .find((s) => s.node.id === "l2")!
      .links.map((l) => [l.node.title, l.number]),
    [
      ["Игра", null],
      ["Переход", "1"],
      ["Грани", null],
    ],
  );
});
