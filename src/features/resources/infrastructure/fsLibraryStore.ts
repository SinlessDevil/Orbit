// The library on disk: data/library/<catalog>/… read with explicit stacks
// (no recursion), bounded in depth and in the number of entries, and written
// through a temporary file and a rename so a manifest is never half-written.
// Folders are listed a level at a time and items read several at once; an
// item whose manifest lists its files is not walked: only its previews are
// looked at on disk. A library of thousands of items reads in about a second.
import fsp from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import {
  CATALOG_FILE,
  INSTRUCTION_FILE,
  MANIFEST_FILE,
  SHARED_FOLDER,
} from "../contracts";
import { guidFromMeta, type FolderFile } from "../domain/manifest";
import { safeRelative, withoutBom } from "../domain/manifestSchema";
import type { LibraryStore, RawCatalog, RawItem } from "../application/ports";

/** How deep items may sit in a catalog (Pack/Effect/… ). */
const MAX_DEPTH = 6;
/** Entries one catalog may have before the rest is ignored. */
const MAX_ENTRIES = 200_000;
/** A manifest larger than this is not read (it is not a manifest). */
const MAX_MANIFEST = 2 * 1024 * 1024;
/** Items read at the same time. */
const ITEMS_AT_ONCE = 32;
/** Folders listed at the same time while looking for items. */
const FOLDERS_AT_ONCE = 32;

const isFolder = (name: string) => !name.startsWith(".");

/** A text file as an editor saved it, without a UTF-8 BOM. */
const readText = async (file: string) =>
  withoutBom(await fsp.readFile(file, "utf8"));

/** Runs `work` on every entry, at most `limit` at a time, keeping order. */
async function mapLimit<T, R>(
  list: readonly T[],
  limit: number,
  work: (entry: T) => Promise<R>,
) {
  const out = new Array<R>(list.length);
  let next = 0;
  const worker = async () => {
    while (next < list.length) {
      const i = next++;
      out[i] = await work(list[i]);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, list.length) }, worker),
  );
  return out;
}

