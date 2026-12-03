import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { clipboard, nativeImage, shell } from "electron";
import type { FileStoragePort, ImportedFile } from "../contracts";
import { HASH_PATTERN, IMAGE_MIMES } from "../fileKinds";
export { HASH_PATTERN, IMAGE_MIMES };
const MAX_FILE = 100 * 1024 * 1024;
const executableExtensions = new Set([
  ".exe",
  ".com",
  ".bat",
  ".cmd",
  ".ps1",
  ".vbs",
  ".vbe",
  ".js",
  ".jse",
  ".msi",
  ".scr",
  ".lnk",
  ".url",
  ".hta",
  ".reg",
  ".wsf",
  ".dll",
]);
export async function hashFile(file: string) {
  const h = createHash("sha256");
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest("hex");
}
async function mimeType(file: string) {
  const h = await fsp.open(file, "r");
  try {
    const b = Buffer.alloc(16);
    await h.read(b, 0, 16, 0);
    if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
      return "image/png";
    if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "image/jpeg";
    if (/^GIF8[79]a$/.test(b.toString("ascii", 0, 6))) return "image/gif";
    if (
      b.toString("ascii", 0, 4) === "RIFF" &&
      b.toString("ascii", 8, 12) === "WEBP"
    )
      return "image/webp";
    return "application/octet-stream";
  } finally {
    await h.close();
  }
}
export class LocalFileStorage implements FileStoragePort {
  constructor(
    private readonly dataDir: string,
    private readonly log: (error: unknown) => void,
  ) {}
  async ingest(source: string, name?: string): Promise<ImportedFile> {
    if (!path.isAbsolute(source))
      throw new Error("Нужен абсолютный путь к файлу.");
    const st = await fsp.stat(source);
    if (!st.isFile() || st.size > MAX_FILE)
      throw new Error("Можно добавлять файлы размером до 100 МБ.");
    const hash = await hashFile(source),
      destination = path.join(this.dataDir, "attachments", hash),
      mime = await mimeType(source);
    if (!fs.existsSync(destination))
      await fsp.copyFile(source, destination, fs.constants.COPYFILE_EXCL);
    const hasPreview = await this.imagePreview(hash, mime);
    return {
      hash,
      name: path.basename(name || source),
      size: st.size,
      mime,
      hasPreview,
    };
  }
  /** Makes the reduced PNG of a stored image below 25 MB (kept if it
   *  exists); false for other files or an image Electron cannot decode. */
  async imagePreview(hash: string, mime: string) {
    if (!HASH_PATTERN.test(hash)) return false;
    const original = path.join(this.dataDir, "attachments", hash),
      previewPath = path.join(this.dataDir, "previews", hash + ".png");
    if (fs.existsSync(previewPath)) return true;
    if (!IMAGE_MIMES.has(mime) || !fs.existsSync(original)) return false;
    if (fs.statSync(original).size >= 25 * 1024 * 1024) return false;
    try {
      const image = nativeImage.createFromPath(original);
      if (image.isEmpty()) return false;
      const size = image.getSize();
      await fsp.mkdir(path.dirname(previewPath), { recursive: true });
      await fsp.writeFile(
        previewPath,
        image
          .resize({ width: Math.min(560, size.width), quality: "good" })
          .toPNG(),
      );
      return true;
    } catch (error) {
      this.log(error);
      return false;
    }
  }
  async pasteImage() {
    const entries = await clipboard.read(),
      entry = entries.find((e) => e.types.some((t) => IMAGE_MIMES.has(t)));
    if (!entry) return null;
    const blob = (await entry.getType(
      entry.types.find((t) => IMAGE_MIMES.has(t))!,
    )) as Blob;
    if (blob.size > MAX_FILE) throw new Error("Изображение слишком большое.");
    const image = nativeImage.createFromBuffer(
      Buffer.from(await blob.arrayBuffer()),
    );
    if (image.isEmpty()) return null;
    const bytes = image.toPNG();
    if (bytes.length > MAX_FILE)
      throw new Error("Изображение слишком большое.");
    const temp = path.join(
      this.dataDir,
      "runtime",
      "clipboard-" + randomUUID() + ".png",
    );
    await fsp.writeFile(temp, bytes);
    try {
      return await this.ingest(
        temp,
        "Image " + new Date().toISOString().slice(0, 10) + ".png",
      );
    } finally {
      await fsp.unlink(temp).catch(() => {});
    }
  }
  async open(file: ImportedFile) {
    const ext = path.extname(file.name).toLowerCase();
    if (executableExtensions.has(ext))
      throw new Error("Запуск программ и сценариев из вложений отключён.");
    if (!HASH_PATTERN.test(file.hash)) throw new Error("Некорректный файл.");
    const folder = path.join(this.dataDir, "opened");
    await fsp.mkdir(folder, { recursive: true });
    const destination = path.join(folder, file.hash + ext);
    await fsp.copyFile(
      path.join(this.dataDir, "attachments", file.hash),
      destination,
    );
    const error = await shell.openPath(destination);
    if (error) throw new Error("Windows не смогла открыть этот тип файла.");
  }
}
