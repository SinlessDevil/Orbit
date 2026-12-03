// Editor features only Notes have: checklists (task list) and links to other
// notes, task cards and world stars. A link stores the target's kind and id
// (plus the title at the time, for search and export); the editor shows the
// target's current title and state, read through NoteLinkContext.
import { createContext, useContext } from "react";
import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import { TaskItem, TaskList } from "@tiptap/extension-list";
import { CheckSquare, FileText, Sparkle } from "lucide-react";
import type { LinkKind } from "../domain/document";

export interface ResolvedLink {
  title: string;
  /** missing: deleted or not loaded; done: a completed card. */
  state: "ok" | "missing" | "archived" | "done";
}
export interface NoteLinkResolver {
  resolve(kind: LinkKind, id: string, fallback: string): ResolvedLink;
  open(kind: LinkKind, id: string): void;
  missingLabel: string;
}
export const NoteLinkContext = createContext<NoteLinkResolver | null>(null);

const ICONS = { note: FileText, card: CheckSquare, star: Sparkle } as const;

function NoteLinkView({ node }: NodeViewProps) {
  const resolver = useContext(NoteLinkContext);
  const kind = node.attrs.kind as LinkKind,
    id = String(node.attrs.id),
    link = resolver?.resolve(kind, id, String(node.attrs.title)) ?? {
      title: String(node.attrs.title),
      state: "ok" as const,
    },
    Icon = ICONS[kind] ?? FileText;
  return (
    <NodeViewWrapper
      as="span"
      className={"note-link kind-" + kind + " is-" + link.state}
      contentEditable={false}
      role="link"
      tabIndex={0}
      title={link.state === "missing" ? resolver?.missingLabel : link.title}
      onClick={() => resolver?.open(kind, id)}
      onKeyDown={(e: React.KeyboardEvent) => {
        if (e.key === "Enter") resolver?.open(kind, id);
      }}
    >
      <Icon size={12} />
      {link.title}
    </NodeViewWrapper>
  );
}

const attribute = (name: string, fallback: string) => ({
  default: fallback,
  parseHTML: (el: HTMLElement) => el.getAttribute("data-" + name) ?? fallback,
  renderHTML: (attrs: Record<string, unknown>) => ({
    ["data-" + name]: String(attrs[name] ?? fallback),
  }),
});

/** Inline, atomic link to a note, card or star. */
export const NoteLink = Node.create({
  name: "noteLink",
  group: "inline",
  inline: true,
  atom: true,
  selectable: true,
  addAttributes() {
    return {
      kind: attribute("kind", "note"),
      id: attribute("id", ""),
      title: attribute("title", ""),
    };
  },
  parseHTML() {
    return [{ tag: "span[data-note-link]" }];
  },
  renderHTML({ HTMLAttributes, node }) {
    return [
      "span",
      mergeAttributes({ "data-note-link": "" }, HTMLAttributes),
      String(node.attrs.title),
    ];
  },
  renderText({ node }) {
    return String(node.attrs.title);
  },
  addNodeView() {
    return ReactNodeViewRenderer(NoteLinkView);
  },
});

/** Created once: the editor reads extensions when a session starts. */
export const NOTE_EDITOR_EXTENSIONS = [
  TaskList,
  TaskItem.configure({ nested: true }),
  NoteLink,
];
