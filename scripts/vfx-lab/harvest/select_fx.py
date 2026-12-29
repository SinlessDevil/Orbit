"""Chooses which effects of the indexed projects are missing in the library.

select_fx.py <index folder> <packs.json> <out.json>      (index 00.json is the library)
"""
import collections
import glob
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fxyaml  # noqa: E402
from select_names import short  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
folder, packs_file, target = sys.argv[1:4]
indexes = [json.load(open(p, encoding="utf-8")) for p in sorted(glob.glob(os.path.join(folder, "*.json")))]
library, projects = indexes[0], [p for p in indexes[1:] if "/Laboratory" not in p["root"]]
config = json.load(open(packs_file, encoding="utf-8"))
SAMPLES = re.compile("|".join(config["samples"]), re.IGNORECASE)
DEMO = re.compile(r"(^|[/ _-])(demo|demos|example|examples|sample|samples|showcase)([/ _.\d-]|$)", re.IGNORECASE)




def total(f, kind):
    return tuple(sorted(s for u in f["units"] for s in u[kind]))


def mats(f):
    return tuple(sorted({m for u in f["units"] for m in u["mats"]}))


def settings_of(path):
    """The main settings of a file's systems without what Unity only rewrites on resave."""
    with open(path, encoding="utf-8", errors="replace") as file:
        text = file.read().replace("\r\n", "\n")
    found = []
    for cls, _, stripped, _, _, body in fxyaml.documents(text):
        if cls == 198 and not stripped:
            found.append(tuple(sorted(l for l in fxyaml.settings(body)[0]
                                      if not re.search(r"(minScalar|minColor|\.time|^type|^radius|^angle|^m_Bursts)", l))))
    return sorted(found)


paths_of = {}                                 # guid → the reference copy's path


by_name = {short(config, p["root"]): p for p in projects}
for p in projects:
    p["name"] = short(config, p["root"])
    p["guid_of"] = {v: k for k, v in p["guids"].items()}
library["guid_of"] = {v: k for k, v in library["guids"].items()}

known, known_coarse, canonical = set(), set(), {}
def learn(f, guid):
    if not f["units"]:
        return
    known.add(total(f, "strict"))
    known_coarse.add(total(f, "coarse"))
    canonical[guid] = (total(f, "coarse"), total(f, "strict"))
    for u in f["units"]:
        known.add(tuple(u["strict"]))
        known_coarse.add(tuple(u["coarse"]))

for f in library["files"]:
    learn(f, library["guid_of"].get(f["file"]))
    paths_of[library["guid_of"].get(f["file"])] = library["root"] + "/" + f["file"]

out = {"packs": [], "own": [], "skipped": collections.Counter()}
roots = collections.defaultdict(list)          # project → pack folders in it
for pack in config["packs"]:
    if pack["project"] not in by_name:      # its project is not in this harvest; the library knows the pack already
        continue
    p = by_name[pack["project"]]
    if "root_like" in pack:
        at = next(f["file"] for f in p["files"] if pack["root_like"] in f["file"])
        pack["root"] = at[:at.index(pack["root_like"]) + len(pack["root_like"])]
    whole_only = pack["name"].endswith("Vehicles FX")
    chosen = []
    for f in sorted(p["files"], key=lambda f: f["file"]):
        if not f["file"].startswith(pack["root"] + "/") or not f["file"].endswith(".prefab") or not f["units"]:
            continue
        if whole_only and f["foreign"]:
            continue
        rest = f["file"][len(pack["root"]):]
        guid = p["guid_of"].get(f["file"])
        if any(s in rest for s in pack.get("skip", [])) or guid in library["guids"]:
            out["skipped"][f"pack {pack['name']}: demo or already there"] += 1
            continue
        chosen.append(f["file"])
        learn(f, guid)
        paths_of[guid] = p["root"] + "/" + f["file"]
    out["packs"].append({**pack, "prefabs": chosen})
    print(f"{pack['name']}: {len(chosen)}")

# One GUID in many projects: how often each version of it occurs.
versions = collections.defaultdict(lambda: collections.defaultdict(set))
for p in projects:
    for f in p["files"]:
        g = p["guid_of"].get(f["file"])
        if f["units"] and g in canonical:
            versions[g][total(f, "coarse")].add(p["name"])
PACKISH = re.compile("|".join(config["packish"]), re.IGNORECASE)
differs = collections.Counter()
for g, v in versions.items():
    for sig, names in v.items():
        if sig != canonical[g][0]:
            for n in names:
                differs[n] += 1

