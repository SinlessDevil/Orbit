// Makes tests/fixtures/styles.fig: two local paint styles (Brand/Mint, Brand/Ink)
// and a rectangle "Button" using Brand/Mint, for design-files-test.cjs.
// After npm run build:design-editor, copy it into the checkout (it resolves
// the editor's packages there) and run: cd work/op; bun run styles-fixture.ts
// ../../tests/fixtures/styles.fig
import { SceneGraph } from "@open-pencil/scene-graph";
import { exportFigFile } from "@open-pencil/core/io/formats/fig";
import { FigmaAPI } from "@open-pencil/core/figma-api";
const graph = new SceneGraph();
const figma = new FigmaAPI(graph);
const mint = figma.createPaintStyle();
mint.name = "Brand/Mint";
mint.paints = [{ type: "SOLID", color: { r: 0.37, g: 0.83, b: 0.67 } }];
const ink = figma.createPaintStyle();
ink.name = "Brand/Ink";
ink.paints = [{ type: "SOLID", color: { r: 0.07, g: 0.09, b: 0.13 } }];
const rect = figma.createRectangle();
rect.name = "Button";
rect.resize(120, 40);
rect.fillStyleId = mint.id;
await Bun.write(process.argv[2], await exportFigFile(graph));
