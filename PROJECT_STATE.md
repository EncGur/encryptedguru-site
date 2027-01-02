# EncryptedGuru current project state

Updated: 2027-01-02

## 2027-01-02 hardening, dark-only, and seamless-transition release

- Baseline: `main` equals `origin/main` at `6d3ad90` (includes the merged
  2026-12-24 editorial redesign PR #13 and the mobile navigation fix for
  521–526px overflow and short-landscape scroll close).
- Response headers (`_headers` and `functions/[[path]].js`): added
  `Cross-Origin-Opener-Policy: same-origin` and explicit `object-src 'none'`
  in Content-Security-Policy on both static and Function responses.
- Static caching (`_headers`): added explicit, non-overlapping cache rules for
  the four self-hosted WOFF2 fonts and `/leaf.bin` (`immutable`, 1 year),
  font license texts and `/site.webmanifest` (1 day), `/hero.js`,
  `/portrait.js`, `/ripple.js`, `/theme.js` (1 day), and `/plasma-hero.jpg`
  (7 days; 23 rules total after removing the four SVG plates). Exact paths
  avoid caching 404 responses or conflicting with `_routes.json`.
- Header tests (`tests/test-function-headers.mjs`): independently pinned all
  seven required security header names and core semantics (including COOP and
  CSP `object-src 'none'`) across both `_headers` and `functions/[[path]].js`,
  checked the Cloudflare 100-rule limit and zero `Cache-Control` rule overlap
  across all allowlisted files, and added sample cases covering every
  `_routes.json` source-guard category.
- CI (`.github/workflows/static-audit.yml`): wired
  `./tests/test-plasma-redirect.sh` into the workflow. Browser-based
  `tests/test-mobile-nav-375.py` remains local-only pending an owner decision
  on adding Playwright/Chromium to CI.
- SEO / social metadata: added `og:image` and `summary_large_image` Twitter
  cards (reusing existing `og-home.png?v=20261224f`) on the seven indexable
  pages that lacked them (`contact`, `docs`, `infrastructure`, `labs`,
  `labs/dsx-air`, `projects`, `projects/gmcp`), and tightened meta descriptions
  on `contact`, `projects/gmcp`, and `thesis`. No body prose, viewpoints, or
  referral links were changed.
