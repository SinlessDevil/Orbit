import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { EMPTY_DOC, LABEL_COLORS, type Snapshot } from "../shared/types";
import { translate, type Language } from "../shared/i18n";
const id = z.string().uuid();
const title = z
  .string()
  .trim()
  .min(1, "Название не может быть пустым")
  .max(200);
const bool = z.boolean();
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (s) =>
      !Number.isNaN(Date.parse(s)) &&
      new Date(s).toISOString().slice(0, 10) === s,
  )
  .nullable();
const description = z
  .string()
  .max(2_000_000)
  .refine((value) => {
    try {
      const root = JSON.parse(value);
      let count = 0;
      const nodes = new Set([
        "doc",
        "paragraph",
        "heading",
        "bulletList",
        "orderedList",
        "listItem",
        "text",
        "blockquote",
        "codeBlock",
        "hardBreak",
        "horizontalRule",
      ]);
      const marks = new Set([
        "bold",
        "italic",
        "strike",
        "underline",
        "code",
        "link",
      ]);
      function visit(n: any, depth: number): boolean {
        if (!n || depth > 40 || ++count > 100000 || !nodes.has(n.type))
          return false;
        if (n.text !== undefined && typeof n.text !== "string") return false;
        if (n.marks && !Array.isArray(n.marks)) return false;
        for (const m of n.marks || []) {
          if (!marks.has(m.type)) return false;
          if (
            m.type === "link" &&
            !/^(https?:|mailto:)/i.test(m.attrs?.href || "")
          )
            return false;
        }
        return (
          !n.content ||
          (Array.isArray(n.content) &&
            n.content.every((v: any) => visit(v, depth + 1)))
        );
      }
      return root.type === "doc" && visit(root, 0);
    } catch {
      return false;
    }
  }, "Некорректное содержимое описания");
