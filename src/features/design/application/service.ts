// Design use cases: validates every command and runs it in one transaction;
// creating, saving and importing store the .fig file first, then record it.
import { z } from "zod";
import type { DesignCommand, DesignSnapshot } from "../contracts";
import type { DesignFilesPort, DesignRepository } from "./ports";
import { designState, titleFromFileName, topPosition } from "../domain/rules";

const id = z.string().uuid(),
  title = z.string().trim().min(1, "Название не может быть пустым").max(200);
const schema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("document.rename"), id, title }).strict(),
  z
    .object({ type: z.literal("document.archive"), id, archived: z.boolean() })
    .strict(),
  z.object({ type: z.literal("document.trash"), id }).strict(),
  z.object({ type: z.literal("document.restore"), id }).strict(),
  z.object({ type: z.literal("document.delete"), id }).strict(),
  z.object({ type: z.literal("trash.empty") }).strict(),
]);
/** The editor's files are at most this large (shared storage limit). */
const MAX_BYTES = 100 * 1024 * 1024;

export class DesignService {
  constructor(
    private readonly repository: DesignRepository,
    private readonly files: DesignFilesPort,
    private readonly now: () => string,
  ) {}
  load(): DesignSnapshot {
    return this.repository.snapshot();
  }
  execute(input: unknown): DesignSnapshot {
    const c = schema.parse(input) as DesignCommand,
      r = this.repository,
      at = this.now();
    r.transaction(() => {
      switch (c.type) {
        case "document.rename":
          this.editable(c.id);
          r.update(c.id, { title: c.title, updatedAt: at });
          return;
        case "document.archive": {
          const d = this.editable(c.id);
          if (Boolean(d.archivedAt) === c.archived) return;
          r.update(c.id, {
            archivedAt: c.archived ? at : null,
            position: topPosition(r.snapshot().documents),
          });
          return;
        }
        case "document.trash":
          if (r.get(c.id).trashedAt) throw new Error("Макет уже в корзине.");
          r.update(c.id, { trashedAt: at });
          return;
        case "document.restore":
          if (!r.get(c.id).trashedAt) throw new Error("Макет не в корзине.");
          r.update(c.id, {
            trashedAt: null,
            position: topPosition(r.snapshot().documents),
          });
          return;
        case "document.delete":
          if (!r.get(c.id).trashedAt)
            throw new Error("Окончательно удалить можно только из корзины.");
          r.delete([c.id]);
          return;
        case "trash.empty":
          r.delete(
            r
              .snapshot()
              .documents.filter((d) => d.trashedAt)
              .map((d) => d.id),
          );
          return;
      }
    });
    return this.load();
  }
  /** A new empty design (the bundled blank .fig). */
  async create(documentId: unknown, documentTitle: unknown) {
    const docId = id.parse(documentId),
      name = title.parse(documentTitle);
    if (this.repository.snapshot().documents.some((d) => d.id === docId))
      throw new Error("Макет с таким идентификатором уже есть.");
    const file = await this.files.blank();
    this.insert(docId, name, file);
    return this.load();
  }
  /** The document's current .fig file. */
  async file(documentId: unknown) {
    const d = this.repository.get(id.parse(documentId));
    return this.files.read(d.fileHash);
  }
  /** Keeps a new version of the file from the editor. */
  async save(documentId: unknown, bytes: unknown) {
    const docId = id.parse(documentId);
    if (!(bytes instanceof Uint8Array) || !bytes.length)
      throw new Error("Редактор передал пустой файл.");
    if (bytes.length > MAX_BYTES)
      throw new Error("Макет больше 100 МБ, его не сохранить.");
    const d = this.editable(docId);
    const file = await this.files.store(bytes, d.title + ".fig");
    this.repository.transaction(() =>
      this.repository.setFile(docId, file, this.now()),
    );
    return this.load();
  }
  /** Imports .fig files from disk as new designs. */
  async importFiles(paths: readonly string[], newId: () => string) {
    if (paths.length > 30)
      throw new Error("Импортируйте не больше 30 файлов за раз.");
    for (const path of paths) {
      const file = await this.files.ingest(path);
      this.insert(newId(), titleFromFileName(file.name), file);
    }
    return this.load();
  }
  async exportTo(documentId: unknown, destination: string) {
    const d = this.repository.get(id.parse(documentId));
    await this.files.copyTo(d.fileHash, destination);
  }
  private insert(
    docId: string,
    name: string,
    file: Parameters<DesignRepository["insert"]>[1],
  ) {
    const at = this.now();
    this.repository.transaction(() =>
      this.repository.insert(
        {
          id: docId,
          title: name,
          fileHash: file.hash,
          size: file.size,
          position: topPosition(
            this.repository
              .snapshot()
              .documents.filter((d) => designState(d) === "active"),
          ),
          archivedAt: null,
          trashedAt: null,
          createdAt: at,
          updatedAt: at,
        },
        file,
      ),
    );
  }
  /** A document that may change: anything not in the trash. */
  private editable(docId: string) {
    const d = this.repository.get(docId);
    if (d.trashedAt)
      throw new Error("Макет в корзине. Сначала восстановите его.");
    return d;
  }
}
