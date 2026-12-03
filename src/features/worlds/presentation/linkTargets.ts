// World stars as targets of [[links]] from other sections. Pure.
import type { WorkspaceLinkTarget } from "../../../platform/links/contracts";
import type { WorldSnapshot } from "../contracts";

/** Every star, with its world as context; archived with its world. */
export function starLinkTargets(world: WorldSnapshot): WorkspaceLinkTarget[] {
  const spaces = new Map(world.spaces.map((s) => [s.id, s]));
  return world.nodes.map((n) => {
    const space = spaces.get(n.spaceId);
    return {
      kind: "star",
      id: n.id,
      title: n.title,
      context: space?.title ?? "",
      archived: !!space?.archived,
    };
  });
}

/** Where a linked star opens (its world, from the root), or null. */
export function starLocation(world: WorldSnapshot, nodeId: string) {
  const node = world.nodes.find((n) => n.id === nodeId),
    space = node && world.spaces.find((s) => s.id === node.spaceId);
  return node && space
    ? { spaceId: space.id, rootId: space.rootId, nodeId: node.id }
    : null;
}
