import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { randomUUID } from "node:crypto";
import type {
  WorldCommand,
  WorldSnapshot,
  IdeaAttachment,
  IdeaLink,
  IdeaNode,
  IdeaSpace,
} from "../contracts";
import type { WorldsRepository, ImportedFile } from "../application/ports";
import { linkedDocument } from "../../../platform/links/document";
import { z } from "zod";
type SpaceRow = Omit<
  IdeaSpace,
  "favorite" | "archived" | "viewport" | "camera"
> & {
  favorite: number;
  archived: number;
  viewport: string;
  camera: string | null;
};
type NodeRow = Omit<IdeaNode, "position"> & { x: number; y: number; z: number };
type AttachmentRow = Omit<IdeaAttachment, "hasPreview"> & {
  hasPreview: number;
};
function rows<T>(db: DatabaseSync, sql: string, ...args: SQLInputValue[]): T[] {
  return db.prepare(sql).all(...args) as unknown as T[];
}
function nodeFromRow({ x, y, z, ...n }: NodeRow): IdeaNode {
  return { ...n, position: { x, y, z } };
}
export class SqliteWorldsRepository implements WorldsRepository {
  constructor(private readonly db: DatabaseSync) {
    const version = Number(
      db.prepare("PRAGMA user_version").get()?.user_version,
    );
    if (version === 1) {
      db.exec(`BEGIN IMMEDIATE;
CREATE TABLE c_spaces(id TEXT PRIMARY KEY,title TEXT NOT NULL,favorite INTEGER NOT NULL DEFAULT 0,archived INTEGER NOT NULL DEFAULT 0,rootId TEXT NOT NULL UNIQUE,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL,viewport TEXT NOT NULL,camera TEXT,mode TEXT NOT NULL DEFAULT 'space');
CREATE TABLE c_nodes(id TEXT PRIMARY KEY,spaceId TEXT NOT NULL REFERENCES c_spaces(id) ON DELETE CASCADE,parentId TEXT REFERENCES c_nodes(id) ON DELETE CASCADE,title TEXT NOT NULL,document TEXT NOT NULL,color TEXT NOT NULL,x REAL NOT NULL,y REAL NOT NULL,z REAL NOT NULL,coverId TEXT,createdAt TEXT NOT NULL,updatedAt TEXT NOT NULL);
CREATE TABLE c_links(id TEXT PRIMARY KEY,spaceId TEXT NOT NULL REFERENCES c_spaces(id) ON DELETE CASCADE,sourceId TEXT NOT NULL REFERENCES c_nodes(id) ON DELETE CASCADE,targetId TEXT NOT NULL REFERENCES c_nodes(id) ON DELETE CASCADE,label TEXT NOT NULL DEFAULT '',UNIQUE(sourceId,targetId));
CREATE TABLE c_attachments(id TEXT PRIMARY KEY,nodeId TEXT NOT NULL REFERENCES c_nodes(id) ON DELETE CASCADE,blobHash TEXT NOT NULL REFERENCES blobs(hash),name TEXT NOT NULL,createdAt TEXT NOT NULL,UNIQUE(nodeId,blobHash));
CREATE TABLE c_state(key TEXT PRIMARY KEY,value TEXT NOT NULL);
CREATE INDEX c_nodes_space ON c_nodes(spaceId);CREATE INDEX c_nodes_parent ON c_nodes(parentId);CREATE INDEX c_attachments_node ON c_attachments(nodeId);
PRAGMA user_version=2;COMMIT;`);
    } else if (version < 2)
      throw new Error("Резервная копия повреждена или имеет другую версию.");
  }
  transaction<T>(operation: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      this.db.exec("COMMIT");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
  snapshot(): WorldSnapshot {
    return {
      spaces: rows<SpaceRow>(
        this.db,
        "SELECT * FROM c_spaces ORDER BY createdAt",
      ).map((s) => ({
        ...s,
        favorite: !!s.favorite,
        archived: !!s.archived,
        viewport: JSON.parse(s.viewport),
        camera: s.camera ? JSON.parse(s.camera) : null,
      })),
      nodes: rows<NodeRow>(
        this.db,
        "SELECT * FROM c_nodes ORDER BY createdAt",
      ).map(nodeFromRow),
      links: rows<IdeaLink>(this.db, "SELECT * FROM c_links"),
      attachments: rows<AttachmentRow>(
        this.db,
        "SELECT a.id,a.nodeId,a.blobHash AS hash,a.name,a.createdAt,b.size,b.mime,b.hasPreview FROM c_attachments a JOIN blobs b ON b.hash=a.blobHash ORDER BY a.createdAt",
      ).map((a) => ({ ...a, hasPreview: !!a.hasPreview })),
      lastSpaceId:
        rows<{ value: string }>(
          this.db,
          "SELECT value FROM c_state WHERE key='lastSpaceId'",
        )[0]?.value || null,
    };
  }
  getSpace(id: string) {
    const space = this.snapshot().spaces.find((s) => s.id === id);
    if (!space) throw new Error("Мир не найден.");
    return space;
  }
  getNode(id: string) {
    const row = rows<NodeRow>(
      this.db,
      "SELECT * FROM c_nodes WHERE id=?",
      id,
    )[0];
    if (!row) throw new Error("Узел не найден.");
    return nodeFromRow(row);
  }
  getAttachment(id: string) {
    const a = this.snapshot().attachments.find((a) => a.id === id);
    if (!a) throw new Error("Вложение не найдено.");
    return a;
  }
  private run(sql: string, ...args: SQLInputValue[]) {
    this.db.prepare(sql).run(...args);
  }
  private patch(
    table: string,
    id: string,
    values: Record<string, SQLInputValue | undefined>,
  ) {
    const entries = Object.entries(values).filter(
      (e): e is [string, SQLInputValue] => e[1] !== undefined,
    );
    if (entries.length)
      this.run(
        `UPDATE ${table} SET ${entries.map(([k]) => k + "=?").join(",")} WHERE id=?`,
        ...entries.map(([, v]) => v),
        id,
      );
  }
  insertSpace(s: IdeaSpace, root: IdeaNode) {
    this.run(
      "INSERT INTO c_spaces VALUES(?,?,?,?,?,?,?,?,?,?)",
      s.id,
      s.title,
      Number(s.favorite),
      Number(s.archived),
      s.rootId,
      s.createdAt,
      s.updatedAt,
      JSON.stringify(s.viewport),
      null,
      s.mode,
    );
    this.insertNode(root);
    this.apply({ type: "space.select", id: s.id });
  }
  insertNode(n: IdeaNode) {
    this.run(
      "INSERT INTO c_nodes VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
      n.id,
      n.spaceId,
      n.parentId,
      n.title,
      n.document,
      n.color,
      n.position.x,
      n.position.y,
      n.position.z,
      n.coverId,
      n.createdAt,
      n.updatedAt,
    );
  }
  deleteNodes(ids: ReadonlySet<string>) {
    for (const id of ids) this.run("DELETE FROM c_nodes WHERE id=?", id);
  }
  deleteSpaces(ids: readonly string[]) {
    for (const id of ids) this.run("DELETE FROM c_spaces WHERE id=?", id);
    this.run(
      "DELETE FROM c_state WHERE key='lastSpaceId' AND value NOT IN (SELECT id FROM c_spaces)",
    );
  }
  apply(c: WorldCommand) {
    const now = new Date().toISOString();
    switch (c.type) {
      case "space.update":
        this.getSpace(c.id);
        this.patch("c_spaces", c.id, {
          title: c.title,
          favorite: c.favorite === undefined ? undefined : Number(c.favorite),
          archived: c.archived === undefined ? undefined : Number(c.archived),
          updatedAt: now,
        });
        break;
      case "space.select":
        this.getSpace(c.id);
        this.run(
          "INSERT OR REPLACE INTO c_state VALUES('lastSpaceId',?)",
          c.id,
        );
        break;
      case "space.view":
        this.getSpace(c.id);
        this.patch("c_spaces", c.id, {
          viewport: c.viewport ? JSON.stringify(c.viewport) : undefined,
          camera: c.camera ? JSON.stringify(c.camera) : undefined,
          mode: c.mode,
        });
        break;
      case "node.update":
        this.getNode(c.id);
        this.patch("c_nodes", c.id, {
          title: c.title,
          document: c.document,
          color: c.color,
          updatedAt: now,
        });
        break;
      case "node.move":
        this.getNode(c.id);
        this.patch("c_nodes", c.id, { ...c.position, updatedAt: now });
        break;
      case "nodes.move":
        for (const p of c.positions)
          this.patch("c_nodes", p.id, { ...p.position, updatedAt: now });
        break;
      case "node.reparent":
        this.getNode(c.id);
        this.patch("c_nodes", c.id, { parentId: c.parentId, updatedAt: now });
        break;
      case "link.create": {
        const source = this.getNode(c.sourceId);
        this.run(
          "INSERT INTO c_links VALUES(?,?,?,?,?)",
          randomUUID(),
          source.spaceId,
          c.sourceId,
          c.targetId,
          c.label || "",
        );
        break;
      }
      case "link.delete":
        this.run("DELETE FROM c_links WHERE id=?", c.id);
        break;
      case "attachment.remove": {
        const a = this.getAttachment(c.id);
        this.run("UPDATE c_nodes SET coverId=NULL WHERE coverId=?", c.id);
        this.run("DELETE FROM c_attachments WHERE id=?", a.id);
        break;
      }
      case "attachment.cover":
        this.getNode(c.nodeId);
        if (c.attachmentId) {
          const a = this.getAttachment(c.attachmentId);
          if (a.nodeId !== c.nodeId || !a.mime.startsWith("image/"))
            throw new Error("Это изображение не принадлежит узлу.");
        }
        this.run(
          "UPDATE c_nodes SET coverId=? WHERE id=?",
          c.attachmentId,
          c.nodeId,
        );
        break;
      default:
        throw new Error("Неизвестная операция");
    }
  }
  addAttachment(nodeId: string, file: ImportedFile) {
    this.getNode(nodeId);
    if (
      rows(
        this.db,
        "SELECT id FROM c_attachments WHERE nodeId=? AND blobHash=?",
        nodeId,
        file.hash,
      ).length
    )
      return;
    this.run(
      "INSERT OR IGNORE INTO blobs(hash,size,mime,hasPreview) VALUES(?,?,?,?)",
      file.hash,
      file.size,
      file.mime,
      Number(file.hasPreview),
    );
    const id = randomUUID();
    this.run(
      "INSERT INTO c_attachments VALUES(?,?,?,?,?)",
      id,
      nodeId,
      file.hash,
      file.name,
      new Date().toISOString(),
    );
    if (file.mime.startsWith("image/") && !this.getNode(nodeId).coverId)
      this.run("UPDATE c_nodes SET coverId=? WHERE id=?", id, nodeId);
  }
}
export function worldReferences(db: DatabaseSync): string[] {
  const v = Number(db.prepare("PRAGMA user_version").get()?.user_version);
  return v < 2
    ? []
    : rows<{ hash: string }>(
        db,
        "SELECT DISTINCT blobHash AS hash FROM c_attachments",
      ).map((r) => r.hash);
}
export function validateWorldBackup(db: DatabaseSync) {
  const version = Number(db.prepare("PRAGMA user_version").get()?.user_version);
  if (version < 2) return;
  for (const table of [
    "c_spaces",
    "c_nodes",
    "c_links",
    "c_attachments",
    "c_state",
  ])
    db.prepare("SELECT * FROM " + table + " LIMIT 1").all();
  const nodes = rows<NodeRow>(db, "SELECT * FROM c_nodes"),
    nodeMap = new Map(nodes.map((n) => [n.id, n])),
    spaces = rows<SpaceRow>(db, "SELECT * FROM c_spaces"),
    spaceMap = new Map(spaces.map((s) => [s.id, s]));
  const coordinate = z.number().finite().min(-1_000_000).max(1_000_000),
    triple = z.tuple([coordinate, coordinate, coordinate]);
  const viewportSchema = z
    .object({ x: coordinate, y: coordinate, zoom: z.number().min(0.08).max(4) })
    .strict();
  const cameraSchema = z.object({ position: triple, target: triple }).strict();
  for (const s of spaces) {
    const root = nodeMap.get(s.rootId);
    if (
      !root ||
      root.spaceId !== s.id ||
      root.parentId !== null ||
      !["map", "space", "document"].includes(s.mode) ||
      !z.string().trim().min(1).max(200).safeParse(s.title).success ||
      !viewportSchema.safeParse(JSON.parse(s.viewport)).success ||
      (s.camera !== null &&
        !cameraSchema.safeParse(JSON.parse(s.camera)).success)
    )
      throw new Error("Повреждена структура мира.");
  }
  for (const n of nodes) {
    if (
      !linkedDocument.safeParse(n.document).success ||
      ![n.x, n.y, n.z].every((v) => coordinate.safeParse(v).success) ||
      !["violet", "blue", "mint", "amber", "rose"].includes(n.color) ||
      !z.string().trim().min(1).max(200).safeParse(n.title).success ||
      !spaceMap.has(n.spaceId) ||
      (n.parentId === null && spaceMap.get(n.spaceId)?.rootId !== n.id)
    )
      throw new Error("Повреждено содержимое узла.");
    const seen = new Set([n.id]);
    let parent = n.parentId;
    while (parent) {
      const p = nodeMap.get(parent);
      if (!p || p.spaceId !== n.spaceId || seen.has(p.id))
        throw new Error("Повреждена структура мира.");
      seen.add(p.id);
      parent = p.parentId;
    }
  }
  for (const l of rows<IdeaLink>(db, "SELECT * FROM c_links"))
    if (
      nodeMap.get(l.sourceId)?.spaceId !== l.spaceId ||
      nodeMap.get(l.targetId)?.spaceId !== l.spaceId
    )
      throw new Error("Повреждена структура мира.");
  const attachments = new Map(
    rows<{ id: string; nodeId: string; mime: string }>(
      db,
      "SELECT a.id,a.nodeId,b.mime FROM c_attachments a JOIN blobs b ON b.hash=a.blobHash",
    ).map((a) => [a.id, a]),
  );
  for (const n of nodes)
    if (
      n.coverId &&
      (attachments.get(n.coverId)?.nodeId !== n.id ||
        !attachments.get(n.coverId)?.mime.startsWith("image/"))
    )
      throw new Error("Повреждено содержимое узла.");
}
