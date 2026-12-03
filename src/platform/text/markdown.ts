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

function block(n: Node, indent = ""): string[] {
  switch (n.type) {
    case "paragraph":
      return [indent + inline(n.content)];
    case "heading":
      return [
        "#".repeat(Math.min(6, Number(n.attrs?.level) || 2)) +
          " " +
          inline(n.content),
      ];
    case "blockquote":
      return (n.content ?? []).flatMap((c) => block(c)).map((l) => "> " + l);
    case "codeBlock":
      return ["```", ...(inline(n.content) || "").split("\n"), "```"];
    case "horizontalRule":
      return ["---"];
    case "bulletList":
    case "orderedList":
    case "taskList":
      return (n.content ?? []).flatMap((item, i) => {
        const marker =
          n.type === "orderedList"
            ? i + 1 + ". "
            : n.type === "taskList"
              ? item.attrs?.checked
                ? "- [x] "
                : "- [ ] "
              : "- ";
        const [first, ...rest] = (item.content ?? []).flatMap((c) =>
          block(c, indent + "  "),
        );
        return [indent + marker + (first ?? "").trimStart(), ...rest];
      });
    default:
      return [];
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
