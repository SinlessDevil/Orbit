// Tasks schema migrations. Schema 2 (Worlds tables), schemas 3–4 (Notes
// tables) and schema 5 (Design table) are applied by those systems'
// repositories; this file owns the Tasks tables only.
import type { DatabaseSync } from "node:sqlite";

export const LATEST_SUPPORTED_SCHEMA = 5;

export function migrateTasksSchema(db: DatabaseSync) {
  const version = (
    db.prepare("PRAGMA user_version").get() as { user_version: number }
  ).user_version;
  if (version > LATEST_SUPPORTED_SCHEMA)
    throw new Error("Эта база создана более новой версией приложения.");
  if (version >= 1) return;
  db.exec(`BEGIN;
 CREATE TABLE boards(id TEXT PRIMARY KEY,title TEXT NOT NULL,favorite INTEGER NOT NULL DEFAULT 0,archived INTEGER NOT NULL DEFAULT 0,createdAt TEXT NOT NULL);
 CREATE TABLE lists(id TEXT PRIMARY KEY,boardId TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,title TEXT NOT NULL,position REAL NOT NULL,archived INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE cards(id TEXT PRIMARY KEY,listId TEXT NOT NULL REFERENCES lists(id) ON DELETE CASCADE,title TEXT NOT NULL,description TEXT NOT NULL,position REAL NOT NULL,done INTEGER NOT NULL DEFAULT 0,archived INTEGER NOT NULL DEFAULT 0,isTemplate INTEGER NOT NULL DEFAULT 0,due TEXT,coverId TEXT,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL);
 CREATE TABLE checklists(id TEXT PRIMARY KEY,cardId TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,title TEXT NOT NULL,position REAL NOT NULL);
 CREATE TABLE items(id TEXT PRIMARY KEY,checklistId TEXT NOT NULL REFERENCES checklists(id) ON DELETE CASCADE,title TEXT NOT NULL,done INTEGER NOT NULL DEFAULT 0,position REAL NOT NULL);
 CREATE TABLE labels(id TEXT PRIMARY KEY,boardId TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,title TEXT NOT NULL,color TEXT NOT NULL);
 CREATE TABLE card_labels(cardId TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,labelId TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,PRIMARY KEY(cardId,labelId));
 CREATE TABLE blobs(hash TEXT PRIMARY KEY,size INTEGER NOT NULL,mime TEXT NOT NULL,hasPreview INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE attachments(id TEXT PRIMARY KEY,cardId TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,blobHash TEXT NOT NULL REFERENCES blobs(hash),name TEXT NOT NULL,createdAt TEXT NOT NULL);
 CREATE TABLE comments(id TEXT PRIMARY KEY,cardId TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,text TEXT NOT NULL,createdAt TEXT NOT NULL);
 CREATE TABLE activity(id TEXT PRIMARY KEY,cardId TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,message TEXT NOT NULL,createdAt TEXT NOT NULL);
 CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE INDEX cards_list ON cards(listId,position);CREATE INDEX lists_board ON lists(boardId,position);CREATE INDEX attachments_card ON attachments(cardId);CREATE INDEX items_checklist ON items(checklistId,position);CREATE INDEX activity_card ON activity(cardId,createdAt);
 INSERT INTO settings VALUES('showWelcome','true');INSERT INTO settings VALUES('lastBoardId','null');PRAGMA user_version=1;COMMIT;`);
}
