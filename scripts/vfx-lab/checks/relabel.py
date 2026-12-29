"""Corrects the pipeline label of the cards from what LabRelabel found, without recording them again.

relabel.py <labels.tsv of LabRelabel> <catalog> [--apply]     only "Built-in + URP" → "URP" is written, other differences are listed
"""
import collections, glob, json, os, sys
sys.stdout.reconfigure(encoding="utf-8")
labels, catalog = sys.argv[1:3]; apply = "--apply" in sys.argv
lab = {}
for l in open(labels, encoding="utf-8-sig"):
    p, k, miss = l.rstrip("\r\n").split("\t"); lab[p] = (k, miss)
LINES = {"Built-in + URP": "Материалы работают и в Built-in, и в URP.", "Built-in": "Материалы под Built-in: в URP будут розовыми, нужна замена шейдеров.", "URP": "Материалы под URP: в Built-in не видны."}
moves, mixed, unknown, odd = collections.Counter(), [], 0, []
for f in glob.glob(os.path.join(glob.escape(catalog), "*", "*", "manifest.json")):
    m = json.load(open(f, encoding="utf-8-sig")); ps = (m.get("lab") or {}).get("prefabs") or []
    if not ps or not lab.get(ps[0], ("",))[0]: unknown += 1; continue
    new, old = lab[ps[0]][0], m.get("pipeline")
    if len({lab[p][0] for p in ps if lab.get(p, ("",))[0]}) > 1: mixed.append((m["pack"], m["name"], collections.Counter(lab[p][0] for p in ps)))
    if new == old: continue
    moves[(old, new)] += 1
    if (old, new) != ("Built-in + URP", "URP"): odd.append((m["pack"], m["name"], old, new, lab[ps[0]][1]))
    elif apply:
        m["pipeline"] = new; note = m.get("note") or ""
        if LINES[old] in note: m["note"] = note.replace(LINES[old], LINES[new])
        with open(f + ".tmp", "w", encoding="utf-8", newline="\n") as o: json.dump(m, o, ensure_ascii=False, indent=2); o.write("\n")
        os.replace(f + ".tmp", f)
print("no label:", unknown, "| changes:", dict(moves)); print("other changes:"); [print("  ", x) for x in odd[:12]]; print(len(mixed), "cards whose variants differ, e.g.", [(a, b, dict(c)) for a, b, c in mixed[:6]])
