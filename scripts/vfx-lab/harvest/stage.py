"""Brings the chosen effects into the lab with everything they reference, and writes the recording jobs.

stage.py <index folder> <packs.json> <selection.json> <lab> [--apply]

Source projects are only read. In the lab it only adds files: nothing existing is overwritten.
 - pack prefabs keep their GUIDs and go to the pack's folder;
 - a project's own effects go to Assets/Projects/<project>/…; a reworked pack prefab gets a new GUID,
   because the original already has that one;
 - an effect inside another prefab, a scene or a UI screen is cut out into a prefab of its own;
 - particle settings changed on a nested prefab become a Prefab Variant of it.
Game scripts are taken off the effects (they do not compile outside their project); effect scripts of the packs stay.
"""
import collections
import glob
import hashlib
import json
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fxyaml  # noqa: E402
from select_names import short  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8")
folder, packs_file, selection_file, LAB = sys.argv[1:5]
APPLY = "--apply" in sys.argv
config = json.load(open(packs_file, encoding="utf-8"))
selection = json.load(open(selection_file, encoding="utf-8"))
indexes = [json.load(open(p, encoding="utf-8")) for p in sorted(glob.glob(os.path.join(folder, "*.json")))]
lab_index = next(p for p in indexes if p["root"].endswith("/Laboratory"))
projects = {short(config, p["root"]): p for p in indexes[1:] if p is not lab_index}

in_lab = dict(lab_index["guids"])               # guid → lab path, grows while staging
taken_paths = {p.lower() for p in in_lab.values()}
KEEP_SCRIPT = re.compile("|".join(config["keep_scripts"]))
DROPPED = set(config.get("dropped", {}))          # effects the user threw out: never brought back
UGUI = set(config["package_scripts"])           # scripts of packages the lab has
TEXT = {".prefab", ".mat", ".asset", ".controller", ".overridecontroller", ".anim", ".playable", ".mask", ".physicmaterial",
        ".physicsmaterial2d", ".rendertexture", ".shadergraph", ".shadersubgraph", ".flare", ".spriteatlas", ".fontsettings"}
SHADER = {".shader", ".cginc", ".hlsl", ".glslinc", ".compute"}
INCLUDE = re.compile(r'#include(?:_with_pragmas)?\s+"([^"]+)"')
DROP = {54, 64, 65, 82, 135, 136, 143, 146, 195, 208, 222, 223, 225, 50, 58, 60, 61, 66, 68, 70}
GENERIC = re.compile(r"^(particle ?systems?|particles?|game ?object|cube|cylinder|pivot|anchor|rig\w*|effects?|_effect|circle|lights?|"
                     r"glow|star|card|arrow|beam|trail|fire|smoke|pfx|partical|)$", re.IGNORECASE)

files = {}                                      # lab path → ("copy", source) | ("text", content) ; .meta handled beside
metas = {}
notes = collections.defaultdict(set)            # lab prefab → scripts taken off
missing = collections.Counter()
stats = collections.Counter()


def read(path):
    with open(path, encoding="utf-8", errors="replace") as f:
        return f.read().replace("\r\n", "\n")


def new_guid(*parts):
    return hashlib.md5("|".join(("orbit-harvest",) + parts).encode()).hexdigest()


def clean(name):
    name = re.sub(r'[\\/:*?"<>|\x00-\x1f]', "-", name)
    name = re.sub(r"\s*\(Clone\)", "", name)
    return re.sub(r"\s+", " ", name).strip(" .") or "Effect"


def free(path):
    base, ext = os.path.splitext(path)
    n, out = 2, path
    while out.lower() in taken_paths:
        out, n = f"{base} {n}{ext}", n + 1
    return out


def place(project, path):
    """Where a project file lives in the lab."""
    for pack in selection["packs"]:
        if pack["project"] == project and path.startswith(pack["root"] + "/"):
            return pack["dest"] + path[len(pack["root"]):]
    return f"Assets/Projects/{project}/" + path.split("/", 1)[1]


