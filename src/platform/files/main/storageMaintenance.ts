// Disk usage statistics and removal of attachment originals no system references.
import fs from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { StorageStats } from "../contracts";
import { referencedHashes, type FileReferenceSource } from "./references";
import { HASH_PATTERN } from "./LocalFileStorage";
import { removeFilesIfUnused } from "./dataMaintenance";
import { folderSize } from "./dataUsage";

export interface StorageContext {
  dataDir: string;
  db: DatabaseSync;
  sources: readonly FileReferenceSource[];
}

export function storageStats(
  ctx: StorageContext,
  attachmentCount: number,
): StorageStats {
  const { dataDir } = ctx;
  const file = (name: string) => path.join(dataDir, name);
  const database = [
    "workspace.sqlite",
    "workspace.sqlite-wal",
    "workspace.sqlite-shm",
  ].reduce(
    (s, n) => s + (fs.existsSync(file(n)) ? fs.statSync(file(n)).size : 0),
    0,
  );
  const attachments = folderSize(file("attachments")),
    previews = folderSize(file("previews")),
    runtime = folderSize(file("runtime")) + folderSize(file("opened")),
    backups = folderSize(file("backups"));
  const referenced = referencedHashes(ctx.db, ctx.sources);
  let unused = 0,
    unusedCount = 0;
  for (const name of fs.readdirSync(file("attachments"))) {
    if (HASH_PATTERN.test(name) && !referenced.has(name)) {
      unused += fs.statSync(path.join(dataDir, "attachments", name)).size;
      unusedCount++;
    }
  }
  return {
    dataPath: dataDir,
    database,
    attachments,
    previews,
    runtime,
    backups,
    unused,
    unusedCount,
    total: database + attachments + previews + runtime + backups,
    attachmentCount,
  };
}

/** Deletes unreferenced originals, their previews and blob rows. */
export async function removeUnusedFiles(ctx: StorageContext) {
  const names = fs
    .readdirSync(path.join(ctx.dataDir, "attachments"))
    .filter((name) => HASH_PATTERN.test(name));
  await removeFilesIfUnused(
    { dataDir: ctx.dataDir, db: ctx.db, references: ctx.sources },
    names,
  );
}
