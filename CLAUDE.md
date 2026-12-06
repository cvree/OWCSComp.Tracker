# OWCS Comp Tracker: notes for coding agents

Static site (GitHub Pages, no build step) plus a Python pipeline. Start with
README.md; HANDOFF.md is the long history, newest entry first.

## Code graph (graphify)

A local knowledge graph of the code, from the graphify skill in
`.claude/skills/graphify/` (Apache-2.0, see its LICENSE and NOTICE).
The graph itself is not committed; build it when you need it:

    uv tool install graphifyy          # once per machine
    graphify extract . --code-only     # ~15 s, local AST only, no API key
    graphify update .                  # after code changes

`.graphifyignore` keeps data, reports, images and vendored files out.

Then `graphify query "<question>"`, `graphify explain "<name>"`,
`graphify affected "<name>"` and `graphify path "<A>" "<B>"`.

What it sees well: the Python pipeline (`pipeline/`), and calls inside one
JS file. What it misses: the site's JS hangs everything on one global
(`P.heroFace = ...`, `P.tierStats`), so calls BETWEEN JS files, and which
page loads which data file, are not in the graph. `core.js`, `sources.js`
and `charts.js` come out with no symbols. For those, grep for `P.<name>`
and read each page's `<script>` list.

## No text about how the site works

Owner's rule (2026-12-05): public pages carry no ledes, notes, badges or
sections that explain the site, its data sources, its method or its
pipeline ("Pro data", "read off the broadcast", "the spreadsheet records
no dates", Elo explanations, "About these numbers"). Show the data and
short labels only. Pipeline detail is for admins (`P.isAdmin()`).
"Biggest drop" on the rankings shows only for a top-8 team.

Source labels are admin-only too (owner, 2026-12-05): `P.srcBadge`,
`P.reconBadge`, `P.extProvenanceLine` and `P.sampleNote` draw nothing
unless `P.isAdmin()`, and no public table has a Source column. Never use
a source badge as the only text of a label. Say "N maps", never "N pro
maps".

## Brand: StatSparrOW

The site's name is StatSparrOW; the header and footer wordmark reads
STATSPARROW, one word with no space, tracked tight (owner, 2026-12-06).
The logo is the mint sparrow redrawn from the owner's artwork;
`desktop/build_icon.py` writes every icon and `pipeline/test_brand.py`
guards them (docs/BRAND.md). The owner renamed the repository to
`cvree/StatSparrOW` on 2026-12-06, so the site is at
https://cvree.github.io/StatSparrOW/. Do not rename data identifiers or
the Windows app's install names (OWCSCompTracker.exe and so on).

## Other project skills

Each is vendored in `.claude/skills/` with its licence and a SOURCE.txt
naming the upstream commit.

- **impeccable** (Apache-2.0): design review and lint. `PRODUCT.md` is its
  product record; deliberate exceptions are in
  `.impeccable/critique/ignore.md`. CI runs
  `npx impeccable@4.13.2 detect` on the public pages as an advisory step.
  Telemetry is off (`.impeccable/config.json`).
- **diagram-design** (MIT): layout rules for diagrams. The season map on
  Matches (`seasonMap` in `assets/js/app/schedule.js`) follows it.
- **humanizer** (MIT): for user-facing copy and text the JS writes (hero
  blurbs in `page-tiers.js`, comp hover cards in `tierui.js`, page ledes).
  Rewrite for plain sentences; never change a number or a claim.

## The Meta page is approved: keep it as it is

The owner likes the Meta page (`index.html`, the first nav entry) as it
stood on 2026-12-05, commit 2977d5b (restore its files with
`git checkout 2977d5b -- index.html assets/js/app/page-home.js assets/js/app/page-maps.js`).
Screenshots: `docs/screenshots/meta-page-approved.jpg` (desktop, full
page) and `docs/screenshots/meta-page-approved-phone.jpg`.

From top to bottom it is: the pinned time range (24 hours, 7 days,
30 days, Custom; Custom opens suggestions: this patch, last patch, 48 h,
72 h, 14/60/90 days, then dates) with the region buttons and the map
count on the same bar, nothing above them; S tier (big hero art cards by
role, "Also strong" lists); Most banned; Best comp per
map (two map cards a row, with map search and mode filter); Upsets and
big wins; Player POVs.

On 2026-12-06 the owner asked for: regions, "N maps" and the "30 days /
Patch" widen chips moved into the range bar right of the time buttons
(`regionButtons` in `timerange.js`; a select on phones); "S tier right
now" → "S tier"; bigger section titles site-wide; hover cards wait
~0.75 s and never open while scrolling; the duplicate "Bans for every
map →" link and the POV lede cut. The approved screenshots predate this.

Later on 2026-12-06: "Upsets and big wins" became "Upsets", and the
Broadcast VODs fold is one faint line tagged "In progress".

A hero clicked on it opens in a dialog on the same page
(`assets/js/app/heroview.js`), never a new screen (owner, 2026-12-05).
Its hero cards carry no "Best with & against →" hover label (owner,
2026-12-05): hover hints in a card's corner are rare, kept only for
something surprising or strongly positive. Users figure the site out.

Do not change its layout, sections, order or card designs unless the
owner asks for it by name. Data refreshes, bug fixes and site-wide
changes (shared CSS in `assets/css/owcs.css`, `core.js`, `tierui.js`)
are fine, but compare against the screenshots before pushing, and say so
if the Meta page would look different.

Its colours changed on 2026-12-05, at the owner's request: the site is
built around electric blue #218FFE (docs/DESIGN.md rule 0). The Meta
page reads blue opening (time range, S tier) → ice-white Most banned →
blue Best comp per map → navy Upsets and POVs, from `zone zone--blue`,
`zone--ice` and `zone--navy` on its sections and `class="opens-blue"` on
its body. Layout, sections, order and cards did not change. The colour
references are `docs/screenshots/meta-page-blue.jpg` and
`meta-page-blue-phone.jpg`; the `-approved` ones still show the layout.
Restoring index.html from 2977d5b drops the zone classes: put them back.

Every other public page is blue too (owner, 2026-12-06: "make all pages
have this bluer background like the Meta and Hero tabs"): `body.opens-blue`
plus the "Blue pages" block in `owcs.css` (docs/DESIGN.md, the rhythm).
Navy cards and panels sit on the blue; small text straight on the blue is
navy. A new public page gets `class="opens-blue"` on its body. Those rules
skip `.zone` sections, so they never touch Meta or Heroes (the Hero tab
was renamed Heroes on 2026-12-06).

On 2026-12-05 the owner had the intro paragraph, the "▲▼ compare with"
note, the "New here?" welcome strip and the "How to read the cards"
legend cut as wasted text, then the eyebrow and big "What's winning
right now" heading (kept only as a visually hidden h1), Jump to and the
"Pro data" badge. Do not bring them back. The screenshots
predate that cut. Its own code is `index.html`,
`assets/js/app/page-home.js` and `assets/js/app/page-maps.js`.
