<script setup lang="ts">
// MyWorkspace: the Prototype tab, as Figma's. A selected layer leads to one
// of the page's top-level frames on click; the page's links are listed and
// select their layer; "Preview" clicks through the frames from the selected
// one. Links are stored as Figma stores them, so they open in Figma too
// (myworkspace-prototype-links.ts).
import { computed, ref } from "vue";

import { useEditorStore } from "@/app/editor/active-store";
import {
  clickTarget,
  linkedLayers,
  screenOf,
  screensOf,
  setClickLink,
} from "@/app/editor/myworkspace-prototype-links";
import { focusNodes } from "@/app/editor/selection/focus";
import AppButton from "@/components/ui/button/AppButton.vue";

import MyWorkspacePrototypePlayer from "./MyWorkspacePrototypePlayer.vue";

const en = new URLSearchParams(location.search).get("lang") === "en";
const text = en
  ? {
      interactions: "Interaction",
      onClick: "On click, navigate to",
      none: "None",
      gone: "A deleted frame",
      select: "Select a layer to link it to a frame.",
      several: "Select one layer to link it.",
      links: "Links on this page",
      noLinks: "No links yet.",
      preview: "Preview",
      noScreens: "The page has no frames to show.",
      label: "Prototype link",
    }
  : {
      interactions: "Взаимодействие",
      onClick: "По щелчку перейти к",
      none: "Нет",
      gone: "Удалённый фрейм",
      select: "Выберите слой, чтобы связать его с фреймом.",
      several: "Чтобы задать связь, выберите один слой.",
      links: "Связи на странице",
      noLinks: "Связей пока нет.",
      preview: "Просмотр",
      noScreens: "На странице нет фреймов для показа.",
      label: "Prototype link",
    };

const store = useEditorStore();
const playing = ref<string | null>(null);

const pageId = computed(() => store.state.currentPageId);
const screens = computed(() => {
  void store.state.sceneVersion;
  return screensOf(store.graph, pageId.value);
});
const selected = computed(() => {
  void store.state.sceneVersion;
  const ids = [...store.state.selectedIds];
  return ids.length === 1 ? (store.graph.getNode(ids[0]) ?? null) : null;
});
const current = computed(() =>
  selected.value ? clickTarget(store.graph, selected.value) : null,
);
/** The frames this layer can lead to: every other top-level frame. */
const choices = computed(() => {
  const own = selected.value
    ? screenOf(store.graph, selected.value.id, pageId.value)
    : null;
  return screens.value.filter((s) => s.id !== own?.id);
});
const links = computed(() => {
  void store.state.sceneVersion;
  return linkedLayers(store.graph, pageId.value).map((layer) => ({
    layer,
    target: clickTarget(store.graph, layer)?.target ?? null,
  }));
});

function choose(event: Event) {
  const node = selected.value;
  if (!node) return;
  const id = (event.target as HTMLSelectElement).value;
  const target = id ? (store.graph.getNode(id) ?? null) : null;
  void setClickLink(store, node.id, target, text.label);
}

/** Starts at the selection's frame, else at the page's first frame. */
function preview() {
  const fromSelection = [...store.state.selectedIds]
    .map((id) => screenOf(store.graph, id, pageId.value))
    .find(Boolean);
  playing.value = (fromSelection ?? screens.value[0])?.id ?? null;
}
</script>

<template>
  <div
    class="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-3 text-xs text-surface"
    data-test-id="prototype-panel"
  >
    <section class="space-y-2">
      <h3 class="text-2xs font-semibold text-muted">
        {{ text.interactions }}
      </h3>
      <p v-if="!store.state.selectedIds.size" class="text-muted">
        {{ text.select }}
      </p>
      <p v-else-if="!selected" class="text-muted">{{ text.several }}</p>
      <label v-else class="flex flex-col gap-1">
        <span class="text-muted">{{ text.onClick }}</span>
        <select
          data-test-id="prototype-target"
          :value="current?.target?.id ?? (current ? '?' : '')"
          class="w-full rounded border border-border bg-input px-2 py-1.5 text-xs text-surface outline-none focus:border-accent"
          @change="choose"
        >
          <option value="">{{ text.none }}</option>
          <option v-if="current && !current.target" value="?" disabled>
            {{ text.gone }}
          </option>
          <option v-for="screen in choices" :key="screen.id" :value="screen.id">
            {{ screen.name }}
          </option>
        </select>
      </label>
    </section>

    <section class="space-y-1">
      <h3 class="text-2xs font-semibold text-muted">{{ text.links }}</h3>
      <p v-if="!links.length" class="text-muted">{{ text.noLinks }}</p>
      <ul v-else class="space-y-0.5">
        <li v-for="link in links" :key="link.layer.id">
          <button
            type="button"
            data-test-id="prototype-link"
            class="flex w-full items-center gap-1 rounded px-2 py-1 text-start hover:bg-hover"
            @click="focusNodes(store, [link.layer.id])"
          >
            <span class="min-w-0 truncate">{{ link.layer.name }}</span>
            <span class="shrink-0 text-muted">→</span>
            <span
              class="min-w-0 truncate"
              :class="{ 'text-muted': !link.target }"
            >
              {{ link.target?.name ?? text.gone }}
            </span>
          </button>
        </li>
      </ul>
    </section>

    <AppButton
      variant="outline"
      data-test-id="prototype-preview"
      :disabled="!screens.length"
      :title="screens.length ? undefined : text.noScreens"
      @click="preview"
    >
      <icon-lucide-play class="size-3.5" />
      {{ text.preview }}
    </AppButton>

    <MyWorkspacePrototypePlayer
      v-if="playing"
      :start="playing"
      @close="playing = null"
    />
  </div>
</template>
