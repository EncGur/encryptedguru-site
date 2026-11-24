#!/usr/bin/env python3
"""Reproducible hero-image slimming (maintainer tool; never published).

Requires Pillow (`python3 -m venv .cache/venv && .cache/venv/bin/pip install pillow`).

- PNG fallbacks (also used for social previews) are recompressed LOSSLESSLY and
  only replaced when the decoded pixels are byte-identical and the file shrinks.
- Plasma gets responsive WebP derivatives (quality 82, method 6 -- the same
  settings that produced the existing Monero/Aave WebP files) next to its JPEG,
  which stays untouched as the fallback and social-preview asset.
"""
import io
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]


def lossless_png(path):
    original = path.read_bytes()
    image = Image.open(path)
    out = io.BytesIO()
    image.save(out, "PNG", optimize=True, compress_level=9)
    data = out.getvalue()
    same = Image.open(io.BytesIO(data)).tobytes() == image.tobytes() and image.mode == Image.open(io.BytesIO(data)).mode
    if same and len(data) < len(original):
        path.write_bytes(data)
    print(f"{path.name}: {len(original)} -> {min(len(data), len(original)) if same else len(original)} bytes (pixel-identical: {same})")


def webp(source, target, width=None):
    image = Image.open(source).convert("RGB")
    if width:
        image = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
    image.save(target, "WEBP", quality=82, method=6)
    print(f"{target.name}: {target.stat().st_size} bytes ({image.width}x{image.height})")


if __name__ == "__main__":
    for name in ("monero-hero.png", "aave-hero.png"):
        lossless_png(ROOT / name)
    webp(ROOT / "plasma-hero.jpg", ROOT / "plasma-hero.webp")
    webp(ROOT / "plasma-hero.jpg", ROOT / "plasma-hero-720.webp", width=720)
