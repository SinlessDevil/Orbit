// Public contract of the Resources system: catalogs of reusable assets (VFX
// first) kept as ordinary folders under data/library — one folder per
// catalog, one folder per item with its manifest.json — typed commands and the
// renderer bridge. The folders are the source of truth; nothing is copied into
// the database.

/** data/<LIBRARY_FOLDER>/<catalog>/… */
export const LIBRARY_FOLDER = "library";
/** Files several items of a catalog use, kept once: <catalog>/_Shared/… */
export const SHARED_FOLDER = "_Shared";
/** Marks a folder as an item and describes it. */
export const MANIFEST_FILE = "manifest.json";
/** The catalog's instructions (Markdown), shown in its third tab. */
export const INSTRUCTION_FILE = "instruction.md";
/** Optional catalog settings: { "title": "…" }. */
export const CATALOG_FILE = "catalog.json";

export type ResourceFileKind =
  "prefab" | "material" | "texture" | "mesh" | "shader" | "script" | "other";

export interface ResourceFile {
  /** Relative to the item folder, or to <catalog>/_Shared when shared. */
  path: string;
  kind: ResourceFileKind;
  shared: boolean;
  /** Unity GUID from the asset's .meta, when the manifest gives it. */
  guid?: string;
  size?: number;
}

/**
 * Where a shader an item's materials use comes from: built into Unity
 * (nothing to copy), a file the item lists (own or shared), a package of the
 * project (URP, HDRP…), or not found when the item was laid out.
 */
export type ResourceShaderSource = "builtin" | "file" | "package" | "missing";

export interface ResourceShader {
  /** As Unity names it: "Mobile/Particles/Additive". */
  name: string;
  source?: ResourceShaderSource;
  /** For a file: its path in the files list (relative to the item or _Shared). */
  path?: string;
  shared?: boolean;
}

/** A picture or a video served on room://library/…; null when missing. */
export interface ResourceMedia {
  url: string;
  kind: "image" | "video";
  /** An animated image (GIF): it plays by itself and has no timeline. */
  animated: boolean;
}

export interface ResourceVariant {
  name: string;
  prefab?: string;
  preview: ResourceMedia | null;
  poster: string | null;
}

export interface ResourceItem {
  /** The item's folder inside its catalog, with "/" separators. */
  id: string;
  name: string;
  pack?: string;
  packVersion?: string;
  /** Where the pack came from (Asset Store, a friend, a site…). */
  source?: string;
  prefab?: string;
  /** Render pipeline the materials are made for: URP, Built-in, HDRP. */
  pipeline?: string;
  /** Seconds of one play. */
  duration?: number;
  loop?: boolean;
  /** A projectile and the like: a script moves it, the preview stands still. */
  movesByScript?: boolean;
  /** Made for a Canvas (UI), not for the world. */
  ui?: boolean;
  tags: string[];
  note: string;
  preview: ResourceMedia | null;
  /** A still frame for the grid (room://library URL). */
  poster: string | null;
  variants: ResourceVariant[];
  files: ResourceFile[];
  /** The shaders its materials use, when the manifest says (the lab writes it). */
  shaders?: ResourceShader[];
  /** Bytes of the item's own folder. */
  size: number;
}

export interface SharedResourceFile {
  /** Relative to <catalog>/_Shared. */
  path: string;
  kind: ResourceFileKind;
  size: number;
  /** How many items list this file. */
  usedBy: number;
}

export interface ResourceCatalog {
  /** Its folder name under data/library. */
  id: string;
  title: string;
  items: ResourceItem[];
  shared: SharedResourceFile[];
  hasInstruction: boolean;
  /** Folders with a manifest.json that could not be read, and why. */
  problems: { folder: string; reason: string }[];
}

export interface ResourcesSnapshot {
  /** Absolute path of data/library (shown, opened in the file manager). */
  path: string;
  catalogs: ResourceCatalog[];
}

/**
 * An item as the window lists it: everything but its file list, which is
 * most of an item's size and is read when its card opens (files()).
 */
export type ListedResourceItem = Omit<ResourceItem, "files"> & {
  fileCount: number;
  sharedFileCount: number;
};
export type ListedResourceCatalog = Omit<ResourceCatalog, "items"> & {
  items: ListedResourceItem[];
};
/** The snapshot as the window receives it (items without file lists). */
export interface ResourcesView {
  path: string;
  catalogs: ListedResourceCatalog[];
}

export type ResourcesCommand =
  /** A new empty catalog: its folder, catalog.json and a starter instruction. */
  | { type: "catalog.create"; title: string }
  /** Fields, tags and the note of an item, written into its manifest.json. */
  | ({
      type: "item.update";
      catalogId: string;
      itemId: string;
    } & ResourceItemFields)
  /** Replaces the catalog's instruction.md. */
  | { type: "instruction.save"; catalogId: string; text: string };

/** What a person can set on an item; an empty text or null clears a field. */
export interface ResourceItemFields {
  name?: string;
  pack?: string;
  pipeline?: string;
  duration?: number | null;
  loop?: boolean | null;
  ui?: boolean;
  movesByScript?: boolean;
  tags?: string[];
  note?: string;
}

/** A file or folder chosen in main's dialog; the page gets only a token. */
export interface PickedSource {
  token: string;
  name: string;
}
export type PickKind = "assets" | "preview" | "poster";

/** A new item: fields and the tokens of what was picked. */
export interface NewResource extends ResourceItemFields {
  catalogId: string;
  name: string;
  assets?: string;
  preview?: string;
  poster?: string;
}

export interface ResourcesClient {
  /** The library as main keeps it: read once, then kept current by Orbit's
   *  own and agents' changes (cheap; no folder is read). */
  load(): Promise<ResourcesView>;
  /** Reads the library folder again: items laid out outside Orbit appear. */
  refresh(): Promise<ResourcesView>;
  execute(command: ResourcesCommand): Promise<ResourcesView>;
  /** Lets the page drop the decoded pictures it no longer shows (played
   *  GIFs stay decoded in the page's image cache otherwise). */
  releaseImages(): void;
  /** The files of one item, for its open card. */
  files(catalogId: string, itemId: string): Promise<ResourceFile[]>;
  /** Opens a file dialog: a folder of asset files, a preview or a poster. */
  pick(kind: PickKind): Promise<PickedSource | null>;
  /** Copies the picked files into a new item folder with its manifest. */
  createItem(
    input: NewResource,
  ): Promise<{ snapshot: ResourcesView; itemId: string }>;
  /** Replaces an item's preview or poster with a picked file. */
  replaceMedia(
    catalogId: string,
    itemId: string,
    role: "preview" | "poster",
    token: string,
  ): Promise<ResourcesView>;
  /** The catalog's instruction.md ("" when it has none). */
  instruction(catalogId: string): Promise<string>;
  /** Opens the library, a catalog or an item folder in the file manager. */
  reveal(catalogId?: string, itemId?: string): Promise<void>;
}

declare global {
  interface Window {
    resources: ResourcesClient;
  }
}
