<script setup lang="ts">
// MyWorkspace: the prototype preview. Shows one top-level frame as a picture
// the editor draws, with its linked layers as click areas over it; a click
// goes to the linked frame, "Back" returns, Escape closes. Clicking where
// nothing is linked outlines the click areas for a moment, as Figma does.
import { useEventListener } from "@vueuse/core";
import { onBeforeUnmount, ref, watch } from "vue";

import { makeFigmaFromStore } from "@/app/automation/bridge/figma-factory";
import { useEditorStore } from "@/app/editor/active-store";
import {
  clickTarget,
  linkedLayers,
} from "@/app/editor/myworkspace-prototype-links";
import IconButton from "@/components/ui/button/IconButton.vue";

const props = defineProps<{ start: string }>();
const emit = defineEmits<{ close: [] }>();

const en = new URLSearchParams(location.search).get("lang") === "en";
const text = en
  ? { back: "Back", close: "Close (Esc)", failed: "Could not draw the frame" }
  : {
      back: "РќР°Р·Р°Рґ",
      close: "Р—Р°РєСЂС‹С‚СЊ (Esc)",
      failed: "РќРµ СѓРґР°Р»РѕСЃСЊ РЅР°СЂРёСЃРѕРІР°С‚СЊ С„СЂРµР№Рј",
    };

interface Hotspot {
  id: string;
  target: string;
  left: number;
  top: number;
  width: number;
  height: number;
}
interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

const store = useEditorStore();
const figma = makeFigmaFromStore(store);
const screenId = ref(props.start);
const history = ref<string[]>([]);
const picture = ref<string | null>(null);
const name = ref("");
const error = ref("");
const hotspots = ref<Hotspot[]>([]);
const hint = ref(false);
let hintTimer: ReturnType<typeof setTimeout> | undefined;

const boundsOf = (id: string) =>
  (figma.getNodeById(id) as unknown as { absoluteBoundingBox: Bounds } | null)
    ?.absoluteBoundingBox ?? null;

/** Draws the frame and places its linked layers over it, in percent of its size. */
async function show(id: string) {
  const node = store.graph.getNode(id);
  const frame = boundsOf(id);
  const layer = figma.getNodeById(id) as unknown as {
    exportAsync(settings: object): Promise<Uint8Array>;
  } | null;
  if (!node || !frame || !layer) return emit("close");
  name.value = node.name;
  error.value = "";
  try {
    const scale = Math.min(2, Math.max(1, 1600 / Math.max(frame.width, 1)));
    const bytes = await layer.exportAsync({
      format: "PNG",
      constraint: { type: "SCALE", value: scale },
    });
    if (picture.value) URL.revokeObjectURL(picture.value);
    picture.value = URL.createObjectURL(
      new Blob([bytes as BlobPart], { type: "image/png" }),
    );
  } catch (e) {
    picture.value = null;
    error.value = `${text.failed}: ${String(e)}`;
  }
  const layers = [node, ...linkedLayers(store.graph, id)];
  hotspots.value = layers.flatMap((layer) => {
    const target = clickTarget(store.graph, layer)?.target;
    const box = boundsOf(layer.id);
    if (!target || !box) return [];
    return [
      {
        id: layer.id,
        target: target.id,
        left: ((box.x - frame.x) / frame.width) * 100,
        top: ((box.y - frame.y) / frame.height) * 100,
        width: (box.width / frame.width) * 100,
        height: (box.height / frame.height) * 100,
      },
    ];
  });
}

function go(target: string) {
  history.value.push(screenId.value);
  screenId.value = target;
}
function back() {
  const previous = history.value.pop();
  if (previous) screenId.value = previous;
}
function showHint() {
  hint.value = true;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => (hint.value = false), 600);
}

watch(screenId, (id) => void show(id), { immediate: true });
useEventListener(window, "keydown", (e: KeyboardEvent) => {
  if (e.key === "Escape") {
    e.preventDefault();
    e.stopPropagation();
    emit("close");
  } else if (e.key === "Backspace" || e.key === "ArrowLeft") back();
});
onBeforeUnmount(() => {
  clearTimeout(hintTimer);
  if (picture.value) URL.revokeObjectURL(picture.value);
});
</script>

<template>
  <Teleport to="body">
    <div
      class="fixed inset-0 z-50 flex flex-col bg-panel"
      role="dialog"
      :aria-label="name"
      data-test-id="prototype-player"
    >
      <div class="flex items-center gap-2 border-b border-border px-3 py-2">
        <IconButton
          :label="text.back"
          :disabled="!history.length"
          data-test-id="prototype-back"
          @click="back"
        >
          <icon-lucide-arrow-left class="size-3.5" />
        </IconButton>
        <span
          class="min-w-0 flex-1 truncate text-xs text-surface"
          data-test-id="prototype-screen"
          >{{ name }}</span
        >
        <IconButton :label="text.close" @click="emit('close')">
          <icon-lucide-x class="size-3.5" />
        </IconButton>
      </div>
      <div class="flex min-h-0 flex-1 items-center justify-center p-6">
        <p v-if="error" class="text-xs text-muted">{{ error }}</p>
        <div v-else-if="picture" class="relative max-h-full max-w-full">
          <img
            :src="picture"
            :alt="name"
            class="block max-h-[calc(100vh-7rem)] max-w-full select-none"
            draggable="false"
            @click="showHint"
          />
          <button
            v-for="spot in hotspots"
            :key="spot.id"
            type="button"
            data-test-id="prototype-hotspot"
            class="absolute cursor-pointer rounded-sm outline-2 outline-accent hover:bg-accent/10"
            :class="hint ? 'outline' : 'outline-none'"
            :style="{
              left: spot.left + '%',
              top: spot.top + '%',
              width: spot.width + '%',
              height: spot.height + '%',
            }"
            :aria-label="store.graph.getNode(spot.target)?.name"
            @click="go(spot.target)"
          />
        </div>
      </div>
    </div>
  </Teleport>
</template>
