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
        let count = 0;
        function visit(value: unknown, depth: number): boolean {
          if (
            !value ||
            typeof value !== "object" ||
            depth > 40 ||
            ++count > 100000
          )
            return false;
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
              const mark = value as {
                type?: string;
                attrs?: { href?: unknown };
              };
              if (!mark.type || !markTypes.has(mark.type)) return false;
              if (
                mark.type === "link" &&
                (typeof mark.attrs?.href !== "string" ||
                  !/^(https?:|mailto:)/i.test(mark.attrs.href))
              )
                return false;
            }
          }
          return (
            n.content === undefined ||
            (Array.isArray(n.content) &&
              n.content.every((c) => visit(c, depth + 1)))
          );
        }
        const root = JSON.parse(value);
        return root?.type === "doc" && visit(root, 0);
      } catch {
        return false;
      }
    }, "Некорректное содержимое описания");
}
/** Documents of Tasks descriptions and world stars: base nodes only. */
export const richDocument = richDocumentWith();

/** Plain text of a serialized Tiptap document (for search); "" if unreadable. */
export function documentText(value: string): string {
  try {
    const collect = (n: { text?: string; content?: unknown[] }): string =>
      [
        n.text || "",
        ...(n.content || []).map((c) => collect(c as typeof n)),
      ].join(" ");
    return collect(JSON.parse(value));
  } catch {
    return "";
  }
}
