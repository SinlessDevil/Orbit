// Pure Notes rules: lifecycle states, sections, order and blankness.
// No React, SQLite or Electron here.
import type { Note } from "../contracts";

export type NoteState = "active" | "archived" | "trashed";

/** Trash wins over archive: a trashed note keeps archivedAt for restore. */
export function noteState(note: Pick<Note, "archivedAt" | "trashedAt">) {
  return (
    note.trashedAt ? "trashed" : note.archivedAt ? "archived" : "active"
  ) satisfies NoteState;
}

/** Notes that are ordered together: same state and, when active, same pin. */
export function sectionOf(note: Note) {
  if (note.isTemplate) return "templates";
  const state = noteState(note);
  return state === "active" ? (note.pinned ? "pinned" : "others") : state;
}

/** Position that puts a new note above every existing one. */
export function topPosition(notes: readonly Pick<Note, "position">[]) {
  return notes.length ? Math.min(...notes.map((n) => n.position)) - 1 : 0;
}

/** Notes sorted by their custom order, newest edit first on ties. */
export function byPosition(a: Note, b: Note) {
  return a.position - b.position || b.updatedAt.localeCompare(a.updatedAt);
}

/** A note with no title, no text and no files: safe to drop on close. */
export function isBlank(note: Note, attachmentCount: number) {
  return (
    !note.title.trim() &&
    !note.plainText.trim() &&
    attachmentCount === 0 &&
    note.labelIds.length === 0
  );
}

/** Checks a reorder request: known, unique notes from one section. */
export function assertOneSection(ids: readonly string[], notes: Note[]) {
  const byId = new Map(notes.map((n) => [n.id, n]));
  if (new Set(ids).size !== ids.length)
    throw new Error("Заметка указана дважды.");
  const sections = new Set(
    ids.map((id) => {
      const note = byId.get(id);
      if (!note) throw new Error("Заметка не найдена.");
      return sectionOf(note);
    }),
  );
  if (sections.size > 1)
    throw new Error("Порядок меняется только внутри одного раздела.");
}

/** Versions are kept at most this often while a note is being edited. */
export const VERSION_INTERVAL_MINUTES = 10;
/** Earlier versions kept per note; older ones are dropped. */
export const VERSIONS_PER_NOTE = 50;
/** True when an edit should first save the current text as a version. */
export function needsVersion(
  lastVersionAt: string | null,
  now: string,
  minutes = VERSION_INTERVAL_MINUTES,
) {
  return (
    !lastVersionAt ||
    Date.parse(now) - Date.parse(lastVersionAt) >= minutes * 60_000
  );
}
