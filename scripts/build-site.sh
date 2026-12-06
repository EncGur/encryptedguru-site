#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/.."

# Validate before removing an existing build or copying any public content.
python3 -B scripts/verify-public-tree.py source
./scripts/audit-source.sh

output="dist"
if [ -L "$output" ]; then
  echo "refusing symbolic-link output directory" >&2
  exit 1
fi
rm -rf "$output"
mkdir -p "$output"

# Exact paths only; never recursively copy a public source directory.
while IFS= read -r file; do
  mkdir -p "$output/$(dirname "$file")"
  cp "$file" "$output/$file"
done < scripts/public-files.txt

# Fail closed on extra/missing paths, hidden/sensitive files and symlinks.
python3 -B scripts/verify-public-tree.py dist
printf 'public build ready: %s files in %s/\n' "$(find "$output" -type f | wc -l | tr -d ' ')" "$output"