taken = set()
def take(p, f, unit, kind, key, **more):
    if key in taken or key[0] in known:
        out["skipped"][f"{kind}: same effect already taken"] += 1
        return
    taken.add(key)
    out["own"].append({"project": p["name"], "file": f["file"], "kind": kind, "unit": unit and unit["id"],
                       "name": unit["name"] if unit else os.path.splitext(os.path.basename(f["file"]))[0],
                       "path": unit["path"] if unit else "", "ui": any(u["ui"] for u in ([unit] if unit else f["units"])),
                       "systems": len(key[0]), "scripts": (unit or f).get("scripts", []), "strict": key[0], **more})

order = {n: i for i, n in enumerate(config["order"])}
for passed in ("prefab", "inside", "scene"):
    for p in sorted(projects, key=lambda p: order.get(p["name"], 99)):
        for f in p["files"]:
            scene = f["file"].endswith(".unity")
            if not f["units"] or scene != (passed == "scene"):
                continue
            if SAMPLES.search(f["file"]) or (scene and (DEMO.search(f["file"]) or PACKISH.search(f["file"]))):
                out["skipped"]["plugin samples and demo scenes"] += len(f["units"])
                continue
            g = p["guid_of"].get(f["file"])
            whole = not scene and (f["foreign"] == 0 or len(f["units"]) == 1 and f["units"][0]["path"].count("/") == 0)
            if g in library["guids"] and g not in canonical:
                out["skipped"]["already in the library (binary prefab)"] += 1
                continue
            if passed == "prefab" and whole:
                if g in canonical:
                    sig = total(f, "coarse")
                    if f"/Проект {p['name']}/" in paths_of[g] or f"/_Shared/Projects/{p['name']}/" in paths_of[g]:
                        out["skipped"]["this project's own effect, collected before"] += 1
                        continue            # it may differ only by what revive.py turned on
                    if sig == canonical[g][0]:
                        out["skipped"]["same prefab in the library or a pack"] += 1
                    elif differs[p["name"]] > config["version_limit"] or \
                            settings_of(p["root"] + "/" + f["file"]) == settings_of(paths_of[g]):
                        out["skipped"]["another version of the pack"] += 1
                    else:
                        take(p, f, None, "changed", (total(f, "strict"), mats(f)), base=g)
                    continue
                take(p, f, None, "prefab", (total(f, "strict"), mats(f)))
            elif passed != "prefab" and not whole:
                if g in canonical:
                    continue
                for u in f["units"]:
                    take(p, f, u, passed, (tuple(u["strict"]), tuple(u["mats"])))

# Known effects whose particle settings are changed where they are used.
fx_files = {g: f for p in projects for f in p["files"] if (g := p["guid_of"].get(f["file"])) and f["units"]}
fx_files.update({library["guid_of"].get(f["file"]): f for f in library["files"]})
seen_over = {}
for p in sorted(projects, key=lambda p: order.get(p["name"], 99)):
    for f in p["files"]:
        if SAMPLES.search(f["file"]) or PACKISH.search(f["file"]) or (f["file"].endswith(".unity") and DEMO.search(f["file"])):
            continue
        for i in f["instances"]:
            if i["guid"] not in fx_files:
                continue
            real = [o for o in i["fx"] if not o[2].startswith("m_Materials") and
                    not re.search(r"(randomSeed|playOnAwake|prewarm|scalingMode|maxNumParticles)", o[2])]
            if not real:
                continue
            key = (i["guid"], tuple(sorted((o[0], o[2], str(o[3])) for o in real)))
            seen_over.setdefault(key, {"project": p["name"], "file": f["file"], "instance": i["id"], "guid": i["guid"],
                                       "base": fx_files[i["guid"]]["file"], "properties": sorted({o[2].split(".")[0] for o in real}),
                                       "count": len(real), "uses": 0})["uses"] += 1
out["overrides"] = list(seen_over.values())
out["skipped"] = dict(out["skipped"])
json.dump(out, open(target, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("\nskipped", json.dumps(out["skipped"], ensure_ascii=False, indent=1))
print("differs from the canonical version, by project:", dict(differs))
table = collections.defaultdict(collections.Counter)
for o in out["own"]:
    table[o["project"]][o["kind"]] += 1
for n, c in sorted(table.items(), key=lambda x: -sum(x[1].values())):
    print(f"{n:28} {sum(c.values()):4} {dict(c)}")
print("own total", len(out["own"]), "| overrides", len(out["overrides"]))
