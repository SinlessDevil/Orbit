// Pure screen data for the Notes views: which notes a view shows, in which
// sections, search matching and highlighted fragments.
import type { Note, NoteLabel, NotesSnapshot } from "../contracts";
import { byPosition, noteState } from "../domain/rules";
import { checklistProgress, linkTargets } from "../domain/document";

export type NotesView =
  | { kind: "all" }
  | { kind: "label"; id: string }
  | { kind: "archive" }
  | { kind: "trash" }
  | { kind: "templates" };

/** Case-insensitive match of every word of the query in title or text. */
export function matchesQuery(note: Note, query: string) {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = (note.title + " " + note.plainText).toLocaleLowerCase();
  return words.every((w) => text.includes(w));
}

function inView(note: Note, view: NotesView) {
  if (view.kind === "templates" || note.isTemplate)
    return view.kind === "templates" && note.isTemplate;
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
    if (!n.isTemplate && noteState(n) === "active")
      for (const id of n.labelIds) counts.set(id, (counts.get(id) || 0) + 1);
  return counts;
}

export function viewCounts(data: NotesSnapshot) {
  const counts = { all: 0, archive: 0, trash: 0, templates: 0 };
  for (const n of data.notes) {
    if (n.isTemplate) {
      counts.templates++;
      continue;
    }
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

// Parsed once per note object: snapshots replace changed notes, so a cache
// keyed by the note never serves stale data.
const progressCache = new WeakMap<Note, { done: number; total: number }>();
/** Checklist progress of a note (total 0 when it has no checklist). */
export function noteProgress(note: Note) {
  let p = progressCache.get(note);
  if (!p) progressCache.set(note, (p = checklistProgress(note.document)));
  return p;
}

const linksCache = new WeakMap<Note, ReturnType<typeof linkTargets>>();
function linksOf(note: Note) {
  let l = linksCache.get(note);
  if (!l) linksCache.set(note, (l = linkTargets(note.document)));
  return l;
}
/** Notes that link to the given note ("Linked from"), templates excluded. */
export function backlinks(data: NotesSnapshot, noteId: string) {
  return data.notes
    .filter(
      (n) =>
        n.id !== noteId &&
        !n.isTemplate &&
        !n.trashedAt &&
        linksOf(n).some((t) => t.kind === "note" && t.id === noteId),
    )
    .sort(byPosition);
}

/** Notes a link can point to, best title matches first. */
export function linkableNotes(
  data: NotesSnapshot,
  query: string,
  exceptId: string,
  limit = 6,
) {
  const q = query.trim().toLocaleLowerCase();
  return data.notes
    .filter(
      (n) =>
        n.id !== exceptId &&
        !n.isTemplate &&
        !n.trashedAt &&
        noteTitle(n).toLocaleLowerCase().includes(q),
    )
    .sort(
      (a, b) =>
        Number(!noteTitle(a).toLocaleLowerCase().startsWith(q)) -
          Number(!noteTitle(b).toLocaleLowerCase().startsWith(q)) ||
        b.updatedAt.localeCompare(a.updatedAt),
    )
    .slice(0, limit);
}

/** Title to show for a note: its title or the first line of its text. */
export function noteTitle(note: Note) {
  return note.title.trim() || note.plainText.split("\n")[0].slice(0, 80);
}
