// Notes tables in the shared workspace database: migrations, the file hashes
// notes keep alive, and backup validation. Schema 3 adds the n_* tables;
// schema 4 adds note templates and the version history.
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { z } from "zod";
import { NOTE_COLORS } from "../contracts";
import { noteDocument } from "../domain/document";

export const NOTES_SCHEMA = 4;
export function rows<T>(
  db: DatabaseSync,
  sql: string,
  ...args: SQLInputValue[]
): T[] {
  return db.prepare(sql).all(...args) as unknown as T[];
}
export function schemaVersion(db: DatabaseSync) {
  return Number(db.prepare("PRAGMA user_version").get()?.user_version);
}

/** Brings a schema-2 or schema-3 database to the current Notes schema. */
export function migrateNotesSchema(db: DatabaseSync) {
  if (schemaVersion(db) === 2)
    db.exec(`BEGIN IMMEDIATE;
CREATE TABLE n_notes(id TEXT PRIMARY KEY,title TEXT NOT NULL,document TEXT NOT NULL,plainText TEXT NOT NULL,color TEXT NOT NULL,pinned INTEGER NOT NULL DEFAULT 0,position REAL NOT NULL,coverId TEXT,archivedAt TEXT,trashedAt TEXT,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL);
CREATE TABLE n_labels(id TEXT PRIMARY KEY,name TEXT NOT NULL,color TEXT NOT NULL,position REAL NOT NULL);
CREATE TABLE n_note_labels(noteId TEXT NOT NULL REFERENCES n_notes(id) ON DELETE CASCADE,labelId TEXT NOT NULL REFERENCES n_labels(id) ON DELETE CASCADE,PRIMARY KEY(noteId,labelId));
CREATE TABLE n_attachments(id TEXT PRIMARY KEY,noteId TEXT NOT NULL REFERENCES n_notes(id) ON DELETE CASCADE,blobHash TEXT NOT NULL REFERENCES blobs(hash),name TEXT NOT NULL,createdAt TEXT NOT NULL,UNIQUE(noteId,blobHash));
CREATE INDEX n_note_labels_label ON n_note_labels(labelId);CREATE INDEX n_attachments_note ON n_attachments(noteId);
PRAGMA user_version=3;COMMIT;`);
  if (schemaVersion(db) === 3)
    db.exec(`BEGIN IMMEDIATE;
ALTER TABLE n_notes ADD COLUMN isTemplate INTEGER NOT NULL DEFAULT 0;
CREATE TABLE n_versions(id TEXT PRIMARY KEY,noteId TEXT NOT NULL REFERENCES n_notes(id) ON DELETE CASCADE,title TEXT NOT NULL,document TEXT NOT NULL,createdAt TEXT NOT NULL);
CREATE INDEX n_versions_note ON n_versions(noteId,createdAt);
PRAGMA user_version=4;COMMIT;`);
  if (schemaVersion(db) !== NOTES_SCHEMA)
    throw new Error("Резервная копия повреждена или имеет другую версию.");
}

/** File hashes the Notes keep alive: active, archived, trashed and templates. */
export function noteReferences(db: DatabaseSync): string[] {
  return schemaVersion(db) < 3
    ? []
    : rows<{ hash: string }>(
        db,
        "SELECT DISTINCT blobHash AS hash FROM n_attachments",
      ).map((r) => r.hash);
}

type NoteRow = {
  id: string;
  title: string;
  document: string;
  plainText: string;
  color: string;
  position: number;
  coverId: string | null;
  archivedAt: string | null;
  trashedAt: string | null;
};
/** Rejects a backup whose Notes tables are unreadable or inconsistent. */
export function validateNotesBackup(db: DatabaseSync) {
  const version = schemaVersion(db);
  if (version < 3) return;
  const tables = ["n_notes", "n_labels", "n_note_labels", "n_attachments"];
  if (version >= 4) tables.push("n_versions");
  for (const table of tables)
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
      !noteDocument.safeParse(n.document).success ||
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
  for (const l of rows<{ name: string; color: string }>(
    db,
    "SELECT * FROM n_labels",
  ))
    if (
      !z.string().trim().min(1).max(60).safeParse(l.name).success ||
      !colors.has(l.color)
    )
      throw new Error("Повреждена метка заметок.");
  if (version >= 4)
    for (const v of rows<{ title: string; document: string }>(
      db,
      "SELECT title,document FROM n_versions",
    ))
      if (
        !title.safeParse(v.title).success ||
        !noteDocument.safeParse(v.document).success
      )
        throw new Error("Повреждена история заметки.");
}
