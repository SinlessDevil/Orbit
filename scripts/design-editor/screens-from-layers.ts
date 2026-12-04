// Builds a design (.fig) of screens laid out from layers: each screen is a
// frame holding its sprites as image layers (position, size, order, mirror,
// hidden), live text layers (font, size, color, alignment, shadow)
// and outlined rectangles. Optional reference images go in a row below, so
// the layout can be compared with the mockups it follows. Imported into
// Design with the MCP tool design_import. Runs on the editor's own packages:
// copy into work/op after npm run build:design-editor and run:
//   bun run screens-from-layers.ts <spec.json> <out.fig>
// spec: { title, styles: { key: [family, style, "#rrggbb", shadow "#rrggbb" | null] },
//   fonts?: { "Family|Style": "C:/Windows/Fonts/file.ttf" },
//   screens: [ { name, size: [w, h], reference?,
//     layers: [ { name, path, x, y, width, height, z, flip_x?, hidden? }
//              | { name, rect: [x, y, w, h], radius, stroke, weight, z } ],
//     texts: [ { text, style, size, box: [x, y, w, h], align: "left" | "center", z } ] } ] }
// Text is one line, centered vertically in its box, shrunk to fit its width.
import { SceneGraph } from "@open-pencil/scene-graph";
import { exportFigFile } from "@open-pencil/core/io/formats/fig";
import { FigmaAPI } from "@open-pencil/core/figma-api";
import { fontManager } from "@open-pencil/core/text";

type Style = [string, string, string, string | null];
interface Spec {
  title: string;
  styles: Record<string, Style>;
  fonts?: Record<string, string>;
  screens: {
    name: string;
    size: [number, number];
    reference?: string;
    layers: Record<string, any>[];
    texts: Record<string, any>[];
  }[];
}

const [specFile, out] = process.argv.slice(2);
const spec = (await Bun.file(specFile).json()) as Spec;
// Installed fonts the text uses, read from their files (the app's editor
// finds the same fonts on this machine).
fontManager.setHostFontLoader(async (family, style) => {
  // The editor asks for an italic face as "Regular Italic".
  const file =
    spec.fonts?.[family + "|" + style] ??
    spec.fonts?.[family + "|" + style.replace(/^Regular /, "")];
  return file ? await Bun.file(file).arrayBuffer() : null;
});
const graph = new SceneGraph();
const figma = new FigmaAPI(graph);
await figma.loadFontAsync({ family: "Inter", style: "Bold" });
for (const [family, style] of Object.values(spec.styles))
  await figma.loadFontAsync({ family, style });

const rgb = (hex: string) => ({
  r: parseInt(hex.slice(1, 3), 16) / 255,
  g: parseInt(hex.slice(3, 5), 16) / 255,
  b: parseInt(hex.slice(5, 7), 16) / 255,
});
const images = new Map<string, string>();
async function imageHash(path: string) {
  if (!images.has(path)) {
    const bytes = new Uint8Array(await Bun.file(path).arrayBuffer());
    images.set(path, figma.createImage(bytes).hash);
  }
  return images.get(path)!;
}
function pngSize(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

const title = figma.createText();
title.fontName = { family: "Inter", style: "Bold" };
title.characters = spec.title;
title.fontSize = 96;
title.y = -260;
title.fills = [{ type: "SOLID", color: { r: 0.86, g: 0.88, b: 0.92 } }];

const GAP = 160,
  COLUMNS = 3;
let maxBottom = 0;
for (const [i, screen] of spec.screens.entries()) {
  const [w, h] = screen.size;
  const frame = figma.createFrame();
  frame.name = screen.name;
  frame.resize(w, h);
  frame.x = (i % COLUMNS) * (w + GAP);
  frame.y = Math.floor(i / COLUMNS) * (h + GAP);
  frame.clipsContent = true;
  frame.fills = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }];
  maxBottom = Math.max(maxBottom, frame.y + h);
  const items = [
    ...screen.layers.map((l) => ({ kind: "layer", z: l.z, it: l })),
    ...screen.texts.map((t) => ({ kind: "text", z: t.z, it: t })),
  ].sort((a, b) => a.z - b.z);
  for (const { kind, it } of items) {
    if (kind === "text") {
      const [family, style, color, shadow] = spec.styles[it.style];
      const [bx, by, bw, bh] = it.box;
      const t = figma.createText();
      frame.appendChild(t);
      t.fontName = { family, style };
      t.textAutoResize = "WIDTH_AND_HEIGHT";
      t.characters = it.text;
      t.fontSize = it.size;
      // One line that fits its box: shrink by the width the editor measures.
      if (t.width > bw)
        t.fontSize = Math.floor((it.size * bw * 2) / t.width) / 2;
      t.fills = [{ type: "SOLID", color: rgb(color) }];
      if (shadow)
        t.effects = [
          {
            type: "DROP_SHADOW",
            color: { ...rgb(shadow), a: 0.75 },
            offset: { x: 0, y: 2 },
            radius: 2,
            spread: 0,
            visible: true,
            blendMode: "NORMAL",
          },
        ];
      t.x = Math.round(it.align === "left" ? bx : bx + (bw - t.width) / 2);
      t.y = Math.round(by + (bh - t.height) / 2);
      t.name = it.text;
    } else if (it.rect) {
      const r = figma.createRectangle();
      frame.appendChild(r);
      r.name = it.name;
      r.x = it.rect[0];
      r.y = it.rect[1];
      r.resize(it.rect[2], it.rect[3]);
      r.cornerRadius = it.radius;
      r.fills = [];
      r.strokes = [{ type: "SOLID", color: rgb(it.stroke) }];
      r.strokeWeight = it.weight;
      r.strokeAlign = "INSIDE";
    } else {
      const r = figma.createRectangle();
      frame.appendChild(r);
      r.name = it.name;
      r.resize(Math.max(1, it.width), Math.max(1, it.height));
      r.x = it.x;
      r.y = it.y;
      r.fills = [
        // Stretched to the layer's box, like the sprite in the game.
        {
          type: "IMAGE",
          imageHash: await imageHash(it.path),
          scaleMode: "CROP",
          imageTransform: [
            [1, 0, 0],
            [0, 1, 0],
          ],
        },
      ];
      // A mirrored sprite: flipped in place, as Figma's "Flip horizontal".
      if (it.flip_x)
        r.relativeTransform = [
          [-1, 0, it.x + it.width],
          [0, 1, it.y],
        ];
      if (it.hidden) r.visible = false;
    }
  }
}

// References below the screens, at their own size, for comparison.
const refs = spec.screens.filter((s) => s.reference);
if (refs.length) {
  const top = maxBottom + GAP * 3;
  const label = figma.createText();
  label.fontName = { family: "Inter", style: "Bold" };
  label.characters = "Референсы";
  label.fontSize = 64;
  label.y = top;
  label.fills = [{ type: "SOLID", color: { r: 0.86, g: 0.88, b: 0.92 } }];
  for (const [i, screen] of refs.entries()) {
    const bytes = new Uint8Array(
      await Bun.file(screen.reference!).arrayBuffer(),
    );
    const { width, height } = pngSize(bytes);
    const frame = figma.createFrame();
    frame.name = screen.name + " — референс";
    frame.resize(width, height);
    frame.x = (i % COLUMNS) * (width + GAP);
    frame.y = top + 200 + Math.floor(i / COLUMNS) * (height + GAP);
    frame.fills = [
      {
        type: "IMAGE",
        imageHash: figma.createImage(bytes).hash,
        scaleMode: "FILL",
      },
    ];
  }
}
await Bun.write(out, await exportFigFile(graph));
console.log("wrote " + out);
