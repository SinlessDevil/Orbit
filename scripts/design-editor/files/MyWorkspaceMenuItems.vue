<script setup lang="ts">
// MyWorkspace: the entries of one menu of the main menu (≡), with nested
// submenus to any depth. A chosen entry goes up to the main menu, which runs
// it after the menu has closed.
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuItemIndicator,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "reka-ui";

import type { MenuEntry } from "@open-pencil/vue/editor/menu-model";

import {
  hasMenuSubItems,
  isMenuCheckbox,
  isMenuSeparator,
  menuChecked,
  menuDisabled,
  menuLabel,
  menuShortcut,
  menuSubItems,
  updateMenuChecked,
} from "@/app/shell/menu/entry";
import AppShortcutText from "@/components/ui/menu/AppShortcutText.vue";
import { useMenuUI } from "@/components/ui/menu/menu";
import MenuScrollArea from "@/components/ui/menu/MenuScrollArea.vue";

defineProps<{ items: MenuEntry[] }>();
const emit = defineEmits<{ choose: [entry: MenuEntry] }>();
const cls = useMenuUI({ content: "min-w-44" });
</script>

<template>
  <template v-for="(item, i) in items" :key="i">
    <DropdownMenuSeparator
      v-if="isMenuSeparator(item)"
      :class="cls.separator"
    />
    <DropdownMenuSub v-else-if="hasMenuSubItems(item)">
      <DropdownMenuSubTrigger
        :class="[cls.subTrigger, 'justify-between data-[highlighted]:bg-hover']"
        :disabled="menuDisabled(item)"
      >
        <span class="flex-1">{{ menuLabel(item) }}</span>
        <icon-lucide-chevron-right data-direction="reading" :class="cls.icon" />
      </DropdownMenuSubTrigger>
      <DropdownMenuPortal>
        <DropdownMenuSubContent :side-offset="4" :class="cls.content">
          <MenuScrollArea>
            <MyWorkspaceMenuItems
              :items="menuSubItems(item)"
              @choose="emit('choose', $event)"
            />
          </MenuScrollArea>
        </DropdownMenuSubContent>
      </DropdownMenuPortal>
    </DropdownMenuSub>
    <DropdownMenuCheckboxItem
      v-else-if="isMenuCheckbox(item)"
      :model-value="menuChecked(item)"
      :class="cls.item"
      @update:model-value="updateMenuChecked(item, $event as boolean)"
    >
      <span class="flex-1">{{ menuLabel(item) }}</span>
      <DropdownMenuItemIndicator class="text-surface">
        <icon-lucide-check class="size-3.5" />
      </DropdownMenuItemIndicator>
    </DropdownMenuCheckboxItem>
    <DropdownMenuItem
      v-else
      :class="cls.item"
      :disabled="menuDisabled(item)"
      @select="emit('choose', item)"
    >
      <span class="flex-1">{{ menuLabel(item) }}</span>
      <AppShortcutText v-if="menuShortcut(item)">{{
        menuShortcut(item)
      }}</AppShortcutText>
    </DropdownMenuItem>
  </template>
</template>
