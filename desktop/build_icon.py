#!/usr/bin/env python3
"""
build_icon.py: the StatSparrOW mark, drawn once, written everywhere.

THE MARK: a mint sparrow in profile, facing right. Two-point crown, navy
beak, an angular electric-blue visor with one mint glint, a navy wing
drawn as a rising arrow, and a blue tail. It is redrawn from the owner's
transparent artwork (2026-12-06): every point below was traced from that
file and tidied, so the silhouette is the owner's, not a reinterpretation.
docs/BRAND.md has the reasoning.

Colours are the site's own tokens (assets/css/owcs.css), nothing else:

  mint   #2EE8BD  body, crown, glint            --mint
  blue   #218FFE  lens, tail                    --blue / --accent
  navy   #071A2D  wing, beak, visor, strap      --navy / --accent-ink
  ice    #F5F9FC  keyline on dark grounds       --ice

Contrast: the artwork's flat mint fades into light grounds (1.5:1 on ice)
and its navy beak and visor edge vanish on the site's navy chrome. So the
mark carries a keyline round its whole silhouette: navy on light and blue
grounds, ice on dark ones. The keyline is the union of every outer shape,
grown by a round-joined stroke, so it never changes the silhouette.

Two drawings:

  DETAIL  48 px and up, and every SVG but the favicon
  SMALL   32 px and down: tighter crop, bigger lens, no glint, a keyline
          thick enough to survive 16 px. The crown, beak, visor, rising
          wing and tail all stay.

Files (one generator, every surface, so they can never drift apart):

  assets/img/brand/statsparrow.svg          primary, navy keyline (light grounds)
  assets/img/brand/statsparrow-on-dark.svg  ice keyline (navy and black grounds)
  assets/img/brand/statsparrow-flat.svg     the artwork's flat colours, no keyline
  assets/img/favicon.svg                    tab icon: SMALL, keyline flips with the
                                            browser's colour scheme
  assets/img/favicon.ico                    16, 32, 48 for browsers without SVG icons
  assets/img/brand/apple-touch-icon.png     180 x 180, full bleed on navy
  desktop/assets/owcs.ico                   installer, executable (16 to 256)
  desktop/assets/owcs.png                   tray, control room, setup

Pure Python plus numpy (already in requirements.txt), using only +, -, *, /
and sqrt (correctly rounded everywhere), so it is deterministic on every
platform:
running it twice writes byte-identical files, which is what lets the tests
assert the committed files match.

    python3 desktop/build_icon.py            # write every file above
    python3 desktop/build_icon.py --check    # verify the committed files
"""
from __future__ import annotations

import argparse
import os
import re
import struct
import zlib

import numpy as np

SIZES = (16, 24, 32, 48, 64, 128, 256)
FAVICON_SIZES = (16, 32, 48)
NAME = "StatSparrOW"

# The site's tokens (assets/css/owcs.css).
MINT = (0x2E, 0xE8, 0xBD)
BLUE = (0x21, 0x8F, 0xFE)
NAVY = (0x07, 0x1A, 0x2D)
ICE = (0xF5, 0xF9, 0xFC)

# ------------------------------------------------------------- geometry
# Traced in the owner's artwork's own pixel space (1312 x 1199), then
# mapped onto a 64-unit grid. Absolute M / L / Q / C / Z only.
SRC_CENTRE = (646.0, 627.5)         # centre of the bird's bounding box
SRC_HEIGHT = 941.0                  # crown tip to tail tip

BODY = ("M258 950 C280 760 360 590 490 495 L506 420 Q522 372 552 337 "
        "L478 281 L643 244 L564 162 C700 150 880 180 975 305 L1008 350 "
        "L1005 478 L978 533 C1040 640 1035 810 905 915 C805 995 600 1035 402 954 Z")
