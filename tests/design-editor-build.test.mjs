// The design editor build (scripts/design-editor): its Orbit theme follows the
// app's tokens, and the changes apply to a checkout without touching it twice.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { orbitThemeCss, readTokens } from "../scripts/design-editor/theme.mjs";
import { createEditor } from "../scripts/design-editor/edit.mjs";

test("the editor theme takes every color from 00-tokens.css", () => {
  const css = orbitThemeCss();
  const tokens = readTokens();
  assert.match(css, new RegExp(`--color-panel: ${tokens.get("gray-04")};`));
  assert.doesNotMatch(css, /undefined/);
});

test("an anchored edit applies once and reports a missing anchor", () => {
  const root = fs.mkdtempSync(path.join("work", "op-edit-"));
  fs.writeFileSync(path.join(root, "a.ts"), "const a = 1\r\n");
  const ed = createEditor(root, { check: true });
  ed.change("demo");
  ed.edit("a.ts", [["const a = 1", "const a = 2"]]);
  ed.edit("a.ts", [["const a = 1", "const a = 2"]]);
  assert.equal(
    fs.readFileSync(path.join(root, "a.ts"), "utf8"),
    "const a = 2\n",
  );
  ed.edit("a.ts", [["missing", "x"]]);
  ed.edit("b.ts", [["x", "y"]]);
  assert.equal(ed.failures.length, 2);
  assert.match(ed.failures[0], /^demo: a\.ts: anchor not found/);
  assert.throws(
    () => createEditor(root).edit("a.ts", [["missing", "x"]]),
    /anchor not found/,
  );
  fs.rmSync(root, { recursive: true, force: true });
});
