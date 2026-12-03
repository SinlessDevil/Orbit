// Panels like Figma's: one header row with the main menu (≡), only the Design tab, no status labels
// or document section, and settings limited to General, Editor and Fonts.
import fs from "node:fs";
import path from "node:path";
import { VUE_IMPORT } from "./edit.mjs";

export function applyPanels(ed) {
  ed.change("one header row");
  // The menus and the panel toggle; the document name is in MyWorkspace's
  // bar, settings are in File.
  ed.edit("src/components/shell/AppMenu.vue", [
    VUE_IMPORT,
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

  // One main menu button (≡) instead of the menubar, as in Figma; the top
  // menus become its submenus (MyWorkspaceMainMenu.vue, our own file). Next
  // to it, Find layers (Ctrl+F, MyWorkspaceFindLayers.vue).
  ed.change("main menu button");
  for (const name of [
    "MyWorkspaceMainMenu.vue",
    "MyWorkspaceMenuItems.vue",
    "MyWorkspaceFindLayers.vue",
  ])
    ed.write(
      "src/components/shell/" + name,
      fs.readFileSync(path.join(import.meta.dirname, "files", name), "utf8"),
    );
  ed.edit("src/components/shell/AppMenu.vue", [
    [
      "import MenuScrollArea from '@/components/ui/menu/MenuScrollArea.vue'\n",
      "import MenuScrollArea from '@/components/ui/menu/MenuScrollArea.vue'\n" +
        "import MyWorkspaceMainMenu from '@/components/shell/MyWorkspaceMainMenu.vue'\n" +
        "import MyWorkspaceFindLayers from '@/components/shell/MyWorkspaceFindLayers.vue'\n",
    ],
    [
      '      <div\n        ref="menubar"',
      '      <MyWorkspaceMainMenu v-if="IS_MYWORKSPACE" :menus="topMenus" />\n' +
        '      <MyWorkspaceFindLayers v-if="IS_MYWORKSPACE" />\n' +
        '      <div v-if="IS_MYWORKSPACE" class="flex-1" />\n' +
        '      <div\n        v-else\n        ref="menubar"',
    ],
    // The menubar's scroll chevron goes with the menubar.
    [
      '        v-if="overflowStart || overflowEnd"',
      '        v-if="!IS_MYWORKSPACE && (overflowStart || overflowEnd)"',
    ],
  ]);

  ed.change("only the Design tab");
  ed.edit("src/components/PropertiesPanel.vue", [
    VUE_IMPORT,
    [
      '        <TabsTrigger value="code" data-test-id="properties-tab-code" :class="tabStyles.trigger()">',
      '        <TabsTrigger\n          v-if="!IS_MYWORKSPACE"\n          value="code"\n          data-test-id="properties-tab-code"\n          :class="tabStyles.trigger()"\n        >',
    ],
  ]);

  ed.change("no status labels or document section");
  ed.edit("src/components/DesignPanel.vue", [
    VUE_IMPORT,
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

  // With nothing selected, the document's local styles, as in Figma
  // (MyWorkspaceLocalStyles.vue, our own file).
  ed.change("local styles");
  ed.write(
    "src/components/properties/MyWorkspaceLocalStyles.vue",
    fs.readFileSync(
      path.join(import.meta.dirname, "files", "MyWorkspaceLocalStyles.vue"),
      "utf8",
    ),
  );
  ed.edit("src/components/DesignPanel.vue", [
    [
      "import VariablesSection from './properties/VariablesSection.vue'\n",
      "import VariablesSection from './properties/VariablesSection.vue'\n" +
        "import MyWorkspaceLocalStyles from './properties/MyWorkspaceLocalStyles.vue'\n",
    ],
    [
      '    <VariablesSection @open-dialog="openVariablesDialog(store)" />\n',
      '    <VariablesSection @open-dialog="openVariablesDialog(store)" />\n' +
        '    <MyWorkspaceLocalStyles v-if="IS_MYWORKSPACE" />\n',
    ],
  ]);

  ed.change("settings: General, Editor and Fonts");
  ed.edit("src/components/settings/SettingsDialog.vue", [
    VUE_IMPORT,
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

  // Language, theme and accent come from MyWorkspace; no shared-room name,
  // updates, stored API keys or donation prompt.
  ed.change("general settings");
  const hide = (tag) => [
    `    <${tag} />`,
    `    <${tag} v-if="!IS_MYWORKSPACE" />`,
  ];
  ed.edit("src/components/settings/general/GeneralSettingsPanel.vue", [
    VUE_IMPORT,
    [
      "    <SettingsSection>\n      <template #title>{{ menu.language }}</template>",
      '    <SettingsSection v-if="!IS_MYWORKSPACE">\n      <template #title>{{ menu.language }}</template>',
    ],
    [
      '        <SettingsRow\n          as="label"\n          :label="menu.theme"',
      '        <SettingsRow\n          v-if="!IS_MYWORKSPACE"\n          as="label"\n          :label="menu.theme"',
    ],
    hide("CollaborationNameSection"),
    hide("UpdatesSettingsSection"),
    hide("CredentialSettingsSection"),
    hide("SupportSettingsSection"),
    [
      '        <SettingsRow\n          :label="settings.accentColor"',
      '        <SettingsRow\n          v-if="!IS_MYWORKSPACE"\n          :label="settings.accentColor"',
    ],
  ]);
}
