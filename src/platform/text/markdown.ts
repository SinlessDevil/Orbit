// Tiptap document → Markdown, shared by Notes (export) and the agent tools of
// every section: common Markdown with task lists (- [ ] / - [x]) and
// [[links]] (the shared noteLink node) as in Obsidian. Pure.
type Mark = { type: string; attrs?: { href?: string } };
type Node = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Mark[];
  content?: Node[];
};

function inline(nodes: Node[] = []): string {
  return nodes
    .map((n) => {
      if (n.type === "hardBreak") return "  \n";
      if (n.type === "noteLink")
        return "[[" + String(n.attrs?.title ?? "") + "]]";
      if (n.type !== "text") return "";
      let text = n.text ?? "";
      const marks = new Set((n.marks ?? []).map((m) => m.type));
      if (marks.has("code")) return "`" + text + "`";
      if (marks.has("bold")) text = "**" + text + "**";
      if (marks.has("italic")) text = "*" + text + "*";
      if (marks.has("strike")) text = "~~" + text + "~~";
      const link = n.marks?.find((m) => m.type === "link")?.attrs?.href;
      return link ? "[" + text + "](" + link + ")" : text;
    })
    .join("");
}

const LISTS = new Set(["bulletList", "orderedList", "taskList"]);

/** Lines of a block that holds no other blocks. */
function leaf(n: Node, indent: string): string[] {
  switch (n.type) {
    case "paragraph":
      return [indent + inline(n.content)];
    case "heading":
      return [
        "#".repeat(Math.min(6, Number(n.attrs?.level) || 2)) +
          " " +
          inline(n.content),
      ];
    case "codeBlock":
      return ["```", ...(inline(n.content) || "").split("\n"), "```"];
    case "horizontalRule":
      return ["---"];
    default:
      return [];
  }
}

/** A quote or list being written: the blocks inside it and their lines. */
interface Container {
  node: Node;
  /** Child blocks in order; `item` is the list item each belongs to. */
  children: { node: Node; indent: string; item: number }[];
  lines: string[][];
}

/** Lines of a quote or list once its children are written. */
function finish({ node, children, lines }: Container, indent: string) {
  if (node.type === "blockquote") return lines.flat().map((l) => "> " + l);
  return (node.content ?? []).flatMap((item, i) => {
    const marker =
      node.type === "orderedList"
        ? i + 1 + ". "
        : node.type === "taskList"
          ? item.attrs?.checked
            ? "- [x] "
            : "- [ ] "
          : "- ";
    const [first, ...rest] = lines.flatMap((l, c) =>
      children[c].item === i ? l : [],
    );
    return [indent + marker + (first ?? "").trimStart(), ...rest];
  });
}

/** Lines of one top-level block. Quotes and lists are written with a stack
 *  of open containers (deepest last), not by recursion. */
function block(root: Node): string[] {
  const open = (node: Node, indent: string): Container & { indent: string } =>
    node.type === "blockquote"
      ? {
          node,
          indent,
          lines: [],
          children: (node.content ?? []).map((c) => ({
            node: c,
            indent: "",
            item: 0,
          })),
        }
      : {
          node,
          indent,
          lines: [],
          children: (node.content ?? []).flatMap((item, i) =>
            (item.content ?? []).map((c) => ({
              node: c,
              indent: indent + "  ",
              item: i,
            })),
          ),
        };
  const isContainer = (n: Node) =>
    n.type === "blockquote" || LISTS.has(n.type ?? "");
  if (!isContainer(root)) return leaf(root, "");
  const stack = [open(root, "")];
  for (;;) {
    const top = stack[stack.length - 1];
    const next = top.children[top.lines.length];
    if (next) {
      if (isContainer(next.node)) stack.push(open(next.node, next.indent));
      else top.lines.push(leaf(next.node, next.indent));
      continue;
    }
    const lines = finish(top, top.indent);
    stack.pop();
    if (!stack.length) return lines;
    stack[stack.length - 1].lines.push(lines);
  }
}

/** Markdown body of a Tiptap document. */
export function documentToMarkdown(document: string) {
  let root: Node;
  try {
    root = JSON.parse(document) as Node;
  } catch {
    return "";
  }
  const out: string[] = [];
  for (const n of root.content ?? []) out.push(block(n).join("\n"), "");
  return (
    out
      .join("\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim() + "\n"
  );
}
