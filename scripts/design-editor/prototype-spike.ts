// Prototype spike (2026-12-03): writes an ON_CLICK -> NAVIGATE link into a
// frame's raw prototypeInteractions, saves, reads and saves again, and prints
// the link and the target's GUID. Result: the link is kept, but every save
// gives nodes new GUIDs, so the link points at the old one. Copy into work/op
// after npm run build:design-editor and run: bun run prototype-spike.ts
import { SceneGraph } from "@open-pencil/scene-graph";
import { exportFigFile, parseFigFile } from "@open-pencil/core/io/formats/fig";
import { FigmaAPI } from "@open-pencil/core/figma-api";
const graph = new SceneGraph();
const figma = new FigmaAPI(graph);
const a = figma.createFrame();
a.name = "Screen A";
const b = figma.createFrame();
b.name = "Screen B";
b.x = 400;
let bytes = await exportFigFile(graph);
let g2 = await parseFigFile(bytes);
const find = (g: SceneGraph, name: string) =>
  [...g.getAllNodes()].find((n) => n.name === name)!;
const A = find(g2, "Screen A"),
  B = find(g2, "Screen B");
console.log("B guid", B.source.id);
const [s, l] = B.source.id!.split(":").map(Number);
const interaction = {
  id: { sessionID: 1, localID: 9999 },
  event: { interactionType: "ON_CLICK" },
  actions: [
    {
      transitionNodeID: { sessionID: s, localID: l },
      navigationType: "NAVIGATE",
      connectionType: "INTERNAL_NODE",
      transitionType: "INSTANT_TRANSITION",
    },
  ],
  isDeleted: false,
};
g2.updateNode(A.id, {
  source: {
    ...A.source,
    fig: {
      ...A.source.fig,
      rawNodeFields: {
        ...A.source.fig.rawNodeFields,
        prototypeInteractions: [interaction],
      },
    },
  },
} as any);
bytes = await exportFigFile(g2);
const g3 = await parseFigFile(bytes);
const A3 = find(g3, "Screen A");
console.log(
  "after round trip:",
  JSON.stringify(A3.source.fig.rawNodeFields.prototypeInteractions),
);
// An edit to the frame, then another save.
g3.updateNode(A3.id, { name: "Screen A2" });
const g4 = await parseFigFile(await exportFigFile(g3));
console.log(
  "after an edit:",
  JSON.stringify(
    find(g4, "Screen A2").source.fig.rawNodeFields.prototypeInteractions,
  ),
);
console.log(
  "target guid after saves:",
  find(g4, "Screen B").source.id,
  "| new frame gets",
  (() => {
    const c = g4.createNode?.name;
    return typeof c;
  })(),
);
