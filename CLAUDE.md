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
