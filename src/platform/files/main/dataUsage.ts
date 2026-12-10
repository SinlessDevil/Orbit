// The data overview: which stored files belong to main data, archive and
// trash, history or nothing, and the history each section can clear. Each
// section reports its own files and counts (DataUsageSource); a file shared by
// several categories counts once, in the first of main → archive → history.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type {
  BackupFile,
  DataSection,
  DataUsage,
  FileGroup,
} from "../contracts";
import { HASH_PATTERN } from "../fileKinds";

export interface SectionFiles {
  /** Files of items in use, templates included. */
  active: string[];
  /** Files of archived or trashed items. */
  archived: string[];
  /** Files only the history keeps (earlier saves). */
  history: string[];
}
export interface DataUsageSource {
  section: DataSection;
  files(db: DatabaseSync): SectionFiles;
  /** Archived and trashed items (boards, lists, cards, worlds, notes, designs). */
  archivedItems(db: DatabaseSync): number;
  /** History records (card events, note versions, design saves). */
  historyEntries(db: DatabaseSync): number;
  /** Deletes the history records; content and state stay as they are. */
  clearHistory(db: DatabaseSync): void;
}

export interface DataUsageContext {
  dataDir: string;
  db: DatabaseSync;
  sources: readonly DataUsageSource[];
}

/** Bytes of every file under a folder (0 when it does not exist). Links are
 *  not followed; subfolders are walked with a list, not recursion. */
export function folderSize(folder: string): number {
  let bytes = 0;
  const pending = [folder];
  while (pending.length) {
    const current = pending.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const p = path.join(current, e.name);
      try {
        if (e.isFile()) bytes += fs.statSync(p).size;
        else if (e.isDirectory() && !e.isSymbolicLink()) pending.push(p);
      } catch {}
    }
  }
  return bytes;
}

/** folderSize without blocking the main process: for a large folder such as
 *  the Resources library (thousands of files). A folder's files are
 *  measured together. */
export async function folderSizeAsync(folder: string): Promise<number> {
  let bytes = 0;
  const pending = [folder];
  while (pending.length) {
    const current = pending.pop()!;
    const entries = await fsp
      .readdir(current, { withFileTypes: true })
      .catch(() => [] as fs.Dirent[]);
    const sizes = await Promise.all(
      entries.map((e) => {
        const p = path.join(current, e.name);
        if (e.isDirectory() && !e.isSymbolicLink()) pending.push(p);
        return e.isFile()
          ? fsp.stat(p).then(
              (st) => st.size,
              () => 0,
            )
          : 0;
      }),
    );
    for (const size of sizes) bytes += size;
  }
  return bytes;
}

/** Backups in the data folder: ZIP copies and raw copies before migrations. */
export function listBackups(dataDir: string): BackupFile[] {
  const folder = path.join(dataDir, "backups");
  if (!fs.existsSync(folder)) return [];
  return fs
    .readdirSync(folder, { withFileTypes: true })
    .filter((e) => e.isFile() && isBackupName(e.name))
    .map((e) => {
      const st = fs.statSync(path.join(folder, e.name));
      return {
        name: e.name,
        size: st.size,
        modifiedAt: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
}
/** A plain file name of a backup (no folders), as listBackups shows it. */
export function isBackupName(name: string) {
  return (
    name === path.basename(name) &&
    !name.startsWith(".") &&
    /\.(zip|sqlite)$/i.test(name)
  );
}

/** Splits stored files by category; a file counts in its first category. */
export function fileCategories(
  db: DatabaseSync,
  sources: readonly DataUsageSource[],
) {
  const active = new Set<string>(),
    archived = new Set<string>(),
    history = new Set<string>();
  for (const source of sources) {
    const files = source.files(db);
    files.active.forEach((h) => active.add(h));
    files.archived.forEach((h) => archived.add(h));
    files.history.forEach((h) => history.add(h));
  }
  for (const h of active) archived.delete(h);
  for (const h of [...active, ...archived]) history.delete(h);
  return { active, archived, history };
}

/** The data overview; the library is measured without blocking main. */
export async function dataUsage(ctx: DataUsageContext): Promise<DataUsage> {
  const { dataDir, db, sources } = ctx;
  const file = (name: string) => path.join(dataDir, name);
  const database = [
    "workspace.sqlite",
    "workspace.sqlite-wal",
    "workspace.sqlite-shm",
  ].reduce(
    (s, n) => s + (fs.existsSync(file(n)) ? fs.statSync(file(n)).size : 0),
    0,
  );
  const sizes = new Map<string, number>();
  const folder = file("attachments");
  if (fs.existsSync(folder))
    for (const name of fs.readdirSync(folder))
      if (HASH_PATTERN.test(name))
        sizes.set(name, fs.statSync(path.join(folder, name)).size);
  const group = (hashes: Iterable<string>): FileGroup => {
    let count = 0,
      bytes = 0;
    for (const h of hashes) {
      const size = sizes.get(h);
      if (size === undefined) continue;
      count++;
      bytes += size;
    }
    return { count, bytes };
  };
  const { active, archived, history } = fileCategories(db, sources);
  const referenced = new Set([...active, ...archived, ...history]);
  const bySection = (count: (s: DataUsageSource) => number) =>
    Object.fromEntries(
      (["tasks", "notes", "worlds", "design"] as DataSection[]).map((key) => [
        key,
        sources
          .filter((s) => s.section === key)
          .reduce((sum, s) => sum + count(s), 0),
      ]),
    ) as Record<DataSection, number>;
  const backups = listBackups(dataDir);
  // Database counts first, while nothing else runs; then the library.
  const archiveItems = bySection((s) => s.archivedItems(db)),
    historyEntries = bySection((s) => s.historyEntries(db));
  const library = await folderSizeAsync(file("library"));
  const usage: DataUsage = {
    dataPath: dataDir,
    total: 0,
    database,
    main: group(active),
    archive: {
      ...group(archived),
      items: archiveItems,
    },
    history: {
      ...group(history),
      entries: historyEntries,
    },
    unused: group([...sizes.keys()].filter((h) => !referenced.has(h))),
    cache: {
      previews: folderSize(file("previews")),
      opened: folderSize(file("opened")),
    },
    runtime: folderSize(file("runtime")),
    library,
    backups,
  };
  usage.total =
    database +
    folderSize(folder) +
    usage.cache.previews +
    usage.cache.opened +
    usage.runtime +
    usage.library +
    folderSize(file("backups"));
  return usage;
}