def script_stays(project, guid):
    if guid in UGUI or in_lab.get(guid, "").endswith(".cs"):
        return True
    path = projects[project]["guids"].get(guid, "")
    return path.endswith(".cs") and bool(KEEP_SCRIPT.search(path)) and os.path.basename(path) not in config["drop_scripts"]


def strip_scripts(project, text, lab_path):
    """Removes MonoBehaviours whose script the lab will not have."""
    gone = set()
    for cls, fid, stripped, _, _, body in fxyaml.documents(text):
        if cls == 114 and not stripped:
            m = re.search(r"^  m_Script: \{.*?guid: ([0-9a-f]{32})", body, re.MULTILINE)
            if not m or not script_stays(project, m.group(1)):
                gone.add(fid)
                path = projects[project]["guids"].get(m.group(1), "") if m else ""
                notes[lab_path].add(os.path.splitext(os.path.basename(path))[0] or "Missing Script")
    if not gone:
        return text
    if notes[lab_path] & {"UIParticleSystem", "UIParticle"}:
        text = show_particles(text)
    out, head = [], text[:next(fxyaml.DOC.finditer(text)).start()]
    for cls, fid, _, start, end, _ in fxyaml.documents(text):
        if fid not in gone:
            out.append(text[start:end])
    text = head + "".join(out)
    for fid in gone:
        text = re.sub(r"  - component: \{fileID: " + re.escape(str(fid)) + r"\}\n", "", text)
        text = text.replace("{fileID: " + str(fid) + "}", "{fileID: 0}")
    return text


def show_particles(text):
    """Without the script that drew them on a Canvas, UI particles need their own renderer on."""
    for cls, _, stripped, start, end, body in reversed(list(fxyaml.documents(text))):
        if cls == 199 and not stripped and re.search(r"m_Materials:\s*\n  - \{fileID: -?\d+, guid", body):
            text = text[:start] + re.sub(r"^  m_Enabled: 0", "  m_Enabled: 1", text[start:end], count=1, flags=re.MULTILINE) + text[end:]
    return text


def queue_refs(project, text, queue):
    for guid in set(fxyaml.REF.findall(text)) | set(re.findall(r'"guid\\?"\s*:\s*\\?"([0-9a-f]{32})', text)):
        if guid not in in_lab and not guid.startswith("0000000000000000"):
            queue.append((project, guid))


def bring(project, guid, queue, remap=None):
    """Adds one referenced asset under its own GUID."""
    if guid in in_lab:
        return
    p = projects[project]
    path = p["guids"].get(guid)
    if not path or not path.startswith("Assets/"):
        missing[(project, guid if not path else path.split("/")[1])] += 1
        return
    ext = os.path.splitext(path)[1].lower()
    if ext == ".cs" and not script_stays(project, guid) or ext in (".unity", ".dll", ".asmdef"):
        return
    target = free(place(project, path))
    add(project, p["root"] + "/" + path, target, guid, ext, queue)


def add(project, source, target, guid, ext, queue):
    in_lab[guid] = target
    taken_paths.add(target.lower())
    stats["size"] += os.path.getsize(source)
    if ext in TEXT:
        text = read(source)
        if text.startswith("%YAML") and ext == ".prefab":
            text = strip_scripts(project, text, target)
            files[target] = ("text", text)
        else:
            files[target] = ("copy", source)
        queue_refs(project, text, queue)
    else:
        files[target] = ("copy", source)
        if ext in SHADER:
            for name in INCLUDE.findall(read(source)):
                base = projects[project]["root"] if name.startswith("Assets/") else os.path.dirname(source)
                full = os.path.normpath(os.path.join(base, name)).replace("\\", "/")
                rel = os.path.relpath(full, projects[project]["root"]).replace("\\", "/")
                if re.search(r"Curved World/Shaders/CGINC/(?!.*_ID1\.)", rel):
                    continue                # a thousand variants of one include; the effects use the first ID
                if os.path.isfile(full) and rel.startswith("Assets/"):
                    g = next((g for g, q in projects[project]["guids"].items() if q == rel), None)
                    if g:
                        queue.append((project, g))
    if ext == ".cs":                        # other scripts of the pack that it names (base classes, helpers)
        code = read(source)
        pack = "/".join(projects[project]["guids"][guid].split("/")[:3])
        for g, q in projects[project]["guids"].items():
            if q.endswith(".cs") and q.startswith(pack) and script_stays(project, g) and \
                    re.search(r"\b" + re.escape(os.path.basename(q)[:-3]) + r"\b", code):
                queue.append((project, g))
    meta = source + ".meta"
    text = read(meta)
    metas[target] = re.sub(r"^guid: [0-9a-f]{32}", "guid: " + guid, text, count=1, flags=re.MULTILINE)
    if ext in (".fbx", ".obj", ".blend"):
        queue_refs(project, text, queue)


