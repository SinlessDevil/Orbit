// Notes documents: the Tiptap nodes a note may contain on top of the shared
// base (checklists and links), and pure readers of a document — plain text,
// checklist progress and link targets. No React, editor or storage here.
import { richDocumentWith } from "../../../platform/text/document";

/** What a link inside a note can point to; stored by stable id only. */
export const LINK_KINDS = ["note", "card", "star"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
export interface LinkTarget {
  kind: LinkKind;
  id: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Validator of a note document: base nodes, checklists and links. */
export const noteDocument = richDocumentWith({
  taskList: () => true,
  taskItem: (a) => a.checked === undefined || typeof a.checked === "boolean",
  noteLink: (a) =>
    LINK_KINDS.includes(a.kind as LinkKind) &&
    typeof a.id === "string" &&
    UUID.test(a.id) &&
    typeof a.title === "string" &&
    a.title.length <= 200,
});

type Node = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: Node[];
};
function parse(document: string): Node | null {
  try {
    return JSON.parse(document) as Node;
  } catch {
    return null;
  }
}
function walk(node: Node, visit: (n: Node) => void) {
  visit(node);
  for (const c of node.content || []) walk(c, visit);
}

const BLOCKS = new Set([
  "paragraph",
  "heading",
  "codeBlock",
  "listItem",
  "taskItem",
  "blockquote",
  "horizontalRule",
]);
/**
 * Plain text of a note for previews and search: one line per paragraph,
 * heading or list item; checklist items start with ☐ or ☑; links show their
 * title. Spaces inside a line are collapsed. "" if the document is unreadable.
 */
export function plainTextOf(document: string) {
  const root = parse(document);
  if (!root) return "";
  const lines: string[] = [];
  let line = "";
  const flush = () => {
    if (line) lines.push(line);
    line = "";
  };
  const visit = (n: Node) => {
    const block = n.type !== undefined && BLOCKS.has(n.type);
    if (block) flush();
    if (n.type === "taskItem") line += n.attrs?.checked ? "☑ " : "☐ ";
    if (n.type === "text") line += n.text || "";
    else if (n.type === "hardBreak") line += "\n";
    else if (n.type === "noteLink") line += String(n.attrs?.title || "");
    for (const c of n.content || []) {
      // A task item's paragraph continues the item's line.
      if (n.type === "taskItem" && c.type === "paragraph") {
        for (const i of c.content || []) visit(i);
        flush();
      } else visit(c);
    }
    if (block) flush();
  };
  visit(root);
  flush();
  return lines
    .flatMap((l) => l.split("\n"))
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter((l) => l && l !== "☐" && l !== "☑")
    .join("\n");
}

/** Checked and total checklist items; total 0 when the note has none. */
export function checklistProgress(document: string) {
  let done = 0,
    total = 0;
  const root = parse(document);
  if (root)
    walk(root, (n) => {
      if (n.type !== "taskItem") return;
      total++;
      if (n.attrs?.checked) done++;
    });
  return { done, total };
}

/** Distinct link targets of a note, in order of appearance. */
export function linkTargets(document: string): LinkTarget[] {
  const root = parse(document),
    seen = new Set<string>(),
    out: LinkTarget[] = [];
  if (root)
    walk(root, (n) => {
      if (n.type !== "noteLink") return;
      const kind = n.attrs?.kind as LinkKind,
        id = String(n.attrs?.id || "");
      if (!LINK_KINDS.includes(kind) || seen.has(kind + id)) return;
      seen.add(kind + id);
      out.push({ kind, id });
    });
  return out;
}

/** The same document with every checklist item unchecked (new from template). */
export function uncheckAll(document: string) {
  const root = parse(document);
  if (!root) return document;
  walk(root, (n) => {
    if (n.type === "taskItem") n.attrs = { ...n.attrs, checked: false };
  });
  return JSON.stringify(root);
}
