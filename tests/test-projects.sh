#!/usr/bin/env sh
set -eu

cd "$(dirname "$0")/.."

failures=0

ok() {
  desc="$1"
  shift
  if "$@" >/dev/null 2>&1; then
    echo "ok: $desc"
  else
    echo "FAIL: $desc" >&2
    failures=$((failures + 1))
  fi
}

./scripts/build-site.sh >/dev/null

# The Projects section must build into dist/.
ok "dist/projects/index.html exists" test -f dist/projects/index.html
ok "dist/projects/gmcp/index.html exists" test -f dist/projects/gmcp/index.html
ok "dist/plasma/index.html exists" test -f dist/plasma/index.html
ok "dist/aave/index.html exists" test -f dist/aave/index.html
ok "dist/aave-hero.png exists" test -f dist/aave-hero.png
ok "dist/monero-hero.webp exists" test -f dist/monero-hero.webp
ok "dist/monero-hero-720.webp exists" test -f dist/monero-hero-720.webp
ok "dist/aave-hero.webp exists" test -f dist/aave-hero.webp
ok "dist/aave-hero-720.webp exists" test -f dist/aave-hero-720.webp

# Every internal href on every page that carries the primary navigation must
# resolve to a real file inside dist/.
pages="index.html 404.html monero/index.html plasma/index.html aave/index.html docs/index.html labs/index.html labs/dsx-air/index.html infrastructure/index.html playbook/index.html contact/index.html projects/index.html projects/gmcp/index.html recommendations/index.html go/plasma-one/index.html thesis/index.html"

for page in $pages; do
  if [ ! -f "$page" ]; then
    echo "FAIL: missing page $page" >&2
    failures=$((failures + 1))
    continue
  fi
done

broken=0
for page in $pages; do
  for href in $(grep -oE 'href="[^"]*"' "$page" | sed -E 's/^href="//; s/"$//' | sort -u); do
    case "$href" in
      \#*) continue ;;
      http:*|https:*|mailto:*|tel:*) continue ;;
      /*)
        target="${href%%#*}"
        target="${target%%\?*}"
        case "$target" in
          */) rel="${target#/}index.html" ;;
          *)  rel="${target#/}" ;;
        esac
        if [ ! -f "dist/$rel" ]; then
          echo "FAIL: $page links to $href (missing dist/$rel)" >&2
          broken=$((broken + 1))
        fi
        ;;
    esac
  done
done
if [ "$broken" -gt 0 ]; then
  echo "FAIL: $broken broken internal links" >&2
  failures=$((failures + 1))
else
  echo "ok: every internal href on the updated pages resolves to a real file"
fi

# The sitemap must carry both new canonical URLs.
ok "sitemap.xml has Projects index URL" grep -q 'https://www.encryptedguru.com/projects/</loc>' sitemap.xml
ok "sitemap.xml has GMCP project URL" grep -q 'https://www.encryptedguru.com/projects/gmcp/</loc>' sitemap.xml
ok "sitemap.xml has Plasma URL" grep -q 'https://www.encryptedguru.com/plasma/</loc>' sitemap.xml
ok "sitemap.xml has Aave URL" grep -q 'https://www.encryptedguru.com/aave/</loc>' sitemap.xml
ok "sitemap.xml has Recommendations URL" grep -q 'https://www.encryptedguru.com/recommendations/</loc>' sitemap.xml
ok "sitemap.xml has Capital Operating System URL" grep -q 'https://www.encryptedguru.com/playbook/</loc>' sitemap.xml
ok "sitemap dates all five refreshed public pages" sh -c 'for page in thesis monero plasma aave recommendations; do grep -F -A1 "https://www.encryptedguru.com/$page/</loc>" sitemap.xml | grep -q "<lastmod>2026-12-24</lastmod>" || exit 1; done'

