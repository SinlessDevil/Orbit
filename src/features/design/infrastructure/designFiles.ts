// Design files in the shared storage (main process): .fig bytes from the
// editor are written to a temporary file and stored by SHA-256 like any
// attachment; the blank document comes with the bundled editor. The picture
// inside each .fig goes to the shared previews (room://media/<hash>?preview=1).
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { LocalFileStorage } from "../../../platform/files/main/LocalFileStorage";
import { HASH_PATTERN } from "../../../platform/files/main/LocalFileStorage";
import type { DesignFilesPort, ImportedFile } from "../application/ports";
import { figThumbnail } from "./figThumbnail";

const FIG_MIME = "application/x-figma";

export function createDesignFiles(
  storage: LocalFileStorage,
  dataDir: string,
  blankPath: () => string,
  log: (error: unknown) => void,
): DesignFilesPort {
  const original = (hash: string) => {
    if (!HASH_PATTERN.test(hash)) throw new Error("Некорректный файл.");
    return path.join(dataDir, "attachments", hash);
  };
  /** Writes the .fig's picture to the previews; a broken file just has none. */
  const extractPreview = async (hash: string) => {
    const preview = path.join(dataDir, "previews", hash + ".png");
    if (fs.existsSync(preview)) return true;
    try {
      const png = await figThumbnail(original(hash));
      if (!png) return false;
      await fsp.mkdir(path.dirname(preview), { recursive: true });
      await fsp.writeFile(preview, png);
      return true;
    } catch (error) {
      log(error);
      return false;
    }
  };
  const asFig = async (
    file: ImportedFile,
    name: string,
  ): Promise<ImportedFile> => ({
    ...file,
    name,
    mime: FIG_MIME,
    hasPreview: await extractPreview(file.hash),
  });
  const store = async (bytes: Uint8Array, name: string) => {
    const temp = path.join(
      dataDir,
      "runtime",
      "design-" + randomUUID() + ".fig",
    );
    await fsp.mkdir(path.dirname(temp), { recursive: true });
    await fsp.writeFile(temp, bytes);
    try {
      return asFig(await storage.ingest(temp, name), name);
    } finally {
      await fsp.unlink(temp).catch(() => {});
    }
  };
  return {
    blank: async () => {
      const file = blankPath();
      if (!fs.existsSync(file))
        throw new Error(
          "Редактор дизайна не собран: выполните npm run build:design-editor.",
        );
      return store(await fsp.readFile(file), "blank.fig");
    },
    store,
    ingest: async (source) => {
      if (!/\.fig$/i.test(source))
        throw new Error("Можно импортировать только файлы .fig.");
      const file = await storage.ingest(source);
      return asFig(file, file.name);
    },
    read: async (hash) => new Uint8Array(await fsp.readFile(original(hash))),
    copyTo: (hash, destination) => fsp.copyFile(original(hash), destination),
    extractPreview,
  };
}
