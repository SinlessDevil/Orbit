// Designs as targets of [[links]] from other sections. Pure.
import type { WorkspaceLinkTarget } from "../../../platform/links/contracts";
import type { DesignDocument } from "../contracts";

/** Designs outside the trash (a trashed one is gone for links until it is
 *  restored); `context` is the section's name in the interface language. */
export function designLinkTargets(
  documents: DesignDocument[],
  context: string,
): WorkspaceLinkTarget[] {
  return documents
    .filter((d) => !d.trashedAt)
    .map((d) => ({
      kind: "design",
      id: d.id,
      title: d.title,
      context,
      archived: !!d.archivedAt,
    }));
}

/** Whether a link to this design can open it. */
export function isLinkableDesign(documents: DesignDocument[], id: string) {
  return documents.some((d) => d.id === id && !d.trashedAt);
}
