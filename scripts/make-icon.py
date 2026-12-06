"""Build assets/app.ico and assets/app.icns from the Orbit brand tile.

The icon is the "Brand snapshot" tile of docs/design/orbit/01-style-guide.png
itself, cut out of the mockup: the tile with its rim stays as it is, and the
dark panel around it becomes transparent while the mint light around the tile
is kept as a soft halo (its alpha comes from how much brighter it is than the
panel). The mockup tile is 134 x 129 px, so it is made square and resampled;
16-32 px use the tile without the halo, so the atom stays as large as it can.
The macOS icon (app.icns) follows Apple's icon grid: a 1024 px canvas with
the tile about 824 px wide in its middle and the halo in the margin, so macOS
shows it at the size of other apps instead of framing it. Runs locally with
Pillow; nothing is uploaded.

Usage:
  python -I scripts/make-icon.py [--preview PNG]
"""

import argparse
import io
import struct
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "docs" / "design" / "orbit" / "01-style-guide.png"
TARGET = ROOT / "assets" / "app.ico"
TARGET_ICNS = ROOT / "assets" / "app.icns"
MAC_CANVAS, MAC_TILE = 1024, 824  # Apple's icon grid

# The tile's rim in the style guide (outer edge of the bright line), measured
# on the 1491 x 1055 image, and how far the light around it is kept.
RIM = (84, 175, 220, 305)
HALO = 13
CORNER = 0.235  # corner radius as a share of the tile side
PANEL = (9, 22, 26)  # the panel color around the tile
SIZES = (16, 24, 32, 48, 64, 128, 256)


def tile_mask(size: int, inset: float) -> Image.Image:
    """White rounded square (the tile) on black, drawn 4x and scaled down."""
    k = 4
    big = Image.new("L", (size * k, size * k), 0)
    side = (size - 2 * inset) * k
    ImageDraw.Draw(big).rounded_rectangle(
        (inset * k, inset * k, inset * k + side - 1, inset * k + side - 1),
        radius=CORNER * side,
        fill=255,
    )
    return big.resize((size, size), Image.LANCZOS)


def cut(with_halo: bool, side: int) -> Image.Image:
    """The tile at `side` px, RGBA, with or without the light around it."""
    margin = HALO if with_halo else 0
    x0, y0, x1, y1 = RIM
    box = (x0 - margin, y0 - margin, x1 + margin, y1 + margin)
    art = Image.open(SOURCE).convert("RGB").crop(box)
    art = art.resize((side, side), Image.LANCZOS)
    inset = side * margin / (x1 - x0 + 2 * margin) if with_halo else 0
    inside = tile_mask(side, inset)
    if not with_halo:
        art.putalpha(inside)
        return art
    # Outside the tile: alpha from the brightness above the panel color, and
    # the color un-blended from the panel so it looks the same on dark.
    panel = Image.new("RGB", art.size, PANEL)
    glow = ImageChops.subtract(art, panel).convert("L")
    glow = glow.point(lambda v: min(255, int(v * 3.2)))
    glow = glow.filter(ImageFilter.GaussianBlur(side / 256))
    alpha = ImageChops.lighter(inside, glow)
    pixels, a, p = art.load(), alpha.load(), PANEL
    for y in range(side):
        for x in range(side):
            share = a[x, y] / 255
            if 0 < share < 1:
                pixels[x, y] = tuple(
                    max(0, min(255, round((c - pc * (1 - share)) / share)))
                    for c, pc in zip(pixels[x, y], p)
                )
    art.putalpha(alpha)
    return art


def png_bytes(image: Image.Image) -> bytes:
    out = io.BytesIO()
    image.save(out, "PNG")
    return out.getvalue()


def write_ico(images: list[Image.Image]) -> None:
    blobs = [png_bytes(i) for i in images]
    header = struct.pack("<HHH", 0, 1, len(blobs))
    offset = 6 + 16 * len(blobs)
    entries = b""
    for image, blob in zip(images, blobs):
        dim = 0 if image.width >= 256 else image.width
        entries += struct.pack("<BBBBHHII", dim, dim, 0, 0, 1, 32, len(blob), offset)
        offset += len(blob)
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_bytes(header + entries + b"".join(blobs))


def write_icns() -> None:
    """The tile at MAC_TILE px with its halo, centered on the macOS canvas."""
    x0, _, x1, _ = RIM
    side = round(MAC_TILE * (x1 - x0 + 2 * HALO) / (x1 - x0))
    art = cut(True, side)
    # The halo has a faint floor (the panel is not one flat color) that shows
    # as a square on dark backgrounds such as a disk image window: drop it and
    # let the light fade out before the edge of the cut.
    alpha = art.getchannel("A").point(lambda v: 0 if v < 24 else v)
    fade = tile_mask(side, (side - MAC_TILE) * 0.25).filter(
        ImageFilter.GaussianBlur((side - MAC_TILE) * 0.2)
    )
    art.putalpha(ImageChops.multiply(alpha, fade))
    canvas = Image.new("RGBA", (MAC_CANVAS, MAC_CANVAS), (0, 0, 0, 0))
    at = (MAC_CANVAS - side) // 2
    canvas.alpha_composite(art, (at, at))
    canvas.save(TARGET_ICNS, "ICNS")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--preview", help="also write the 256 px image here")
    args = parser.parse_args()
    # Large sizes are cut at 4x and scaled down, small ones without the halo.
    images = []
    for size in SIZES:
        art = cut(size >= 48, max(size * 4, 512))
        images.append(art.resize((size, size), Image.LANCZOS))
    write_ico(images)
    write_icns()
    if args.preview:
        images[-1].save(args.preview)
    print(f"Wrote {TARGET.relative_to(ROOT)} ({', '.join(map(str, SIZES))} px)")
    print(f"Wrote {TARGET_ICNS.relative_to(ROOT)} ({MAC_CANVAS} px canvas)")


if __name__ == "__main__":
    main()
