// Makes tests/fixtures/text.fig: a text layer "Greeting" whose second "Play"
// is bold, and "Footer" without a match, for the text replacement in
// design-files-test.cjs. Copy into work/op after npm run build:design-editor
// and run: bun run text-fixture.ts ../../tests/fixtures/text.fig
import { SceneGraph } from "@open-pencil/scene-graph";
import { exportFigFile } from "@open-pencil/core/io/formats/fig";
import { FigmaAPI } from "@open-pencil/core/figma-api";
const graph = new SceneGraph();
const figma = new FigmaAPI(graph);
await figma.loadFontAsync({ family: "Inter", style: "Regular" });
await figma.loadFontAsync({ family: "Inter", style: "Bold" });
const t = figma.createText();
t.name = "Greeting";
t.characters = "Play the game. Play again!";
t.setRangeFontName(15, 19, { family: "Inter", style: "Bold" });
const u = figma.createText();
u.name = "Footer";
u.characters = "No match here";
u.y = 80;
await Bun.write(process.argv[2], await exportFigFile(graph));
