#!/usr/bin/env python3
"""Grow the leaf veins that ripple.js draws under every page.

The network is not drawn but grown, the way a leaf is thought to do it: every
channel widens with the flow it carries, and the demand moves about, so the plant
keeps loops as well as branches (Corson 2010; Katifori, Szollosi, Magnasco 2010).
The sheet repeats down the page. Output: leaf.bin, chains of points with widths.

Needs numpy and scipy, for this script only. Deterministic.
Usage: python3 scripts/build-veins.py
"""
from pathlib import Path
import sys

import numpy as np
from scipy.sparse import csc_matrix
from scipy.sparse.linalg import splu
from scipy.spatial import Delaunay, cKDTree

OUT = Path(__file__).resolve().parent.parent / "leaf.bin"
W, H = 1600.0, 2880.0           # CSS pixels; H is one repeat, 80 at each side is spare
STEP = float(sys.argv[2]) if len(sys.argv) > 2 else 18.5
RIB = 80 + 0.62 * 1440                  # where the midrib runs
SIDE = H / 13                   # distance between side veins on one side
rng = np.random.default_rng(7)


def scatter():
    """Evenly spread points without a grid (best candidate, then two relaxations)."""
    nx, ny = int(W / STEP), int(H / (STEP * 0.87))
    y, x = np.mgrid[0:ny, 0:nx]
    p = np.stack([(x + 0.5 * (y % 2)) * W / nx, (y + 0.5) * H / ny], -1).reshape(-1, 2)
    p += rng.normal(0, STEP * 0.27, p.shape)
    p[:, 0] = np.clip(p[:, 0], 0, W)
    p[:, 1] %= H
    return p


def mesh(p):
    """Neighbours on a strip that closes on itself at top and bottom."""
    n = len(p)
    q = np.concatenate([p, p + [0, H], p - [0, H]])
    t = Delaunay(q).simplices
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    e = e[(e < n).any(1)]
    d = np.linalg.norm(q[e[:, 0]] - q[e[:, 1]], axis=1)
    e = np.sort(e[d < STEP * 2.4] % n, axis=1)
    return np.unique(e[e[:, 0] != e[:, 1]], axis=0)


def gap(a, b):
    d = b - a
    d[..., 1] -= H * np.round(d[..., 1] / H)
    return d


p = scatter()
# The midrib is given; everything else grows from it.
on = np.abs(p[:, 0] - RIB) < STEP * 0.62
order = np.argsort(p[on, 1])
rib = np.flatnonzero(on)[order]
keep = [rib[0]]
for k in rib[1:]:
    if p[k, 1] - p[keep[-1], 1] > STEP * 0.6:
        keep.append(k)
drop = np.setdiff1d(rib, keep)
p[keep, 0] = RIB
p = np.delete(p, drop, 0)
e = mesh(p)
rib = np.abs(p[:, 0] - RIB) < 1e-6
spine = np.flatnonzero(rib)[np.argsort(p[rib, 1])]
e = e[~(rib[e[:, 0]] & rib[e[:, 1]])]
e = np.concatenate([e, np.sort(np.stack([spine, np.roll(spine, -1)], -1), axis=1)])
n, m = len(p), len(e)
length = np.linalg.norm(gap(p[e[:, 0]], p[e[:, 1]]), axis=1)
mid = p[e[:, 0]] + gap(p[e[:, 0]], p[e[:, 1]]) / 2

# Side veins start as a faint preference, left and right in turn.
off = mid[:, 0] - RIB
reach = np.abs(off)


def climb(reach):
    """How far a side vein has risen at this distance from the midrib."""
    return 0.80 * reach - 0.00034 * reach ** 2 + 0.6e-7 * reach ** 3


side = np.floor((mid[:, 1] + climb(reach)) / SIDE + 0.5 * (off > 0) + 0.5)
wander = 9 * np.sin(mid[:, 0] / 97 + side * 2.1) + 5 * np.sin(mid[:, 0] / 45 + side) + 22 * np.sin(side * 5.7)
row = (mid[:, 1] + climb(reach) + wander) / SIDE + 0.5 * (off > 0)
near = np.abs(row - np.round(row)) * SIDE
slope = 0.80 - 0.00068 * reach + 1.8e-7 * reach ** 2
way = np.stack([np.sign(off), -slope], -1) / np.hypot(1, slope)[:, None]
run = np.abs((gap(p[e[:, 0]], p[e[:, 1]]) * way).sum(1)) / length
c = np.exp(rng.normal(0, 0.5, m)) * (1 + 260 * np.exp(-(near / (STEP * 0.62)) ** 2) * run ** 4 * np.exp(-reach / 700))

