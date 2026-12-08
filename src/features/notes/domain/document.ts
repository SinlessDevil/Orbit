// Notes documents: the Tiptap nodes a note may contain on top of the shared
// base (checklists and links), and pure readers of a document — plain text,
// checklist progress and link targets. No React, editor or storage here.
import { richDocumentWith } from "../../../platform/text/document";
import {
  LINK_KINDS,
  type LinkKind,
  type LinkTarget,
} from "../../../platform/links/contracts";
import { isLinkAttrs } from "../../../platform/links/document";
export { LINK_KINDS, type LinkKind, type LinkTarget };

/** Validator of a note document: base nodes, checklists and links. */
export const noteDocument = richDocumentWith({
  taskList: () => true,
  taskItem: (a) => a.checked === undefined || typeof a.checked === "boolean",
  noteLink: isLinkAttrs,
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
/** Calls `visit` on every node in document order (a stack, no recursion). */
function walk(root: Node, visit: (n: Node) => void) {
  const pending = [root];
  while (pending.length) {
    const node = pending.pop()!;
    visit(node);
    const children = [...(node.content || [])];
    for (let i = children.length - 1; i >= 0; i--) pending.push(children[i]);
  }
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
  // Steps in reverse order on a stack: enter a node, or end a line.
  const steps: (Node | "flush")[] = [root];
  const later = (items: (Node | "flush")[]) => {
    for (let i = items.length - 1; i >= 0; i--) steps.push(items[i]);
  };
  while (steps.length) {
    const n = steps.pop()!;
    if (n === "flush") {
      flush();
      continue;
    }
    const block = n.type !== undefined && BLOCKS.has(n.type);
    if (block) flush();
    if (n.type === "taskItem") line += n.attrs?.checked ? "☑ " : "☐ ";
    if (n.type === "text") line += n.text || "";
    else if (n.type === "hardBreak") line += "\n";
    else if (n.type === "noteLink") line += String(n.attrs?.title || "");
    later([
      ...[...(n.content || [])].flatMap((c): (Node | "flush")[] =>
        // A task item's paragraph continues the item's line.
        n.type === "taskItem" && c.type === "paragraph"
          ? [...(c.content || []), "flush"]
          : [c],
      ),
      ...(block ? ["flush" as const] : []),
    ]);
  }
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
