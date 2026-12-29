"""Indexes one or many Unity projects (and the library): every GUID, every effect. Read only.

index.py <out folder> <project or library folder> [...]    one <n>.json per folder
"""
import concurrent.futures as cf
import json
import os
import re
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fxyaml  # noqa: E402

GUID = re.compile(rb"guid:\s*([0-9a-f]{32})")


def assets(root):
    bases = [b for b in (os.path.join(root, "Assets"), os.path.join(root, "Packages")) if os.path.isdir(b)] or [root]
    stack = list(bases)
    while stack:
        try:
            entries = list(os.scandir(stack.pop()))
        except OSError:
            continue
        for e in entries:
            if e.is_dir(follow_symlinks=False):
                if not e.name.startswith(".") and not e.name.endswith("~"):
                    stack.append(e.path)
            else:
                yield e.path, e.name.lower()


def index(root):
    started = time.time()
    out = {"root": root.replace("\\", "/"), "guids": {}, "files": [], "errors": []}
    try:
        manifest = open(os.path.join(root, "Packages", "manifest.json"), encoding="utf-8").read()
        out["pipeline"] = "URP" if "render-pipelines.universal" in manifest else \
            "HDRP" if "render-pipelines.high-definition" in manifest else "Built-in"
    except OSError:
        out["pipeline"] = "Built-in"
    for path, low in assets(root):
        try:
            if low.endswith(".meta"):
                with open(path, "rb") as f:
                    m = GUID.search(f.read(400))
                if m and not os.path.isdir(path[:-5]):
                    out["guids"][m.group(1).decode()] = os.path.relpath(path[:-5], root).replace("\\", "/")
            elif low.endswith((".prefab", ".unity")):
                with open(path, "rb") as f:
                    data = f.read()
                if not data.startswith(b"%YAML") or (b"\nParticleSystem:" not in data and b"Module." not in data):
                    continue
                info = fxyaml.analyse(data.decode("utf-8", "replace").replace("\r\n", "\n"))
                info["instances"] = [i for i in info["instances"] if i["fx"]]
                if info["units"] or info["instances"]:
                    info["file"] = os.path.relpath(path, root).replace("\\", "/")
                    out["files"].append(info)
        except Exception as e:
            out["errors"].append(f"{path}: {e!r}")
    out["seconds"] = round(time.time() - started, 1)
    return out


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    target, roots = sys.argv[1], sys.argv[2:]
    os.makedirs(target, exist_ok=True)
    with cf.ProcessPoolExecutor(max_workers=12) as pool:
        for n, r in enumerate(pool.map(index, roots)):
            with open(os.path.join(target, f"{n:02}.json"), "w", encoding="utf-8") as f:
                json.dump(r, f, ensure_ascii=False)
            print(f"{r['seconds']:>6}s guids={len(r['guids'])} files={len(r['files'])} errors={len(r['errors'])} {r['root']}", flush=True)


if __name__ == "__main__":
    main()
