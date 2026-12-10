// Resources use cases: read the library into a snapshot, change an item's
// fields, tags and note, add an item from files on this computer, replace its
// preview, save a catalog's instruction, create a catalog. Commands
// name catalogs and items by ids a read of the library found, so no input can
// reach a path outside data/library.
//
// The library is read whole once and then kept: a change reads again only the
// item or catalog it touched, and a whole read happens when asked for
// (refresh) or when an id is not known yet (laid out outside Orbit since).
// Operations run one after another, so a read never overwrites a change.
import { z } from "zod";
import type {
  ResourceCatalog,
  ResourceFile,
  ResourceItem,
  ResourcesCommand,
  ResourcesSnapshot,
} from "../contracts";
import {
  catalogFolder,
  mediaFileName,
  newItemId,
  newManifest,
  starterInstruction,
  updatedManifest,
} from "../domain/manifest";
import { manifestSchema } from "../domain/manifestSchema";
import type { LibraryStore } from "./ports";
import { toCatalog, toSnapshot, withCatalog, withItem } from "./snapshot";

const id = z.string().min(1).max(600);
/** Fields a person or an agent may set on an item. */
const itemFields = {
  name: z.string().trim().min(1).max(200).optional(),
  pack: z.string().max(200).optional(),
  pipeline: z.string().max(40).optional(),
  duration: z.number().min(0).max(3600).nullable().optional(),
  loop: z.boolean().nullable().optional(),
  ui: z.boolean().optional(),
  movesByScript: z.boolean().optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  note: z.string().max(5000).optional(),
};
const sourcePath = z.string().min(1).max(1000);
/** A new item from files on this computer (paths come from main's file
 *  dialog or from an agent, never from the page). */
export const newItemSchema = z.object({
  catalogId: id,
  ...itemFields,
  name: z.string().trim().min(1).max(200),
  assets: sourcePath.optional(),
  preview: sourcePath.optional(),
  poster: sourcePath.optional(),
});
export type NewItem = z.infer<typeof newItemSchema>;
export const mediaSchema = z.object({
  catalogId: id,
  itemId: id,
  role: z.enum(["preview", "poster"]),
  source: sourcePath,
});
export const resourcesCommandSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("catalog.create"), title: z.string().max(200) }),
  z.object({
    type: z.literal("item.update"),
    catalogId: id,
    itemId: id,
    ...itemFields,
  }),
  z.object({
    type: z.literal("instruction.save"),
    catalogId: id,
    text: z.string().max(200_000),
  }),
]);

const mediaError = (role: "preview" | "poster") =>
  role === "preview"
    ? "Превью — картинка, GIF, WebM или MP4."
    : "Кадр для сетки — картинка PNG, JPG или WebP.";

export class ResourcesService {
  private last: ResourcesSnapshot | null = null;
  /** The end of the queue of operations. */
  private tail: Promise<unknown> = Promise.resolve();
  /** A whole read waiting or running; callers arriving meanwhile share it. */
  private reading: Promise<ResourcesSnapshot> | null = null;

  constructor(
    private store: LibraryStore,
    private language: () => "ru" | "en",
  ) {}

  /** Runs `work` after every operation queued before it. */
  private queue<T>(work: () => Promise<T>): Promise<T> {
    const run = this.tail.then(work, work);
    this.tail = run.catch(() => {});
    return run;
  }

  /** A change: queued, and later reads wait for it instead of sharing an
   *  earlier one. */
  private change<T>(work: () => Promise<T>): Promise<T> {
    this.reading = null;
    return this.queue(work);
  }

  /** Reads the whole library (inside a queued operation). */
  private async scan() {
    this.last = toSnapshot(this.store.root(), await this.store.read());
    return this.last;
  }

  /** Reads the whole library again, changes made outside Orbit included. */
  load(): Promise<ResourcesSnapshot> {
    if (this.reading) return this.reading;
    const run = this.queue(() => this.scan());
    this.reading = run;
    const done = () => {
      if (this.reading === run) this.reading = null;
    };
    run.then(done, done);
    return run;
  }

  /** The library as last read and changed since (read when never read). */
  snapshot(): Promise<ResourcesSnapshot> {
    return this.last ? Promise.resolve(this.last) : this.load();
  }

