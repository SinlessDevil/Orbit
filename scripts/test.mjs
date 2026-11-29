import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
fs.mkdirSync("work", { recursive: true });
await build({
  entryPoints: ["tests/store.test.ts"],
  outfile: "work/store.test.cjs",
  bundle: true,
  platform: "node",
  format: "cjs",
});
const result = spawnSync(process.execPath, ["--test", "work/store.test.cjs"], {
  stdio: "inherit",
});
process.exitCode = result.status ?? 1;
