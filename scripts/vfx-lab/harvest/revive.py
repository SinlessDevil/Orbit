"""Second pass over staged effects: wakes the ones a game script used to switch on, and finds
materials and textures the source project lacks in the other projects.

revive.py <index folder> <lab> <names.txt> [--apply]     names.txt: one lab prefab path per line (the ones to wake)
"""
import collections
import glob
import json
import os
import re
import shutil
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fxyaml  # noqa: E402


def edit(text, wanted, change):
    """Applies change(document) to the documents of one class."""
    for cls, _, stripped, start, end, _ in reversed(list(fxyaml.documents(text))):
        if cls == wanted and not stripped:
            text = text[:start] + change(text[start:end]) + text[end:]
    return text


def wake(text):
    """What a script did at run time, saved into the prefab. Returns the text and what was changed."""
    done = []
    docs = [d for d in fxyaml.documents(text) if not d[2]]
    systems = [b for c, _, _, _, _, b in docs if c == 198]
    if not systems:
        return text, done
    if "  m_IsActive: 0" in text:
        text = edit(text, 1, lambda d: d.replace("  m_IsActive: 0", "  m_IsActive: 1"))
        done.append("объекты были выключены")
    zero = "  m_LocalScale: {x: 0, y: 0, z: 0}"
    if zero in text:
        text = text.replace(zero, "  m_LocalScale: {x: 1, y: 1, z: 1}")
        done.append("масштаб был 0, увеличивал скрипт")
    drawn = [b for c, _, _, _, _, b in docs if c == 199 and re.search(r"^  m_Enabled: 1", b, re.MULTILINE)]
    if not drawn:
        text = edit(text, 199, lambda d: re.sub(r"^  m_Enabled: 0", "  m_Enabled: 1", d, count=1, flags=re.MULTILINE))
        done.append("рендер частиц был выключен (рисовал UI-скрипт)")
    emission = [re.search(r"\n  EmissionModule:\n(.*?)(?=\n  \w)", b, re.DOTALL) for b in systems]
    emission = [m.group(1) for m in emission if m]
    if emission and all("    enabled: 0" in e for e in emission):
        text = edit(text, 198, lambda d: re.sub(r"(\n  EmissionModule:\n(?:    .*\n)*?    enabled: )0", r"\g<1>1", d, count=1))
        done.append("эмиссию включал скрипт")

    def silent(e):
        rates = re.findall(r"(rateOverTime|rateOverDistance):\n(?:      .*\n)*?      scalar: (\S+)", e)
        return all(float(v) == 0 for _, v in rates) and re.search(r"m_BurstCount: 0", e)
    if emission and all(silent(e) for e in emission):
        text = edit(text, 198, lambda d: re.sub(r"(\n    rateOverTime:\n(?:      .*\n)*?      scalar: )0\b", r"\g<1>20", d, count=1))
        done.append("частоту задавал скрипт, поставлено 20 в секунду")
    return text, done


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    folder, lab, names = sys.argv[1:4]
    apply = "--apply" in sys.argv
    ledger = os.path.join(lab, "Recordings", "harvest", "staged.json")
    staged = json.load(open(ledger, encoding="utf-8"))
    woken = staged.setdefault("woken", {})
    for path in [l.strip("\r\n") for l in open(names, encoding="utf-8") if l.strip()]:
        full = os.path.join(lab, path)
        text = open(full, encoding="utf-8").read()
        new, done = wake(text)
        if done:
            woken[path] = done
            if apply:
                open(full, "w", encoding="utf-8", newline="\n").write(new)
    print(len(woken), "woken", dict(collections.Counter(d for v in woken.values() for d in v)))

    # Files only another project still has.
    where = {}
    for p in sorted(glob.glob(os.path.join(folder, "*.json")))[1:]:
        index = json.load(open(p, encoding="utf-8"))
        for g, f in index["guids"].items():
            where.setdefault(g, (index["root"], f))
    have = set()
    for base, _, found in os.walk(os.path.join(lab, "Assets")):
        for name in found:
            if name.endswith(".meta"):
                m = re.search(r"guid: ([0-9a-f]{32})", open(os.path.join(base, name), encoding="utf-8", errors="replace").read(300))
                if m:
                    have.add(m.group(1))
    TEXT = (".prefab", ".mat", ".asset", ".anim", ".controller")
    OK = (".mat", ".png", ".tga", ".jpg", ".psd", ".tif", ".fbx", ".mesh", ".asset", ".shader", ".shadergraph")
    queue, added, lost = [os.path.join(lab, f) for f in staged["files"] if f.lower().endswith(TEXT)], [], set()
    while queue:
        path = queue.pop()
        if not os.path.isfile(path):
            continue
        for g in set(fxyaml.REF.findall(open(path, encoding="utf-8", errors="replace").read())) - have:
            if g.startswith("0000000000000000"):
                continue
            root, f = where.get(g, (None, ""))
            if not f.lower().endswith(OK) or not f.startswith("Assets/"):
                lost.add(g)
                continue
            target = f"Assets/Projects/{root.split('/')[-1]}/" + f.split("/", 1)[1]
            have.add(g)
            added.append(target)
            source = os.path.join(root, f)
            if apply and not os.path.exists(os.path.join(lab, target)):
                os.makedirs(os.path.dirname(os.path.join(lab, target)), exist_ok=True)
                shutil.copyfile(source, os.path.join(lab, target))
                shutil.copyfile(source + ".meta", os.path.join(lab, target) + ".meta")
            if f.lower().endswith(TEXT):
                queue.append(source)
    print(len(added), "files found in other projects,", len(lost), "found nowhere (packages or deleted)")
    print("\n".join("  " + a for a in added[:40]))
    if apply:
        staged["files"] += added
        json.dump(staged, open(ledger, "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
