// SQLite persistence of the Notes system (tables n_*) in the shared workspace
// database. Applies schema 2 → 3; attachments reuse the shared blobs table.
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { z } from "zod";
import {
  NOTE_COLORS,
  type Note,
  type NoteAttachment,
  type NoteLabel,
  type NotesSnapshot,
} from "../contracts";
import type { ImportedFile, NotesRepository } from "../application/ports";
import { richDocument } from "../../../platform/text/document";

export const NOTES_SCHEMA = 3;
type NoteRow = Omit<Note, "pinned" | "labelIds"> & { pinned: number };
type AttachmentRow = Omit<NoteAttachment, "hasPreview"> & {
  hasPreview: number;
};
function rows<T>(db: DatabaseSync, sql: string, ...args: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...args) as unknown as T[];
}
function schemaVersion(db: DatabaseSync) {
  return Number(db.prepare("PRAGMA user_version").get()?.user_version);
}

/** Creates the Notes tables on a schema-2 database. */
export function migrateNotesSchema(db: DatabaseSync) {
  const version = schemaVersion(db);
  if (version === 2)
    db.exec(`BEGIN IMMEDIATE;
CREATE TABLE n_notes(id TEXT PRIMARY KEY,title TEXT NOT NULL,document TEXT NOT NULL,plainText TEXT NOT NULL,color TEXT NOT NULL,pinned INTEGER NOT NULL DEFAULT 0,position REAL NOT NULL,coverId TEXT,archivedAt TEXT,trashedAt TEXT,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL);
CREATE TABLE n_labels(id TEXT PRIMARY KEY,name TEXT NOT NULL,color TEXT NOT NULL,position REAL NOT NULL);
CREATE TABLE n_note_labels(noteId TEXT NOT NULL REFERENCES n_notes(id) ON DELETE CASCADE,labelId TEXT NOT NULL REFERENCES n_labels(id) ON DELETE CASCADE,PRIMARY KEY(noteId,labelId));
CREATE TABLE n_attachments(id TEXT PRIMARY KEY,noteId TEXT NOT NULL REFERENCES n_notes(id) ON DELETE CASCADE,blobHash TEXT NOT NULL REFERENCES blobs(hash),name TEXT NOT NULL,createdAt TEXT NOT NULL,UNIQUE(noteId,blobHash));
CREATE INDEX n_note_labels_label ON n_note_labels(labelId);CREATE INDEX n_attachments_note ON n_attachments(noteId);
PRAGMA user_version=3;COMMIT;`);
  else if (version !== NOTES_SCHEMA)
    throw new Error("Резервная копия повреждена или имеет другую версию.");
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
      ).map((n) => ({
        ...n,
        pinned: !!n.pinned,
        labelIds: labelsOf.get(n.id) || [],
      })),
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
    return {
      ...row,
      pinned: !!row.pinned,
      labelIds: rows<{ labelId: string }>(
        this.db,
        "SELECT nl.labelId FROM n_note_labels nl JOIN n_labels l ON l.id=nl.labelId WHERE nl.noteId=? ORDER BY l.position",
        id,
      ).map((l) => l.labelId),
    };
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
      "INSERT INTO n_notes VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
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
}

/** File hashes the Notes keep alive (active, archived and trashed notes). */
export function noteReferences(db: DatabaseSync): string[] {
  return schemaVersion(db) < NOTES_SCHEMA
    ? []
    : rows<{ hash: string }>(
        db,
        "SELECT DISTINCT blobHash AS hash FROM n_attachments",
      ).map((r) => r.hash);
}

/** Rejects a backup whose Notes tables are unreadable or inconsistent. */
export function validateNotesBackup(db: DatabaseSync) {
  if (schemaVersion(db) < NOTES_SCHEMA) return;
  for (const table of ["n_notes", "n_labels", "n_note_labels", "n_attachments"])
    db.prepare("SELECT * FROM " + table + " LIMIT 1").all();
  const colors = new Set<string>(NOTE_COLORS),
    title = z.string().max(200),
    stamp = z.string().min(1).nullable();
  const attachments = new Map(
    rows<{ id: string; noteId: string; mime: string }>(
      db,
      "SELECT a.id,a.noteId,b.mime FROM n_attachments a JOIN blobs b ON b.hash=a.blobHash",
    ).map((a) => [a.id, a]),
  );
  for (const n of rows<NoteRow>(db, "SELECT * FROM n_notes"))
    if (
      !title.safeParse(n.title).success ||
      !richDocument.safeParse(n.document).success ||
      typeof n.plainText !== "string" ||
      !colors.has(n.color) ||
      !Number.isFinite(n.position) ||
      !stamp.safeParse(n.archivedAt).success ||
      !stamp.safeParse(n.trashedAt).success ||
      (n.coverId &&
        (attachments.get(n.coverId)?.noteId !== n.id ||
          !attachments.get(n.coverId)?.mime.startsWith("image/")))
    )
      throw new Error("Повреждено содержимое заметки.");
  for (const l of rows<NoteLabel>(db, "SELECT * FROM n_labels"))
    if (
      !z.string().trim().min(1).max(60).safeParse(l.name).success ||
      !colors.has(l.color)
    )
      throw new Error("Повреждена метка заметок.");
}
