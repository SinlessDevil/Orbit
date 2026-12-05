// A Tiptap document shown read-only as React elements (no HTML strings, no
// editor instance): paragraphs, headings, lists and task lists, quotes, code,
// rules, bold / italic / strike / code marks, web links and [[links]] to other
// items. For pages that show many documents at once, such as a world read as
// a document; editing stays in <RichTextEditor>.
import type { ReactNode } from "react";

type Mark = { type: string; attrs?: { href?: unknown } };
type DocNode = {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Mark[];
  content?: DocNode[];
};

/** Only web and mail links open; anything else stays plain text. */
const safeHref = (href: unknown) =>
  typeof href === "string" && /^(https?:|mailto:)/i.test(href) ? href : null;

function parse(document: string): DocNode[] {
  try {
    const root = JSON.parse(document) as DocNode;
    return Array.isArray(root?.content) ? root.content : [];
  } catch {
    return [];
  }
}

export function RichTextView({
  document,
  onOpenLink,
  className,
}: {
  document: string;
  /** Opens a web link (the app asks before leaving for the browser). */
  onOpenLink: (url: string) => void;
  className?: string;
}) {
  const marked = (n: DocNode, key: number): ReactNode => {
    let out: ReactNode = n.text ?? "";
    for (const m of n.marks ?? []) {
      if (m.type === "bold") out = <strong>{out}</strong>;
      else if (m.type === "italic") out = <em>{out}</em>;
      else if (m.type === "strike") out = <s>{out}</s>;
      else if (m.type === "code") out = <code>{out}</code>;
      else if (m.type === "link") {
        const href = safeHref(m.attrs?.href);
        if (href)
          out = (
            <a
              href={href}
              onClick={(e) => {
                e.preventDefault();
                onOpenLink(href);
              }}
            >
              {out}
            </a>
          );
      }
    }
    return <span key={key}>{out}</span>;
  };
  const inline = (nodes: DocNode[] = []) =>
    nodes.map((n, i) =>
      n.type === "hardBreak" ? (
        <br key={i} />
      ) : n.type === "noteLink" ? (
        <span key={i} className="rich-view-link">
          {String(n.attrs?.title ?? "")}
        </span>
      ) : n.type === "text" ? (
        marked(n, i)
      ) : null,
    );
  const block = (n: DocNode, key: number): ReactNode => {
    const children = (n.content ?? []).map(block);
    switch (n.type) {
      case "paragraph":
        return <p key={key}>{inline(n.content)}</p>;
      case "heading":
        return Number(n.attrs?.level) === 3 ? (
          <h5 key={key}>{inline(n.content)}</h5>
        ) : (
          <h4 key={key}>{inline(n.content)}</h4>
        );
      case "blockquote":
        return <blockquote key={key}>{children}</blockquote>;
      case "codeBlock":
        return (
          <pre key={key}>
            <code>{(n.content ?? []).map((c) => c.text ?? "").join("")}</code>
          </pre>
        );
      case "horizontalRule":
        return <hr key={key} />;
      case "bulletList":
        return <ul key={key}>{children}</ul>;
      case "orderedList":
        return <ol key={key}>{children}</ol>;
      case "taskList":
        return (
          <ul key={key} className="rich-view-tasks">
            {children}
          </ul>
        );
      case "listItem":
        return <li key={key}>{children}</li>;
      case "taskItem":
        return (
          <li key={key} data-checked={n.attrs?.checked ? "true" : "false"}>
            {children}
          </li>
        );
      default:
        return null;
    }
  };
  return (
    <div className={"rich-view " + (className ?? "")}>
      {parse(document).map(block)}
    </div>
  );
}
