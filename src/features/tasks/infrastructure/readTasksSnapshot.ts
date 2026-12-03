// Read model: the committed Tasks state sent to the renderer after each command.
import type { DatabaseSync } from "node:sqlite";
import type { Snapshot } from "../model";
import type { Language } from "../../../shared/i18n";
import { SIDEBAR_WIDTH } from "../contracts";

// SQLite rows are untyped; this is the single boundary where they become a Snapshot.
type Row = Record<string, any>;

export function readTasksSnapshot(
  db: DatabaseSync,
  language: Language,
): Snapshot {
  const all = (sql: string) => db.prepare(sql).all() as Row[];
  const get = (sql: string) => db.prepare(sql).get() as Row | undefined;
  const flags = (rows: Row[], names: string[]) =>
    rows.map((r) => {
      for (const k of names) r[k] = Boolean(r[k]);
      return r;
    });
  return {
    boards: flags(all("SELECT * FROM boards ORDER BY createdAt"), [
      "favorite",
      "archived",
    ]),
    lists: flags(all("SELECT * FROM lists ORDER BY position"), ["archived"]),
    cards: flags(all("SELECT * FROM cards ORDER BY position"), [
      "done",
      "archived",
      "isTemplate",
    ]),
    checklists: all("SELECT * FROM checklists ORDER BY position"),
    items: flags(all("SELECT * FROM items ORDER BY position"), ["done"]),
    labels: all("SELECT * FROM labels"),
    cardLabels: all("SELECT * FROM card_labels"),
    attachments: flags(
      all(
        "SELECT a.*,b.size,b.mime,b.hasPreview FROM attachments a JOIN blobs b ON b.hash=a.blobHash ORDER BY a.createdAt",
      ),
      ["hasPreview"],
    ),
    comments: all("SELECT * FROM comments ORDER BY createdAt"),
    activity: all("SELECT * FROM activity ORDER BY createdAt DESC LIMIT 5000"),
    settings: {
      language: language,
      showWelcome: JSON.parse(
        get("SELECT value FROM settings WHERE key='showWelcome'")!.value,
      ),
      lastBoardId: JSON.parse(
        get("SELECT value FROM settings WHERE key='lastBoardId'")!.value,
      ),
      // Absent until the user first drags the column (no migration needed).
      sidebarWidth: JSON.parse(
        get("SELECT value FROM settings WHERE key='sidebarWidth'")?.value ??
          String(SIDEBAR_WIDTH.default),
      ),
    },
  } as Snapshot;
}
