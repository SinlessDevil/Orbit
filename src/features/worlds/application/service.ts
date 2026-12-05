import { z } from "zod";
import type {
  WorldCommand,
  WorldSnapshot,
  IdeaNode,
  IdeaSpace,
} from "../contracts";
import type { WorldsRepository, FileStoragePort } from "./ports";
import { assertParent, childPosition, descendantIds } from "../domain/rules";
import { EMPTY_RICH_DOCUMENT } from "../../../platform/text/document";
import { linkedDocument } from "../../../platform/links/document";
const id = z.string().uuid(),
  title = z.string().trim().min(1, "Название не может быть пустым").max(200),
  coordinate = z.number().finite().min(-1_000_000).max(1_000_000);
const position = z
  .object({ x: coordinate, y: coordinate, z: coordinate })
  .strict();
const schemas = z.discriminatedUnion("type", [
  z.object({ type: z.literal("space.create"), title }).strict(),
  z.object({ type: z.literal("archive.purge") }).strict(),
  z.object({ type: z.literal("data.clear") }).strict(),
  z
    .object({
      type: z.literal("space.update"),
      id,
      title: title.optional(),
      favorite: z.boolean().optional(),
      archived: z.boolean().optional(),
    })
    .strict(),
  z.object({ type: z.literal("space.select"), id }).strict(),
  z
    .object({
      type: z.literal("space.view"),
      id,
      viewport: z
        .object({
          x: coordinate,
          y: coordinate,
          zoom: z.number().min(0.08).max(4),
        })
        .strict()
        .optional(),
      camera: z
        .object({
          position: z.tuple([coordinate, coordinate, coordinate]),
          target: z.tuple([coordinate, coordinate, coordinate]),
        })
        .strict()
        .optional(),
      mode: z.enum(["map", "space", "document"]).optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("node.create"),
      spaceId: id,
      parentId: id,
      title,
      position: position.optional(),
    })
    .strict(),
  z
    .object({
      type: z.literal("node.update"),
      id,
      title: title.optional(),
      document: linkedDocument.optional(),
      color: z.enum(["violet", "blue", "mint", "amber", "rose"]).optional(),
    })
    .strict(),
  z.object({ type: z.literal("node.move"), id, position }).strict(),
  z
    .object({
      type: z.literal("nodes.move"),
      spaceId: id,
      positions: z.array(z.object({ id, position }).strict()).min(1).max(5000),
    })
    .strict(),
  z.object({ type: z.literal("node.reparent"), id, parentId: id }).strict(),
  z.object({ type: z.literal("node.delete"), id }).strict(),
  z
    .object({
      type: z.literal("link.create"),
      sourceId: id,
      targetId: id,
      label: z.string().trim().max(120).optional(),
    })
    .strict(),
  z.object({ type: z.literal("link.delete"), id }).strict(),
  z.object({ type: z.literal("attachment.remove"), id }).strict(),
  z
    .object({
      type: z.literal("attachment.cover"),
      nodeId: id,
      attachmentId: id.nullable(),
    })
    .strict(),
]);
export class WorldsService {
  constructor(
    private readonly repository: WorldsRepository,
    private readonly files: FileStoragePort,
    private readonly createId: () => string,
    private readonly now: () => string,
  ) {}
  load() {
    return this.repository.snapshot();
  }
  execute(input: unknown): WorldSnapshot {
    const c = schemas.parse(input) as WorldCommand;
    this.repository.transaction(() => this.apply(c));
    return this.load();
  }
  /**
   * Several commands as one transaction (an agent's plan): all or none.
   * `run` applies one command and returns the ids it minted (a new world:
   * its id, then its main star's); `read` sees the state so far.
   */
  batch<T>(
    work: (run: (input: unknown) => string[], read: () => WorldSnapshot) => T,
  ): T {
    return this.repository.transaction(() =>
      work(
        (input) => {
          const minted: string[] = [];
          this.minted = minted;
          try {
            this.apply(schemas.parse(input) as WorldCommand);
          } finally {
            this.minted = null;
          }
          return minted;
        },
        () => this.repository.snapshot(),
      ),
    );
  }
  private minted: string[] | null = null;
  private newId() {
    const id = this.createId();
    this.minted?.push(id);
    return id;
  }
  private apply(c: WorldCommand) {
    {
      const state = this.repository.snapshot();
      if (c.type === "archive.purge" || c.type === "data.clear") {
        this.repository.deleteSpaces(
          state.spaces
            .filter((s) => c.type === "data.clear" || s.archived)
            .map((s) => s.id),
        );
        return;
      }
      if (c.type === "space.create") {
        const at = this.now(),
          spaceId = this.newId(),
          rootId = this.newId();
        const space: IdeaSpace = {
          id: spaceId,
          title: c.title,
          favorite: false,
          archived: false,
          rootId,
          createdAt: at,
          updatedAt: at,
          viewport: { x: 0, y: 0, zoom: 1 },
          camera: null,
          mode: "space",
        };
        const root: IdeaNode = {
          id: rootId,
          spaceId,
          parentId: null,
          title: c.title,
          document: EMPTY_RICH_DOCUMENT,
          color: "amber",
          position: { x: 0, y: 0, z: 0 },
          coverId: null,
          createdAt: at,
          updatedAt: at,
        };
        this.repository.insertSpace(space, root);
        return;
      }
      if (c.type === "node.create") {
        const space = this.repository.getSpace(c.spaceId),
          parent = this.repository.getNode(c.parentId);
        if (parent.spaceId !== space.id)
          throw new Error("Узлы должны принадлежать одному миру.");
        const at = this.now();
        this.repository.insertNode({
          id: this.newId(),
          spaceId: space.id,
          parentId: parent.id,
          title: c.title,
          document: EMPTY_RICH_DOCUMENT,
          color: parent.parentId ? parent.color : "violet",
          position:
            c.position ||
            childPosition(
              state.nodes.filter((n) => n.spaceId === space.id),
              parent,
            ),
          coverId: null,
          createdAt: at,
          updatedAt: at,
        });
        return;
      }
      if (c.type === "node.delete") {
        const n = this.repository.getNode(c.id);
        if (!n.parentId) throw new Error("Главную звезду нельзя удалить.");
        this.repository.deleteNodes(descendantIds(state.nodes, n.id));
        return;
      }
      if (c.type === "nodes.move") {
        this.repository.getSpace(c.spaceId);
        const seen = new Set<string>();
        for (const p of c.positions) {
          if (seen.has(p.id)) throw new Error("Узел указан дважды.");
          seen.add(p.id);
          if (this.repository.getNode(p.id).spaceId !== c.spaceId)
            throw new Error("Узлы должны принадлежать одному миру.");
        }
      }
      if (c.type === "node.reparent")
        assertParent(
          state.nodes,
          this.repository.getNode(c.id),
          this.repository.getNode(c.parentId),
        );
      if (c.type === "link.create") {
        const a = this.repository.getNode(c.sourceId),
          b = this.repository.getNode(c.targetId);
        if (a.id === b.id)
          throw new Error("Нельзя связать узел с самим собой.");
        if (a.spaceId !== b.spaceId)
          throw new Error("Узлы должны принадлежать одному миру.");
        if (
          a.parentId === b.id ||
          b.parentId === a.id ||
          state.links.some(
            (l) =>
              (l.sourceId === a.id && l.targetId === b.id) ||
              (l.sourceId === b.id && l.targetId === a.id),
          )
        )
          return;
      }
      this.repository.apply(c);
    }
  }
  async importFiles(nodeId: string, paths: readonly string[]) {
    id.parse(nodeId);
    this.repository.getNode(nodeId);
    if (paths.length > 30)
      throw new Error("Добавьте не больше 30 файлов за один раз.");
    for (const source of paths) {
      const file = await this.files.ingest(source);
      this.repository.transaction(() =>
        this.repository.addAttachment(nodeId, file),
      );
    }
    return this.load();
  }
  async pasteImage(nodeId: string) {
    id.parse(nodeId);
    this.repository.getNode(nodeId);
    const file = await this.files.pasteImage();
    if (!file) return null;
    this.repository.transaction(() =>
      this.repository.addAttachment(nodeId, file),
    );
    return this.load();
  }
  async openAttachment(attachmentId: string) {
    const a = this.repository.getAttachment(id.parse(attachmentId));
    await this.files.open(a);
  }
}