const stamp = () => new Date().toISOString();
type Row = Record<string, any>;
export class WorkspaceStore {
  readonly db: DatabaseSync;
  readonly dataDir: string;
  constructor(dataDir: string) {
    this.dataDir = dataDir;
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(path.join(dataDir, "attachments"), { recursive: true });
    fs.mkdirSync(path.join(dataDir, "previews"), { recursive: true });
    this.db = new DatabaseSync(path.join(dataDir, "workspace.sqlite"));
    this.db.exec(
      "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;",
    );
    this.migrate();
    this.run(
      "INSERT OR IGNORE INTO settings(key,value) VALUES('language',?)",
      JSON.stringify("ru"),
    );
  }
  get language(): Language {
    return this.get("SELECT value FROM settings WHERE key='language'")
      ?.value === JSON.stringify("en")
      ? "en"
      : "ru";
  }
  private migrate() {
    const version = (this.db.prepare("PRAGMA user_version").get() as Row)
      .user_version;
    if (version > 1)
      throw new Error("Эта база создана более новой версией приложения.");
    if (version === 1) return;
    this.db.exec(`BEGIN;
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
  close() {
    this.db.close();
  }
  all(sql: string, ...args: any[]): Row[] {
    return this.db.prepare(sql).all(...args) as Row[];
  }
  get(sql: string, ...args: any[]): Row | undefined {
    return this.db.prepare(sql).get(...args) as Row | undefined;
  }
  run(sql: string, ...args: any[]) {
    return this.db.prepare(sql).run(...args);
  }
  transaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  require(table: string, key: string): Row {
    const row = this.get(`SELECT * FROM ${table} WHERE id=?`, key);
    if (!row) throw new Error("Объект не найден. Возможно, он уже удалён.");
    return row;
  }
  event(cardId: string, message: string) {
    this.run(
      "INSERT INTO activity VALUES(?,?,?,?)",
      randomUUID(),
      cardId,
      message,
      stamp(),
    );
  }
  snapshot(): Snapshot {
    const flags = (rows: Row[], names: string[]) =>
      rows.map((r) => {
        for (const k of names) r[k] = Boolean(r[k]);
        return r;
      });
    return {
      boards: flags(this.all("SELECT * FROM boards ORDER BY createdAt"), [
        "favorite",
        "archived",
      ]),
      lists: flags(this.all("SELECT * FROM lists ORDER BY position"), [
        "archived",
      ]),
      cards: flags(this.all("SELECT * FROM cards ORDER BY position"), [
        "done",
        "archived",
        "isTemplate",
      ]),
      checklists: this.all("SELECT * FROM checklists ORDER BY position"),
      items: flags(this.all("SELECT * FROM items ORDER BY position"), ["done"]),
      labels: this.all("SELECT * FROM labels"),
      cardLabels: this.all("SELECT * FROM card_labels"),
      attachments: flags(
        this.all(
          "SELECT a.*,b.size,b.mime,b.hasPreview FROM attachments a JOIN blobs b ON b.hash=a.blobHash ORDER BY a.createdAt",
        ),
        ["hasPreview"],
      ),
      comments: this.all("SELECT * FROM comments ORDER BY createdAt"),
      activity: this.all(
        "SELECT * FROM activity ORDER BY createdAt DESC LIMIT 5000",
      ),
      settings: {
        language: this.language,
        showWelcome: JSON.parse(
          this.get("SELECT value FROM settings WHERE key='showWelcome'")!.value,
        ),
        lastBoardId: JSON.parse(
          this.get("SELECT value FROM settings WHERE key='lastBoardId'")!.value,
        ),
      },
    } as Snapshot;
  }
  apply(operation: string, input: unknown): Snapshot {
    this.transaction(() => this.mutate(operation, input));
    return this.snapshot();
  }
  private mutate(op: string, input: unknown) {
    switch (op) {
      case "board.create": {
        const p = z.object({ title }).strict().parse(input),
          board = randomUUID();
        this.run(
          "INSERT INTO boards(id,title,createdAt) VALUES(?,?,?)",
          board,
          p.title,
          stamp(),
        );
        ["Нужно сделать", "В процессе", "Готово"].forEach((name, i) =>
          this.run(
            "INSERT INTO lists(id,boardId,title,position) VALUES(?,?,?,?)",
            randomUUID(),
            board,
            translate(this.language, name),
            i,
          ),
        );
        this.run(
          "UPDATE settings SET value=? WHERE key='lastBoardId'",
          JSON.stringify(board),
        );
        break;
      }
      case "board.update": {
        const p = z
          .object({
            id,
            title: title.optional(),
            favorite: bool.optional(),
            archived: bool.optional(),
          })
          .strict()
          .parse(input);
        this.require("boards", p.id);
        this.patch("boards", p);
        break;
      }
      case "list.create": {
        const p = z.object({ boardId: id, title }).strict().parse(input);
        this.require("boards", p.boardId);
        this.run(
          "INSERT INTO lists(id,boardId,title,position) VALUES(?,?,?,?)",
          randomUUID(),
          p.boardId,
          p.title,
          this.all("SELECT id FROM lists WHERE boardId=?", p.boardId).length,
        );
        break;
      }
      case "list.update": {
        const p = z
          .object({ id, title: title.optional(), archived: bool.optional() })
          .strict()
          .parse(input);
        this.require("lists", p.id);
        this.patch("lists", p);
        break;
      }
      case "list.move": {
        const p = z
            .object({ id, index: z.number().int().nonnegative() })
            .strict()
            .parse(input),
          list = this.require("lists", p.id),
          ids = this.all(
            "SELECT id FROM lists WHERE boardId=? AND archived=0 AND id<>? ORDER BY position",
            list.boardId,
            p.id,
          ).map((r) => r.id);
        ids.splice(Math.min(p.index, ids.length), 0, p.id);
        ids.forEach((v, i) =>
          this.run("UPDATE lists SET position=? WHERE id=?", i, v),
        );
        break;
      }
      case "card.create": {
        const p = z.object({ listId: id, title }).strict().parse(input);
        this.require("lists", p.listId);
        const key = randomUUID(),
          at = stamp();
        this.run(
          "INSERT INTO cards(id,listId,title,description,position,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?)",
          key,
          p.listId,
          p.title,
          EMPTY_DOC,
          this.all("SELECT id FROM cards WHERE listId=?", p.listId).length,
          at,
          at,
        );
        this.event(key, "Карточка создана");
        break;
      }
      case "card.update": {
        const p = z
          .object({
            id,
            title: title.optional(),
            description: description.optional(),
            done: bool.optional(),
            archived: bool.optional(),
            due: date.optional(),
            isTemplate: bool.optional(),
          })
          .strict()
          .parse(input);
        const before = this.require("cards", p.id);
        this.patch("cards", { ...p, updatedAt: stamp() });
        if (p.done !== undefined && Number(p.done) !== before.done)
          this.event(
            p.id,
            p.done
              ? "Задача отмечена выполненной"
              : "Задача возвращена в работу",
          );
        if (p.archived !== undefined && Number(p.archived) !== before.archived)
          this.event(
            p.id,
            p.archived
              ? "Карточка отправлена в архив"
              : "Карточка восстановлена",
          );
        if (p.title && p.title !== before.title) {
          const recent = this.get(
            "SELECT message,createdAt FROM activity WHERE cardId=? ORDER BY createdAt DESC LIMIT 1",
            p.id,
          );
          if (
            !recent ||
            recent.message !== "Название изменено" ||
            Date.now() - Date.parse(recent.createdAt) > 60000
          )
            this.event(p.id, "Название изменено");
        }
        if (p.due !== undefined && p.due !== before.due)
          this.event(p.id, p.due ? "Установлен срок: " + p.due : "Срок убран");
        break;
      }
      case "card.move": {
        const p = z
            .object({ id, listId: id, index: z.number().int().nonnegative() })
            .strict()
            .parse(input),
          card = this.require("cards", p.id),
          list = this.require("lists", p.listId),
          source = this.require("lists", card.listId);
        const ids = this.all(
          "SELECT id FROM cards WHERE listId=? AND archived=0 AND isTemplate=0 AND id<>? ORDER BY position",
          p.listId,
          p.id,
        ).map((r) => r.id);
        ids.splice(Math.min(p.index, ids.length), 0, p.id);
        this.run(
          "UPDATE cards SET listId=?,updatedAt=? WHERE id=?",
          p.listId,
          stamp(),
          p.id,
        );
        ids.forEach((key, i) =>
          this.run("UPDATE cards SET position=? WHERE id=?", i, key),
        );
        if (source.boardId !== list.boardId)
          this.run("DELETE FROM card_labels WHERE cardId=?", p.id);
        if (source.id !== list.id)
          this.event(p.id, "Перемещено в «" + list.title + "»");
        break;
      }
      case "card.copy": {
        const p = z
            .object({ id, listId: id, asTemplate: bool.default(false) })
            .strict()
            .parse(input),
          source = this.require("cards", p.id),
          target = this.require("lists", p.listId),
          origin = this.require("lists", source.listId),
          key = randomUUID(),
          at = stamp();
        this.run(
          "INSERT INTO cards(id,listId,title,description,position,isTemplate,createdAt,updatedAt) VALUES(?,?,?,?,?,?,?,?)",
          key,
          p.listId,
          source.title,
          source.description,
          this.all("SELECT id FROM cards WHERE listId=?", p.listId).length,
          Number(p.asTemplate),
          at,
          at,
        );
        for (const c of this.all(
          "SELECT * FROM checklists WHERE cardId=?",
          p.id,
        )) {
          const ck = randomUUID();
          this.run(
            "INSERT INTO checklists VALUES(?,?,?,?)",
            ck,
            key,
            c.title,
            c.position,
          );
          for (const item of this.all(
            "SELECT * FROM items WHERE checklistId=?",
            c.id,
          ))
            this.run(
              "INSERT INTO items VALUES(?,?,?,?,?)",
              randomUUID(),
              ck,
              item.title,
              0,
              item.position,
            );
        }
        const attachmentMap = new Map<string, string>();
        for (const a of this.all(
          "SELECT * FROM attachments WHERE cardId=?",
          p.id,
        )) {
          const aid = randomUUID();
          attachmentMap.set(a.id, aid);
          this.run(
            "INSERT INTO attachments VALUES(?,?,?,?,?)",
            aid,
            key,
            a.blobHash,
            a.name,
            at,
          );
        }
        if (source.coverId && attachmentMap.has(source.coverId))
          this.run(
            "UPDATE cards SET coverId=? WHERE id=?",
            attachmentMap.get(source.coverId)!,
            key,
          );
        if (target.boardId === origin.boardId)
          for (const l of this.all(
            "SELECT * FROM card_labels WHERE cardId=?",
            p.id,
          ))
            this.run("INSERT INTO card_labels VALUES(?,?)", key, l.labelId);
        this.event(
          key,
          p.asTemplate
            ? "Создан шаблон"
            : "Создано из карточки «" + source.title + "»",
        );
        break;
      }
      case "card.delete": {
        const p = z.object({ id }).strict().parse(input);
        const c = this.require("cards", p.id);
        if (!c.archived) throw new Error("Сначала отправьте карточку в архив.");
        this.run("DELETE FROM cards WHERE id=?", p.id);
        break;
      }
      case "checklist.create": {
        const p = z.object({ cardId: id, title }).strict().parse(input);
        this.require("cards", p.cardId);
        this.run(
          "INSERT INTO checklists VALUES(?,?,?,?)",
          randomUUID(),
          p.cardId,
          p.title,
          this.all("SELECT id FROM checklists WHERE cardId=?", p.cardId).length,
        );
        this.event(p.cardId, "Добавлен чек-лист «" + p.title + "»");
        break;
      }
      case "checklist.update": {
        const p = z.object({ id, title }).strict().parse(input);
        this.require("checklists", p.id);
        this.patch("checklists", p);
        break;
      }
      case "checklist.delete": {
        const p = z.object({ id }).strict().parse(input),
          c = this.require("checklists", p.id);
        this.run("DELETE FROM checklists WHERE id=?", p.id);
        this.event(c.cardId, "Удалён чек-лист «" + c.title + "»");
        break;
      }
      case "item.create": {
        const p = z
          .object({
            checklistId: id,
            title: z.string().trim().min(1).max(2000),
          })
          .strict()
          .parse(input);
        this.require("checklists", p.checklistId);
        this.run(
          "INSERT INTO items VALUES(?,?,?,?,?)",
          randomUUID(),
          p.checklistId,
          p.title,
          0,
          this.all("SELECT id FROM items WHERE checklistId=?", p.checklistId)
            .length,
        );
        break;
      }
      case "item.update": {
        const p = z
          .object({
            id,
            title: z.string().trim().min(1).max(2000).optional(),
            done: bool.optional(),
          })
          .strict()
          .parse(input);
        this.require("items", p.id);
        this.patch("items", p);
        break;
      }
      case "item.move": {
        const p = z
            .object({ id, index: z.number().int().nonnegative() })
            .strict()
            .parse(input),
          item = this.require("items", p.id),
          ids = this.all(
            "SELECT id FROM items WHERE checklistId=? AND id<>? ORDER BY position",
            item.checklistId,
            p.id,
          ).map((r) => r.id);
        ids.splice(Math.min(p.index, ids.length), 0, p.id);
        ids.forEach((key, i) =>
          this.run("UPDATE items SET position=? WHERE id=?", i, key),
        );
        break;
      }
      case "item.delete": {
        const p = z.object({ id }).strict().parse(input);
        this.run("DELETE FROM items WHERE id=?", p.id);
        break;
      }
      case "label.create": {
        const p = z
          .object({ boardId: id, title, color: z.enum(LABEL_COLORS) })
          .strict()
          .parse(input);
        this.require("boards", p.boardId);
        this.run(
          "INSERT INTO labels VALUES(?,?,?,?)",
          randomUUID(),
          p.boardId,
          p.title,
          p.color,
        );
        break;
      }
      case "label.delete": {
        const p = z.object({ id }).strict().parse(input);
        this.run("DELETE FROM labels WHERE id=?", p.id);
        break;
      }
      case "card.label": {
        const p = z
            .object({ cardId: id, labelId: id, enabled: bool })
            .strict()
            .parse(input),
          c = this.require("cards", p.cardId),
          l = this.require("labels", p.labelId),
          list = this.require("lists", c.listId);
        if (l.boardId !== list.boardId)
          throw new Error("Метка принадлежит другой доске.");
        if (p.enabled)
          this.run(
            "INSERT OR IGNORE INTO card_labels VALUES(?,?)",
            p.cardId,
            p.labelId,
          );
        else
          this.run(
            "DELETE FROM card_labels WHERE cardId=? AND labelId=?",
            p.cardId,
            p.labelId,
          );
        break;
      }
      case "comment.add": {
        const p = z
          .object({ cardId: id, text: z.string().trim().min(1).max(100000) })
          .strict()
          .parse(input);
        this.require("cards", p.cardId);
        this.run(
          "INSERT INTO comments VALUES(?,?,?,?)",
          randomUUID(),
          p.cardId,
          p.text,
          stamp(),
        );
        break;
      }
      case "comment.delete": {
        const p = z.object({ id }).strict().parse(input);
        this.run("DELETE FROM comments WHERE id=?", p.id);
        break;
      }
      case "attachment.remove": {
        const p = z.object({ id }).strict().parse(input),
          a = this.require("attachments", p.id);
        this.run("UPDATE cards SET coverId=NULL WHERE coverId=?", p.id);
        this.run("DELETE FROM attachments WHERE id=?", p.id);
        this.event(a.cardId, "Удалено вложение «" + a.name + "»");
        break;
      }
      case "attachment.cover": {
        const p = z
          .object({ cardId: id, attachmentId: id.nullable() })
          .strict()
          .parse(input);
        this.require("cards", p.cardId);
        if (p.attachmentId) {
          const a = this.require("attachments", p.attachmentId),
            b = this.get("SELECT * FROM blobs WHERE hash=?", a.blobHash)!;
          if (a.cardId !== p.cardId || !b.mime.startsWith("image/"))
            throw new Error("Это изображение не принадлежит карточке.");
        }
        this.run(
          "UPDATE cards SET coverId=? WHERE id=?",
          p.attachmentId,
          p.cardId,
        );
        break;
      }
      case "settings.update": {
        const p = z
          .object({
            showWelcome: bool.optional(),
            language: z.enum(["ru", "en"]).optional(),
            lastBoardId: id.nullable().optional(),
          })
          .strict()
          .parse(input);
        if (p.lastBoardId) this.require("boards", p.lastBoardId);
        for (const [k, v] of Object.entries(p))
          this.run(
            "INSERT OR REPLACE INTO settings VALUES(?,?)",
            k,
            JSON.stringify(v),
          );
        break;
      }
      default:
        throw new Error("Неизвестная операция");
    }
  }
  private patch(table: string, p: Row) {
    const { id: key, ...fields } = p;
    const entries = Object.entries(fields);
    if (!entries.length) return;
    this.run(
      `UPDATE ${table} SET ${entries.map(([k]) => k + "=?").join(",")} WHERE id=?`,
      ...entries.map(([, v]) => (typeof v === "boolean" ? Number(v) : v)),
      key,
    );
  }
  addAttachment(
    cardId: string,
    hash: string,
    name: string,
    size: number,
    mime: string,
    hasPreview: boolean,
  ) {
    id.parse(cardId);
    this.require("cards", cardId);
    if (
      this.get(
        "SELECT id FROM attachments WHERE cardId=? AND blobHash=?",
        cardId,
        hash,
      )
    )
      return;
    this.transaction(() => {
      this.run(
        "INSERT OR IGNORE INTO blobs VALUES(?,?,?,?)",
        hash,
        size,
        mime,
        Number(hasPreview),
      );
      const aid = randomUUID();
      this.run(
        "INSERT INTO attachments VALUES(?,?,?,?,?)",
        aid,
        cardId,
        hash,
        name,
        stamp(),
      );
      const card = this.require("cards", cardId);
      if (!card.coverId && mime.startsWith("image/"))
        this.run("UPDATE cards SET coverId=? WHERE id=?", aid, cardId);
      this.event(cardId, "Добавлено вложение «" + name + "»");
    });
  }
  unusedBlobs() {
    return this.all(
      "SELECT b.* FROM blobs b WHERE NOT EXISTS(SELECT 1 FROM attachments a WHERE a.blobHash=b.hash)",
    );
  }
}