TAIL = "M500 887 C420 895 320 915 268 945 L187 1067 C175 1086 185 1102 210 1092 Z"
WING = ("M909 529 L745 570 L788 601 C720 665 620 715 470 728 "
        "C350 738 270 770 236 892 C400 865 600 860 720 795 "
        "C780 760 830 700 851 641 L888 672 Z")
BEAK = "M1005 384 L1111 431 L966 489 Z"
STRAP = "M530 372 L655 356 L650 420 L507 428 Z"
FRAME = "M652 355 L696 311 L986 310 L1008 349 L1005 366 L937 465 L726 490 L647 418 Z"
LENS = "M693 392 L733 342 L977 340 L982 347 L923 443 L756 455 Z"
GLINT = "M912 357 L945 357 L945 388 L912 388 Z"
# SMALL: the lens fills more of the frame and the beak and strap are a
# touch heavier, so the visor still reads as blue-in-navy at 16 px.
LENS_SMALL = "M680 393 L722 333 L984 332 L992 348 L930 452 L748 466 Z"
BEAK_SMALL = "M1000 376 L1120 431 L960 496 Z"
STRAP_SMALL = "M525 362 L660 345 L655 428 L500 438 Z"

#: The two drawings: how much of the 64 grid the bird spans, the keyline
#: width (a stroke, so it grows the silhouette by half of it), and which
#: parts are drawn. Layers are painted in order; the first ones are the
#: outer silhouette the keyline is grown from.
DRAWINGS = {
    "detail": {"height": 54.0, "key": 3.0,
               "silhouette": (BODY, TAIL, WING, BEAK, STRAP, FRAME),
               "layers": ((MINT, BODY), (BLUE, TAIL), (NAVY, WING), (NAVY, BEAK),
                          (NAVY, STRAP), (NAVY, FRAME), (BLUE, LENS), (MINT, GLINT))},
    "small": {"height": 52.0, "key": 5.0,
              "silhouette": (BODY, TAIL, WING, BEAK_SMALL, STRAP_SMALL, FRAME),
              "layers": ((MINT, BODY), (BLUE, TAIL), (NAVY, WING), (NAVY, BEAK_SMALL),
                         (NAVY, STRAP_SMALL), (NAVY, FRAME), (BLUE, LENS_SMALL))},
}
#: The visor frame and strap are drawn with a hairline navy stroke of their
#: own: it rounds their corners the way the artwork's are rounded.
SOFTEN = 0.7


def _scale(drawing: str) -> float:
    return DRAWINGS[drawing]["height"] / SRC_HEIGHT


def _to_grid(drawing: str, x: float, y: float) -> tuple[float, float]:
    s = _scale(drawing)
    return 32 + (x - SRC_CENTRE[0]) * s, 32 + (y - SRC_CENTRE[1]) * s


def _parse(d: str) -> list[tuple[str, list[float]]]:
    out: list[tuple[str, list[float]]] = []
    for cmd, args in re.findall(r"([MLQCZ])([^MLQCZ]*)", d):
        out.append((cmd, [float(v) for v in args.split()]))
    return out


def _num(v: float) -> str:
    return ("%.2f" % v).rstrip("0").rstrip(".")


def path_d(drawing: str, d: str) -> str:
    """The path in 64-grid units, as SVG path data."""
    parts = []
    for cmd, vals in _parse(d):
        pts = [_to_grid(drawing, vals[i], vals[i + 1]) for i in range(0, len(vals), 2)]
        parts.append(cmd + " ".join("%s %s" % (_num(x), _num(y)) for x, y in pts))
    return "".join(parts)


