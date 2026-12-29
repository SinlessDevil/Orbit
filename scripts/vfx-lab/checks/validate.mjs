// Checks every manifest.json of a catalog with Orbit's own schema, and that every listed file is there.
//   node scripts/vfx-lab/checks/validate.mjs [catalog]      (default: data/library/VFX)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../../..");
const outfile = path.join(root, "work", "vfx-lab-validate.mjs");
process.argv[2] ??= path.join(root, "data", "library", "VFX");
await build({
  entryPoints: [path.join(here, "validate-manifests.ts")],
  bundle: true,
  platform: "node",
  format: "esm",
  outfile,
  logLevel: "error",
});
try {
  await import(pathToFileURL(outfile).href);
} finally {
  fs.rmSync(outfile, { force: true });
}