  /**
   * Inside a queued operation: a catalog and, when asked, an item by id. An
   * id the last read does not know is looked for once more in a new read:
   * it may have been laid out since.
   */
  private async find(catalogId: string, itemId?: string) {
    const lookup = (s: ResourcesSnapshot) => {
      const catalog = s.catalogs.find((c) => c.id === catalogId);
      const item =
        itemId === undefined
          ? undefined
          : catalog?.items.find((i) => i.id === itemId);
      return {
        catalog,
        item,
        missing: !catalog || (itemId !== undefined && !item),
      };
    };
    const known = this.last;
    let found = lookup(known ?? (await this.scan()));
    if (found.missing && known) found = lookup(await this.scan());
    if (!found.catalog) throw new Error("Каталог не найден.");
    if (itemId !== undefined && !found.item)
      throw new Error("Ресурс не найден.");
    return { catalog: found.catalog, item: found.item };
  }

  /** The files of one item (the window lists items without them). */
  files(catalogId: unknown, itemId: unknown): Promise<ResourceFile[]> {
    const c = id.parse(catalogId),
      i = id.parse(itemId);
    return this.queue(async () => (await this.findItem(c, i)).item.files);
  }

  private async findCatalog(catalogId: string): Promise<ResourceCatalog> {
    return (await this.find(catalogId)).catalog;
  }

  private async findItem(catalogId: string, itemId: string) {
    const { catalog, item } = await this.find(catalogId, itemId);
    return { catalog, item: item as ResourceItem };
  }

  /** Reads one item folder again after a change and returns the snapshot. */
  private async reread(catalogId: string, itemId: string) {
    const raw = await this.store.readItem(catalogId, itemId);
    this.last = withItem(this.last!, catalogId, itemId, raw);
    return this.last;
  }

  private async writeManifest(
    catalogId: string,
    itemId: string,
    next: Record<string, unknown>,
  ) {
    manifestSchema.parse(next);
    await this.store.writeManifest(
      catalogId,
      itemId,
      JSON.stringify(next, null, 2) + "\n",
    );
  }

  private async readManifest(catalogId: string, itemId: string) {
    return JSON.parse(
      await this.store.readManifest(catalogId, itemId),
    ) as Record<string, unknown>;
  }

  execute(input: unknown): Promise<ResourcesSnapshot> {
    const command = resourcesCommandSchema.parse(input) as ResourcesCommand;
    return this.change(async () => {
      switch (command.type) {
        case "catalog.create": {
          const folder = catalogFolder(command.title);
          if (!folder) throw new Error("Недопустимое имя каталога.");
          // A whole read: a folder made outside Orbit counts too.
          const all = (await this.scan()).catalogs;
          if (all.some((c) => c.id.toLowerCase() === folder.toLowerCase()))
            throw new Error("Каталог с таким именем уже есть.");
          await this.store.createCatalog(
            folder,
            JSON.stringify({ title: folder }, null, 2) + "\n",
            starterInstruction(folder, this.language() === "en"),
          );
          const made = toCatalog(await this.store.readCatalog(folder));
          return (this.last = withCatalog(this.last!, made));
        }
        case "item.update": {
          const { catalog, item } = await this.findItem(
            command.catalogId,
            command.itemId,
          );
          const raw = await this.readManifest(catalog.id, item.id);
          await this.writeManifest(
            catalog.id,
            item.id,
            updatedManifest(raw, command),
          );
          return this.reread(catalog.id, item.id);
        }
        case "instruction.save": {
          const catalog = await this.findCatalog(command.catalogId);
          await this.store.writeInstruction(catalog.id, command.text);
          return (this.last = withCatalog(this.last!, {
            ...catalog,
            hasInstruction: true,
          }));
        }
      }
    });
  }

