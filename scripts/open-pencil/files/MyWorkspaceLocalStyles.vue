<script setup lang="ts">
// MyWorkspace: the document's local styles on the right panel with nothing
// selected, as in Figma: text, color, effect and grid styles by name, a
// swatch for colors and the font for text. Clicking a style selects the
// layers on this page that use it. Styles are applied from a layer's own
// fields (the style picker next to Fill, Typography, Effects).
import { computed } from "vue";

import type { SceneNode, SharedStyleKind } from "@open-pencil/scene-graph";
import {
  getSharedStyles,
  sharedStyleRefKey,
} from "@open-pencil/scene-graph/shared-styles";
import { useSceneComputed } from "@open-pencil/vue/internal/scene-computed";

import { useEditorStore } from "@/app/editor/active-store";
import { focusNodes } from "@/app/editor/selection/focus";
import PanelSection from "@/components/ui/panel/PanelSection.vue";

const en = new URLSearchParams(location.search).get("lang") === "en";
const text = en
  ? {
      title: "Local styles",
      none: "No local styles",
      text: "Text",
      fill: "Color",
      effect: "Effects",
      grid: "Grids",
      use: "Select layers with this style",
    }
  : {
      title: "Локальные стили",
      none: "Нет локальных стилей",
      text: "Текст",
      fill: "Цвет",
      effect: "Эффекты",
      grid: "Сетки",
      use: "Выделить слои с этим стилем",
    };
const KINDS: Array<"text" | "fill" | "effect" | "grid"> = [
  "text",
  "fill",
  "effect",
  "grid",
];

const store = useEditorStore();
const groups = useSceneComputed(() => {
  void store.state.sceneVersion;
  return KINDS.map((kind) => ({
    kind,
    styles: getSharedStyles(store.graph, kind),
  })).filter((group) => group.styles.length > 0);
});
const empty = computed(() => groups.value.length === 0);

function swatch(nodeId: string): string | null {
  const fill = store.graph.getNode(nodeId)?.fills?.[0];
  if (!fill || fill.type !== "SOLID") return null;
  const { r, g, b } = fill.color;
  return `rgb(${Math.round(r * 255)} ${Math.round(g * 255)} ${Math.round(b * 255)} / ${fill.opacity ?? 1})`;
}
function font(nodeId: string): string {
  const node = store.graph.getNode(nodeId);
  return node ? `${node.fontFamily} · ${node.fontSize}` : "";
}
/** Layers of the current page bound to the style. */
function select(kind: SharedStyleKind, styleId: string) {
  const key = sharedStyleRefKey(kind) as keyof SceneNode;
  const ids: string[] = [];
  const walk = (parentId: string) => {
    for (const node of store.graph.getChildren(parentId)) {
      if (node[key] === styleId) ids.push(node.id);
      walk(node.id);
    }
  };
  walk(store.state.currentPageId);
  focusNodes(store, ids);
}
</script>

<template>
  <PanelSection :label="text.title" :empty="empty" data-test-id="local-styles">
    <div v-if="empty" class="mt-1 text-2xs text-muted">{{ text.none }}</div>
    <div v-for="group in groups" :key="group.kind" class="mt-2">
      <div class="mb-1 text-2xs text-muted">{{ text[group.kind] }}</div>
      <button
        v-for="style in group.styles"
        :key="style.id"
        type="button"
        :title="text.use"
        data-test-id="local-style"
        class="flex w-full items-center gap-2 rounded px-1 py-1 text-start text-xs text-surface hover:bg-hover"
        @click="select(group.kind, style.id)"
      >
        <span
          v-if="group.kind === 'fill'"
          class="size-3.5 shrink-0 rounded-sm border border-border"
          :style="{ background: swatch(style.nodeId) ?? 'transparent' }"
        />
        <span
          v-else-if="group.kind === 'text'"
          class="w-3.5 shrink-0 text-center text-2xs text-muted"
          >Aa</span
        >
        <span v-else class="w-3.5 shrink-0 text-center text-2xs text-muted"
          >◇</span
        >
        <span class="min-w-0 flex-1 truncate">{{ style.name }}</span>
        <span
          v-if="group.kind === 'text'"
          class="shrink-0 text-2xs text-muted"
          >{{ font(style.nodeId) }}</span
        >
      </button>
    </div>
  </PanelSection>
</template>
