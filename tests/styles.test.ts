import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const files = [
  "src/renderer/styles.css",
  "src/features/constellations/ui/constellations.css",
];
const HEX = /#[0-9a-fA-F]{3,8}\b/g;
const TOKEN = /^\s*--[a-z0-9-]+-\d{2}:\s*#[0-9a-fA-F]{3,8};\s*$/;

test("Цвета в CSS берутся только из токенов", () => {
  for (const file of files) {
    const lines = fs.readFileSync(path.resolve(file), "utf8").split("\n");
    const raw = lines
      .map((line, i) => ({ line: line.trim(), at: `${file}:${i + 1}` }))
      .filter(({ line }) => HEX.test(line) && !TOKEN.test(line));
    HEX.lastIndex = 0;
    assert.deepEqual(
      raw.map((r) => `${r.at} ${r.line}`),
      [],
      "Use a color token (var(--gray-07) etc.) instead of a literal color",
    );
  }
});
