// Image previews of the design editor kept between openings. The editor makes
// a small copy of each image it shows at a distance, which means decoding the
// original; on a design with many images that is most of the time it takes to
// open. A copy is asked for by the SHA-256 of the image's bytes and its edge,
// and the editor computes that hash itself, so a copy always matches its image.
// A cache, not user data: reproducible from the .fig, kept under data/runtime
// (outside backups), bounded, and a damaged file is simply not found.
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { DesignImagePreview, DesignImagePreviewKey } from "../contracts";

/** Kept copies above this size drop the oldest ones. */
export const IMAGE_PREVIEW_CACHE_BYTES = 256 * 1024 * 1024;
const MAGIC = 0x3150574d; // "MWP1"
const HEADER = 12;

export interface ImagePreviewCache {
  load(key: DesignImagePreviewKey): Promise<DesignImagePreview | null>;
  keep(key: DesignImagePreviewKey, preview: DesignImagePreview): Promise<void>;
}

export function createImagePreviewCache(
  dir: string,
  limit = IMAGE_PREVIEW_CACHE_BYTES,
  log: (error: unknown) => void = () => {},
): ImagePreviewCache {
  const file = (key: DesignImagePreviewKey) =>
    path.join(dir, key.hash + "-" + key.edge + ".bin");
  let total: number | null = null;
  let trimming = false;
  const measure = async () => {
    if (total !== null) return total;
    const entries = await fsp.readdir(dir).catch(() => [] as string[]);
    let sum = 0;
    for (const name of entries)
      sum +=
        (await fsp.stat(path.join(dir, name)).catch(() => null))?.size ?? 0;
    return (total = sum);
  };
  /** Drops the least recently used copies down to three quarters of the limit. */
  const trim = async () => {
    if (trimming || (await measure()) <= limit) return;
    trimming = true;
    try {
      const names = await fsp.readdir(dir);
      const files = (
        await Promise.all(
          names.map(async (name) => {
            const stat = await fsp.stat(path.join(dir, name)).catch(() => null);
            return stat && { name, size: stat.size, used: stat.mtimeMs };
          }),
        )
      ).filter((f) => f !== null);
      files.sort((a, b) => a.used - b.used);
      let sum = files.reduce((s, f) => s + f.size, 0);
      for (const f of files) {
        if (sum <= limit * 0.75) break;
        await fsp.unlink(path.join(dir, f.name)).catch(() => {});
        sum -= f.size;
      }
      total = sum;
    } finally {
      trimming = false;
    }
  };
  return {
    async load(key) {
      const target = file(key);
      let data: Buffer;
      try {
        data = await fsp.readFile(target);
      } catch {
        return null;
      }
      if (data.length <= HEADER || data.readUInt32LE(0) !== MAGIC) {
        await fsp.unlink(target).catch(() => {});
        return null;
      }
      // Touched as used, so the copies in use are the last ones dropped.
      const now = new Date();
      void fsp.utimes(target, now, now).catch(() => {});
      return {
        originalWidth: data.readUInt32LE(4),
        originalHeight: data.readUInt32LE(8),
        bytes: new Uint8Array(data.subarray(HEADER)),
      };
    },
    async keep(key, preview) {
      const target = file(key);
      if (fs.existsSync(target)) return;
      const header = Buffer.alloc(HEADER);
      header.writeUInt32LE(MAGIC, 0);
      header.writeUInt32LE(preview.originalWidth, 4);
      header.writeUInt32LE(preview.originalHeight, 8);
      await fsp.mkdir(dir, { recursive: true });
      const temp = target + "." + randomUUID() + ".tmp";
      try {
        await fsp.writeFile(temp, Buffer.concat([header, preview.bytes]));
        await fsp.rename(temp, target);
      } catch (error) {
        await fsp.unlink(temp).catch(() => {});
        log(error);
        return;
      }
      if (total !== null) total += HEADER + preview.bytes.length;
      await trim().catch(log);
    },
  };
}
