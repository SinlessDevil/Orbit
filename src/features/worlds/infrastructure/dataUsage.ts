// Worlds in the data overview: star files of worlds in use or archived, and
// archived worlds. Worlds keep no history.
import type { DatabaseSync } from "node:sqlite";
import type { DataUsageSource } from "../../../platform/files/main/dataUsage";

const ready = (db: DatabaseSync) =>
  Number(db.prepare("PRAGMA user_version").get()?.user_version) >= 2;
const files = (db: DatabaseSync, archived: 0 | 1) =>
  ready(db)
    ? (
        db
          .prepare(
            `SELECT DISTINCT a.blobHash AS hash FROM c_attachments a
             JOIN c_nodes n ON n.id=a.nodeId JOIN c_spaces s ON s.id=n.spaceId
             WHERE s.archived=?`,
          )
          .all(archived) as { hash: string }[]
      ).map((r) => r.hash)
    : [];

export const worldsDataUsage: DataUsageSource = {
  section: "worlds",
  files: (db) => ({
    active: files(db, 0),
    archived: files(db, 1),
    history: [],
  }),
  archivedItems: (db) =>
    ready(db)
      ? Number(
          (
            db
              .prepare("SELECT COUNT(*) AS n FROM c_spaces WHERE archived=1")
              .get() as { n: number }
          ).n,
        )
      : 0,
  historyEntries: () => 0,
  clearHistory: () => {},
};
