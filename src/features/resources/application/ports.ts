// What the Resources use cases need from the disk; implemented by
// infrastructure/fsLibraryStore.ts on data/library.
import type { FolderFile } from "../domain/manifest";

/** One folder holding a manifest.json, read as it is. */
export interface RawItem {
  /** The folder inside its catalog, with "/" separators. */
  id: string;
  /** manifest.json as text, or why it could not be read. */
  manifest: { text: string } | { error: string };
  /** Every file of the folder (and below), relative to it. */
  files: FolderFile[];
}

export interface RawCatalog {
  id: string;
  /** catalog.json as text, when present. */
  settings: string | null;
  hasInstruction: boolean;
  items: RawItem[];
  /** Files under <catalog>/_Shared, relative to it. */
  shared: FolderFile[];
}

export interface LibraryStore {
  /** Absolute path of data/library. */
  root(): string;
  /** Every catalog folder with its items; the library may not exist yet. */
  read(): Promise<RawCatalog[]>;
  /** One catalog folder with its items (after it was made). */
  readCatalog(catalogId: string): Promise<RawCatalog>;
  /** One item folder (after a change to it); null when it holds no
   *  manifest.json (any more). */
  readItem(catalogId: string, itemId: string): Promise<RawItem | null>;
  /** Absolute path of a catalog or of an item folder in it. */
  locate(catalogId?: string, itemId?: string): string;
  readManifest(catalogId: string, itemId: string): Promise<string>;
  /** Replaces manifest.json atomically (a temporary file, then rename). */
  writeManifest(catalogId: string, itemId: string, text: string): Promise<void>;
  readInstruction(catalogId: string): Promise<string>;
  writeInstruction(catalogId: string, text: string): Promise<void>;
  /** "file" or "folder" for an absolute path outside the library, else null. */
  inspect(source: string): Promise<"file" | "folder" | null>;
  /**
   * Makes a new item folder: copies the content of an asset folder (with its
   * .meta files) and the picked previews under their new names, then writes
   * the manifest built from the copied files. Refuses an existing folder and
   * a folder inside another item; on any failure the new folder is removed.
   */
  createItem(
    catalogId: string,
    itemId: string,
    sources: { assets?: string; media: { from: string; name: string }[] },
    manifest: (files: (FolderFile & { guid?: string })[]) => string,
  ): Promise<void>;
  /** Copies a picture or video into an item folder as `name`. */
  putMedia(
    catalogId: string,
    itemId: string,
    from: string,
    name: string,
  ): Promise<void>;
  /** Removes one file directly in an item folder (a replaced preview). */
  removeMedia(catalogId: string, itemId: string, name: string): Promise<void>;
  /** Makes the catalog folder with catalog.json and instruction.md. */
  createCatalog(
    catalogId: string,
    settings: string,
    instruction: string,
  ): Promise<void>;
}
