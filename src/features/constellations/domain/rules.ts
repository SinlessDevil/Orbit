import type { IdeaNode, Position3 } from "../contracts";
export function descendantIds(
  nodes: readonly IdeaNode[],
  id: string,
): Set<string> {
  const result = new Set([id]),
    pending = [id];
  while (pending.length) {
    const parent = pending.pop()!;
    for (const n of nodes)
      if (n.parentId === parent && !result.has(n.id)) {
        result.add(n.id);
        pending.push(n.id);
      }
  }
  return result;
}
export function assertParent(
  nodes: readonly IdeaNode[],
  node: IdeaNode,
  parent: IdeaNode,
) {
  if (!node.parentId)
    throw new Error("Главную звезду нельзя переместить в другую ветку.");
  if (node.spaceId !== parent.spaceId)
    throw new Error("Узлы должны принадлежать одному пространству.");
  if (descendantIds(nodes, node.id).has(parent.id))
    throw new Error("Нельзя поместить узел внутрь собственной ветки.");
}
export function childPosition(
  nodes: readonly IdeaNode[],
  parent: IdeaNode,
): Position3 {
  const children = nodes.filter((n) => n.parentId === parent.id);
  let slot = children.length;
  // Search fixed orbital slots so deleting a child never stacks the next one on a sibling.
  for (let attempts = 0; attempts < 200; attempts++, slot++) {
    const angle = -Math.PI / 2 + slot * 2.3999632297,
      ring = 1 + Math.floor(slot / 7);
    const radius = (parent.parentId ? 290 : 420) * ring;
    const p = {
      x: parent.position.x + Math.cos(angle) * radius,
      y: parent.position.y + Math.sin(angle) * radius * 0.8,
      z: parent.position.z + Math.sin(slot * 1.7) * 100,
    };
    if (
      nodes.every(
        (n) => Math.hypot(n.position.x - p.x, n.position.y - p.y) > 180,
      )
    )
      return p;
  }
  return {
    x: parent.position.x + 500 + slot * 180,
    y: parent.position.y,
    z: 0,
  };
}
export function documentText(document: string): string {
  try {
    const walk = (n: { text?: string; content?: unknown[] }): string =>
      [
        n.text || "",
        ...(n.content || []).map((v) => walk(v as Parameters<typeof walk>[0])),
      ].join(" ");
    return walk(JSON.parse(document)).trim();
  } catch {
    return "";
  }
}
