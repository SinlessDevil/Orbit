// Pure screen data for the Notes views: which notes a view shows, in which
// sections, search matching and highlighted fragments.
import type { Note, NoteLabel, NotesSnapshot } from "../contracts";
import { byPosition, noteState } from "../domain/rules";

export type NotesView =
  | { kind: "all" }
  | { kind: "label"; id: string }
  | { kind: "archive" }
  | { kind: "trash" };

/** Case-insensitive match of every word of the query in title or text. */
export function matchesQuery(note: Note, query: string) {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = (note.title + " " + note.plainText).toLocaleLowerCase();
  return words.every((w) => text.includes(w));
}

function inView(note: Note, view: NotesView) {
  const state = noteState(note);
  if (view.kind === "trash") return state === "trashed";
  if (view.kind === "archive") return state === "archived";
  if (state !== "active") return false;
  return view.kind === "all" || note.labelIds.includes(view.id);
}

export interface NoteSections {
  pinned: Note[];
  others: Note[];
  total: number;
}
/** Notes of a view split into pinned and the rest, in custom order. */
export function selectNotes(
  data: NotesSnapshot,
  view: NotesView,
  query: string,
): NoteSections {
  const notes = data.notes
    .filter((n) => inView(n, view) && matchesQuery(n, query))
    .sort(byPosition);
  const pinned =
    view.kind === "all" || view.kind === "label"
      ? notes.filter((n) => n.pinned)
      : [];
  return {
    pinned,
    others: notes.filter((n) => !pinned.includes(n)),
    total: notes.length,
  };
}

/** Active notes per label, for the sidebar counters. */
export function labelCounts(data: NotesSnapshot) {
  const counts = new Map<string, number>();
  for (const n of data.notes)
    if (noteState(n) === "active")
      for (const id of n.labelIds) counts.set(id, (counts.get(id) || 0) + 1);
  return counts;
}

export function viewCounts(data: NotesSnapshot) {
  const counts = { all: 0, archive: 0, trash: 0 };
  for (const n of data.notes) {
    const state = noteState(n);
    if (state === "active") counts.all++;
    else if (state === "archived") counts.archive++;
    else counts.trash++;
  }
  return counts;
}

/** Text of a card preview, cut on a word boundary. */
export function previewText(note: Note, limit = 280) {
  const text = note.plainText;
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), limit - 40)) + "…";
}

/** Splits text into plain and matching parts for highlighting. */
export function highlightParts(text: string, query: string) {
  const words = query
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return [{ text, match: false }];
  const split = new RegExp("(" + words.join("|") + ")", "giu"),
    whole = new RegExp("^(?:" + words.join("|") + ")$", "iu");
  return text
    .split(split)
    .filter(Boolean)
    .map((part) => ({ text: part, match: whole.test(part) }));
}

export function labelsOf(note: Note, labels: readonly NoteLabel[]) {
  return labels.filter((l) => note.labelIds.includes(l.id));
}
