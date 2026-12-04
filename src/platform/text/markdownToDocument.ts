// Markdown → serialized Tiptap document (agents write Markdown): paragraphs,
// # headings, - / 1. lists (nested by indent), > quotes, ``` code, ---
// rules (lines of a paragraph stay lines), and **bold**, *italic*, ~~strike~~, `code`, [text](https://link).
// With `tasks`, "- [ ] item" / "- [x] item" lists become checklists (notes);
// with `link`, [[...]] becomes a link node when the resolver knows it.
// Anything else stays text. The documents' validators check the result
// again. Pure.
type Mark = { type: string; attrs?: { href: string } };
type Node = {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Mark[];
  content?: Node[];
};
export interface LinkNodeAttrs {
  kind: string;
  id: string;
  title: string;
}
export interface MarkdownOptions {
  /** "- [ ]" lists become taskList / taskItem nodes. */
  tasks?: boolean;
  /** Resolves the inside of [[...]] to a link node, or null to keep text. */
  link?: (raw: string) => LinkNodeAttrs | null;
}

const INLINE =
  /(\[\[([^\]]+)\]\]|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_)/;

function inline(text: string, o: MarkdownOptions, marks: Mark[] = []): Node[] {
  const out: Node[] = [];
  const plain = (value: string) =>
    out.push({ type: "text", text: value, ...(marks.length ? { marks } : {}) });
  let rest = text;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      plain(rest);
      break;
    }
    if (m.index > 0) plain(rest.slice(0, m.index));
    if (m[2] !== undefined) {
      const link = o.link?.(m[2].trim());
      if (link) out.push({ type: "noteLink", attrs: { ...link } });
      else plain(m[0]);
    } else if (m[3] ?? m[4])
      out.push(...inline(m[3] ?? m[4], o, [...marks, { type: "bold" }]));
    else if (m[5]) out.push(...inline(m[5], o, [...marks, { type: "strike" }]));
    else if (m[6])
      out.push({
        type: "text",
        text: m[6],
        marks: [...marks, { type: "code" }],
      });
    else if (m[7])
      out.push(
        ...inline(m[7], o, [...marks, { type: "link", attrs: { href: m[8] } }]),
      );
    else out.push(...inline(m[9] ?? m[10], o, [...marks, { type: "italic" }]));
    rest = rest.slice(m.index + m[0].length);
  }
  return out.filter((n) => n.text !== "");
}

/** A paragraph; its lines stay lines (a hard break between them, as notes keep them). */
function paragraph(text: string, o: MarkdownOptions): Node {
  const content = text
    .split("\n")
    .flatMap((line, i): Node[] =>
      i ? [{ type: "hardBreak" }, ...inline(line, o)] : inline(line, o),
    );
  return content.length
    ? { type: "paragraph", content }
    : { type: "paragraph" };
}

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const TASK = /^\[( |x|X)\]\s+(.*)$/;

/** Parses list lines from `start`; returns the list and the next line. */
function list(
  lines: string[],
  start: number,
  o: MarkdownOptions,
): [Node, number] {
  const first = LIST_ITEM.exec(lines[start])!;
  const indent = first[1].length,
    ordered = /\d/.test(first[2]),
    tasks = !!o.tasks && !ordered && TASK.test(first[3]);
  const items: Node[] = [];
  let i = start;
  while (i < lines.length) {
    const m = LIST_ITEM.exec(lines[i]);
    if (!m || m[1].length < indent) break;
    if (m[1].length > indent) {
      const [nested, next] = list(lines, i, o);
      const last = items.at(-1);
      if (last) last.content!.push(nested);
      else
        items.push({ type: "listItem", content: [paragraph("", o), nested] });
      i = next;
      continue;
    }
    if (/\d/.test(m[2]) !== ordered) break;
    const task = TASK.exec(m[3]);
    if (tasks !== !!task) break;
    items.push(
      task
        ? {
            type: "taskItem",
            attrs: { checked: task[1] !== " " },
            content: [paragraph(task[2].trim(), o)],
          }
        : { type: "listItem", content: [paragraph(m[3].trim(), o)] },
    );
    i++;
  }
  const type = tasks ? "taskList" : ordered ? "orderedList" : "bulletList";
  return [{ type, content: items }, i];
}

function blocks(markdown: string, o: MarkdownOptions): Node[] {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const out: Node[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (/^```/.test(line.trim())) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim()))
        code.push(lines[i++]);
      i++;
      out.push({
        type: "codeBlock",
        ...(code.length
          ? { content: [{ type: "text", text: code.join("\n") }] }
          : {}),
      });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      out.push({
        type: "heading",
        attrs: { level: Math.min(3, heading[1].length) },
        content: inline(heading[2].trim(), o),
      });
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      out.push({ type: "horizontalRule" });
      i++;
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const [node, next] = list(lines, i, o);
      out.push(node);
      i = next;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i]))
        quoted.push(lines[i++].replace(/^>\s?/, ""));
      out.push({ type: "blockquote", content: blocks(quoted.join("\n"), o) });
      continue;
    }
    const text: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s|```|>)/.test(lines[i]) &&
      !LIST_ITEM.test(lines[i])
    )
      text.push(lines[i++].trim());
    out.push(paragraph(text.join("\n"), o));
  }
  return out;
}

export function markdownToDocument(
  markdown: string,
  options: MarkdownOptions = {},
): string {
  const content = blocks(markdown, options);
  return JSON.stringify({
    type: "doc",
    content: content.length ? content : [{ type: "paragraph" }],
  });
}
