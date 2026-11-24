#!/usr/bin/env sh
# Sitemap and security.txt hygiene: every URL is dated, maps to a published
# page, and the security contact does not silently expire.
set -eu

cd "$(dirname "$0")/.."

python3 - <<'PY'
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path

root = Path(".")
sitemap = (root / "sitemap.xml").read_text()
blocks = re.findall(r"<url>(.*?)</url>", sitemap, re.S)
failures = []
if len(blocks) < 14:
    failures.append(f"sitemap lists only {len(blocks)} URLs")
for block in blocks:
    loc = re.search(r"<loc>(.*?)</loc>", block).group(1)
    lastmod = re.search(r"<lastmod>(.*?)</lastmod>", block)
    if not loc.startswith("https://www.encryptedguru.com/"):
        failures.append(f"non-canonical sitemap URL: {loc}")
        continue
    rel = loc.removeprefix("https://www.encryptedguru.com/")
    page = root / (rel + "index.html" if rel == "" or rel.endswith("/") else rel)
    if not page.is_file():
        failures.append(f"sitemap URL has no source page: {loc}")
    if not lastmod:
        failures.append(f"sitemap URL has no lastmod: {loc}")
        continue
    try:
        stamp = date.fromisoformat(lastmod.group(1))
    except ValueError:
        failures.append(f"lastmod is not YYYY-MM-DD for {loc}: {lastmod.group(1)}")
        continue
    if stamp > date.today():
        failures.append(f"lastmod is in the future for {loc}: {stamp}")

security = (root / ".well-known/security.txt").read_text()
expires = re.search(r"^Expires: (.+)$", security, re.M)
if not expires:
    failures.append("security.txt has no Expires field")
else:
    when = datetime.fromisoformat(expires.group(1).strip().replace("Z", "+00:00"))
    days = (when - datetime.now(timezone.utc)).days
    if days < 30:
        failures.append(f"security.txt expires in {days} days; renew it")
    else:
        print(f"ok: security.txt valid for {days} more days")

if failures:
    for failure in failures:
        print("FAIL: " + failure, file=sys.stderr)
    sys.exit(1)
print(f"ok: {len(blocks)} sitemap URLs are canonical, dated, and map to source pages")
PY

echo "sitemap tests passed"