def add_text(project, target, text, guid, queue):
    in_lab[guid] = target
    taken_paths.add(target.lower())
    files[target] = ("text", text)
    metas[target] = f"fileFormatVersion: 2\nguid: {guid}\nPrefabImporter:\n  externalObjects: {{}}\n  userData: \n" \
                    f"  assetBundleName: \n  assetBundleVariant: \n"
    queue_refs(project, text, queue)


def drain(queue):
    while queue:
        project, guid = queue.pop()
        bring(project, guid, queue)


def synthetic(text, docs, top):
    """A particle system added onto an object of a nested prefab: it gets an object of its own."""
    own = [(cls, fid, text[start:end]) for cls, fid, stripped, start, end, body in docs
           if not stripped and cls in (198, 199) and fxyaml.ref_id(body, "m_GameObject") == top]
    listed = "".join(f"  - component: {{fileID: {fid}}}\n" for _, fid, _ in own)
    return ("%YAML 1.1\n%TAG !u! tag:unity3d.com,2011:\n"
            f"--- !u!1 &{top}\nGameObject:\n  m_ObjectHideFlags: 0\n  serializedVersion: 6\n  m_Component:\n"
            f"  - component: {{fileID: 4000001}}\n{listed}  m_Layer: 0\n  m_Name: Particles\n  m_TagString: Untagged\n"
            "  m_IsActive: 1\n--- !u!4 &4000001\nTransform:\n  m_ObjectHideFlags: 0\n"
            f"  m_GameObject: {{fileID: {top}}}\n  m_LocalRotation: {{x: 0, y: 0, z: 0, w: 1}}\n"
            "  m_LocalPosition: {x: 0, y: 0, z: 0}\n  m_LocalScale: {x: 1, y: 1, z: 1}\n  m_Children: []\n"
            "  m_Father: {fileID: 0}\n" + "".join(doc for _, _, doc in own))


def cut_out(text, top, effect_guids):
    """The YAML of one object with everything below it, as a prefab."""
    docs = list(fxyaml.documents(text))
    transforms, father, owner = {}, {}, {}
    for cls, fid, stripped, _, _, body in docs:
        if cls in (4, 224) and not stripped:
            go = fxyaml.ref_id(body, "m_GameObject")
            transforms[go], father[fid], owner[fid] = fid, fxyaml.ref_id(body, "m_Father"), go
    if top not in transforms:
        return synthetic(text, docs, top)
    below, grew = {transforms[top]}, True
    while grew:
        grew = False
        for t, f in father.items():
            if f in below and t not in below:
                below.add(t)
                grew = True
    objects = {owner[t] for t in below}
    keep, instances = set(), set()
    for cls, fid, stripped, _, _, body in docs:
        if cls == 1 and fid in objects:
            keep.add(fid)
        elif cls == 1001:
            m = re.search(r"^    m_TransformParent: \{fileID: (-?\d+)", body, re.MULTILINE)
            src = re.search(r"m_SourcePrefab: \{[^}]*guid: ([0-9a-f]{32})", body)
            if m and int(m.group(1)) in below and src and src.group(1) in effect_guids:
                keep.add(fid)
                instances.add(fid)
        elif not stripped and fxyaml.ref_id(body, "m_GameObject") in objects and cls not in DROP:
            keep.add(fid)
    for cls, fid, stripped, _, _, body in docs:
        if stripped:
            m = re.search(r"^  m_PrefabInstance: \{fileID: (-?\d+)", body, re.MULTILINE)
            if m and int(m.group(1)) in instances:
                keep.add(fid)
    out = ["%YAML 1.1\n%TAG !u! tag:unity3d.com,2011:\n"]
    for cls, fid, stripped, start, end, _ in docs:
        if fid not in keep:
            continue
        doc = text[start:end]
        doc = re.sub(r"\{fileID: (-?\d+)\}", lambda m: m.group(0) if int(m.group(1)) in keep else "{fileID: 0}", doc)
        doc = re.sub(r"  - component: \{fileID: 0\}\n|  - \{fileID: 0\}\n", "", doc) if cls in (1, 4, 224) else doc
        if cls == 1:
            doc = re.sub(r"^  m_StaticEditorFlags: \d+", "  m_StaticEditorFlags: 0", doc, flags=re.MULTILINE)
            if fid == top:
                doc = re.sub(r"^  m_IsActive: 0", "  m_IsActive: 1", doc, flags=re.MULTILINE)
        if fid == transforms[top]:
            doc = re.sub(r"^  m_LocalPosition: \{.*\}", "  m_LocalPosition: {x: 0, y: 0, z: 0}", doc, flags=re.MULTILINE)
        out.append(doc if doc.endswith("\n") else doc + "\n")
    return "".join(out)


