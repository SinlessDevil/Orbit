// Helpers for MyWorkspace's anchored edits to the OpenPencil checkout.
// An edit replaces one exact piece of their code ("anchor"); an edit whose
// result is already there is skipped, so applying twice changes nothing.
// A missing anchor means the pinned version changed: the build stops, and the
// --check mode lists every such change by name instead of stopping at one.
import fs from "node:fs";
import path from "node:path";

/** The import every change that tests the MyWorkspace flag needs. */
export const IMPORT = "import { IS_MYWORKSPACE } from '@/constants'\n";
/** Vue single-file components get the import at the top of their script. */
export const VUE_IMPORT = [
  '<script setup lang="ts">\n',
  '<script setup lang="ts">\n' + IMPORT,
];

/**
 * Creates the editing context for one checkout. With `check`, failures are
 * collected (and files are still written, so later anchors in the same file
 * are tested against the result) instead of thrown.
 */
export function createEditor(root, { check = false } = {}) {
  const failures = [];
  let change = "?";
  const read = (rel) =>
    fs.readFileSync(path.join(root, rel), "utf8").replace(/\r\n/g, "\n");
  const fail = (rel, message) => {
    const text = `${change}: ${rel}: ${message}`;
    if (!check) throw new Error(text);
    failures.push(text);
  };
  return {
    failures,
    /** Names the change the next edits belong to (shown in failures). */
    change(name) {
      change = name;
    },
    write(rel, content) {
      fs.writeFileSync(path.join(root, rel), content);
    },
    /** Replaces each [before, after] pair once, in order. */
    edit(rel, pairs) {
      let s;
      try {
        s = read(rel);
      } catch {
        return fail(rel, "file not found");
      }
      for (const [before, after] of pairs) {
        if (s.includes(after)) continue;
        if (!s.includes(before)) {
          fail(rel, "anchor not found: " + JSON.stringify(before.slice(0, 60)));
          continue;
        }
        s = s.replace(before, after);
      }
      fs.writeFileSync(path.join(root, rel), s);
    },
    /** Adds IMPORT after the last import line of a TypeScript module. */
    addImport(rel) {
      let s;
      try {
        s = fs.readFileSync(path.join(root, rel), "utf8");
      } catch {
        return fail(rel, "file not found");
      }
      if (s.includes(IMPORT)) return;
      const lines = s.split("\n"),
        last = lines.findLastIndex((l) => l.startsWith("import "));
      if (last < 0) return fail(rel, "no import lines");
      lines.splice(last + 1, 0, IMPORT.trimEnd());
      fs.writeFileSync(path.join(root, rel), lines.join("\n"));
    },
  };
}
