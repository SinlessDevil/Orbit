// Note → Markdown file. Frontmatter keeps what Markdown has no syntax for
// (labels, color, pin, dates); the body follows common Markdown with task
// lists (- [ ] / - [x]) and [[links]] as in Obsidian. Pure: no files here.
import type { Note } from "../contracts";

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

const yamlString = (value: string) => JSON.stringify(value);

/** Full Markdown file of a note: frontmatter, title, body, attachments. */
export function noteToMarkdown(
  note: Note,
  labelNames: string[],
  files: { name: string; path: string; image: boolean }[],
) {
  const front = [
    "---",
    "title: " + yamlString(note.title),
    "labels: [" + labelNames.map(yamlString).join(", ") + "]",
    "color: " + note.color,
    "pinned: " + note.pinned,
    "created: " + note.createdAt,
    "updated: " + note.updatedAt,
    "---",
    "",
    "",
  ];
  const title = note.title ? ["# " + note.title, ""] : [];
  const attachments = files.length
    ? [
        "",
        ...files.map(
          (f) =>
            (f.image ? "!" : "") +
            "[" +
            f.name.replace(/[[\]]/g, "") +
            "](" +
            encodeURI(f.path) +
            ")",
        ),
      ]
    : [];
  return (
    front.join("\n") +
    title.join("\n") +
    documentToMarkdown(note.document) +
    attachments.join("\n") +
    (attachments.length ? "\n" : "")
  );
}

/** A safe, readable file name (Windows-forbidden characters removed). */
export function markdownFileName(title: string, taken: Set<string>) {
  const base =
    title
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80)
      .replace(/[. ]+$/, "") || "Note";
  let name = base + ".md",
    n = 2;
  while (taken.has(name.toLocaleLowerCase())) name = base + " (" + n++ + ").md";
  taken.add(name.toLocaleLowerCase());
  return name;
}
