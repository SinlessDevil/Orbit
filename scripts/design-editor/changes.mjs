// MyWorkspace changes to the editor checkout, applied by
// scripts/build-design-editor.mjs. With VITE_MYWORKSPACE=1 the editor runs
// inside the Design section: MyWorkspace keeps the files, so the editor's own
// home, tabs, sharing, AI, update and survey prompts are hidden, the menus
// keep only what works for one embedded, offline document, and the colors
// follow Orbit. Each topic lives in its own file; every change is a small,
// anchored edit (see edit.mjs). Updating the editor: README, Design editor.
import { createEditor } from "./edit.mjs";
import { applyEmbedding } from "./embedding.mjs";
import { applyMenus } from "./menus.mjs";
import { applyTheme } from "./theme.mjs";
import { applyCanvas } from "./canvas.mjs";
import { applyPanels } from "./panels.mjs";
import { applyPrototype } from "./prototype.mjs";
import { applyAgents } from "./agents.mjs";
import { applyTiles, applyPreviewQueue } from "./tiles.mjs";
import { applyPreviewCache } from "./previewCache.mjs";

/**
 * Applies every change to the checkout at `root`. Throws on the first missing
 * anchor; with `{ check: true }` returns the list of failed changes instead.
 */
export function applyChanges(root, options = {}) {
  const ed = createEditor(root, options);
  applyEmbedding(ed);
  applyMenus(ed);
  applyTheme(ed);
  applyCanvas(ed);
  applyPanels(ed);
  applyPrototype(ed);
  applyAgents(ed);
  applyTiles(ed);
  applyPreviewQueue(ed);
  applyPreviewCache(ed);
  return ed.failures;
}
