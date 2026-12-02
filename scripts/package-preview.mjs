// A fresh package with its own data root. Never replaces out/ or a previous preview.
import { api } from "@electron-forge/core";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const buildId = new Date().toISOString().replace(/[:.]/g, "-");
const outDir = path.join(root, "work", "previews", "tasks-view-" + buildId);
await api.package({ dir: root, outDir, interactive: false });
const appDir = path.join(outDir, "MyWorkspace-win32-x64");
fs.writeFileSync(
  path.join(appDir, ".room-home"),
  "Isolated Tasks View preview\n",
);
const exe = path.join(appDir, "MyWorkspace.exe");
fs.writeFileSync(
  path.join(root, "work", "latest-tasks-preview.json"),
  JSON.stringify({ exe, dataDir: path.join(appDir, "data") }, null, 2),
);
console.log("Preview EXE:", exe);
console.log("Preview data:", path.join(appDir, "data"));
