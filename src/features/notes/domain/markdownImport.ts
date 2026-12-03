// Markdown file → note. Reads frontmatter (title, labels), headings,
// paragraphs, bullet, numbered and task lists, quotes, code blocks, rules and
// inline bold/italic/strike/code/links. [[Title]] becomes a link when the
// resolver knows that title; local images and files are returned so the
// caller can attach them. Pure: no files here; unsafe link targets stay text.
type Node = Record<string, unknown>;
export interface ImportedMarkdown {
  title: string;
  labels: string[];
  document: string;
  /** Relative or absolute paths of local images/files referenced. */
  files: string[];
}
export type LinkResolver = (
  title: string,
) => { id: string; title: string } | null;

function frontmatter(text: string) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { meta: {} as Record<string, string>, body: text };
  const meta: Record<string, string> = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (kv) meta[kv[1].toLowerCase()] = kv[2].trim();
  }
  return { meta, body: text.slice(m[0].length) };
}
function unquote(value = "") {
  const v = value.trim();
  if (/^".*"$/.test(v))
    try {
      return JSON.parse(v) as string;
    } catch {
      return v.slice(1, -1);
    }
  return v.replace(/^'(.*)'$/, "$1");
}
function labelList(value = "") {
  const v = value.trim().replace(/^\[|\]$/g, "");
  return v
    .split(",")
    .map((s) => unquote(s).replace(/^#/, "").trim())
    .filter(Boolean)
    .slice(0, 20);
}

const SAFE_LINK = /^(https?:|mailto:)/i;
/** Inline Markdown → Tiptap text nodes with marks. */
function inline(
  text: string,
  resolve: LinkResolver,
  files: string[],
  marks: { type: string; attrs?: Record<string, string> }[] = [],
): Node[] {
  const out: Node[] = [];
  const pattern =
    /(!?\[\[([^\]]+)\]\])|(!\[([^\]]*)\]\(([^)\s]+)\))|(\[([^\]]+)\]\(([^)\s]+)\))|(`([^`]+)`)|(\*\*([^*]+)\*\*)|(~~([^~]+)~~)|(\*([^*]+)\*|_([^_]+)_)/g;
  let last = 0,
    m: RegExpExecArray | null;
  const plain = (value: string) => {
    if (value)
      out.push({
        type: "text",
        text: value,
        ...(marks.length ? { marks } : {}),
      });
  };
  while ((m = pattern.exec(text))) {
    plain(text.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[1]) {
      const target = resolve(m[2].split("|")[0].trim());
      if (target)
        out.push({
          type: "noteLink",
          attrs: { kind: "note", id: target.id, title: target.title },
        });
      else plain(m[2]);
    } else if (m[3]) {
      if (!SAFE_LINK.test(m[5])) files.push(decodeURI(m[5]));
      else plain(m[4] || m[5]);
    } else if (m[6]) {
      if (SAFE_LINK.test(m[8]))
        out.push(
          ...inline(m[7], resolve, files, [
            ...marks,
            { type: "link", attrs: { href: m[8] } },
          ]),
        );
      else {
        if (!/^[a-z]+:/i.test(m[8])) files.push(decodeURI(m[8]));
        plain(m[7]);
      }
    } else if (m[9])
      out.push({
        type: "text",
        text: m[10],
        marks: [...marks, { type: "code" }],
      });
    else if (m[11])
      out.push(...inline(m[12], resolve, files, [...marks, { type: "bold" }]));
    else if (m[13])
      out.push(
        ...inline(m[14], resolve, files, [...marks, { type: "strike" }]),
      );
    else
      out.push(
        ...inline(m[16] ?? m[17], resolve, files, [
          ...marks,
          { type: "italic" },
        ]),
      );
  }
  plain(text.slice(last));
  return out;
}

const paragraph = (content: Node[]): Node =>
  content.length ? { type: "paragraph", content } : { type: "paragraph" };

/** Parses a Markdown file; the file name is the fallback title. */
export function markdownToNote(
  text: string,
  fileName: string,
  resolve: LinkResolver,
): ImportedMarkdown {
  const { meta, body } = frontmatter(text.replace(/^﻿/, ""));
  const files: string[] = [];
  let title = unquote(meta.title);
  const lines = body.split(/\r?\n/),
    blocks: Node[] = [];
  let i = 0;
  const listItem = /^(\s*)([-*+]|\d+[.)])\s+(\[( |x|X)\]\s+)?(.*)$/;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = /^```/.exec(line.trim());
    if (fence) {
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
      i++;
      // The first # heading is the title when frontmatter has none.
      if (heading[1].length === 1 && !title && !blocks.length) {
        title = heading[2].trim();
        continue;
      }
      blocks.push({
        type: "heading",
        attrs: { level: Math.min(3, Math.max(2, heading[1].length)) },
        content: inline(heading[2], resolve, files),
      });
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim())) {
      blocks.push({ type: "horizontalRule" });
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i]))
        quote.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push({
        type: "blockquote",
        content: quote
          .join("\n")
          .split(/\n\s*\n/)
          .map((p) => paragraph(inline(p.replace(/\n/g, " "), resolve, files))),
      });
      continue;
    }
    const item = listItem.exec(line);
    if (item) {
      const task = !!item[4],
        ordered = /\d/.test(item[2]),
        type = task ? "taskList" : ordered ? "orderedList" : "bulletList",
        items: Node[] = [];
      let m: RegExpExecArray | null;
      while (
        i < lines.length &&
        (m = listItem.exec(lines[i])) &&
        !!m[4] === task
      ) {
        const content = [paragraph(inline(m[5], resolve, files))];
        items.push(
          task
            ? {
                type: "taskItem",
                attrs: { checked: m[4].toLowerCase() === "x" },
                content,
              }
            : { type: "listItem", content },
        );
        i++;
      }
      blocks.push({ type, content: items });
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6}\s|>|```)/.test(lines[i]) &&
      !listItem.test(lines[i])
    )
      para.push(lines[i++].trim());
    blocks.push(paragraph(inline(para.join(" "), resolve, files)));
  }
  return {
    title: (title || fileName.replace(/\.(md|markdown|txt)$/i, "")).slice(
      0,
      200,
    ),
    labels: labelList(meta.labels ?? meta.tags),
    document: JSON.stringify({
      type: "doc",
      content: blocks.length ? blocks : [{ type: "paragraph" }],
    }),
    files: [...new Set(files)],
  };
}

/** Title a Markdown file will get, without parsing the whole body. */
export function markdownTitle(text: string, fileName: string) {
  const { meta, body } = frontmatter(text.replace(/^﻿/, ""));
  const h1 = /^#\s+(.+)$/m.exec(body.trimStart().split(/\r?\n/)[0] ?? "");
  return (
    unquote(meta.title) ||
    h1?.[1].trim() ||
    fileName.replace(/\.(md|markdown|txt)$/i, "")
  ).slice(0, 200);
}
