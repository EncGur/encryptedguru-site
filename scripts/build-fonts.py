#!/usr/bin/env python3
"""Rebuild the self-hosted font subsets (maintainer tool; never published).

Requires fonttools and brotli. Usage:

    python3 scripts/build-fonts.py SOURCE_DIR

SOURCE_DIR holds the unpacked npm packages `@fontsource-variable/literata` and
`@fontsource-variable/schibsted-grotesk` (5.3.1) as `literata/package` and
`schibsted-grotesk/package`. Both families are SIL OFL 1.1 without a Reserved
Font Name; their licence texts ship next to the fonts.
"""
import math
from pathlib import Path
import shutil
import sys

from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1])
LITERATA = SOURCE / "literata/package"
SCHIBSTED = SOURCE / "schibsted-grotesk/package"
TEXT = [*range(0x20, 0x7F), *range(0xA0, 0x100), 0x2013, 0x2014, 0x2018, 0x2019,
        0x201C, 0x201D, 0x2022, 0x2026, 0x20AC, 0x2212]


def subset(font, codepoints, features=("kern", "liga", "mark", "ccmp", "locl", "rvrn")):
    options = Options()
    options.layout_features = list(features)
    options.hinting = False
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=codepoints)
    subsetter.subset(font)
    return font


def save(font, name):
    font.flavor = "woff2"
    target = ROOT / "fonts" / name
    font.save(target)
    print(name, target.stat().st_size)


def upright(package, family, script, axes):
    return TTFont(package / f"files/{family}-{script}-{axes}-normal.woff2")


font = upright(LITERATA, "literata", "latin", "standard")
save(instantiateVariableFont(subset(font, TEXT), {"wght": (380, 600)}), "literata.woff2")

# The Tether sign lives in the extended subset; it is served on demand.
font = upright(LITERATA, "literata", "latin-ext", "standard")
save(instantiateVariableFont(subset(font, [0x20AE]), {"wght": 400, "opsz": 18}), "literata-tether.woff2")

font = upright(SCHIBSTED, "schibsted-grotesk", "latin", "wght")
save(instantiateVariableFont(subset(font, TEXT), {"wght": (400, 700)}), "schibsted-grotesk.woff2")

# Schibsted Grotesk draws an up arrow only. Rotate it for the other directions.
font = subset(upright(SCHIBSTED, "schibsted-grotesk", "latin", "wght"), [0x2191, 0x2193])
font = instantiateVariableFont(font, {"wght": 450})
cmap = font.getBestCmap()
up, glyphs = cmap[0x2191], font["glyf"]
box = glyphs[up]
cx, cy = (box.xMin + box.xMax) / 2, (box.yMin + box.yMax) / 2
advance = font["hmtx"][up][0]
for codepoint, degrees in ((0x2190, 90), (0x2192, -90), (0x2197, -45)):
    turn = math.radians(degrees)
    cos, sin = math.cos(turn), math.sin(turn)
    size = max(advance, box.yMax - box.yMin + 80)
    pen = TTGlyphPen(font.getGlyphSet())
    glyphs[up].draw(TransformPen(pen, (cos, sin, -sin, cos,
                                       size / 2 - cos * cx + sin * cy, cy - sin * cx - cos * cy)), glyphs)
    name = f"uni{codepoint:04X}"
    font.setGlyphOrder(font.getGlyphOrder() + [name])
    glyphs[name] = pen.glyph()
    glyphs[name].recalcBounds(glyphs)
    font["hmtx"][name] = (round(size), glyphs[name].xMin)
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[codepoint] = name
save(font, "schibsted-grotesk-arrows.woff2")

shutil.copy(LITERATA / "LICENSE", ROOT / "fonts/OFL-Literata.txt")
shutil.copy(SCHIBSTED / "LICENSE", ROOT / "fonts/OFL-Schibsted-Grotesk.txt")
