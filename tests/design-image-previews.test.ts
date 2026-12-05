// The design editor's image copies kept between openings: a cache under
// data/runtime that returns what was kept, forgets damaged files and stays
// under its size by dropping the least recently used copies.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createImagePreviewCache } from "../src/features/design/infrastructure/imagePreviewCache";

const hash = (n: number) => n.toString(16).padStart(64, "0");
const copy = (size: number, fill = 7) => ({
  bytes: new Uint8Array(size).fill(fill),
  originalWidth: 2000,
  originalHeight: 1500,
});

function withDir(run: (dir: string) => Promise<void>) {
  return async () => {
    const dir = path.resolve("work", "design-previews-" + randomUUID());
    try {
      await run(dir);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
}

test(
  "a kept copy comes back with the original's size, per edge",
  withDir(async (dir) => {
    const cache = createImagePreviewCache(dir);
    assert.equal(await cache.load({ hash: hash(1), edge: 256 }), null);
    await cache.keep({ hash: hash(1), edge: 256 }, copy(100));
    const kept = await cache.load({ hash: hash(1), edge: 256 });
    assert.deepEqual(kept, copy(100));
    assert.equal(await cache.load({ hash: hash(1), edge: 512 }), null);
    // A second opening reads the same folder.
    assert.deepEqual(
      await createImagePreviewCache(dir).load({ hash: hash(1), edge: 256 }),
      copy(100),
    );
  }),
);

test(
  "a damaged file is not found and is removed",
  withDir(async (dir) => {
    const cache = createImagePreviewCache(dir);
    await cache.keep({ hash: hash(2), edge: 128 }, copy(10));
    const file = path.join(dir, hash(2) + "-128.bin");
    fs.writeFileSync(file, "not a copy");
    assert.equal(await cache.load({ hash: hash(2), edge: 128 }), null);
    assert.equal(fs.existsSync(file), false);
  }),
);

test(
  "over its size the cache drops the least recently used copies",
  withDir(async (dir) => {
    const cache = createImagePreviewCache(dir, 1000);
    for (let i = 0; i < 4; i++) {
      await cache.keep({ hash: hash(10 + i), edge: 128 }, copy(200, i));
      // Distinct times, oldest first; the first copy is then used again.
      const at = new Date(Date.now() - (10 - i) * 60_000);
      fs.utimesSync(path.join(dir, hash(10 + i) + "-128.bin"), at, at);
    }
    const now = new Date();
    fs.utimesSync(path.join(dir, hash(10) + "-128.bin"), now, now);
    await cache.keep({ hash: hash(20), edge: 128 }, copy(200));
    const left = fs.readdirSync(dir).sort();
    const size = left.reduce(
      (sum, name) => sum + fs.statSync(path.join(dir, name)).size,
      0,
    );
    assert.ok(size <= 750, "trimmed to three quarters: " + size);
    assert.ok(left.includes(hash(10) + "-128.bin"), "the copy in use stays");
    assert.ok(left.includes(hash(20) + "-128.bin"), "the new copy stays");
    assert.ok(!left.includes(hash(11) + "-128.bin"), "the oldest goes");
  }),
);
