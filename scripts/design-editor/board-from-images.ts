// Builds a design board (.fig) from images: each section is a titled row of
// frames, one frame per image at its own size with the image as its fill,
// named after it (the editor shows the name above the frame) — like a Figma board of screens and asset sheets. The result
// is imported into Design with the MCP tool design_import. Runs on the
// editor's own packages: copy into work/op after npm run build:design-editor
// and run: bun run board-from-images.ts <spec.json> <out.fig>
// spec: { "title": "...", "sections": [ { "title": "...", "columns": 3,
//          "images": [ { "name": "01 Home", "path": "C:/.../01-home.png" } ] } ] }
import { SceneGraph } from "@open-pencil/scene-graph";
import { exportFigFile } from "@open-pencil/core/io/formats/fig";
import { FigmaAPI } from "@open-pencil/core/figma-api";

interface Spec {
  title: string;
  sections: {
    title: string;
    columns?: number;
    images: { name: string; path: string }[];
  }[];
}

const [specFile, out] = process.argv.slice(2);
const spec = (await Bun.file(specFile).json()) as Spec;
const graph = new SceneGraph();
const figma = new FigmaAPI(graph);
await figma.loadFontAsync({ family: "Inter", style: "Bold" });
await figma.loadFontAsync({ family: "Inter", style: "Regular" });

/** Width and height of a PNG from its header. */
function pngSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}
const text = (
  value: string,
  size: number,
  bold: boolean,
  x: number,
  y: number,
) => {
  const t = figma.createText();
  t.fontName = { family: "Inter", style: bold ? "Bold" : "Regular" };
  t.characters = value;
  t.fontSize = size;
  t.x = x;
  t.y = y;
  t.fills = [{ type: "SOLID", color: { r: 0.86, g: 0.88, b: 0.92 } }];
  return t;
};

// The editor, like Figma, shows each frame's name above it: no extra labels.
const GAP = 160,
  LABEL = 0;
text(spec.title, 96, true, 0, -260);
let y = 0;
for (const section of spec.sections) {
  text(section.title, 64, true, 0, y);
  y += 200;
  const columns = section.columns ?? 3;
  let rowHeight = 0,
    x = 0;
  for (const [index, image] of section.images.entries()) {
    if (index && index % columns === 0) {
      y += rowHeight + LABEL + GAP;
      x = 0;
      rowHeight = 0;
    }
    const bytes = new Uint8Array(await Bun.file(image.path).arrayBuffer());
    const { width, height } = pngSize(bytes);
    const fill = figma.createImage(bytes);
    const frame = figma.createFrame();
    frame.name = image.name;
    frame.resize(width, height);
    frame.x = x;
    frame.y = y + LABEL;
    frame.fills = [{ type: "IMAGE", imageHash: fill.hash, scaleMode: "FILL" }];
    x += width + GAP;
    rowHeight = Math.max(rowHeight, height);
  }
  y += rowHeight + LABEL + GAP * 3;
}
await Bun.write(out, await exportFigFile(graph));
console.log("wrote " + out);