effects = {g for p in indexes for f in p["files"] if f["units"] and not f["foreign"] and (g := p.setdefault("guid_of", {v: k for k, v in p["guids"].items()}).get(f["file"]))}
effects |= {g for g, path in indexes[0]["guids"].items() if path.endswith(".prefab")}


def is_object(text):
    """A game object with particles on it, not an effect: it nests models or prefabs without particles."""
    nested = re.findall(r"m_SourcePrefab: \{[^}]*guid: ([0-9a-f]{32})", text)
    return any(g not in effects for g in nested)


jobs = {"packs": [], "projects": []}
queue = []
clones = collections.defaultdict(dict)          # project → {pack guid: reworked guid}
for pack in selection["packs"]:
    p = projects[pack["project"]]
    guid_of = {v: k for k, v in p["guids"].items()}
    listed = []
    for path in pack["prefabs"]:
        if guid_of[path] in DROPPED:
            continue
        bring(pack["project"], guid_of[path], queue)
        listed.append(in_lab[guid_of[path]])
    options = config["grouping"].get(pack["name"], {})
    same = next((j for j in jobs["packs"] if j["name"] == pack["name"]), None)
    if same:
        same["prefabs"] += listed
    else:
        jobs["packs"].append({"name": pack["name"], "version": "", "source": pack.get("source", ""), "splitCamel": options.get("splitCamel", False),
                              "variantWords": options.get("variantWords", []), "renames": options.get("renames", []), "prefabs": listed})
drain(queue)
packed = len(files)

own = collections.defaultdict(list)
for o in selection["own"]:                      # reworked copies first: nested uses must point at them
    if o["kind"] == "changed":
        clones[o["project"]][o["base"]] = new_guid(o["project"], o["file"])
def remapped(project, text):
    for old, new in clones[project].items():
        text = text.replace(old, new)
    return text

for o in selection["own"]:
    name, p = o["project"], projects[o["project"]]
    source, host = p["root"] + "/" + o["file"], os.path.splitext(os.path.basename(o["file"]))[0]
    text = read(source)
    units = [(o["unit"], o["name"])]
    whole = o["kind"] in ("prefab", "changed")
    if whole and o["kind"] == "prefab" and (is_object(text) or os.path.basename(o["file"]) in config["objects"]):
        whole = False
        units = [(u["id"], u["name"]) for u in fxyaml.analyse(text, climb=False)["units"]]
        stats["cut out of game objects"] += len(units)
    if whole:
        guid = clones[name].get(o.get("base")) if o["kind"] == "changed" else next(g for g, q in p["guids"].items() if q == o["file"])
        if guid in DROPPED:
            continue
        if guid in in_lab:                  # brought in as another effect's dependency, or by an earlier harvest
            if guid not in indexes[0]["guids"]:
                own[name].append(in_lab[guid])
            continue
        target = free(f"Assets/Projects/{name}/" + o["file"].split("/", 1)[1])
        text = strip_scripts(name, remapped(name, text), target)
        add_text(name, target, text, guid, queue)
        own[name].append(target)
    for unit_id, unit_name in [] if whole else units:
        unit = clean(re.sub(r"\s*\(\d+\)$", "", unit_name))
        title = f"{clean(host)} particles" if GENERIC.match(unit) or unit == clean(host) else f"{unit} ({clean(host)})"
        guid = new_guid(name, o["file"], str(unit_id))
        if guid in in_lab:
            stats["already staged"] += 1
            continue
        target = free(f"Assets/Projects/{name}/Extracted/{title}.prefab")
        cut = strip_scripts(name, cut_out(remapped(name, text), unit_id, effects), target)
        add_text(name, target, cut, guid, queue)
        own[name].append(target)
    drain(queue)