def _polygon(drawing: str, d: str, steps: int = 24) -> np.ndarray:
    """The path flattened to one closed polygon in 64-grid units."""
    pts: list[tuple[float, float]] = []
    cur = (0.0, 0.0)
    for cmd, vals in _parse(d):
        p = [_to_grid(drawing, vals[i], vals[i + 1]) for i in range(0, len(vals), 2)]
        if cmd in "ML":
            pts.append(p[0]); cur = p[0]
        elif cmd == "Q":
            for i in range(1, steps + 1):
                t = i / steps; u = 1 - t
                pts.append((u * u * cur[0] + 2 * u * t * p[0][0] + t * t * p[1][0],
                            u * u * cur[1] + 2 * u * t * p[0][1] + t * t * p[1][1]))
            cur = p[1]
        elif cmd == "C":
            for i in range(1, steps + 1):
                t = i / steps; u = 1 - t
                pts.append((u * u * u * cur[0] + 3 * u * u * t * p[0][0] + 3 * u * t * t * p[1][0] + t * t * t * p[2][0],
                            u * u * u * cur[1] + 3 * u * u * t * p[0][1] + 3 * u * t * t * p[1][1] + t * t * t * p[2][1]))
            cur = p[2]
    return np.array(pts, dtype=np.float64)


# ------------------------------------------------------------------ SVG
def _hex(c: tuple[int, int, int]) -> str:
    return "#%02X%02X%02X" % c


def svg_inner(drawing: str = "detail", key: tuple[int, int, int] | None = NAVY,
              key_class: str = "") -> str:
    """The mark's shapes on the 64 grid, without the <svg> element."""
    spec = DRAWINGS[drawing]
    out = []
    if key is not None:
        sil = "".join('<path d="%s"/>' % path_d(drawing, d) for d in spec["silhouette"])
        cls = ' class="%s"' % key_class if key_class else ""
        out.append('<g%s fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round">%s</g>'
                   % (cls, _hex(key), _hex(key), _num(spec["key"]), sil))
    for colour, d in spec["layers"]:
        soft = (' stroke="%s" stroke-width="%s" stroke-linejoin="round"' % (_hex(NAVY), _num(SOFTEN))
                if d in (FRAME, STRAP, STRAP_SMALL) else "")
        out.append('<path fill="%s"%s d="%s"/>' % (_hex(colour), soft, path_d(drawing, d)))
    return "".join(out)


def svg(drawing: str = "detail", key: tuple[int, int, int] | None = NAVY) -> str:
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" '
            'aria-label="%s">%s</svg>\n') % (NAME, svg_inner(drawing, key))


def svg_favicon() -> str:
    """SMALL, navy keyline; ice keyline when the browser chrome is dark."""
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="%s">'
            '<style>@media (prefers-color-scheme: dark){.k{fill:%s;stroke:%s}}</style>%s</svg>\n') % (
        NAME, _hex(ICE), _hex(ICE), svg_inner("small", NAVY, "k"))


# --------------------------------------------------------------- raster
def _fill(poly: np.ndarray, n: int, k: float, off: float = 0.0) -> np.ndarray:
    """Even-odd coverage of one polygon on an n x n sample grid whose
    samples sit at pixel centres of a canvas k samples per grid unit."""
    mask = np.zeros((n, n), dtype=bool)
    x0, y0 = poly[:, 0] * k + off, poly[:, 1] * k + off
    x1, y1 = np.roll(x0, -1), np.roll(y0, -1)
    xs = np.arange(n) + 0.5
    lo, hi = int(max(0, np.floor(y0.min()))), int(min(n, np.ceil(y0.max()) + 1))
    for row in range(lo, hi):
        y = row + 0.5
        hit = (y0 <= y) != (y1 <= y)
        if not hit.any():
            continue
        cx = np.sort(x0[hit] + (y - y0[hit]) * (x1[hit] - x0[hit]) / (y1[hit] - y0[hit]))
        mask[row] = (np.searchsorted(cx, xs) % 2) == 1
    return mask


