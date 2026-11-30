import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { english } from "../src/shared/i18n";

// Russian phrases are translation keys. Renaming one in code without updating
// the English map would silently show Russian in the English UI; this catches it.
const CALL =
  /\b(?:translateText|translate|t)\(\s*"((?:[^"\\]|\\.)*[А-Яа-яЁё](?:[^"\\]|\\.)*)"/g;

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(p);
    return /\.(ts|tsx)$/.test(e.name) && !e.name.endsWith(".d.ts") ? [p] : [];
  });
}

test("Каждая русская строка интерфейса в t(...) есть в английском словаре", () => {
  const missing: string[] = [];
  for (const file of sourceFiles(path.resolve("src"))) {
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(CALL)) {
      const key = JSON.parse('"' + m[1] + '"');
      if (!Object.hasOwn(english, key))
        missing.push(path.relative(process.cwd(), file) + ": " + key);
    }
  }
  assert.deepEqual(missing, []);
});
