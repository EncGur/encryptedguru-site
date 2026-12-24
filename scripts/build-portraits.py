#!/usr/bin/env python3
"""Engrave the field-note portraits into their openings.

The photograph and the line work are one picture: every line takes its colour
and its width from the photograph underneath. Around the face the lines are so
wide that they close into the untouched photograph; away from it they thin out
until only the page ground is left. No pixel of the face is altered.

Requires numpy and Pillow. Usage: python3 scripts/build-portraits.py
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def extend(photo, left, top, right, bottom):
    """Carry the photograph's edge colours outward, softer with distance."""
    a = np.asarray(photo, np.float32)
    wide = np.pad(a, ((top, bottom), (left, right), (0, 0)), "edge")
    h, w = wide.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    out = np.maximum.reduce([left - xx, xx - (w - 1 - right), top - yy, yy - (h - 1 - bottom), np.zeros_like(xx)])
    result = wide
    for radius, start in ((8, 1), (30, 25), (80, 90)):
        soft = np.asarray(Image.fromarray(wide.astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius)), np.float32)
        k = smooth(start * 0.4, start * 1.6 + 1, out)[..., None]
        result = result * (1 - k) + soft * k
    return result


def rings(x, y, spec):
    """Ripples around a point: the disc behind the portrait keeps radiating."""
    cx, cy = spec["centre"]
    r = np.hypot(x - cx, y - cy)
    a = np.arctan2(y - cy, x - cx)
    calm = smooth(spec["disc"] * 0.95, spec["disc"] * 1.9, r)
    return (r + calm * (16 * np.sin(5 * a + r / 190) + 9 * np.sin(9 * a - r / 120))) / spec["pitch"]


def current(x, y, spec):
    """A current: three slow waves, level enough to pass behind a person."""
    return (y + 46 * np.sin(x / 260 + y / 520) + 22 * np.sin(x / 118 - y / 300 + 1)) / spec["pitch"]


def engrave(spec, tall):
    photo = Image.open(ROOT / spec["source"]).convert("RGB")
    pw, ph = photo.size
    left, top, crop = spec["tall"] if tall else spec["wide"]
    photo = photo.crop((0, 0, pw, ph - crop))
    ph -= crop
    below = 170 if tall else 0
    field = extend(photo, left, top, left if tall else 0, below)
    h, w = field.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = xx - left, yy - top

    phase = spec["lines"](x, y, spec)
    gy, gx = np.gradient(phase)
    aa = np.maximum(np.hypot(gx, gy) * 1.1, 1e-4)
    distance = np.abs(phase - np.floor(phase) - 0.5)

    # How completely the lines close: 1 is photograph, 0 is ground.
    fx, fy, rx, ry = spec["face"]
    dx, dy = (x - fx) / rx, (y - fy) / ry
    if tall:
        reach = np.maximum(np.hypot(dx * 0.62, np.minimum(dy, 0)), 0)
        close = 1 - smooth(0.95, 1.75, reach)
        close *= 1 - smooth(ph * 0.70, ph + below * 0.9, y + 40 * np.sin(x / 210))
        close *= smooth(-top, spec["head"], y + 10)
    else:
        reach = np.hypot(np.minimum(dx, 0), np.minimum(dy, 0) * 0.8)
        close = 1 - smooth(1.0, 3.35, reach)
        close *= smooth(-top * 0.9, spec["head"], y + 14 * np.sin(x / 160))
    light = (field @ np.array([0.3, 0.55, 0.15], np.float32)) / 255
    light = np.clip(light / np.percentile(light, 92), 0, 1.2)
    width = close * (0.42 + 0.58 * light) + 0.62 * smooth(0.40, 0.98, close)
    alpha = np.clip((width * 0.5 - distance) / aa + 0.5, 0, 1)
    alpha = np.maximum(alpha, smooth(0.97, 1.0, close)) * smooth(0.0, 0.10, close)
    # The navigation sits on the top band, so the lines fall quiet there.
    header = 84 / 390 * w / h if tall else 84 / 790
    alpha *= 0.14 + 0.86 * smooth(header * 0.75, header * 1.5, yy / h)

    rgba = np.dstack([field, alpha * 255]).clip(0, 255).astype(np.uint8)
    image = Image.fromarray(rgba, "RGBA")
    size = (900, round(900 * h / w)) if tall else (round(1080 * w / h), 1080)
    image = image.resize(size, Image.LANCZOS)
    name = f'{spec["name"]}-hero{"-720" if tall else ""}.webp'
    image.save(ROOT / name, "WEBP", quality=78, alpha_quality=60, method=6)
    print(name, image.size, (ROOT / name).stat().st_size)