# The new pages must carry the canonical tags matching the sitemap.
ok "projects/index.html canonical tag" grep -q 'https://www.encryptedguru.com/projects/' projects/index.html
ok "projects/gmcp/index.html canonical tag" grep -q 'https://www.encryptedguru.com/projects/gmcp/' projects/gmcp/index.html
ok "plasma/index.html canonical tag" grep -q 'https://www.encryptedguru.com/plasma/' plasma/index.html
ok "aave/index.html canonical tag" grep -q 'https://www.encryptedguru.com/aave/' aave/index.html
ok "Aave page keeps the supplied PNG fallback" grep -q 'src="/aave-hero.png' aave/index.html
ok "Aave page uses responsive WebP hero sources" grep -q 'aave-hero-720.webp' aave/index.html
ok "Monero page uses responsive WebP hero sources" grep -q 'monero-hero-720.webp' monero/index.html
ok "Research hero images declare intrinsic dimensions" sh -c 'grep -q "width=" monero/index.html && grep -q "height=" monero/index.html && grep -q "width=" aave/index.html && grep -q "height=" aave/index.html && grep -q "width=" plasma/index.html && grep -q "height=" plasma/index.html'
ok "Aave page links official documentation" grep -q 'https://aave.com/docs' aave/index.html
ok "Aave page links official risk documentation" grep -q 'https://aave.com/docs/resources/risks' aave/index.html
ok "Aave page keeps the exact referral URL" grep -q 'href="https://aave.com/app/r/999F66"' aave/index.html
ok "Plasma page links official network overview" grep -q 'https://www.plasma.org/network' plasma/index.html
ok "Plasma page links official developer docs" grep -q 'https://docs.plasma.org/docs/get-started/why-build-on-plasma/overview' plasma/index.html
ok "Plasma page uses explicit invitation route" grep -q 'href="/go/plasma-one/"' plasma/index.html
ok "Recommendations page has four account referral entries" test "$(grep -c '<article class="tile recommendation-card' recommendations/index.html)" -eq 4
ok "Recommendations lists account referrals in the intended first-row order" sh -c 'test "$(grep -nE "id=\"(plasma-one|bitfinex|binance|aave)\"" recommendations/index.html | sed -E "s/^[0-9]+:.*id=\"([^\"]+)\".*/\1/" | tr "\\n" " ")" = "plasma-one bitfinex binance aave "'
ok "Fluid is separated from the four account referral cards" grep -q '<section class="section recommendation-jump" id="fluid"' recommendations/index.html
ok "Recommendations page keeps the exact Fluid referral URL" grep -q 'href="https://fluid.io/9745/lending"' recommendations/index.html
ok "Recommendations page keeps the exact Aave referral URL" grep -q 'href="https://aave.com/app/r/999F66"' recommendations/index.html
ok "Recommendations page labels Fluid as a stablecoin lending route" grep -q 'Capital productivity / stablecoin lending' recommendations/index.html
ok "Recommendations keeps variable-yield and exit-path boundaries" sh -c 'grep -q "variable rate model" recommendations/index.html && grep -q "withdrawal route" recommendations/index.html'
ok "Recommendations distinguishes Fluid Lend from Fluid Lite" grep -q 'Fluid Lite is a separate vault product' recommendations/index.html
ok "Recommendations page links the official Rabby control entry" grep -q 'href="https://rabby.io/"' recommendations/index.html
ok "Homepage features the Fluid stablecoin-lending entry" grep -q 'href="/recommendations/#fluid"' index.html
ok "Homepage labels Fluid as stablecoin lending" grep -q '>Stablecoin lending<' index.html
ok "Homepage opens with a dated, sourced check" sh -c 'grep -q "Latest check, <time datetime=" index.html && grep -q "href=\"https://www.plasma.org/network\"" index.html'
ok "Whole-row homepage links carry a visible arrow" grep -Fq '.map-row small::after, :is(.entry-strip, .feature-list) strong::after' styles.css
ok "Homepage exposes the compact operating-principles rail" grep -q 'class="hero-signal-row"' index.html
ok "Homepage keeps the source-first principle visible" grep -q 'Source first' index.html
ok "Recommendations entries read as rows: name, terms, action" sh -c "sed -n '/^\\.recommendation-card {/,/^}/p' styles.css | grep -q 'grid-template-columns: 4fr 5fr 3fr;'"
ok "Recommendations tablet entries keep every field in one column" sh -c "sed -n '/^@media (max-width: 860px) {/,/^}/p' styles.css | grep -q '.recommendation-card > \.referral-value, .recommendation-card > \.button, .recommendation-card > small { grid-column: 1 / -1;'"
ok "Recommendations mobile entry grid returns to one column" sh -c 'sed -n "/@media (max-width: 520px)/,/^}/p" styles.css | grep -q "grid-template-columns: 1fr;"'
ok "Homepage labels the capital map as a research framework" grep -q 'not a prescribed stack' index.html
ok "Homepage scopes its first-party tracking claim" grep -q 'No first-party tracking' index.html
ok "Recommendations records the current editorial review date" grep -q 'datetime="2026-12-24"' recommendations/index.html
ok "Aave records the current documentation review date" grep -q 'datetime="2026-12-24"' aave/index.html
ok "Plasma records the current documentation review date" grep -q 'datetime="2026-12-24"' plasma/index.html
ok "Monero records the current documentation review date" grep -q 'datetime="2026-12-24"' monero/index.html
ok "Aave page distinguishes V3 reserves from V4 Hubs and Spokes" sh -c 'grep -q "V3 reserves" aave/index.html && grep -q "V4 Hubs" aave/index.html && grep -q "Spokes" aave/index.html'
ok "Aave page includes the attributed app account architecture" sh -c 'grep -q "id=\"account-architecture\"" aave/index.html && grep -q "not an independent cryptographic" aave/index.html'
ok "Aave page includes unsigned assistant transaction boundaries" sh -c 'grep -q "id=\"assistant-authorization\"" aave/index.html && grep -q "wallet signs" aave/index.html'
ok "Aave records Arc and tokenized-equity deployment changes" sh -c 'grep -q "id=\"market-expansion\"" aave/index.html && grep -q "Equities Hub" aave/index.html && grep -q "eligible non-U.S. persons" aave/index.html'
ok "Aave explains equity oracle cadence and issuer/custody dependency" sh -c 'grep -q "24/5 equity feeds" aave/index.html && grep -q "Coinbase Onchain SPV" aave/index.html && grep -q "Alpaca Securities" aave/index.html && grep -q "segregated accounts in the issuer" aave/index.html'
ok "Aave market cards use a real two-column grid" sh -c 'grep -q "class=\"grid two\"" aave/index.html && grep -q "^\.grid\.two {" styles.css && grep -q "grid-template-columns: repeat(2, minmax(0, 1fr));" styles.css'
ok "Two-column grids collapse with the mobile card layouts" sh -c 'sed -n "/^@media (max-width: 860px) {/,/^}/p" styles.css | grep -q "\.grid.two,"'
ok "Thesis labels Tether's audit scope and caveat" sh -c 'grep -q "year ended 31 Dec 2025" thesis/index.html && grep -q "not a guarantee of current redemption" thesis/index.html'
ok "Thesis explains issuer freeze control with Tether's attribution" sh -c 'grep -q "approximately \$550 million" thesis/index.html && grep -q "not an independent review of each case" thesis/index.html && grep -q "Tether.s freeze announcement" thesis/index.html'
ok "Thesis distinguishes USDT0 reported volume from liquidity or security" sh -c 'grep -Fq "above \$100 billion" thesis/index.html && grep -q "do not establish outstanding liquidity" thesis/index.html'
ok "Thesis labels USDT0 Ethereum-TRON capacity as a provider target" sh -c 'grep -q "target a maximum single transfer of \$20 million" thesis/index.html && grep -q "capacity targets" thesis/index.html'
ok "Thesis distinguishes the Fluid Smart Vault route from direct lending" sh -c 'grep -q "Jupiter Lend v2" thesis/index.html && grep -q "ordinary direct Fluid Lend position" thesis/index.html'
ok "Thesis distinguishes Fluid Lite USD from variable-rate Fluid Lend" sh -c 'grep -q "Fluid Lite USD as a fixed-rate vault" thesis/index.html && grep -q "different rate and underlying-asset model" recommendations/index.html'
ok "Monero has the shared decision-frame anchor" grep -q 'id="decision-frame"' monero/index.html
ok "Monero has six decision-frame questions" test "$(grep -c 'decision-frame-item' monero/index.html)" -eq 6
ok "Plasma has the shared decision-frame anchor" grep -q 'id="decision-frame"' plasma/index.html
ok "Plasma has six decision-frame questions" test "$(grep -c 'decision-frame-item' plasma/index.html)" -eq 6
ok "Plasma page exposes its disclosed entry in the title zone" grep -q 'href="/recommendations/#plasma-one"' plasma/index.html
ok "Plasma page exposes the official network in the title zone" grep -q 'class="page-title-actions"' plasma/index.html
ok "Aave has the shared decision-frame anchor" grep -q 'id="decision-frame"' aave/index.html
ok "Aave has six decision-frame questions" test "$(grep -c 'decision-frame-item' aave/index.html)" -eq 6
ok "Monero links the decision frame to the Playbook" grep -q 'href="/playbook/#record"' monero/index.html
ok "Plasma links the decision frame to the Playbook" grep -q 'href="/playbook/#record"' plasma/index.html
ok "Aave links the decision frame to the Playbook" grep -q 'href="/playbook/#record"' aave/index.html
ok "Decision frame CSS is present" grep -q '^\.decision-frame {' styles.css
ok "Homepage proof rail CSS is present" grep -q '^\.hero-signal-row {' styles.css
ok "Plasma title action CSS is present" grep -q '^\.page-title-actions {' styles.css
ok "Research titles sit beside their portrait" sh -c "sed -n '/^\\.opener \\.page-title {/,/^}/p' styles.css | grep -q 'grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);'"
ok "Page-title review notes keep metadata sizing" grep -q '^\.review-note, \.page-title p\.review-note, .*font: 400 0\.9375rem' styles.css
ok "Minimal CSS defines the shared editorial frame" grep -q -- '--frame: min(1280px, 90vw);' styles.css
ok "Minimal CSS defines the single background field" grep -q 'background: var(--bg);' styles.css
ok "Minimal CSS declares one token source" test "$(grep -c '^:root {' styles.css)" -eq 1
ok "Minimal CSS keeps the body on the shared background token" sh -c "sed -n '/^body {/,/^}/p' styles.css | grep -q 'background: var(--bg);'"
ok "Minimal CSS has no homepage decorative pseudo-elements" sh -c '! grep -qE "^\\.capital-hero::(before|after)" styles.css'
minimal_css_pages=0
menu_script_pages=0
for page in $pages; do
  if grep -q 'styles.css?v=20270102-mopen-1963e0f692' "$page"; then
    minimal_css_pages=$((minimal_css_pages + 1))
  fi
  if grep -Fq '/main.js?v=20270102-typo-da2b15de8e' "$page"; then
    menu_script_pages=$((menu_script_pages + 1))
  fi
