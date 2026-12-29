"""Finds previews that look wrong: empty, black, pink (no shader), tiny or cut by the frame.

check.py <catalog> [<pack folder> ...] [--json out.json]      reads posters only
"""
import concurrent.futures as cf
import json
import os
import sys

import numpy as np
from PIL import Image

# LabSettings: background → grid lines, on the dark stage and on the light one (dark effects).
DARK, LIGHT = [[np.array(c, float) for c in pair] for pair in (((18, 20, 25), (70, 79, 96)), ((198, 204, 214), (152, 161, 178)))]


def judge(poster):
    rgb = np.asarray(Image.open(poster).convert("RGB"), dtype=float)
    if rgb.max() < 6:
        return "black", 0.0
    border = np.concatenate([rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1]])
    ground, grid = LIGHT if np.median(np.abs(border - LIGHT[0]).max(axis=1)) < 50 else DARK
    line = grid - ground
    t = np.clip(((rgb - ground) @ line) / (line @ line), 0, 1)
    effect = np.abs(rgb - (ground + t[..., None] * line)).max(axis=2) > 9
    share = float(effect.mean())
    pink = float(((rgb[..., 0] > 200) & (rgb[..., 1] < 40) & (rgb[..., 2] > 200)).mean())
    if share < 0.0004:
        return "empty", share
    if pink > 0.5 * share and pink > 0.001:
        return "pink", share
    edge = float(np.concatenate([effect[0], effect[-1], effect[:, 0], effect[:, -1]]).mean())
    if edge > 0.55:
        return "cropped", share
    return ("tiny", share) if share < 0.002 else ("ok", share)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    args = sys.argv[1:]
    out = args.pop(args.index("--json") + 1) if "--json" in args else None
    args = [a for a in args if a != "--json"]
    catalog, packs = args[0], args[1:] or [d for d in os.listdir(args[0]) if d != "_Shared" and os.path.isdir(os.path.join(args[0], d))]
    posters = []
    for pack in packs:
        for folder, _, files in os.walk(os.path.join(catalog, pack)):
            if "manifest.json" in files:
                with open(os.path.join(folder, "manifest.json"), encoding="utf-8-sig") as f:
                    m = json.load(f)
                views = m.get("variants") or [{"name": "", "poster": m.get("poster")}]
                posters += [(pack, m["name"], v["name"], os.path.join(folder, v["poster"])) for v in views if v.get("poster")]
    with cf.ThreadPoolExecutor(12) as pool:
        verdicts = list(pool.map(lambda p: judge(p[3]), posters))
    bad = [(v, pack, name, variant, round(share * 100, 3), path) for (pack, name, variant, path), (v, share) in zip(posters, verdicts) if v != "ok"]
    totals = {}
    for v, _ in verdicts:
        totals[v] = totals.get(v, 0) + 1
    print(len(posters), "previews", totals)
    for v, pack, name, variant, share, _ in sorted(bad):
        print(f"{v:8} {pack} / {name}{' / ' + variant if variant else ''}  {share}%")
    if out:
        with open(out, "w", encoding="utf-8") as f:
            json.dump(bad, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
