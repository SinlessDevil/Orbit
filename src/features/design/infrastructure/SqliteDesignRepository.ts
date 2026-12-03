// SQLite persistence of the Design system (table d_documents) in the shared
// workspace database. Schema 5 adds the table; .fig files live in the shared
// blobs/attachments storage and are referenced by hash.
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { z } from "zod";
import type { DesignDocument, DesignSnapshot } from "../contracts";
import type { DesignRepository, ImportedFile } from "../application/ports";

export const DESIGN_SCHEMA = 5;
function rows<T>(db: DatabaseSync, sql: string, ...args: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...args) as unknown as T[];
}
function schemaVersion(db: DatabaseSync) {
  return Number(db.prepare("PRAGMA user_version").get()?.user_version);
}

/** Adds the Design table to a schema-4 database. */
export function migrateDesignSchema(db: DatabaseSync) {
  if (schemaVersion(db) === 4)
    db.exec(`BEGIN IMMEDIATE;
CREATE TABLE d_documents(id TEXT PRIMARY KEY,title TEXT NOT NULL,fileHash TEXT NOT NULL REFERENCES blobs(hash),position REAL NOT NULL,archivedAt TEXT,trashedAt TEXT,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL);
PRAGMA user_version=5;COMMIT;`);
  if (schemaVersion(db) !== DESIGN_SCHEMA)
    throw new Error("Резервная копия повреждена или имеет другую версию.");
}

const SELECT =
  "SELECT d.*,b.size FROM d_documents d JOIN blobs b ON b.hash=d.fileHash";

export class SqliteDesignRepository implements DesignRepository {
  constructor(private readonly db: DatabaseSync) {
    migrateDesignSchema(db);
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
  snapshot(): DesignSnapshot {
    return {
      documents: rows<DesignDocument>(
        this.db,
        SELECT + " ORDER BY d.position,d.updatedAt DESC",
      ),
    };
  }
  get(id: string): DesignDocument {
    const d = rows<DesignDocument>(this.db, SELECT + " WHERE d.id=?", id)[0];
    if (!d) throw new Error("Макет не найден.");
    return d;
  }
  private run(sql: string, ...args: SQLInputValue[]) {
    this.db.prepare(sql).run(...args);
  }
  private blob(file: ImportedFile) {
    this.run(
      "INSERT OR IGNORE INTO blobs(hash,size,mime,hasPreview) VALUES(?,?,?,?)",
      file.hash,
      file.size,
      file.mime,
      Number(file.hasPreview),
    );
  }
  insert(d: DesignDocument, file: ImportedFile) {
    this.blob(file);
    this.run(
      "INSERT INTO d_documents VALUES(?,?,?,?,?,?,?,?)",
      d.id,
      d.title,
      file.hash,
      d.position,
      d.archivedAt,
      d.trashedAt,
      d.createdAt,
      d.updatedAt,
    );
  }
  update(id: string, patch: Parameters<DesignRepository["update"]>[1]) {
    const entries = Object.entries(patch).filter(
      (e): e is [string, string | number | null] => e[1] !== undefined,
    );
    if (entries.length)
      this.run(
        `UPDATE d_documents SET ${entries.map(([k]) => k + "=?").join(",")} WHERE id=?`,
        ...entries.map(([, v]) => v),
        id,
      );
  }
  setFile(id: string, file: ImportedFile, updatedAt: string) {
    this.blob(file);
    this.run(
      "UPDATE d_documents SET fileHash=?,updatedAt=? WHERE id=?",
      file.hash,
      updatedAt,
      id,
    );
  }
  delete(ids: readonly string[]) {
    for (const id of ids) this.run("DELETE FROM d_documents WHERE id=?", id);
  }
}

/** .fig files the Design section keeps alive (active, archived, trashed). */
export function designReferences(db: DatabaseSync): string[] {
  return schemaVersion(db) < DESIGN_SCHEMA
    ? []
    : rows<{ hash: string }>(
        db,
        "SELECT DISTINCT fileHash AS hash FROM d_documents",
      ).map((r) => r.hash);
}

/** Rejects a backup whose Design table is unreadable or inconsistent. */
export function validateDesignBackup(db: DatabaseSync) {
  if (schemaVersion(db) < DESIGN_SCHEMA) return;
  const stamp = z.string().min(1).nullable();
  for (const d of rows<DesignDocument>(db, "SELECT * FROM d_documents"))
    if (
      !z.string().trim().min(1).max(200).safeParse(d.title).success ||
      !/^[a-f0-9]{64}$/.test(d.fileHash) ||
      !Number.isFinite(d.position) ||
      !stamp.safeParse(d.archivedAt).success ||
      !stamp.safeParse(d.trashedAt).success
    )
      throw new Error("Повреждён макет в резервной копии.");
}