free = np.flatnonzero(~rib)
index = -np.ones(n, int)
index[free] = np.arange(len(free))
a, b = e[:, 0], e[:, 1]
ia, ib = index[a], index[b]
both = (ia >= 0) & (ib >= 0)
tree = cKDTree(np.stack([p[free, 0], p[free, 1]], -1))
F = len(free)

for turn in range(46):
    k = c / length
    diag = np.zeros(F)
    np.add.at(diag, ia[ia >= 0], k[ia >= 0])
    np.add.at(diag, ib[ib >= 0], k[ib >= 0])
    rows = np.concatenate([np.arange(F), ia[both], ib[both]])
    cols = np.concatenate([np.arange(F), ib[both], ia[both]])
    vals = np.concatenate([diag * (1 + 1e-9), -k[both], -k[both]])
    solve = splu(csc_matrix((vals, (rows, cols)), (F, F)))
    # Demand: a little everywhere, and thirsty patches that move from turn to turn.
    batch = 72
    load = np.full((F, batch), 0.16)
    for s in range(batch):
        for _ in range(9):
            x, y, r = rng.uniform(0, W), rng.uniform(0, H), rng.choice([34, 60, 130])
            hit = tree.query_ball_point([x, y], r)
            load[hit, s] += 95.0 / max(len(hit), 6)
    drops = solve.solve(load)
    full = np.zeros((n, batch))
    full[free] = drops
    q2 = ((k[:, None] * (full[a] - full[b])) ** 2).mean(1)
    grown = q2 ** 0.56
    grown /= grown.max()
    c = 0.45 * c / c.max() + 0.55 * grown if turn else grown + 1e-7
    c = np.maximum(c, 1e-9)

flow = np.sqrt(q2)
size = (flow / np.quantile(flow, 0.9995)) ** 0.46
alive = size > float(sys.argv[3]) if len(sys.argv) > 3 else size > 0.052

# Into the leaf: side veins rise from the midrib, and nothing runs quite straight.
pos = p.copy()
turn = 2 * np.pi * pos[:, 1] / H
pos[:, 0] += 34 * np.sin(turn * 2) + 12 * np.sin(turn * 5 + 1.0)
pos[:, 1] += 12 * np.sin(p[:, 0] / 150 + turn * 3)
alive |= rib[e[:, 0]] & rib[e[:, 1]]

e, size = e[alive], size[alive]
ribs = rib[e[:, 0]] & rib[e[:, 1]]
size[~ribs] *= 0.80
size[ribs] = 1.25

# Tension: a thick vein pulls itself straight and the thin ones hang on to it.
a, b = e[:, 0], e[:, 1]
pull = size ** 3
for _ in range(9):
    total, weight = np.zeros((n, 2)), np.zeros(n)
    d = gap(pos[a], pos[b])
    np.add.at(total, a, d * pull[:, None])
    np.add.at(total, b, -d * pull[:, None])
    np.add.at(weight, a, pull)
    np.add.at(weight, b, pull)
    pos += 0.42 * total / np.maximum(weight, 1e-12)[:, None]

# The large veins are stiffer still.
stiff = size > 0.24
for _ in range(16):
    total, weight = np.zeros((n, 2)), np.zeros(n)
    d = gap(pos[a[stiff]], pos[b[stiff]])
    w = pull[stiff]
    np.add.at(total, a[stiff], d * w[:, None])
    np.add.at(total, b[stiff], -d * w[:, None])
    np.add.at(weight, a[stiff], w)
    np.add.at(weight, b[stiff], w)
    move = 0.42 * total / np.maximum(weight, 1e-12)[:, None]
    pos += move
    # Small veins give way with them.
    slack = np.zeros((n, 2))
    share = np.zeros(n)
    np.add.at(slack, a, move[b]); np.add.at(slack, b, move[a])
    np.add.at(share, a, 1.0); np.add.at(share, b, 1.0)
    still = weight == 0
    pos[still] += 0.8 * (slack / np.maximum(share, 1)[:, None])[still]

# Chains from junction to junction, thickest first.
links = [[] for _ in range(n)]
for k, (s, t) in enumerate(e):
    links[s].append((t, k))
    links[t].append((s, k))
done = np.zeros(len(e), bool)
chains = []


