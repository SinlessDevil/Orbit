// Full-workspace ZIP backups: writing, safe extraction and restore staging.
// Format 2 = workspace.sqlite + manifest.json + referenced attachments/previews.
// The caller owns the live database connection and the final swap.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { DatabaseSync, backup as sqliteBackup } from "node:sqlite";
import * as yazl from "yazl";
import * as yauzl from "yauzl";
import {
  referencedFiles,
  type FileReferenceSource,
} from "../../files/main/references";
import { hashFile, HASH_PATTERN } from "../../files/main/LocalFileStorage";

export interface BackupContext {
  dataDir: string;
  sources: readonly FileReferenceSource[];
  /** Localizes user-visible error messages. */
  t: (message: string) => string;
}

const TASK_TABLES = [
  "boards",
  "lists",
  "cards",
  "checklists",
  "items",
  "labels",
  "card_labels",
  "blobs",
  "attachments",
  "comments",
  "activity",
  "settings",
];

export async function writeBackupArchive(
  ctx: BackupContext & { db: DatabaseSync; version: string },
  destination: string,
) {
  const { dataDir, t } = ctx;
  const stage = path.join(
    dataDir,
    "runtime",
    "backup-" + randomUUID() + ".sqlite",
  );
  try {
    await sqliteBackup(ctx.db, stage);
    const zip = new yazl.ZipFile();
    zip.addFile(stage, "workspace.sqlite");
    zip.addBuffer(
      Buffer.from(
        JSON.stringify({
          format: 2,
          application: "MyWorkspace",
          version: ctx.version,
          createdAt: new Date().toISOString(),
        }),
      ),
      "manifest.json",
    );
    const snapshotDb = new DatabaseSync(stage, { readOnly: true });
    let inventory;
    try {
      inventory = referencedFiles(snapshotDb, ctx.sources);
    } finally {
      snapshotDb.close();
    }
    for (const b of inventory) {
      if (!HASH_PATTERN.test(b.hash))
        throw new Error(t("Повреждён идентификатор вложения."));
      zip.addFile(
        path.join(dataDir, "attachments", b.hash),
        "attachments/" + b.hash,
      );
      const thumb = path.join(dataDir, "previews", b.hash + ".png");
      if (fs.existsSync(thumb))
        zip.addFile(thumb, "previews/" + b.hash + ".png");
    }
    const stream = fs.createWriteStream(destination + ".partial", {
      flags: "w",
    });
    const done = pipeline(zip.outputStream, stream);
    zip.on("error", (e) => stream.destroy(e));
    zip.end();
    await done;
    await fsp.rename(destination + ".partial", destination);
  } finally {
    await fsp.unlink(stage).catch(() => {});
    await fsp.unlink(destination + ".partial").catch(() => {});
  }
}

/** Extracts only known entry names, with size, count and symlink limits. */
export async function extractBackup(
  file: string,
  stage: string,
  t: BackupContext["t"],
) {
  await fsp.mkdir(stage, { recursive: true });
  return new Promise<void>((resolve, reject) => {
    yauzl.open(
      file,
      { lazyEntries: true, validateEntrySizes: true },
      (err, zip) => {
        if (err || !zip) return reject(err);
        let total = 0,
          count = 0;
        const seen = new Set<string>();
        const abort = (e: unknown) => {
          zip.close();
          reject(e);
        };
        zip.on("error", abort);
        zip.on("end", resolve);
        zip.on("entry", async (entry) => {
          try {
            const name = entry.fileName;
            if (
              !/^(workspace\.sqlite|manifest\.json|attachments\/[a-f0-9]{64}|previews\/[a-f0-9]{64}\.png)$/.test(
                name,
              ) ||
              seen.has(name)
            )
              throw new Error(
                t("Архив содержит недопустимый или повторяющийся путь."),
              );
            seen.add(name);
            total += entry.uncompressedSize;
            if (
              ++count > 100000 ||
              total > 4 * 1024 ** 3 ||
              entry.uncompressedSize > 512 * 1024 ** 2 ||
              ((entry.externalFileAttributes >>> 16) & 0o170000) === 0o120000
            )
              throw new Error(
                t("Архив превышает допустимый размер или содержит ссылку."),
              );
            const target = path.join(stage, ...name.split("/"));
            await fsp.mkdir(path.dirname(target), { recursive: true });
            zip.openReadStream(entry, async (err, stream) => {
              if (err || !stream) return abort(err);
              try {
                let actual = 0;
                const limiter = new Transform({
                  transform(chunk, _encoding, callback) {
                    actual += chunk.length;
                    if (actual > entry.uncompressedSize)
                      callback(
                        new Error(t("Некорректный размер файла в архиве.")),
                      );
                    else callback(null, chunk);
                  },
                });
                await pipeline(
                  stream,
                  limiter,
                  fs.createWriteStream(target, { flags: "wx" }),
                );
                zip.readEntry();
              } catch (e) {
                abort(e);
              }
            });
          } catch (e) {
            abort(e);
          }
        });
        zip.readEntry();
      },
    );
  });
}

