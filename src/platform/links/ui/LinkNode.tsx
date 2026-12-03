// Inline, atomic link node for the shared rich-text editor. It shows the
// target's current title and state, read through LinkResolverContext, and
// opens the target on click or Enter.
import { createContext, useContext } from "react";
import { Node, mergeAttributes } from "@tiptap/core";
import {
  NodeViewWrapper,
  ReactNodeViewRenderer,
  type NodeViewProps,
} from "@tiptap/react";
import {
  CheckSquare,
  FileText,
  PenTool,
  Sparkle,
  type LucideIcon,
} from "lucide-react";
import type { LinkKind } from "../contracts";

export interface ResolvedLink {
  title: string;
  /** missing: deleted or not loaded; done: a completed card. */
  state: "ok" | "missing" | "archived" | "done";
}
export interface LinkResolver {
  resolve(kind: LinkKind, id: string, fallback: string): ResolvedLink;
  open(kind: LinkKind, id: string): void;
  missingLabel: string;
}
export const LinkResolverContext = createContext<LinkResolver | null>(null);

export const LINK_ICONS: Record<LinkKind, LucideIcon> = {
  note: FileText,
  card: CheckSquare,
  star: Sparkle,
  design: PenTool,
};

function LinkView({ node }: NodeViewProps) {
  const resolver = useContext(LinkResolverContext);
  const kind = node.attrs.kind as LinkKind,
    id = String(node.attrs.id),
    link = resolver?.resolve(kind, id, String(node.attrs.title)) ?? {
      title: String(node.attrs.title),
      state: "ok" as const,
    },
    Icon = LINK_ICONS[kind] ?? FileText;
  const open = () => {
    if (link.state !== "missing") resolver?.open(kind, id);
  };
  return (
    <NodeViewWrapper
      as="span"
      className={"note-link kind-" + kind + " is-" + link.state}
      contentEditable={false}
      role="link"
      tabIndex={0}
      title={link.state === "missing" ? resolver?.missingLabel : link.title}
      onClick={open}
      onKeyDown={(e: React.KeyboardEvent) => {
        if (e.key === "Enter") open();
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

/** Link to a note, card, star or design (node name kept as `noteLink`). */
export const LinkNode = Node.create({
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
    return ReactNodeViewRenderer(LinkView);
  },
});
