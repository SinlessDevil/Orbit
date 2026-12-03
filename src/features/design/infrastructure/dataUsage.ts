// Design in the data overview: current files of designs in use or archived
// and trashed, those designs, and the save history (earlier files), which can
// be cleared: every design keeps its current file.
import type { DatabaseSync } from "node:sqlite";
import type { DataUsageSource } from "../../../platform/files/main/dataUsage";

const version = (db: DatabaseSync) =>
  Number(db.prepare("PRAGMA user_version").get()?.user_version);
const ARCHIVED = "(archivedAt IS NOT NULL OR trashedAt IS NOT NULL)";
const list = (db: DatabaseSync, sql: string) =>
  (db.prepare(sql).all() as { hash: string }[]).map((r) => r.hash);
const count = (db: DatabaseSync, sql: string) =>
  Number((db.prepare(sql).get() as { n: number }).n);

export const designDataUsage: DataUsageSource = {
  section: "design",
  files: (db) =>
    version(db) < 5
      ? { active: [], archived: [], history: [] }
      : {
          active: list(
            db,
            `SELECT fileHash AS hash FROM d_documents WHERE NOT ${ARCHIVED}`,
          ),
          archived: list(
            db,
            `SELECT fileHash AS hash FROM d_documents WHERE ${ARCHIVED}`,
          ),
          history:
            version(db) < 6
              ? []
              : list(db, "SELECT DISTINCT fileHash AS hash FROM d_versions"),
        },
  archivedItems: (db) =>
    version(db) < 5
      ? 0
      : count(db, `SELECT COUNT(*) AS n FROM d_documents WHERE ${ARCHIVED}`),
  historyEntries: (db) =>
    version(db) < 6 ? 0 : count(db, "SELECT COUNT(*) AS n FROM d_versions"),
  clearHistory: (db) => {
    if (version(db) >= 6) db.exec("DELETE FROM d_versions");
  },
};
