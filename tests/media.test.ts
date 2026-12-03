import test from "node:test";
import assert from "node:assert/strict";
import { thumbnailUrl } from "../src/platform/files/presentation/media";

const hash = "a".repeat(64);

test("Миниатюра: сохранённое превью, иначе оригинал WebP/GIF, иначе нет", () => {
  assert.equal(
    thumbnailUrl(hash, { mime: "image/png", size: 10, hasPreview: true }),
    `room://media/${hash}?preview=1`,
  );
  assert.equal(
    thumbnailUrl(hash, { mime: "image/webp", size: 10, hasPreview: false }),
    `room://media/${hash}?preview=0`,
  );
  assert.equal(
    thumbnailUrl(hash, { mime: "image/png", size: 10, hasPreview: false }),
    null,
  );
  assert.equal(
    thumbnailUrl(hash, {
      mime: "image/webp",
      size: 26 * 1024 * 1024,
      hasPreview: false,
    }),
    null,
  );
  assert.equal(
    thumbnailUrl(hash, { mime: "text/plain", size: 10, hasPreview: false }),
    null,
  );
});
