#!/usr/bin/env python3
"""Engrave the field-note portraits into their openings.

Each opening has two layers in one register. Behind, the surroundings of the
photograph are cut into lines that take their colour and width from it and
follow the outline of the person. In front stands the person, untouched, until
the coat goes over into the same lines at the lower edge.

`scripts/portraits/` holds what the photographs do not: the outlines (from an
open segmentation model) and, for the homepage, a height map (an open face-mesh
model for the face, a rounded solid for the rest). No model is published.

Requires numpy and Pillow. Usage: python3 scripts/build-portraits.py
"""
from multiprocessing import Pool
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
GEOMETRY = ROOT / "scripts" / "portraits"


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


def fill_behind(photo, mask):
    """The backdrop without the person, softly, for the lines that pass behind."""
    a = np.asarray(photo, np.float32)
    keep = np.asarray(mask.filter(ImageFilter.MaxFilter(15)), np.float32) / 255 < 0.02
    soft = lambda v, r: np.asarray(Image.fromarray(v.clip(0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32)
    result, done = np.where(keep[..., None], a, 0), keep.astype(np.float32)
    for radius in (6, 18, 50, 130, 320):
        weight = soft(keep * 255.0, radius)
        colour = soft(np.where(keep[..., None], a, 0), radius) * 255 / np.maximum(weight, 1)[..., None]
        k = smooth(8, 60, weight) * (1 - done)
        result += colour * k[..., None]
        done += k
    return result / np.maximum(done, 1e-3)[..., None]


def distance_from(mask):
    """How far each point lies from the person, in photograph pixels."""
    step = 6
    small = mask.resize((mask.width // step, mask.height // step), Image.BILINEAR)
    inside = np.asarray(small) > 127
    points = np.argwhere(inside & ~(np.roll(inside, 1, 0) & np.roll(inside, -1, 0) & np.roll(inside, 1, 1) & np.roll(inside, -1, 1)))
    yy, xx = np.mgrid[0:small.height, 0:small.width]
    best = np.full(inside.shape, 1e9, np.float32)
    for y, x in points:
        best = np.minimum(best, (yy - y) ** 2 + (xx - x) ** 2)
    best = np.where(inside, 0, np.sqrt(best) * step).astype(np.float32)
    for _ in range(6):  # soften the creases where two sides are equally near
        p = np.pad(best, 1, "edge")
        best = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + 2 * best) / 6
    return np.asarray(Image.fromarray(best).resize(mask.size, Image.BICUBIC))


def engrave(spec, tall):
    """Two layers in one register: the engraved world, and the person before it."""
    photo = Image.open(ROOT / spec["source"]).convert("RGB")
    mask = Image.open(GEOMETRY / f'{spec["name"]}-mask.png').convert("L")
    pw, ph = photo.size
    left, top, crop = spec["tall"] if tall else spec["wide"]
    photo, mask = photo.crop((0, 0, pw, ph - crop)), mask.crop((0, 0, pw, ph - crop))
    ph -= crop
    below = 60 if tall else spec.get("below", 0)
    pad = (left, top, left if tall else 0, below)
    world = extend(Image.fromarray(fill_behind(photo, mask).clip(0, 255).astype(np.uint8)), *pad)
    person = extend(photo, *pad)
    # Off the photograph the outline runs on downwards, but never sideways.
    cut = np.pad(np.pad(np.asarray(mask, np.float32) / 255, ((0, below), (0, 0)), "edge"), ((top, 0), (left, pad[2])))
    far = distance_from(Image.fromarray((cut * 255).astype(np.uint8)))
    h, w = far.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = xx - left, yy - top

    # Close to the person the lines gather along the outline; further out they
    # open into the rings or the current of the subject.
    spec = {**spec, "pitch": spec["pitch"] * (1.45 if tall else 1)}
    phase = spec["lines"](x, y, spec) - 5.5 * np.exp(-far / 90)
    gy, gx = np.gradient(phase)
    aa = np.maximum(np.hypot(gx, gy) * 1.1, 1e-4)
    distance = np.abs(phase - np.floor(phase) - 0.5)
    ink = lambda width: np.clip((width * 0.5 - distance) / aa + 0.5, 0, 1)

    header = 84 / 390 * w / h if tall else 84 / 905
    quiet = 0.12 + 0.88 * smooth(header * 0.75, header * 1.6, yy / h)
    light = (world @ np.array([0.3, 0.55, 0.15], np.float32)) / 255
    light = np.clip(light / np.percentile(light, 92), 0, 1.1)
    open_ = 1 - smooth(spec["reach"] * 0.10, spec["reach"], far)
    open_ = open_ * (0.55 + 0.45 * smooth(0.27, 0.52, xx / w)) * smooth(0, 0.10, xx / w) if not tall else open_ * smooth(-0.02, 0.05, np.minimum(xx, w - xx) / w)
    foot = 1 - (smooth(0.78, 1.0, yy / h) if tall else smooth(0.86, 1.0, yy / h))
    width = open_ * (0.24 + 0.46 * light) * smooth(0, 0.10, yy / h) * (0.12 + 0.88 * foot)
    end = smooth(0.0, 0.22, foot)  # lines taper to a hair before they stop
    alpha = ink(width) * smooth(0.0, 0.10, open_) * quiet * end * (1 if tall else 0.66 + 0.34 * smooth(0.27, 0.52, xx / w))
    if not tall:  # Small print sits under the opening on the left; the lines leave it alone.
        alpha = alpha * (1 - smooth(0.80, 0.87, yy / h) * (1 - smooth(0.30, 0.56, xx / w)))
    # Away from the photograph the lines take one ink, so they carry to the far edge.
    tint = smooth(60, 520, np.maximum.reduce([-x, -y, x - pw])) if not tall else smooth(20, 200, -y)
    world = world * (1 - tint)[..., None] + np.array(spec["ink"], np.float32) * tint[..., None]
    # The person throws a soft shade on the lines right behind.
    world = world * (1 - 0.45 * np.exp(-far / 26))[..., None]

    # The person is the photograph, untouched, until the coat goes over into lines.
    dark = 1 - np.clip((person @ np.array([0.3, 0.55, 0.15], np.float32)) / 255, 0, 1)
    solid = 1 - (smooth(0.72, 0.93, yy / h + 0.02 * np.sin(x / 90)) if tall else smooth(0.70, 0.87, yy / h + 0.02 * np.sin(x / 90)))
    lines = ink(np.maximum(solid * 1.6, (0.30 + 0.40 * dark) * (0.08 + 0.92 * foot)))
    body = cut * np.maximum(lines, smooth(0.80, 1.0, solid)) * end
    side = smooth(0, 0.10, x / pw) * (smooth(0, 0.10, (pw - x) / pw) if tall else 1)
    body = body * side

    def save(name, rgb, alpha, size, quality):
        image = Image.fromarray(np.dstack([rgb, alpha * 255]).clip(0, 255).astype(np.uint8), "RGBA").resize(size, Image.LANCZOS)
        pixels = np.asarray(image).copy()
        # The lines live in the alpha channel; a few steps are enough and weigh half.
        pixels[..., 3] = np.round(pixels[..., 3] / 255 * 7) / 7 * 255
        Image.fromarray(pixels, "RGBA").save(ROOT / name, "WEBP", quality=quality, alpha_quality=40, method=6)
        print(name, size, (ROOT / name).stat().st_size)

    size = (840, round(840 * h / w)) if tall else (round(1200 * w / h), 1200)
    save(f'{spec["name"]}-hero{"-720" if tall else ""}.webp', world, alpha, size, 45)
    save(f'{spec["name"]}-person{"-720" if tall else ""}.webp', person, body, size, 74 if tall else 80)


def living(spec, tall):
    """What the shader needs to cut the same opening again on every frame.

    The backdrop in colour, and one field sheet: how close the person is, how
    far (red, green), and the height of the person (blue); beside it, light. `portrait.js` holds
    the line drawing itself, which repeats engrave() above.
    """
    photo = Image.open(ROOT / spec["source"]).convert("RGB")
    mask = Image.open(GEOMETRY / f'{spec["name"]}-mask.png').convert("L")
    relief = Image.open(GEOMETRY / f'{spec["name"]}-relief.png').convert("L").resize(photo.size, Image.BICUBIC)
    pw, ph = photo.size
    if not tall:  # The person, at the full resolution of the photograph.
        Image.merge("RGBA", (*photo.split(), mask)).save(ROOT / f'{spec["name"]}-figure.webp', "WEBP", quality=88, alpha_quality=90, method=6)
    left, top, crop = spec["tall"] if tall else spec["wide"]
    ph -= crop
    photo, mask, relief = (layer.crop((0, 0, pw, ph)) for layer in (photo, mask, relief))
    below = 60 if tall else spec.get("below", 0)
    right = left if tall else 0
    world = extend(Image.fromarray(fill_behind(photo, mask).clip(0, 255).astype(np.uint8)), left, top, right, below)
    outside = lambda layer: np.pad(np.pad(np.asarray(layer, np.float32) / 255, ((0, below), (0, 0)), "edge"), ((top, 0), (left, right)))
    far, height = distance_from(Image.fromarray((outside(mask) * 255).astype(np.uint8))), outside(relief)
    h, w = far.shape
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = xx - left, yy - top
    light = (world @ np.array([0.3, 0.55, 0.15], np.float32)) / 255
    bright = float(np.percentile(light, 92))
    tint = smooth(60, 520, np.maximum.reduce([-x, -y, x - pw])) if not tall else smooth(20, 200, -y)
    world = world * (1 - tint)[..., None] + np.array(spec["ink"], np.float32) * tint[..., None]
    end = "-720" if tall else ""
    size = (840, round(840 * h / w)) if tall else (round(1200 * w / h), 1200)
    image = lambda a: Image.fromarray((a * 255).clip(0, 255).astype(np.uint8))
    Image.fromarray(world.clip(0, 255).astype(np.uint8)).resize(size, Image.LANCZOS).save(ROOT / f'{spec["name"]}-world{end}.webp', "WEBP", quality=82, method=6)
    small = (size[0] // 2, size[1] // 2)
    field = [image(a).resize(small, Image.BICUBIC) for a in (np.exp(-far / 90), np.clip(far / spec["reach"], 0, 1), height)]
    # Beside it, how bright the backdrop is there: the width of its lines.
    field = np.hstack([np.dstack([np.asarray(a) for a in field]), np.repeat(np.asarray(image(np.clip(light / bright, 0, 1.1) / 1.1).filter(ImageFilter.GaussianBlur(1)).resize(small, Image.BICUBIC))[..., None], 3, 2)])
    Image.fromarray(field).save(ROOT / f'{spec["name"]}-field{end}.webp', "WEBP", lossless=True, method=6)
    print(spec["name"], "tall" if tall else "wide", "frame", w, h, small)


def tone_map():
    """Homepage: three panels the shader reads side by side.

    Tone (how much light falls on the person, with local contrast so the eyes
    survive the engraving), outline with a soft halo outside it, and relief:
    the shape of the face, so the lines can wrap around it.
    """
    side = 720
    photo = Image.open(ROOT / "monero-hero.png").convert("RGB").resize((side, side), Image.LANCZOS)
    light = np.asarray(photo, np.float32) @ np.array([0.25, 0.45, 0.30], np.float32) / 225
    light = np.clip(light, 0, 1) ** 0.88
    blur = lambda a, r: np.asarray(Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r)), np.float32) / 255
    light = np.clip(light + 0.28 * (light - blur(light, 18)) + 0.30 * (light - blur(light, 2)), 0, 1)
    mask = np.asarray(Image.open(GEOMETRY / "monero-mask.png").convert("L").resize((side, side), Image.LANCZOS), np.float32) / 255
    outline = np.where(mask > 0.02, 0.5 + 0.5 * mask, blur(mask, 26) * 0.9)
    relief = np.asarray(Image.open(GEOMETRY / "monero-relief.png").convert("L").resize((side, side), Image.BICUBIC), np.float32) / 255
    sheet = Image.fromarray((np.hstack([light, np.maximum(outline, blur(mask, 26) * 0.9), relief]) * 255).astype(np.uint8))
    sheet.save(ROOT / "portrait-tone.webp", "WEBP", quality=80, method=6)
    print("portrait-tone.webp", sheet.size, (ROOT / "portrait-tone.webp").stat().st_size)


PORTRAITS = [
    dict(name="monero", source="monero-hero.png", lines=rings, centre=(632, 612), disc=578, pitch=10.0, ink=(196, 74, 14),
         reach=1500, below=130, wide=(900, 170, 0), tall=(0, 250, 40)),
    dict(name="plasma", source="plasma-hero.jpg", lines=current, pitch=9.4, ink=(150, 160, 154),
         reach=1300, below=0, wide=(820, 190, 100), tall=(0, 250, 330)),
    dict(name="aave", source="aave-hero.png", lines=rings, centre=(543, 560), disc=440, pitch=9.4, ink=(112, 82, 214),
         reach=1400, below=0, wide=(900, 110, 90), tall=(0, 190, 350)),
]

if __name__ == "__main__":
    with Pool(3) as pool:
        pool.starmap(engrave, [(portrait, tall) for portrait in PORTRAITS for tall in (False, True)])
        pool.starmap(living, [(portrait, tall) for portrait in PORTRAITS for tall in (False, True)])
    tone_map()
