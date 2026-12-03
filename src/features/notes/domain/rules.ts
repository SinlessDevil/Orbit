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

const BLOCKS = new Set([
  "paragraph",
  "heading",
  "codeBlock",
  "listItem",
  "blockquote",
  "horizontalRule",
]);
/**
 * Plain text of a Tiptap document for previews and search: one line per
 * paragraph, heading or list item, spaces inside a line collapsed. "" if the
 * document is unreadable.
 */
export function plainTextOf(document: string) {
  type Node = { type?: string; text?: string; content?: Node[] };
  const lines: string[] = [];
  let line = "";
  const visit = (n: Node) => {
    if (n.type === "text") line += n.text || "";
    else if (n.type === "hardBreak") line += "\n";
    const block = n.type !== undefined && BLOCKS.has(n.type);
    if (block && line) lines.push(line);
    if (block) line = "";
    for (const c of n.content || []) visit(c);
    if (block && line) lines.push(line);
    if (block) line = "";
  };
  try {
    visit(JSON.parse(document) as Node);
  } catch {
    return "";
  }
  if (line) lines.push(line);
  return lines
    .flatMap((l) => l.split("\n"))
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
}
