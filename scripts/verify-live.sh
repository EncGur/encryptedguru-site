#!/usr/bin/env sh
set -eu

domain="encryptedguru.com"
www="www.encryptedguru.com"
strict=0

if [ "${1:-}" = "--strict-post-deploy" ]; then
  strict=1
fi

tmp_headers="$(mktemp)"
tmp_security="$(mktemp)"
tmp_sitemap="$(mktemp)"
tmp_home="$(mktemp)"
tmp_monero="$(mktemp)"
tmp_recommendations="$(mktemp)"
tmp_plasma_page="$(mktemp)"
tmp_aave="$(mktemp)"
tmp_aave_route="$(mktemp)"
tmp_plasma="$(mktemp)"
tmp_plasma_invite_page="$(mktemp)"
tmp_plasma_invite="$(mktemp)"
tmp_contact="$(mktemp)"
tmp_apex_plasma="$(mktemp)"
tmp_legacy_logo="$(mktemp)"
tmp_boundary_headers="$(mktemp)"
tmp_edge_runtime="$(mktemp)"
tmp_thesis="$(mktemp)"
tmp_playbook="$(mktemp)"
tmp_infrastructure="$(mktemp)"
tmp_visual_css="$(mktemp)"
trap 'rm -f "$tmp_headers" "$tmp_security" "$tmp_sitemap" "$tmp_home" "$tmp_monero" "$tmp_recommendations" "$tmp_plasma_page" "$tmp_aave" "$tmp_aave_route" "$tmp_plasma" "$tmp_plasma_invite_page" "$tmp_plasma_invite" "$tmp_contact" "$tmp_apex_plasma" "$tmp_legacy_logo" "$tmp_boundary_headers" "$tmp_edge_runtime" "$tmp_thesis" "$tmp_playbook" "$tmp_infrastructure" "$tmp_visual_css"' EXIT

echo "== HTTP =="
curl -sS -I -L --max-time 20 "https://$domain/" | tee "$tmp_headers" | sed -n '1,80p'

echo
echo "== security.txt =="
curl -sS --max-time 20 "https://$www/.well-known/security.txt" | tee "$tmp_security"

echo
echo "== sitemap =="
curl -sS --max-time 20 "https://$www/sitemap.xml" | tee "$tmp_sitemap" | sed -n '1,80p'

echo
echo "== Homepage metadata =="
curl -sS --max-time 20 "https://$www/" | tee "$tmp_home" | sed -n '1,24p'

echo
echo "== Monero knowledge page =="
curl -sS --max-time 20 "https://$www/monero/" | tee "$tmp_monero" | sed -n '1,20p'

echo
echo "== Recommendations page =="
recommendations_status="$(curl -sS -o "$tmp_recommendations" -w '%{http_code}' --max-time 20 "https://$www/recommendations/")"
printf 'www/recommendations/ status: %s\n' "$recommendations_status"
sed -n '1,20p' "$tmp_recommendations"

echo
echo "== Plasma knowledge page =="
plasma_page_status="$(curl -sS -o "$tmp_plasma_page" -w '%{http_code}' --max-time 20 "https://$www/plasma/")"
printf 'www/plasma/ status: %s\n' "$plasma_page_status"
sed -n '1,20p' "$tmp_plasma_page"

echo
echo "== Aave knowledge page =="
aave_status="$(curl -sS -o "$tmp_aave" -w '%{http_code}' --max-time 20 "https://$www/aave/")"
printf 'www/aave/ status: %s\n' "$aave_status"
sed -n '1,20p' "$tmp_aave"

echo
echo "== Infrastructure page =="
infrastructure_status="$(curl -sS -o "$tmp_infrastructure" -w '%{http_code}' --max-time 20 "https://$www/infrastructure/")"
printf 'www/infrastructure/ status: %s\n' "$infrastructure_status"
sed -n '1,20p' "$tmp_infrastructure"

echo
echo "== Contact page =="
contact_status="$(curl -sS -o "$tmp_contact" -w '%{http_code}' --max-time 20 "https://$www/contact/")"
printf 'www/contact/ status: %s\n' "$contact_status"
sed -n '1,20p' "$tmp_contact"

