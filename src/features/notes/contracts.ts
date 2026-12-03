// Public contract of the Notes system: snapshot, typed commands and the
// renderer bridge. Notes are standalone documents (Tiptap JSON), not card
// comments or idea texts; other systems may refer to them only by id.
export const NOTE_COLORS = [
  "default",
  "sage",
  "blue",
  "violet",
  "amber",
  "rose",
] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];
export interface Note {
  id: string;
  /** May be empty: a note can be just text. */
  title: string;
  /** Serialized Tiptap document. */
  document: string;
  /** Plain text of the document, derived on save (search and previews). */
  plainText: string;
  color: NoteColor;
  pinned: boolean;
  /** Custom order inside its section; smaller comes first. */
  position: number;
  labelIds: string[];
  coverId: string | null;
  archivedAt: string | null;
  /** Set while the note is in the trash; it keeps archivedAt for restore. */
  trashedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface NoteLabel {
  id: string;
  name: string;
  color: NoteColor;
  position: number;
}
export interface NoteAttachment {
  id: string;
  noteId: string;
  hash: string;
  name: string;
  size: number;
  mime: string;
  hasPreview: boolean;
  createdAt: string;
}
export interface NotesSnapshot {
  notes: Note[];
  labels: NoteLabel[];
  attachments: NoteAttachment[];
}
export type NotesCommand =
  /** The renderer chooses the id so it can open the new note at once. */
  | {
      type: "note.create";
      id: string;
      title?: string;
      document?: string;
      labelIds?: string[];
    }
  | {
      type: "note.update";
      id: string;
      title?: string;
      document?: string;
      color?: NoteColor;
    }
  | { type: "note.pin"; id: string; pinned: boolean }
  | { type: "note.labels"; id: string; labelIds: string[] }
  /** New order of one section (all its notes, same state and pin). */
  | { type: "notes.reorder"; ids: string[] }
  | { type: "note.archive"; id: string; archived: boolean }
  | { type: "note.trash"; id: string }
  | { type: "note.restore"; id: string }
  /** Permanent; only for a note in the trash. */
  | { type: "note.delete"; id: string }
  /** Removes a note only if it is still blank (a new note closed unused). */
  | { type: "note.discard"; id: string }
  | { type: "trash.empty" }
  | { type: "label.create"; name: string; color?: NoteColor }
  | { type: "label.update"; id: string; name?: string; color?: NoteColor }
  | { type: "label.delete"; id: string }
  | { type: "attachment.remove"; id: string }
  | { type: "attachment.cover"; noteId: string; attachmentId: string | null };
export interface NotesClient {
  load(): Promise<NotesSnapshot>;
  execute(command: NotesCommand): Promise<NotesSnapshot>;
  addFiles(noteId: string): Promise<NotesSnapshot | null>;
  dropFiles(noteId: string, files: File[]): Promise<NotesSnapshot>;
  pasteImage(noteId: string): Promise<NotesSnapshot | null>;
  openAttachment(id: string): Promise<void>;
}
declare global {
  interface Window {
    notes: NotesClient;
  }
}