skipped_overrides = []
TRIVIAL = re.compile(r"^(startDelay|looping|lengthInSec|simulationSpeed|InitialModule\.enabled)")
for o in selection["overrides"]:
    name, p = o["project"], projects[o["project"]]
    text = read(p["root"] + "/" + o["file"])
    body = next(b for c, f, _, _, _, b in fxyaml.documents(text) if c == 1001 and f == o["instance"])
    entries = re.findall(r"    - target: \{fileID: -?\d+, guid: [0-9a-f]{32},\s*type: \d+\}\n      propertyPath: .*\n      value: ?.*\n"
                         r"      objectReference: \{.*\}\n", body)
    entries = [e for e in entries if fxyaml.FX_PROPERTY.match(re.search(r"propertyPath: (.*)", e).group(1))]
    if all(TRIVIAL.match(re.search(r"propertyPath: (.*)", e).group(1)) or "m_Materials" in e for e in entries):
        stats["overrides: only timing"] += 1
        continue
    if o["guid"] not in effects:
        stats["overrides: on a game object"] += 1
        skipped_overrides.append(f"{name}: {os.path.basename(o['base'])} in {os.path.basename(o['file'])}")
        continue
    base = clones[name].get(o["guid"], o["guid"])
    bring(name, base, queue)
    if base not in in_lab or not in_lab[base].endswith(".prefab"):
        stats["overrides: base not found"] += 1
        continue
    host = clean(os.path.splitext(os.path.basename(o["file"]))[0])
    unit = clean(os.path.splitext(os.path.basename(in_lab[base]))[0])
    guid = new_guid(name, o["file"], "override", str(o["instance"]))
    if guid in in_lab:
        stats["already staged"] += 1
        continue
    target = free(f"Assets/Projects/{name}/Reworked/{re.sub(r'[()]', '', unit)} ({re.sub(r'[()]', '', host)}).prefab")
    doc = (f"%YAML 1.1\n%TAG !u! tag:unity3d.com,2011:\n--- !u!1001 &{abs(o['instance'])}\nPrefabInstance:\n  m_ObjectHideFlags: 0\n"
           f"  serializedVersion: 2\n  m_Modification:\n    m_TransformParent: {{fileID: 0}}\n    m_Modifications:\n"
           + remapped(name, "".join(entries)) + "    m_RemovedComponents: []\n"
           f"  m_SourcePrefab: {{fileID: 100100000, guid: {base}, type: 3}}\n")
    add_text(name, target, doc, guid, queue)
    own[name].append(target)
    stats["overrides"] += 1
    drain(queue)

listed_once = {f for j in jobs["packs"] for f in j["prefabs"]}
for name, prefabs in sorted(own.items(), key=lambda x: x[0].lower()):
    prefabs = [f for f in dict.fromkeys(prefabs) if f not in listed_once]   # one prefab may serve several projects
    listed_once.update(prefabs)
    jobs["projects"].append({"name": f"Проект {name}", "version": "", "source": projects[name]["root"], "splitCamel": False,
                             "variantWords": [], "renames": [], "prefabs": prefabs})

if not files:
    print("nothing new to stage", dict(stats))   # the earlier jobs and the ledger stay as they are
    raise SystemExit(0)
