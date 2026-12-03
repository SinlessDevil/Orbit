// SQLite implementation of the TasksRepository port. All Tasks SQL lives here
// (plus migrations.ts and readTasksSnapshot.ts). Rows become typed entities at
// this boundary; booleans are stored as 0/1.
import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import type {
  Attachment,
  Board,
  BoardList,
  Card,
  CheckItem,
  Checklist,
  Comment,
  Label,
  Snapshot,
} from "../model";
import type { Language } from "../../../shared/i18n";
import type { ImportedFile } from "../../../platform/files/contracts";
import type {
  BoardPatch,
  CardPatch,
  ListPatch,
  SettingsPatch,
  TasksRepository,
} from "../application/ports";
import { encodeCardEvent, type CardEvent } from "../domain/events";
import { migrateTasksSchema } from "./migrations";
import { readTasksSnapshot } from "./readTasksSnapshot";
import { deleteAllBoards, deleteArchived } from "./bulkRemoval";

type Row = Record<string, SQLInputValue>;
const bool = (v: SQLInputValue) => Boolean(v);
const sqlValue = (v: unknown): SQLInputValue =>
  typeof v === "boolean" ? Number(v) : (v as SQLInputValue);

export class SqliteTasksRepository implements TasksRepository {
  constructor(private readonly db: DatabaseSync) {
    migrateTasksSchema(db);
    this.run(
      "INSERT OR IGNORE INTO settings(key,value) VALUES('language',?)",
      JSON.stringify("ru"),
    );
  }

