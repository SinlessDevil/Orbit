// A world read as one document (the "Document" view): the scope star is the
// title and introduction, its branches are numbered sections, their leaves
// subsections and so on, each with its text and its files, images first and
// the cover before the rest, and its extra links to other stars (the
// dependencies the tree does not show). Built from the stars every time, so it
// never drifts from the constellation. Pure screen data, no React.
import type { IdeaAttachment, IdeaLink, IdeaNode } from "../contracts";

/** An extra link of a section's star, seen from that star. */
export interface DocumentLink {
  /** "out": this star → the other one; "in": the other one → this star. */
  direction: "out" | "in";
  /** The star at the other end. */
  node: IdeaNode;
  /** The link's label ("требует"), as the user wrote it; may be empty. */
  label: string;
  /** Its section number, "" for the document's title, null outside it. */
  number: string | null;
}

export interface DocumentSection {
  node: IdeaNode;
  /** 1 for the scope's branches, 2 for their leaves, ... */
  depth: number;
  /** "2", "2.3", "2.3.1": the section's place in the document. */
  number: string;
  /** Image files, the cover first. */
  images: IdeaAttachment[];
  /** Other files (documents, HTML, archives), by name. */
  files: IdeaAttachment[];
  /** Extra links, outgoing first, each group in document order. */
  links: DocumentLink[];
}

export interface WorldDocument {
  title: DocumentSection;
  sections: DocumentSection[];
}

/** Children in the order they were made (as the agent tools list them). */
function childrenOf(nodes: readonly IdeaNode[]) {
  const children = new Map<string, IdeaNode[]>();
  for (const n of nodes)
    if (n.parentId)
      children.set(n.parentId, [...(children.get(n.parentId) ?? []), n]);
  for (const list of children.values())
    list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return children;
}

function filesOf(node: IdeaNode, attachments: readonly IdeaAttachment[]) {
  const own = attachments.filter((a) => a.nodeId === node.id);
  const images = own
    .filter((a) => a.mime.startsWith("image/"))
    .sort(
      (a, b) => Number(b.id === node.coverId) - Number(a.id === node.coverId),
    );
  const files = own
    .filter((a) => !a.mime.startsWith("image/"))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { images, files };
}

/** The document of the subtree under `scopeId`; null if it is not a star. */
export function worldDocument(
  nodes: readonly IdeaNode[],
  attachments: readonly IdeaAttachment[],
  scopeId: string,
  links: readonly IdeaLink[] = [],
): WorldDocument | null {
  const scope = nodes.find((n) => n.id === scopeId);
  if (!scope) return null;
  const children = childrenOf(nodes);
  const sections: DocumentSection[] = [];
  // Depth first in reading order: a star, then its branch, then the next
  // star. A stack instead of recursion; a star met twice (a damaged parent
  // chain) is not read again, so the walk always ends.
  const seen = new Set([scope.id]);
  type Step = { node: IdeaNode; depth: number; number: string };
  const steps: Step[] = [];
  const later = (parent: IdeaNode, depth: number, prefix: string) => {
    const kids = children.get(parent.id) ?? [];
    for (let i = kids.length - 1; i >= 0; i--)
      steps.push({ node: kids[i], depth, number: prefix + (i + 1) });
  };
  later(scope, 1, "");
  while (steps.length) {
    const { node, depth, number } = steps.pop()!;
    if (seen.has(node.id)) continue;
    seen.add(node.id);
    sections.push({
      node,
      depth,
      number,
      ...filesOf(node, attachments),
      links: [],
    });
    later(node, depth + 1, number + ".");
  }
  const title: DocumentSection = {
    node: scope,
    depth: 0,
    number: "",
    ...filesOf(scope, attachments),
    links: [],
  };
  attachLinks([title, ...sections], nodes, links);
  return { title, sections };
}

/** Fills each section's links; a link between two stars shows on both. */
function attachLinks(
  sections: DocumentSection[],
  nodes: readonly IdeaNode[],
  links: readonly IdeaLink[],
) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const numbers = new Map(sections.map((s) => [s.node.id, s.number]));
  for (const section of sections) {
    const id = section.node.id;
    for (const link of links) {
      const other =
        link.sourceId === id
          ? link.targetId
          : link.targetId === id
            ? link.sourceId
            : null;
      const node = other ? byId.get(other) : undefined;
      if (!node || other === id) continue;
      section.links.push({
        direction: link.sourceId === id ? "out" : "in",
        node,
        label: link.label,
        number: numbers.get(node.id) ?? null,
      });
    }
    // Outgoing first; then in document order, stars outside it last.
    section.links.sort(
      (a, b) =>
        Number(a.direction === "in") - Number(b.direction === "in") ||
        Number(a.number === null) - Number(b.number === null) ||
        (a.number ?? a.node.title).localeCompare(
          b.number ?? b.node.title,
          undefined,
          { numeric: true },
        ),
    );
  }
}
