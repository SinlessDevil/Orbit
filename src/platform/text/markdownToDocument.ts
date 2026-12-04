// Markdown → serialized Tiptap document with the shared base nodes (task
// descriptions, star texts; agents write Markdown): paragraphs, # headings,
// - / 1. lists (nested by indent), > quotes, ``` code, --- rules, and
// **bold**, *italic*, ~~strike~~, `code`, [text](https://link). Anything else
// stays text. The documents' validators check the result again. Pure.
type Mark = { type: string; attrs?: { href: string } };
type Node = {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Mark[];
  content?: Node[];
};

const INLINE =
  /(\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|`([^`]+)`|\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_)/;

function inline(text: string, marks: Mark[] = []): Node[] {
  const out: Node[] = [];
  let rest = text;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) {
      out.push({
        type: "text",
        text: rest,
        ...(marks.length ? { marks } : {}),
      });
      break;
    }
    if (m.index > 0)
      out.push({
        type: "text",
        text: rest.slice(0, m.index),
        ...(marks.length ? { marks } : {}),
      });
    if (m[2] ?? m[3])
      out.push(...inline(m[2] ?? m[3], [...marks, { type: "bold" }]));
    else if (m[4]) out.push(...inline(m[4], [...marks, { type: "strike" }]));
    else if (m[5])
      out.push({
        type: "text",
        text: m[5],
        marks: [...marks, { type: "code" }],
      });
    else if (m[6])
      out.push(
        ...inline(m[6], [...marks, { type: "link", attrs: { href: m[7] } }]),
      );
    else out.push(...inline(m[8] ?? m[9], [...marks, { type: "italic" }]));
    rest = rest.slice(m.index + m[0].length);
  }
  return out.filter((n) => n.text !== "");
}

const paragraph = (text: string): Node => {
  const content = inline(text);
  return content.length
    ? { type: "paragraph", content }
    : { type: "paragraph" };
};

const LIST_ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

/** Parses list lines from `start`; returns the list and the next line. */
function list(lines: string[], start: number): [Node, number] {
  const first = LIST_ITEM.exec(lines[start])!;
  const indent = first[1].length,
    ordered = /\d/.test(first[2]);
  const items: Node[] = [];
  let i = start;
  while (i < lines.length) {
    const m = LIST_ITEM.exec(lines[i]);
    if (!m || m[1].length < indent) break;
    if (m[1].length > indent) {
      const [nested, next] = list(lines, i);
      const last = items.at(-1);
      if (last) last.content!.push(nested);
      else items.push({ type: "listItem", content: [paragraph(""), nested] });
      i = next;
      continue;
    }
    if (/\d/.test(m[2]) !== ordered) break;
    items.push({ type: "listItem", content: [paragraph(m[3].trim())] });
    i++;
  }
  return [{ type: ordered ? "orderedList" : "bulletList", content: items }, i];
}

export function markdownToDocument(markdown: string): string {
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Node[] = [];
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
      blocks.push({
        type: "codeBlock",
        ...(code.length
          ? { content: [{ type: "text", text: code.join("\n") }] }
          : {}),
      });
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) {
      blocks.push({
        type: "heading",
        attrs: { level: Math.min(3, heading[1].length) },
        content: inline(heading[2].trim()),
      });
      i++;
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ type: "horizontalRule" });
      i++;
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const [node, next] = list(lines, i);
      blocks.push(node);
      i = next;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i]))
        quoted.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push({
        type: "blockquote",
        content: JSON.parse(markdownToDocument(quoted.join("\n"))).content,
      });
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
    blocks.push(paragraph(text.join(" ")));
  }
  return JSON.stringify({
    type: "doc",
    content: blocks.length ? blocks : [{ type: "paragraph" }],
  });
}
