// A Figma-like canvas: dots on the design canvas, no lint, minimap or comment
// key, rulers hidden at first, and dark pages (Orbit gray-03) instead of
// Figma's light default. This checkout is only built for MyWorkspace, so the
// core package changes need no flag.
import { IMPORT } from "./edit.mjs";

/** Orbit gray-03 (#121722), the page color of a new design. */
export const DARK_PAGE = { r: 0x12, g: 0x17, b: 0x22 };

export function applyCanvas(ed) {
  ed.change("dot grid, no lint or minimap");
  ed.edit("packages/core/src/editor/views/profile.ts", [
    [
      "  snapGrid: 1,\n  dotGrid: null,\n  pixelGrid: true,",
      "  snapGrid: 1,\n  // MyWorkspace: dots on the design canvas too.\n  dotGrid: BOARD_GRID,\n  pixelGrid: true,",
    ],
    [
      "  sectionTitles: 'fill',\n  lint: true,\n  rulers: true,\n  filmstrip: false,\n  minimap: true,",
      "  sectionTitles: 'fill',\n  lint: false,\n  rulers: true,\n  filmstrip: false,\n  minimap: false,",
    ],
  ]);

  ed.change("no comment key (C)");
  ed.edit("packages/core/src/editor/tool-registry.ts", [
    [
      "  H: 'HAND',\n  C: 'COMMENT',\n  I: 'EYEDROPPER'",
      "  H: 'HAND',\n  I: 'EYEDROPPER'",
    ],
  ]);

  ed.change("dim dots on dark pages");
  ed.edit("packages/core/src/canvas/page/background.ts", [
    [
      "    shade: DOT_COLOR\n",
      "    // MyWorkspace: dark pages get dim dots.\n" +
        "    shade: background.r + background.g + background.b < 1.5 ? 0.3 : DOT_COLOR\n",
    ],
  ]);

  ed.change("rulers hidden at first");
  ed.edit("src/app/editor/session/types.ts", [
    [
      "import type { ColorProfile } from '@open-pencil/scene-graph'\n",
      "import type { ColorProfile } from '@open-pencil/scene-graph'\n\n" +
        IMPORT,
    ],
    ["    showRulers: true,", "    showRulers: !IS_MYWORKSPACE,"],
  ]);

  // A page left on Figma's light default (#F5F5F5) opens dark, like a new
  // design; other page colors stay. It is not counted as an edit: the file
  // keeps its color until the next edit saves it dark.
  ed.change("light default page opens dark");
  ed.edit("src/views/WorkspaceView.vue", [
    [
      "        open: openFileInNewTab,\n",
      "        open: async (file: File) => {\n" +
        "          const store = await openFileInNewTab(file)\n" +
        "          if (IS_MYWORKSPACE) darkenDefaultPage(store)\n" +
        "          return store\n" +
        "        },\n",
    ],
    [
      "\nonUnmounted(() => {\n  unmounted = true\n  stopEmbedderBridge?.()",
      "\n/** MyWorkspace: Figma's light default page becomes Orbit's dark one. */\n" +
        "function darkenDefaultPage(store: {\n" +
        "  state: { pageColor: { r: number; g: number; b: number } }\n" +
        "  setPageColor: (color: { r: number; g: number; b: number; a: number }) => void\n" +
        "}) {\n" +
        "  const light = 245 / 255\n" +
        "  const { r, g, b } = store.state.pageColor\n" +
        "  if ([r, g, b].every((value) => Math.abs(value - light) < 0.003))\n" +
        `    store.setPageColor({ r: 0x${hex(DARK_PAGE.r)} / 255, g: 0x${hex(DARK_PAGE.g)} / 255, b: 0x${hex(DARK_PAGE.b)} / 255, a: 1 })\n` +
        "}\n" +
        "\nonUnmounted(() => {\n  unmounted = true\n  stopEmbedderBridge?.()",
    ],
  ]);
}

function hex(n) {
  return n.toString(16).padStart(2, "0");
}