def _dilate(mask: np.ndarray, r: float) -> np.ndarray:
    """Grow a mask by a disc of radius r samples (a round-joined stroke)."""
    n = mask.shape[0]
    out = mask.copy()
    ri = int(np.ceil(r))
    pad = np.pad(mask, ((0, 0), (ri + 1, ri + 1)))
    cs = np.concatenate([np.zeros((n, 1), dtype=np.int32), np.cumsum(pad, axis=1, dtype=np.int32)], axis=1)
    for dy in range(-ri, ri + 1):
        if dy * dy > r * r:
            continue
        w = int(np.floor(np.sqrt(r * r - dy * dy)))
        a = np.arange(n) + ri + 1
        grown = (cs[:, a + w + 1] - cs[:, a - w]) > 0
        if dy > 0:
            out[dy:] |= grown[:-dy]
        elif dy < 0:
            out[:dy] |= grown[-dy:]
        else:
            out |= grown
    return out


def render(size: int, drawing: str | None = None, key: tuple[int, int, int] | None = ICE,
           rim: tuple[int, int, int] | None = NAVY, ground: tuple[int, int, int] | None = None,
           glow: bool = False, zoom: float = 1.0) -> np.ndarray:
    """One RGBA image (size x size x 4, uint8).

    key   the keyline colour (None: no keyline)
    rim   a hairline in this colour round the keyline, so an ice keyline
          still has an edge on a light ground (None: no rim)
    ground  an opaque background (None: transparent)
    glow  a soft lead-blue glow behind the bird (home-screen icon)
    zoom  the bird's size against the canvas (below 1: a margin all round)
    """
    drawing = drawing or ("small" if size <= 32 else "detail")
    spec = DRAWINGS[drawing]
    ss = 8 if size <= 64 else 4
    n = size * ss
    k = n / 64.0 * zoom
    off = n * (1 - zoom) / 2
    layers: list[tuple[tuple[int, int, int], np.ndarray]] = []
    if key is not None:
        sil = np.zeros((n, n), dtype=bool)
        for d in spec["silhouette"]:
            sil |= _fill(_polygon(drawing, d), n, k, off)
        half = spec["key"] / 2 * k
        keyline = _dilate(sil, half)
        if rim is not None:
            layers.append((rim, _dilate(sil, half + max(0.9 * k, ss * 0.75))))
        layers.append((key, keyline))
    for colour, d in spec["layers"]:
        m = _fill(_polygon(drawing, d), n, k, off)
        if d in (FRAME, STRAP, STRAP_SMALL):
            m = _dilate(m, SOFTEN / 2 * k)
        layers.append((colour, m))

    rgb = np.zeros((n, n, 3), dtype=np.float64)
    cover = np.zeros((n, n), dtype=bool)
    if ground is not None:
        g = np.array(ground, dtype=np.float64)
        rgb[:] = g
        if glow:
            yy, xx = (np.mgrid[0:n, 0:n] + 0.5) / n
            # +, -, * and / only: no libm, so every platform writes the same bytes
            t = np.clip(1 - ((xx - 0.5) * (xx - 0.5) + (yy - 0.42) * (yy - 0.42)) / 0.49, 0, 1)
            t = t * t * 0.55
            rgb = rgb * (1 - t[..., None]) + np.array(BLUE, dtype=np.float64) * t[..., None]
        cover[:] = True
    for colour, m in layers:
        rgb[m] = colour
        cover |= m
    rgb *= cover[..., None]
    rgb = rgb.reshape(size, ss, size, ss, 3).sum(axis=(1, 3))
    cnt = cover.reshape(size, ss, size, ss).sum(axis=(1, 3))
    out = np.zeros((size, size, 4), dtype=np.uint8)
    nz = cnt > 0
    out[..., :3][nz] = np.floor(rgb[nz] / cnt[nz][:, None] + 0.5).astype(np.uint8)
    out[..., 3] = np.floor(cnt * 255.0 / (ss * ss) + 0.5).astype(np.uint8)
    return out


