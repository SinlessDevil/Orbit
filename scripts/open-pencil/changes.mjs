// MyWorkspace changes to the OpenPencil checkout, applied by
// scripts/build-design-editor.mjs. Each change is a small, anchored edit;
// a missing anchor stops the build (the pinned version changed). Applying
// twice changes nothing. With VITE_MYWORKSPACE=1 the editor runs inside the
// Design section: MyWorkspace keeps the files, so OpenPencil's own home, tabs,
// sharing, AI, update and survey prompts are hidden.
import fs from "node:fs";
import path from "node:path";

const IMPORT = "import { IS_MYWORKSPACE } from '@/constants'\n";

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
}
