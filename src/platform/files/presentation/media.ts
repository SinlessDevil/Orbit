export const mediaUrl = (hash: string, preview = true) =>
  `room://media/${hash}?preview=${preview ? "1" : "0"}`;

/** Formats the renderer decodes itself, although main makes no PNG preview
 *  for them (Electron's nativeImage cannot read WebP). */
const BROWSER_IMAGES = new Set(["image/webp", "image/gif"]);
const MAX_ORIGINAL_THUMB = 25 * 1024 * 1024;

/** Image to show as a thumbnail: the stored preview, or the original for a
 *  browser-decodable image without one; null when the file has no picture. */
export function thumbnailUrl(
  hash: string,
  file: { mime: string; size: number; hasPreview: boolean },
): string | null {
  if (file.hasPreview) return mediaUrl(hash);
  if (BROWSER_IMAGES.has(file.mime) && file.size <= MAX_ORIGINAL_THUMB)
    return mediaUrl(hash, false);
  return null;
}