def tone_map():
    """Homepage: how much light falls on the face, and where the person ends.

    The backdrop is pure orange, so the blue channel holds the person alone.
    The shader reads the left half as tone and the right half as silhouette.
    """
    photo = Image.open(ROOT / "monero-hero.png").convert("RGB")
    a = np.asarray(photo.filter(ImageFilter.GaussianBlur(2)), np.float32)
    red, green, blue = a[..., 0], a[..., 1], a[..., 2]
    backdrop = smooth(62, 100, red) * (1 - smooth(26, 46, blue))
    person = Image.fromarray(((backdrop < 0.5) * 255).astype(np.uint8))
    person = person.filter(ImageFilter.MinFilter(9)).filter(ImageFilter.MaxFilter(9))
    # The shaded neck is as orange as the backdrop, so it is outlined by hand.
    ImageDraw.Draw(person).polygon([(468, 560), (862, 560), (800, 700), (782, 830), (880, 1000), (560, 1000), (488, 740)], fill=255)
    ImageDraw.Draw(person).ellipse((416, 478, 500, 612), fill=255)
    # Keep the region connected to the face, then close the gaps inside it.
    seed = person.copy()
    ImageDraw.floodfill(seed, (665, 420), 128)
    body = Image.fromarray(((np.asarray(seed) == 128) * 255).astype(np.uint8))
    body = body.filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.MinFilter(25))
    body = body.filter(ImageFilter.GaussianBlur(7)).point(lambda v: 255 if v > 127 else 0)
    outside = Image.new("L", (body.width + 2, body.height + 1), 0)
    outside.paste(body, (1, 1))
    ImageDraw.floodfill(outside, (0, 0), 200)
    body = Image.fromarray(((np.asarray(outside)[1:, 1:-1] != 200) * 255).astype(np.uint8))
    light = 0.25 * red + 0.45 * green + 0.30 * blue
    light = np.clip(light / 205, 0, 1) * 255
    sheet = Image.new("L", (1280, 640))
    sheet.paste(Image.fromarray(light.astype(np.uint8)).resize((640, 640), Image.LANCZOS), (0, 0))
    sheet.paste(body.filter(ImageFilter.GaussianBlur(5)).resize((640, 640), Image.LANCZOS), (640, 0))
    sheet.save(ROOT / "portrait-tone.webp", "WEBP", quality=70, method=6)
    print("portrait-tone.webp", (ROOT / "portrait-tone.webp").stat().st_size)


PORTRAITS = [
    dict(name="monero", source="monero-hero.png", lines=rings, centre=(632, 612), disc=578, pitch=17.0,
         face=(665, 420, 330, 420), head=70, wide=(900, 170, 0), tall=(0, 250, 150)),
    dict(name="plasma", source="plasma-hero.jpg", lines=current, pitch=15.0,
         face=(480, 420, 215, 400), head=10, wide=(900, 190, 250), tall=(0, 250, 400)),
    dict(name="aave", source="aave-hero.png", lines=rings, centre=(543, 560), disc=440, pitch=15.0,
         face=(560, 520, 330, 460), head=60, wide=(900, 110, 260), tall=(0, 190, 420)),
]

if __name__ == "__main__":
    for portrait in PORTRAITS:
        engrave(portrait, False)
        engrave(portrait, True)
    tone_map()