echo
echo "== Plasma routes =="
curl -sS -D "$tmp_plasma" -o /dev/null -w 'www/plasma status: %{http_code}\n' --max-time 20 "https://$www/plasma"
curl -sS -D "$tmp_aave_route" -o /dev/null -w 'www/aave status: %{http_code}\n' --max-time 20 "https://$www/aave"
plasma_invite_page_status="$(curl -sS -o "$tmp_plasma_invite_page" -w '%{http_code}' --max-time 20 "https://$www/go/plasma-one/")"
printf 'www/go/plasma-one/ status: %s\n' "$plasma_invite_page_status"
sed -n '1,20p' "$tmp_plasma_invite_page"
curl -sS -D "$tmp_plasma_invite" -o /dev/null -w 'www/go/plasma-one status: %{http_code}\n' --max-time 20 "https://$www/go/plasma-one"
curl -sS -D "$tmp_apex_plasma" -o /dev/null -w 'apex/plasma status: %{http_code}\n' --max-time 20 "https://$domain/plasma"
curl -sS -D "$tmp_legacy_logo" -o /dev/null -w 'legacy/logo.png status: %{http_code}\n' --max-time 20 "https://$www/logo.png"

echo
echo "== Public surface boundary =="
unknown_status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "https://$www/__encryptedguru-boundary-check__")"
markdown_status="$(curl -sS -D "$tmp_boundary_headers" -o /dev/null -w '%{http_code}' --max-time 20 "https://$www/REMOTE_SETUP.md")"
runbook_status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "https://$www/runbooks/CLOUDFLARE_PAGES_DEPLOY_RUNBOOK.md")"
script_status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "https://$www/scripts/verify-live.sh")"
printf 'Unknown route: %s\n' "$unknown_status"
printf 'Source Markdown: %s\n' "$markdown_status"
printf 'Private runbook: %s\n' "$runbook_status"
printf 'Source script: %s\n' "$script_status"

echo
echo "== DNS =="
printf 'A apex: '
dig @1.1.1.1 +short "$domain" A | tr '\n' ' '
printf '\nA www: '
dig @1.1.1.1 +short "$www" A | tr '\n' ' '
printf '\nMX: '
dig @1.1.1.1 +short "$domain" MX | tr '\n' ' '
printf '\nSPF: '
dig @1.1.1.1 +short "$domain" TXT | tr '\n' ' '
printf '\nDMARC: '
dig @1.1.1.1 +short "_dmarc.$domain" TXT | tr '\n' ' '
printf '\nDKIM: '
dig @1.1.1.1 +short "google._domainkey.$domain" TXT | sed 's/ .*$/ .../'

echo
echo "== Freshness =="
security_expires="$(sed -n 's/^Expires: //p' "$tmp_security" | head -n 1 | tr -d '\r')"
security_days="$(python3 - "$security_expires" <<'PY'
import sys
from datetime import datetime, timezone
raw = sys.argv[1].strip()
try:
    expires = datetime.fromisoformat(raw.replace("Z", "+00:00"))
    print((expires - datetime.now(timezone.utc)).days)
except ValueError:
    print("invalid")
PY
)"
printf 'security.txt Expires: %s (%s days remaining; warn below 60)\n' "$security_expires" "$security_days"
case "$security_days" in
  invalid)
    echo "WARNING: security.txt Expires is missing or not ISO 8601" >&2
    ;;
  *)
    if [ "$security_days" -lt 60 ]; then
      echo "WARNING: security.txt expires in fewer than 60 days; renew it (RFC 9116)" >&2
    fi
    ;;
esac

