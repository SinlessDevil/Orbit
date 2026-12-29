"""Finds GIFs with see-through holes: frames that are cleared to nothing before the next one.

holes.py <folder> [...]      reads the GIF structure only, thousands of files take seconds
"""
import concurrent.futures as cf
import glob
import os
import sys


def has_holes(path):
    with open(path, "rb") as f:
        d = f.read()
    i = 13 + (3 << ((d[10] & 7) + 1) if d[10] & 0x80 else 0)
    while i < len(d) and d[i] != 0x3B:
        if d[i] == 0x21:                                # an extension; 0xF9 tells how a frame is disposed of
            if d[i + 1] == 0xF9 and (d[i + 3] >> 2) & 7 == 2:
                return True
            i += 2
        elif d[i] == 0x2C:                              # a picture: its header, own palette, code size
            i += 10 + (3 << ((d[i + 9] & 7) + 1) if d[i + 9] & 0x80 else 0) + 1
        else:
            return True                                 # not a readable GIF
        while d[i]:
            i += d[i] + 1
        i += 1
    return False


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    files = [p for root in sys.argv[1:] for p in glob.glob(os.path.join(root, "**", "*.gif"), recursive=True)]
    with cf.ThreadPoolExecutor(16) as pool:
        bad = [p for p, h in zip(files, pool.map(has_holes, files)) if h]
    print(len(files), "GIFs,", len(bad), "with holes")
    print("\n".join(p.replace("\\", "/") for p in bad))
