import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
fs.mkdirSync("work", { recursive: true });
await build({
  entryPoints: [
    "tests/store.test.ts",
    "tests/i18n.test.ts",
    "tests/constellations.test.ts",
    "tests/tasks-invariants.test.ts",
    "tests/styles.test.ts",
    "tests/tasks-domain.test.ts",
    "tests/i18n-coverage.test.ts",
    "tests/media.test.ts",
    "tests/constellation-selectors.test.ts",
    "tests/notes.test.ts",
    "tests/note-selectors.test.ts",
  ],
  outdir: "work/test-bundles",
  outExtension: { ".js": ".cjs" },
  bundle: true,
  platform: "node",
  format: "cjs",
});
const result = spawnSync(
  process.execPath,
  [
    "--test",
    "work/test-bundles/constellation-selectors.test.cjs",
    "work/test-bundles/media.test.cjs",
    "work/test-bundles/notes.test.cjs",
    "work/test-bundles/note-selectors.test.cjs",
    "work/test-bundles/store.test.cjs",
    "work/test-bundles/i18n.test.cjs",
    "work/test-bundles/constellations.test.cjs",
    "work/test-bundles/tasks-invariants.test.cjs",
    "work/test-bundles/styles.test.cjs",
    "work/test-bundles/tasks-domain.test.cjs",
    "work/test-bundles/i18n-coverage.test.cjs",
  ],
  {
    stdio: "inherit",
  },
);
process.exitCode = result.status ?? 1;
