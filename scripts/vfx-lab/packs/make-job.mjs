// Writes <lab>/Recordings/vfx-job.json — the job Lab.LabJobCommand runs — from the file lists
// that unpack.sh leaves in <lab>/Recordings/lists. To add a pack, unpack it, add a line to
// list.json (see list.example.json) and run:  node scripts/vfx-lab/packs/make-job.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const lab = process.env.VFX_LAB ?? "E:/Unity/Projects/SinlessDevil/Laboratory";
const CATALOG = path
  .resolve(here, "../../../data/library/VFX")
  .replace(/\\/g, "/"); // Orbit's library catalog

// list: file name in Recordings/lists (the .unitypackage name); name/version/source: shown in Orbit;
// only: take prefabs whose path contains this; splitCamel: "ConfettiExplosionBlue" → Confetti Explosion + Blue;
// variantWords: extra words that only tell variants apart (colors, sizes and Mobile are built in).
const PACKS = JSON.parse(fs.readFileSync(path.join(here, "list.json"), "utf8"));

const read = (list) =>
  fs
    .readFileSync(path.join(lab, "Recordings", "lists", list + ".txt"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.endsWith(".prefab"));

const taken = new Set(); // a prefab two packs ship goes to the first one
const job = {
  catalog: CATALOG,
  work: path.join(lab, "Recordings", "_job").replace(/\\/g, "/"),
  skipExisting: true, // items an earlier run laid out stay; delete an item's folder to redo it
  planOnly: false, // true: only list the items and their variants in the report
  packs: PACKS.map((p) => {
    const prefabs = read(p.list).filter(
      (l) =>
        !l.includes("(legacy)") &&
        (!p.only || l.includes(p.only)) &&
        !taken.has(l),
    );
    prefabs.forEach((l) => taken.add(l));
    return {
      name: p.name,
      version: p.version ?? "",
      source: p.source ?? "",
      splitCamel: !!p.splitCamel,
      variantWords: p.variantWords ?? [],
      prefabs,
    };
  }),
};
const out = path.join(lab, "Recordings", "vfx-job.json");
fs.writeFileSync(out, JSON.stringify(job, null, 2));
for (const p of job.packs)
  console.log(`${p.name}: ${p.prefabs.length} prefabs`);
console.log("written", out);
