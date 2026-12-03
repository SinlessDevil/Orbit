import type {
  Note,
  NoteAttachment,
  NoteLabel,
  NoteVersion,
  NotesSnapshot,
} from "../contracts";
import type { ImportedFile } from "../../../platform/files/contracts";
export type {
  ImportedFile,
  FileStoragePort,
} from "../../../platform/files/contracts";

/** Persistence the Notes use cases need; SQLite implements it. */
export interface NotesRepository {
  transaction<T>(operation: () => T): T;
  snapshot(): NotesSnapshot;
  getNote(id: string): Note;
  getLabel(id: string): NoteLabel;
  getAttachment(id: string): NoteAttachment;
  insertNote(note: Note): void;
  updateNote(
    id: string,
    patch: Partial<
      Pick<
        Note,
        | "title"
        | "document"
        | "plainText"
        | "color"
        | "pinned"
        | "position"
        | "coverId"
        | "archivedAt"
        | "trashedAt"
        | "updatedAt"
      >
    >,
  ): void;
  setNoteLabels(noteId: string, labelIds: readonly string[]): void;
  deleteNotes(ids: readonly string[]): void;
  insertLabel(label: NoteLabel): void;
  updateLabel(id: string, patch: Partial<Omit<NoteLabel, "id">>): void;
  deleteLabel(id: string): void;
  addAttachment(noteId: string, file: ImportedFile, id: string): void;
  removeAttachment(id: string): void;
  copyAttachments(fromId: string, toId: string, newId: () => string): void;
  versions(noteId: string): NoteVersion[];
  getVersion(id: string): NoteVersion;
  addVersion(version: NoteVersion, keep: number): void;
}
