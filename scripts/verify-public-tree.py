#!/usr/bin/env python3
"""Enforce the exact public manifest before copying and on the final build."""
from pathlib import Path, PurePosixPath
import os
import sys

ROOT = Path(__file__).resolve().parents[1]


def fail(message):
    raise SystemExit("public boundary: " + message)


def sensitive(path):
    parts = PurePosixPath(path).parts
    # The standard security.txt directory is the sole hidden-path exception.
    if any(part.startswith(".") and not (i == 0 and part == ".well-known")
           for i, part in enumerate(parts)):
        return True
    name = parts[-1].lower()
    return name == "debug.json" or name.endswith((".key", ".pem", ".p12", ".pfx"))


files = (ROOT / "scripts/public-files.txt").read_text().splitlines()
if not files or len(files) != len(set(files)):
    fail("empty or duplicate manifest")
for name in files:
    path = PurePosixPath(name)
    if (not name or path.is_absolute() or ".." in path.parts
            or path.as_posix() != name or sensitive(name)):
        fail("unsafe manifest entry: " + repr(name))
expected = set(files)
directories = {str(parent) for name in files for parent in PurePosixPath(name).parents
               if str(parent) != "."}

if len(sys.argv) != 2 or sys.argv[1] not in ("source", "dist"):
    fail("usage: verify-public-tree.py source|dist")
mode = sys.argv[1]
base = ROOT if mode == "source" else ROOT / "dist"
if base.is_symlink() or not base.is_dir():
    fail("missing or symbolic-link tree: " + mode)


def check(path):
    name = path.relative_to(base).as_posix()
    if path.is_symlink():
        fail("symbolic link: " + name)
    if sensitive(name):
        fail("hidden or sensitive path: " + name)
    if path.is_dir():
        if name not in directories:
            fail("unlisted directory: " + name)
    elif not path.is_file() or name not in expected:
        fail("unlisted or non-regular file: " + name)


# Source checks cover all contents of public directories and exact root files.
# Other repository files (documentation, tests, tooling) are never copied.
starts = ([base / name for name in sorted({p.split("/")[0] for p in files})]
          if mode == "source" else list(base.iterdir()))
for start in starts:
    check(start)
    if start.is_dir():
        for current, dirs, names in os.walk(start, followlinks=False):
            for child in dirs + names:
                check(Path(current) / child)
for name in files:
    if not (base / name).is_file():
        fail("missing public file: " + name)
print(f"public {mode} boundary passed: {len(files)} files")
