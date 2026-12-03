// Cleaning one data category at a time: history (records first, then the
// files only they kept), the reproducible cache (previews are rebuilt from the
// originals right away), chosen backups, and a section's archive or all of
// its data (after a backup, through the section's own command). A file still
// referenced anywhere is never deleted.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { referencedHashes, type FileReferenceSource } from "./references";
import {
  fileCategories,
  isBackupName,
  type DataUsageSource,
} from "./dataUsage";
import { HASH_PATTERN } from "../fileKinds";
import type { DataSection } from "../contracts";

export interface MaintenanceContext {
  dataDir: string;
  db: DatabaseSync;
  /** Every reference to stored files (the backup/cleanup registry). */
  references: readonly FileReferenceSource[];
  sources: readonly DataUsageSource[];
}

/** Deletes these originals, their previews and blob rows if nothing
 *  references them any more. Returns how many were deleted. */
export async function removeFilesIfUnused(
  ctx: Pick<MaintenanceContext, "dataDir" | "db" | "references">,
  hashes: Iterable<string>,
) {
  const referenced = referencedHashes(ctx.db, ctx.references);
  let removed = 0;
  for (const hash of hashes) {
    if (!HASH_PATTERN.test(hash) || referenced.has(hash)) continue;
    await fsp
      .unlink(path.join(ctx.dataDir, "attachments", hash))
      .catch(() => {});
    await fsp
      .unlink(path.join(ctx.dataDir, "previews", hash + ".png"))
      .catch(() => {});
    ctx.db.prepare("DELETE FROM blobs WHERE hash=?").run(hash);
    removed++;
  }
  return removed;
}

/** Clears every section's history in one transaction, then the files only
 *  the history kept. Content, completion and checklists stay as they are. */
export async function clearHistory(ctx: MaintenanceContext) {
  const { history } = fileCategories(ctx.db, ctx.sources);
  ctx.db.exec("BEGIN IMMEDIATE");
  try {
    for (const source of ctx.sources) source.clearHistory(ctx.db);
    ctx.db.exec("COMMIT");
  } catch (e) {
    ctx.db.exec("ROLLBACK");
    throw e;
  }
  return removeFilesIfUnused(ctx, history);
}

/** Makes the preview of one stored file again; false when it has none. */
export type PreviewMaker = (hash: string, mime: string) => Promise<boolean>;

/**
 * Empties the cache: copies opened in other programs (a copy still open there
 * stays) and every preview, then rebuilds the previews of referenced files.
 */
export async function clearCache(
  ctx: Pick<MaintenanceContext, "dataDir" | "db" | "references">,
  makePreview: PreviewMaker,
) {
  let kept = 0;
  for (const folder of ["opened", "previews"]) {
    const dir = path.join(ctx.dataDir, folder);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir))
      await fsp.unlink(path.join(dir, name)).catch(() => kept++);
  }
  const referenced = referencedHashes(ctx.db, ctx.references);
  const rows = ctx.db
    .prepare("SELECT hash, mime FROM blobs WHERE hasPreview=1")
    .all() as { hash: string; mime: string }[];
  let rebuilt = 0;
  for (const row of rows)
    if (referenced.has(row.hash) && (await makePreview(row.hash, row.mime)))
      rebuilt++;
  return { rebuilt, kept };
}

/** Deletes chosen backups from the data folder's backups/. */
export async function deleteBackups(dataDir: string, names: string[]) {
  const folder = path.join(dataDir, "backups");
  for (const name of names) {
    if (!isBackupName(name)) throw new Error("Некорректное имя копии.");
    await fsp.unlink(path.join(folder, name));
  }
}

/** What a section removes: its archive (and trash) or all of its data. */
export type RemovalKind = "archive" | "all";
/** One section's removal command, run by the composition root. */
export interface SectionRemoval {
  section: DataSection;
  remove(kind: RemovalKind): void;
}

/**
 * Removes the archive or all data of the chosen sections: first a ZIP backup
 * into backups/ (so the step can be undone by restoring it), then each
 * section's own command, then the files nothing refers to any more among
 * those the sections had. Returns the backup's path.
 */
export async function removeSectionData(
  ctx: MaintenanceContext & {
    removals: readonly SectionRemoval[];
    writeBackup: (destination: string) => Promise<void>;
    stamp: string;
  },
  kind: RemovalKind,
  sections: readonly DataSection[],
) {
  const chosen = ctx.removals.filter((r) => sections.includes(r.section));
  if (!chosen.length) throw new Error("Не выбран ни один раздел.");
  const backup = path.join(
    ctx.dataDir,
    "backups",
    `before-${kind === "all" ? "delete" : "archive-purge"}-${ctx.stamp}.room.zip`,
  );
  await fsp.mkdir(path.dirname(backup), { recursive: true });
  await ctx.writeBackup(backup);
  const files = new Set<string>();
  for (const source of ctx.sources)
    if (sections.includes(source.section)) {
      const f = source.files(ctx.db);
      [...f.active, ...f.archived, ...f.history].forEach((h) => files.add(h));
    }
  for (const removal of chosen) removal.remove(kind);
  await removeFilesIfUnused(ctx, files);
  return backup;
}
