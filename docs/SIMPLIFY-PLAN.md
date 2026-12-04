# Simplify plan: the site becomes the spreadsheet, plus three numbers

## The rule

The spreadsheet's match cards are the product. The site adds **three numbers**
the sheet doesn't compute: **pick rate, adjusted win rate, ban rate**.
If something isn't one of those two things, it goes.

- No jargon on screen: no "VOD-verified", "spreadsheet imported", "source",
  "reconciliation", "Elo", "power", "importance", "low sample", tiers S–D,
  "first-listed comp", or "time-weighted".
- No feature that needs an explanation paragraph.
- One look everywhere: the sheet's look. Team colour bars, logo, hero
  pictures, map picture, bans, winner banner, Map x–y / Series x–y.

## What the site becomes: 3 pages

| Page | What it shows | Replaces |
|---|---|---|
| **Matches** (home, `index.html`) | The match timer, then every series as a **sheet card**, newest first. Filters: event, team, map. | Meta, Matches, Games, Game, Map, Series, Versus, Teams, Team |
| **Heroes** (`heroes.html`) | One table: hero picture, role icon, **Pick %**, **Adj. Win %**, **Ban %**. Filters: event / last N days, region, map. Toggle: Heroes ⇄ Comps (comps get Pick % and Adj. Win %). | Comps, Tiers, Hero, Draft, Meta explorer |
| **Admin** (`admin.html`, unlinked) | Sync status and the pipeline tools. It is never in the public nav. | admin, tools, sheet-sync, review, submit, label, calibrate, guide, styleguide, how-it-works |

The nav has two links: **Matches · Heroes**. Clicking a team logo filters
Matches to that team. Clicking a hero filters Heroes to that hero's row,
broken down by map. There are no profile pages.

## 1. The sheet card (the golden view)

Each series is one card, laid out like the sheet:

```
┌───────────── left panel ─────────────┐┌──── map 1 ────┐┌──── map 2 ────┐ …
│ World Finals · Upper Round 1 [Bo3]   ││ A players+heroes (row of 5)    │
│ Day 1 | Game 1                       ││ Team A [seed]   │ map name     │
│ PEPS [logo] 2 – 0 [logo] SSG         ││ logos │ A ban ◄► B ban │ picture │
│ ► 2   [mode] Oasis        0          ││ Team B [seed]   │ "X Wins!"    │
│ ► 113 [mode] Esperança   88          ││ B players+heroes│ Map 2-0 · Series 1-0
│ Player of the match: WillyS          │└────────────────┘
└──────────────────────────────────────┘
```

- **Data:** already in `assets/data/external_sheet.v1.js` + detail shards
  (maps, line-ups in listed order, bans, winner, map score). Player names
  and Player of the Match are in the raw layer. Add them to the export:
  `cards.py` reads them already, but `normalize` drops them.
- **Pictures:** `assets/data/sheet_icons.v1.js` (done in this branch):
  team logos, hero faces, map pictures, mode and role icons, straight
  from the sheet.
- **Team colour:** sample it from the logo once in the pipeline and write
  `teams[id].color`, so card bars match the sheet without hand-picking.
- **Mobile:** the left panel sits on top and the map panels scroll
  sideways, one per screen width.
- **One renderer:** a new `card.js` of about 300 lines. It replaces
  `mapreel`, `maplog`, `mapstory`, `page-series`, `page-game`, `page-map`,
  `games`, `matchday` and `schedule`.

## 2. The match timer: automatic, no tabs

One strip at the top of Matches. It decides what to show from the schedule
data alone. There is no "World Finals tab" and no event id hard-coded
(today `matchday.js` hard-codes `international/world-finals`).

| Situation (checked in this order) | The strip shows |
|---|---|
| A series is live (started, not decided, inside its expected length) | **LIVE** · A vs B · map score so far · Watch link |
| An event is in its **last days** (its final match day is ≤ 3 days away) | **Countdown** to the next series + that day's remaining series, pinned on every page |
| The next series is within 7 days | **Countdown** to the next series |
| An event finished in the last 3 days | **Champion** · logo · final score |
| Nothing within 7 days | Nothing: the strip is hidden |

- A series is "done" when the sheet or Liquipedia has a winner. A
  series that is still undecided 6 h after its start stops counting as live.