  /**
   * A new item from files on this computer: an asset folder copied with its
   * .meta files, a preview and a poster; its manifest lists the copied files
   * with their GUIDs. Returns the new snapshot and the item's id.
   */
  createItem(input: unknown) {
    const item = newItemSchema.parse(input);
    return this.change(async () => {
      const catalog = await this.findCatalog(item.catalogId);
      const itemId = newItemId(item.name, item.pack);
      if (!itemId) throw new Error("Недопустимое имя ресурса.");
      const key = itemId.toLowerCase();
      if (catalog.items.some((i) => i.id.toLowerCase() === key))
        throw new Error("Ресурс с таким именем уже есть.");
      // The library does not look for items inside an item's folder.
      if (catalog.items.some((i) => key.startsWith(i.id.toLowerCase() + "/")))
        throw new Error("Нельзя положить ресурс внутрь другого ресурса.");
      if (item.assets && (await this.store.inspect(item.assets)) !== "folder")
        throw new Error("Папка с файлами ресурса не найдена.");
      const media: { from: string; name: string }[] = [];
      for (const role of ["preview", "poster"] as const) {
        const from = item[role];
        if (!from) continue;
        const name = mediaFileName(role, from);
        if (!name) throw new Error(mediaError(role));
        if ((await this.store.inspect(from)) !== "file")
          throw new Error("Файл превью не найден.");
        media.push({ from, name });
      }
      const names = Object.fromEntries(
        media.map((m) => [m.name.split(".")[0], m.name]),
      ) as { preview?: string; poster?: string };
      await this.store.createItem(
        catalog.id,
        itemId,
        { assets: item.assets, media },
        (files) => {
          const manifest = newManifest(item, files, names);
          manifestSchema.parse(manifest);
          return JSON.stringify(manifest, null, 2) + "\n";
        },
      );
      return { snapshot: await this.reread(catalog.id, itemId), itemId };
    });
  }

  /** Replaces an item's preview or poster with a file on this computer. */
  replaceMedia(input: unknown): Promise<ResourcesSnapshot> {
    const { catalogId, itemId, role, source } = mediaSchema.parse(input);
    return this.change(async () => {
      const { catalog, item } = await this.findItem(catalogId, itemId);
      const name = mediaFileName(role, source);
      if (!name) throw new Error(mediaError(role));
      if ((await this.store.inspect(source)) !== "file")
        throw new Error("Файл превью не найден.");
      const raw = await this.readManifest(catalog.id, item.id);
      const old = raw[role];
      await this.store.putMedia(catalog.id, item.id, source, name);
      await this.writeManifest(catalog.id, item.id, { ...raw, [role]: name });
      // Only a file Orbit named itself (preview.gif → preview.webm) goes.
      if (typeof old === "string" && old !== name && old.startsWith(role + "."))
        await this.store.removeMedia(catalog.id, item.id, old).catch(() => {});
      return this.reread(catalog.id, item.id);
    });
  }

  instruction(catalogId: unknown) {
    const wanted = id.parse(catalogId);
    return this.queue(async () => {
      const catalog = await this.findCatalog(wanted);
      return catalog.hasInstruction
        ? this.store.readInstruction(catalog.id)
        : "";
    });
  }

  /**
   * One item as it is on disk now (read again), with its absolute folder,
   * the catalog's folder and its instruction: what an agent copies from.
   */
  read(catalogId: unknown, itemId: unknown) {
    const wantedCatalog = id.parse(catalogId),
      wantedItem = id.parse(itemId);
    return this.change(async () => {
      const { catalog } = await this.findItem(wantedCatalog, wantedItem);
      const snapshot = await this.reread(catalog.id, wantedItem);
      const now = snapshot.catalogs.find((c) => c.id === catalog.id)!;
      const item = now.items.find((i) => i.id === wantedItem);
      if (!item) throw new Error("Ресурс не найден.");
      return {
        catalog: now,
        item,
        folder: this.store.locate(now.id, item.id),
        catalogFolder: this.store.locate(now.id),
        instruction: now.hasInstruction
          ? await this.store.readInstruction(now.id)
          : "",
      };
    });
  }

  /** Absolute folder of the library, a catalog or an item it knows. */
  locate(catalogId?: unknown, itemId?: unknown) {
    if (catalogId === undefined || catalogId === null)
      return Promise.resolve(this.store.root());
    const wantedCatalog = id.parse(catalogId);
    const wantedItem =
      itemId === undefined || itemId === null ? undefined : id.parse(itemId);
    return this.queue(async () => {
      const { catalog, item } = await this.find(wantedCatalog, wantedItem);
      return item
        ? this.store.locate(catalog.id, item.id)
        : this.store.locate(catalog.id);
    });
  }
}
