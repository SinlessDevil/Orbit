// Notes as targets of [[links]] from task descriptions and star texts (Notes
// resolve their own links). Pure.
import type { WorkspaceLinkTarget } from "../../../platform/links/contracts";
import type { Note } from "../contracts";
import { noteTitle } from "./noteSelectors";

/** Notes except templates and the trash; labels are in the interface language. */
export function noteLinkTargets(
  notes: Note[],
  labels: { untitled: string; context: string },
): WorkspaceLinkTarget[] {
  return notes
    .filter((n) => !n.isTemplate && !n.trashedAt)
    .map((n) => ({
      kind: "note",
      id: n.id,
      title: noteTitle(n) || labels.untitled,
      context: labels.context,
      archived: !!n.archivedAt,
    }));
}

/** Whether a link to this note can open it. */
export function isLinkableNote(notes: Note[], id: string) {
  return notes.some((n) => n.id === id && !n.trashedAt);
}
