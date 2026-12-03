<script setup lang="ts">
// MyWorkspace: one main menu button (≡), as in Figma, instead of the menubar.
// Each top menu (File, Edit, View...) is a submenu; nested submenus such as
// Export Selection keep working. A chosen command runs once the menu has
// closed and returned focus, as in the menubar.
import {
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "reka-ui";
import { shallowRef } from "vue";

import type { MenuEntry } from "@open-pencil/vue/editor/menu-model";

import type { AppMenuGroup } from "@/app/shell/menu/app-menu";
import { runMenuAction } from "@/app/shell/menu/entry";
import IconButton from "@/components/ui/button/IconButton.vue";
import AppDropdownMenuRoot from "@/components/ui/menu/AppDropdownMenuRoot.vue";
import { useMenuUI } from "@/components/ui/menu/menu";
import MenuScrollArea from "@/components/ui/menu/MenuScrollArea.vue";

import MyWorkspaceMenuItems from "./MyWorkspaceMenuItems.vue";

defineProps<{ menus: AppMenuGroup[] }>();
// The app passes its language as ?lang= (see the locale change).
const label =
  new URLSearchParams(location.search).get("lang") === "en"
    ? "Main menu"
    : "Главное меню";
const cls = useMenuUI({ content: "min-w-48" });
const chosen = shallowRef<MenuEntry | null>(null);

function runChosen() {
  const entry = chosen.value;
  chosen.value = null;
  if (entry) runMenuAction(entry);
}
</script>

<template>
  <AppDropdownMenuRoot>
    <DropdownMenuTrigger as-child>
      <IconButton :label="label" data-test-id="app-main-menu">
        <icon-lucide-menu class="size-3.5" />
      </IconButton>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent
        align="start"
        :side-offset="4"
        :class="cls.content"
        @close-auto-focus="runChosen"
      >
        <MenuScrollArea>
          <DropdownMenuSub v-for="menu in menus" :key="menu.label">
            <DropdownMenuSubTrigger
              :data-test-id="`main-menu-${menu.label.toLowerCase()}`"
              :class="[
                cls.subTrigger,
                'justify-between data-[highlighted]:bg-hover',
              ]"
            >
              <span class="flex-1">{{ menu.label }}</span>
              <icon-lucide-chevron-right
                data-direction="reading"
                :class="cls.icon"
              />
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent :side-offset="4" :class="cls.content">
                <MenuScrollArea>
                  <MyWorkspaceMenuItems
                    :items="menu.items"
                    @choose="chosen = $event"
                  />
                </MenuScrollArea>
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
        </MenuScrollArea>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </AppDropdownMenuRoot>
</template>
