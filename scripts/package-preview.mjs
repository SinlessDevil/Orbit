// A fresh package with its own data root. Never replaces out/ or a previous preview.
import { api } from "@electron-forge/core";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const buildId = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.join(root, "work", "previews", "tasks-view-" + buildId);
await api.package({ dir: root, outDir, interactive: false });
const { packagedApp } = createRequire(import.meta.url)(
  "./helpers/packaged.cjs",
);
const { dir: appDir, exe } = packagedApp(outDir);
fs.writeFileSync(
  path.join(appDir, ".room-home"),
  "Isolated Tasks View preview\n",
);
fs.writeFileSync(
  path.join(root, "work", "latest-tasks-preview.json"),
  JSON.stringify({ exe, dataDir: path.join(appDir, "data") }, null, 2),
);
console.log("Preview app:", exe);
console.log("Preview data:", path.join(appDir, "data"));
