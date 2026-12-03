// SQLite persistence of the Notes system (tables n_*) in the shared workspace
// database. Migrations and backup checks live in notesSchema.ts; attachments
// reuse the shared blobs table.
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type {
  Note,
  NoteAttachment,
  NoteLabel,
  NoteVersion,
  NotesSnapshot,
} from "../contracts";
import type { ImportedFile, NotesRepository } from "../application/ports";
import { migrateNotesSchema, rows } from "./notesSchema";

export {
  noteReferences,
  validateNotesBackup,
  NOTES_SCHEMA,
} from "./notesSchema";
type NoteRow = Omit<Note, "pinned" | "labelIds" | "isTemplate"> & {
  pinned: number;
  isTemplate: number;
};
type AttachmentRow = Omit<NoteAttachment, "hasPreview"> & {
  hasPreview: number;
};
function fromRow(n: NoteRow, labelIds: string[]): Note {
  return { ...n, pinned: !!n.pinned, isTemplate: !!n.isTemplate, labelIds };
}

export class SqliteNotesRepository implements NotesRepository {
  constructor(private readonly db: DatabaseSync) {
    migrateNotesSchema(db);
  }
  transaction<T>(operation: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  snapshot(): NotesSnapshot {
    const links = rows<{ noteId: string; labelId: string }>(
      this.db,
      "SELECT nl.noteId,nl.labelId FROM n_note_labels nl JOIN n_labels l ON l.id=nl.labelId ORDER BY l.position",
    );
    const labelsOf = new Map<string, string[]>();
    for (const l of links)
      labelsOf.set(l.noteId, [...(labelsOf.get(l.noteId) || []), l.labelId]);
    return {
      notes: rows<NoteRow>(
        this.db,
        "SELECT * FROM n_notes ORDER BY position,updatedAt DESC",
      ).map((n) => fromRow(n, labelsOf.get(n.id) || [])),
      labels: rows<NoteLabel>(
        this.db,
        "SELECT * FROM n_labels ORDER BY position",
      ),
      attachments: rows<AttachmentRow>(
        this.db,
        "SELECT a.id,a.noteId,a.blobHash AS hash,a.name,a.createdAt,b.size,b.mime,b.hasPreview FROM n_attachments a JOIN blobs b ON b.hash=a.blobHash ORDER BY a.createdAt",
      ).map((a) => ({ ...a, hasPreview: !!a.hasPreview })),
    };
  }
  getNote(id: string): Note {
    const row = rows<NoteRow>(
      this.db,
      "SELECT * FROM n_notes WHERE id=?",
      id,
    )[0];
    if (!row) throw new Error("Заметка не найдена.");
    return fromRow(
      row,
      rows<{ labelId: string }>(
        this.db,
        "SELECT nl.labelId FROM n_note_labels nl JOIN n_labels l ON l.id=nl.labelId WHERE nl.noteId=? ORDER BY l.position",
        id,
      ).map((l) => l.labelId),
    );
  }
  getLabel(id: string): NoteLabel {
    const label = rows<NoteLabel>(
      this.db,
      "SELECT * FROM n_labels WHERE id=?",
      id,
    )[0];
    if (!label) throw new Error("Метка не найдена.");
    return label;
  }
  getAttachment(id: string): NoteAttachment {
    const a = this.snapshot().attachments.find((a) => a.id === id);
    if (!a) throw new Error("Вложение не найдено.");
    return a;
  }
  private run(sql: string, ...args: SQLInputValue[]) {
    this.db.prepare(sql).run(...args);
  }
  private patch(
    table: string,
    id: string,
    values: Record<string, SQLInputValue | undefined>,
  ) {
    const entries = Object.entries(values).filter(
      (e): e is [string, SQLInputValue] => e[1] !== undefined,
    );
    if (entries.length)
      this.run(
        `UPDATE ${table} SET ${entries.map(([k]) => k + "=?").join(",")} WHERE id=?`,
        ...entries.map(([, v]) => v),
        id,
      );
  }
  insertNote(n: Note) {
    this.run(
      "INSERT INTO n_notes(id,title,document,plainText,color,pinned,position,coverId,archivedAt,trashedAt,createdAt,updatedAt,isTemplate) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)",
      n.id,
      n.title,
      n.document,
      n.plainText,
      n.color,
      Number(n.pinned),
      n.position,
      n.coverId,
      n.archivedAt,
      n.trashedAt,
      n.createdAt,
      n.updatedAt,
      Number(n.isTemplate),
    );
  }
  updateNote(id: string, patch: Parameters<NotesRepository["updateNote"]>[1]) {
    this.patch("n_notes", id, {
      ...patch,
      pinned: patch.pinned === undefined ? undefined : Number(patch.pinned),
    });
  }
  setNoteLabels(noteId: string, labelIds: readonly string[]) {
    this.run("DELETE FROM n_note_labels WHERE noteId=?", noteId);
    for (const labelId of labelIds)
      this.run("INSERT INTO n_note_labels VALUES(?,?)", noteId, labelId);
  }
  deleteNotes(ids: readonly string[]) {
    for (const id of ids) this.run("DELETE FROM n_notes WHERE id=?", id);
  }
  insertLabel(l: NoteLabel) {
    this.run(
      "INSERT INTO n_labels VALUES(?,?,?,?)",
      l.id,
      l.name,
      l.color,
      l.position,
    );
  }
  updateLabel(id: string, patch: Partial<Omit<NoteLabel, "id">>) {
    this.patch("n_labels", id, patch);
  }
  deleteLabel(id: string) {
    this.run("DELETE FROM n_labels WHERE id=?", id);
  }
  addAttachment(noteId: string, file: ImportedFile, id: string) {
    if (
      rows(
        this.db,
        "SELECT id FROM n_attachments WHERE noteId=? AND blobHash=?",
        noteId,
        file.hash,
      ).length
    )
      return;
    this.run(
      "INSERT OR IGNORE INTO blobs(hash,size,mime,hasPreview) VALUES(?,?,?,?)",
      file.hash,
      file.size,
      file.mime,
      Number(file.hasPreview),
    );
    this.run(
      "INSERT INTO n_attachments VALUES(?,?,?,?,?)",
      id,
      noteId,
      file.hash,
      file.name,
      new Date().toISOString(),
    );
    if (file.mime.startsWith("image/") && !this.getNote(noteId).coverId)
      this.run("UPDATE n_notes SET coverId=? WHERE id=?", id, noteId);
    this.run(
      "UPDATE n_notes SET updatedAt=? WHERE id=?",
      new Date().toISOString(),
      noteId,
    );
  }
  removeAttachment(id: string) {
    this.run("UPDATE n_notes SET coverId=NULL WHERE coverId=?", id);
    this.run("DELETE FROM n_attachments WHERE id=?", id);
  }
  /** Gives a note the same files as another one (no file is copied). */
  copyAttachments(fromId: string, toId: string, newId: () => string) {
    const cover = this.getNote(fromId).coverId;
    for (const a of rows<{ id: string; blobHash: string; name: string }>(
      this.db,
      "SELECT id,blobHash,name FROM n_attachments WHERE noteId=? ORDER BY createdAt",
      fromId,
    )) {
      const id = newId();
      this.run(
        "INSERT INTO n_attachments VALUES(?,?,?,?,?)",
        id,
        toId,
        a.blobHash,
        a.name,
        new Date().toISOString(),
      );
      if (a.id === cover)
        this.run("UPDATE n_notes SET coverId=? WHERE id=?", id, toId);
    }
  }
  versions(noteId: string): NoteVersion[] {
    return rows<NoteVersion>(
      this.db,
      "SELECT * FROM n_versions WHERE noteId=? ORDER BY createdAt DESC",
      noteId,
    );
  }
  getVersion(id: string): NoteVersion {
    const v = rows<NoteVersion>(
      this.db,
      "SELECT * FROM n_versions WHERE id=?",
      id,
    )[0];
    if (!v) throw new Error("Версия не найдена.");
    return v;
  }
  /** Saves a version and keeps only the newest `keep` of the note. */
  addVersion(v: NoteVersion, keep: number) {
    this.run(
      "INSERT INTO n_versions VALUES(?,?,?,?,?)",
      v.id,
      v.noteId,
      v.title,
      v.document,
      v.createdAt,
    );
    this.run(
      "DELETE FROM n_versions WHERE noteId=? AND id NOT IN (SELECT id FROM n_versions WHERE noteId=? ORDER BY createdAt DESC LIMIT ?)",
      v.noteId,
      v.noteId,
      keep,
    );
  }
}
