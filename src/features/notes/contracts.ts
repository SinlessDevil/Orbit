import type {
  WorkspaceLinkTarget,
  WorkspaceLinks,
} from "../../platform/links/contracts";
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
  /** A template is a preset for new notes; it never shows among notes. */
  isTemplate: boolean;
  createdAt: string;
  updatedAt: string;
}
/** An earlier state of a note's title and text, kept for restoring. */
export interface NoteVersion {
  id: string;
  noteId: string;
  title: string;
  document: string;
  createdAt: string;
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
  /** The archive and the trash for good (Settings). */
  | { type: "archive.purge" }
  /** Every note, template and label (Settings, delete all notes). */
  | { type: "data.clear" }
  /** Copies a note (text, color, labels, files) into a new template. */
  | { type: "note.saveAsTemplate"; id: string; templateId: string }
  /** A new note from a template; its checklist starts unchecked. */
  | { type: "note.fromTemplate"; templateId: string; id: string }
  | { type: "template.delete"; id: string }
  /** Puts an earlier version back; the current text becomes a version too. */
  | { type: "note.restoreVersion"; id: string; versionId: string }
  | { type: "label.create"; name: string; color?: NoteColor }
  | { type: "label.update"; id: string; name?: string; color?: NoteColor }
  | { type: "label.delete"; id: string }
  | { type: "attachment.remove"; id: string }
  | { type: "attachment.cover"; noteId: string; attachmentId: string | null };
/** A card, star or design a note can link to, as the app shell gives it. */
export type ExternalLinkTarget = WorkspaceLinkTarget;
/**
 * What the app shell gives Notes for links to other sections. Notes never
 * read Tasks, Worlds or Design data directly; they only store the target's id.
 */
export type NotesLinkPort = WorkspaceLinks;
export interface NotesClient {
  load(): Promise<NotesSnapshot>;
  execute(command: NotesCommand): Promise<NotesSnapshot>;
  addFiles(noteId: string): Promise<NotesSnapshot | null>;
  dropFiles(noteId: string, files: File[]): Promise<NotesSnapshot>;
  pasteImage(noteId: string): Promise<NotesSnapshot | null>;
  openAttachment(id: string): Promise<void>;
  /** Saved earlier versions of a note, newest first. */
  versions(noteId: string): Promise<NoteVersion[]>;
  /** Writes notes as Markdown into a folder the user picks; null if cancelled. */
  exportMarkdown(): Promise<{ folder: string; count: number } | null>;
  /** Imports Markdown files the user picks; null if cancelled. */
  importMarkdown(): Promise<{ snapshot: NotesSnapshot; count: number } | null>;
}
declare global {
  interface Window {
    notes: NotesClient;
  }
}
