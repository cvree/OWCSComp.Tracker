# Product

<!-- impeccable:product-schema 1 -->

Written for the Impeccable design skill (`.claude/skills/impeccable`). The
facts come from README.md, docs/DESIGN.md, docs/BRAND.md and the owner's
own requests. Where the owner has not said something, this file says so.

## Platform

web

## Users

- **Fans and competitive players.** Most visitors. They follow OWCS
  (Overwatch Champions Series) and want to know what the pros run: which
  five-hero comps, which bans, which maps, which teams, and where to watch
  a map to study it. Ranked and FACEIT players use the Tiers page as a
  practical tool ("what is strong right now and why").
- **The operator (admin).** One person runs the pipeline: submits a
  broadcast, watches processing, audits detections in review.html,
  approves or corrects. The admin pages have their own nav and sit off the
  public path.

## Product Purpose

Turn OWCS broadcasts and the community spreadsheet into a fan site that
answers "what comp, on what map, by whom, and did it win", with every
number traceable to its source. Success means a player can find a comp,
see its record, and jump to the second of the VOD where it was played.

## Positioning

An independent fan project, not affiliated with Blizzard or OWCS. Its
mechanism is that it reads the broadcast itself (HUD calibration,
template-matched hero detection) and keeps the published record, the
community spreadsheet and the unattended discovery layer as separate,
labelled sources that are never merged.

## Operating Context

- Static GitHub Pages site, no build step, no framework, no server. Plain
  HTML, CSS and JS on one global (`window.OWCS`).
- A Python and OpenCV pipeline writes the data files in `assets/data/`.
  Scheduled GitHub workflows refresh discovery, schedule and spreadsheet
  data.
- Public nav, left to right: Meta, Matches, Comps, Tiers, Teams (the
  owner's order, 2026-12-05).

## Capabilities and Constraints

- Every stat names its source and its sample. Estimates read as estimates
  ("not stated", "estimate"), never as facts.
- No invented games, teams, quotes or numbers. An empty dataset renders an
  honest empty state.
- Page weight matters: the data files are large, so fan pages load the
  slim discovery layer (`discovered.lite.v1.js`).
- `pipeline/test_site.py` (`test_design_rules`) and the browser suite in
  `tests/browser/` guard layout and design rules.

## Brand Commitments

- The mark and its rules: docs/BRAND.md.
- The design rules: docs/DESIGN.md. Its thesis: a quiet instrument that
  lets the broadcast supply the colour (team marks, hero portraits,
  scores) and spends its own colour only on what is known, what is
  proven, and what still needs a person. The palette (owner, 2026-12-05) is
  built around lead blue #218FFE, with midnight navy, mint, a rare amber and
  ice white; see docs/DESIGN.md rule 0.
- No Overwatch or OWCS logo shapes, no borrowed hero likenesses in the
  brand itself. Hero portraits and map art appear as content.

## Evidence on Hand

- Real data: 644 series and 2,348 maps from the community spreadsheet,
  published VOD reads in `assets/data/public_data.v1.js`, the season
  schedule in `assets/data/schedule.v1.js`.
- No testimonials, user counts or press exist. Do not write any.

## Product Principles

1. Show the comp, the map and the result first; explain the method second.
2. Every number carries its source and sample size.
3. Make studying easy: every comp, map and team links to the games and
   the VOD second where it happened.
4. Fun comes from the heroes, maps and team marks, not from decoration.

## Accessibility & Inclusion

Not set by the owner. The site already honours `prefers-reduced-motion`
and works with a keyboard; keep both.
