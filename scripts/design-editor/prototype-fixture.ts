// Makes tests/fixtures/prototype.fig: frames "Home" and "Details"; a click on
// Home's "Open" button leads to Details, as Figma writes the link. For the
// Prototype tab in design-files-test.cjs. Copy into work/op after
// npm run build:design-editor and run:
// bun run prototype-fixture.ts ../../tests/fixtures/prototype.fig
import { SceneGraph } from "@open-pencil/scene-graph";
import { exportFigFile } from "@open-pencil/core/io/formats/fig";
import { FigmaAPI } from "@open-pencil/core/figma-api";
const graph = new SceneGraph();
const figma = new FigmaAPI(graph);
const fill = (r: number, g: number, b: number) => [
  { type: "SOLID" as const, color: { r, g, b } },
];
const home = figma.createFrame();
home.name = "Home";
home.resize(360, 640);
home.fills = fill(0.1, 0.12, 0.2);
const button = figma.createRectangle();
button.name = "Open";
button.resize(200, 60);
button.x = 80;
button.y = 500;
button.fills = fill(0.2, 0.7, 0.5);
home.appendChild(button);
const details = figma.createFrame();
details.name = "Details";
details.resize(360, 640);
details.x = 480;
details.fills = fill(0.3, 0.2, 0.4);
const [sessionID, localID] = details.id.split(":").map(Number);
const node = graph.getNode(button.id)!;
graph.updateNode(button.id, {
  source: {
    ...node.source,
    fig: {
      ...node.source.fig,
      rawNodeFields: {
        ...node.source.fig.rawNodeFields,
        prototypeInteractions: [
          {
            id: { sessionID: 1, localID: 900 },
            event: { interactionType: "ON_CLICK" },
            actions: [
              {
                transitionNodeID: { sessionID, localID },
                navigationType: "NAVIGATE",
                connectionType: "INTERNAL_NODE",
                transitionType: "INSTANT_TRANSITION",
              },
            ],
            isDeleted: false,
          },
        ],
      },
    },
  },
} as never);
await Bun.write(process.argv[2], await exportFigFile(graph));
