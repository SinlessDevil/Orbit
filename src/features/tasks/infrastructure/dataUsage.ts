// Tasks in the data overview: files of cards in use (templates included) or
// in the archive (the card, its list or its board archived), archived boards,
// lists and cards, and the card event history (activity), which can be
// cleared without touching titles, descriptions, completion or checklists.
// Personal notes on a card (comments) are content, not history.
import type { DatabaseSync } from "node:sqlite";
import type { DataUsageSource } from "../../../platform/files/main/dataUsage";

const hashes = (db: DatabaseSync, sql: string) =>
  (db.prepare(sql).all() as { hash: string }[]).map((r) => r.hash);
const count = (db: DatabaseSync, sql: string) =>
  Number((db.prepare(sql).get() as { n: number }).n);
const CARD_ARCHIVED = "(c.archived=1 OR l.archived=1 OR b.archived=1)";
const CARD_FILES = `SELECT DISTINCT a.blobHash AS hash FROM attachments a
  JOIN cards c ON c.id=a.cardId JOIN lists l ON l.id=c.listId JOIN boards b ON b.id=l.boardId`;

export const tasksDataUsage: DataUsageSource = {
  section: "tasks",
  files: (db) => ({
    active: hashes(db, `${CARD_FILES} WHERE NOT ${CARD_ARCHIVED}`),
    archived: hashes(db, `${CARD_FILES} WHERE ${CARD_ARCHIVED}`),
    history: [],
  }),
  archivedItems: (db) =>
    count(db, "SELECT COUNT(*) AS n FROM boards WHERE archived=1") +
    count(
      db,
      "SELECT COUNT(*) AS n FROM lists l JOIN boards b ON b.id=l.boardId WHERE l.archived=1 AND b.archived=0",
    ) +
    count(
      db,
      "SELECT COUNT(*) AS n FROM cards c JOIN lists l ON l.id=c.listId JOIN boards b ON b.id=l.boardId WHERE c.archived=1 AND l.archived=0 AND b.archived=0",
    ),
  historyEntries: (db) => count(db, "SELECT COUNT(*) AS n FROM activity"),
  clearHistory: (db) => {
    db.exec("DELETE FROM activity");
  },
};
