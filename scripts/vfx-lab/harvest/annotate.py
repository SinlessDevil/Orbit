"""Adds to the manifests what the harvest did: scripts taken off, things switched on, materials and shaders
replaced ("fixed" in staged.json: lab path → what was wrong), where an effect was cut from.
Also lists job prefabs that have no recording yet.

annotate.py <lab> <catalog> [--apply]
"""
import collections
import glob
import json
import os
import re
import sys

MARK = "Сбор из проектов: "


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    lab, catalog = sys.argv[1:3]
    apply = "--apply" in sys.argv
    staged = json.load(open(os.path.join(lab, "Recordings", "harvest", "staged.json"), encoding="utf-8"))
    removed, woken = staged["scriptsRemoved"], staged.get("woken", {})
    fixed = {}                              # GUID → what was repaired in that file
    for file, what in staged.get("fixed", {}).items():
        with open(os.path.join(lab, file + ".meta"), encoding="utf-8") as f:
            fixed[re.search(r"guid: ([0-9a-f]{32})", f.read())[1]] = what
    recorded, changed = {}, 0
    for path in glob.glob(os.path.join(glob.escape(catalog), "*", "*", "manifest.json")):
        with open(path, encoding="utf-8-sig") as f:
            manifest = json.load(f)
        prefabs = (manifest.get("lab") or {}).get("prefabs") or []
        for p in prefabs:
            recorded[p] = path
        scripts = sorted({s for p in prefabs for s in removed.get(p, [])})
        done = sorted({d for p in prefabs for d in woken.get(p, [])})
        repaired = sorted({fixed[f["guid"]] for f in manifest.get("files") or [] if f.get("guid") in fixed})
        if not repaired and not any(p in removed or p in woken or p.startswith("Assets/Projects/") for p in prefabs):
            continue                        # not from a harvest: its note is not ours to touch
        parts = []
        if scripts:
            parts.append("сняты скрипты " + ", ".join(scripts))
        parts += done
        parts += repaired
        if any("/Extracted/" in p for p in prefabs):
            parts.append("вырезан из другого префаба или сцены")
        if any("/Reworked/" in p for p in prefabs):
            parts.append("есть варианты с настройками из мест использования")
        kept = [l for l in (manifest.get("note") or "").split("\n") if l and not l.startswith(MARK)]
        note = "\n".join(kept + ([MARK + "; ".join(parts) + "."] if parts else []))
        if note != (manifest.get("note") or ""):
            changed += 1
            manifest["note"] = note
            if apply:
                temp = path + ".tmp"
                with open(temp, "w", encoding="utf-8", newline="\n") as f:
                    json.dump(manifest, f, ensure_ascii=False, indent=2)
                    f.write("\n")
                os.replace(temp, path)
    print(changed, "notes", "written" if apply else "to write")
    left = []
    for kind in ("packs", "projects"):
        for pack in json.load(open(os.path.join(lab, "Recordings", f"vfx-job-harvest-{kind}.json"), encoding="utf-8"))["packs"]:
            left += [(pack["name"], p, os.path.exists(os.path.join(lab, p))) for p in pack["prefabs"] if p not in recorded]
    print(len(left), "job prefabs without a recording", collections.Counter(n for n, _, _ in left).most_common(12))
    for n, p, there in left[:60]:
        print("  ", n, "|", p.split("/")[-1], "" if there else "(no file)")


if __name__ == "__main__":
    main()
