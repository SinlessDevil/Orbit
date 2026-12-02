"""Side-by-side "reference | app" images for scripts/orbit-compare.cjs.

Crops the window area out of each Orbit reference (the PNGs include a desktop
margin), scales the app screenshot to the same size and writes
compare-welcome.png and compare-tasks.png next to the screenshots.
Usage: python scripts/orbit-compare.py <screens-dir>   (needs Pillow)
"""
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
REFS = ROOT / "docs" / "design" / "orbit"
# Window rectangles inside the reference images (left, top, right, bottom).
PAIRS = {
    "welcome": ("02-welcome.png", (45, 17, 1628, 906)),
    "tasks": ("03-tasks.png", (44, 17, 1629, 915)),
}


def main(out: Path) -> None:
    for name, (ref_file, box) in PAIRS.items():
        ref = Image.open(REFS / ref_file).convert("RGB").crop(box)
        app = Image.open(out / f"app-{name}.png").convert("RGB").resize(ref.size)
        gap, label = 12, 28
        sheet = Image.new(
            "RGB", (ref.width * 2 + gap, ref.height + label), (10, 13, 18)
        )
        sheet.paste(ref, (0, label))
        sheet.paste(app, (ref.width + gap, label))
        draw = ImageDraw.Draw(sheet)
        draw.text((8, 6), "REFERENCE", fill=(119, 240, 198))
        draw.text((ref.width + gap + 8, 6), "APP", fill=(181, 140, 255))
        sheet.save(out / f"compare-{name}.png")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