if [ "$strict" -eq 1 ]; then
  echo
  echo "== strict checks =="

  curl --fail -sS --max-time 20 "https://$www/thesis/" > "$tmp_thesis" || {
    echo "live Thesis page is not returning 200" >&2
    exit 1
  }
  playbook_status="$(curl -sS -o "$tmp_playbook" -w '%{http_code}' --max-time 20 "https://$www/playbook/")"
  test "$playbook_status" = "200" || {
    echo "live Capital Operating System page is not returning 200" >&2
    exit 1
  }
  visual_css_status="$(curl -sS -o "$tmp_visual_css" -w '%{http_code}' --max-time 20 "https://$www/styles.css?v=20260930-monthly-v13")"
  test "$visual_css_status" = "200" || {
    echo "live minimalist CSS asset is not returning 200" >&2
    exit 1
  }
  grep -q '^\.decision-frame {' "$tmp_visual_css" || {
    echo "live minimalist CSS asset is missing the shared layout" >&2
    exit 1
  }
  grep -q -- '--frame: min(1280px, 90vw);' "$tmp_visual_css" || {
    echo "live minimalist CSS asset is missing the shared editorial frame" >&2
    exit 1
  }
  grep -q 'background: var(--bg);' "$tmp_visual_css" || {
    echo "live minimalist CSS asset is missing the single background field" >&2
    exit 1
  }
  sed -n '/^\.site-header,$/,/^}/p' "$tmp_visual_css" | grep -q 'backdrop-filter: none;' || {
    echo "live minimalist CSS asset is missing the flat header surface" >&2
    exit 1
  }
  grep -q 'box-shadow: none;' "$tmp_visual_css" || {
    echo "live minimalist CSS asset is missing the flat surface rule" >&2
    exit 1
  }

  assert_visual_css_version() {
    page_label="$1"
    page_file="$2"
    grep -q 'styles.css?v=20260930-monthly-v13' "$page_file" || {
      echo "live $page_label is not loading the minimalist CSS version" >&2
      exit 1
    }
  }

  assert_visual_css_version "homepage" "$tmp_home"
  assert_visual_css_version "Recommendations page" "$tmp_recommendations"
  assert_visual_css_version "Monero page" "$tmp_monero"
  assert_visual_css_version "Plasma page" "$tmp_plasma_page"
  assert_visual_css_version "Aave page" "$tmp_aave"
  assert_visual_css_version "Thesis page" "$tmp_thesis"
  assert_visual_css_version "Capital Operating System page" "$tmp_playbook"
  assert_visual_css_version "Infrastructure page" "$tmp_infrastructure"
  assert_visual_css_version "Contact page" "$tmp_contact"

  grep -q '<h1>Make the next' "$tmp_playbook" || {
    echo "live Capital Operating System page missing expected heading" >&2
    exit 1
  }
  grep -q 'id="model"' "$tmp_playbook" || {
    echo "live Capital Operating System page missing the boundary model" >&2
    exit 1
  }
  grep -q 'id="record"' "$tmp_playbook" || {
    echo "live Capital Operating System page missing the decision record" >&2
    exit 1
  }
  grep -q 'datetime="2026-09-07"' "$tmp_playbook" || {
    echo "live Capital Operating System page missing its editorial review date" >&2
    exit 1
  }
  grep -q 'id="decision-frame"' "$tmp_monero" || {
    echo "live Monero page missing the shared decision frame" >&2
    exit 1
  }
  grep -q 'id="decision-frame"' "$tmp_plasma_page" || {
    echo "live Plasma page missing the shared decision frame" >&2
    exit 1
  }
  grep -q 'id="decision-frame"' "$tmp_aave" || {
    echo "live Aave page missing the shared decision frame" >&2
    exit 1
  }
  grep -q '06 / Exit + review' "$tmp_monero" || {
    echo "live Monero page missing the exit and review question" >&2
    exit 1
  }
  grep -q '06 / Exit + review' "$tmp_plasma_page" || {
    echo "live Plasma page missing the exit and review question" >&2
    exit 1
  }
  grep -q '06 / Exit + review' "$tmp_aave" || {
    echo "live Aave page missing the exit and review question" >&2
    exit 1
  }
  grep -q 'aria-label="Playbook" aria-current="page"' "$tmp_playbook" || {
    echo "live Capital Operating System page missing its current More-navigation state" >&2
    exit 1
  }
  grep -q 'https://www.encryptedguru.com/thesis/</loc>' "$tmp_sitemap" || {
    echo "live sitemap missing Thesis page" >&2
    exit 1
  }
  grep -q 'https://www.encryptedguru.com/playbook/</loc>' "$tmp_sitemap" || {
    echo "live sitemap missing Capital Operating System page" >&2
    exit 1
  }
  grep -q 'Sovereign Capital Intelligence' "$tmp_home" || {
    echo "live homepage missing the Sovereign Capital Intelligence title" >&2
    exit 1
  }
  grep -q 'not a prescribed stack' "$tmp_home" || {
    echo "live homepage is missing the capital-map research-framework boundary" >&2
    exit 1
  }
  grep -q '01 / STABLECOIN LENDING' "$tmp_home" || {
    echo "live homepage is missing the stablecoin-lending label" >&2
    exit 1
  }
  grep -q 'id="capital-stack"' "$tmp_thesis" || {
    echo "live Thesis page missing capital-stack anchor" >&2
    exit 1
  }
  grep -q 'id="method"' "$tmp_thesis" || {
    echo "live Thesis page missing method anchor" >&2
    exit 1
  }
  for referral in plasma-one fluid bitfinex binance aave; do
    grep -q "id=\"$referral\"" "$tmp_recommendations" || {
      echo "live Recommendations page missing deep-link target $referral" >&2
      exit 1
    }
  done
  grep -q 'https://fluid.io/9745/lending' "$tmp_recommendations" || {
    echo "live Recommendations page is missing the exact Fluid referral URL" >&2
    exit 1
  }
  grep -q 'https://rabby.io/' "$tmp_recommendations" || {
    echo "live Recommendations page is missing the official Rabby control entry" >&2
    exit 1
  }
  grep -q 'id="rabby-boundary"' "$tmp_recommendations" || {
    echo "live Recommendations page is missing the Rabby control boundary" >&2
    exit 1
  }
  grep -q 'id="capital-productivity"' "$tmp_thesis" || {
    echo "live Thesis page is missing the Fluid capital-productivity layer" >&2
    exit 1
  }
  grep -q 'id="control-surface"' "$tmp_thesis" || {
    echo "live Thesis page is missing the Rabby control-surface layer" >&2
    exit 1
  }
  grep -q 'id="wallet-control"' "$tmp_infrastructure" || {
    echo "live Infrastructure page is missing the Rabby wallet boundary" >&2
    exit 1
  }
  grep -q 'https://rabby.io/' "$tmp_infrastructure" || {
    echo "live Infrastructure page is missing the official Rabby URL" >&2
    exit 1
  }
  test "$contact_status" = "200" || {
    echo "live Contact page is not returning 200" >&2
    exit 1
  }
  grep -Fq 'contact [at] encryptedguru [dot] com' "$tmp_contact" || {
    echo "live Contact page is missing the no-JavaScript email fallback" >&2
    exit 1
  }
  grep -q 'aria-label="Contact" aria-current="page"' "$tmp_contact" || {
    echo "live Contact page is missing its current More-navigation state" >&2
    exit 1
  }
  grep -q 'datetime="2026-11-24"' "$tmp_recommendations" || {
    echo "live Recommendations page is missing its scoped review date" >&2
    exit 1
  }
  test "$(grep -o '<article class="tile recommendation-card' "$tmp_recommendations" | wc -l | tr -d ' ')" = "4" || {
    echo "live Recommendations page does not have four account referral cards" >&2
    exit 1
  }
  grep -q '<section class="section recommendation-jump" id="fluid"' "$tmp_recommendations" || {
    echo "live Recommendations page does not separate Fluid from account referrals" >&2
    exit 1
  }
  grep -q 'datetime="2026-11-24"' "$tmp_aave" || {
    echo "live Aave page is missing its scoped review date" >&2
    exit 1
  }
  grep -q 'datetime="2026-11-24"' "$tmp_monero" || {
    echo "live Monero page is missing its scoped review date" >&2
    exit 1
  }
  grep -q 'datetime="2026-11-24"' "$tmp_plasma_page" || {
    echo "live Plasma page is missing its scoped review date" >&2
    exit 1
  }
  grep -q 'id="account-architecture"' "$tmp_aave" || {
    echo "live Aave page is missing its account-architecture section" >&2
    exit 1
  }
  grep -q 'id="assistant-authorization"' "$tmp_aave" || {
    echo "live Aave page is missing its assistant authorization boundary" >&2
    exit 1
  }
  grep -q 'id="market-expansion"' "$tmp_aave" || {
    echo "live Aave page is missing its market-expansion boundary" >&2
    exit 1
  }
  grep -q 'Coinbase tokenized equities on Aave V4' "$tmp_aave" || {
    echo "live Aave page is missing the new tokenized-equity evidence link" >&2
    exit 1
  }
  grep -q 'segregated accounts in the issuer' "$tmp_aave" || {
    echo "live Aave page is missing the underlying-share custody boundary" >&2
    exit 1
  }
  grep -q '2026-11-24' "$tmp_thesis" || {
    echo "live Thesis page is missing its current source-review date" >&2
    exit 1
  }
  grep -q 'Tether International, S.A. de C.V.' "$tmp_thesis" || {
    echo "live Thesis page is missing the named-entity scope of Tether's audit" >&2
    exit 1
  }
  grep -q 'Stellar announcement' "$tmp_thesis" || {
    echo "live Thesis page is missing the dated USDT0 integration signal" >&2
    exit 1
  }
  grep -q 'Tether.s freeze announcement' "$tmp_thesis" || {
    echo "live Thesis page is missing the issuer-control evidence" >&2
    exit 1
  }
  grep -q 'Ethereum–TRON update' "$tmp_thesis" || {
    echo "live Thesis page is missing the latest USDT0 route update" >&2
    exit 1
  }
  grep -q 'Fluid Lite USD' "$tmp_thesis" || {
    echo "live Thesis page is missing the distinct Fluid fixed-rate product boundary" >&2
    exit 1
  }
  grep -q 'Capital productivity / stablecoin lending' "$tmp_recommendations" || {
    echo "live Recommendations page is missing the stablecoin-lending label" >&2
    exit 1
  }
  grep -q '<script data-cfasync="false" defer src="/main.js' "$tmp_home" || {
    echo "live homepage script tag lost its Rocket Loader opt-out ordering" >&2
    exit 1
  }

  grep -qi '^HTTP/2 301' "$tmp_headers" || {
    echo "missing apex redirect response" >&2
    exit 1
  }

  grep -qi 'location: https://www.encryptedguru.com/' "$tmp_headers" || {
    echo "missing apex-to-www location" >&2
    exit 1
  }

  grep -qi '^HTTP/2 200' "$tmp_headers" || {
    echo "missing final 200 response" >&2
    exit 1
  }

  grep -qi '^x-content-type-options: nosniff' "$tmp_headers" || {
    echo "missing x-content-type-options header" >&2
    exit 1
  }

  grep -qi '^strict-transport-security:' "$tmp_headers" || {
    echo "missing strict-transport-security header" >&2
    exit 1
  }

  grep -qi '^content-security-policy:' "$tmp_headers" || {
    echo "missing content-security-policy header" >&2
    exit 1
  }

  grep -qi '^x-frame-options: DENY' "$tmp_headers" || {
    echo "missing x-frame-options header" >&2
    exit 1
  }

  grep -qi '^referrer-policy: strict-origin-when-cross-origin' "$tmp_headers" || {
    echo "missing referrer-policy header" >&2
    exit 1
  }

  # A default curl request does not reproduce a browser navigation closely
  # enough to catch Cloudflare's conditional HTML injections. Use a browser-
  # shaped request so the zero-analytics promise is tested at the edge.
  curl -sS --compressed \
    -A 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36' \
    -H 'Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8' \
    -H 'Accept-Language: en-US,en;q=0.9' \
    -H 'Sec-Fetch-Dest: document' \
    -H 'Sec-Fetch-Mode: navigate' \
    -H 'Sec-Fetch-Site: none' \
    --max-time 20 "https://$www/?eg-runtime-probe=1" > "$tmp_edge_runtime"

  if grep -qiE 'static\.cloudflareinsights\.com|data-cf-beacon' "$tmp_edge_runtime"; then
    echo "live browser-shaped HTML contains an analytics beacon despite the zero-analytics policy" >&2
    exit 1
  fi

  if grep -qi 'rocket-loader\.min\.js' "$tmp_edge_runtime"; then
    echo "warning: live browser-shaped HTML is being rewritten by Cloudflare Rocket Loader" >&2
  fi

  grep -q '^Expires: 2027-06-14T00:00:00Z' "$tmp_security" || {
    echo "live security.txt is missing expected Expires" >&2
    exit 1
  }

  grep -q 'https://www.encryptedguru.com/' "$tmp_sitemap" || {
    echo "live sitemap missing canonical homepage" >&2
    exit 1
  }

  grep -q 'https://www.encryptedguru.com/monero/' "$tmp_sitemap" || {
    echo "live sitemap missing Monero page" >&2
    exit 1
  }

  grep -q 'https://www.encryptedguru.com/plasma/' "$tmp_sitemap" || {
    echo "live sitemap missing Plasma page" >&2
    exit 1
  }

  grep -q 'https://www.encryptedguru.com/aave/' "$tmp_sitemap" || {
    echo "live sitemap missing Aave page" >&2
    exit 1
  }

  grep -q 'https://www.encryptedguru.com/recommendations/' "$tmp_sitemap" || {
    echo "live sitemap missing Recommendations page" >&2
    exit 1
  }

  grep -q 'og-home.png' "$tmp_home" || {
    echo "live homepage is missing the branded social preview image" >&2
    exit 1
  }

  grep -qi '^HTTP/2 302' "$tmp_legacy_logo" || {
    echo "legacy /logo.png is still served without the replacement boundary" >&2
    exit 1
  }

  grep -qi 'location: /eg-mark.png' "$tmp_legacy_logo" || {
    echo "legacy /logo.png is not redirected to the current EG brand asset" >&2
    exit 1
  }

  grep -q '<h1>Monero</h1>' "$tmp_monero" || {
    echo "live Monero page missing expected heading" >&2
    exit 1
  }

  test "$plasma_page_status" = "200" || {
    echo "live Plasma page is not returning 200" >&2
    exit 1
  }

  grep -q '<h1>Plasma</h1>' "$tmp_plasma_page" || {
    echo "live Plasma page missing expected heading" >&2
    exit 1
  }

  test "$aave_status" = "200" || {
    echo "live Aave page is not returning 200" >&2
    exit 1
  }

  grep -q '<h1>Aave</h1>' "$tmp_aave" || {
    echo "live Aave page missing expected heading" >&2
    exit 1
  }

  grep -q 'src="/aave-hero.png' "$tmp_aave" || {
    echo "live Aave page is missing its PNG fallback hero asset" >&2
    exit 1
  }

  grep -q 'aave-hero-720.webp' "$tmp_aave" || {
    echo "live Aave page is missing its responsive WebP source" >&2
    exit 1
  }

  grep -q 'monero-hero-720.webp' "$tmp_monero" || {
    echo "live Monero page is missing its responsive WebP source" >&2
    exit 1
  }

  for asset in aave-hero.webp aave-hero-720.webp monero-hero.webp monero-hero-720.webp; do
    asset_status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "https://$www/$asset?v=20260903")"
    test "$asset_status" = "200" || {
      echo "live responsive hero asset is not returning 200: $asset_status $asset" >&2
      exit 1
    }
  done

  grep -q 'https://aave.com/app/r/999F66' "$tmp_aave" || {
    echo "live Aave page is missing the exact referral entry" >&2
    exit 1
  }

  grep -q 'https://aave.com/docs/resources/risks' "$tmp_aave" || {
    echo "live Aave page is missing official risk documentation" >&2
    exit 1
  }

  test "$recommendations_status" = "200" || {
    echo "live Recommendations page is not returning 200" >&2
    exit 1
  }

  grep -q '<h1>Recommendations</h1>' "$tmp_recommendations" || {
    echo "live Recommendations page missing expected heading" >&2
    exit 1
  }

  grep -q 'https://docs.plasma.org/docs/get-started/why-build-on-plasma/overview' "$tmp_plasma_page" || {
    echo "live Plasma page missing official developer documentation link" >&2
    exit 1
  }

  grep -q 'https://x.com/e4symp/status/2091829636108026276' "$tmp_plasma_page" || {
    echo "live Plasma page missing the observed community source link" >&2
    exit 1
  }

  grep -qi '^HTTP/2 308' "$tmp_plasma" || {
    echo "www/plasma is not returning a 308 redirect to the research page" >&2
    exit 1
  }

  grep -qi '^HTTP/2 308' "$tmp_aave_route" || {
    echo "www/aave is not returning a 308 redirect to the research page" >&2
    exit 1
  }

  grep -qiE '^location: .*\/aave/' "$tmp_aave_route" || {
    echo "www/aave is not pointing at the canonical Aave research page" >&2
    exit 1
  }

  grep -qiE '^location: .*\/plasma/' "$tmp_plasma" || {
    echo "www/plasma is not pointing at the canonical research page" >&2
    exit 1
  }

  grep -qi '^HTTP/2 308' "$tmp_plasma_invite" || {
    echo "www/go/plasma-one is not returning a 308 redirect to the invitation page" >&2
    exit 1
  }

  grep -qiE '^location: .*\/go/plasma-one/' "$tmp_plasma_invite" || {
    echo "www/go/plasma-one is not pointing at the invitation page" >&2
    exit 1
  }

  test "$plasma_invite_page_status" = "200" || {
    echo "live Plasma invitation page is not returning 200" >&2
    exit 1
  }

  grep -q 'https://plasmaone.onelink.me/P8qq?' "$tmp_plasma_invite_page" || {
    echo "live Plasma invitation page is missing the exact provider deep link" >&2
    exit 1
  }
  grep -q 'App-store fallback' "$tmp_plasma_invite_page" || {
    echo "live Plasma invitation page is missing the app-store fallback" >&2
    exit 1
  }

  grep -qi '^HTTP/2 301' "$tmp_apex_plasma" || {
    echo "apex/plasma is not returning a 301 redirect" >&2
    exit 1
  }

  if grep -qiF 'location: https://www.encryptedguru.com/plasma' "$tmp_apex_plasma"; then
    echo "apex/plasma reaches the canonical www research route"
  else
    echo "apex/plasma has an unexpected redirect target" >&2
    exit 1
  fi

  for status in "$unknown_status" "$markdown_status" "$runbook_status" "$script_status"; do
    test "$status" = "404" || {
      echo "live public surface still exposes an unpublished route" >&2
      exit 1
    }
  done

  grep -qi '^cache-control: no-store' "$tmp_boundary_headers" || {
    echo "source-route guard is cacheable" >&2
    exit 1
  }

  grep -qi '^x-robots-tag: noindex' "$tmp_boundary_headers" || {
    echo "source-route guard is missing noindex" >&2
    exit 1
  }

  case "$security_days" in
    invalid)
      echo "security.txt Expires is missing or not ISO 8601" >&2
      exit 1
      ;;
    *)
      test "$security_days" -ge 0 || {
        echo "security.txt has expired" >&2
        exit 1
      }
      ;;
  esac

  # Content types for the machine-read root files. robots.txt is a Cloudflare
  # managed block plus the repository's own rules; see DEPLOYMENT.md.
  for entry in "robots.txt:text/plain" "sitemap.xml:application/xml" ".well-known/security.txt:text/plain"; do
    path="${entry%%:*}"
    expected_type="${entry#*:}"
    content_type="$(curl -sS -o /dev/null -w '%{content_type}' --max-time 20 "https://$www/$path")"
    case "$content_type" in
      "$expected_type"*) ;;
      *)
        echo "unexpected content-type for /$path: $content_type" >&2
        exit 1
        ;;
    esac
  done
  curl -sS --max-time 20 "https://$www/robots.txt" | grep -q '^Sitemap: https://www.encryptedguru.com/sitemap.xml' || {
    echo "live robots.txt is missing the canonical Sitemap line" >&2
    exit 1
  }

  # Every URL the sitemap advertises must be reachable and canonical.
  sitemap_count=0
  for sitemap_url in $(sed -n 's#.*<loc>\(.*\)</loc>.*#\1#p' "$tmp_sitemap"); do
    case "$sitemap_url" in
      https://www.encryptedguru.com/*) ;;
      *)
        echo "sitemap entry is not on the canonical origin: $sitemap_url" >&2
        exit 1
        ;;
    esac
    sitemap_status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "$sitemap_url")"
    test "$sitemap_status" = "200" || {
      echo "sitemap entry is not returning 200: $sitemap_status $sitemap_url" >&2
      exit 1
    }
    sitemap_count=$((sitemap_count + 1))
  done
  test "$sitemap_count" -ge 14 || {
    echo "live sitemap lists fewer than 14 URLs: $sitemap_count" >&2
    exit 1
  }
  test "$(grep -c '<lastmod>' "$tmp_sitemap")" -eq "$sitemap_count" || {
    echo "live sitemap has URLs without lastmod" >&2
    exit 1
  }
  printf 'sitemap: %s URLs reachable, all dated\n' "$sitemap_count"

  # Hero image derivatives introduced by the 2026-11 slimming pass.
  for asset in plasma-hero.webp plasma-hero-720.webp; do
    asset_status="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "https://$www/$asset?v=20261124-slim")"
    test "$asset_status" = "200" || {
      echo "live Plasma responsive hero asset is not returning 200: $asset_status $asset" >&2
      exit 1
    }
  done
  grep -q 'plasma-hero-720.webp' "$tmp_plasma_page" || {
    echo "live Plasma page is missing its responsive WebP source" >&2
    exit 1
  }

  echo "strict live verification passed"
fi
