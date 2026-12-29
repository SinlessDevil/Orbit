// Validates every manifest.json under a catalog folder with Orbit's own schema.
import fs from "node:fs";
import path from "node:path";
import { manifestSchema } from "../../../src/features/resources/domain/manifestSchema";
const root = process.argv[2];
let ok = 0,
  bad = 0,
  variants = 0,
  files = 0,
  shared = 0,
  noPoster = 0,
  bom = 0;
const walk = (dir: string) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name !== "_Shared") walk(p);
      continue;
    }
    if (e.name !== "manifest.json") continue;
    const raw = fs.readFileSync(p, "utf8");
    if (raw.charCodeAt(0) === 0xfeff) bom++;
    const r = manifestSchema.safeParse(JSON.parse(raw));
    if (!r.success) {
      bad++;
      console.log("BAD", p, JSON.stringify(r.error.issues).slice(0, 400));
      continue;
    }
    ok++;
    const m = r.data;
    variants += m.variants?.length ?? 0;
    files += m.files?.length ?? 0;
    shared += m.files?.filter((f) => f.shared).length ?? 0;
    const folder = path.dirname(p);
    for (const f of [
      m.preview,
      m.poster,
      m.prefab,
      ...(m.variants ?? []).flatMap((v) => [v.preview, v.poster, v.prefab]),
    ])
      if (f && !fs.existsSync(path.join(folder, f)))
        console.log("MISSING", p, f);
    for (const f of m.files ?? []) {
      const full = f.shared
        ? path.join(root, "_Shared", f.path)
        : path.join(folder, f.path);
      if (!fs.existsSync(full) || !fs.existsSync(full + ".meta"))
        console.log("MISSING FILE", p, f.path, f.shared ? "(shared)" : "");
    }
    if (!m.poster) noPoster++;
  }
};
walk(root);
console.log({ ok, bad, bom, variants, files, shared, noPoster });
