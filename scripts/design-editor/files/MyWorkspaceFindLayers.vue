<script setup lang="ts">
// MyWorkspace: find layers, as Figma's Find (Ctrl+F). Searches the names and
// the text of the current page's layers; a result selects its layer and
// brings it into view; "Select all" selects every match, which Edit > Rename
// selection can then rename with find and replace.
import { useEventListener } from "@vueuse/core";
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";

import type { SceneNode } from "@open-pencil/scene-graph";

import { useEditorStore } from "@/app/editor/active-store";
import { focusNodes } from "@/app/editor/selection/focus";
import { requestRenameSelection } from "@/app/editor/selection/rename-dialog";
import AppButton from "@/components/ui/button/AppButton.vue";
import IconButton from "@/components/ui/button/IconButton.vue";
import {
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogRoot,
} from "@/components/ui/dialog";

const LIMIT = 200;
const en = new URLSearchParams(location.search).get("lang") === "en";
const text = en
  ? {
      title: "Find layers",
      find: "Name or text",
      none: "Nothing found",
      all: "Select all",
      rename: "Rename…",
      more: "First {n} shown",
    }
  : {
      title: "Найти слои",
      find: "Название или текст",
      none: "Ничего не найдено",
      all: "Выделить все",
      rename: "Переименовать…",
      more: "Показаны первые {n}",
    };

const store = useEditorStore();
const open = ref(false);
const query = ref("");
const input = useTemplateRef<HTMLInputElement>("input");

/** Layers of the current page whose name or text contains the query. */
const results = computed<SceneNode[]>(() => {
  const term = query.value.trim().toLocaleLowerCase();
  if (!open.value || !term) return [];
  const found: SceneNode[] = [];
  const walk = (parentId: string) => {
    for (const node of store.graph.getChildren(parentId)) {
      if (found.length > LIMIT) return;
      const name = node.name.toLocaleLowerCase();
      const body = node.type === "TEXT" ? node.text.toLocaleLowerCase() : "";
      if (name.includes(term) || body.includes(term)) found.push(node);
      walk(node.id);
    }
  };
  walk(store.state.currentPageId);
  return found;
});

function show() {
  open.value = true;
  void nextTick(() => input.value?.select());
}
function choose(ids: string[]) {
  focusNodes(store, ids);
}
function renameAll() {
  choose(results.value.slice(0, LIMIT).map((n) => n.id));
  open.value = false;
  requestRenameSelection(store);
}

// Ctrl+F / Cmd+F opens it, except while typing in a field.
useEventListener(window, "keydown", (e: KeyboardEvent) => {
  if (
    !(e.ctrlKey || e.metaKey) ||
    e.shiftKey ||
    e.altKey ||
    e.key.toLowerCase() !== "f"
  )
    return;
  const target = e.target as HTMLElement | null;
  if (target?.closest('input, textarea, [contenteditable="true"]')) return;
  e.preventDefault();
  show();
});
watch(open, (value) => {
  if (!value) query.value = "";
});
</script>

<template>
  <IconButton
    :label="`${text.title} (Ctrl+F)`"
    data-test-id="app-find-layers"
    @click="show"
  >
    <icon-lucide-search class="size-3.5" />
  </IconButton>
  <AppDialogRoot v-model:open="open" size="sm">
    <AppDialogHeader :heading="text.title" />
    <AppDialogBody>
      <input
        ref="input"
        v-model="query"
        data-test-id="find-layers-input"
        :aria-label="text.find"
        :placeholder="text.find"
        class="w-full rounded border border-border bg-input px-2 py-1.5 text-xs text-surface outline-none focus:border-accent"
        @keydown.enter="results.length && choose([results[0].id])"
      />
      <ul
        :aria-label="text.title"
        class="mt-2 max-h-64 space-y-0.5 overflow-auto text-xs"
      >
        <li v-for="node in results.slice(0, LIMIT)" :key="node.id">
          <button
            type="button"
            data-test-id="find-layers-result"
            class="flex w-full items-center gap-2 rounded px-2 py-1 text-start text-surface hover:bg-hover"
            @click="choose([node.id])"
          >
            <span class="min-w-0 flex-1 truncate">{{ node.name }}</span>
            <span class="shrink-0 text-2xs text-muted">{{ node.type }}</span>
          </button>
        </li>
      </ul>
      <p v-if="query.trim() && !results.length" class="mt-2 text-xs text-muted">
        {{ text.none }}
      </p>
      <p v-if="results.length > LIMIT" class="mt-2 text-2xs text-muted">
        {{ text.more.replace("{n}", String(LIMIT)) }}
      </p>
    </AppDialogBody>
    <AppDialogFooter>
      <AppButton
        variant="outline"
        :disabled="!results.length"
        @click="choose(results.slice(0, LIMIT).map((n) => n.id))"
      >
        {{ text.all }}
      </AppButton>
      <AppButton
        variant="solid"
        :disabled="!results.length"
        @click="renameAll"
        >{{ text.rename }}</AppButton
      >
    </AppDialogFooter>
  </AppDialogRoot>
</template>
