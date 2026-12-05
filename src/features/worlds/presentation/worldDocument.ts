// A world read as one document (the "Document" view): the scope star is the
// title and introduction, its branches are numbered sections, their leaves
// subsections and so on, each with its text and its files, images first and
// the cover before the rest. Built from the stars every time, so it never
// drifts from the constellation. Pure screen data, no React.
import type { IdeaAttachment, IdeaNode } from "../contracts";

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
): WorldDocument | null {
  const scope = nodes.find((n) => n.id === scopeId);
  if (!scope) return null;
  const children = childrenOf(nodes);
  const sections: DocumentSection[] = [];
  const walk = (parent: IdeaNode, depth: number, prefix: string) =>
    (children.get(parent.id) ?? []).forEach((node, i) => {
      const number = prefix + (i + 1);
      sections.push({
        node,
        depth,
        number,
        ...filesOf(node, attachments),
      });
      walk(node, depth + 1, number + ".");
    });
  walk(scope, 1, "");
  return {
    title: {
      node: scope,
      depth: 0,
      number: "",
      ...filesOf(scope, attachments),
    },
    sections,
  };
}
