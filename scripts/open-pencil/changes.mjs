// MyWorkspace changes to the OpenPencil checkout, applied by
// scripts/build-design-editor.mjs. Each change is a small, anchored edit;
// a missing anchor stops the build (the pinned version changed). Applying
// twice changes nothing. With VITE_MYWORKSPACE=1 the editor runs inside the
// Design section: MyWorkspace keeps the files, so OpenPencil's own home, tabs,
// sharing, AI, update and survey prompts are hidden, the menus keep only what
// works for one embedded, offline document, and the colors follow Orbit.
import fs from "node:fs";
import path from "node:path";

const IMPORT = "import { IS_MYWORKSPACE } from '@/constants'\n";

function write(root, rel, content) {
  fs.writeFileSync(path.join(root, rel), content);
}

/** Menu entries (and their shortcuts and palette commands) MyWorkspace hides:
 *  other documents and tabs, cloud and versions, split views, theme and
 *  language (MyWorkspace sets them), AI, icons from the internet, links to
 *  the OpenPencil site, update and diagnostics. */
const HIDDEN_MENU_IDS = [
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

/** Orbit colors (src/renderer/styles/00-tokens.css) for the editor's dark
 *  theme; the accent comes from the custom accent color below. */
const ORBIT_THEME = `/* MyWorkspace: Orbit colors for the dark theme (token names from the app). */
html[data-theme='dark'] {
  --color-panel: #1a1f29; /* gray-04 */
  --color-panel-secondary: #121722; /* gray-03 */
  --color-panel-field: #222834; /* gray-05 */
  --color-panel-field-hover: #2a3140; /* gray-06 */
  --color-canvas: #0d121b; /* gray-02 */
  --color-border: #2a3140; /* gray-06 */
  --color-hover: #222834; /* gray-05 */
  --color-surface: #e2e5ea; /* gray-16 */
  --color-muted: #9aa3b2; /* gray-13 */
  --color-input: #121722; /* gray-03 */
  --color-success: #5fd3aa; /* green-12 */
  --color-error: #efa8ab; /* red-04 */
  --color-checkerboard: #2a3140; /* gray-06 */
  --color-checkerboard-muted: #343c4c; /* gray-07 */
  --color-ruler-bg: rgb(18, 23, 34); /* gray-03 */
  --color-ruler-tick: rgb(93, 102, 118); /* gray-09 */
  --color-ruler-text: rgb(128, 138, 153); /* gray-12 */
}
`;

function edit(root, rel, pairs) {
  const file = path.join(root, rel);
  let s = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  for (const [before, after] of pairs) {
    if (s.includes(after)) continue;
    if (!s.includes(before))
      throw new Error(rel + ": anchor not found: " + before.slice(0, 60));
    s = s.replace(before, after);
  }
  fs.writeFileSync(file, s);
}

export function applyChanges(root) {
  edit(root, "src/constants.ts", [
    [
      "export const IS_CLOUD_SITE =",
      "/** MyWorkspace: built to run inside the MyWorkspace desktop app (VITE_MYWORKSPACE=1). */\n" +
        "export const IS_MYWORKSPACE = import.meta.env.VITE_MYWORKSPACE === '1'\n\n" +
        "export const IS_CLOUD_SITE =",
    ],
  ]);
  // The embed protocol answers MyWorkspace's page, which lives on room://app.
  edit(root, "packages/embed/src/frame.ts", [
    [
      "  if (protocol !== 'https:' && protocol !== 'http:') return null",
      "  // MyWorkspace: the desktop app's page lives on its own room: scheme.\n" +
        "  if (protocol !== 'https:' && protocol !== 'http:' && protocol !== 'room:') return null",
    ],
  ]);
  // Use the release's prebuilt WebAssembly instead of building it with Rust.
  edit(root, "tools/release/package-artifacts/src/wasm.ts", [
    [
      "  if ((await builtHash(output, stamp)) === hash) {",
      "  // MyWorkspace: use the module published with this release (npm) instead of building it with Rust.\n" +
        "  if (process.env.OPENPENCIL_PREBUILT_WASM === '1' && (await Bun.file(output).exists())) {\n" +
        "    process.stdout.write(`${name}: using the prebuilt release module\\n`)\n" +
        "    return\n" +
        "  }\n" +
        "  if ((await builtHash(output, stamp)) === hash) {",
    ],
  ]);
  // No service worker: the desktop app serves the files.
  edit(root, "src/app/shell/updater/web.ts", [
    ["import { watch } from 'vue'\n", "import { watch } from 'vue'\n" + IMPORT],
    [
      "  if (IS_TAURI || !('serviceWorker' in navigator)) return",
      "  if (IS_MYWORKSPACE || IS_TAURI || !('serviceWorker' in navigator)) return",
    ],
  ]);
  // No AI welcome: AI is off in MyWorkspace for now.
  edit(root, "src/app/ai/models/settings/onboarding/dialog.ts", [
    [
      "export function offerAISetupOnFirstRun({ inTour }: { inTour: boolean }): boolean {\n",
      "export function offerAISetupOnFirstRun({ inTour }: { inTour: boolean }): boolean {\n" +
        "  if (IS_MYWORKSPACE) return false\n",
    ],
  ]);
  const dialog = path.join(
    root,
    "src/app/ai/models/settings/onboarding/dialog.ts",
  );
  let d = fs.readFileSync(dialog, "utf8");
  if (!d.includes(IMPORT)) {
    const lines = d.split("\n"),
      last = lines.findLastIndex((l) => l.startsWith("import "));
    lines.splice(last + 1, 0, IMPORT.trimEnd());
    fs.writeFileSync(dialog, lines.join("\n"));
  }
  // No survey, usage, crash-report or update prompts.
  edit(root, "src/views/EditorLayout.vue", [
    [
      "import { onMounted, onUnmounted } from 'vue'\n",
      "import { onMounted, onUnmounted } from 'vue'\n" + IMPORT,
    ],
    [
      "  void offerCrashReports()\n  void scheduleStartupUpdateCheck(updates)\n",
      "  if (!IS_MYWORKSPACE) {\n    void offerCrashReports()\n    void scheduleStartupUpdateCheck(updates)\n  }\n",
    ],
    [
      "  <UsageStatsPrompt />\n  <CampaignPromptHost />",
      '  <UsageStatsPrompt v-if="!IS_MYWORKSPACE" />\n  <CampaignPromptHost v-if="!IS_MYWORKSPACE" />',
    ],
  ]);
  // No tabs or home screen: MyWorkspace shows its own document list.
  edit(root, "src/views/WorkspaceView.vue", [
    ['<script setup lang="ts">\n', '<script setup lang="ts">\n' + IMPORT],
    ["    <TabBar />", '    <TabBar v-if="!IS_MYWORKSPACE" />'],
  ]);
  // No sharing or live collaboration (they need the network).
  edit(root, "src/components/editor/EditorWorkspace.vue", [
    ['<script setup lang="ts">\n', '<script setup lang="ts">\n' + IMPORT],
    [
      '          <CollabPanel class="min-w-0 flex-1" />',
      '          <CollabPanel v-if="!IS_MYWORKSPACE" class="min-w-0 flex-1" />\n' +
        '          <div v-else class="min-w-0 flex-1" />',
    ],
  ]);
  // No AI tab.
  edit(root, "src/components/PropertiesPanel.vue", [
    ['<script setup lang="ts">\n', '<script setup lang="ts">\n' + IMPORT],
    [
      '        <TabsTrigger value="ai" data-test-id="properties-tab-ai" :class="tabStyles.trigger()">',
      '        <TabsTrigger\n          v-if="!IS_MYWORKSPACE"\n          value="ai"\n          data-test-id="properties-tab-ai"\n          :class="tabStyles.trigger()"\n        >',
    ],
  ]);
  // Orbit colors; the theme file is MyWorkspace's own.
  write(root, "src/myworkspace-theme.css", ORBIT_THEME);
  edit(root, "src/app.css", [
    [
      "@import '../packages/theme/src/tokens.css';\n",
      "@import '../packages/theme/src/tokens.css';\n@import './myworkspace-theme.css';\n",
    ],
  ]);
  // Orbit mint as the accent: selection on the canvas, focus and buttons.
  edit(root, "src/app/shell/accent/palette.ts", [
    [
      "import type { AccentPreference, AccentPreset } from './schema'\n",
      "import type { AccentPreference, AccentPreset } from './schema'\n" +
        IMPORT,
    ],
    [
      "export const DEFAULT_ACCENT: Readonly<AccentPreference> = { kind: 'preset', preset: 'blue' }",
      "export const DEFAULT_ACCENT: Readonly<AccentPreference> = IS_MYWORKSPACE\n" +
        "  ? { kind: 'custom', color: '#5FD3AA' }\n" +
        "  : { kind: 'preset', preset: 'blue' }",
    ],
  ]);
  // The interface language comes from MyWorkspace (?lang=ru|en).
  edit(root, "packages/vue/src/i18n/locale.ts", [
    [
      "if (saved && AVAILABLE_LOCALES.includes(saved)) {\n  localeSetting.set(saved)\n}",
      "if (saved && AVAILABLE_LOCALES.includes(saved)) {\n  localeSetting.set(saved)\n}\n\n" +
        "// MyWorkspace: the embedding app passes its interface language as ?lang=.\n" +
        "const given =\n" +
        "  typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('lang')\n" +
        "if (given && AVAILABLE_LOCALES.includes(given as Locale)) {\n" +
        "  localeSetting.set(given as Locale)\n}",
    ],
  ]);
  // Menus, their shortcuts and the command palette share one schema.
  edit(root, "src/app/shell/menu/schema/index.ts", [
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
  // Hidden from the toolbar: the icon picker (loads icons from the internet)
  // and the comment tool (comments are for shared work).
  edit(root, "src/app/editor/toolbar/layout.ts", [
    [
      "import { EDITOR_TOOLS, type EditorToolDef, type Tool } from '@open-pencil/core'\n",
      "import { EDITOR_TOOLS, type EditorToolDef, type Tool } from '@open-pencil/core'\n\n" +
        IMPORT,
    ],
    [
      "const HIDDEN_BY_DEFAULT: readonly ToolbarEntry[] = ['STICKY', 'SHAPE_WITH_TEXT', 'CONNECTOR']",
      "const HIDDEN_BY_DEFAULT: readonly ToolbarEntry[] = [\n  'STICKY',\n  'SHAPE_WITH_TEXT',\n  'CONNECTOR',\n  ...(IS_MYWORKSPACE ? (['insert-icon', 'COMMENT'] as const) : [])\n]",
    ],
  ]);
  // Shortcuts of hidden menu entries are left out instead of failing.
  edit(root, "src/app/shell/keyboard/registry.ts", [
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
  // Settings keep General, Editor and Fonts; AI, storage, notifications,
  // privacy and diagnostics belong to the standalone app.
  edit(root, "src/components/settings/SettingsDialog.vue", [
    ['<script setup lang="ts">\n', '<script setup lang="ts">\n' + IMPORT],
    [
      "const groups = computed<{ label: string; sections: SectionItem[] }[]>(() => [",
      "const allGroups = computed<{ label: string; sections: SectionItem[] }[]>(() => [",
    ],
    [
      "\nconst sections = computed(() => groups.value.flatMap",
      "\n/** MyWorkspace shows only the settings that apply to an embedded editor. */\n" +
        "const MYWORKSPACE_SECTIONS: SettingsSection[] = ['general', 'editor', 'fonts']\n" +
        "const groups = computed(() =>\n" +
        "  IS_MYWORKSPACE\n" +
        "    ? allGroups.value\n" +
        "        .map((group) => ({\n" +
        "          ...group,\n" +
        "          sections: group.sections.filter((s) => MYWORKSPACE_SECTIONS.includes(s.value))\n" +
        "        }))\n" +
        "        .filter((group) => group.sections.length > 0)\n" +
        "    : allGroups.value\n" +
        ")\n" +
        "\nconst sections = computed(() => groups.value.flatMap",
    ],
  ]);
  // General: language and theme come from MyWorkspace; no shared-room name,
  // updates, stored API keys or donation prompt.
  edit(root, "src/components/settings/general/GeneralSettingsPanel.vue", [
    ['<script setup lang="ts">\n', '<script setup lang="ts">\n' + IMPORT],
    [
      "    <SettingsSection>\n      <template #title>{{ menu.language }}</template>",
      '    <SettingsSection v-if="!IS_MYWORKSPACE">\n      <template #title>{{ menu.language }}</template>',
    ],
    [
      '        <SettingsRow\n          as="label"\n          :label="menu.theme"',
      '        <SettingsRow\n          v-if="!IS_MYWORKSPACE"\n          as="label"\n          :label="menu.theme"',
    ],
    [
      "    <CollaborationNameSection />",
      '    <CollaborationNameSection v-if="!IS_MYWORKSPACE" />',
    ],
    [
      "    <UpdatesSettingsSection />",
      '    <UpdatesSettingsSection v-if="!IS_MYWORKSPACE" />',
    ],
    [
      "    <CredentialSettingsSection />",
      '    <CredentialSettingsSection v-if="!IS_MYWORKSPACE" />',
    ],
    [
      "    <SupportSettingsSection />",
      '    <SupportSettingsSection v-if="!IS_MYWORKSPACE" />',
    ],
    // The accent is MyWorkspace's mint; no picker.
    [
      '        <SettingsRow\n          :label="settings.accentColor"',
      '        <SettingsRow\n          v-if="!IS_MYWORKSPACE"\n          :label="settings.accentColor"',
    ],
  ]);
  // Mint always: an accent stored by an earlier build must not win.
  edit(root, "src/app/shell/accent/index.ts", [
    [
      "import { accentBaseColor, deriveAccentPalette, type AccentTheme } from './palette'\n",
      "import { accentBaseColor, deriveAccentPalette, DEFAULT_ACCENT, type AccentTheme } from './palette'\n" +
        IMPORT,
    ],
    [
      "  get: () => appPreferences.value.appearance.accent,",
      "  get: () => (IS_MYWORKSPACE ? DEFAULT_ACCENT : appPreferences.value.appearance.accent),",
    ],
  ]);
  // Figma-like canvas for designs (this checkout is only built for
  // MyWorkspace, so core changes need no flag): the board's dot grid, no lint,
  // no minimap, and no comment tool (comments are for shared work).
  edit(root, "packages/core/src/editor/views/profile.ts", [
    [
      "  snapGrid: 1,\n  dotGrid: null,\n  pixelGrid: true,",
      "  snapGrid: 1,\n  // MyWorkspace: dots on the design canvas too.\n  dotGrid: BOARD_GRID,\n  pixelGrid: true,",
    ],
    [
      "  sectionTitles: 'fill',\n  lint: true,\n  rulers: true,\n  filmstrip: false,\n  minimap: true,",
      "  sectionTitles: 'fill',\n  lint: false,\n  rulers: true,\n  filmstrip: false,\n  minimap: false,",
    ],
  ]);
  edit(root, "packages/core/src/editor/tool-registry.ts", [
    [
      "  H: 'HAND',\n  C: 'COMMENT',\n  I: 'EYEDROPPER'",
      "  H: 'HAND',\n  I: 'EYEDROPPER'",
    ],
  ]);
  // Dots fit the page: light dots on a dark page, the original grey on a light one.
  edit(root, "packages/core/src/canvas/page/background.ts", [
    [
      "    shade: DOT_COLOR\n",
      "    // MyWorkspace: dark pages get dim dots.\n" +
        "    shade: background.r + background.g + background.b < 1.5 ? 0.3 : DOT_COLOR\n",
    ],
  ]);
  // Rulers start hidden, as in Figma (View, Shift+R shows them).
  edit(root, "src/app/editor/session/types.ts", [
    [
      "import type { ColorProfile } from '@open-pencil/scene-graph'\n",
      "import type { ColorProfile } from '@open-pencil/scene-graph'\n\n" +
        IMPORT,
    ],
    ["    showRulers: true,", "    showRulers: !IS_MYWORKSPACE,"],
  ]);
  // One header row: the menus and the panel toggle. The document name is in
  // MyWorkspace's bar; settings are in File.
  edit(root, "src/components/shell/AppMenu.vue", [
    ['<script setup lang="ts">\n', '<script setup lang="ts">\n' + IMPORT],
    [
      '    <div class="flex items-center gap-2 px-2 py-1.5">\n      <BrandMark',
      '    <div v-if="!IS_MYWORKSPACE" class="flex items-center gap-2 px-2 py-1.5">\n      <BrandMark',
    ],
    [
      '    <div v-if="!IS_TAURI" class="flex items-center px-1 pb-1">',
      '    <div v-if="!IS_TAURI" class="flex items-center px-1" :class="IS_MYWORKSPACE ? \'py-1\' : \'pb-1\'">',
    ],
    [
      '        <icon-lucide-chevron-left data-direction="reading" v-else class="size-3.5" />\n      </button>\n    </div>',
      '        <icon-lucide-chevron-left data-direction="reading" v-else class="size-3.5" />\n      </button>\n' +
        '      <IconButton\n        v-if="IS_MYWORKSPACE"\n        :label="`${t.toggleUI} (${appMenuShortcutLabel(\'toggle-ui\')})`"\n' +
        '        data-test-id="app-toggle-ui"\n        @click="store.state.showUI = !store.state.showUI"\n      >\n' +
        '        <icon-lucide-sidebar class="size-3.5" />\n      </IconButton>\n    </div>',
    ],
  ]);
  // The properties panel keeps Design: code is developer handoff.
  edit(root, "src/components/PropertiesPanel.vue", [
    [
      '        <TabsTrigger value="code" data-test-id="properties-tab-code" :class="tabStyles.trigger()">',
      '        <TabsTrigger\n          v-if="!IS_MYWORKSPACE"\n          value="code"\n          data-test-id="properties-tab-code"\n          :class="tabStyles.trigger()"\n        >',
    ],
  ]);
  // No status labels (Ready for dev) or file compression and color profile.
  edit(root, "src/components/DesignPanel.vue", [
    ['<script setup lang="ts">\n', '<script setup lang="ts">\n' + IMPORT],
    [
      "    <StatusSection />\n    <ComponentPropertiesSection />",
      '    <StatusSection v-if="!IS_MYWORKSPACE" />\n    <ComponentPropertiesSection />',
    ],
    [
      "      <StatusSection />\n      <ComponentPropertiesSection v-if",
      '      <StatusSection v-if="!IS_MYWORKSPACE" />\n      <ComponentPropertiesSection v-if',
    ],
    [
      "    <StatusesSection />\n    <DocumentSection />",
      '    <StatusesSection v-if="!IS_MYWORKSPACE" />\n    <DocumentSection v-if="!IS_MYWORKSPACE" />',
    ],
  ]);
  // Hidden toolbar entries stay hidden even under a layout an earlier build
  // stored (the owner asked for no icons or comments on the toolbar).
  edit(root, "src/app/editor/toolbar/layout.ts", [
    [
      "  const hidden = uniq([...storedHidden.filter(isToolbarEntry), ...hiddenMissing]).filter(",
      "  const hidden = uniq([\n" +
        "    ...storedHidden.filter(isToolbarEntry),\n" +
        "    ...hiddenMissing,\n" +
        "    ...(IS_MYWORKSPACE ? (['insert-icon', 'COMMENT'] as const) : [])\n" +
        "  ]).filter(",
    ],
  ]);
  // A page left on Figma's light default (#F5F5F5) opens dark, like a new
  // design (the owner's choice); other page colors stay. It is not counted as
  // an edit: the file keeps its color until the next edit saves it dark.
  edit(root, "src/views/WorkspaceView.vue", [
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
        "    store.setPageColor({ r: 0x12 / 255, g: 0x17 / 255, b: 0x22 / 255, a: 1 })\n" +
        "}\n" +
        "\nonUnmounted(() => {\n  unmounted = true\n  stopEmbedderBridge?.()",
    ],
  ]);
}
