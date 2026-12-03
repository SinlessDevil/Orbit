// SQLite persistence of the Design system (table d_documents) in the shared
// workspace database. Schema 5 adds the documents, schema 6 the save history
// (d_versions); .fig files live in the shared blobs/attachments storage and
// are referenced by hash.
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { z } from "zod";
import type {
  DesignDocument,
  DesignSnapshot,
  DesignVersion,
} from "../contracts";
import type { DesignRepository, ImportedFile } from "../application/ports";

export const DESIGN_SCHEMA = 6;
function rows<T>(db: DatabaseSync, sql: string, ...args: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...args) as unknown as T[];
}
function schemaVersion(db: DatabaseSync) {
  return Number(db.prepare("PRAGMA user_version").get()?.user_version);
}

/** Brings a schema-4 or schema-5 database to the current Design schema. */
export function migrateDesignSchema(db: DatabaseSync) {
  if (schemaVersion(db) === 4)
    db.exec(`BEGIN IMMEDIATE;
CREATE TABLE d_documents(id TEXT PRIMARY KEY,title TEXT NOT NULL,fileHash TEXT NOT NULL REFERENCES blobs(hash),position REAL NOT NULL,archivedAt TEXT,trashedAt TEXT,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL);
PRAGMA user_version=5;COMMIT;`);
  if (schemaVersion(db) === 5)
    db.exec(`BEGIN IMMEDIATE;
CREATE TABLE d_versions(id TEXT PRIMARY KEY,documentId TEXT NOT NULL REFERENCES d_documents(id) ON DELETE CASCADE,fileHash TEXT NOT NULL REFERENCES blobs(hash),createdAt TEXT NOT NULL);
CREATE INDEX d_versions_document ON d_versions(documentId,createdAt);
PRAGMA user_version=6;COMMIT;`);
  if (schemaVersion(db) !== DESIGN_SCHEMA)
    throw new Error("Резервная копия повреждена или имеет другую версию.");
}

const SELECT =
  "SELECT d.*,b.size,b.hasPreview FROM d_documents d JOIN blobs b ON b.hash=d.fileHash";
type Row<T extends { hasPreview: boolean }> = Omit<T, "hasPreview"> & {
  hasPreview: number;
};
const withPreview = <T extends { hasPreview: boolean }>(r: Row<T>) =>
  ({ ...r, hasPreview: Boolean(r.hasPreview) }) as T;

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
      documents: rows<Row<DesignDocument>>(
        this.db,
        SELECT + " ORDER BY d.position,d.updatedAt DESC",
      ).map(withPreview),
    };
  }
  get(id: string): DesignDocument {
    const d = rows<Row<DesignDocument>>(
      this.db,
      SELECT + " WHERE d.id=?",
      id,
    )[0];
    if (!d) throw new Error("Макет не найден.");
    return withPreview(d);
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
    for (const id of ids) {
      this.run("DELETE FROM d_versions WHERE documentId=?", id);
      this.run("DELETE FROM d_documents WHERE id=?", id);
    }
  }
  versions(documentId: string): DesignVersion[] {
    return rows<Row<DesignVersion>>(
      this.db,
      "SELECT v.*,b.size,b.hasPreview FROM d_versions v JOIN blobs b ON b.hash=v.fileHash WHERE v.documentId=? ORDER BY v.createdAt DESC,v.rowid DESC",
      documentId,
    ).map(withPreview);
  }
  addVersion(v: Omit<DesignVersion, "size" | "hasPreview">, keep: number) {
    this.run(
      "INSERT INTO d_versions(id,documentId,fileHash,createdAt) VALUES(?,?,?,?)",
      v.id,
      v.documentId,
      v.fileHash,
      v.createdAt,
    );
    this.run(
      "DELETE FROM d_versions WHERE documentId=? AND id NOT IN (SELECT id FROM d_versions WHERE documentId=? ORDER BY createdAt DESC,rowid DESC LIMIT ?)",
      v.documentId,
      v.documentId,
      keep,
    );
  }
  markPreview(hash: string) {
    this.run("UPDATE blobs SET hasPreview=1 WHERE hash=?", hash);
  }
}

/** .fig files the Design section keeps alive: every document (active,
 *  archived, trashed) and its save history. */
export function designReferences(db: DatabaseSync): string[] {
  const version = schemaVersion(db);
  if (version < 5) return [];
  const history =
    version >= 6 ? " UNION SELECT fileHash AS hash FROM d_versions" : "";
  return rows<{ hash: string }>(
    db,
    "SELECT fileHash AS hash FROM d_documents" + history,
  ).map((r) => r.hash);
}

/** Rejects a backup whose Design table is unreadable or inconsistent. */
export function validateDesignBackup(db: DatabaseSync) {
  const version = schemaVersion(db);
  if (version < 5) return;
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
  if (version >= 6)
    for (const v of rows<{
      documentId: string;
      fileHash: string;
      createdAt: string;
    }>(
      db,
      "SELECT v.documentId,v.fileHash,v.createdAt,d.id AS owner FROM d_versions v LEFT JOIN d_documents d ON d.id=v.documentId",
    ) as {
      documentId: string;
      fileHash: string;
      createdAt: string;
      owner: string | null;
    }[])
      if (
        !v.owner ||
        !/^[a-f0-9]{64}$/.test(v.fileHash) ||
        !z.string().min(1).safeParse(v.createdAt).success
      )
        throw new Error("Повреждена история макета в резервной копии.");
}
