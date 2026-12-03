// What stored files are: SHA-256 names and the image types that get previews
// and are served as originals. No Electron, so pure code can use them.
export const IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
export const HASH_PATTERN = /^[a-f0-9]{64}$/;
