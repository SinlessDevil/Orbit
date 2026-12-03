// MyWorkspace: prototype links survive saving. A link names its target
// frame by the GUID the frame had when the link was made; a save can give a
// layer another GUID (a copy that kept its original's ID, a GUID already
// taken), so every link is written with the GUID its target is saved under,
// the same table the layers themselves use (as slide animations do). A link
// whose target is gone stays as it was, as Figma keeps it. A link made in
// MyWorkspace has no ID yet: it gets one from the save's counter.
import type { GUID } from "@open-pencil/scene-graph/primitives";

import {
  getOrCreateNodeGuid,
  type KiwiNodeChange,
  type SceneNodeToKiwiContext,
} from "./context";

const guidKey = (guid: GUID) => `${guid.sessionID}:${guid.localID}`;
const isGuid = (value: unknown): value is GUID =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as GUID).sessionID === "number" &&
  typeof (value as GUID).localID === "number";

/** The layer each GUID names: the one that keeps it as its source, else the one with that ID. */
const owners = new WeakMap<SceneNodeToKiwiContext, Map<string, string>>();
function ownerOf(
  context: SceneNodeToKiwiContext,
  guid: GUID,
): string | undefined {
  let map = owners.get(context);
  if (!map) {
    map = new Map();
    for (const node of context.graph.nodes.values())
      if (node.source.id && !map.has(node.source.id))
        map.set(node.source.id, node.id);
    owners.set(context, map);
  }
  const key = guidKey(guid);
  return map.get(key) ?? (context.graph.getNode(key) ? key : undefined);
}

/** Rewrites the targets of a layer's prototype links to the GUIDs this save gives them. */
export function remapPrototypeLinks(
  context: SceneNodeToKiwiContext,
  nc: KiwiNodeChange,
  localIdCounter: { value: number },
): void {
  const interactions = nc.prototypeInteractions;
  if (!Array.isArray(interactions) || nc.type === "SLIDE") return;
  nc.prototypeInteractions = interactions.map((interaction: unknown) => {
    if (typeof interaction !== "object" || interaction === null)
      return interaction;
    const record = interaction as Record<string, unknown>;
    const actions = Array.isArray(record.actions)
      ? record.actions.map((action: unknown) => {
          if (typeof action !== "object" || action === null) return action;
          const target = (action as Record<string, unknown>).transitionNodeID;
          if (!isGuid(target)) return action;
          const owner = ownerOf(context, target);
          const guid =
            owner && getOrCreateNodeGuid(context, owner, localIdCounter);
          return guid ? { ...action, transitionNodeID: guid } : action;
        })
      : record.actions;
    return {
      ...record,
      id: isGuid(record.id)
        ? record.id
        : { sessionID: 1, localID: localIdCounter.value++ },
      actions,
    };
  }) as KiwiNodeChange["prototypeInteractions"];
}
