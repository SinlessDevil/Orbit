// What a manifest.json may hold and how its text is read: paths that stay
// inside the item, the fields the lab writes, and the loose spellings
// (null, an empty GUID, an unknown file kind, a BOM) read without hiding
// the item.
import { z } from "zod";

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
const KNOWN_KINDS = new Set<string>(KINDS);
const SHADER_SOURCES = ["builtin", "file", "package", "missing"] as const;
const KNOWN_SOURCES = new Set<string>(SHADER_SOURCES);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
/** The object without its null fields (null reads as "not given"). */
const withoutNulls = (value: unknown) =>
  isRecord(value)
    ? Object.fromEntries(Object.entries(value).filter(([, v]) => v !== null))
    : value;

/**
 * What the lab or a hand-written manifest may say loosely, read the way
 * Orbit expects it, so one such field does not hide the whole item: null
 * means a field is not given (at every level), an empty GUID is no GUID, and
 * a file kind Orbit does not know is "other". Only the parsed copy changes;
 * the file on disk keeps what it says.
 */
export function looseManifest(raw: unknown): unknown {
  if (!isRecord(raw)) return raw;
  const out = withoutNulls(raw) as Record<string, unknown>;
  if (Array.isArray(out.variants))
    out.variants = out.variants.map(withoutNulls);
  if (Array.isArray(out.files))
    out.files = out.files.map((entry) => {
      if (!isRecord(entry)) return entry;
      const file = withoutNulls(entry) as Record<string, unknown>;
      if (typeof file.guid === "string" && !file.guid.trim()) delete file.guid;
      if (typeof file.kind === "string") {
        const kind = file.kind.trim().toLowerCase();
        file.kind = KNOWN_KINDS.has(kind) ? kind : "other";
      }
      return file;
    });
  if (Array.isArray(out.shaders))
    out.shaders = out.shaders.map((entry) => {
      if (!isRecord(entry)) return entry;
      const shader = withoutNulls(entry) as Record<string, unknown>;
      // A source Orbit does not know is no source, not a broken item.
      if (typeof shader.source === "string") {
        const source = shader.source.trim().toLowerCase();
        if (KNOWN_SOURCES.has(source)) shader.source = source;
        else delete shader.source;
      }
      return shader;
    });
  return out;
}

/** manifest.json as written by the lab; unknown fields are kept on update. */
const manifestObject = z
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
    shaders: z
      .array(
        z.object({
          name: text(200).min(1),
          source: z.enum(SHADER_SOURCES).optional(),
          path: relativePath.optional(),
          shared: z.boolean().optional(),
        }),
      )
      .max(200)
      .optional(),
  })
  .passthrough();
export const manifestSchema = z.preprocess(looseManifest, manifestObject);
export type Manifest = z.infer<typeof manifestObject>;

/** manifest.json text (a UTF-8 BOM allowed) parsed and checked. */
export function parseManifest(text: string): Manifest {
  return manifestSchema.parse(JSON.parse(withoutBom(text)));
}

/** Text as an editor saved it, without the UTF-8 byte order mark. */
export function withoutBom(text: string) {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}
