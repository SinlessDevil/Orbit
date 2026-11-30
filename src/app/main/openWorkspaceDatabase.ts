// Opens the shared local SQLite database and its storage folders. Both Tasks
// and Constellations repositories receive this connection from the composition root.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

export function openWorkspaceDatabase(dataDir: string): DatabaseSync {
  fs.mkdirSync(path.join(dataDir, "attachments"), { recursive: true });
  fs.mkdirSync(path.join(dataDir, "previews"), { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, "workspace.sqlite"));
  db.exec(
    "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;",
  );
  return db;
}
