// MyWorkspace: prototype links as Figma keeps them, in a layer's
// `prototypeInteractions`. A link names its target frame by GUID: the frame's
// source ID when it came from a file, else its own ID (which a save keeps; the
// .fig writer maps links when it cannot, see myworkspace-prototype.ts). Only
// "on click, navigate to" is edited here; Figma's other interactions on the
// same layer are kept as they are.
import type { SceneGraph, SceneNode } from "@open-pencil/scene-graph";

import { recordAgentEdit } from "@/app/automation/execution/editor";
import type { EditorStore } from "@/app/editor/active-store";

interface Guid {
  sessionID: number;
  localID: number;
}
type Record_ = Record<string, unknown>;

/** Layer types a link can lead to: the page's top-level frames. */
const SCREEN_TYPES = new Set([
  "FRAME",
  "COMPONENT",
  "COMPONENT_SET",
  "INSTANCE",
]);

const isRecord = (value: unknown): value is Record_ =>
  typeof value === "object" && value !== null;
const isGuid = (value: unknown): value is Guid =>
  isRecord(value) &&
  typeof value.sessionID === "number" &&
  typeof value.localID === "number";

/** The GUID a link names this frame with. */
export function linkKey(node: SceneNode): string {
  return node.source.id || node.id;
}

/** The page's top-level frames, the screens a prototype moves between. */
export function screensOf(graph: SceneGraph, pageId: string): SceneNode[] {
  return graph
    .getChildren(pageId)
    .filter((n) => n.visible && SCREEN_TYPES.has(n.type));
}

/** The top-level frame a layer is in, or the layer itself when it is one. */
export function screenOf(
  graph: SceneGraph,
  nodeId: string,
  pageId: string,
): SceneNode | null {
  let node = graph.getNode(nodeId);
  while (node && node.parentId !== pageId)
    node = node.parentId ? graph.getNode(node.parentId) : undefined;
  return node && SCREEN_TYPES.has(node.type) ? node : null;
}

/** The layer a GUID names: the one that keeps it as its source, else the one with that ID. */
export function targetOf(graph: SceneGraph, key: string): SceneNode | null {
  for (const node of graph.nodes.values())
    if (node.source.id === key) return node;
  return graph.getNode(key) ?? null;
}

function interactionsOf(node: SceneNode): unknown[] {
  const raw = node.source.fig.rawNodeFields.prototypeInteractions;
  return Array.isArray(raw) ? raw : [];
}

/** Where a click on this layer leads, as a GUID, from its first "on click, navigate" link. */
function clickLink(
  interactions: unknown[],
): { index: number; key: string } | null {
  for (const [index, interaction] of interactions.entries()) {
    if (!isRecord(interaction) || interaction.isDeleted === true) continue;
    const event = interaction.event;
    if (!isRecord(event) || event.interactionType !== "ON_CLICK") continue;
    const action = Array.isArray(interaction.actions)
      ? interaction.actions[0]
      : null;
    if (!isRecord(action) || action.navigationType !== "NAVIGATE") continue;
    if (!isGuid(action.transitionNodeID)) continue;
    const { sessionID, localID } = action.transitionNodeID;
    return { index, key: `${sessionID}:${localID}` };
  }
  return null;
}

/** The frame a click on this layer leads to: its key, and the frame while it exists. */
export function clickTarget(
  graph: SceneGraph,
  node: SceneNode,
): { key: string; target: SceneNode | null } | null {
  const link = clickLink(interactionsOf(node));
  return link ? { key: link.key, target: targetOf(graph, link.key) } : null;
}

/** Every layer of a page with a click link, in the order the page draws them. */
export function linkedLayers(graph: SceneGraph, rootId: string): SceneNode[] {
  const found: SceneNode[] = [];
  const walk = (id: string) => {
    for (const node of graph.getChildren(id)) {
      if (!node.visible) continue;
      if (clickLink(interactionsOf(node))) found.push(node);
      walk(node.id);
    }
  };
  walk(rootId);
  return found;
}

/**
 * Links a click on the layer to `target` (null removes the link), as one undo step. The
 * link's own ID is left to the next save, which mints it.
 */
export async function setClickLink(
  store: EditorStore,
  nodeId: string,
  target: SceneNode | null,
  label: string,
): Promise<void> {
  const node = store.graph.getNode(nodeId);
  if (!node) return;
  const interactions = [...interactionsOf(node)];
  const link = clickLink(interactions);
  if (target) {
    const [sessionID, localID] = linkKey(target).split(":").map(Number);
    const previous = link ? (interactions[link.index] as Record_) : null;
    const previousAction =
      previous && Array.isArray(previous.actions) ? previous.actions[0] : null;
    const record = {
      ...previous,
      event: { interactionType: "ON_CLICK" },
      actions: [
        {
          connectionType: "INTERNAL_NODE",
          navigationType: "NAVIGATE",
          transitionType: "INSTANT_TRANSITION",
          ...(isRecord(previousAction) ? previousAction : {}),
          transitionNodeID: { sessionID, localID },
        },
      ],
      isDeleted: false,
    };
    interactions.splice(
      link?.index ?? interactions.length,
      link ? 1 : 0,
      record,
    );
  } else if (link) interactions.splice(link.index, 1);
  else return;
  const rawNodeFields: Record_ = { ...node.source.fig.rawNodeFields };
  if (interactions.length > 0)
    rawNodeFields.prototypeInteractions = interactions;
  else delete rawNodeFields.prototypeInteractions;
  await recordAgentEdit(
    store,
    { label, pageId: store.state.currentPageId },
    () => {
      store.graph.updateNode(nodeId, {
        source: { ...node.source, fig: { ...node.source.fig, rawNodeFields } },
      } as Partial<SceneNode>);
    },
  );
}