def png(pixels: np.ndarray) -> bytes:
    """A PNG written with zlib, no image library."""
    h, w = pixels.shape[:2]
    raw = b"".join(b"\x00" + pixels[y].tobytes() for y in range(h))

    def chunk(tag: bytes, payload: bytes) -> bytes:
        return (struct.pack(">I", len(payload)) + tag + payload
                + struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF))

    return (b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(raw, 9))
            + chunk(b"IEND", b""))


def _bmp_dib(pixels: np.ndarray) -> bytes:
    """A 32bpp bottom-up BGRA DIB with the AND mask an ICO still expects."""
    size = pixels.shape[0]
    header = struct.pack("<IiiHHIIiiII", 40, size, size * 2, 1, 32, 0, size * size * 4, 0, 0, 0, 0)
    body = pixels[::-1][..., [2, 1, 0, 3]].tobytes()
    stride = ((size + 31) // 32) * 4
    mask = bytearray()
    for row in pixels[::-1]:
        bits = bytearray(stride)
        for x in np.nonzero(row[:, 3] == 0)[0]:
            bits[x // 8] |= 0x80 >> (x % 8)
        mask += bits
    return header + body + bytes(mask)


#: At and above this size an entry is stored as PNG rather than a raw DIB
#: (Windows Vista onwards reads them), which keeps the .ico a few KB.
PNG_FROM = 64


def build_ico(sizes: tuple[int, ...] = SIZES) -> bytes:
    images = [png(render(s)) if s >= PNG_FROM else _bmp_dib(render(s)) for s in sizes]
    out = bytearray(struct.pack("<HHH", 0, 1, len(images)))
    offset = 6 + 16 * len(images)
    for size, data in zip(sizes, images):
        out += struct.pack("<BBBBHHII", 0 if size >= 256 else size, 0 if size >= 256 else size,
                           0, 0, 1, 32, len(data), offset)
        offset += len(data)
    for data in images:
        out += data
    return bytes(out)


def build_png(size: int = 128) -> bytes:
    return png(render(size))


def build_touch_icon(size: int = 180) -> bytes:
    """Full bleed (iOS rounds it, and fills transparency with black): navy
    with a soft lead-blue glow, the bird with its ice keyline."""
    return png(render(size, "detail", key=ICE, rim=None, ground=NAVY, glow=True, zoom=0.8))


HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
ICO_PATH = os.path.join(HERE, "assets", "owcs.ico")
PNG_PATH = os.path.join(HERE, "assets", "owcs.png")
BRAND = os.path.join(REPO, "assets", "img", "brand")


def outputs() -> dict[str, bytes]:
    """Every file the generator owns: {absolute path: bytes}."""
    return {
        ICO_PATH: build_ico(),
        PNG_PATH: build_png(),
        os.path.join(REPO, "assets", "img", "favicon.svg"): svg_favicon().encode(),
        os.path.join(REPO, "assets", "img", "favicon.ico"): build_ico(FAVICON_SIZES),
        os.path.join(BRAND, "statsparrow.svg"): svg("detail", NAVY).encode(),
        os.path.join(BRAND, "statsparrow-on-dark.svg"): svg("detail", ICE).encode(),
        os.path.join(BRAND, "statsparrow-flat.svg"): svg("detail", None).encode(),
        os.path.join(BRAND, "apple-touch-icon.png"): build_touch_icon(),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true",
                        help="verify the committed files match this generator")
    args = parser.parse_args(argv)

    files = outputs()
    if args.check:
        problems = []
        for path, expected in files.items():
            try:
                with open(path, "rb") as f:
                    actual = f.read()
            except OSError as exc:
                problems.append(f"{path}: {exc}")
                continue
            if actual != expected:
                problems.append(f"{path} does not match build_icon.py "
                                f"({len(actual)} bytes on disk, {len(expected)} generated)")
        for problem in problems:
            print(f"FAIL {problem}")
        print("OK icon files match their generator" if not problems else "")
        return 1 if problems else 0

    for path, data in files.items():
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)
        print(f"wrote {os.path.relpath(path, REPO)} ({len(data)} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
