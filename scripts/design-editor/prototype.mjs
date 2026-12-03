// Prototype links, as Figma's Prototype tab: links survive saving
// (files/myworkspace-prototype.ts, in the .fig writer), a "Prototype" tab
// links a layer to a frame on click, and a preview clicks through the frames
// (files/MyWorkspacePrototype*.vue, our own files).
import fs from "node:fs";
import path from "node:path";

const own = (name) =>
  fs.readFileSync(path.join(import.meta.dirname, "files", name), "utf8");

export function applyPrototype(ed) {
  ed.change("prototype links survive saving");
  ed.write(
    "packages/fig/src/node-change/export/myworkspace-prototype.ts",
    own("myworkspace-prototype.ts"),
  );
  ed.edit("packages/fig/src/node-change/export/node.ts", [
    [
      "import { serializeSlide } from '../slides'\n",
      "import { serializeSlide } from '../slides'\n" +
        "import { remapPrototypeLinks } from './myworkspace-prototype'\n",
    ],
    [
      "  serializeSlide(context, node, nc, localIdCounter)\n",
      "  serializeSlide(context, node, nc, localIdCounter)\n" +
        "  remapPrototypeLinks(context, nc, localIdCounter)\n",
    ],
  ]);

  ed.change("prototype tab");
  for (const name of [
    "MyWorkspacePrototype.vue",
    "MyWorkspacePrototypePlayer.vue",
    "myworkspace-prototype-links.ts",
  ])
    ed.write(
      (name.endsWith(".ts") ? "src/app/editor/" : "src/components/") + name,
      own(name),
    );
  ed.edit("src/app/ai/chat/panel.ts", [
    [
      "export type PropertiesTab = 'design' | 'animate' | 'code' | 'ai' | 'lint'",
      "export type PropertiesTab = 'design' | 'animate' | 'code' | 'ai' | 'lint' | 'prototype'",
    ],
  ]);
  ed.edit("src/components/PropertiesPanel.vue", [
    [
      "import DesignPanel from './DesignPanel.vue'\n",
      "import DesignPanel from './DesignPanel.vue'\n" +
        "import MyWorkspacePrototype from './MyWorkspacePrototype.vue'\n",
    ],
    [
      '        <TabsTrigger\n          v-if="animates"\n          value="animate"',
      '        <TabsTrigger\n          v-if="IS_MYWORKSPACE && !animates"\n          value="prototype"\n' +
        '          data-test-id="properties-tab-prototype"\n          :class="tabStyles.trigger()"\n        >\n' +
        "          {{ MYWORKSPACE_PROTOTYPE }}\n        </TabsTrigger>\n" +
        '        <TabsTrigger\n          v-if="animates"\n          value="animate"',
    ],
    [
      '      <TabsContent\n        value="code"',
      '      <TabsContent\n        v-if="IS_MYWORKSPACE && !animates"\n        value="prototype"\n' +
        '        class="flex min-h-0 flex-1 flex-col"\n        :hidden="activeTab !== \'prototype\'"\n      >\n' +
        "        <MyWorkspacePrototype v-if=\"activeTab === 'prototype'\" />\n      </TabsContent>\n\n" +
        '      <TabsContent\n        value="code"',
    ],
    [
      "const propertiesTabs = tv(propertiesTabsTheme)\n",
      "const propertiesTabs = tv(propertiesTabsTheme)\n" +
        "const MYWORKSPACE_PROTOTYPE =\n" +
        "  new URLSearchParams(location.search).get('lang') === 'en' ? 'Prototype' : 'Прототип'\n",
    ],
  ]);
  // A deck has no Prototype tab: a design opened on it shows Design.
  ed.edit("src/components/PropertiesPanel.vue", [
    [
      "  if (!animates.value && activeTab.value === 'animate') activeTab.value = 'design'\n",
      "  if (!animates.value && activeTab.value === 'animate') activeTab.value = 'design'\n" +
        "  if (animates.value && activeTab.value === 'prototype') activeTab.value = 'design'\n",
    ],
  ]);
}
