// Links between sections: a rich-text document stores only a target's kind
// and stable id (plus its title at the time, for search and export). Which
// targets exist and how to open one is supplied by the app shell, so no
// section imports another to link to it.
export const LINK_KINDS = ["note", "card", "star", "design"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];
export interface LinkTarget {
  kind: LinkKind;
  id: string;
}
/** Something a link can point to, as the shell describes it. */
export interface WorkspaceLinkTarget extends LinkTarget {
  title: string;
  /** Where it lives: board / list, world, or the section name. */
  context: string;
  done?: boolean;
  archived?: boolean;
}
/** The shell's view of every section's linkable items. */
export interface WorkspaceLinks {
  targets(): WorkspaceLinkTarget[];
  open(kind: LinkKind, id: string): void;
}
