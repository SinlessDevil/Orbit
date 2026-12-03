// Bulk removal for Tasks (SqliteTasksRepository delegates here): the archive
// for good, or every board. Owned rows go with their board, list or card
// (foreign keys cascade); labels stay with their boards; shared files are
// left to the shared cleanup; settings stay, except a last board that is gone.
import type { DatabaseSync } from "node:sqlite";

/** Forgets the last opened board when it no longer exists. */
function forgetMissingLastBoard(db: DatabaseSync) {
  db.prepare(
    `UPDATE settings SET value='null' WHERE key='lastBoardId' AND value<>'null'
     AND NOT EXISTS (SELECT 1 FROM boards WHERE '"' || id || '"' = settings.value)`,
  ).run();
}

/** Archived boards, archived lists and archived cards, with what they own. */
export function deleteArchived(db: DatabaseSync) {
  db.exec(
    "DELETE FROM boards WHERE archived=1; DELETE FROM lists WHERE archived=1; DELETE FROM cards WHERE archived=1;",
  );
  forgetMissingLastBoard(db);
}

/** Every board with its lists, cards, labels and their records. */
export function deleteAllBoards(db: DatabaseSync) {
  db.exec("DELETE FROM boards;");
  forgetMissingLastBoard(db);
}
