#!/usr/bin/env python3
"""Offline layout regression. Build dist first, then use Python Playwright
with a locally installed Chrome (or Playwright Chromium). No server required.
"""
from pathlib import Path
from urllib.parse import urlsplit
import mimetypes
import shutil
import sys

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
ORIGIN = "https://eg.test"
WIDTHS = (320, 360, 361, 375, 380, 381, 390, 414, 520, 521, 525, 526,
          550, 560, 561, 568, 667, 812, 860, 861, 1024, 1280)
HEIGHTS = {521: 320, 568: 320, 667: 375, 812: 375, 860: 390}


def serve(route):
    url = urlsplit(route.request.url)
    name = url.path[1:] + ("index.html" if url.path.endswith("/") else "")
    if url.scheme != "https" or url.netloc != "eg.test" or name not in files:
        failures.append("unexpected request outside the offline fixture")
        return route.abort()
    mime = {".js": "application/javascript", ".woff2": "font/woff2"}.get(
        Path(name).suffix, mimetypes.guess_type(name)[0] or "application/octet-stream")
    route.fulfill(body=files[name], content_type=mime, headers=headers)


def check(page, width, name):
    page.set_viewport_size({"width": width, "height": HEIGHTS.get(width, 667)})
    page.goto(ORIGIN + "/" + name.removesuffix("index.html"))
    page.evaluate("() => document.fonts.ready")
    summary = page.locator(".nav-more summary")
    summary.press("Enter")
    page.locator("html.menu-open").wait_for(state="attached")
    # Wait for the plus rotation and loaded fonts before checking real bounds.
    result = page.evaluate("""async () => {
        const menu = document.querySelector(".nav-more");
        const summary = menu.querySelector("summary");
        const last = menu.querySelector(".nav-more-menu > :last-child");
        const errors = [];
        void summary.offsetWidth;
        await document.fonts.ready;
        await Promise.all(summary.getAnimations({subtree:true}).map(a => a.finished));
        const fonts = [...document.fonts].filter(f => f.status === 'loaded');
        for (const family of ['Literata', 'Schibsted Grotesk'])
            if (!fonts.some(f => f.family === family)) errors.push("font missing");
        const w = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth > w) errors.push("page overflow");
        const css = getComputedStyle(summary);
        const ring = parseFloat(css.outlineWidth) + parseFloat(css.outlineOffset);
        if (!summary.matches(":focus-visible") || summary.getBoundingClientRect().right + ring > w)
            errors.push("focus outline clipped");
        for (const item of document.querySelectorAll(".site-header :is(a, summary, summary span, button)")) {
            const r = item.getBoundingClientRect();
            if (r.width && (r.left < 0 || r.right > w)) errors.push("navigation clipped");
        }
        if (menu.querySelector(".theme-toggle")) errors.push("unexpected theme toggle present");
        if (!last) return [...errors, "last menu control missing"];
        // Scroll in small steps. The remaining offscreen height shrinks on each step.
        const frame = () => new Promise(requestAnimationFrame);
        for (let i = 0; i < 30 && menu.open && last.getBoundingClientRect().bottom > innerHeight; ++i) {
            scrollBy(0, 20);
            await frame();
            await frame();
        }
        const r = last.getBoundingClientRect();
        if (!menu.open || r.bottom > innerHeight || !last.contains(document.elementFromPoint(
                r.left + r.width / 2, r.top + r.height / 2))) errors.push("last control unreachable");
        return errors;
    }""")
    if not result:
        page.keyboard.press("Escape")
        if not summary.evaluate("s => !s.parentElement.open && document.activeElement === s"):
            result.append("Escape or focus restoration failed")
    failures.extend(f"{name} at {width}px: {error}" for error in result)


