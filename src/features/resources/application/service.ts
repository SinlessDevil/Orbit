// Resources use cases: read the library into a snapshot, change an item's
// fields, tags and note, add an item from files on this computer, replace its
// preview, save a catalog's instruction, create a catalog. Commands
// name catalogs and items by ids the last read found, so no input can reach
// a path outside data/library.
import { z } from "zod";
import type {
  ResourceCatalog,
  ResourceItem,
  ResourcesCommand,
  ResourcesSnapshot,
} from "../contracts";
import {
  catalogFolder,
  manifestSchema,
  mediaFileName,
  newItemId,
  newManifest,
  sharedUsage,
  starterInstruction,
  toItem,
  updatedManifest,
} from "../domain/manifest";
import type { LibraryStore, RawCatalog } from "./ports";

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

function zodReason(error: unknown) {
  return error instanceof z.ZodError
    ? error.issues
        .map((i) => (i.path.join(".") || "manifest") + ": " + i.message)
        .join("; ")
    : error instanceof Error
      ? error.message
      : String(error);
}

function toCatalog(raw: RawCatalog): ResourceCatalog {
  const items: ResourceItem[] = [],
    problems: ResourceCatalog["problems"] = [];
  for (const item of raw.items) {
    if ("error" in item.manifest) {
      problems.push({ folder: item.id, reason: item.manifest.error });
      continue;
    }
    try {
      const manifest = manifestSchema.parse(JSON.parse(item.manifest.text));
      items.push(toItem(raw.id, item.id, manifest, item.files));
    } catch (e) {
      problems.push({ folder: item.id, reason: zodReason(e) });
    }
  }
  items.sort(
    (a, b) =>
      (a.pack ?? "").localeCompare(b.pack ?? "") ||
      a.name.localeCompare(b.name),
  );
  let title = raw.id;
  try {
    const settings = raw.settings ? JSON.parse(raw.settings) : null;
    if (typeof settings?.title === "string" && settings.title.trim())
      title = settings.title.trim().slice(0, 80);
  } catch {
    problems.push({ folder: "catalog.json", reason: "JSON" });
  }
  return {
    id: raw.id,
    title,
    items,
    shared: sharedUsage(raw.shared, items),
    hasInstruction: raw.hasInstruction,
    problems,
  };
}

export class ResourcesService {
  private last: ResourcesSnapshot | null = null;
  constructor(
    private store: LibraryStore,
    private language: () => "ru" | "en",
  ) {}

  async load(): Promise<ResourcesSnapshot> {
    const catalogs = (await this.store.read()).map(toCatalog);
    catalogs.sort((a, b) => a.title.localeCompare(b.title));
    this.last = { path: this.store.root(), catalogs };
    return this.last;
  }

  /** The last read, read again when there was none. */
  async snapshot() {
    return this.last ?? this.load();
  }

  private async catalog(catalogId: string) {
    const found = (await this.snapshot()).catalogs.find(
      (c) => c.id === catalogId,
    );
    if (!found) throw new Error("Каталог не найден.");
    return found;
  }

  private async item(catalogId: string, itemId: string) {
    const found = (await this.catalog(catalogId)).items.find(
      (i) => i.id === itemId,
    );
    if (!found) throw new Error("Ресурс не найден.");
    return found;
  }

  async execute(input: unknown): Promise<ResourcesSnapshot> {
    const command = resourcesCommandSchema.parse(input) as ResourcesCommand;
    switch (command.type) {
      case "catalog.create": {
        const folder = catalogFolder(command.title);
        if (!folder) throw new Error("Недопустимое имя каталога.");
        const all = (await this.load()).catalogs;
        if (all.some((c) => c.id.toLowerCase() === folder.toLowerCase()))
          throw new Error("Каталог с таким именем уже есть.");
        await this.store.createCatalog(
          folder,
          JSON.stringify({ title: folder }, null, 2) + "\n",
          starterInstruction(folder, this.language() === "en"),
        );
        break;
      }
      case "item.update": {
        await this.item(command.catalogId, command.itemId);
        const raw = JSON.parse(
          await this.store.readManifest(command.catalogId, command.itemId),
        ) as Record<string, unknown>;
        const next = updatedManifest(raw, command);
        manifestSchema.parse(next);
        await this.store.writeManifest(
          command.catalogId,
          command.itemId,
          JSON.stringify(next, null, 2) + "\n",
        );
        break;
      }
      case "instruction.save":
        await this.catalog(command.catalogId);
        await this.store.writeInstruction(command.catalogId, command.text);
        break;
    }
    return this.load();
  }

  /**
   * A new item from files on this computer: an asset folder copied with its
   * .meta files, a preview and a poster; its manifest lists the copied files
   * with their GUIDs. Returns the new snapshot and the item's id.
   */
  async createItem(input: unknown) {
    const item = newItemSchema.parse(input);
    const catalog = await this.catalog(item.catalogId);
    const itemId = newItemId(item.name, item.pack);
    if (!itemId) throw new Error("Недопустимое имя ресурса.");
    if (catalog.items.some((i) => i.id.toLowerCase() === itemId.toLowerCase()))
      throw new Error("Ресурс с таким именем уже есть.");
    if (item.assets && (await this.store.inspect(item.assets)) !== "folder")
      throw new Error("Папка с файлами ресурса не найдена.");
    const media: { from: string; name: string }[] = [];
    for (const role of ["preview", "poster"] as const) {
      const from = item[role];
      if (!from) continue;
      const name = mediaFileName(role, from);
      if (!name)
        throw new Error(
          role === "preview"
            ? "Превью — картинка, GIF, WebM или MP4."
            : "Кадр для сетки — картинка PNG, JPG или WebP.",
        );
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
    return { snapshot: await this.load(), itemId };
  }

  /** Replaces an item's preview or poster with a file on this computer. */
  async replaceMedia(input: unknown) {
    const { catalogId, itemId, role, source } = mediaSchema.parse(input);
    await this.item(catalogId, itemId);
    const name = mediaFileName(role, source);
    if (!name)
      throw new Error(
        role === "preview"
          ? "Превью — картинка, GIF, WebM или MP4."
          : "Кадр для сетки — картинка PNG, JPG или WebP.",
      );
    if ((await this.store.inspect(source)) !== "file")
      throw new Error("Файл превью не найден.");
    const raw = JSON.parse(
      await this.store.readManifest(catalogId, itemId),
    ) as Record<string, unknown>;
    const old = raw[role];
    await this.store.putMedia(catalogId, itemId, source, name);
    const next = { ...raw, [role]: name };
    manifestSchema.parse(next);
    await this.store.writeManifest(
      catalogId,
      itemId,
      JSON.stringify(next, null, 2) + "\n",
    );
    // Only a file Orbit named itself (preview.gif → preview.webm) goes.
    if (typeof old === "string" && old !== name && old.startsWith(role + "."))
      await this.store.removeMedia(catalogId, itemId, old).catch(() => {});
    return this.load();
  }

  async instruction(catalogId: unknown) {
    const catalog = await this.catalog(id.parse(catalogId));
    return catalog.hasInstruction ? this.store.readInstruction(catalog.id) : "";
  }

  /** Absolute folder of the library, a catalog or an item it knows. */
  async locate(catalogId?: unknown, itemId?: unknown) {
    if (catalogId === undefined || catalogId === null) return this.store.root();
    const catalog = await this.catalog(id.parse(catalogId));
    if (itemId === undefined || itemId === null)
      return this.store.locate(catalog.id);
    const item = await this.item(catalog.id, id.parse(itemId));
    return this.store.locate(catalog.id, item.id);
  }
}
