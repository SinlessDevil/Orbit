// The shell's link targets for editors outside Notes (task descriptions, star
// texts), and the editor wiring they need: the link node, how a stored link
// resolves, and the [[ suggestion list.
import { createContext, useContext, type ReactNode } from "react";
import type { Editor } from "@tiptap/react";
import type { LinkTarget, WorkspaceLinks } from "../contracts";
import { resolveLink, searchTargets } from "../targets";
import {
  LinkNode,
  LinkResolverContext,
  type LinkResolver,
} from "../ui/LinkNode";
import { LinkSuggest } from "../ui/LinkSuggest";
import { useTranslator } from "../../localization/presentation/LanguageProvider";

const Context = createContext<WorkspaceLinks | null>(null);
export function WorkspaceLinksProvider({
  value,
  children,
}: {
  value: WorkspaceLinks;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** Created once: the editor reads extensions when a session starts. */
export const LINK_EXTENSIONS = [LinkNode];

/** Editor props for links; `self` is the item being edited (not offered). */
export function useEditorLinks(self?: LinkTarget) {
  const links = useContext(Context),
    t = useTranslator();
  const resolver: LinkResolver = {
    missingLabel: t("Объект удалён или недоступен"),
    open: (kind, id) => links?.open(kind, id),
    resolve: (kind, id, fallback) =>
      links
        ? resolveLink(links.targets(), kind, id, fallback)
        : { title: fallback, state: "ok" },
  };
  return {
    extensions: LINK_EXTENSIONS,
    suggest: links
      ? (editor: Editor) => (
          <LinkSuggest
            editor={editor}
            search={(query) => searchTargets(links.targets(), query, self)}
          />
        )
      : undefined,
    /** Wraps the editor so link chips can resolve and open their targets. */
    wrap: (editor: ReactNode) => (
      <LinkResolverContext.Provider value={resolver}>
        {editor}
      </LinkResolverContext.Provider>
    ),
  };
}
