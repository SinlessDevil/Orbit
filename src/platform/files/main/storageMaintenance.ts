// Disk usage statistics and removal of attachment originals no system references.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { StorageStats } from "../../../shared/types";
import { referencedHashes, type FileReferenceSource } from "./references";
import { HASH_PATTERN } from "./LocalFileStorage";

export interface StorageContext {
  dataDir: string;
  db: DatabaseSync;
  sources: readonly FileReferenceSource[];
}

function sumFiles(folder: string): number {
  if (!fs.existsSync(folder)) return 0;
  let bytes = 0;
  for (const e of fs.readdirSync(folder, { withFileTypes: true })) {
    const p = path.join(folder, e.name);
    try {
      if (e.isFile()) bytes += fs.statSync(p).size;
      else if (e.isDirectory() && !e.isSymbolicLink()) bytes += sumFiles(p);
    } catch {}
  }
  return bytes;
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
  const attachments = sumFiles(file("attachments")),
    previews = sumFiles(file("previews")),
    runtime = sumFiles(file("runtime")) + sumFiles(file("opened")),
    backups = sumFiles(file("backups"));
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
  const referenced = referencedHashes(ctx.db, ctx.sources);
  for (const name of fs.readdirSync(path.join(ctx.dataDir, "attachments"))) {
    if (HASH_PATTERN.test(name) && !referenced.has(name)) {
      await fsp.unlink(path.join(ctx.dataDir, "attachments", name));
      await fsp
        .unlink(path.join(ctx.dataDir, "previews", name + ".png"))
        .catch(() => {});
      ctx.db.prepare("DELETE FROM blobs WHERE hash=?").run(name);
    }
  }
}