- Dark-only mode (owner's decision, 2027-01-02): removed Light Mode completely.
  `styles.css` now declares dark tokens unconditionally (`color-scheme: dark`,
  `#131819` ground, `#e9e8df` ink, `#8fc4af` accent, and `--rosette` filter)
  and removes the `light-dark()` block, `data-theme`, and
  `.theme-toggle`. `theme.js` now handles only cross-document view transitions
  and same-origin prefetching with zero `localStorage` usage. `ripple.js` drops
  the `prefers-color-scheme` and `data-theme` observers. All 12 ordinary pages
  and `site.webmanifest` now declare a single `#131819` theme color.
- Decorative SVG plates removed (owner's decision, 2027-01-02): deleted the
  four `<figure class="plate">` blocks (`units.svg`, `strands.svg`, `pool.svg`,
  `turns.svg`), `plates/`, `scripts/build-plates.py`, the `--drawing` token,
  `.plate` CSS/JS hooks, and the four `_headers` rules (saving 336,832 bytes;
  77 allowlisted public files remain). Tightened `tests/test-reproducible-package.sh`
  and `tests/test-projects.sh` to forbid any `.svg` file in `dist/`.
- Homepage hero-to-leaf transition refined (owner's review, 2027-01-02):
  cleared `.capital-hero` background under `.has-water` to match `.opener .page-title`,
  softened the vertical `.engraving` bottom dissolve mask, removed the hard
  `gl.scissor` seam cutoff on the homepage in `ripple.js`, replaced the abrupt
  `under` forcing band with an organic smoothstep emergence from inside the
  lower hero (`-260px` to `+420px`, driver-safe `veil * sqrt(max(veil, 0.0))`
  instead of `pow(0, y)`), and blended `quiet` into `night` across the seam so
  the portrait and engraving dissolve continuously into the emerald-gold leaf.
- Selection highlight fix (2027-01-02): replaced the opaque `::selection`
  background (`var(--green)`) with a translucent wash
  (`rgba(143, 196, 175, 0.22); color: #fff;`) so multi-line display headings
  with tight line-height (`0.8`–`1.02`) never clip descenders of the line above.
- Flat typographic refinement (2027-01-02): collapsed all font weights above
  `500` (`550`, `600`, `620`) to a strict two-weight system (`400` / `500`),
  lightened the 10 horizontal section/list/footer dividers from `1px` to
  `0.5px` hairlines (keeping `1px` button borders and `2px` nav/focus
  indicators), balanced the 4-item grid on `projects/` from 3+1 (`grid three`)
  to 2×2 (`grid two`), and converted five remaining Title Case headings in
  `infrastructure/`, `labs/`, and `projects/` to sentence case.
- Changed assets use fresh cache-busting versions:
  `styles.css?v=20270102-flat-c6ba89391f`,
  `ripple.js?v=20270102-seam-d7007f4d0d`, and
  `theme.js?v=20270102-dark-b542f87743`.
- Prepared on `feat/2027-01-02-site-update` and merged to `main` for release;
  production headers and live behavior should be verified post-deploy via
  `./scripts/verify-live.sh --strict-post-deploy`.

## 2026-12-24 editorial redesign (merged to main via PR #13)

- Replaced the dark field, neon green, outlined cards, uppercase labels, and
  numbering with a light editorial system on all 16 pages. Field notes open on a
  dark tone taken from their portrait.
- Homepage: `hero.js` draws one WebGL 2 line field that settles into a
  fingerprint, a coin rosette, an aperture, and a current (identity, capital,
  control, flow). It stops offscreen and in hidden tabs.
  Reduced motion, no JavaScript, or no WebGL 2 leaves the still image.
- The still images and `og-home.png` were captured from the same shader and
  from `scripts/social-preview.svg`.
- Content: a text, link, anchor, date, and copy-code comparison against the
  previous build found only labels, numerals, and duplicate "Overview" links
  removed, and four plate captions added. Security headers, CSP, and deployment files are unchanged.
- `_headers` now sets explicit cache rules for the self-hosted fonts,
  `/leaf.bin`, runtime scripts, `/site.webmanifest`, and `/plasma-hero.jpg`
  (added in the 2027-01-02 local hardening pass).
- Includes the Monero page's Binance incident pointer, which was not yet
  deployed when this work started.
- Portrait and line work are one picture, with depth. On the homepage the owner's
  portrait is a relief: `portrait-tone.webp` holds tone, outline, and height, so
  the shader's lines ride over the face and the head turns slightly with the
  pointer. On Monero, Plasma, and Aave the opening is alive in the same
  way (`portrait.js`, owner's decision, 24 Dec 2026): the surroundings
  (`*-world.webp`) are cut into travelling lines that follow the outline, and the
  person (`*-figure.webp`, the photograph at its own resolution) is a relief the
  lines ride over; `*-field.webp` holds distance, height, and light. The light
  models the photograph, but its features are not repainted. The still layers (`*-hero.webp`,
  `*-person.webp`) remain for reduced motion, no JavaScript, and no WebGL 2. On
  those three pages lines run past the dark opening onto the page. Everything is built by `scripts/build-portraits.py` from the outlines
  and the height map in `scripts/portraits/`, which are not published.
- The page is one material (`ripple.js`). A small wave simulation, in page
  coordinates, is fed by scroll speed, touch, and the pointer, and moves a dense
  field of ridges behind the text. Each ridge is lit from the upper left and turns
  colour with its angle; pores come from a 1024 px tile grown on the device. The
  veins are real geometry: `scripts/build-veins.py` grows one leaf by simulated flow
  and writes `leaf.bin` (77 KB), and the blade bulges between them. Monero is ember, Plasma cyanotype blue, Aave violet, the
  rest green and gold.
- Text has no ground of its own. `ripple.js` keeps a map of the distance to the
  nearest words; under them the ridges are a pale emboss, further out they take
  pigment as hairlines and widen until they merge. Tone comes from line width, so
  there is no blur and no box. Each line has its own reach, so the ends lie loose.
  Below a dark opening the dark runs out into the leaf as lines in the same way. The canvas lies in the document and reaches past the
  screen, so words never leave their ground while scrolling.
- Visitors get no control to stop the motion (owner's decision, 24 Dec 2026). The
  system's reduced-motion setting is honored everywhere.
- Moving between pages is one wave (cross-document view transition, `theme.js`): the
  new page opens in thinning rings from the link that was pressed, the leaf and header
  stay in place and change pigment, and the underline slides to the new title. The
  next page is fetched on hover or touch. Browsers without it, and reduced motion,
  change pages plainly.
- One picture for every device, at the full resolution of its screen (up to two device
  pixels per CSS pixel). Nothing is coarsened, paused, or taken away for speed; the
  cost is kept down by working out only what a pixel shows and skipping what is hidden.
  A drawing context the system reclaims in the background is laid again.
- The More menu has no panel: the page's words step back, the lines gather around the
  menu's words instead (`menu-open`), in the page's own pigment. Without the surface
  it is a flat sheet in the page tone.
- The site mark is the character cut from `eg-mark.png` by `scripts/build-mark.py`
  (`eg-head.webp`) before engraved rings in the page's pigment; the name is set in the
  serif of the titles and starts on their left edge.
- A change of appearance spreads from the button through a view transition; where
  that is missing, or motion is reduced, it changes at once.
- The surface sleeps when calm, and leaves plain paper without WebGL 2 or without
  JavaScript. With reduced motion it is still.
  Phones load the opening in two layers as well (`*-hero-720.webp`,
  `*-person-720.webp`).
- Dark appearance: follows the system, or is chosen in the More menu
  (`theme.js`; the choice stays in the browser's own storage and is removed when
  it matches the system). Without JavaScript the system setting still applies.
- The four decorative SVG plates previously carried on Monero, Plasma, Aave,
  and Thesis were removed at the owner's direction on 2027-01-02.
- The homepage animation holds still by itself when a device cannot keep up at the
  lowest resolution; choosing one of the four forms overrides that.
- The site mark and icons use the illustrated avatar supplied by the owner. The
  Plasma portrait was replaced by the owner, whose matching illustration sits on
  the Plasma One invitation page; Monero and Aave are unchanged.
- The shared CSS version is `20270102-sel-c174781549`, the surface script
  version is `20270102-seam-d7007f4d0d`, the transition script version is
  `20270102-dark-b542f87743`, and the navigation script version is
  `20261230-nav-38ebdb9d91`.
- Not verified: real phones, battery use, and browsers other than Chromium.

## 2026-12-24 evidence refresh (deployed 2026-12-24)

- Baseline: production HTML matched `main` at `98c5741` on 12 of 13 sampled
  routes; `/contact/` differed only as expected from edge email obfuscation.
- Monero: v0.18.5.5 (7 Dec 2026) replaces v0.18.5.4 as the current version.
- Aave: corrected the risk-mode text. V3.7 removed Isolation Mode and Siloed
  Borrowing (changelog and V3 overview). Added Aave Migrate (17 Dec), the public
  App launch (25 Nov), and U.S. bank transfers through Bridge (23 Dec).
- Plasma: custom gas tokens are described as being built on the fee page and as
  supported on the Ethereum-differences page, so the page now records the
  conflict. The current docs contain no sponsored USD₮ transfer terms. Added the
  named card issuer (Rain) and account provider (Bridge).
- Thesis: recorded the USDT0 network's rename to TENET (9 Dec) and moved the
  documentation link to `docs.tenet.network`, the target of the old host's 301.
  Added Tether's Q3 attestation, 2026 freeze total, and the Tezos/Kava
  discontinuation (18 Dec).
- Layout: narrow-phone overflows (the Monero referral code up to 360px, and the
  GMCP repository link at 320px) are fixed. The shared CSS version is `20261224-refresh-v14`.
- Recommendations: at the owner's direction, the Binance card (with a short
  pointer from the Monero page's Binance entry) now states the
  29 Oct 2026 security incident, attributed to Binance. The notices were seen
  only as search excerpts because the pages return an anti-bot response.
- Open for the owner: whether the framework's USDT0 layer should be relabelled
  TENET; the Aave V4 Base launch date, which the changelog gives as 7 Oct while
  Aave governance posts put it in late September.
- Not verified: Binance pages (anti-bot response), the app-store page behind the
  Plasma One invitation, and the archived Kovri repository.

## 2026-09-30 monthly evidence refresh

- Updated the Thesis with a scoped account of Tether's announced audit of
  Tether International, S.A. de C.V.'s 2025 financial statements, preserving
  the issuer's $6.814B reserves-over-liabilities figure as a publisher claim
  and explicitly separating it from current redemption or chain liquidity.
  Added Tether's 28 Sep report of approximately $550M in 2026 USD₮ freezes as
  issuer-attributed evidence of the token's censorship and legal-control
  boundary, not an independent review of each enforcement case.
- Updated USDT0's mobility model to distinguish its documented lock-and-mint
  OFT route from the Legacy Mesh pool/hub routes. Added the provider-reported
  $100B cumulative transfer-volume milestone and Stellar announcement as
  dated activity/integration signals, not proof of outstanding liquidity,
  unique users, revenue, or security. Also added the 23 Sep Ethereum–TRON
  liquidity announcement as a target, not measured live capacity.
- Refined the Fluid layer to separate the general Liquidity Layer from the
  product-specific Jupiter Lend v2 Smart Vault route. The page explicitly
  avoids implying that direct Fluid Lend deposits earn that product's trading
  fees or share its conditions. Added Fluid Lite USD as a distinct fixed-rate
  product with dated provider terms/underlyings, separate from the Fluid Lend
  referral and without treating the rate label as removing asset risk.
- Expanded Aave research to distinguish V3 reserves from V4 Hubs/Spokes, and
  added the 16 Sep V4 Arc activation and 25 Sep tokenized-equity collateral on
  Base. The section records issuer, custodian, jurisdiction, and 24/5 oracle
  dependencies. Also added Aave Labs' published App signer, backup, recovery,
  and smart-account permission model plus the MCP read/prepare/user-sign
  boundary. These remain attributed product descriptions, not independent
  security or legal audits.
- Reworked Recommendations into four account/app referrals in one desktop
  first row, with Fluid as a separate stablecoin-lending route. Preserved all
  supplied referral URLs and Rabby as a non-referral execution/control layer.
- Rechecked the linked official technical/release materials for Monero and the
  official network, developer, tokenomics, and business links for Plasma; no
  new Plasma claim was inferred from the dated community post. Review dates on
  these research pages now reflect this documentation check, not live market
  or deployment status.
- Updated the sitemap last-modified dates for the five edited public pages.
  Added a reusable two-column research grid for the Aave comparison cards,
  collapsing to one column on narrow screens, and bumped the shared CSS cache
  asset to `20260930-monthly-v13` across all public pages. No homepage design,
  external referral destination, provider account, DNS, Cloudflare setting,
  analytics, or transaction flow was changed.
- Published as `fda8452` to `origin/main`. GitHub Static audit run
  `36679739083` passed all jobs. Production strict post-deploy verification
  passed on 30 Sep 2026: canonical redirects, public pages, current CSS,
  sitemap, referral boundaries, new research sections, security headers, and
  private-path 404 boundaries were checked against the live site. The live
  verifier's outdated Fluid-label assertion was updated to match the new
  separately presented lending section.
- CI passed with non-blocking runner notices: the pinned checkout action's
  Node 20 target is being forced to Node 24, and `ubuntu-latest` is scheduled
  to migrate to Ubuntu 26 on 19 Oct 2026. Reassess workflow compatibility in a
  future maintenance pass.

## 2026-11-24 maintenance iteration (local, unpublished until authorised)

- Scope was fixed by the owner: P0 repairs plus content-refresh and image work;
  no DNS, HSTS, DMARC, Cloudflare, or other edge setting was touched, nothing
  was pushed, and nothing was deployed. The iteration was recorded on
  `iteration/2026-11`; the current local checkout is `main` (2026-12-03).
- Baseline before changes: `main` at `7cc2380`, all local tests green, and
  `verify-live.sh --strict-post-deploy` passing against production.
- CI: the workflow now pins `ubuntu-24.04` instead of `ubuntu-latest`, and
  `actions/checkout` moved to the v6.1.0 commit (native Node 24). The Ubuntu 26
  `ubuntu-latest` migration scheduled for 19 Oct 2026 is therefore no longer a
  silent variable. The historical iteration did not verify a remote CI run;
  current CI status was not queried in the 2026-12-03 local hardening pass.
- Verification: `verify-live.sh` now reports security.txt days remaining (warns
  below 60, fails strict mode if expired), checks content types of `robots.txt`,
  `sitemap.xml` and `security.txt`, fetches every sitemap URL, requires `lastmod`
  on every entry, and checks the new Plasma WebP assets. New
  `tests/test-sitemap.sh` (also in CI) requires canonical, dated, source-backed
  sitemap entries and fails when security.txt has under 30 days left.
- Sitemap: every entry now carries `lastmod`. The five refreshed pages are
  `2026-11-24`; untouched pages keep `2026-09-30`.
- robots.txt: the production file is a Cloudflare-managed block followed by the
  repository file. This is documented in README.md and DEPLOYMENT.md as
  accepted drift; the repository file is intentionally not overwritten.
- Images (all lossless or additive; no quality was traded for size):
  `monero-hero.png` 2,421,862 to 2,296,376 bytes and `aave-hero.png` 2,366,023 to
  2,229,794 bytes (pixel-identical recompression, about 5% each). The existing
  Monero and Aave WebP files were already quality 82 / method 6 and were not
  re-encoded. Plasma gained `plasma-hero.webp` (88,548 bytes) and
  `plasma-hero-720.webp` (38,526 bytes) in a `<picture>` with the unchanged
  336,088-byte JPEG as fallback and social preview. Changed or new URLs use the
  never-requested `?v=20261124-slim`. The PNG fallbacks stay large because they
  are lossless; replacing them with JPEG would be a quality decision for the owner.
- Content, using only official sources and the 24 Nov 2026 check date:
  Monero v0.18.5.3 and v0.18.5.4 (getmonero.org release posts); Aave V4 Base
  market (7 Oct 2026 changelog entry) and the stated, not live, roadmap items;
  plasma.org's current Personal and Business presentation as provider
  description only; Tether's 12 Nov KPMG audit of the XAU₮ issuer, explicitly
  scoped away from USD₮ reserves; Fluid's 23 Nov Utila integration as an access
  channel only. Aave docs links moved to `/docs/reference/`. The dead Fluid
  "Lending interface example" link (404 on fluid.io) was removed; the Fluid
  referral URL is unchanged. The Binance referral answers automated requests with
  HTTP 202 (anti-bot), so it could not be machine-verified.
- Not done and left for a decision: USDT0 and Rabby text were not re-read in full;
  USAT and other newly visible Tether topics were not added (no new topics this
  round); the Plasma community post was not re-verified.

## Goal

Build EncryptedGuru as an independent research system for sovereign capital:
identity, control, liquidity, settlement rails, allocation, and lifelong learning.
Maintain a small, inspectable public boundary with source-linked claims and
clear separation from private operational control.

## 2026-09-08 Plasma-inspired hierarchy and first-screen action

- Reviewed the current Plasma homepage as a visual reference. Its useful
  transferable pattern is a single primary action followed by a compact proof
  rail and then progressively deeper product or infrastructure context. The
  implementation keeps EncryptedGuru's dark editorial system, red portrait,
  source-first language, and no-homepage-photo decision; it does not copy
  Plasma brand assets or product claims.
- Added a three-item proof rail below the homepage actions: source first,
  layers separate, and exit visible. These are concise expressions of the
  existing research method, not new product guarantees.
- Added first-screen Plasma page actions for the disclosed Plasma One entry and
  the official network overview. Removed the duplicate official-link button
  pair from the Current reading block so the page has one clear action zone.
- Centered the shared Monero, Plasma, and Aave title content against their
  portraits on wide screens, removing the bottom-aligned blank zone while
  preserving the existing mobile single-column behavior.
- Bumped every public HTML page and the live verification contract to the
  `20260908-plasma-v12` CSS asset. Referral URLs, research claims, provider
  terms, security controls, analytics posture, DNS, and external settings are
  unchanged.

## 2026-09-08 density and responsive navigation

- Introduced one shared `--meta-size` token at 0.75rem so secondary metadata
  stays at or above the 12px readability floor across the map, page labels,
  referral values, decision frames, and footer groups.
- Raised compact navigation text to the 14px floor and moved the three topic
  links into the native More menu at widths up to 1120px. The research routes
  remain directly available, but the persistent navigation now presents only
  the primary action, thesis, and library decision points.
- Reduced first-screen and section spacing, and shortened the research title
  image measure so the actual note and decision frame arrive sooner without
  removing the supplied topic imagery.
- Added source regressions for the type floor, responsive navigation contract,
  and shorter research title measure. Bumped every public HTML page to the
  `20260908-minimal-v9` CSS asset. No content claims, referral URLs, provider
  terms, analytics, DNS, or external settings changed.

## 2026-09-08 visual acceptance and mobile overflow correction

- Real viewport review at approximately 964px found that the Monero, Plasma,
  and Aave research titles were bottom-aligned against tall portraits, leaving
  an avoidable blank zone before the primary reading content. A bounded
  861–1120px rule now centers those title blocks and shortens the portrait
  measure; the local Monero, Plasma, and Aave renders returned their subjects
  to the first reading zone.
- A separate 390px viewport review exposed horizontal overflow that was hidden
  rather than solved: intrinsic grid children, long research copy, referral
  cards, and the two homepage hero controls could exceed the frame. Grid items
  now have an explicit zero minimum, and narrow homepage actions stack at full
  width. This preserves the desktop hierarchy while making the mobile layout
  fit the viewport.
- Local visual rechecks covered the homepage, Recommendations, and Aave after
  the responsive correction. Added source regressions for the tablet title rule,
  shrinkable mobile grid items, and stacked mobile hero actions. Bumped every
  public HTML page to the `20260908-minimal-v11` CSS asset. No content claims,
  referral URLs, provider terms, analytics, DNS, or external settings changed.

## 2026-09-08 cascade debt reduction

- Removed pre-minimal declarations that were unconditionally superseded by the
  final flat interface contract: obsolete header and control sizing, duplicate
  page-title spacing, image compositing, visual shadows, tile hover lifts, and
  retired desktop/mobile breakpoint overrides.
- Retained the rules that still carry structure or meaning, including the
  responsive research-image stack, compact tile minimum, content measures,
  focus behavior, and topic-specific Aave treatment. This is a stylesheet
  simplification, not a visual-content rewrite.
- Added no new public claims or external actions. Referral URLs, provider
  disclosures, research copy, brand assets, routes, and external settings are
  unchanged. Bumped every public HTML page to the
  `20260908-minimal-v9` CSS asset so edge caches cannot mix the cascade before
  and after cleanup.

## 2026-09-08 responsive control sizing

- Consolidated the Recommendations desktop breakpoint into one rule so the
  four-column entry layout has a single source of truth from 861px upward.
- Removed the legacy 861–1000px button shrink that reduced recommendation
  actions to 0.8rem text and overly narrow horizontal padding. The shared
  control sizing now remains readable while the cards continue to collapse at
  the existing mobile breakpoints.
- Bumped every public HTML page to the `20260908-minimal-v5` CSS asset and
  added a regression assertion for the retired fit-to-four-cards override.
  No content, route, referral URL, provider term, or external setting changed.

## 2026-09-08 compositing reduction

- Removed the last effective drop shadow from the More menu and disabled the
  top-level backdrop blur in the final interface layer. The header and menu
  now use opaque flat surfaces with borders as their separation mechanism.
- Added local and strict-live assertions for the flat header/menu contract.
  This reduces visual noise and browser compositing work without changing
  navigation, content, referrals, or the red portrait brand mark.
- Bumped every public HTML page to the `20260908-minimal-v6` CSS asset.

## 2026-09-08 interaction type floor

- Raised recurring action text to the 14px readability floor: copy controls,
  thesis navigation, research-card links, the homepage recommendation entry,
  the Playbook entry links, and research context links.
- Shortened the visible copy action to `Copy` while retaining its specific
  accessible label, reducing referral-card width pressure without removing
  context for assistive technology.
- Added a source regression for the interactive type floor and bumped every
  public HTML page to the `20260908-minimal-v7` CSS asset.

## 2026-09-08 minimalist interface pass

- Applied a reduction-first visual system across all public pages: one deep
  background, one green action accent, a shared 1280px editorial frame,
  hairline boundaries, restrained corner radii, flat surfaces, and no
  decorative shadows or hero dot fields.
- Preserved the deliberate exceptions that carry meaning: the red portrait
  brand mark, the supplied research-page imagery, the purple Aave accent, and
  the filled Recommendations action when it is the current route.
- Reduced competing visual hierarchy in the header, buttons, cards, home
  capital map, recommendation entries, research frames, public-boundary blocks,
  and footer. Raised ordinary tile and research-frame copy to a readable 1rem
  while keeping only secondary metadata compact.
- Removed unreferenced legacy hero, signal, status-panel, and recommendation-
  highlight rule trees from the stylesheet so the reduction is a durable
  component constraint rather than a visual override over dormant layouts.
- Fixed a page-title cascade issue where the final editorial review note could
  inherit the large hero-deck size. Review notes now stay explicitly scoped as
  metadata on Recommendations and the Playbook.
- Bumped every public HTML page to the new `20260908-minimal-v2` CSS asset so
  the visual system is consistent and edge caches cannot mix old and new
  layout rules. No content claims, referral URLs, analytics, forms, or external
  provider settings were changed.
- Consolidated the final palette and canvas background into the root token
  source, removing duplicate late-stage token/body definitions. The stylesheet
  now has one background field and one shared frame contract rather than a
  historical cascade that only happened to resolve correctly.
- Local source, build, structure, public-boundary, reproducible-package, and
  syntax gates pass. The site-content release is committed as `54f75ec`; the
  follow-up token and stylesheet consolidation is committed as `f89087e` and
  pushed to `main`. Strict production verification passed after propagation on
  2026-09-08 with the expanded whole-surface checks in
  `scripts/verify-live.sh --strict-post-deploy`.
- Automated proof covers the returned HTML/CSS, routes, headers, boundaries,
  and asset version. Device-level visual acceptance remains a separate
  follow-up surface because it cannot be established from a source or HTTP
  check alone.
- A CI portability regression was found after this release: the GitHub-hosted
  runner does not provide `rg`, while the cache-version assertion in
  `tests/test-projects.sh` had started using it. The assertion now iterates the
  declared page set with POSIX `grep`; the full local suite passes without that
  dependency. GitHub Actions is the final independent confirmation after push.

## 2026-09-08 dead-state cleanup

- Audited the CSS class inventory against every current public HTML page. The
  only exact CSS class with no HTML consumer was the historical `.grid.five`
  variant; its base, tablet, and mobile rules were removed.
- Added a regression assertion so the stylesheet cannot quietly regain that
  dormant five-column state, and bumped all public pages to the
  `20260908-minimal-v3` asset after the CSS changed.
- This is a structural reduction only. No content, route, referral URL,
  provider term, or external setting changed.

## 2026-09-08 cascade consolidation

- Removed visual declarations that were already overridden by the final flat
  interface layer: legacy panel/shadow tokens, surface gradients, and hidden
  lift effects on tiles, path cards, referral surfaces, the capital map, and
  the homepage entry feature.
- Kept only gradients that serve a real reading function over research images;
  the current source now expresses the same flat-surface rule directly rather
  than relying on a late override to cancel ornamental depth.
- Added a regression assertion for the retired panel/shadow token family and
  bumped all public pages to the `20260908-minimal-v4` asset. No content,
  route, referral URL, provider term, or external setting changed.

## 2026-09-08 browser canvas alignment

- Aligned the browser and PWA shell colors with the single site canvas value:
  ordinary pages, the 404 surface, and the manifest now use `#0b100d`.
- Kept Aave's `#100c19` theme color as the one topic-specific purple
  exception, matching its research-image treatment.
- Added regression checks for ordinary-page metadata and PWA colors. This
  changes no page content, route, referral URL, provider term, or external
  setting.

## 2026-09-08 research-frame expansion

- Applied one shared six-question decision frame to the Monero, Plasma, and
  Aave research pages: problem, layer, verified evidence, dependencies,
  control, and exit/review.
- The frame is deliberately page-specific. Monero maps private-money control;
  Plasma separates network, product, token, and community signal; Aave follows
  a position from market mechanics through health and exit conditions.
- Cross-linked each frame to the Playbook decision record so the thesis,
  practice layer, research notes, and Recommendations now form a readable
  evidence path rather than isolated pages.
- Added a calm editorial grid with mobile collapse and a new cache-busted CSS
  version. No live rates, provider promises, transaction flows, analytics,
  forms, or external dashboard settings were added or changed.
- Local source, build, structure, public-boundary, reproducible-package, and
  syntax gates passed. The expansion was committed as `74468db` and pushed to
  `main`; strict production verification passed after propagation on
  2026-09-08 (Asia/Singapore), including all three decision-frame anchors and
  the new CSS asset. No Cloudflare dashboard setting, DNS record, or external
  provider terms were changed.

## 2026-09-07 Capital Operating System expansion

- Added `/playbook/` as the missing practice layer between the public thesis,
  research notes, and Recommendations. It turns the existing principles into a
  repeatable path: protect, define, verify, allocate, authorize, monitor, and
  audit/reallocate.
- The new field guide unifies six control boundaries—identity, custody,
  liquidity, rails, productivity, and exit—without presenting them as a
  prescribed portfolio, product guarantee, or personalized financial plan.
- Added a compact decision-record model covering objective, evidence, control,
  dependencies, exit, and review trigger. It is intentionally a static reading
  surface: no form, account, analytics, or persistent user data was added.
- Connected the field guide from the homepage proof section, Thesis, Docs,
  global More navigation, footer navigation, sitemap, build allowlist, and
  release tests. Recommendations remains the first primary navigation entry.
- The expansion was committed as `5c5c645` and pushed to `main`. The public
  build, route structure, and strict live verification passed after propagation
  on 2026-09-07 (Asia/Singapore). No Cloudflare dashboard setting, DNS record,
  or external provider terms were changed by this content expansion.

## 2026-09-06 first-principles audit follow-up

- Secondary routes now declare their active section inside the `More` menu at
  first paint; the runtime also normalizes nested paths such as
  `/projects/gmcp/` and `/labs/dsx-air/` before applying the state.
- Recommendation and research surfaces now carry scoped review dates. The
  dates identify an editorial or documentation review, not a promise that
  provider terms, rates, eligibility, or live parameters remain unchanged.
- Fluid is labeled `stablecoin lending` rather than `stablecoin yield`, because
  the interface is an allocation route and its output is variable.
- The homepage capital map now states that it is a research framework, not a
  prescribed stack. The Projects page no longer claims that GMCP is the
  implementation controlling this website.
- The Plasma invitation explains the app-store fallback, and Contact contains
  a no-JavaScript email path for the Cloudflare Email Obfuscation edge case.
- First-party privacy wording is scoped to EncryptedGuru's own analytics and
  profiling rather than making a claim about external providers.
- The web manifest declares `/` as both its start URL and scope.
- Site-content changes were committed as `2eff4c9` and pushed to `main`.
  Strict live verification passed after propagation on 2026-09-06, including
  the new homepage boundary, review markers, Contact fallback, and Plasma
  app-store fallback. No Cloudflare dashboard setting, DNS record, deployment
  setting, or external provider terms were changed.

## 2026-09-06 Fluid capital-productivity release

- Added Fluid Lend as a distinct `Capital productivity / stablecoin lending`
  subject. The site does not equate a stablecoin with stable yield: the
  position depends on the selected asset and network, contracts, liquidity,
  rate model, withdrawal conditions, and provider controls.
- Home now shows a four-function capital map—Tether / Plasma / USDT0 / Fluid
  Lend—and a featured Fluid entry in the current recommendations action area.
- Recommendations now contains five disclosed personal referral entries. Fluid
  is the featured stablecoin-lending entry in the first desktop row; the four
  existing entries retain their deep links and provider disclosures.
- `/thesis/#capital-productivity` documents Fluid as an allocation/productivity
  layer and links to Fluid's technical documentation. The page explicitly
  separates variable lending output from cash, bank deposits, fixed-rate, or
  guaranteed-return claims.
- Local source, build, structure, public-boundary, reproducible-package, and
  syntax gates passed. The 390px acceptance pass showed the Fluid entry and
  expanded More navigation inside the viewport without horizontal overflow.
- Pushed as commit `d70ea8f`. Production HTML contains the exact
  `https://fluid.io/9745/lending` path, the `#fluid` target, and the
  `#capital-productivity` research layer; strict live verification passed on
  2026-09-06. External Fluid market rates, limits, terms, and eligibility
  remain time-sensitive and were not represented as fixed promises.

## 2026-09-06 Rabby control-surface release

- Added Rabby as the control-surface / execution layer around the capital
  stack. Rabby is an official infrastructure entry for Ethereum and EVM wallet
  connection and signing; it is not a personal referral and is not counted as
  one of the five referral entries.
- Home now shows the five-function map: Tether / Plasma / USDT0 / Fluid Lend /
  Rabby. The homepage systems list also points to the Rabby signing-surface
  note so the path from capital productivity back to authorized execution is
  visible.
- Recommendations adds a separate `Infrastructure / control surface` block
  with the official `https://rabby.io/` entry. It states that transaction
  simulation can improve reviewability but cannot remove self-custody, device,
  phishing, contract, chain, bridge, protocol, or signature risk.
- `/infrastructure/#wallet-control` and `/thesis/#control-surface` document the
  same boundary from architecture and capital-framework perspectives. The
  official integration documentation is linked as primary material.
- Local source, build, structure, public-boundary, reproducible-package, and
  syntax gates passed. Rendered local checks showed the five-row capital map,
  the four referral cards in the first desktop row, and the Rabby control block
  without layout breakage.
- Pushed as commit `c5b5937`. Production content contains the homepage control
  link, Recommendations Rabby block, Infrastructure wallet boundary, and
  Thesis control-surface layer; strict live verification passed on 2026-09-06.

## 2026-09-06 follow-up hardening

- Corrected the navigation truth model: Recommendations remains the most
  visible entry, but it is outlined on other pages and filled only when it is
  the current route. The direct desktop research link owns the single static
  `aria-current` state; on phones, the visible research copies inside More
  mirror that state at runtime.
- Removed the first-paint blank interval caused by the entrance animation.
  Primary content remains visible before motion starts, including when the
  browser has not yet run the deferred script.
- Added accessible labels to the More navigation group and its links, and
  made the built-site structure gate enforce document language, image alt
  attributes, one More group, and no duplicate primary current-page states.
- Made CI build `dist/` explicitly before the built-site and public-boundary
  tests, so structure assertions cannot silently depend on a stale local
  artifact. Cache-busting now points all pages at the `20260906` CSS/JS
  resources.
- Pushed as commit `0ea7619`. Production HTML references both new asset
  versions, the strict live gate passed on 2026-09-06, and a live browser-shaped
  Thesis readback exposed the five anchored chapters and the corrected primary
  navigation. A physical iPhone/Android pass remains open.

## 2026-09-05 release

- Home now leads with Sovereign Capital Intelligence, two primary actions,
  a Tether / Plasma / USDT0 research map, four recommendation shortcuts, and
  the learning / verification / allocation / audit loop.
- `/thesis/` publishes the enduring framework with five anchored chapters,
  desktop contents navigation, and linked primary sources. The three project
  layer labels are explicitly an editorial interpretation. Documentation
  review dates are scoped to the actual summaries reviewed.
- Recommendations stays first in all 15 page navigation bars. Thesis is second;
  supplementary pages move into More. On phones, research links also live in
  More so the header uses two compact rows.
- Recommendation cards have stable deep links, aligned primary actions,
  readable codes, clipboard controls, and visible referral disclosures.
  The Aave clipboard action copies the complete referral URL.
- The original red portrait remains the brand mark. The new 1200-by-630 social
  preview is generated from source-managed SVG and matches the homepage copy.
- Decorative canvases were removed from public pages together with the dead
  animation code and CSS. More supports native opening, Escape, outside-click
  dismissal, and focus departure; below 861px the menu anchors to the
  navigation bar's right edge so it never leaves the viewport. Main script
  loading opts out of Rocket Loader with `data-cfasync="false"` placed before
  `src`, as Cloudflare requires.
- Decorative arrows are hidden from assistive technology, action groups carry
  `role="group"`, the thesis mantras are plain paragraphs rather than
  quotations, and the copy control keeps keyboard focus.
- Cache-busting values were chosen fresh at release time (`sovereign-v2`,
  `og-home.png?v=20260905b`) because the edge caches any versioned URL that was
  probed before the deploy.
- Local checks pass for source hygiene, all internal destinations and fragment
  links, landmarks, referral integrity, and existing route/boundary tests.
- Production acceptance passed on 2026-09-05 for commit `f72ff84`: the
  strict live gate passed; `styles.css`, `main.js`, and `og-home.png` served
  under their new version strings match the local build byte for byte; the
  browser-shaped probe returned no analytics beacon and no Rocket Loader
  rewrite; and Chrome DOM checks at 390, 600, 768, 1024, 1440, and 2560 px
  showed no horizontal overflow, the More menu inside the viewport, four
  referral cards in the first desktop row, and no console errors.
- CI (`.github/workflows/static-audit.yml`) now runs the built-site structure
  test alongside the existing source, boundary, projects, and reproducible
  package gates.

## Current verified state

- Local verification date: 2026-12-03. Checkout: `main`, baseline HEAD
  `2a053dbf231c31ec58e6c7bb74f81575f096b103`, with the local hardening changes
  described below left uncommitted for review.
- Remote SHA, current deployment SHA/ID, and current production behavior were
  not queried in this pass. The dated September release notes above are
  historical evidence, not a claim about the current deployment.
- The configured production URL is `https://www.encryptedguru.com/`, with the
  apex-to-www redirect managed in source; live behavior remains unverified here.
- The build copies only the exact paths in `scripts/public-files.txt`.
  It checks public source directories before copying and the complete `dist/`
  tree afterward, rejecting unlisted, hidden, sensitive, or symbolic-link paths.
  Python 3 is required for this build boundary check.
- Function-generated 302 and 404 responses explicitly carry all six global
  security headers from `_headers`. Local response tests check value parity.
- `eg-mark.ico` is a valid single-size 32×32 ICO container carrying the original
  PNG bytes unchanged. No resampling or visual change was introduced.
- Local build, isolated boundary negative tests, response-header checks, link
  and structure checks, and release regressions passed in this working tree.
  This pass did not push, deploy, or verify production.
- The public source build is static and contains no forms, database, analytics,
  pixels, advertising network, or public admin surface. This is a source-level
  property; the browser-shaped production no-analytics check passed on
  2026-09-06 and remains a release gate.
- `_headers`, `_redirects`, `_routes.json`, `security.txt`, the build script,
  and the live verification script are source-managed.
- Source-only Markdown, scripts, private runbook paths, credentials-like
  artifacts, and deployment internals are blocked from the public edge.
- Personal referral links for Plasma One, Fluid Lend, Bitfinex, Binance, and
  Aave App are disclosed on the recommendation page; relevant research pages
  carry separate context where applicable. They are not product guarantees or
  financial advice.
- Rabby is disclosed separately as an official infrastructure entry and is not
  represented as a personal referral, yield source, custody guarantee, or
  security guarantee.
- Aave has a dedicated source-separated research page at `/aave/`, using the
  supplied purple portrait as its page visual and keeping the Aave App referral
  entry separate from protocol, market, token, and risk claims.
- The shared visual system uses a quieter three-level green field: deep base,
  content surface, and focused action surface. Split sections use a stable
  editorial axis on desktop; ordinary tiles carry less radius, shadow, and
  visual weight than recommendation entries.
- On wide screens, the editorial frame expands to 1440px without widening
  long-form reading measures; Recommendations puts four of the five referral
  entries in the first desktop row, two per row on tablets, and one per row on
  phones.
- The mobile page-title override keeps long headings inside the content
  measure; the 390px acceptance pass showed zero horizontal overflow on the
  homepage, Recommendations, Monero, Plasma, and Aave routes.
- Recommendations is the first primary-navigation item and the homepage's
  first action; Monero, Plasma, and Aave are the primary research routes, and
  five disclosed referral entries—including the featured Fluid Lend entry—are
  available with the adjacent provider-term disclosures kept visible.
- The Capital Operating System field guide is published at `/playbook/`. Its
  public route, canonical tag, current More-navigation state, sitemap entry,
  seven-step flow, six-boundary model, and decision-record anchors passed the
  2026-09-07 strict live verification.
- The 2026-09-03 audit first found a conditional Cloudflare Insights beacon in
  browser-shaped production HTML. The account-level `encryptedguru.com` RUM
  site was then changed to `Disable`; the final browser-shaped response and
  Chrome DOM checks returned no beacon, and the strict live gate passed.
  Cloudflare documents the automatic Pages injection in its [Web Analytics
  setup guide](https://developers.cloudflare.com/pages/how-to/web-analytics/)
  and the RUM control boundary in its [RUM beacon
  guide](https://developers.cloudflare.com/speed/observatory/rum-beacon/).

## Verification gates

Run these before a production release:

```sh
./scripts/audit-source.sh
./scripts/build-site.sh
./tests/test-plasma-redirect.sh
./tests/test-projects.sh
./tests/test-public-boundary.sh
python3 -B tests/test-build-boundary.py
node tests/test-function-headers.mjs
./tests/test-reproducible-package.sh
python3 tests/test-site-structure.py
./scripts/verify-live.sh --strict-post-deploy
```

## Open risks

- Historical observation (2026-09-05; current zone state unverified):
  Cloudflare Rocket Loader was enabled at the zone. With `/main.js`
  opted out via `data-cfasync="false"`, the 2026-09-05 browser-shaped probe
  showed no Rocket Loader injection at all; the strict gate still warns if
  it reappears. Disable it in the zone speed settings if a source-matching
  response must be guaranteed.
- Historical observation (2026-09-06; current edge state unverified):
  Cloudflare Email Obfuscation rewrote contact mail links and injected a
  decoder script; the source now includes an explicit no-JavaScript fallback.
  The 2026-09-06 strict live pass confirmed the fallback marker in the default
  live HTML; reopen `/contact/` after future deployments because edge
  variants can differ.
- The managed `robots.txt` addition is accepted hosting drift, as documented
  in README.md and DEPLOYMENT.md. This policy decision is closed; current edge
  output was not rechecked in the 2026-12-03 local pass.
- DMARC remains monitoring-only with `p=none`; change only after sender
  alignment is understood.
- A real-device pass (iPhone and Android) for the More menu and the copy
  controls is still pending; only emulated viewports have been checked.
- Provider eligibility, fees, geography, KYC, custody, withdrawals, rewards,
  and supported products are time-sensitive external facts.
- Rabby's supported chains, wallet behavior, security warnings, transaction
  simulation coverage, and third-party integrations can change; a simulation
  is a review aid, not proof that a signed transaction is safe.
- Research pages need periodic review when their status dates or external
  sources become stale.

## Done when

- The source build and boundary tests pass.
- The production route, headers, sitemap, security.txt, recommendation entry,
  public/private edge behavior, and browser-shaped no-analytics probe pass
  strict live verification.
- The red portrait is intentional for the global brand mark, favicon, and
  browser/app icon; the homepage hero and generic social preview remain free
  of a large personal photo.
- Current-state documentation points to this file rather than a stale snapshot.
