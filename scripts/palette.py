"""Measure colors in a mockup or screenshot and map them to design tokens.

Prints the dominant colors of an image (or a region of it) with their share,
and for each one the nearest token from src/renderer/styles/00-tokens.css plus
the perceptual distance (CIE76 delta E: < 3 hard to see, > 10 clearly different).
Runs locally with Pillow; nothing is uploaded.

Usage:
  python scripts/palette.py IMAGE [--box X0,Y0,X1,Y1] [-k 8] [--pick X,Y ...]
Examples:
  python scripts/palette.py docs/design/orbit/03-tasks.png --box 372,372,684,458
  python scripts/palette.py docs/design/orbit/02-welcome.png --pick 836,594 120,880
"""
import argparse
import re
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
TOKENS = ROOT / "src" / "renderer" / "styles" / "00-tokens.css"


def hex_rgb(value: str) -> tuple[int, int, int, int]:
    v = value.lstrip("#")
    if len(v) in (3, 4):
        v = "".join(c * 2 for c in v)
    alpha = int(v[6:8], 16) if len(v) == 8 else 255
    return int(v[0:2], 16), int(v[2:4], 16), int(v[4:6], 16), alpha


def to_lab(rgb: tuple[int, int, int]) -> tuple[float, float, float]:
    def lin(c: float) -> float:
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (lin(c) for c in rgb)
    x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047
    y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883

    def f(t: float) -> float:
        return t ** (1 / 3) if t > 0.008856 else 7.787 * t + 16 / 116

    fx, fy, fz = f(x), f(y), f(z)
    return 116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)


def delta_e(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    la, lb = to_lab(a), to_lab(b)
    return sum((p - q) ** 2 for p, q in zip(la, lb)) ** 0.5


def load_tokens() -> list[tuple[str, tuple[int, int, int]]]:
    """Opaque color tokens only; translucent ones depend on what is behind."""
    found = re.findall(r"(--[a-z0-9-]+-\d{2}):\s*(#[0-9a-fA-F]{3,8});", TOKENS.read_text("utf8"))
    tokens = []
    for name, value in found:
        r, g, b, a = hex_rgb(value)
        if a == 255:
            tokens.append((name, (r, g, b)))
    return tokens


def nearest(rgb, tokens):
    return min(((delta_e(rgb, c), n, c) for n, c in tokens), key=lambda t: t[0])


def fmt(rgb) -> str:
    return "#%02x%02x%02x" % rgb


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("image")
    p.add_argument("--box", help="region X0,Y0,X1,Y1 in image pixels")
    p.add_argument("-k", type=int, default=8, help="number of dominant colors")
    p.add_argument("--pick", nargs="*", default=[], help="exact pixels X,Y to sample")
    args = p.parse_args()

    image = Image.open(args.image).convert("RGB")
    tokens = load_tokens()
    region = image
    if args.box:
        region = image.crop(tuple(int(v) for v in args.box.split(",")))

    q = region.quantize(colors=args.k, method=Image.Quantize.MEDIANCUT)
    palette = q.getpalette()
    counts = sorted(q.getcolors(), reverse=True)
    total = sum(c for c, _ in counts)
    print(f"{args.image} {args.box or 'whole image'}  ({region.width}x{region.height})")
    print(f"{'color':9} {'share':>6}   nearest token          token      dE")
    for count, index in counts:
        rgb = tuple(palette[index * 3 : index * 3 + 3])
        d, name, trgb = nearest(rgb, tokens)
        print(f"{fmt(rgb):9} {100 * count / total:5.1f}%   {name:22} {fmt(trgb)}  {d:5.1f}")
    for spec in args.pick:
        x, y = (int(v) for v in spec.split(","))
        rgb = image.getpixel((x, y))
        d, name, trgb = nearest(rgb, tokens)
        print(f"pick {x},{y}: {fmt(rgb)} -> {name} {fmt(trgb)} dE {d:.1f}")


if __name__ == "__main__":
    main()