def follow(at, k):
    """Walk on through each junction along the vein that continues this one best."""
    way, wide = [at], []
    while True:
        done[k] = True
        nxt = e[k, 1] if e[k, 0] == at else e[k, 0]
        way.append(nxt)
        wide.append(size[k])
        come = gap(pos[at], pos[nxt])
        best, score = None, 0.35
        for other, j in links[nxt]:
            if done[j]:
                continue
            go = gap(pos[nxt], pos[other])
            line = come @ go / (np.linalg.norm(come) * np.linalg.norm(go) + 1e-9)
            like = min(size[j], size[k]) / max(size[j], size[k])
            if line > 0.2 and like > 0.45 and line * like > score:
                best, score = j, line * like
        if best is None:
            return way, wide
        at, k = nxt, best


for k in np.argsort(-size):
    if done[k]:
        continue
    way, wide = follow(e[k, 0], k)
    back, more = [], []
    s = e[k, 0]
    options = [(size[j], j) for _, j in links[s] if not done[j]]
    if options:
        come = gap(pos[e[k, 1]], pos[s])
        for _, j in sorted(options, reverse=True):
            other = e[j, 1] if e[j, 0] == s else e[j, 0]
            go = gap(pos[s], pos[other])
            if come @ go / (np.linalg.norm(come) * np.linalg.norm(go) + 1e-9) > 0.6 and size[j] / size[k] > 0.45:
                back, more = follow(s, j)
                break
    if back:
        way, wide = back[::-1] + way[1:], more[::-1] + wide
    chains.append((way, wide))

# Points: x, y as quarter pixels relative to the last, width as a byte.
blob = bytearray()
count = 0
for way, wide in chains:
    if len(way) < 2 or (len(way) == 2 and wide[0] < 0.06):
        continue
    w = np.concatenate([[wide[0]], (np.array(wide[1:]) + np.array(wide[:-1])) / 2, [wide[-1]]])
    w = np.convolve(np.pad(w, 2, "edge"), [0.1, 0.25, 0.3, 0.25, 0.1], "valid")
    # A joint is webbed; a free end runs out.
    for at, tip in ((0, way[0]), (-1, way[-1])):
        others = [size[k] for _, k in links[tip]]
        if len(others) == 1:
            w[at] *= 0.35
        elif max(others) > 1.25 * w[at]:
            w[at] = min(w[at] * 1.9, max(others))
    xy = [pos[way[0]].copy()]
    for s, t in zip(way, way[1:]):
        xy.append(xy[-1] + gap(pos[s], pos[t]))
    xy = np.array(xy)
    # Leave out the points a curve through the others would reach anyway.
    pick = [0]
    for i in range(1, len(xy) - 1):
        s, t = xy[pick[-1]], xy[i + 1]
        d = t - s
        away = abs(d[0] * (xy[i] - s)[1] - d[1] * (xy[i] - s)[0]) / (np.linalg.norm(d) + 1e-9)
        if away > 0.9 or np.linalg.norm(xy[i + 1] - s) > 28:
            pick.append(i)
    pick.append(len(xy) - 1)
    xy, w = xy[pick] - [80, 0], w[pick]
    # No step may be longer than a signed byte can say.
    where = np.concatenate([[0], np.cumsum(np.maximum(1, np.ceil(np.abs(np.diff(xy, axis=0)).max(1) / 30)))])
    every = np.arange(where[-1] + 1)
    xy = np.stack([np.interp(every, where, xy[:, k]) for k in (0, 1)], -1)
    xy, w = np.round(xy * 4).astype(int), np.interp(every, where, w)
    first = xy[0].copy()
    first[1] %= int(H * 4)
    blob += int(len(xy)).to_bytes(2, "little") + int(first[0]).to_bytes(2, "little", signed=True) + int(first[1]).to_bytes(2, "little", signed=True)
    for i in range(len(xy)):
        d = xy[i] - xy[i - 1] if i else np.zeros(2, int)
        blob += bytes([int(np.clip(d[0], -127, 127)) & 255, int(np.clip(d[1], -127, 127)) & 255, int(np.clip(w[i] * 200, 1, 255))])
        count += 1
target = Path(sys.argv[1]) if len(sys.argv) > 1 and sys.argv[1] != "-" else OUT
target.write_bytes(bytes(blob))
print(f"{len(chains)} veins, {count} points, {len(blob)} bytes, alive {alive.mean():.2f}")