/**
 * Validates an extracted backup and copies its verified attachments into the
 * data directory. Returns the staged database path; does not touch the live db.
 */
export async function stageRestore(
  ctx: BackupContext,
  stage: string,
): Promise<string> {
  const { dataDir, t } = ctx;
  const manifest = JSON.parse(
    await fsp.readFile(path.join(stage, "manifest.json"), "utf8"),
  );
  if (
    ![1, 2].includes(manifest.format) ||
    manifest.application !== "MyWorkspace"
  )
    throw new Error(t("Это не резервная копия MyWorkspace."));
  const dbPath = path.join(stage, "workspace.sqlite");
  const probe = new DatabaseSync(dbPath, { readOnly: true });
  try {
    if (
      (
        probe.prepare("PRAGMA integrity_check").get() as {
          integrity_check: string;
        }
      ).integrity_check !== "ok" ||
      probe.prepare("PRAGMA foreign_key_check").all().length ||
      ![1, 2, 3, 4, 5, 6].includes(
        Number(probe.prepare("PRAGMA user_version").get()?.user_version),
      )
    )
      throw new Error(t("Резервная копия повреждена или имеет другую версию."));
    if (
      probe
        .prepare(
          "SELECT name FROM sqlite_master WHERE type IN ('trigger','view')",
        )
        .all().length
    )
      throw new Error(t("Архив содержит неподдерживаемую структуру базы."));
    for (const table of TASK_TABLES)
      probe.prepare("SELECT * FROM " + table + " LIMIT 1").all();
    for (const source of ctx.sources) source.validate(probe);
    for (const b of referencedFiles(probe, ctx.sources)) {
      if (!HASH_PATTERN.test(b.hash))
        throw new Error(t("Некорректное вложение в резервной копии."));
      const source = path.join(stage, "attachments", b.hash);
      if ((await hashFile(source)) !== b.hash)
        throw new Error(t("Вложение в архиве повреждено."));
      const dest = path.join(dataDir, "attachments", b.hash);
      if (!fs.existsSync(dest))
        await fsp.copyFile(source, dest, fs.constants.COPYFILE_EXCL);
      const preview = path.join(stage, "previews", b.hash + ".png");
      if (fs.existsSync(preview))
        await fsp.copyFile(
          preview,
          path.join(dataDir, "previews", b.hash + ".png"),
        );
    }
  } finally {
    probe.close();
  }
  return dbPath;
}

/** Removes only known extracted regular files; failed restores stay for diagnosis. */
export async function removeRestoreStage(stage: string) {
  for (const dir of ["attachments", "previews"]) {
    const folder = path.join(stage, dir);
    if (fs.existsSync(folder)) {
      for (const entry of fs.readdirSync(folder))
        await fsp.unlink(path.join(folder, entry));
      await fsp.rmdir(folder);
    }
  }
  await fsp.unlink(path.join(stage, "manifest.json"));
  await fsp.rmdir(stage).catch(() => {});
}
