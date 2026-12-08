import { z } from "zod";
export const EMPTY_RICH_DOCUMENT = JSON.stringify({
  type: "doc",
  content: [{ type: "paragraph" }],
});
const nodeTypes = new Set([
  "doc",
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "text",
  "blockquote",
  "codeBlock",
  "hardBreak",
  "horizontalRule",
]);
const markTypes = new Set([
  "bold",
  "italic",
  "strike",
  "underline",
  "code",
  "link",
]);
/** Checks the attributes of a node type a system adds to the base set. */
export type NodeAttrsCheck = (attrs: Record<string, unknown>) => boolean;

/**
 * Validator of a serialized Tiptap document: the base nodes and marks every
 * editor uses, plus the extra node types a system allows (each with its own
 * attribute check). Rejects HTML, unknown nodes and unsafe links.
 */
export function richDocumentWith(
  extraNodes: Record<string, NodeAttrsCheck> = {},
) {
  const extra = new Map(Object.entries(extraNodes));
  return z
    .string()
    .max(2_000_000)
    .refine((value) => {
      try {
        const root = JSON.parse(value);
        return root?.type === "doc" && validTree(root, extra);
      } catch {
        return false;
      }
    }, "Некорректное содержимое описания");
}

/** One node of a document (not its children) is allowed. */
function validNode(
  value: unknown,
  extra: ReadonlyMap<string, NodeAttrsCheck>,
): value is { content?: unknown } {
  if (!value || typeof value !== "object") return false;
  const n = value as Record<string, unknown>;
  if (
    typeof n.type !== "string" ||
    !(nodeTypes.has(n.type) || extra.has(n.type)) ||
    (n.text !== undefined && typeof n.text !== "string")
  )
    return false;
  const check = extra.get(n.type);
  if (
    check &&
    !check(
      n.attrs && typeof n.attrs === "object"
        ? (n.attrs as Record<string, unknown>)
        : {},
    )
  )
    return false;
  if (n.marks !== undefined) {
    if (!Array.isArray(n.marks)) return false;
    for (const value of n.marks) {
      if (!value || typeof value !== "object") return false;
      const mark = value as { type?: string; attrs?: { href?: unknown } };
      if (!mark.type || !markTypes.has(mark.type)) return false;
      if (
        mark.type === "link" &&
        (typeof mark.attrs?.href !== "string" ||
          !/^(https?:|mailto:)/i.test(mark.attrs.href))
      )
        return false;
    }
  }
  return n.content === undefined || Array.isArray(n.content);
}

/** Every node of the tree is allowed, at most 40 levels deep and 100 000
 *  nodes in all. Walked with a stack, not recursion. */
function validTree(root: unknown, extra: ReadonlyMap<string, NodeAttrsCheck>) {
  const pending: { node: unknown; depth: number }[] = [
    { node: root, depth: 0 },
  ];
  let count = 0;
  while (pending.length) {
    const { node, depth } = pending.pop()!;
    if (depth > 40 || ++count > 100000 || !validNode(node, extra)) return false;
    for (const child of (node.content as unknown[] | undefined) ?? [])
      pending.push({ node: child, depth: depth + 1 });
  }
  return true;
}
/** Documents of Tasks descriptions and world stars: base nodes only. */
export const richDocument = richDocumentWith();

/** Plain text of a serialized Tiptap document (for search): the texts of
 *  every node in document order, joined by spaces; "" if unreadable. */
export function documentText(value: string): string {
  try {
    type Node = { text?: string; content?: unknown };
    const parts: string[] = [];
    const pending: unknown[] = [JSON.parse(value)];
    while (pending.length) {
      const n = pending.pop() as Node;
      if (n === null || n === undefined) throw new Error("No node");
      parts.push(n.text || "");
      const children = n.content || [];
      if (!Array.isArray(children)) throw new Error("No content list");
      for (let i = children.length - 1; i >= 0; i--) pending.push(children[i]);
    }
    return parts.join(" ");
  } catch {
    return "";
  }
}