kinds = collections.Counter(os.path.splitext(f)[1].lower() for f in files)
print(f"{len(files)} files ({packed} for packs), {stats['size'] / 1048576:.0f} MB, kinds {dict(kinds.most_common(16))}")
print("stats", dict(stats))
print("scripts brought:", sorted(os.path.basename(f) for f in files if f.endswith(".cs")))
print("overrides on game objects:", skipped_overrides)
print("longest path", max(len(f) for f in files), "| not found references", len(missing), collections.Counter(p for p, _ in missing).most_common(8))
heavy = collections.Counter()
for f, (how, what) in files.items():
    if how == "copy":
        heavy["/".join(f.split("/")[:3 if f.startswith("Assets/Projects") else 2])] += os.path.getsize(what)
print("heaviest", [(k, f"{v / 1048576:.0f} MB") for k, v in heavy.most_common(12)])
print("jobs", {j["name"]: len(j["prefabs"]) for j in jobs["packs"]}, sum(len(j["prefabs"]) for j in jobs["projects"]))

records = os.path.join(LAB, "Recordings")
if APPLY:
    for target, (how, what) in files.items():
        full = os.path.join(LAB, target)
        if os.path.exists(full):
            raise SystemExit(f"exists: {full}")
        os.makedirs(os.path.dirname(full), exist_ok=True)
        if how == "copy":
            shutil.copyfile(what, full)
        else:
            with open(full, "w", encoding="utf-8", newline="\n") as f:
                f.write(what)
        with open(full + ".meta", "w", encoding="utf-8", newline="\n") as f:
            f.write(metas[target])
    os.makedirs(os.path.join(records, "harvest"), exist_ok=True)
    # The ledger grows from harvest to harvest: annotate.py reads what was done to every effect.
    ledger = os.path.join(records, "harvest", "staged.json")
    staged = json.load(open(ledger, encoding="utf-8")) if os.path.exists(ledger) else {"files": [], "scriptsRemoved": {}}
    staged["files"] = sorted({*staged["files"], *files})
    staged["scriptsRemoved"].update({k: sorted(v) for k, v in notes.items() if v})
    with open(ledger + ".tmp", "w", encoding="utf-8") as f:
        json.dump(staged, f, ensure_ascii=False, indent=1)
    os.replace(ledger + ".tmp", ledger)
    for kind, listed in jobs.items():
        json.dump({"catalog": config["catalog"], "work": os.path.join(records, f"_job_harvest_{kind}").replace("\\", "/"),
                   "skipExisting": True, "planOnly": True, "packs": listed},
                  open(os.path.join(records, f"vfx-job-harvest-{kind}.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("staged; jobs written")

if "--explain" in sys.argv:
    print("cginc from", collections.Counter("/".join(f.split("/")[:6]) for f in files if f.endswith(".cginc")).most_common(5))
    prefab_of = {f: j for listed in jobs.values() for j in listed for f in j["prefabs"]}
    def closure(path):
        seen, stack = set(), [path]
        while stack:
            cur = stack.pop()
            if cur in seen or cur not in files:
                continue
            seen.add(cur)
            how, what = files[cur]
            if os.path.splitext(cur)[1].lower() in TEXT:
                text = what if how == "text" else read(what)
                stack += [in_lab[g] for g in set(fxyaml.REF.findall(text)) if g in in_lab]
            if cur.lower().endswith(".fbx"):
                stack += [in_lab[g] for g in set(fxyaml.REF.findall(metas[cur])) if g in in_lab]
        return seen
    rows = []
    for j in jobs["projects"]:
        for f in j["prefabs"]:
            c = closure(f)
            size = sum(os.path.getsize(files[x][1]) for x in c if files[x][0] == "copy")
            fbx = sum(x.lower().endswith((".fbx", ".mesh")) for x in c)
            rows.append((size / 1048576, len(c), fbx, f))
    for size, n, fbx, f in sorted(rows, reverse=True)[:45]:
        print(f"{size:6.1f} MB {n:4} files {fbx:3} meshes {f}")
    print("many meshes:", [f.split("/", 2)[2] for _, _, fbx, f in sorted(rows, key=lambda r: -r[2])[:40] if fbx > 1])
