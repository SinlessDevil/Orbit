// Notes in the data overview: files of notes in use (templates included) or
// archived and trashed, those notes, and the version history (earlier titles
// and texts), which can be cleared without changing any note.
import type { DatabaseSync } from "node:sqlite";
import type { DataUsageSource } from "../../../platform/files/main/dataUsage";
import { rows, schemaVersion } from "./notesSchema";

const ARCHIVED = "(n.archivedAt IS NOT NULL OR n.trashedAt IS NOT NULL)";
const files = (db: DatabaseSync, archived: boolean) =>
  schemaVersion(db) < 3
    ? []
    : rows<{ hash: string }>(
        db,
        `SELECT DISTINCT a.blobHash AS hash FROM n_attachments a
         JOIN n_notes n ON n.id=a.noteId WHERE ${archived ? "" : "NOT "}${ARCHIVED}`,
      ).map((r) => r.hash);
const count = (db: DatabaseSync, sql: string, since: number) =>
  schemaVersion(db) < since ? 0 : rows<{ n: number }>(db, sql)[0].n;

export const notesDataUsage: DataUsageSource = {
  section: "notes",
  files: (db) => ({
    active: files(db, false),
    archived: files(db, true),
    history: [],
  }),
  archivedItems: (db) =>
    count(db, `SELECT COUNT(*) AS n FROM n_notes n WHERE ${ARCHIVED}`, 3),
  historyEntries: (db) => count(db, "SELECT COUNT(*) AS n FROM n_versions", 4),
  clearHistory: (db) => {
    if (schemaVersion(db) >= 4) db.exec("DELETE FROM n_versions");
  },
};