/** Every file below `dir`, relative to it with "/" separators. */
async function filesBelow(dir: string, budget: { left: number }) {
  const out: FolderFile[] = [];
  const stack: string[] = [""];
  while (stack.length && budget.left > 0) {
    const rel = stack.pop()!;
    const entries = await fsp
      .readdir(path.join(dir, rel), { withFileTypes: true })
      .catch(() => []);
    const files: string[] = [];
    for (const e of entries) {
      if (--budget.left <= 0) break;
      const child = rel ? rel + "/" + e.name : e.name;
      if (e.isDirectory()) {
        if (isFolder(e.name) && child.split("/").length <= MAX_DEPTH * 2)
          stack.push(child);
      } else if (e.isFile()) files.push(child);
    }
    // One folder's files are measured together, not one after another.
    out.push(
      ...(await Promise.all(
        files.map((child) =>
          fsp
            .stat(path.join(dir, child))
            .then((s) => ({ path: child, size: s.size, modified: s.mtimeMs }))
            .catch(() => ({ path: child, size: 0 })),
        ),
      )),
    );
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * The files of an item whose manifest lists them: its own files as the
 * manifest gives them (sizes included) and its previews and posters as they
 * are on disk (a missing one is left out, so it is not shown). Null when the
 * manifest has no file list or is not JSON: the folder is walked instead.
 */
async function listedFiles(folder: string, text: string) {
  let manifest: unknown;
  try {
    manifest = JSON.parse(text);
  } catch {
    return null;
  }
  const m = manifest as {
    files?: unknown;
    preview?: unknown;
    poster?: unknown;
    variants?: unknown;
  };
  if (!m || typeof m !== "object" || !Array.isArray(m.files)) return null;
  const variants = Array.isArray(m.variants) ? m.variants : [];
  const media = [
    m.preview,
    m.poster,
    ...variants.flatMap((v) =>
      v && typeof v === "object" ? [v.preview, v.poster] : [],
    ),
  ].filter((p): p is string => typeof p === "string");
  const own: FolderFile[] = [];
  for (const f of m.files as unknown[]) {
    if (!f || typeof f !== "object") continue;
    const {
      path: rel,
      size,
      shared,
    } = f as { path?: unknown; size?: unknown; shared?: unknown };
    if (typeof rel !== "string" || shared === true) continue;
    own.push({
      path: rel,
      size: typeof size === "number" && size >= 0 ? size : 0,
    });
  }
  const seen = new Set<string>();
  const found = await Promise.all(
    media.map(async (rel) => {
      const safe = safeRelative(rel);
      if (!safe || seen.has(safe)) return null;
      seen.add(safe);
      const s = await fsp
        .stat(path.join(folder, ...safe.split("/")))
        .catch(() => null);
      return s?.isFile()
        ? { path: safe, size: s.size, modified: s.mtimeMs }
        : null;
    }),
  );
  return [
    ...own,
    ...found.filter((f): f is FolderFile & { modified: number } => f !== null),
  ];
}

async function readItem(
  dir: string,
  id: string,
  budget: { left: number },
): Promise<RawItem> {
  const folder = path.join(dir, ...id.split("/"));
  const file = path.join(folder, MANIFEST_FILE);
  let manifest: RawItem["manifest"];
  try {
    const stat = await fsp.stat(file);
    manifest =
      stat.size > MAX_MANIFEST
        ? { error: "manifest.json > 2 MB" }
        : { text: await readText(file) };
  } catch (e) {
    manifest = { error: e instanceof Error ? e.message : String(e) };
  }
  const listed =
    "text" in manifest ? await listedFiles(folder, manifest.text) : null;
  return { id, manifest, files: listed ?? (await filesBelow(folder, budget)) };
}

async function readCatalog(root: string, id: string): Promise<RawCatalog> {
  const dir = path.join(root, id);
  const budget = { left: MAX_ENTRIES };
  const found: string[] = [];
  // Folders to look into for a manifest.json; an item's folder is not
  // searched for further items.
  const stack: string[] = [];
  const top = await fsp.readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const e of top)
    if (e.isDirectory() && isFolder(e.name) && e.name !== SHARED_FOLDER)
      stack.push(e.name);
  // One level of folders at a time, several listed at once.
  let level = stack;
  while (level.length && budget.left > 0) {
    const listed = await mapLimit(level, FOLDERS_AT_ONCE, (rel) =>
      fsp
        .readdir(path.join(dir, ...rel.split("/")), { withFileTypes: true })
        .catch(() => []),
    );
    const next: string[] = [];
    for (let i = 0; i < level.length && budget.left > 0; i++) {
      const rel = level[i],
        entries = listed[i];
      budget.left -= entries.length;
      if (entries.some((e) => e.isFile() && e.name === MANIFEST_FILE)) {
        found.push(rel);
        continue;
      }
      if (rel.split("/").length >= MAX_DEPTH) continue;
      for (const e of entries)
        if (e.isDirectory() && isFolder(e.name)) next.push(rel + "/" + e.name);
    }
    level = next;
  }
  const items = await mapLimit(found, ITEMS_AT_ONCE, (rel) =>
    readItem(dir, rel, budget),
  );
  const has = (name: string) => top.some((e) => e.isFile() && e.name === name);
  return {
    id,
    settings: has(CATALOG_FILE)
      ? await readText(path.join(dir, CATALOG_FILE)).catch(() => null)
      : null,
    hasInstruction: has(INSTRUCTION_FILE),
    items,
    shared: top.some((e) => e.isDirectory() && e.name === SHARED_FOLDER)
      ? await filesBelow(path.join(dir, SHARED_FOLDER), budget)
      : [],
  };
}

async function writeAtomic(file: string, text: string) {
  const temp = file + "." + randomUUID() + ".tmp";
  await fsp.writeFile(temp, text, "utf8");
  try {
    await fsp.rename(temp, file);
  } catch (e) {
    await fsp.unlink(temp).catch(() => {});
    throw e;
  }
}

/** A folder copied into a new item may hold at most this much. */
const MAX_COPY_FILES = 20_000;
const MAX_COPY_BYTES = 4 * 1024 ** 3;

/** True when `inner` is `outer` or lies inside it. */
function within(outer: string, inner: string) {
  const rel = path.relative(path.resolve(outer), path.resolve(inner));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

const exists = (file: string) =>
  fsp.stat(file).then(
    () => true,
    () => false,
  );

export function createLibraryStore(root: string): LibraryStore {
  const catalogDir = (catalogId: string) => path.join(root, catalogId);
  const itemDir = (catalogId: string, itemId: string) =>
    path.join(catalogDir(catalogId), ...itemId.split("/"));
  return {
    async inspect(source) {
      if (!path.isAbsolute(source)) return null;
      // Nothing from the library itself, and no folder that holds it.
      if (within(root, source) || within(source, root)) return null;
      const stat = await fsp.stat(source).catch(() => null);
      return stat?.isFile() ? "file" : stat?.isDirectory() ? "folder" : null;
    },
    async createItem(catalogId, itemId, sources, manifest) {
      const dir = itemDir(catalogId, itemId);
      if (await exists(dir)) throw new Error("Ресурс с таким именем уже есть.");
      // An item inside another item's folder would never be read: the
      // library does not look for items below a manifest.json.
      const parts = itemId.split("/");
      for (let i = 1; i < parts.length; i++)
        if (
          await exists(
            path.join(
              itemDir(catalogId, parts.slice(0, i).join("/")),
              MANIFEST_FILE,
            ),
          )
        )
          throw new Error("Нельзя положить ресурс внутрь другого ресурса.");
      const budget = { left: MAX_COPY_FILES + 1 };
      const assets = sources.assets
        ? await filesBelow(sources.assets, budget)
        : [];
      if (budget.left <= 0 || assets.length > MAX_COPY_FILES)
        throw new Error("В папке слишком много файлов для одного ресурса.");
      if (assets.reduce((sum, f) => sum + f.size, 0) > MAX_COPY_BYTES)
        throw new Error("Папка ресурса больше 4 ГБ.");
      await fsp.mkdir(path.dirname(dir), { recursive: true });
      await fsp.mkdir(dir);
      try {
        for (const f of assets) {
          const target = path.join(dir, ...f.path.split("/"));
          await fsp.mkdir(path.dirname(target), { recursive: true });
          await fsp.copyFile(
            path.join(sources.assets!, ...f.path.split("/")),
            target,
          );
        }
        for (const m of sources.media)
          await fsp.copyFile(m.from, path.join(dir, m.name));
        const present = new Set(assets.map((f) => f.path));
        const files = [];
        for (const f of assets) {
          const meta = f.path + ".meta";
          const text = present.has(meta)
            ? await fsp
                .readFile(path.join(dir, ...meta.split("/")), "utf8")
                .catch(() => "")
            : "";
          files.push({ path: f.path, size: f.size, guid: guidFromMeta(text) });
        }
        await writeAtomic(path.join(dir, MANIFEST_FILE), manifest(files));
      } catch (e) {
        await fsp.rm(dir, { recursive: true, force: true });
        throw e;
      }
    },
    putMedia: (catalogId, itemId, from, name) =>
      fsp.copyFile(from, path.join(itemDir(catalogId, itemId), name)),
    removeMedia: (catalogId, itemId, name) =>
      fsp.unlink(path.join(itemDir(catalogId, itemId), path.basename(name))),
    root: () => root,
    async read() {
      const entries = await fsp
        .readdir(root, { withFileTypes: true })
        .catch(() => []);
      const catalogs: RawCatalog[] = [];
      for (const e of entries)
        if (e.isDirectory() && isFolder(e.name) && !e.name.startsWith("_"))
          catalogs.push(await readCatalog(root, e.name));
      return catalogs;
    },
    readCatalog: (catalogId) => readCatalog(root, catalogId),
    readItem: async (catalogId, itemId) =>
      (await exists(path.join(itemDir(catalogId, itemId), MANIFEST_FILE)))
        ? readItem(catalogDir(catalogId), itemId, { left: MAX_ENTRIES })
        : null,
    locate: (catalogId, itemId) =>
      catalogId === undefined
        ? root
        : itemId === undefined
          ? catalogDir(catalogId)
          : itemDir(catalogId, itemId),
    readManifest: (catalogId, itemId) =>
      readText(path.join(itemDir(catalogId, itemId), MANIFEST_FILE)),
    writeManifest: (catalogId, itemId, text) =>
      writeAtomic(path.join(itemDir(catalogId, itemId), MANIFEST_FILE), text),
    readInstruction: (catalogId) =>
      readText(path.join(catalogDir(catalogId), INSTRUCTION_FILE)),
    writeInstruction: (catalogId, text) =>
      writeAtomic(path.join(catalogDir(catalogId), INSTRUCTION_FILE), text),
    async createCatalog(catalogId, settings, instruction) {
      const dir = catalogDir(catalogId);
      await fsp.mkdir(path.join(dir, SHARED_FOLDER), { recursive: true });
      await writeAtomic(path.join(dir, CATALOG_FILE), settings);
      await writeAtomic(path.join(dir, INSTRUCTION_FILE), instruction);
    },
  };
}
