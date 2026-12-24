#!/usr/bin/env python3
"""Draw the engraved plates used in the long field notes.

Each plate is plain geometry: lines whose swelling carries the tone, as on a
banknote. Standard library only; the output is deterministic.
Usage: python3 scripts/build-plates.py
"""
from math import cos, exp, hypot, pi, sin
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "plates"
W, H = 1600, 640


def number(value):
    return f"{value:.1f}".rstrip("0").rstrip(".").replace("-0.", "-.") or "0"


def path(points):
    """Relative coordinates keep the file small; rounding never accumulates."""
    px, py = (round(v, 1) for v in points[0])
    out = [f"M{number(px)} {number(py)}l"]
    for x, y in points[1:]:
        x, y = round(x, 1), round(y, 1)
        dx, dy = number(round(x - px, 1)), number(round(y - py, 1))
        out.append(f"{dx}{dy if dy[0] == '-' else ' ' + dy} ")
        px, py = x, y
    return "".join(out).rstrip() + "z"


def ribbon(points, widths):
    """Turn a centre line and its widths into one closed outline."""
    left, right = [], []
    last = len(points) - 1
    for i, ((x, y), w) in enumerate(zip(points, widths)):
        (ax, ay), (bx, by) = points[max(0, i - 1)], points[min(last, i + 1)]
        length = hypot(bx - ax, by - ay) or 1
        nx, ny = -(by - ay) / length * w / 2, (bx - ax) / length * w / 2
        left.append((x + nx, y + ny))
        right.append((x - nx, y - ny))
    return path(left + right[::-1])


def save(name, body, width=W, height=H):
    OUT.mkdir(exist_ok=True)
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">{body}</svg>\n'
    (OUT / name).write_text(svg)
    print(name, len(svg))


def units():
    """Monero: one coin, repeated without a single difference."""
    rings = []
    for k in range(12):
        base = 9 + k * 7
        for side in (1, -1):
            swell = 11 * sin(pi * k / 12) ** 0.8 * side
            ring = []
            for i in range(144):
                a = i / 144 * 2 * pi
                r = base + swell * sin(9 * a)
                ring.append((r * cos(a), r * sin(a)))
            rings.append(path(ring))
    coin = f'<g id="c" fill="none" stroke="#b06a35" stroke-width="1.15"><path d="{"".join(rings)}"/><circle r="93.5"/><circle r="97" stroke-width="1.8"/></g>'
    uses = []
    for row in range(-1, 5):
        for col in range(-1, 9):
            if (row, col) != (-1, -1):
                uses.append(f'<use href="#c" x="{col * 208 + (row % 2) * 104}" y="{70 + row * 180}"/>')
    save("units.svg", f"<defs>{coin}</defs>{''.join(uses)}")


def strands():
    """Plasma: three bundles that cross and never merge."""
    body = []
    for k, colour in enumerate(("#87908c", "#4f8f78", "#7c7fc0")):
        lines = []
        for j in range(21):
            t = j / 20 * 2 - 1
            points, widths = [], []
            for i in range(101):
                x = -20 + i * (W + 40) / 100
                a = x / W * 2 * pi * 1.25 + k * 2 * pi / 3
                centre = H / 2 + 205 * sin(a)
                spread = 78 + 34 * cos(a * 2 + 0.6)
                twist = sin(t * pi / 2 + 0.35 * sin(a + 1))
                points.append((x, centre + spread * twist))
                widths.append(0.7 + 3.1 * max(0, cos(t * 1.5 + 0.9 * cos(a))) ** 2)
            lines.append(ribbon(points, widths))
        body.append(f'<path fill="{colour}" d="{"".join(lines)}"/>')
    save("strands.svg", "".join(body))


def pool():
    """Aave: one surface, moved from two sides."""
    lines = []
    for j in range(58):
        depth = j / 57
        y0 = 70 + 640 * depth ** 1.55
        scale = 0.22 + 0.95 * depth
        points, heights = [], []
        for i in range(121):
            x = -20 + i * (W + 40) / 120
            wx, wy = (x - W / 2) / scale, 1500 * depth
            h = 0
            for sx, sy, phase in ((-430, 560, 0), (520, 800, 1.7)):
                d = hypot(wx - sx, (wy - sy) * 1.25)
                h += 62 * exp(-d / 620) * cos(d / 62 + phase)
            heights.append(h * scale)
            points.append((x, y0 - h * scale * 0.55))
        widths = []
        for i in range(121):
            slope = heights[min(120, i + 1)] - heights[max(0, i - 1)]
            light = max(0, min(1, 0.42 + slope / (34 * scale)))
            widths.append((0.6 + 6.4 * light ** 1.6) * (0.25 + 0.85 * depth))
        lines.append(ribbon(points, widths))
    save("pool.svg", f'<path fill="#7c6bd2" d="{"".join(lines)}"/>')


def turns():
    """Thesis: a single line; every turn is wider than the last."""
    size, loops, steps = 1200, 26, 120
    points, widths = [], []
    for i in range(loops * steps + 1):
        a = i / steps * 2 * pi
        t = i / (loops * steps)
        r = 6 + 560 * t
        x, y = cos(a), sin(a)
        wave = 9 * t * sin(6 * a + 5 * t * pi)
        points.append((size / 2 + (r + wave) * x, size / 2 + (r + wave) * y))
        relief = 0.5 + 0.5 * sin(6 * a + 5 * t * pi + 1.2)
        side = 0.5 - 0.5 * (x * 0.7 + y * 0.7)
        widths.append((1.2 + 12.5 * relief * (0.35 + 0.65 * side)) * min(1, 0.25 + t * 1.6))
    save("turns.svg", f'<path fill="#14191b" d="{ribbon(points, widths)}"/>', size, size)


units()
strands()
pool()
turns()
