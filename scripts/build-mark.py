#!/usr/bin/env python3
"""Cut the site mark's character out of its square, so it stands on the page.

Usage: python3 scripts/build-mark.py   (needs opencv-python-headless and numpy)
Reads eg-mark.png, writes eg-head.webp. The character's pixels are not altered;
only the background behind it is removed.
"""
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
photo = cv2.imread(str(ROOT / "eg-mark.png"))
side = photo.shape[0]
at = lambda points: (np.array(points) / 480 * side).astype(np.int32)
# Hand-set hints: everything outside the first outline is background,
# everything inside the second is the character.
outer = at([[150, 470], [92, 425], [78, 390], [5, 345], [2, 280], [28, 255], [10, 215], [18, 130], [70, 60], [170, 10], [290, 2], [380, 30], [415, 90], [418, 125], [475, 165], [480, 250], [440, 330], [400, 372], [396, 440], [340, 470]])
inner = at([[165, 462], [105, 415], [80, 375], [35, 350], [20, 310], [38, 285], [75, 290], [62, 200], [95, 110], [190, 50], [300, 45], [370, 80], [390, 150], [440, 170], [455, 220], [400, 300], [375, 390], [330, 455], [235, 465]])
mask = np.full(photo.shape[:2], cv2.GC_BGD, np.uint8)
cv2.fillPoly(mask, [outer], cv2.GC_PR_FGD)
cv2.fillPoly(mask, [inner], cv2.GC_FGD)
cv2.grabCut(photo, mask, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
solid = np.isin(mask, (cv2.GC_FGD, cv2.GC_PR_FGD)).astype(np.uint8)
count, parts, stats, _ = cv2.connectedComponentsWithStats(solid)
solid = (parts == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.float32)
solid = cv2.morphologyEx(solid, cv2.MORPH_CLOSE, np.ones((9, 9)))
alpha = np.clip(cv2.GaussianBlur(solid, (0, 0), 2.2) * 2 - 1.0, 0, 1)
# The collar fades out below, like the coats in the portraits.
row = np.arange(side)[:, None] / side
alpha *= np.clip((0.985 - row) / 0.06, 0, 1)
cut = cv2.resize(np.dstack([photo, alpha * 255]).astype(np.uint8), (168, 168), interpolation=cv2.INTER_AREA)
cv2.imwrite(str(ROOT / "eg-head.webp"), cut, [cv2.IMWRITE_WEBP_QUALITY, 88])
print("eg-head.webp", (ROOT / "eg-head.webp").stat().st_size)