done
ok "All pages use the current navigation script cache version" test "$menu_script_pages" -eq 16
ok "All pages use the current CSS cache version" test "$minimal_css_pages" -eq 16
ok "Recommendation buttons keep regular label sizing" sh -c '! grep -q "font-size: 0.8rem; padding-inline: 0.4rem" styles.css'
ok "Minimal header uses no backdrop blur" sh -c "sed -n '/^\\.site-header,$/,/^}/p' styles.css | grep -q 'backdrop-filter: none;'"
ok "Minimal menu surface has no drop shadow" sh -c '! grep -q "box-shadow: 0 16px 32px rgba(0, 0, 0, 0.28);" styles.css'
ok "Copy control uses readable action type" grep -q '^\.copy-control { font: inherit; font-size: 0.9375rem;' styles.css
ok "Thesis navigation uses readable action type" grep -q '^\.thesis-toc a {.*font-size: 1.125rem;' styles.css
ok "Homepage entry action uses readable action type" grep -q '^\.entry-feature-label {.*font-size: 0.9375rem;' styles.css
ok "Research card action uses readable action type" sh -c "sed -n '/^\\.card-link {/,/^}/p' styles.css | grep -q 'font-size: 0.9375rem;'"
ok "Playbook card question uses readable type" grep -q '^\.tile \.card-link .*font-size: 1.0625rem;' styles.css
ok "Metadata uses the shared 13px floor" grep -q -- '--meta-size: 0.8125rem;' styles.css
ok "Stylesheet has no text declarations below 13px" sh -c '! grep -qE "(font-size: |font: ([a-z0-9]+ )?)0\\.([0-7][0-9]*|80?|81?)rem" styles.css'
ok "Compact navigation keeps research links in More" sh -c "sed -n '/^@media (max-width: 860px) {/,/^}/p' styles.css | grep -q '^  .nav > a\\[href=./monero/.*display: none;' && sed -n '/^@media (max-width: 860px) {/,/^}/p' styles.css | grep -q '.nav-more-menu .mobile-research { display: inline-flex; }'"
ok "Research openings stay within the first screen" grep -q 'min-height: min(44rem, 80vh);' styles.css
ok "Tablet research openings leave room for the title" sh -c "sed -n '/^@media (max-width: 620px) {/,/^}/p' styles.css | grep -q '.page-title-visual { position: relative; order: -1; min-height: 0; }'"
ok "Mobile grid tracks can shrink to the shared frame" sh -c "sed -n '/^@media (max-width: 860px) {/,/^}/p' styles.css | grep -q 'grid-template-columns: minmax(0, 1fr);'"
ok "Mobile hero actions stack within the frame" sh -c "sed -n '/^@media (max-width: 520px) {/,/^}/p' styles.css | grep -q '.hero-actions, .page-title-actions { flex-direction: column;'"
ok "Minimal CSS has no dormant five-column grid variant" sh -c '! grep -qE "grid\.five|grid five" styles.css'
ok "Minimal CSS has no legacy panel or shadow tokens" sh -c '! grep -qE "var\(--(panel|shadow)" styles.css'
ok "Referral codes keep one flat panel that separates them from research" grep -q '^\.referral-card-action {.*background: var(--tint);' styles.css
ok "Ordinary pages use the shared browser canvas color" sh -c '! grep -qiE "theme-color.*#(050706|090b09|0b0d0b)" index.html 404.html monero/index.html plasma/index.html aave/index.html docs/index.html labs/index.html labs/dsx-air/index.html infrastructure/index.html playbook/index.html contact/index.html projects/index.html projects/gmcp/index.html recommendations/index.html go/plasma-one/index.html thesis/index.html'
ok "PWA colors use the dark canvas color" grep -q '"theme_color": "#131819"' site.webmanifest
ok "PWA background uses the dark canvas color" grep -q '"background_color": "#131819"' site.webmanifest
ok "Plasma invite explains the app-store fallback" grep -q 'App-store fallback' go/plasma-one/index.html
ok "Contact has a no-JavaScript email fallback" grep -Fq 'contact [at] encryptedguru [dot] com' contact/index.html
ok "Projects page scopes the public source claim" grep -q 'public entry has a corresponding page or source record' projects/index.html
ok "Web manifest declares an in-scope start URL" grep -q '"start_url": "/"' site.webmanifest
ok "Homepage maps the Rabby control surface" grep -q 'href="/infrastructure/#wallet-control"' index.html
ok "Thesis defines the Fluid capital-productivity layer" grep -q 'id="capital-productivity"' thesis/index.html
ok "Thesis defines the Rabby control-surface layer" grep -q 'id="control-surface"' thesis/index.html
ok "Infrastructure page defines the Rabby wallet boundary" grep -q 'id="wallet-control"' infrastructure/index.html
ok "Recommendations entries stay one list, not side-by-side cards" grep -q '^\.recommendation-entry-grid { display: block;' styles.css
ok "Homepage caps the ultrawide hero frame" sh -c "sed -n '/^\\.capital-hero {/,/^}/p' styles.css | grep -q 'calc((100vw - 1280px) / 2)'"
ok "Living portraits run on the homepage and the three research pages only" sh -c '! grep -rq "<canvas" dist && ! grep -q "canvas" main.js && test "$(grep -rl "/hero.js" dist --include=*.html)" = "dist/index.html" && test "$(grep -rl "/portrait.js" dist --include=*.html | sort | xargs)" = "dist/aave/index.html dist/monero/index.html dist/plasma/index.html"'
ok "Research portraits stop offscreen, honor reduced motion, and keep the still picture" sh -c 'grep -q "IntersectionObserver" portrait.js && grep -q "visibilitychange" portrait.js && grep -q "prefers-reduced-motion: reduce" portrait.js && grep -q "webglcontextlost" portrait.js && for p in monero plasma aave; do grep -q "class=\"page-title-person\"" dist/$p/index.html && for f in figure world world-720 field field-720; do test -s dist/$p-$f.webp || exit 1; done; done'
ok "Every page shares one water surface, loaded before the homepage engraving" sh -c 'for f in $(find dist -name "*.html"); do grep -q "<script data-cfasync=\"false\" defer src=\"/ripple.js" "$f" || exit 1; done; awk "/ripple.js/{r=NR} /hero.js/{h=NR} END{exit !(r && h && r<h)}" dist/index.html'
ok "Every local script is exempt from edge script rewriting" sh -c '! grep -rhE "<script[^>]* src=\"/" dist --include="*.html" | grep -v "data-cfasync=\"false\""'
ok "Ripples stop at rest and honor reduced motion" sh -c 'grep -q "cancelAnimationFrame" ripple.js && grep -q "prefers-reduced-motion: reduce" ripple.js && grep -q "visibilitychange" ripple.js && ! grep -q "preventDefault" ripple.js'
ok "One picture for every device: nothing is coarsened, paused, or taken away for speed" sh -c '! grep -nE "quality \\*=|setPaused|slow = |sessionStorage.setItem\(\"(pace|quality)" hero.js ripple.js portrait.js'
ok "The engraving stops offscreen and honors reduced motion" sh -c 'grep -q "IntersectionObserver" hero.js && grep -q "visibilitychange" hero.js && grep -q "prefers-reduced-motion: reduce" hero.js'
ok "The engraving has a still image and hidden controls without JavaScript" sh -c 'grep -q "<img src=\"/hero-engraving.webp" index.html && grep -q "data-engraving-controls.* hidden>" index.html'
ok "Every page loads the transition script before the stylesheet" sh -c 'for f in $(find dist -name "*.html"); do awk "/theme.js/{t=NR} /rel=.stylesheet/{s=NR} END{exit !(t && s && t<s)}" "$f" || exit 1; done'
ok "Site is dark-only with no light mode or theme toggle" sh -c 'grep -q "color-scheme: dark;" styles.css && ! grep -qE "light-dark\(|data-theme=|prefers-color-scheme|theme-toggle|#f2f3ef" styles.css theme.js ripple.js site.webmanifest index.html 404.html monero/index.html plasma/index.html aave/index.html docs/index.html labs/index.html labs/dsx-air/index.html infrastructure/index.html playbook/index.html contact/index.html projects/index.html projects/gmcp/index.html recommendations/index.html go/plasma-one/index.html thesis/index.html && ! grep -q "localStorage" theme.js'
ok "Long reads carry no decorative SVG plates" sh -c '! grep -rqE "class=\"plate\"|/plates/" dist --include=*.html && test -z "$(find dist -name "*.svg")"'
ok "Portraits dissolve into the ground instead of ending at a frame" sh -c 'for p in monero-hero plasma-hero aave-hero monero-person plasma-person aave-person monero-person-720 plasma-person-720 aave-person-720; do python3 - "$p" <<"PY" || exit 1
import sys
data = open("dist/%s.webp" % sys.argv[1], "rb").read(32)
sys.exit(0 if data[12:16] == b"VP8X" and data[20] & 0x10 else 1)
PY
done'
ok "Fonts are self-hosted and ship with their licences" sh -c 'grep -q "SIL Open Font License" dist/fonts/OFL-Literata.txt && grep -q "SIL Open Font License" dist/fonts/OFL-Schibsted-Grotesk.txt && ! grep -qE "@import|url\(\"?(https?:)?//" styles.css'
ok "Pages carry no catalogue codes or numbered labels" sh -c '! grep -rqE "EG / [0-9]|>0[0-9]( /[^<]*)?<" dist --include=*.html'
ok "Main script opts out of Rocket Loader before src" grep -q '<script data-cfasync="false" defer src="/main.js' index.html
ok "Thesis page has its anchored chapters" sh -c 'grep -q "id=\"capital-stack\"" thesis/index.html && grep -q "id=\"method\"" thesis/index.html'
ok "Capital Operating System page exists" test -f playbook/index.html
ok "Capital Operating System has its canonical tag" grep -q 'https://www.encryptedguru.com/playbook/' playbook/index.html
ok "Capital Operating System defines the boundary model" grep -q 'id="model"' playbook/index.html
ok "Capital Operating System defines the decision record" grep -q 'id="record"' playbook/index.html
# 2026-11 refresh: dated, attributed additions and link hygiene.
ok "Monero records the v0.18.5.4 release with an official release-post link" sh -c 'grep -q "0.18.5.4" monero/index.html && grep -q "https://www.getmonero.org/2026/10/16/monero-0.18.5.4-released.html" monero/index.html && grep -q "not tested these releases" monero/index.html'
ok "Aave records the dated V4 Base market and frames the next steps as intentions" sh -c 'grep -q "Base (7 Oct 2026)" aave/index.html && grep -q "stated intentions, not live features" aave/index.html'
ok "Aave uses the current documentation reference paths" sh -c 'grep -q "aave.com/docs/reference/parameters" aave/index.html && grep -q "aave.com/docs/reference/addresses" aave/index.html && ! grep -q "aave.com/docs/resources/parameters" aave/index.html && ! grep -q "aave.com/docs/resources/addresses" aave/index.html'
ok "Thesis scopes the XAU token audit away from USD-token reserves" sh -c 'grep -q "12 Nov 2026" thesis/index.html && grep -q "adds no evidence about USD₮ reserves" thesis/index.html'
ok "Thesis attributes the Utila integration to Fluid without inferring adoption" sh -c 'grep -q "23 Nov 2026" thesis/index.html && grep -q "provider-announced access channel" thesis/index.html'
ok "Plasma separates provider descriptions from verified availability" sh -c 'grep -q "not independently verified availability" plasma/index.html && grep -q "rates remain time-sensitive" plasma/index.html'
ok "Plasma serves responsive WebP with its JPEG fallback" sh -c 'grep -q "plasma-hero-720.webp?v=20261224-low" plasma/index.html && grep -q "src=\"/plasma-hero.jpg" plasma/index.html && test -f dist/plasma-hero.webp && test -f dist/plasma-hero-720.webp'
ok "Recommendations no longer links the dead Fluid interface example" sh -c '! grep -q "fluid.io/lending/137/USDC" recommendations/index.html'
ok "Fluid referral URL is preserved" grep -q 'href="https://fluid.io/9745/lending"' recommendations/index.html
# 2026-12 refresh: superseded facts must not return.
ok "Monero records the current v0.18.5.5 release" grep -q "https://www.getmonero.org/2026/12/07/monero-0.18.5.5-released.html" monero/index.html
ok "Aave records that V3.7 removed the older risk modes" sh -c 'grep -q "removed Isolation Mode and Siloed Borrowing and added isolated E-Mode" aave/index.html && ! grep -q "E-Mode, Isolation Mode, and Siloed Borrowing change" aave/index.html'
ok "Aave discloses the bank-transfer provider and uninsured status" sh -c 'grep -q "virtual accounts provided by Bridge" aave/index.html && grep -q "not insured by any government agency" aave/index.html'
ok "Thesis records the TENET rename and current documentation host" sh -c 'grep -q "renamed TENET" thesis/index.html && grep -q "https://docs.tenet.network/" thesis/index.html && ! grep -q "https://docs.usdt0.to/" thesis/index.html'
ok "Thesis separates the Q3 attestation from the annual audit" grep -q "not a second audit of annual financial statements" thesis/index.html
ok "Thesis records the Tezos and Kava redemption deadline" grep -q "18 Dec 2027" thesis/index.html
ok "Plasma does not present custom gas tokens as settled" grep -q "Treat it as unconfirmed until tested" plasma/index.html
ok "Recommendations discloses the dated Binance incident with attribution" sh -c 'grep -q "compromised on 29 Oct 2026" recommendations/index.html && grep -q "own statements, not an independent review" recommendations/index.html'
ok "Monero separates closed spot trading from the XMR perpetual" sh -c 'grep -q "ended XMR trading on 20 Feb 2024" monero/index.html && grep -q "can liquidate the whole margin" monero/index.html && grep -q "leverage can liquidate the whole margin" recommendations/index.html'
ok "Thesis states what the stack does not protect" sh -c 'grep -q "None of the five protects identity" thesis/index.html && grep -q "The layers work in series" thesis/index.html'
ok "Plasma states card collateral, token unlocks, and availability from official pages" sh -c 'grep -q "that balance is collateral" plasma/index.html && grep -q "25 Sep 2028" plasma/index.html && grep -q "https://www.plasma.org/legal/availability" plasma/index.html && grep -q "The supply and demand reading is ours" plasma/index.html'
ok "Bitfinex entry states spot XMR and withdrawal to an own wallet" sh -c 'grep -q "Buy real XMR with zero trading fees" monero/index.html && grep -q "Zero trading fees on spot XMR you can withdraw to your own wallet" recommendations/index.html && grep -q "https://www.bitfinex.com/fees/" monero/index.html && grep -q "Zero trading fees. Real XMR you can withdraw" index.html'
ok "Contact marks its current menu entry and lists the Playbook" sh -c 'grep -q "aria-label=\"Contact\" aria-current=\"page\"" contact/index.html && grep -q "href=\"/playbook/\" aria-label=\"Playbook\"" contact/index.html'
ok "Research notes open with a conclusion" sh -c 'for p in monero plasma aave; do grep -q "<strong>In short:</strong>" $p/index.html || exit 1; done'
ok "Referral cards are labelled as referrals and stay out of source lists" sh -c '! grep -qE "Recommended (exchange )?entry|user-provided" monero/index.html aave/index.html plasma/index.html'
ok "Monero Binance entry points to the incident note" sh -c 'grep -q "hot-wallet compromise on 29 Oct 2026" monero/index.html && grep -q "href=\"/recommendations/#binance\"" monero/index.html'
ok "Capital Operating System records its editorial review date" grep -q 'datetime="2026-09-07"' playbook/index.html
ok "Capital Operating System links the current recommendations" grep -q 'href="/recommendations/"' playbook/index.html