def check_mobile_open(page):
    """Regression checks for mobile opening framing, zero CLS, and no header clipping."""
    # 1. Research openers must not clip the top of the portrait on <= 520px phones.
    for slug in ("monero/", "plasma/", "aave/"):
        for w, h in ((320, 568), (375, 667), (390, 844), (414, 896), (430, 932)):
            page.set_viewport_size({"width": w, "height": h})
            page.goto(ORIGIN + "/" + slug)
            page.evaluate("() => document.fonts.ready")
            vis_top = page.evaluate("() => Math.round(document.querySelector('.page-title-visual').getBoundingClientRect().top)")
            if vis_top < 0:
                failures.append(f"{slug} at {w}x{h}: portrait clipped {vis_top}px above viewport")
    # 2. Homepage short-landscape & 320x568 framing + zero jump when engraving controls appear.
    for w, h in ((320, 568), (521, 320), (568, 320), (844, 390)):
        page.set_viewport_size({"width": w, "height": h})
        page.goto(ORIGIN + "/")
        page.evaluate("() => document.fonts.ready")
        res = page.evaluate("""() => {
            const hdr = document.querySelector('.site-header').getBoundingClientRect();
            const h1 = document.querySelector('h1');
            const h1TopHidden = Math.round(h1.getBoundingClientRect().top);
            const ctrl = document.querySelector('[data-engraving-controls]');
            const wasHidden = ctrl.hidden;
            ctrl.hidden = false;
            void h1.offsetHeight;
            const h1TopShown = Math.round(h1.getBoundingClientRect().top);
            const ctrlBot = Math.round(ctrl.getBoundingClientRect().bottom);
            const btnsOut = [...document.querySelectorAll('.hero-actions .button')].some(b => b.getBoundingClientRect().bottom > innerHeight);
            ctrl.hidden = wasHidden;
            return { hdrBot: Math.round(hdr.bottom), h1TopHidden, h1TopShown, ctrlBot, innerH: innerHeight, btnsOut };
        }""")
        if res["h1TopShown"] < res["hdrBot"] and w >= 521:
            failures.append(f"index.html at {w}x{h}: h1 ({res['h1TopShown']}) overlaps header ({res['hdrBot']})")
        if abs(res["h1TopShown"] - res["h1TopHidden"]) > 1:
            failures.append(f"index.html at {w}x{h}: h1 jumps {res['h1TopHidden']}->{res['h1TopShown']} when controls unhide")
        if res["btnsOut"]:
            failures.append(f"index.html at {w}x{h}: hero button clipped below fold")
        if res["ctrlBot"] > res["innerH"]:
            failures.append(f"index.html at {w}x{h}: engraving controls clipped ({res['ctrlBot']}>{res['innerH']})")
    # 3. Static fallback alignment and html background contract.
    css = (ROOT / "styles.css").read_text()
    hero_js = (ROOT / "hero.js").read_text()
    ripple_js = (ROOT / "ripple.js").read_text()
    if "html:has(.home-page)" not in css or "isolation: isolate;" not in css:
        failures.append("missing html dark background or .has-water body isolation")
    if "object-position: 54% 27%;" not in css or "wide ? 0.51 : 0.73" not in hero_js:
        failures.append("hero.js mobile centre.y out of sync with fallback object-position")
    if "h <= height + OVER" not in ripple_js:
        failures.append("ripple.js missing mobile address-bar OVER buffer cushion")


if __name__ == "__main__":
    files = {n: (DIST / n).read_bytes() for n in (ROOT / "scripts/public-files.txt").read_text().splitlines()}
    headers = dict(row.strip().split(": ", 1) for row in
                   files["_headers"].decode().split("\n\n")[0].splitlines()[1:])
    failures = []
    cases = [(n, 375) for n in sorted(files) if n.endswith(".html")]
    cases += [("index.html", w) for w in WIDTHS if w != 375]
    with sync_playwright() as p:
        chrome = shutil.which("google-chrome") or Path("/Applications/Google Chrome.app").exists()
        browser = p.chromium.launch(channel="chrome" if chrome else None, chromium_sandbox=True,
                                    args=["--disable-webgl", "--host-resolver-rules=MAP * ~NOTFOUND"])
        context = browser.new_context(offline=True, service_workers="block", is_mobile=True,
                                      has_touch=True, device_scale_factor=2, reduced_motion="reduce")
        context.route("**/*", serve)
        page = context.new_page()
        page.set_default_timeout(8000)
        page.on("pageerror", lambda _: failures.append("uncaught page error"))
        for name, width in cases:
            check(page, width, name)
        check_mobile_open(page)
        browser.close()
    if failures:
        sys.exit("\n".join(failures))
    print(f"Mobile navigation passed: {len(cases)} offline browser cases + mobile-open regressions.")
