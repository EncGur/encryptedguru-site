#!/usr/bin/env python3
"""Reproducible hero-image slimming (maintainer tool; never published).

Requires Pillow (`python3 -m venv .cache/venv && .cache/venv/bin/pip install pillow`).

- PNG fallbacks (also used for social previews) are recompressed LOSSLESSLY and
  only replaced when the decoded pixels are byte-identical and the file shrinks.
- The WebP openings are drawn separately by scripts/build-portraits.py.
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


if __name__ == "__main__":
    for name in ("monero-hero.png", "aave-hero.png"):
        lossless_png(ROOT / name)
    # The served WebP openings are drawn by scripts/build-portraits.py.
