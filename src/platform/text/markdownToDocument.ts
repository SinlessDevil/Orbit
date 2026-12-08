// Markdown → serialized Tiptap document (agents write Markdown): paragraphs,
// # headings, - / 1. lists (nested by indent), > quotes, ``` code, ---
// rules (lines of a paragraph stay lines), and **bold**, *italic*, ~~strike~~, `code`, [text](https://link).
// With `tasks`, "- [ ] item" / "- [x] item" lists become checklists (notes);
// without it (and in numbered lists) "[ ]" stays text of the item.
// With `link`, [[...]] becomes a link node when the resolver knows it.
// Anything else stays text. The documents' validators check the result
// again. Pure, and without recursion: nested marks, lists and quotes are
// walked with explicit stacks, and every step consumes input, so no text can
// make it loop or overflow the stack. Quotes and lists nest only as deep as a
// document may be (the validators stop at 40 levels); deeper ones stay text.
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

function inline(text: string, o: MarkdownOptions): Node[] {
  const out: Node[] = [];
  // The rest of each open span with the marks around it. An inner span
  // (bold inside a link...) is finished before its parent goes on.
  const spans: { rest: string; marks: Mark[] }[] = [{ rest: text, marks: [] }];
  while (spans.length) {
    const span = spans[spans.length - 1];
    const { rest, marks } = span;
    const plain = (value: string) =>
      out.push({
        type: "text",
        text: value,
        ...(marks.length ? { marks } : {}),
      });
    const m = rest ? INLINE.exec(rest) : null;
    if (!m) {
      if (rest) plain(rest);
      spans.pop();
      continue;
    }
    if (m.index > 0) plain(rest.slice(0, m.index));
    span.rest = rest.slice(m.index + m[0].length);
    const inner = (value: string, mark: Mark) =>
      spans.push({ rest: value, marks: [...marks, mark] });
    if (m[2] !== undefined) {
      const link = o.link?.(m[2].trim());
      if (link) out.push({ type: "noteLink", attrs: { ...link } });
      else plain(m[0]);
    } else if (m[3] ?? m[4]) inner(m[3] ?? m[4], { type: "bold" });
    else if (m[5]) inner(m[5], { type: "strike" });
    else if (m[6])
      out.push({
        type: "text",
        text: m[6],
        marks: [...marks, { type: "code" }],
      });
    else if (m[7]) inner(m[7], { type: "link", attrs: { href: m[8] } });
    else inner(m[9] ?? m[10], { type: "italic" });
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
/** Each costs a list and an item level: doc + 10 quotes + 12 lists + text < 40. */
const MAX_QUOTES = 10,
  MAX_LISTS = 12;
const TASK = /^\[( |x|X)\]\s+(.*)$/;

interface OpenList {
  indent: number;
  ordered: boolean;
  tasks: boolean;
  node: Node & { content: Node[] };
}

/** Parses list lines from `start` (a list item); returns the list and the
 *  next line. Deeper indents open nested lists inside the last item; a
 *  shallower indent or another kind of list closes them. */
function list(
  lines: string[],
  start: number,
  o: MarkdownOptions,
): [Node, number] {
  const open = (m: RegExpExecArray): OpenList => {
    const ordered = /\d/.test(m[2]),
      tasks = !!o.tasks && !ordered && TASK.test(m[3]);
    const type = tasks ? "taskList" : ordered ? "orderedList" : "bulletList";
    return { indent: m[1].length, ordered, tasks, node: { type, content: [] } };
  };
  const lists = [open(LIST_ITEM.exec(lines[start])!)];
  let i = start;
  while (i < lines.length) {
    const m = LIST_ITEM.exec(lines[i]);
    if (!m) break;
    let current = lists[lists.length - 1];
    const indent = m[1].length;
    if (indent > current.indent && lists.length < MAX_LISTS) {
      const nested = open(m),
        last = current.node.content.at(-1);
      if (last) last.content!.push(nested.node);
      else
        current.node.content.push({
          type: "listItem",
          content: [paragraph("", o), nested.node],
        });
      lists.push(nested);
      current = nested;
    } else {
      const ordered = /\d/.test(m[2]),
        tasks = !!o.tasks && !ordered && TASK.test(m[3]);
      if (
        indent < current.indent ||
        ordered !== current.ordered ||
        tasks !== current.tasks
      ) {
        // The outer list reads this line again (or the list ends here).
        if (lists.length === 1) break;
        lists.pop();
        continue;
      }
    }
    const task = current.tasks ? TASK.exec(m[3]) : null;
    current.node.content.push(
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
  return [lists[0].node, i];
}

function blocks(markdown: string, o: MarkdownOptions): Node[] {
  const out: Node[] = [];
  // Lines to parse into a container: the document, then each quote's lines
  // into its quote node (nested quotes become further jobs).
  const jobs = [
    { lines: markdown.replace(/\r\n?/g, "\n").split("\n"), out, depth: 0 },
  ];
  while (jobs.length) {
    const { lines, out, depth } = jobs.pop()!;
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
      if (depth < MAX_QUOTES && /^>\s?/.test(line)) {
        const quoted: string[] = [];
        while (i < lines.length && /^>\s?/.test(lines[i]))
          quoted.push(lines[i++].replace(/^>\s?/, ""));
        const quote = { type: "blockquote", content: [] as Node[] };
        out.push(quote);
        jobs.push({ lines: quoted, out: quote.content, depth: depth + 1 });
        continue;
      }
      // The first line always belongs to the paragraph, so a line no rule
      // above takes (a "#" heading broken by U+2028) cannot stall the loop.
      const text = [lines[i++].trim()];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,6}\s|```|>)/.test(lines[i]) &&
        !LIST_ITEM.test(lines[i])
      )
        text.push(lines[i++].trim());
      out.push(paragraph(text.join("\n"), o));
    }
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
