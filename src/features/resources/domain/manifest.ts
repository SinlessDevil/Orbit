// Pure rules of the Resources system: what a manifest.json may hold, which
// paths inside the library are acceptable, the kind of a file by its
// extension, and how an item becomes the snapshot the window shows.
import { z } from "zod";
import type {
  ResourceFile,
  ResourceFileKind,
  ResourceItem,
  ResourceItemFields,
  ResourceMedia,
  SharedResourceFile,
} from "../contracts";

/** A path relative to an item or the shared folder: no "..", no root, "/". */
export function safeRelative(value: string): string | null {
  const parts = value.replace(/\\/g, "/").split("/");
  const clean: string[] = [];
  for (const part of parts) {
    if (part === "" || part === ".") continue;
    if (part === ".." || /[:*?"<>|\u0000-\u001f]/.test(part)) return null;
    clean.push(part);
  }
  if (!clean.length || /^[a-zA-Z]:$/.test(clean[0])) return null;
  return clean.join("/");
}

const relativePath = z
  .string()
  .max(500)
  .transform((value, ctx) => {
    const safe = safeRelative(value);
    if (safe === null) {
      ctx.addIssue({ code: "custom", message: "Недопустимый путь." });
      return z.NEVER;
    }
    return safe;
  });
const text = (max: number) => z.string().trim().max(max);
const KINDS = [
  "prefab",
  "material",
  "texture",
  "mesh",
  "shader",
  "script",
  "other",
] as const;

/** manifest.json as written by the lab; unknown fields are kept on update. */
export const manifestSchema = z
  .object({
    format: z.number().int().min(1).optional(),
    name: text(200).min(1),
    pack: text(200).optional(),
    packVersion: text(60).optional(),
    source: text(200).optional(),
    prefab: relativePath.optional(),
    pipeline: text(40).optional(),
    duration: z.number().min(0).max(3600).optional(),
    loop: z.boolean().optional(),
    movesByScript: z.boolean().optional(),
    ui: z.boolean().optional(),
    tags: z.array(text(60).min(1)).max(50).optional(),
    note: z.string().max(5000).optional(),
    preview: relativePath.optional(),
    poster: relativePath.optional(),
    variants: z
      .array(
        z.object({
          name: text(120).min(1),
          prefab: relativePath.optional(),
          preview: relativePath.optional(),
          poster: relativePath.optional(),
        }),
      )
      .max(200)
      .optional(),
    files: z
      .array(
        z.object({
          path: relativePath,
          kind: z.enum(KINDS).optional(),
          shared: z.boolean().optional(),
          guid: z
            .string()
            .regex(/^[0-9a-f]{32}$/i)
            .optional(),
          size: z.number().int().min(0).optional(),
        }),
      )
      .max(5000)
      .optional(),
  })
  .passthrough();
export type Manifest = z.infer<typeof manifestSchema>;

/** Tags as stored: trimmed, without repeats (case-insensitive), in order. */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>(),
    out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim();
    const key = tag.toLocaleLowerCase();
    if (!tag || seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

const EXTENSION_KINDS: Record<string, ResourceFileKind> = {
  prefab: "prefab",
  mat: "material",
  png: "texture",
  tga: "texture",
  psd: "texture",
  tif: "texture",
  tiff: "texture",
  jpg: "texture",
  jpeg: "texture",
  exr: "texture",
  hdr: "texture",
  fbx: "mesh",
  obj: "mesh",
  blend: "mesh",
  mesh: "mesh",
  shader: "shader",
  shadergraph: "shader",
  shadersubgraph: "shader",
  hlsl: "shader",
  cginc: "shader",
  compute: "shader",
  cs: "script",
};
export function extensionOf(file: string) {
  const name = file.slice(file.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
}
export function fileKind(file: string): ResourceFileKind {
  return EXTENSION_KINDS[extensionOf(file)] ?? "other";
}

const MEDIA: Record<string, Omit<ResourceMedia, "url">> = {
  png: { kind: "image", animated: false },
  jpg: { kind: "image", animated: false },
  jpeg: { kind: "image", animated: false },
  webp: { kind: "image", animated: false },
  gif: { kind: "image", animated: true },
  webm: { kind: "video", animated: false },
  mp4: { kind: "video", animated: false },
};
/** Extensions the library protocol serves (previews only, never assets). */
export const MEDIA_EXTENSIONS = new Set(Object.keys(MEDIA));
export const MEDIA_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  webm: "video/webm",
  mp4: "video/mp4",
};

/** room://library/<catalog>/<item>/<file>, each segment encoded. */
export function libraryUrl(...segments: string[]) {
  return (
    "room://library/" +
    segments
      .flatMap((s) => s.split("/"))
      .map(encodeURIComponent)
      .join("/")
  );
}

/** A catalog folder name: one plain segment, not hidden or reserved. */
export function catalogFolder(title: string): string | null {
  const name = title.trim().replace(/\s+/g, " ");
  if (
    !name ||
    name.length > 80 ||
    /[\\/:*?"<>|\u0000-\u001f]/.test(name) ||
    /^[._]/.test(name) ||
    /[. ]$/.test(name) ||
    /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name)
  )
    return null;
  return name;
}

/** Files found in an item's folder (relative path and size). */
export interface FolderFile {
  path: string;
  size: number;
}

/** Files that describe the item rather than belong to the asset. */
function isItemOwnFile(file: string, manifest: Manifest) {
  const lower = file.toLowerCase();
  return !(
    lower === "manifest.json" ||
    lower.endsWith(".meta") ||
    file === manifest.preview ||
    file === manifest.poster ||
    manifest.variants?.some((v) => v.preview === file || v.poster === file)
  );
}

/**
 * Turns a parsed manifest and the files of its folder into the item the
 * window shows: media only when the file exists, the files list from the
 * manifest (or the folder when the manifest has none).
 */
export function toItem(
  catalogId: string,
  itemId: string,
  manifest: Manifest,
  folder: readonly FolderFile[],
): ResourceItem {
  const present = new Set(folder.map((f) => f.path));
  const media = (file?: string): ResourceMedia | null => {
    if (!file || !present.has(file)) return null;
    const kind = MEDIA[extensionOf(file)];
    return kind ? { url: libraryUrl(catalogId, itemId, file), ...kind } : null;
  };
  const still = (file?: string) => {
    const m = media(file);
    return m && m.kind === "image" && !m.animated ? m.url : null;
  };
  const files: ResourceFile[] = manifest.files
    ? manifest.files.map((f) => ({
        path: f.path,
        kind: f.kind ?? fileKind(f.path),
        shared: f.shared ?? false,
        ...(f.guid ? { guid: f.guid.toLowerCase() } : {}),
        ...(f.size !== undefined ? { size: f.size } : {}),
      }))
    : folder
        .filter((f) => isItemOwnFile(f.path, manifest))
        .map((f) => ({
          path: f.path,
          kind: fileKind(f.path),
          shared: false,
          size: f.size,
        }));
  return {
    id: itemId,
    name: manifest.name,
    ...(manifest.pack ? { pack: manifest.pack } : {}),
    ...(manifest.packVersion ? { packVersion: manifest.packVersion } : {}),
    ...(manifest.source ? { source: manifest.source } : {}),
    ...(manifest.prefab ? { prefab: manifest.prefab } : {}),
    ...(manifest.pipeline ? { pipeline: manifest.pipeline } : {}),
    ...(manifest.duration !== undefined ? { duration: manifest.duration } : {}),
    ...(manifest.loop !== undefined ? { loop: manifest.loop } : {}),
    ...(manifest.movesByScript !== undefined
      ? { movesByScript: manifest.movesByScript }
      : {}),
    ...(manifest.ui !== undefined ? { ui: manifest.ui } : {}),
    tags: normalizeTags(manifest.tags ?? []),
    note: manifest.note ?? "",
    preview: media(manifest.preview),
    poster: still(manifest.poster),
    variants: (manifest.variants ?? []).map((v) => ({
      name: v.name,
      ...(v.prefab ? { prefab: v.prefab } : {}),
      preview: media(v.preview),
      poster: still(v.poster),
    })),
    files,
    size: folder.reduce((sum, f) => sum + f.size, 0),
  };
}

/** The shared folder's files with how many items list each of them. */
export function sharedUsage(
  shared: readonly FolderFile[],
  items: readonly ResourceItem[],
): SharedResourceFile[] {
  const uses = new Map<string, number>();
  for (const item of items)
    for (const f of item.files)
      if (f.shared) uses.set(f.path, (uses.get(f.path) ?? 0) + 1);
  return shared
    .filter((f) => !f.path.toLowerCase().endsWith(".meta"))
    .map((f) => ({
      path: f.path,
      kind: fileKind(f.path),
      size: f.size,
      usedBy: uses.get(f.path) ?? 0,
    }))
    .sort((a, b) => b.usedBy - a.usedBy || a.path.localeCompare(b.path));
}

/** What a person can change of an item in Orbit (all optional). */
export type ItemFields = Omit<ResourceItemFields, "tags"> & {
  tags?: readonly string[];
};

/**
 * A manifest with the given fields changed; every other field, known or not,
 * stays as it was, so the lab's own fields survive edits made in Orbit. An
 * empty text or null removes the field.
 */
export function updatedManifest(
  raw: Record<string, unknown>,
  patch: ItemFields,
): Record<string, unknown> {
  const next = { ...raw };
  const set = (key: string, value: unknown) => {
    if (value === undefined) return;
    if (value === null || (typeof value === "string" && !value.trim()))
      delete next[key];
    else next[key] = typeof value === "string" ? value.trim() : value;
  };
  if (patch.name !== undefined && patch.name.trim())
    next.name = patch.name.trim();
  set("pack", patch.pack);
  set("pipeline", patch.pipeline);
  set("duration", patch.duration);
  set("loop", patch.loop);
  if (patch.ui !== undefined) {
    if (patch.ui) next.ui = true;
    else delete next.ui;
  }
  if (patch.movesByScript !== undefined) {
    if (patch.movesByScript) next.movesByScript = true;
    else delete next.movesByScript;
  }
  if (patch.tags) next.tags = normalizeTags(patch.tags);
  if (patch.note !== undefined) {
    if (patch.note.trim()) next.note = patch.note;
    else delete next.note;
  }
  return next;
}

/** The GUID a Unity .meta file gives its asset, or undefined. */
export function guidFromMeta(text: string) {
  return text.match(/^guid:\s*([0-9a-f]{32})\s*$/im)?.[1]?.toLowerCase();
}

/** The folder of a new item: <pack>/<name>, both plain segments. */
export function newItemId(name: string, pack?: string): string | null {
  const folder = catalogFolder(name);
  if (!folder) return null;
  if (!pack?.trim()) return folder;
  const packFolder = catalogFolder(pack);
  return packFolder ? packFolder + "/" + folder : null;
}

/** File name a picked preview or poster gets in the item's folder. */
export function mediaFileName(role: "preview" | "poster", source: string) {
  const ext = extensionOf(source.replace(/\\/g, "/"));
  const ok =
    role === "preview"
      ? MEDIA_EXTENSIONS.has(ext)
      : MEDIA[ext]?.kind === "image" && !MEDIA[ext].animated;
  return ok ? role + "." + ext : null;
}

/**
 * The manifest of an item made in Orbit: the fields given and its files,
 * each with its kind and the GUID its .meta carries.
 */
export function newManifest(
  fields: ItemFields & { name: string },
  files: readonly (FolderFile & { guid?: string })[],
  media: { preview?: string; poster?: string },
): Record<string, unknown> {
  const own = files.filter(
    (f) =>
      !f.path.toLowerCase().endsWith(".meta") &&
      f.path !== "manifest.json" &&
      f.path !== media.preview &&
      f.path !== media.poster,
  );
  const prefab = own.find((f) => fileKind(f.path) === "prefab");
  return updatedManifest(
    {
      format: 1,
      name: fields.name.trim(),
      ...(prefab ? { prefab: prefab.path } : {}),
      ...(media.preview ? { preview: media.preview } : {}),
      ...(media.poster ? { poster: media.poster } : {}),
      files: own.map((f) => ({
        path: f.path,
        kind: fileKind(f.path),
        ...(f.guid ? { guid: f.guid } : {}),
        size: f.size,
      })),
    },
    { ...fields, name: undefined },
  );
}

/** The instruction a new catalog starts with (in the interface language). */
export function starterInstruction(title: string, english: boolean) {
  return english
    ? `# ${title}\n\nHow to use the items of this catalog in a project: where they go, what the shared files are, what to check.\n`
    : `# ${title}\n\nКак использовать ресурсы этого каталога в проекте: куда их класть, что такое общие файлы, что проверить.\n`;
}