- Times are shown in the viewer's time zone. The day labels are
  Today / Tomorrow / weekday.
- Unknown teams show as "TBD". A series with no time shows "Time TBA"
  and never gets a countdown.
- **Code:** one `timer.js` (~120 lines) with a single pure function,
  `timerState(schedule, now)`, unit-tested on fixed dates (the live
  window, the last 3 days, the 7-day cut-off, the champion window).

## 3. The three numbers (Heroes page)

They already come out of `tierstats.js` → `finishRow()` as `pickShare`,
`adjWin` and `banShare`. Keep the maths and delete the rest of that file.

- **Pick %**: the share of team-maps where the hero is listed.
- **Adj. Win %**: the win rate pulled toward 50% when the sample is small,
  and weighted by how strong the opponent was. On the page it reads:
  "Win rate, adjusted for opponent strength and sample size". That one
  line goes under the table; nowhere else.
- **Ban %**: the share of maps where the hero was banned.
- **Columns:** hero (picture + name), role icon, Pick %, Adj. Win %, Ban %,
  Maps. Sortable. The default sort is Pick %. Below 5 maps the row is
  greyed out, with no label.
- **Defaults:** the current event, or the last 30 days if nothing is
  running. All regions, all maps.

## 4. Cut list (delete, don't hide)

**Public pages:** `meta.html`, `stats.html`, `tiers.html`, `teams.html`,
`team.html`, `versus.html`, `draft.html`, `hero.html`, `map.html`,
`game.html`, `games.html`, `series.html` (folded into Matches),
`how-it-works.html`, `guide.html`, `styleguide.html`, `404.html` legacy map
(it becomes a plain "not found → Matches" page).

**Features:** tiers S–D, the power ranking, Elo shown on screen, bracket
and event weights on screen, the draft helper, versus, "Who wins?" picks,
follow stars, `.ics` export, the season timeline lanes, the brackets tab,
comp moments and swaps, "against other comps", hovercards, site search,
smooth scrolling (`lenis`), `motion.js`, source badges, "two sources"
comparisons, the VOD timeline/evidence on public pages, and the discovered
broadcasts on public pages.

**JS:** about 19.5k lines today → **target under 2k**. Kept or new:
`core.js` (trimmed: `esc`, the icon helpers, formatting), `card.js`,
`timer.js`, `heroes.js` (the maths from `tierstats.js`), `shell.js`
(trimmed to the two-link nav). CSS: 4.9k lines → under 800.

**Data loaded by public pages:** only `external_sheet.v1.js` (+ shards),
`schedule.v1.js` and `sheet_icons.v1.js`. Drop `public_data`, `discovered`,
`broadcast_maps`, `hero_art`, `patches`, `external_summary` and
`sheet_tiers` from public pages. The weights in `sheet_tiers` move into
`heroes.js`'s data or a tiny `weights.v1.js`.

**Docs:** `HANDOFF.md` (239 KB) and the 25 docs in `docs/` collapse to one
README: what the site is, how the sync runs, how to run it locally.

**The VOD/CV pipeline** (`detect.py`, calibration, review, labelling and
the related workflows) is frozen: off the site, out of CI's public gates,
and kept in the repo only if you still want it. If not, delete it.

## 5. Order of work (each step ships on its own)

1. **Icons from the sheet:** done in this branch (`sheet_sync.py icons`,
   sheet-sync workflow, `core.js` prefers them).
2. **`timer.js` + tests:** put the strip on the current Matches page
   first, and delete `matchday.js`'s World Finals tab.
3. **`card.js`:** add player names and Player of the Match to the export,
   then render the Matches page as sheet cards.
4. **Heroes page:** `heroes.js` + `heroes.html` from `finishRow()`.
5. **Nav to 2 links, and delete** every page and file on the cut list in
   one commit. `404.html` sends old URLs to Matches or Heroes.
6. **Trim CSS and core**, and drop unused data files from the public build.
7. **Collapse the docs** into the README and freeze or delete the CV
   pipeline.

## Done means

- The public nav has 2 links. No page has a paragraph explaining itself.
- A Matches card shows the same thing as the sheet card it came from:
  teams, logos, maps, map pictures, heroes, bans, winner, scores.
- During an event's last days, the timer is on screen without a click.
- Pick %, Adj. Win % and Ban % for any hero take one click from home.
- Public JS is under 2k lines.