  deleteArchived() {
    deleteArchived(this.db);
  }
  deleteAllBoards() {
    deleteAllBoards(this.db);
  }
  private all(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).all(...args) as Row[];
  }
  private get(sql: string, ...args: SQLInputValue[]) {
    return this.db.prepare(sql).get(...args) as Row | undefined;
  }
  private run(sql: string, ...args: SQLInputValue[]) {
    this.db.prepare(sql).run(...args);
  }
  /** UPDATE with only the given columns; table/column names are fixed by callers. */
  private patch(table: string, id: string, fields: object) {
    const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
    if (!entries.length) return;
    this.run(
      `UPDATE ${table} SET ${entries.map(([k]) => k + "=?").join(",")} WHERE id=?`,
      ...entries.map(([, v]) => sqlValue(v)),
      id,
    );
  }
  private setOrder(table: string, ids: readonly string[]) {
    ids.forEach((id, i) =>
      this.run(`UPDATE ${table} SET position=? WHERE id=?`, i, id),
    );
  }

  transaction<T>(operation: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      this.db.exec("COMMIT");
      return result;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  snapshot(): Snapshot {
    return readTasksSnapshot(this.db, this.language());
  }
  language(): Language {
    return this.get("SELECT value FROM settings WHERE key='language'")
      ?.value === JSON.stringify("en")
      ? "en"
      : "ru";
  }
  updateSettings(patch: SettingsPatch) {
    for (const [key, value] of Object.entries(patch))
      if (value !== undefined)
        this.run(
          "INSERT OR REPLACE INTO settings VALUES(?,?)",
          key,
          JSON.stringify(value),
        );
  }

  findBoard(id: string): Board | undefined {
    const r = this.get("SELECT * FROM boards WHERE id=?", id);
    return (
      r && {
        ...(r as unknown as Board),
        favorite: bool(r.favorite),
        archived: bool(r.archived),
      }
    );
  }
  insertBoard(b: Board) {
    this.run(
      "INSERT INTO boards(id,title,favorite,archived,createdAt) VALUES(?,?,?,?,?)",
      b.id,
      b.title,
      Number(b.favorite),
      Number(b.archived),
      b.createdAt,
    );
  }
  updateBoard(id: string, patch: BoardPatch) {
    this.patch("boards", id, patch);
  }

  findList(id: string): BoardList | undefined {
    const r = this.get("SELECT * FROM lists WHERE id=?", id);
    return r && { ...(r as unknown as BoardList), archived: bool(r.archived) };
  }
  insertList(l: BoardList) {
    this.run(
      "INSERT INTO lists(id,boardId,title,position,archived) VALUES(?,?,?,?,?)",
      l.id,
      l.boardId,
      l.title,
      l.position,
      Number(l.archived),
    );
  }
  updateList(id: string, patch: ListPatch) {
    this.patch("lists", id, patch);
  }
  countLists(boardId: string) {
    return Number(
      this.get("SELECT count(*) AS n FROM lists WHERE boardId=?", boardId)!.n,
    );
  }
  activeListIds(boardId: string, exceptId: string) {
    return this.all(
      "SELECT id FROM lists WHERE boardId=? AND archived=0 AND id<>? ORDER BY position",
      boardId,
      exceptId,
    ).map((r) => String(r.id));
  }
  setListOrder(ids: readonly string[]) {
    this.setOrder("lists", ids);
  }

  findCard(id: string): Card | undefined {
    const r = this.get("SELECT * FROM cards WHERE id=?", id);
    return (
      r && {
        ...(r as unknown as Card),
        done: bool(r.done),
        archived: bool(r.archived),
        isTemplate: bool(r.isTemplate),
      }
    );
  }
  insertCard(c: Card) {
    this.run(
      "INSERT INTO cards(id,listId,title,description,position,done,archived,isTemplate,due,coverId,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      c.id,
      c.listId,
      c.title,
      c.description,
      c.position,
      Number(c.done),
      Number(c.archived),
      Number(c.isTemplate),
      c.due,
      c.coverId,
      c.createdAt,
      c.updatedAt,
    );
  }
  updateCard(id: string, patch: CardPatch) {
    this.patch("cards", id, patch);
  }
  deleteCard(id: string) {
    this.run("DELETE FROM cards WHERE id=?", id);
  }
  countCards(listId: string) {
    return Number(
      this.get("SELECT count(*) AS n FROM cards WHERE listId=?", listId)!.n,
    );
  }
  activeCardIds(listId: string, exceptId: string) {
    return this.all(
      "SELECT id FROM cards WHERE listId=? AND archived=0 AND isTemplate=0 AND id<>? ORDER BY position",
      listId,
      exceptId,
    ).map((r) => String(r.id));
  }
  setCardOrder(ids: readonly string[]) {
    this.setOrder("cards", ids);
  }

  findChecklist(id: string) {
    return this.get("SELECT * FROM checklists WHERE id=?", id) as unknown as
      Checklist | undefined;
  }
  checklistsOf(cardId: string) {
    return this.all(
      "SELECT * FROM checklists WHERE cardId=? ORDER BY position",
      cardId,
    ) as unknown as Checklist[];
  }
  insertChecklist(c: Checklist) {
    this.run(
      "INSERT INTO checklists(id,cardId,title,position) VALUES(?,?,?,?)",
      c.id,
      c.cardId,
      c.title,
      c.position,
    );
  }
  renameChecklist(id: string, title: string) {
    this.run("UPDATE checklists SET title=? WHERE id=?", title, id);
  }
  deleteChecklist(id: string) {
    this.run("DELETE FROM checklists WHERE id=?", id);
  }

  findItem(id: string): CheckItem | undefined {
    const r = this.get("SELECT * FROM items WHERE id=?", id);
    return r && { ...(r as unknown as CheckItem), done: bool(r.done) };
  }
  itemsOf(checklistId: string) {
    return this.all(
      "SELECT * FROM items WHERE checklistId=? ORDER BY position",
      checklistId,
    ).map((r) => ({ ...(r as unknown as CheckItem), done: bool(r.done) }));
  }
  insertItem(i: CheckItem) {
    this.run(
      "INSERT INTO items(id,checklistId,title,done,position) VALUES(?,?,?,?,?)",
      i.id,
      i.checklistId,
      i.title,
      Number(i.done),
      i.position,
    );
  }
  updateItem(
    id: string,
    patch: Partial<Pick<CheckItem, "title" | "done" | "checklistId">>,
  ) {
    this.patch("items", id, patch);
  }
  deleteItem(id: string) {
    this.run("DELETE FROM items WHERE id=?", id);
  }
  setItemOrder(ids: readonly string[]) {
    this.setOrder("items", ids);
  }

  findLabel(id: string) {
    return this.get("SELECT * FROM labels WHERE id=?", id) as unknown as
      Label | undefined;
  }
  insertLabel(l: Label) {
    this.run(
      "INSERT INTO labels(id,boardId,title,color) VALUES(?,?,?,?)",
      l.id,
      l.boardId,
      l.title,
      l.color,
    );
  }
  deleteLabel(id: string) {
    this.run("DELETE FROM labels WHERE id=?", id);
  }
  labelIdsOf(cardId: string) {
    return this.all(
      "SELECT labelId FROM card_labels WHERE cardId=?",
      cardId,
    ).map((r) => String(r.labelId));
  }
  setCardLabel(cardId: string, labelId: string, enabled: boolean) {
    if (enabled)
      this.run(
        "INSERT OR IGNORE INTO card_labels(cardId,labelId) VALUES(?,?)",
        cardId,
        labelId,
      );
    else
      this.run(
        "DELETE FROM card_labels WHERE cardId=? AND labelId=?",
        cardId,
        labelId,
      );
  }
  clearCardLabels(cardId: string) {
    this.run("DELETE FROM card_labels WHERE cardId=?", cardId);
  }

  findComment(id: string) {
    return this.get("SELECT * FROM comments WHERE id=?", id) as unknown as
      Comment | undefined;
  }
  insertComment(c: Comment) {
    this.run(
      "INSERT INTO comments(id,cardId,text,createdAt) VALUES(?,?,?,?)",
      c.id,
      c.cardId,
      c.text,
      c.createdAt,
    );
  }
  deleteComment(id: string) {
    this.run("DELETE FROM comments WHERE id=?", id);
  }

  private static readonly ATTACHMENT_SELECT =
    "SELECT a.*,b.size,b.mime,b.hasPreview FROM attachments a JOIN blobs b ON b.hash=a.blobHash";
  private toAttachment(r: Row): Attachment {
    return { ...(r as unknown as Attachment), hasPreview: bool(r.hasPreview) };
  }
  findAttachment(id: string) {
    const r = this.get(
      SqliteTasksRepository.ATTACHMENT_SELECT + " WHERE a.id=?",
      id,
    );
    return r && this.toAttachment(r);
  }
  attachmentsOf(cardId: string) {
    return this.all(
      SqliteTasksRepository.ATTACHMENT_SELECT + " WHERE a.cardId=?",
      cardId,
    ).map((r) => this.toAttachment(r));
  }
  hasAttachmentBlob(cardId: string, hash: string) {
    return Boolean(
      this.get(
        "SELECT id FROM attachments WHERE cardId=? AND blobHash=?",
        cardId,
        hash,
      ),
    );
  }
  insertAttachment(
    a: { id: string; cardId: string; name: string; createdAt: string },
    file: ImportedFile,
  ) {
    this.run(
      "INSERT OR IGNORE INTO blobs(hash,size,mime,hasPreview) VALUES(?,?,?,?)",
      file.hash,
      file.size,
      file.mime,
      Number(file.hasPreview),
    );
    this.run(
      "INSERT INTO attachments(id,cardId,blobHash,name,createdAt) VALUES(?,?,?,?,?)",
      a.id,
      a.cardId,
      file.hash,
      a.name,
      a.createdAt,
    );
  }
  deleteAttachment(id: string) {
    this.run("DELETE FROM attachments WHERE id=?", id);
  }

  appendEvent(id: string, cardId: string, event: CardEvent, at: string) {
    this.run(
      "INSERT INTO activity(id,cardId,message,createdAt) VALUES(?,?,?,?)",
      id,
      cardId,
      encodeCardEvent(event),
      at,
    );
  }
  lastActivity(cardId: string) {
    const r = this.get(
      "SELECT message,createdAt FROM activity WHERE cardId=? ORDER BY createdAt DESC LIMIT 1",
      cardId,
    );
    return r && { message: String(r.message), createdAt: String(r.createdAt) };
  }
}