# Every page carrying the primary navigation must link to the Projects hub.
for page in $pages; do
  if ! grep -q 'href="/projects/"' "$page"; then
    echo "FAIL: $page missing Projects navigation link" >&2
    failures=$((failures + 1))
  fi
  if ! grep -q 'href="/plasma/"' "$page"; then
    echo "FAIL: $page missing Plasma navigation link" >&2
    failures=$((failures + 1))
  fi
  if ! grep -q 'href="/aave/"' "$page"; then
    echo "FAIL: $page missing Aave navigation link" >&2
    failures=$((failures + 1))
  fi
  first_nav_link="$(sed -n '/<nav class="nav"/,/<\/nav>/p' "$page" | grep -m1 -oE 'href="[^"]*"' || true)"
  if [ "$first_nav_link" = 'href="/recommendations/"' ]; then
    echo "ok: $page puts Recommendations first in primary navigation"
  else
    echo "FAIL: $page does not put Recommendations first in primary navigation" >&2
    failures=$((failures + 1))
  fi
done

# Public-boundary leak patterns must stay absent from the new pages.
leaks="$(grep -nE '/Users/[A-Za-z0-9_.-]+/|id_ed25519|id_rsa|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|BEGIN (RSA|OPENSSH|PRIVATE)|password[=:]|token[=:]|api[_-]?key[=:]|bearer [a-z0-9._-]+|\.env([=:. ]|$)' projects/index.html projects/gmcp/index.html plasma/index.html aave/index.html playbook/index.html || true)"
if [ -n "$leaks" ]; then
  echo "FAIL: leak patterns found in new pages:" >&2
  echo "$leaks" >&2
  failures=$((failures + 1))
else
  echo "ok: no public-boundary leak patterns in new pages"
fi

# The GMCP page must describe RED dispatch as at-most-once, never exactly-once.
# Exactly-once may appear only as an explicit disclaimer, never as a guarantee.
if grep -qi 'exactly-once' projects/gmcp/index.html; then
  if grep -qi 'exactly-once semantics are not claimed\|no false exactly-once' projects/gmcp/index.html; then
    echo "ok: GMCP page disclaims exactly-once semantics"
  else
    echo "FAIL: GMCP page claims exactly-once semantics" >&2
    failures=$((failures + 1))
  fi
else
  echo "ok: GMCP page avoids exactly-once mentions"
fi
if grep -qi 'at-most-once' projects/gmcp/index.html; then
  echo "ok: GMCP page states at-most-once dispatch"
else
  echo "FAIL: GMCP page missing at-most-once statement" >&2
  failures=$((failures + 1))
fi

if [ "$failures" -gt 0 ]; then
  echo "projects tests failed: $failures" >&2
  exit 1
fi
echo "projects tests passed"
