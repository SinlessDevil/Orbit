// Menus, their shortcuts, the command palette and the toolbar keep only what
// works for one embedded, offline document.
import { IMPORT } from "./edit.mjs";

/** Menu entries (and their shortcuts and palette commands) MyWorkspace hides:
 *  other documents and tabs, cloud and versions, split views, theme and
 *  language (MyWorkspace sets them), AI, icons from the internet, links to
 *  the editor's own site, update and diagnostics. */
export const HIDDEN_MENU_IDS = [
  "view-comments",
  "view-minimap",
  "new",
  "new-board",
  "new-tab",
  "open",
  "open-url",
  "open-recent",
  "save-as",
  "save-to",
  "save-version",
  "version-history",
  "autosave",
  "close",
  "previous-tab",
  "next-tab",
  "view-split-right",
  "view-split-down",
  "view-multiplayer-cursors",
  "theme",
  "language",
  "toggle-ai",
  "profiler",
  "dev-tools",
  "insert-icon",
  "help-docs",
  "help-whats-new",
  "open-tour",
  "report-problem",
  "diagnostics",
  "help-community",
  "help-github",
  "support-openpencil",
  "check-updates",
];

/** Toolbar entries always hidden: the icon picker (icons from the internet)
 *  and the comment tool (comments are for shared work). */
const HIDDEN_TOOLS =
  "...(IS_MYWORKSPACE ? (['insert-icon', 'COMMENT'] as const) : [])";

export function applyMenus(ed) {
  ed.change("menu schema without hidden entries");
  ed.edit("src/app/shell/menu/schema/index.ts", [
    [
      "import { VIEW_MENU } from './view'\n",
      "import { VIEW_MENU } from './view'\n" + IMPORT,
    ],
    [
      "export const APP_MENU_SCHEMA = [\n  FILE_MENU,",
      "const MYWORKSPACE_HIDDEN = new Set<string>(" +
        JSON.stringify(HIDDEN_MENU_IDS) +
        ")\n\n" +
        "/** Drops hidden entries and the separators they leave at the edges or doubled. */\n" +
        "function withoutHidden(entries: AppMenuEntry[]): AppMenuEntry[] {\n" +
        "  const kept = entries\n" +
        "    .filter((e) => !('id' in e) || !MYWORKSPACE_HIDDEN.has(e.id))\n" +
        "    .map((e) => ('sub' in e && e.sub ? { ...e, sub: withoutHidden(e.sub) } : e))\n" +
        "  return kept.filter((e, i) => {\n" +
        "    if (!('type' in e) || e.type !== 'separator') return true\n" +
        "    const prev = kept[i - 1]\n" +
        "    return i > 0 && i < kept.length - 1 && !(prev && 'type' in prev && prev.type === 'separator')\n" +
        "  })\n}\n\n" +
        "const ALL_MENUS = [\n  FILE_MENU,",
    ],
    [
      "  HELP_MENU\n] satisfies AppMenuGroupSchema[]\n",
      "  HELP_MENU\n] satisfies AppMenuGroupSchema[]\n\n" +
        "export const APP_MENU_SCHEMA: AppMenuGroupSchema[] = IS_MYWORKSPACE\n" +
        "  ? ALL_MENUS.map((menu) => ({ ...menu, items: withoutHidden(menu.items) }))\n" +
        "  : ALL_MENUS\n",
    ],
    [
      "import type { AppMenuActionItem, AppMenuGroupSchema } from './types'\n",
      "import type { AppMenuActionItem, AppMenuEntry, AppMenuGroupSchema } from './types'\n",
    ],
  ]);

  ed.change("shortcuts of hidden entries are dropped");
  ed.edit("src/app/shell/keyboard/registry.ts", [
    [
      "import { appMenuShortcut } from '@/app/shell/menu/shortcut'\n",
      "import { appMenuShortcut } from '@/app/shell/menu/shortcut'\n" + IMPORT,
    ],
    [
      "    if (!shortcut) throw new Error(`Menu item '${id}' has no shortcut`)",
      "    // MyWorkspace hides some entries; their keys are dropped below.\n" +
        "    if (!shortcut && IS_MYWORKSPACE) return ''\n" +
        "    if (!shortcut) throw new Error(`Menu item '${id}' has no shortcut`)",
    ],
    [
      "  return [\n    {\n      id: 'copy-properties',",
      "  const shortcuts: EditorShortcut[] = [\n    {\n      id: 'copy-properties',",
    ],
    [
      "    { id: 'close-comment-card', keys: 'Escape', run: () => useComments().closeCard() }\n  ]\n}",
      "    { id: 'close-comment-card', keys: 'Escape', run: () => useComments().closeCard() }\n  ]\n" +
        "  return shortcuts.filter((shortcut) => shortcut.keys !== '')\n}",
    ],
  ]);

  ed.change("toolbar without icons and comments");
  ed.edit("src/app/editor/toolbar/layout.ts", [
    [
      "import { EDITOR_TOOLS, type EditorToolDef, type Tool } from '@open-pencil/core'\n",
      "import { EDITOR_TOOLS, type EditorToolDef, type Tool } from '@open-pencil/core'\n\n" +
        IMPORT,
    ],
    [
      "const HIDDEN_BY_DEFAULT: readonly ToolbarEntry[] = ['STICKY', 'SHAPE_WITH_TEXT', 'CONNECTOR']",
      "const HIDDEN_BY_DEFAULT: readonly ToolbarEntry[] = [\n  'STICKY',\n  'SHAPE_WITH_TEXT',\n  'CONNECTOR',\n  " +
        HIDDEN_TOOLS +
        "\n]",
    ],
    // Also under a toolbar layout an earlier build stored.
    [
      "  const hidden = uniq([...storedHidden.filter(isToolbarEntry), ...hiddenMissing]).filter(",
      "  const hidden = uniq([\n" +
        "    ...storedHidden.filter(isToolbarEntry),\n" +
        "    ...hiddenMissing,\n    " +
        HIDDEN_TOOLS +
        "\n  ]).filter(",
    ],
  ]);
}
