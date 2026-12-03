// Running inside MyWorkspace: the build flag, the embed protocol for the
// room://app page, the prebuilt WebAssembly, and everything the standalone
// app shows around one document (home tabs, service worker, sharing, AI,
// survey, crash-report and update prompts).
import { IMPORT, VUE_IMPORT } from "./edit.mjs";

export function applyEmbedding(ed) {
  ed.change("flag");
  ed.edit("src/constants.ts", [
    [
      "export const IS_CLOUD_SITE =",
      "/** MyWorkspace: built to run inside the MyWorkspace desktop app (VITE_MYWORKSPACE=1). */\n" +
        "export const IS_MYWORKSPACE = import.meta.env.VITE_MYWORKSPACE === '1'\n\n" +
        "export const IS_CLOUD_SITE =",
    ],
  ]);

  ed.change("embed protocol accepts room://app");
  ed.edit("packages/embed/src/frame.ts", [
    [
      "  if (protocol !== 'https:' && protocol !== 'http:') return null",
      "  // MyWorkspace: the desktop app's page lives on its own room: scheme.\n" +
        "  if (protocol !== 'https:' && protocol !== 'http:' && protocol !== 'room:') return null",
    ],
  ]);

  ed.change("prebuilt WebAssembly instead of Rust");
  ed.edit("tools/release/package-artifacts/src/wasm.ts", [
    [
      "  if ((await builtHash(output, stamp)) === hash) {",
      "  // MyWorkspace: use the module published with this release (npm) instead of building it with Rust.\n" +
        "  if (process.env.MYWORKSPACE_PREBUILT_WASM === '1' && (await Bun.file(output).exists())) {\n" +
        "    process.stdout.write(`${name}: using the prebuilt release module\\n`)\n" +
        "    return\n" +
        "  }\n" +
        "  if ((await builtHash(output, stamp)) === hash) {",
    ],
  ]);

  ed.change("no service worker");
  ed.edit("src/app/shell/updater/web.ts", [
    ["import { watch } from 'vue'\n", "import { watch } from 'vue'\n" + IMPORT],
    [
      "  if (IS_TAURI || !('serviceWorker' in navigator)) return",
      "  if (IS_MYWORKSPACE || IS_TAURI || !('serviceWorker' in navigator)) return",
    ],
  ]);

  ed.change("no AI welcome");
  ed.edit("src/app/ai/models/settings/onboarding/dialog.ts", [
    [
      "export function offerAISetupOnFirstRun({ inTour }: { inTour: boolean }): boolean {\n",
      "export function offerAISetupOnFirstRun({ inTour }: { inTour: boolean }): boolean {\n" +
        "  if (IS_MYWORKSPACE) return false\n",
    ],
  ]);
  ed.addImport("src/app/ai/models/settings/onboarding/dialog.ts");

  ed.change("no survey, usage, crash-report or update prompts");
  ed.edit("src/views/EditorLayout.vue", [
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

  // The voice call of live collaboration lists microphones as soon as it is
  // mounted, which starts Chromium's audio and video capture services
  // (about 230 MB) for nothing: there is no collaboration here.
  ed.change("no voice call");
  ed.edit("src/views/EditorLayout.vue", [
    ["  <VoiceCallAudio />", '  <VoiceCallAudio v-if="!IS_MYWORKSPACE" />'],
  ]);

  // The app grants this frame the computer's fonts (designFramePolicy), so
  // they are listed at once instead of after an "allow access" click.
  ed.change("system fonts at once");
  ed.edit("src/app/editor/fonts/index.ts", [
    [
      "  await fontManager.requestLocalFontAccess()\n  return listFamilies()\n}\n",
      "  await fontManager.requestLocalFontAccess()\n  return listFamilies()\n}\n\n" +
        "// MyWorkspace: the desktop app grants the computer's fonts to this frame.\n" +
        "if (IS_MYWORKSPACE) void requestLocalFontAccess().catch(() => [])\n",
    ],
  ]);
  ed.addImport("src/app/editor/fonts/index.ts");

  // Offline: no online font catalogs (the frame's CSP refused them, and the
  // console filled with failed retries).
  ed.change("no online fonts");
  ed.edit("src/app/editor/fonts/index.ts", [
    [
      "    fontManager.setOnlineFontProviders(\n      onlineFontsEnabled.value\n",
      "    fontManager.setOnlineFontProviders(\n      !IS_MYWORKSPACE && onlineFontsEnabled.value\n",
    ],
  ]);

  // No local automation server to look for (MCP stage of MyWorkspace is its
  // own; the probe of 127.0.0.1:7600 was refused by the CSP).
  ed.change("no local MCP probe");
  ed.edit("src/views/WorkspaceView.vue", [
    VUE_IMPORT,
    [
      "  await startMCPRuntime(getActiveStore)\n",
      "  if (!IS_MYWORKSPACE) await startMCPRuntime(getActiveStore)\n",
    ],
  ]);

  ed.change("no tabs or home screen");
  ed.edit("src/views/WorkspaceView.vue", [
    VUE_IMPORT,
    ["    <TabBar />", '    <TabBar v-if="!IS_MYWORKSPACE" />'],
  ]);

  ed.change("no sharing or live collaboration");
  ed.edit("src/components/editor/EditorWorkspace.vue", [
    VUE_IMPORT,
    [
      '          <CollabPanel class="min-w-0 flex-1" />',
      '          <CollabPanel v-if="!IS_MYWORKSPACE" class="min-w-0 flex-1" />\n' +
        '          <div v-else class="min-w-0 flex-1" />',
    ],
  ]);

  ed.change("no AI tab");
  ed.edit("src/components/PropertiesPanel.vue", [
    VUE_IMPORT,
    [
      '        <TabsTrigger value="ai" data-test-id="properties-tab-ai" :class="tabStyles.trigger()">',
      '        <TabsTrigger\n          v-if="!IS_MYWORKSPACE"\n          value="ai"\n          data-test-id="properties-tab-ai"\n          :class="tabStyles.trigger()"\n        >',
    ],
  ]);
}
