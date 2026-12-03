<script setup lang="ts">
// MyWorkspace: find layers, as Figma's Find (Ctrl+F). Searches the names and
// the text of the current page's layers; a result selects its layer and
// brings it into view; "Select all" selects every match, which Edit > Rename
// selection can then rename with find and replace. "Replace" changes the text
// of text layers: each match's characters are inserted and deleted through
// the editor's Figma API, so the text keeps its styled ranges, boxes resize,
// and the whole replacement is one undo step.
import { useEventListener } from "@vueuse/core";
import { computed, nextTick, ref, useTemplateRef, watch } from "vue";

import type { SceneNode } from "@open-pencil/scene-graph";

import { makeFigmaFromStore } from "@/app/automation/bridge/figma-factory";
import { recordAgentEdit } from "@/app/automation/execution/editor";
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
      replaceWith: "Replace with",
      replace: "Replace",
      replaceAll: "Replace all",
      replaced: "Replaced: {n}",
    }
  : {
      title: "Найти слои",
      find: "Название или текст",
      none: "Ничего не найдено",
      all: "Выделить все",
      rename: "Переименовать…",
      more: "Показаны первые {n}",
      replaceWith: "Заменить на",
      replace: "Заменить",
      replaceAll: "Заменить всё",
      replaced: "Заменено: {n}",
    };

/** The part of the editor's Figma API text layer the replacement uses. */
interface TextLayer {
  type: string;
  characters: string;
  getRangeAllFontNames(
    start: number,
    end: number,
  ): { family: string; style: string }[];
  insertCharacters(start: number, characters: string, useStyle: "BEFORE"): void;
  deleteCharacters(start: number, end: number): void;
}

const store = useEditorStore();
const open = ref(false);
const query = ref("");
const replacement = ref("");
const status = ref("");
const input = useTemplateRef<HTMLInputElement>("input");

/** Layers of the current page whose name or text contains the query. */
const results = computed<SceneNode[]>(() => {
  const term = query.value.trim().toLocaleLowerCase();
  void store.state.sceneVersion; // results follow edits, replacements included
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

/** Text layers among the results whose text contains the query. */
const textMatches = computed(() => {
  const term = query.value.trim().toLocaleLowerCase();
  return results.value.filter(
    (n) => n.type === "TEXT" && n.text.toLocaleLowerCase().includes(term),
  );
});

/** Replaces every match of the query in these text layers, as one undo step. */
async function replaceIn(nodes: SceneNode[]) {
  const term = query.value.trim();
  if (!term || !nodes.length) return;
  const needle = term.toLowerCase();
  const figma = makeFigmaFromStore(store);
  let count = 0;
  await recordAgentEdit(
    store,
    { label: "Replace text", pageId: store.state.currentPageId },
    async () => {
      for (const node of nodes) {
        const layer = figma.getNodeById(node.id) as unknown as TextLayer | null;
        if (!layer || layer.type !== "TEXT") continue;
        const length = layer.characters.length;
        for (const font of layer.getRangeAllFontNames(0, length))
          await figma.loadFontAsync(font);
        const lower = layer.characters.toLowerCase(),
          starts: number[] = [];
        for (
          let i = lower.indexOf(needle);
          i >= 0;
          i = lower.indexOf(needle, i + needle.length)
        )
          starts.push(i);
        for (const start of starts.reverse()) {
          if (replacement.value)
            layer.insertCharacters(
              start + term.length,
              replacement.value,
              "BEFORE",
            );
          layer.deleteCharacters(start, start + term.length);
          count++;
        }
      }
    },
  );
  status.value = text.replaced.replace("{n}", String(count));
}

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
  status.value = "";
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
      <div class="mt-2 flex gap-2">
        <input
          v-model="replacement"
          data-test-id="find-layers-replacement"
          :aria-label="text.replaceWith"
          :placeholder="text.replaceWith"
          class="min-w-0 flex-1 rounded border border-border bg-input px-2 py-1.5 text-xs text-surface outline-none focus:border-accent"
        />
        <AppButton
          variant="outline"
          data-test-id="find-layers-replace"
          :disabled="!textMatches.length"
          @click="replaceIn(textMatches.slice(0, 1))"
          >{{ text.replace }}</AppButton
        >
        <AppButton
          variant="outline"
          data-test-id="find-layers-replace-all"
          :disabled="!textMatches.length"
          @click="replaceIn(textMatches)"
          >{{ text.replaceAll }}</AppButton
        >
      </div>
      <p v-if="status" class="mt-1 text-2xs text-muted" role="status">
        {{ status }}
      </p>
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
