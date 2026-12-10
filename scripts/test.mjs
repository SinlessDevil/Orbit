import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
fs.mkdirSync("work", { recursive: true });
// Every test makes its own folder under work/; what this run added is removed
// when it passes and kept when it fails (MYWORKSPACE_KEEP_TEST_DATA=1 keeps it).
const before = new Set(fs.readdirSync("work"));
await build({
  entryPoints: [
    "tests/store.test.ts",
    "tests/i18n.test.ts",
    "tests/worlds.test.ts",
    "tests/tasks-invariants.test.ts",
    "tests/styles.test.ts",
    "tests/tasks-domain.test.ts",
    "tests/i18n-coverage.test.ts",
    "tests/media.test.ts",
    "tests/design.test.ts",
    "tests/design-history.test.ts",
    "tests/design-frame.test.ts",
    "tests/links.test.ts",
    "tests/data-usage.test.ts",
    "tests/data-removal.test.ts",
    "tests/link-targets.test.ts",
    "tests/world-selectors.test.ts",
    "tests/welcome-orbit-layout.test.ts",
    "tests/notes.test.ts",
    "tests/notes-markdown.test.ts",
    "tests/text-trees.test.ts",
    "tests/note-selectors.test.ts",
    "tests/agents.test.ts",
    "tests/design-agent.test.ts",
    "tests/design-image-previews.test.ts",
    "tests/installer.test.ts",
    "tests/resources.test.ts",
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
    "work/test-bundles/world-selectors.test.cjs",
    "work/test-bundles/welcome-orbit-layout.test.cjs",
    "work/test-bundles/media.test.cjs",
    "work/test-bundles/design.test.cjs",
    "work/test-bundles/design-history.test.cjs",
    "work/test-bundles/design-frame.test.cjs",
    "work/test-bundles/links.test.cjs",
    "work/test-bundles/data-usage.test.cjs",
    "work/test-bundles/data-removal.test.cjs",
    "work/test-bundles/link-targets.test.cjs",
    "work/test-bundles/notes.test.cjs",
    "work/test-bundles/notes-markdown.test.cjs",
    "work/test-bundles/text-trees.test.cjs",
    "work/test-bundles/note-selectors.test.cjs",
    "work/test-bundles/agents.test.cjs",
    "work/test-bundles/design-agent.test.cjs",
    "work/test-bundles/design-image-previews.test.cjs",
    "work/test-bundles/installer.test.cjs",
    "work/test-bundles/resources.test.cjs",
    "work/test-bundles/store.test.cjs",
    "work/test-bundles/i18n.test.cjs",
    "work/test-bundles/worlds.test.cjs",
    "work/test-bundles/tasks-invariants.test.cjs",
    "work/test-bundles/styles.test.cjs",
    "work/test-bundles/tasks-domain.test.cjs",
    "work/test-bundles/i18n-coverage.test.cjs",
    // Build-tool tests run as they are (ES modules, no bundling).
    "tests/design-editor-build.test.mjs",
  ],
  {
    stdio: "inherit",
  },
);
process.exitCode = result.status ?? 1;
if (process.exitCode === 0 && process.env.MYWORKSPACE_KEEP_TEST_DATA !== "1")
  for (const name of fs.readdirSync("work"))
    if (!before.has(name))
      fs.rmSync(path.join("work", name), {
        recursive: true,
        force: true,
        maxRetries: 10,
        retryDelay: 200,
      });
