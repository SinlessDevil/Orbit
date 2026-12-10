// The snapshot the window and agents read, built from what the store found:
// the whole library, or one catalog or one item read again after a change
// (the rest of the snapshot stays as it was).
import { z } from "zod";
import type {
  ResourceCatalog,
  ResourceItem,
  ResourcesSnapshot,
  ResourcesView,
} from "../contracts";
import { sharedUsage, toItem } from "../domain/manifest";
import { parseManifest } from "../domain/manifestSchema";
import type { RawCatalog, RawItem } from "./ports";

type Problem = ResourceCatalog["problems"][number];

/** Why a manifest or a command was refused, in one line. */
export function reasonOf(error: unknown) {
  return error instanceof z.ZodError
    ? error.issues
        .map((i) => (i.path.join(".") || "manifest") + ": " + i.message)
        .join("; ")
    : error instanceof Error
      ? error.message
      : String(error);
}

/** An item, or why its folder could not be read. */
function itemOf(
  catalogId: string,
  raw: RawItem,
): { item: ResourceItem } | { problem: Problem } {
  if ("error" in raw.manifest)
    return { problem: { folder: raw.id, reason: raw.manifest.error } };
  try {
    const manifest = parseManifest(raw.manifest.text);
    return { item: toItem(catalogId, raw.id, manifest, raw.files) };
  } catch (e) {
    return { problem: { folder: raw.id, reason: reasonOf(e) } };
  }
}

const byPackAndName = (a: ResourceItem, b: ResourceItem) =>
  (a.pack ?? "").localeCompare(b.pack ?? "") || a.name.localeCompare(b.name);

export function toCatalog(raw: RawCatalog): ResourceCatalog {
  const items: ResourceItem[] = [],
    problems: Problem[] = [];
  for (const entry of raw.items) {
    const read = itemOf(raw.id, entry);
    if ("item" in read) items.push(read.item);
    else problems.push(read.problem);
  }
  items.sort(byPackAndName);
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

export function toSnapshot(
  path: string,
  catalogs: readonly RawCatalog[],
): ResourcesSnapshot {
  return {
    path,
    catalogs: catalogs
      .map(toCatalog)
      .sort((a, b) => a.title.localeCompare(b.title)),
  };
}

/** What the window receives: items without their file lists, counted. */
export function toView(snapshot: ResourcesSnapshot): ResourcesView {
  return {
    path: snapshot.path,
    catalogs: snapshot.catalogs.map((c) => ({
      ...c,
      items: c.items.map(({ files, ...item }) => ({
        ...item,
        fileCount: files.length,
        sharedFileCount: files.filter((f) => f.shared).length,
      })),
    })),
  };
}

/** The snapshot with one catalog added or replaced. */
export function withCatalog(
  snapshot: ResourcesSnapshot,
  catalog: ResourceCatalog,
): ResourcesSnapshot {
  return {
    ...snapshot,
    catalogs: [
      ...snapshot.catalogs.filter((c) => c.id !== catalog.id),
      catalog,
    ].sort((a, b) => a.title.localeCompare(b.title)),
  };
}

/**
 * The snapshot with one item folder read again: changed, added, now broken
 * or (null) no longer an item. The catalog's shared-file uses follow.
 */
export function withItem(
  snapshot: ResourcesSnapshot,
  catalogId: string,
  itemId: string,
  raw: RawItem | null,
): ResourcesSnapshot {
  const catalog = snapshot.catalogs.find((c) => c.id === catalogId);
  if (!catalog) return snapshot;
  const items = catalog.items.filter((i) => i.id !== itemId),
    problems = catalog.problems.filter((p) => p.folder !== itemId);
  if (raw) {
    const read = itemOf(catalogId, raw);
    if ("item" in read) items.push(read.item);
    else problems.push(read.problem);
  }
  items.sort(byPackAndName);
  return withCatalog(snapshot, {
    ...catalog,
    items,
    problems,
    shared: sharedUsage(catalog.shared, items),
  });
}
