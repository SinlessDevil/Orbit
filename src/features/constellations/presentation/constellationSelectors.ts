// Pure screen data for the Constellations view: the open space, the visible
// scope, breadcrumbs, search results and what the selected node shows.
// No React and no IO, so every rule here is unit-testable.
import type { ConstellationSnapshot, IdeaNode, IdeaSpace } from "../contracts";
import { descendantIds, documentText } from "../domain/rules";

export interface ConstellationViewState {
  spaceId: string | null;
  selectedId: string | null;
  scopeId: string | null;
  query: string;
}

/** The chosen space if it is still active, otherwise the first active one. */
export function openSpace(
  data: ConstellationSnapshot,
  spaceId: string | null,
): IdeaSpace | null {
  return (
    data.spaces.find((s) => s.id === spaceId && !s.archived) ||
    data.spaces.find((s) => !s.archived) ||
    null
  );
}

/** Nodes from the scope node up to the root, root first. */
export function breadcrumbsOf(allNodes: IdeaNode[], scope: IdeaNode | null) {
  const trail: IdeaNode[] = [];
  for (
    let cursor = scope;
    cursor;
    cursor = allNodes.find((n) => n.id === cursor?.parentId) || null
  )
    trail.unshift(cursor);
  return trail;
}

/** Nodes whose title or document contains the query, case-insensitive. */
export function searchNodes(allNodes: IdeaNode[], query: string) {
  const q = query.trim().toLocaleLowerCase();
  if (!q) return [];
  return allNodes.filter((n) =>
    (n.title + " " + documentText(n.document)).toLocaleLowerCase().includes(q),
  );
}

/** Everything the screen derives from the snapshot and the view state. */
export function selectConstellationView(
  data: ConstellationSnapshot,
  view: ConstellationViewState,
  allNodes: IdeaNode[],
  scopeNodes: IdeaNode[],
) {
  const selected = allNodes.find((n) => n.id === view.selectedId) || null;
  const scopeIds = new Set(scopeNodes.map((n) => n.id));
  return {
    selected,
    searchResults: searchNodes(allNodes, view.query),
    // A node cannot move under itself or its own descendants.
    parentOptions: selected
      ? allNodes.filter((n) => !descendantIds(allNodes, selected.id).has(n.id))
      : [],
    selectedLinks: data.links.filter(
      (l) => l.sourceId === selected?.id || l.targetId === selected?.id,
    ),
    links: data.links.filter(
      (l) => scopeIds.has(l.sourceId) && scopeIds.has(l.targetId),
    ),
    attachments: data.attachments.filter((a) => a.nodeId === selected?.id),
  };
}

/** The node whose branch is shown: the chosen scope, else the space root. */
export function scopeOf(
  allNodes: IdeaNode[],
  scopeId: string | null,
  space: IdeaSpace | null,
) {
  return (
    allNodes.find((n) => n.id === scopeId) ||
    allNodes.find((n) => n.id === space?.rootId) ||
    null
  );
}

/** The scope node and all of its descendants. */
export function scopeNodesOf(allNodes: IdeaNode[], scope: IdeaNode | null) {
  if (!scope) return [];
  const ids = descendantIds(allNodes, scope.id);
  return allNodes.filter((n) => ids.has(n.id));
}
