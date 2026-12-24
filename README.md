# EncryptedGuru

Independent research for sovereign capital: privacy, digital dollar rails,
rational allocation, and lifelong learning. The public thesis is at `/thesis/`,
and the practical Capital Operating System field guide is at `/playbook/`;
Recommendations remains the first navigation entry. The capital framework
also treats Rabby as an EVM control surface around the stack, separate from
personal referral links and protocol claims.

The interface is editorial: a light paper field, near-black ink, one serif for
reading (Literata) and one sans for controls (Schibsted Grotesk), hairlines and
flat tints instead of cards. A dark appearance follows the system or the More menu. The homepage carries
a banknote-style line engraving drawn by `hero.js` over a still image. Scrolling,
touch, and the pointer move one shared water surface (`ripple.js`) that the lines
and drawings ride on. The page behind the text is one living material, drawn on
the device: fine ridges with a lit and a shaded flank, pores, and the veins of
one grown leaf (`leaf.bin`, rebuilt by `scripts/build-veins.py`), in a
pigment per subject. Text is printed on it: near words the ridges fall back to a blind
emboss, further out they widen into the full material. The surface rests by itself
and stands still with reduced motion. Tokens are declared once in `styles.css`. Fonts are
self-hosted under the SIL Open Font License; `scripts/build-fonts.py` rebuilds
the subsets and the licence texts ship in `fonts/`.

The shared social image `og-home.png` (1200 × 630) is rendered from
`scripts/social-preview.svg`. It uses the site fonts and the still engraving, so
capture it in a browser that has loaded `styles.css` from the built site.

Cache-busting rule: the production edge caches each versioned URL (`?v=`) it has
ever served, so choose a version string that has never been requested from
production, and do not probe a new versioned asset URL until the deployed HTML
already references it.

Static site for encryptedguru.com.

Purpose:

- Public identity for EncryptedGuru.
- Documentation entry point for Monero, infrastructure, cloud, network, AI workflow notes, and engineering projects.
- Minimal public surface: no forms, no analytics, no newsletter, no database.

The source repository is public and open source:

- Repository: `https://github.com/EncGur/encryptedguru-site`
- Production branch: `main`
- Live site: `https://www.encryptedguru.com/`
- Security contact: `https://www.encryptedguru.com/.well-known/security.txt`

Monero, Plasma, and Aave research pages share a six-question decision frame:
problem, layer, verified evidence, dependencies, control, and exit/review. The
frame is a reading aid that keeps protocol mechanics, provider terms, and
personal referrals separate; it is not a prescribed allocation or a live-rate
dashboard.

## Public / Private Boundary

This repository is intentionally public. It contains the site source, the
build pipeline, and public-facing documentation only.

The following material is NOT public and must never be committed here:

- Operational runbooks (DNS change, mail auth, emergency access, deploy
  procedures). These live in a private operational repository.
- Local machine paths, usernames, device names, SSH aliases, SSH key
  filenames, or account-recovery topology.
- Credentials, tokens, keys, recovery codes, or private URLs of any kind.

Public pages may describe principles, notes, and contact paths. Admin
surfaces, consoles, credentials, billing, and private lab controls must not be
exposed by default.

## robots.txt: edge-managed

The `robots.txt` in this repository is intentionally minimal (allow all plus the
canonical sitemap). The production file served at `/robots.txt` is **not** a
byte copy of it: Cloudflare's managed robots.txt feature prepends its own block
(Content-Signal preferences and AI-crawler rules, between `BEGIN Cloudflare
Managed content` and `END Cloudflare Managed Content`) and then appends the
repository file. This is a deliberate, accepted drift (decided 2026-11-24): do
not copy the managed block into the repository, and do not treat a size or
content difference between the two as a deployment fault. The strict live
verifier only asserts that the live file is `text/plain` and still ends with the
canonical `Sitemap:` line.

## Hero image maintenance

`scripts/optimize-images.py` (maintainer-only, needs Pillow, never published)
recompresses the PNG fallbacks losslessly (pixel-identical check before any
replacement) and builds the Plasma WebP derivatives. Monero and Aave WebP
files were already encoded at quality 82 / method 6 and were left untouched.
Because the edge caches every versioned URL it has served, changed assets use a
new never-requested `?v=` value (`20261124-slim`).

## Local preview

```sh
./scripts/build-site.sh
python3 -m http.server 4173 --directory dist
```

Open:

```text
http://127.0.0.1:4173/
```

## Deploy targets

- Cloudflare Pages (production)
- Firebase Hosting
- GitHub Pages
- Any static web host

## Operational documents

- `FIRST_PRINCIPLES_BUILD.md`: historical first-principles build plan and v0.2 order.
- `PROJECT_STATE.md`: current source, production, public-boundary, and open-risk state.
- `thesis/index.html`: the public Sovereign Capital thesis; the framework behind the research pages.
- `playbook/index.html`: the public Capital Operating System field guide; the repeatable practice layer between thesis and action.
- `monero/index.html`, `plasma/index.html`, and `aave/index.html`: core research notes with the shared six-question decision frame applied to each protocol layer.
- `DESIGN_AUDIT_2026-08-24.md`: historical design audit; superseded by `PROJECT_STATE.md`.
- `aave/index.html`: source-backed Aave protocol, market, risk, and referral research note.
- `infrastructure/index.html`: public architecture notes, including the Rabby wallet control boundary.
- `recommendations/index.html`: public referral and editorial-disclosure policy.
- `SECURITY_AUDIT_2026-06-14.md`: historical public-surface audit.
- `RELEASE_CHECKLIST.md`: pre-release and post-release checks.
- `REMOTE_SETUP.md`: public repository and Cloudflare Pages setup steps.
- `CLOUDFLARE_PAGES_SETUP.md`: exact Cloudflare Pages connection and verification path.
- `POST_DEPLOYMENT_RECORD_2026-06-15.md`: production cutover and verification record.
- `POST_DEPLOYMENT_RECORD_2026-07-29.md`: v0.2 Monero release, public-boundary remediation, and live verification record.
- `MONERO_SOURCE_AUDIT_2026-07-29.md`: source, license, stale-content, and current-doc audit for `/monero/`.
- `SECURITY.md`: responsible-disclosure policy for this repository.

Operational runbooks are intentionally not part of the public repository; they
are maintained in a private operational repository.

## Release artifacts

- `dist/` is the allowlisted public build and is not tracked by Git.
- `functions/[[path]].js` returns `404` only for source-only routes selected by
  `_routes.json`; normal static pages do not invoke the Function.
- `encryptedguru-v0.3-site.zip` is a local handoff artifact and is not tracked by Git.

## Local commands

```sh
./scripts/audit-source.sh
./scripts/build-site.sh
./tests/test-plasma-redirect.sh
./tests/test-projects.sh
./tests/test-public-boundary.sh
./tests/test-reproducible-package.sh
python3 tests/test-site-structure.py
./scripts/package-release.sh
./scripts/verify-live.sh
./scripts/verify-live.sh --strict-post-deploy
./scripts/check-remote-ready.sh
```

`PROJECT_STATE.md` lists the same gates as the release checklist.
