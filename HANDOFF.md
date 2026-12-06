# OWCS Comp Tracker — Handoff (control room: no-terminal workflow)

## UPDATE (2026-12-06, latest): Heroes tabs in the range bar, Teams rosters, livelier timeline

The owner's next list, done in one pass:

- **Hero → Heroes** (nav, title, footer, Help). The view tabs (Statistics,
  Tier list, Comp tiers, Bans) sit in the range bar right of the time
  buttons: `TR.mount(..., { slot })` in `timerange.js` keeps a page's own
  control alive across repaints. The tier list, comp tiers and bans are on
  blue now (`.hs-views` is `zone--blue`). Bans: each role's list is highest
  ban rate first; "Which role gets banned" is "Bans by role", a slimmer bar.
- **Teams.** A logo opens the team's roster (`data-team-roster`,
  `P.openTeamRoster` in `extui.js` lazy-loads rosters + `rosterview.js`;
  no roster → the team page). In Power rankings the name opens the row's
  fuller view; in Every team the name opens the team page. Rows, names,
  logos and the table are bigger. The "World Finals only" toggle is gone.
  Latest maps: the two links under a card share one line (the map name
  shortens).
- **Footer**: one row, wordmark then the pages. No Admin link: admin mode
  is reached from Help only (an "Admin" line at its foot; the admin links
  there when already in admin mode).
- **Header wordmark**: a mint box, the sparrow hops and tilts on hover.
- **Meta**: "Upsets and big wins" → "Upsets". Broadcast VODs is one faint
  line with an "In progress" tag.
- **Matches**: two undecided teams keep the team | vs | team grid; the
  actions column is a fixed width so rows line up; World Finals cards share
  one height. The season timeline: stage colours, champion logos on
  finished bars, "S1" on short bars, the season so far lit to today, a
  glowing event on now and a pinging today line (both named in
  `test_meta_hub.py`'s loop list).
- **Navy on navy fixed**: headings and notes in navy panels on blue pages
  (comp boxes, Versus boxes, series team names, the bans map cards) take
  the light inks back; Comps' summary line and column heads are navy on
  the blue.

## UPDATE (2026-12-06, latest): bracket redesign, Hero view tabs, Teams polish, smooth Meta switches

The owner's list, done in one pass:

- **Comps: no Clash.** Clash maps are out of the pool for good. The Maps
  tab (`drawMaps` in `page-compbook.js`) leaves them out of the mode tiles,
  the cards, "Not played" and the comp table.
- **Matches: the player sits between the teams.** In the World Finals
  theatre, `.wf-hero__row` is team | player | team on wide screens. Chat
  goes under the player below 1600px. Under 860px the player is on top
  and the teams sit side by side under it.
- **Matches: new bracket.** `mountBrackets` in `schedule.js` was rewritten
  with `.bk-*` classes:
  - A stage row and a region row pick the event (no select).
  - The head shows the event, a progress bar and the champion.
  - Rounds are drawn as cards joined by SVG elbow lines. A result's line
    turns blue.
  - Hovering a team traces its run (`is-tr`). The legend chips lock a
    trace.
  - A click on a series opens a card with the teams, where the winner and
    loser go, "Maps & heroes", Watch and + Calendar. Esc closes it.
  - The board pans by drag or with the arrow buttons.
- **Matches: no Results tab.** Old `?view=results` links and filter links
  (stage/region/team/q) open Brackets. The team page's Matches section
  now shows the rest of its series in place ("All N →") instead of
  linking out. The Discord post links to Brackets.
- **Blue-page selects.** `.input` is now on the navy-surface restore list
  in `owcs.css`. This fixes the event select and every other select whose
  text was navy on navy.
- **Hero page: view tabs.** The view is no longer a select among the
  filters. It is a tab row on top (`#viewbar`, `renderViewbar` in
  `page-tiers.js`). Under 640px it becomes a "View" button with a
  dropdown.
- **Teams page.** The page has:
  - a head with jump pills (Power rankings, Who wins?, Latest maps, Every
    team);
  - "Who wins?" as its own section;
  - the map reel and the team table as separate sections.

  The broadcast-read team card grid and "Also on record" are admin-only.
- **Meta: smooth switches.** `P.morph(id, html)` in `core.js` updates a
  section in place rather than replacing it:
  - It keeps DOM nodes matched by `data-key`, so a hero that stays keeps
    its image.
  - Moved cards slide (FLIP) and new ones fade in.
  - The section height eases.

  `page-home.js` uses it for S tier, Most banned, the map bar, Best comp
  per map and Upsets. The entry animation of the hero cards runs only on
  the first draw. Layout, sections, order and cards are unchanged.
- **Footer.** Only "Not affiliated with Blizzard or the OWCS" remains.
- **Help.** The visits panel is gone. "Site views" (the total only, no
  regions) is the last row of the list that the Last updated button
  opens.
- **Tests.** In `tests/browser/run.mjs`, the Results scenarios were
  replaced by bracket (trace, open card, Esc) and team-page series
  scenarios. The Comps map-table, Teams directory and Help scenarios
  follow the changes above. All 60 scenarios and 60 page checks pass
  locally. Every Python suite passes, except those that import OpenCV
  (not installed in the session container).

## UPDATE (2026-12-06): every public page on blue; CI green again

- **Blue pages.** The owner asked for every page to have the blue
  background the Meta and Hero pages have. Comps, Matches, Teams, team,
  hero, map, series, Versus, Draft Lab, Meta explorer, game and 404 now
  carry `body.opens-blue`. The "Blue pages" block in `owcs.css` (after the
  `.page-head` rules) gives the see-through lists a navy panel (`.ml-list`,
  `.sx-list`, `.mp-comp`, the map chip), turns what sits straight on the
  blue navy (section heads, counts, summaries, Matches day heads, bracket
  column heads, the Comps and Meta explorer tab bars, "Show more"
  buttons), and gives navy surfaces inside those strips (`.seg`,
  `.cb-picks`, pills) their light inks back through `--nv-*` copies of the
  page tokens. `--accent-hi` is left alone there: `test_site.py` counts any
  `var(--accent-hi)` outside its allowed places as spending the accent. Everything is scoped `:not(.zone *)`: Meta and Hero are
  pixel-identical to before (full-page screenshots compared). A contrast
  sweep over every public page (text on lead blue below 4.5:1, or 3:1
  large) finds nothing, and no page has more failing text on any
  background than before. Admin and editor pages are unchanged.
- **CI.** Three test files had been failing on `main` since the time-range
  and World Finals work: `test_time_range.py` now holds the 24 hours /
  7 days / 30 days / Custom bar with Custom's suggestions;
  `test_meta_hub.py` names the World Finals TV and visit-counter loops the
  reduced-motion rule stops; `test_schedule.py` keeps testing "a World
  Finals round the sheet has no card for is kept from Liquipedia" now
  that the sheet has a Grand Final card (it hides that card during the
  test and dates the Liquipedia series on a day with no empty slot).

## UPDATE (2026-12-06): repository renamed, one-word wordmark, Hero line

- The owner renamed the repository to `cvree/StatSparrOW`; the site is now
  https://cvree.github.io/StatSparrOW/. Every live reference to the old name
  moved with it: the "Last GitHub update" link (`shell.js` GH_REPO),
  `page-label.js`, the clone command in `page-guide.js`, the bug-report link in
  the calibrate wizard, the desktop app's `publishRepo` default and update
  check, the installer's AppUrl, the Discord post link, crawler user agents,
  README and docs. Old HANDOFF entries and reports keep the old name as history.
  A Windows app already installed keeps its saved `publishRepo`; set it to
  `cvree/StatSparrOW` in the app's settings (GitHub redirects the old name
  for now).
- Wordmark: STAT SPARROW → **STATSPARROW**, no space, letter-spacing .045em →
  .01em. STAT keeps its lighter shade. `test_brand.py` follows.
- Hero page (`tiers.html`): one short line under the title, "Pick, win and
  ban rates for every hero." (owner asked for it).

## UPDATE (2026-12-06): the site becomes StatSparrOW

**Owner's request**: rename the brand to StatSparrOW, wordmark "STAT SPARROW" in the header and footer; the owner's
transparent sparrow artwork is the logo (mint body, two-point crown, navy beak, rising-arrow wing, electric-blue
visor with one mint glint, blue tail); site palette colours with stronger contrast. Not the five-slot mark, not the
blue-bodied bird from PR #124 (not merged).

**Mark** (`desktop/build_icon.py`, rewritten): the artwork traced onto a 64-unit grid as path data, colours snapped
to the tokens (mint #2EE8BD, blue #218FFE, navy #071A2D, ice #F5F9FC). A round-joined keyline round the silhouette
carries the contrast: navy on light and blue grounds, ice on navy. A SMALL drawing (32 px and down: bigger lens and
beak, no glint, thicker keyline) keeps the bird legible at 16 px. Rasters come from a numpy scanline rasterizer
(deterministic, so `--check` still compares bytes). New files: `brand/statsparrow.svg`, `-on-dark.svg`,
`-flat.svg`, `img/favicon.ico`; `favicon.svg` swaps its keyline with `prefers-color-scheme`. `mark*.svg` removed.

**Site**: `BRAND_MARK` in `app/shell.js` is the small drawing with the ice keyline, on no tile (`.brand__mark` lost
its gradient); the lockup is STAT (a shade back) SPARROW. Every page title ends "— StatSparrOW" (index:
"StatSparrOW — OWCS meta"), and every head carries application-name, apple-mobile-web-app-title, og:site_name and
the .ico link. Script-set titles follow. The Design system's brand card shows the new mark on ice, blue and navy.
The Meta page layout is unchanged; only the header and footer lockup look different.

**Kept**: repository name, Pages URL, data identifiers, storage keys, the visit-counter namespace, ICS PRODIDs, the
Windows app's name, install folder and credential vault (`OWCS Comp Tracker`), and file-header comments.

**Tests**: `pipeline/test_brand.py` rewritten (generator drift, tokens only, favicon scheme swap, .ico sizes, 16 px
parts present, header mark = generator, wordmark STAT SPARROW, titles and metadata on every page);
`test_site.py`'s title check now looks for StatSparrOW.

## UPDATE (2026-12-06, later still): Help gets a visit counter; search is off; Last GitHub update

**Owner's request**: a visit counter in Help that counts a device once per place every 6 hours; remove search for
now; drop the "est. dates" entry; call the dialog "Help"; show the last GitHub update in Last updated's details.

**Visits** (`app/shell.js`, `countVisit` / `loadVisits` / `visitsPanel`; CSS `.visits*` in `owcs.css`): counts live
in Abacus (`abacus.jasoncameron.dev`, namespace `owcscomp-tracker`, keys `visits` and `visits-<region>`). On page
load a device counts if localStorage (`owcs.visits.v1`) has no count from its time zone in the last 6 hours; the
place is the browser time zone bucketed into NA, South America, EMEA, Korea, Japan, China, Pacific, Rest of Asia,
Elsewhere (`P.visitRegion`), never an IP lookup. Help shows the total (counts up), a bar to the next round number,
and ranked region bars (yours in mint, tagged You); hovering or tapping a bar puts that region's count in the big
number. A local copy (file://, localhost, LAN) never calls the counter or GitHub, so tests and dev runs add nothing.
Keys that have never been hit answer 404 on read; that is expected until a visitor from that region arrives.

**Last GitHub update**: opening Last updated's details fetches the newest commit on `main` from the GitHub API
(cached 10 min in sessionStorage) and lists it with its time and short SHA, linked to the commit.

**Search**: the header button and the `/` shortcut are gone; `buildSearch` is kept, uncalled, for when it returns.
Browser tests: the search scenario became "search is off for now", plus a Help scenario.

## UPDATE (2026-12-06, later): Tiers becomes Hero; each role's top pick is S #1

**Owner's request**: keep the tier formula, but each role's most-picked hero is the #1 S-tier hero; rebuild the
Tiers page as a hero statistics page laid out like Overwatch's own ranked hero statistics, with the tier list as an
option. Call it Hero.

**Tier rule** (`app/tierstats.js`): `grade(rows, W, minPicks, { topPickS: true })`, which `heroTiers` passes for each
role, puts the most-picked eligible row in S and marks it `topPick`; `byStanding` sorts `topPick` first inside a tier.
Nothing else in the score, bands or order changed. Every page that reads hero tiers (Meta S tier, map view, hero
dialog, compbook) follows. Tests: `TopPickIsS` in `pipeline/test_tier_stats.py` (synthetic and real data, 1/7/30 days).

**Hero page** (`tiers.html`, file name kept so links still work; nav label "Hero", h1 "Hero"): range bar on the blue
head, then a blue section with one row of menus (Role, Map, Region, View) and the statistics table: Hero (portrait,
role icon, name), Pick rate, Win rate, Ban rate, each a number over a thin bar (pick mint, win blue, ban grey). Heroes
A–Z by default; a column head sorts high→low, again low→high (`?sort=&dir=`). Win rate is the adjusted win the tier
cards show; heroes only banned are listed with 0% pick. View menu: Statistics (default), Tier list, Comp tiers, Bans
(`?view=`; old `?tab=heroes|comps|bans` links open the matching view). Other views draw on navy below the menus.
Region moved from the range bar into the menu row on this page only. The map button strip and the Power ranking tab
are gone (the power ranking lives on Teams). Meta's "Full tier list →" now opens `?view=tiers`.

## UPDATE (2026-12-06): less text, one range bar, readable logos

**Owner's request**: cut wasted text, fix poor contrast, make the site read like the Meta page.

**Range bar** (`app/timerange.js`): `regionButtons: true` puts the regions as buttons right of the time range
(a select on phones); `TR.note(id, html)` carries "N maps" and, under 20 maps, compact "30 days / Patch" chips
(`widenHtml(true)`). On any page whose bar follows a `.page-head`, `opening()` pulls the bar up onto the blue head
(`trange--opening`, `has-bar`, `--bar-h`), so every page opens like the Meta page. Meta, Tiers and Comps use it.

**Text cut**: header tagline "every map · every comp"; "S tier right now" → "S tier"; "Hero tiers, map by map" →
"Hero tiers"; "Every number as a table" → "Comp table"; "All 33 maps, sortable by eye" → "33 maps"; tab-repeating
section heads on Comps; "adj. win" → "win"; breadcrumbs on Matches and Teams lists; "won the series", "Movement over",
POV lede, duplicate bans link. Section titles are bigger everywhere (`.sec-head h2` clamp 1.9–2.9rem, 800).
Section padding is one value (`section.band` s-7, s-6 on phones).

**Hover cards** (`app/hovercard.js` and CSS `.tip`): open after 750 ms, not within 400 ms of a scroll
(`html.tips-held`).

**Comps → Teams bug**: it showed broadcast-read VOD data (one July Nepal map) whatever the range. Now `drawTeams()` in
`page-compbook.js` builds per-team W–L, maps and top comps from the comp book for the range and region. The VOD team
and swap views (`page-stats.js` `renderTeams`, `renderSwaps`) are admin-only.

**Matches theater** (`app/owcstv.js`, `matchday.js`): always theater, no toggle, no saved prefs. The countdown is
always shown and is a button that starts the stream; chat is always beside it once the stream runs.

**Hero page map log** (`page-profiles.js`): title is "504 maps · 126–204" style, then stats: mirrors, whole map,
started swapped off, swapped in. W–L still counts swapped-in maps (as before).

**Logos** (`core.js` `P.teamMark`): each logo's tone is sampled once (cached in `localStorage owcs.logoTone.v1`);
very dark marks get a light plate, very light marks a navy plate on light surfaces. Map page team names inside the blue
head use navy-surface inks again.

**Tests**: `test_site` blue-heading check reads the base clamp; browser tiers scenario clicks a region button.
`test_meta_hub` "no perpetual animation" still fails as before.

## UPDATE (2026-12-05, latest): the site is built around electric blue

**Owner's request.** Five colours, each with one job (docs/DESIGN.md rule 0): lead blue `#218FFE` (feature
sections, focal elements, the brand), midnight navy `#071A2D` (navigation, dark cards, buttons, small text on blue),
mint `#2EE8BD` (selected states, S-tier badges, key signals), amber `#FFC47A` (`--live`: live indicators and the
Upset tag, nothing else), ice white `#F5F9FC` (the statistics canvas). Status and role colours keep their meanings.

**Rhythm.** Meta page: blue opening (range + S tier) → ice Most banned → blue Best comp per map → navy Upsets/POVs.
`.zone` / `.zone--blue|ice|navy` on `section.band` paint full-bleed behind a section (a pseudo-element; markup and
widths unchanged). `.zone--ice` swaps the navy tokens for a light set, so token-drawn components turn light inside it.
`body.opens-blue` keeps the area under the header blue. Every other page opens on blue: `.page-head` (and breadcrumbs
just above it) is a blue zone with navy inks and a large white h1; the rest stays navy. On blue: small text navy (5.4:1),
white only for large headings (3.1:1), focus ring ice, buttons navy.

**Tokens** (`:root` in owcs.css): surfaces are navy steps; `--accent` is lead blue; `--outline`/`--sel` are mint;
`--tier-s` mint, `--tier-a` light blue; `--bar` blue. Brand marks regenerated with `desktop/build_icon.py`.

**Checks.** `test_design_rules` now measures the palette and the zones' contrast; `test_meta_hub` and `test_brand`
follow the new tokens. Rendered-text audit (every visible text node against its real background) found nothing under
AA on the public pages and admin pages checked. Browser suite 58/58. The Impeccable lint's three new items are
recorded in `.impeccable/critique/ignore.md`. `test_meta_hub`'s "no perpetual animation" failure predates this.

## UPDATE (2026-12-05, night): pick-rate floor on tiers; no mirror matchups

**Pick floor** (owner): teams pick what is good, so pick rate alone now carries a hero (or comp) to the top of A.
`grade()` in `app/tierstats.js` takes score = max(the usual 50/50 pick + win score, `pick.floor` x 100 x
sqrt(pick share / top pick share in role)), with `pick.floor` 0.70 in config/tier_weights.json (S starts at 72).
Before, a 10-point-under-50% adjusted win zeroed the win half, so 24 h Junker Queen at 37% pick sat in B; now she
is #1 in A, Hazard and Zarya (rarer, winning) stay S. Nobody reaches S on pick rate alone, so the Meta page's S
tier does not change. Test: `PickFloor` in pipeline/test_tier_stats.py.

**Mirrors**: `heroTables` in `app/lab.js` skips the hero itself on the enemy side (a mirror is always even), so the
hero dialog no longer shows "Junker Queen 10–10" under Best against. Test in pipeline/test_lab.py.

## UPDATE (2026-12-05, late night): team rosters on Matches

**Click a team badge on Matches** (World Finals cards and the big Next-up badges, and every Schedule row) and a
dialog (`app/rosterview.js`, `dialog.rv`, CSS at the end of owcs.css) lists who played that event: players by role
(Tank, Damage, Support), bench players marked "Did not play", subs, then coaches and staff. Each person shows their
flag, real name (romanized, plus the local spelling) and their channels: Twitch, CHZZK, SOOP, Bilibili live, Douyu,
Huya, Kick (named pills, they stream), YouTube and X (icon only). The handle links to their Liquipedia page; the
footer links the event's Liquipedia page. A team with no roster on file for that event falls back to its latest one.

**Data**: `pipeline/liquipedia_rosters.py` reads every OWCS 2026 event page's `{{TeamParticipants}}` and every
person's `{{Infobox player}}` through the same polite client as the schedule importer, writes
`data/external/liquipedia/rosters.json` (Liquipedia's names) and `assets/data/rosters.v1.js`
(`window.OWCS_ROSTERS`: `events[eventId][teamId].roster`, `people[id]`). Team names resolve with the schedule's
alias book, then `rosterTeams` in config/liquipedia.json (`"event|name"` for one event: MSC's All Gamers is `ag-al`).
Virtus.pro's EMEA/Champions Clash line-ups are filled by Liquipedia from match data (`import=true`); the importer reads
those four rendered pages (action=parse, 30 s apart, one try) and, failing that, borrows the nearest event's players
(`near`, shown to admins only). The liquipedia workflow refreshes rosters on its twice-daily runs and rebuilds them
offline on the hourly World Finals runs. `--offline` rebuilds the site file after an alias change.

Tests: `pipeline/test_liquipedia_rosters.py` (parsers, coverage of every team in every event, committed file =
build); browser scenario "world finals: a team badge opens its event roster…". The Meta page is untouched.

## UPDATE (2026-12-05, night): TV between the teams; bracket dialog; Bronze → Champion; multi-map Tiers; nav swap

**World Finals** (`app/matchday.js`, CSS by the `.wf-hero__row` rules): the featured series is one box,
team | OWCS TV | team. The viewer's rank sits in its top-right corner (`.wf-myrank`), their pick'em runs along
the bottom (`.wf-pe` inside `.wf-hero__me`). The box is persistent (`.wf-hero.wf-stage`); `draw()` refills its
parts, so the Twitch player is never torn down. Under 980 px the TV goes on top, the teams side by side below.
Theatre does the same at any width. The off-air card drops the two logos when the teams already flank it.
Pick'em ranks: Bronze 0, Silver 50, Gold 120, Platinum 200, Diamond 300, Master 420, Grandmaster 560,
Champion 720 (`TITLES`; colours from `[data-rank]`). "Call the bracket" moved off the page into a dialog
(`dialog.wf-bkdlg`), opened by "Your champion", "N of M called" and every "Call it in your bracket".
"Watch on Twitch" left the stage CTA (the TV is right there).

**Schedule tab** (`app/schedule.js`): "On now and next" leads, the live event already open on its matches;
finished events fold into "Finished events N", newest first. Timeline bars under 19 days get short labels
(S1, CC, MSC, WF) and are at least 26 px. The event's source line and format blurb are admin-only.

**Tiers**: the map chips toggle. Several maps read as one pooled bucket (`?map=busan,ilios`;
`tierStats.compute().bucket()` takes a comma key and aggregates with `f.maps`). All maps clears the pick;
picking a map turns All maps off.

**Meta**: the S-tier card's art, shade, sheen and the #1 pink wash sit in one `.hm-hero__media` layer clipped with
clip-path, so the corners hold while the card tilts (Chrome drops overflow clipping on 3D-transformed boxes).
The #1 card's "#1" chip no longer turns pink on hover; only its border glows. Player POVs: highest level first
among uploads from the last 21 days (World Finals > international > grand finals > playoffs > stage), then newest.

**Time range**: Custom offers one "Patch" (the newest patch). `?t=prevpatch` links land on Patch.

**Team icons**: `P.teamMark("x-…")` resolves sheet-only teams by id (it fell to the crest before); extui and
`P.anyTeamPlate` go through teamMark; POV titles match team names loosely ("Risk" = Team Risk, "Gatos Guappos").
Still crests: Gen.G Esports, NRG Shock, Quick Esports (no logo file anywhere in the repo; needs an official mark
in `assets/img/teams/<id>/` per team_asset_sources.json).

**Nav**: Meta · Comps · Matches · Tiers · Teams (Comps and Matches swapped, footer too).

Tests: the bracket scenario opens the dialog and checks the flanking teams and Bronze rank. 57/57 scenarios pass;
test_site.py and test_tier_stats.py pass.

## UPDATE (2026-12-05, evening): World Finals tab made fun; Custom range suggests windows; hover hints cut

**Matches → World Finals** (`app/matchday.js`, new `app/owcstv.js`, CSS after the `.wf-` block):

* **OWCS TV** on top: Twitch's embed script (`player.twitch.tv/js/embed/v1.js`, no API key) for the
  channel the schedule names for the next series (`ow_esports` today). Its ONLINE / OFFLINE events
  switch between the player and an animated off-air screen (next series, both logos in their colours,
  countdown, "Add to calendar" .ics with a 15-minute alarm). Tunes in by itself only on https (GitHub
  Pages); on http/localhost a "Tune in" button does it, so the test server never calls Twitch. Chat,
  Theatre and TV on/off toggles are kept in `owcs.tv`. A "Live" flash plays when the channel comes on.
* **Pick'em** beside the TV: points per right call = 100 minus the model's chance for the team picked
  (rounded to 5, at least 10), kept from the moment of the pick (`owcs.picks.odds`); titles Rookie →
  Analyst (40) → Caster (100) → Coach (160) → Oracle (240); right / missed / streak; "N of M called".
* **Call the bracket**: every unplayed series; a call carries its winner and loser along winTo / loseTo
  into the next series (only for rounds the event holds once), down to "Your champion". Changing a
  call drops later calls it knocked out. "Share my picks" copies a text summary.
* Every pick button shows its points (+40, amber when an upset). Bursts in the team colour on a pick,
  gold for the Grand Final. One toast, rarely: a call that came true since the last visit (with
  confetti, once per series, `owcs.picks.seen`) or the channel going live while scrolled away.
* Played series show their score in the middle, the winner marked W and the loser dimmed.
* Cut: "Tap it again to clear", "Where the winner and loser go next is not published yet", the Elo
  title on the rank chip, the spreadsheet wording on missing odds ("No odds yet").

**Time range** (`app/timerange.js`): the bar is 24 hours · 7 days · 30 days · Custom. Custom opens a menu:
This patch, Last patch (`?t=prevpatch`, the whole patch before), 48 h, 72 h, 14, 60, 90 days, then the
two dates. The button then names the window ("90 days ▾"). The phone select lists the same. The
"(latest match day)" note is gone. Default is still 7 days.

**Hover hints**: the Meta hero cards' "Best with & against →" label is gone (owner: such corner hints are
rare, only for something surprising). Published game cards lost "View match →" (the card is the link).

Tests: two new scenarios (Custom suggestions; calling the bracket to a champion). 57/57 scenarios and
60/60 page checks pass.

## UPDATE (2026-12-05, later) — no text about how the site works; Biggest drop only for a top-8 team

The owner: remove every header, lede and note that explains the site, its sources or its method.
"No one needs to know or cares." Cut for fans (admins still see the pipeline parts):

* Help panel: the intro paragraph, the "Pro data" glossary entry, "How the data is collected →".
* Footer: the "Every OWCS map, map by map…" blurb, "How it works", the About column ("Data sources
  & credit"); the per-source refresh times are hidden for fans (kept in the DOM, `hidden`, for
  `tests/browser/live.mjs`). A small Admin link stays in the bottom row. Explore links follow the nav order.
* Page ledes and eyebrows: Matches, Comps, Tiers, Teams, team page, Versus, Meta explorer. The World
  Finals tab lost "The last event of the season" and its blurb; its footnote is now just the time zone.
* "About these numbers" on Comps and on Matches → Results (coverage table, credits, provenance).
* `tierUI.sourceBadge()` ("ⓘ Pro data · N maps") returns nothing; `P.extProvenanceLine()` only
  speaks when the latest sync failed.
* Comps: the broadcast-read (VOD) sections are admins-only (`const VOD = P.isAdmin()` in
  page-stats.js); the comp book's "Every line-up the community spreadsheet records…" line and the
  heroes-tab method sentence are gone.
* Tiers: the "How it's scored" tab, the power-tab Elo paragraph, the sample line under the range bar;
  "See the numbers", "Rarely picked (N heroes)".
* Teams: "Names the broadcast printed that are not confirmed" is admins-only; the spreadsheet lane is
  "Latest maps" with no explainer; the rankings intro and the "Teams that played in the last 75 days"
  note are gone. Team page: "Season record" (was "In the community spreadsheet"), no provenance line,
  no sheet-convention notes. Hero page: no pairs explainer, no art disclaimer, the VOD-timed card is
  admins-only, "Season totals" (was "Two sources, two measures"). Map-log subtitles removed.
* Search palette: no "How it works" entry. how-it-works.html itself still exists by URL.

**Biggest drop** on the power rankings shows only when the team was in the top 8 of active teams,
now or at the start of the window (`rankings.js`). Today: All Gamers, #8 thirty days ago, now #15.
Biggest climber is unchanged.

Tests updated to match: `pipeline/test_comp_book.py`, `tests/browser/run.mjs` (Comps tab, Tiers tabs,
Teams unconfirmed section). 55/55 browser scenarios pass.

## UPDATE (2026-12-05) — pick rate orders each tier; heroes open in a dialog on Meta; nav order

**Order inside a tier.** The tier score (config/tier_weights.json) still decides which tier a hero or
comp lands in. Inside the tier, the #1, #2… now follow `order = 100 x (0.8 x pick share / highest pick
share in view + 0.2 x win part)` (`standing()` / `byStanding()` in `tierstats.js`, knob
`order.pickWeight`). Used by the Tiers page, the Meta page's S-tier cards and "Also strong", the map
cards and map dialog, and the Comps page hero table. The owner asked for pick rate to count for far more
(2026-12-05): before, a 10% Zarya ranked above a 20% Hazard and a 4% Pharah above a 29% Tracer.
Test: `pipeline/test_tier_stats.py` `Standing`.

**Hero dialog on Meta.** Clicking a hero card or an "Also strong" row on the Meta page opens
`app/heroview.js` over the page (`#hero=<id>` in the URL, Back or Esc closes it), never a new screen.
It shows tier, pick, adj. win and ban for the window and region on screen, then "Best with" up front,
then "Played most with", "Hardest against" and "Best against" (the hero page's `lab.heroTables`).
Tapping a hero inside switches the dialog to that hero. Ctrl/Cmd-click still opens hero.html in a new
tab. index.html now loads `lab.js` and `heroview.js`. The card's hover label reads "Best with & against →".

**Nav.** Meta · Matches · Comps · Tiers · Teams (Teams moved to the far right).

## UPDATE (2026-12-04, evening) — player POVs from ObsSojourn; series dialog flashed twice

**VODs → player POVs.** The home page's VOD section now shows ObsSojourn's newest OWCS uploads (one video
per player per series), grouped by series, newest first, four series at a time; each tile opens that
player's POV on YouTube. Data: `assets/data/pov_vods.v1.js`, written by `pipeline/pov_feed.py` from the
channel's public RSS feed (channel `UCWcMwj6iZCuQ8Klgd42P2Dg`, no API key) and refreshed every 3 h by
`.github/workflows/pov-feed.yml`. Titles parse as `[ Player ] Tagline | Team A vs Team B | Event`; only
OWCS events are shown (the channel also posts collegiate games). The tracker's own map-by-map broadcast
index is folded into a `<details>` under it and is drawn only when opened (or when the URL carries one
of its filters).

**Double flash.** The series dialog morphed in with a View Transition while its CSS fade was switched
off by `html.sv-vt`; removing that class at the end of the morph started the fade from opacity 0, so
every open showed the dialog, blanked it, and faded it in again. The morph is gone; the dialog fades
up once. Browser check: "home: the series dialog fades in once" (runs with motion on; it fails on the
old code).

## UPDATE (2026-12-04, later) — plain scrolling, nothing added

The owner asked for a normal scrolling site with no scroll effects. Removed: the hover pause while
scrolling (`html.is-scrolling`), the scroll-progress hairline, reveal-on-scroll (`.rv` rise-in; the
class is now inert and `P.observeReveals` a no-op), the back-to-top button, the nav's "same tab
scrolls to top" interception, smooth anchor/`scrollIntoView`/carousel scrolling, CSS
`scroll-behavior: smooth`, and the map reel's custom wheel handling. `motion.js` now only holds
`countUp`. Kept: modals still lock the page behind them (`html:has(dialog:modal)` etc.) and the
dialog positioning fix from the entry below.

## UPDATE (2026-12-04) — native scrolling, modals lock the page, more map cards

**Scrolling felt laggy and juddery.** Two causes, measured with a Chromium trace while wheel-scrolling
the home page: (1) Lenis moved the page from a main-thread rAF loop, so any busy frame stuttered and its
easing lagged the wheel; (2) with the pointer resting on content, `:hover` flipped on every card passing
under it, which repainted the whole document on ~every frame (311 paints in one gesture). Lenis is gone
(`assets/vendor/lenis.min.js` and every `<script>` for it); `motion.js` keeps `OWCSMotion.lenis = null`
so old callers fall back to native scrolling, glides in-page anchors with `scrollIntoView`, and sets
`html.is-scrolling` while the wheel moves the page (not on scrolls made by code, so a click right after `scrollIntoView` still lands), which turns pointer events off on the page body (`owcs.css`).
The progress hairline animates `transform` rather than `width`. Dropped-frame time per gesture fell
from ~620 ms to ~70–150 ms, paints from 311 to ~75.

**The series dialog let the page scroll behind it, and opened over the top of the page.** Lenis
scrolled with `scrollTo()`, which `overflow: hidden` does not stop. Separately, `body > * { position:
relative }` matched the `<dialog>`; the top layer turns that into absolute at the top of the document,
so `showModal()` focused it there and the page scrolled to 0. Now `body > :not(dialog)`, the sideways
overflow guard lives on `html` (on body it switched the viewport's scroller when html was locked), and
one rule locks the page for any modal: `html:has(dialog:modal)`, `.palette-open`, `.lightbox-open`,
`.mrv-open`.

**Home map cards.** Instead of a fixed 8, the default shows the most-played maps covering 97% of the
window's games, at least 12, rounded up to fill the row (7 days: all 10; 30 days: 16 of 20).

## UPDATE (2026-11-17) — map catalog complete: 33 maps, every one with a mode

**Symptom.** Neon Junction (Season 3, Jun 2026) sat in `game_maps` as mode `Unknown`, so its 93
sheet maps had no mode and fell out of every per-mode view. Watchpoint: Gibraltar, Rialto, Numbani,
Hollywood and Watchpoint: Grímsvötn (Season 5, Oct 2026) lived only in `aliases.json` → `extraMaps`, not in
`mapsCatalog`.

**Fix.** `data/owcs.sqlite` `game_maps` and `pipeline/sample_data.json` now hold all 33 maps
(Neon Junction = Hybrid). `faceit_parser.MAP_MODES` and `obssojourn_source.NAME_TO_ID` know the
same set, with "Watchpoint: Grímsvötn" spellings. Exports regenerated (`export_data.py --public`,
`sheet_sync.py rebuild`): all 2,267 sheet maps resolve to a catalog map with a mode. `extraMaps`
is now redundant (sync skips ids already in the catalog) but kept for its aliases. When a new
season map ships: add it to `game_maps` + `sample_data.json` with its mode, then rebuild.

**Also brought onto main** (both were stranded on branches):
* `claude/admiring-einstein-w5gm9p` (Nov 11) — merged: each series counted once (2,262 sheet maps,
  was 2,267 with 5 double listings), WHO Gaming / Whibo Gaming folded into Weibo Gaming, Matches /
  Teams / footer copy and overflow fixes, the Chrome verification gate (`tests/browser`,
  `docs/BROWSER-TESTS.md`).
* `claude/great-einstein-l7owef` (Nov 7, before main's history restart) — ported by hand: **Sombra
  is Support** since the Season 5 rework (2026-10-06), old role kept under `pastRoles` in
  `sample_data.json`; `pipeline/hero_roles.py` lets the detector's role lock, the comp solver and
  the sheet importer accept a reworked hero in every role it has held (sheet: 53 Damage before the
  rework, 190 Support after). `init_db` seeds heroes/maps with an upsert, because INSERT OR REPLACE
  deletes the row first and cascades through foreign keys. Hero aliases for Jetpack Cat and D.Mon.

## UPDATE (2026-11-12, twenty-fifth pass) — the sync can no longer be stopped by the season, and it tells you

**Symptom.** Results stuck at the Nov 11 import. Every sheet-sync after it failed `test_schedule.py`:
it required Asia Stage 3's unplayed slots to have no date; the stage began and Liquipedia gave them days.
Same class as Nov 6-10 (Korea's playoffs being played).

**Fix, for the class.** In a data workflow (`OWCS_DATA_RUN=1`, set by `sheet-sync.yml` and
`liquipedia.yml`) the code is what CI passed and only the season changed. `test_schedule.py` now has
`fact()` (a check on what a named live event looks like) and `season_dependent()` (the join tests, whose
fixture is the live import): in a data run they print WARN and the import is published; integrity checks
(`check`) still stop it. CI and local runs fail on all of them as before. When you write a check that
names an event, a date or a team in the live export, use `fact`.

**Alerts** (`.github/scripts/sync-alert.sh`): a failed sheet-sync or liquipedia run on `main` opens the
issue "Spreadsheet sync is failing" / "Liquipedia schedule refresh is failing" (GitHub emails the owner),
comments on it while it lasts, and closes it on the next green run. Published-with-warnings opens
"Spreadsheet sync: checks out of date with the live season". `match-finder.yml` starts sheet-sync when
none has started on `main` for 8 h (GitHub drops scheduled runs).

**Discord** (`pipeline/discord_notify.py`, `test_discord_notify.py`): with the repository secret
`DISCORD_WEBHOOK_URL` set, each published import posts the new series and the meta since the newest
patch (top picks per role, risers/fallers vs the patch before, most banned); alerts go to the same
channel, or to `DISCORD_ALERT_WEBHOOK_URL` if set. No secret: nothing is sent. `--dry-run` prints it.

## UPDATE (2026-11-05, twenty-fourth pass) — played series dated by Liquipedia

**Symptom.** Recent big matches were missing from the 24/48/72-hour and 14-day views even though
they were imported. Every played series was in the data; their **dates** were wrong:
* Pacific Stage 3 (Day 1, Nov 4) had **no date** (no published days in `sheet_schedule.json`), so it
  fell out of every window;
* China Stage 3's Nov 1 cards carry a copied label ("Week 4 | Day 2") and were dated **Oct 25**;
* Korea Stage 1 weeks 2–4 were estimated a week early.

**Cause.** `liquipedia_schedule.py` cannot read a "finished" flag (it is `false` on all 622 rows), and
`merge_liquipedia` only joined a Liquipedia match onto a *played* sheet series when it was finished. So
Liquipedia's exact days never reached played series, and the Tiers/Home export never read Liquipedia.

**Fix.** `pipeline/external_sheet/lp_dates.py`: a played series takes Liquipedia's day when event, pair
(alias book, card codes like "jdg", or a unique name match within the event) and **score** agree; a
Liquipedia score counts as played when decisive for its Bo (no Bo given: a winner with ≥2 maps).
Used by `tiers.py` (`dc: "liquipedia"`) and `schedule_build.py` (`dateFrom: "liquipedia"`, plus
streams/wiki) — 538 of 582 series, the two exports agree on every date. `liquipedia.yml` now runs
`sheet_sync.py rebuild` + `check` and commits `sheet_tiers.v1.js`; `sheet-sync.yml` rebuilds tiers
after its rebase. Tests: `test_schedule.py` → "played series take Liquipedia's day".

**Also.** GitHub dropped the 13:41 and 18:41 UTC scheduled sheet-sync runs on Nov 5, leaving Pacific
Day 2 out for ~12 h; it was dispatched by hand. If the site looks behind, dispatch `sheet-sync`.

## UPDATE (2026-11-04, twenty-third pass) — Matches: upcoming, schedule, brackets

`series.html` (Matches) is now four tabs (`?view=`): **Upcoming · Schedule · Brackets · Results**.

**Data: `assets/data/schedule.v1.js`** (`pipeline/schedule_build.py`, `--check` in CI). Every event,
every series played or still to play, every bracket and standings table. Inputs, joined only there:
* played series: `external_series.v1.js`;
* **scheduled series: the spreadsheet's own unplayed cards** (read from the committed raw layer). The
  importer counted and dropped them; they carry the round, Bo format and order of every future series
  (Korea S3 playoffs ×6, China S3 playoffs ×6, Pacific S3 ×19, Asia S3 ×18), teams TBD until filled in;
* days: `config/external/sheet_schedule.json`, refined by **`config/schedule.json`** (`phaseDates`:
  Korea playoffs Nov 6–8, China Nov 7–8; `window`; `extraEvents`: World Finals Dec 2–6, Guangzhou;
  `matches`: hand overrides by stage + label for a start time, teams or a stream);
* **Liquipedia** (`pipeline/liquipedia_schedule.py` → `data/external/liquipedia/matches.json`): start
  times with time zones, teams of TBD slots, streams. Liquipedia is blocked from the dev container, so
  it runs on a GitHub runner: **`liquipedia.yml`** twice daily + dispatch (`dry_run` prints what it
  reads). It keeps the API terms (UA, gzip, ≥2.5 s between requests, `prop=revisions` not `parse`).
  **Not yet run against the live wiki** — the parser is tested on a synthetic Match2 page
  (`pipeline/fixtures/liquipedia/`). First thing to do: dispatch it with `dry_run` and read the log;
  page titles that map to no event are listed, add a rule in `config/liquipedia.json` if one is missed.

Every date carries `dateFrom` (official · liquipedia · liquipedia-day · published-day · estimate); the
page shows a time only for the first two, "TBA" otherwise, and "Dates TBA" for Pacific/Asia S3, whose
days are not published. A past slot with no result reads "Awaiting result".

**Page: `assets/js/app/schedule.js`.** Upcoming: next-up spotlight (event, days, countdown once a time
exists, final league standings while slots are TBD), event cards, day-by-day agenda in the viewer's
time zone, awaiting results, undated series per event, latest results. Follow teams (☆, localStorage
`owcs.follow`) + "Only teams I follow"; region filter; .ics per series / event / everything ahead.
Schedule: season timeline per region with a Today line, events by month (status, champion,
expandable match days). Brackets: event picker + quick chips, phase switcher, brackets drawn so each
winner sits beside the series it advanced to, standings (W–L, maps, diff), hover a team to trace it.
Old `?stage=/?team=` links open Results as before. No accent spent (live = red, finished = emerald).

Tests: `pipeline/test_schedule.py` (round naming, the real export, the Liquipedia parser and merge,
reproducibility). sheet-sync rebuilds the schedule with each import.

## UPDATE (2026-11-03, twenty-second pass) — one brand mark

Four unrelated marks (header "CT" text tile, lime target favicon, violet/cyan bar
desktop icon, a dead gold hexagon in appliance.css) are now one: **five portrait
slots on a pentagon, ink on a lime tile**, the 1-2-2 comp. `desktop/build_icon.py`
draws it and writes every surface (favicon, `assets/img/brand/*`, the home-screen
icon, `owcs.ico`, `owcs.png`); `--check` and `pipeline/test_brand.py` fail on drift.
Header and footer use the lockup (mark + OWCS in `--tx-2` + COMP TRACKER in Saira
caps); the control room matches. Every page links the favicon and the apple-touch
icon. Reasoning and construction: `docs/BRAND.md`; styleguide section 00.

## UPDATE (2026-11-03, twenty-first pass) — recent windows only, region beside the dates, fresh sheet

**Time range.** No "Season" button and no stage presets anywhere (bar, phone menu, widen
buttons). The bar's dropdown is now "Custom…": Last 24 / 48 / 72 hours, Last 60 days, Pick
dates…. Dates are per day, so 24 h = the newest match day in view (region-scoped), 48 h = two
days, 72 h = three. Old `?t=season`, `?t=stage:…`, `?range=season`, `?w=season` and comps'
`?cs=` links open the default 14 days. `pipeline/test_time_range.py` holds all of it.

**Region in the bar.** `P.timeRange.mount(host, { regions, onRegion })` puts a region menu in
the pinned bar. Hero tiers uses it: region sits beside the dates and stays in reach down the
whole tier list; the filter card below keeps Role only. Phone: region + range side by side.

**Spreadsheet.** Merged the 2026-11-03 18:00 UTC import (workbook `ebad45a7280a`): 2,108 maps
(+10: NA and EMEA Stage 3 playoffs). Every match from the last month is imported and dated
(newest Nov 1). Still not in it, because nothing was played yet: Korea and China Stage 3
playoffs (6 cards each, scheduled), Pacific and Asia Stage 3 (all cards scheduled), World Finals
(tab not filled in). One listing is unmapped: picture `4451f92648` at `EMEA - Stage 3!AG472`
(Quartz's swap on Grímsvötn, TM vs PEPS upper final), not named by the Hero Index. Look at the
picture in the sync artifact and add it to `config/external/aliases.json` → `pictures`.

## UPDATE (2026-11-03, twentieth pass) — every hero has a picture; the site explains itself

**Art.** D.Mon and Doctrine were the only heroes without official art, and they are the
most-picked tank and support, so a blank "D" sat in nearly every comp. `hero-art.yml` (push /
weekly / dispatch) runs `build_hero_official_assets.py --missing` on a GitHub runner, which can
reach overwatch.blizzard.com when the dev container cannot. First run fetched `960_Dmon.png` and
`960_Doctrine.png` from the heroes' own pages: **54/54 heroes now have art.** The fetcher also
reads a new hero's slug off Blizzard's hero index and logs the page's image names when nothing
matches, so a codename can be added by hand.

**Fallback tile.** If art is ever missing again, the monogram is the same size as the picture it
replaces (it used to collapse to a sliver in comp strips) and uses two letters (DM, DO, DV).

**Draft parked (2026-11-03).** Draft is off the nav, search, footer, home welcome card, team,
hero and Versus pages. `draft.html` still works by URL; `test_site.py` now fails if a public page
links to it, so bringing it back is a deliberate change.

**Tier list.** Each tier on `tiers.html` is a band with a big letter and a name (Meta-defining,
Strong, Solid, Situational, Avoid for now). Heroes are picture cards ordered best first, and
everything steps down from S to D: letter size, glow, card size, art (S/A only), saturation
(D greyed). The full numbers table sits in "See the numbers" under each tier. `--tier-a` moved
from pale mint to sky blue so S and A no longer read as the same green.

**Usability.**
* Header: **Help** button (or `?`) opens "How to read this site": what each page is for, a
  glossary of every stat (pick, adj. win, value, tiers, bans, trends, upsets, est. dates), and
  the shortcuts. `P.term(key, text)` makes any jargon word open its definition.
* Nav items carry a one-line description (tooltip on desktop, shown in the phone menu).
* Home: first-visit welcome card with three ways in (dismissed per browser), a "Jump to" bar, a
  plain-language key above the S tier, bans shortened to top 5 (expandable), maps shortened to the
  8 most played with search + mode filter and "Show all".
* Back-to-top button on every page; the range select reads "Stage or dates…" instead of "More…".
* New colours stay neutral: the lime accent is reserved (`test_site.py` enforces it).

## UPDATE (2026-11-02, nineteenth pass) — the home page is a meta snapshot

Built for a GM/Champion FACEIT player, desktop first. `index.html` now opens with:
S tier right now (per role, recent window, ▲/▼ trends), Most banned (ban rate,
usual ban per role, ban pairs; each team bans one hero per map, never the same role),
Every map (most-run comp with hover details, "Winning most", S tier, usual
bans), Comps that made noise (biggest wins, UPSET accent). The VOD feed is
below. `tiers.html` gained a Bans tab, hover cards on comps, and a one-badge
source line. Details: `docs/TIERS.md`. Tests: `pipeline/test_tier_stats.py`.

## UPDATE (2026-11-02, eighteenth pass) — hero tiers, map by map, by date

**What landed.** `tiers.html` (public, under Comps): S–D hero and comp tiers per
map from the community spreadsheet, for any viewing date + range, region and
role, plus the team power ranking. Contract and formulas: `docs/TIERS.md`.

* A win's **value** = event weight × bracket weight × (result − expected), with
  `expected` from both teams' power just before the map. Power = Elo seeded by
  region tier + current-stage standings bonus. Adjusted win = 50% + value
  shrunk toward 50% on small samples. All knobs: `config/tier_weights.json`.
* **Dates are estimated.** The sheet has none; `config/external/sheet_schedule.json`
  maps region/stage/week/day to a date (sources per stage; Pacific Stage 2 and
  the Pre-Season Bootcamp are guesses). Only `sheet_tiers.v1.js` carries them.
* `pipeline/external_sheet/tiers.py` writes `assets/data/sheet_tiers.v1.js` as
  part of every sheet export (`sheet_sync.py check` gates it); every workflow
  that stages the external exports now stages it too.
* Tests: `pipeline/test_tier_stats.py`.

**Next.** Confirm the estimated stage dates (Liquipedia was not reachable from
the build environment) and tune the weights once people have used the page.

## UPDATE (2026-10-31, seventeenth pass, follow-up) — the real workbook is over 50 MB

The first real `sheet-sync` run (2026-10-31 18:39 UTC) downloaded the sheet
fine but refused it at the 50 MB cap. Fixed for large workbooks:

* cap raised to 300 MB, timeout 300 s, workflow budget 45 min;
* xlsx read in openpyxl's streaming mode (memory flat); merged ranges,
  hyperlinks and hidden state read from the sheet XML directly. Output is
  byte-identical to the old reader (tested);
* raw layer = `raw/index.json` + one deterministic gzip per tab;
  `normalized.json.gz`; public export = compact one-line-per-map summary,
  plus 256 detail shards (`assets/data/external_sheet/detail-xx.js`)
  that `map.html` loads for one map;
* every committed file is size-checked (95 MB) before anything is
  written. Too big means the sync fails at stage `store` and keeps the last
  good data;
* the inventory's "Workbook package" line says what makes the file large
  (embedded media versus big tabs);
* normaliser lookups are indexed per map (a 100k-row stress test went from
  310 s to about 90 s).

## UPDATE (2026-10-31, seventeenth pass) — the community spreadsheet, as a labelled second source

**What landed.** The public community OWCS Google Sheet
(`1OaU5O7lVDZbked5FZAvgfR9MnJIdGhTdnIdu4DsL9PQ`) is imported as a separate
external layer, and VOD data gained real time weighting. Contract, diagram,
runbook and limits: `docs/EXTERNAL-SHEET.md`.

* `pipeline/time_weighting.py` → `public_data.v1.js` `timeWeighting`:
  player-seconds inside round windows only, unknown time reported and
  excluded from shares, coverage, line-up durations, archetypes. Nepal:
  631 live s, 99.8% coverage, 10 unknown player-seconds, QAD Juno 410 s /
  Lúcio 221 s.
* `pipeline/external_sheet/` + `pipeline/sheet_sync.py`: header-driven
  import of every tab (raw cell layer committed), alias layer
  (`config/external/aliases.json`), layout config
  (`config/external/gsheet_layout.json`), normalised External* records
  with field provenance, conservative reconciliation, snapshot manifest,
  failure reports that keep the last good import.
* Pages: `map.html`, `meta.html` (public, reached from Maps/Comps — nav
  unchanged), team scouting report, `sheet-sync.html` (admin rail),
  methodology + credit at `how-it-works.html#sources`.
* Automation: `sheet-sync.yml` every 6 h → gates green → commits to `main`
  and redeploys Pages (repo variable `SHEET_SYNC_REVIEW=true` restores the
  review PR on `auto/sheet-sync`). `ci.yml` runs `sheet_sync.py check`.
  `export_data.py --public` refreshes the external export (reconciliation
  depends on published VOD maps); the five workflows that run it now stage
  `assets/data/external_sheet.v1.js` too.
* Tests: `test_external_sheet.py` (45, socket-guarded offline),
  `test_time_weighting.py`, `test_meta_stats_js.py` (Node parity with the
  Python numbers); `render_check.js` covers the three new pages.

**State right now: never synced.** This pass ran in an environment whose
network policy blocked docs.google.com, so the committed
`external_sheet.v1.js` is the honest `never-synced` state and every page
says so. **Next step:** run the `sheet-sync` workflow (Actions → sheet-sync
→ Run workflow) or `python3 pipeline/sheet_sync.py sync` from a machine that
can reach Google; review the PR's inventory. If the real layout is not
recognised the run fails with the headers it saw — add them to
`gsheet_layout.json` and re-run. Then work the review queue on
`sheet-sync.html` and set `maintainer` in `gsheet_source.json` once
confirmed.

## UPDATE (2026-10-30, sixteenth pass) — find the maps, name them

* **Where the maps are, without the download.** `live_ingest.py` +
  `live-probe.yml` sampled all 11.4 h of Midseason Day 1 (Twitch 2831815423)
  remotely at 30 s and found **20 map windows**.
* **Who played which map.** `live_identity.py` reads the HUD strip (map,
  GAME N, both team names) from those same frames. On the probe's 80 frames,
  19/20 windows were fully named and all correct; unknown teams keep the
  printed name with `known: false`. Zones: `identity_zones` +
  `map_aliases` in `layouts/owcs_8c105lnzlam.json`.
* **Templates.** Two Symmetra portraits named `tracer.a/.b` were retired;
  the forge now refuses look-alike sets and never loses a batch (see below).
  The re-forge of both labelled batches still refuses to promote: (a) the
  verdict rule fails a hero on ONE wrong read in any number of trials
  (Tracer 112/130 right, 1 wrong → FAILED), and (b) ~20% of crops of
  heroes with no template (Sojourn, Vendetta, Emre, Freja) read as
  Ramattra at every bar on the grid. (a) is a policy choice for the owner;
  (b) shrinks as those heroes are named and validated.
* **Next, in order:** run `ingest_map --remote-url` per identified window
  (comps per map); attach each map to a match by teams + date (new teams
  need one confirmation); publish through the existing export + auto-merge.

## CURRENT STATUS (authoritative — 2026-10-29, fifteenth pass) — teach it heroes, show the story

> Read `docs/ROADMAP-TO-READY.md` first: the audit this pass started from,
> and the ordered path to a site that fills itself. Everything below the
> next section is still true; this pass added to it.

### Where it actually stood

Two months of green workflows had produced no match data: `autopilot` ran
~225 times in report mode, the published export was dated 2026-08-26, and
it held one map. The ceiling was not a gate but **hero template coverage**:
the layout that matches the live Twitch broadcast (`owcs_8c105lnzlam`, score
1.000) could validate **0** heroes, and the best package (`owcs_jksix_qwc`)
failed its own leave-one-out safety test at 4.64% against a 2% ceiling.

### What this pass built

**1. The labelling loop — the unblocker** (`pipeline/label_batch.py`,
`pipeline/label_forge.py`, `label.html`, `assets/js/app/page-label.js`,
`.github/workflows/label-harvest.yml`, `.github/workflows/label-forge.yml`).

* `label_batch` cuts every hero portrait from every gameplay frame, groups
  them by correlation across all ten slots, and links a card to the bigger
  card whose stint it sits inside in its own slot (a grey/ult portrait of
  the same hero). Measured on the 3,070 committed Nepal crops: **18 cards
  at 99.3% purity; 6/6 timeline links correct.** Official art (0/18) and
  other packages' templates (0/9) were measured as suggestions and are
  NOT offered.
* `label.html` is the card wall: role-sorted hero picker, one-click accept
  of a timeline link, a live line-up preview that checks 1 tank / 2 damage /
  2 support, and a **"Commit on GitHub"** link that opens GitHub's new-file
  page with `labelling/<batch>/labels.json` filled in. No key, no server.
* `label_forge` turns names into an evidence manifest (`labelSource:
  "human-cluster"`) and hands it to the EXISTING forge unchanged: build
  slice → quality gate → dead zone → held-out validation → leave-one-out →
  promote only `VALIDATED`. On Nepal, card names gave **8/8 heroes
  VALIDATED, 100% on 789 held-out crops, 0.00% leave-one-out** (the
  production package from the same broadcast: 4.64%).
* `label-harvest.yml` runs on a free runner against Twitch: picks the
  longest still-listed original that names OWCS, finds live play with the
  calibration ladder, samples ±180 s around each gameplay frame, commits
  the cards, keeps member crops as a 90-day artifact. `label-forge.yml`
  fires when a `labels.json` is committed. After a promotion it recuts the
  site's hero portraits from the live crops (a promotion moves old crops to
  `_superseded/`) and re-exports the public data when they changed.
  Every run (push, daily, or dispatch with no batch) forges each batch whose
  labels this forge version has not promoted as they stand
  (`label_forge.py --stale`), so a run replaced in the queue loses nothing.
* **Two templates were another hero.** The hand-made 8c105 starter set
  carried two Symmetra portraits as `tracer.a/.b` (0.91 against Sym, 0.55
  against Tracer), so leave-one-out read 86% of Symmetra crops as Tracer and
  the safe forge refused every promotion. They are in `_superseded/` as
  `tracer.*.legacy-is-sym.png`. The forge now refuses any set holding a
  template that matches another hero ≥0.80 and ≥0.15 above its own
  (`suspect_templates`), and CI checks every committed set. No published
  comp came from them (the only Tracer reads in the DB are sample rows).
* Proven on real footage, on a free runner, against **OWCS 2026 Midseason
  Championship Day 1** (Twitch 2831815423, 11.4 h). Run 1 worked end to end
  but found only 5 cards — the ladder's dozen isolated gameplay frames formed
  no window. Fixed with `windows_around`. Run 2: **11 gameplay windows, 396
  frames (4.6 GB) in 9 min, 190 gameplay frames → 1,900 portraits → 46
  cards, 26 linked by the timeline** — real, recognisable portraits (Kiriko,
  Lúcio, Jetcat, Tracer, …), committed as `labelling/2831815423-owcs_8c105lnzlam`
  with its member crops in that run's artifact (90 days).

**Committed batches waiting for a person:**
* `2831815423-owcs_8c105lnzlam` — 46 cards from the Midseason Championship
  on Twitch. **Name this one first**: it is the package that matches the
  live broadcast, and today it validates 0 heroes. Its member crops live in
  label-harvest run 40936340554's artifact until ~2027-01-27.
* `nepal-qad-twis` — 18 cards; naming them replaces the failing
  `owcs_jksix_qwc` set with one that passes leave-one-out.

**2. The map story** (`assets/js/app/mapstory.js`) on `game.html` and the
dashboard: ten role-coloured lanes against one clock, rounds banded, swap
markers that open their frames, both line-ups at the playhead in large
portraits, drag / arrow keys / **Play** (14 s replay), rejected swaps one
toggle away, and "what each team ran" (sub-30 s stint edges counted as
brief changes, not listed). Built only from recorded stints.

**3. The broadcast calendar** (`assets/js/app/archive.js`) on `games.html`:
every dated official broadcast 2024–2026 as a day grid (indigo = found,
gold = published), each day linked to its broadcast.

**4. Fixes:** YouTube Data API was sent Twitch ids (all 74 Twitch rows
stayed dateless); the unattended queue headed with a deleted Twitch VOD;
the queue now prefers named OWCS originals; dashboard copy claimed a review
gate that publish-then-audit removed; `.ch--stack` unstyled; 25 screenshots
from an unrelated project were being served from the root; CI now runs
weekly (bot pushes never trigger it).

### What a person needs to do next

1. **Name the cards** at `label.html` (start with `nepal-qad-twis`), then
   press *Commit on GitHub*. The forge does the rest.
2. Merge this branch. (The temporary `push:` trigger used for the two
   proving runs has already been removed from `label-harvest.yml`; after
   the merge it runs on demand from the Actions tab.)
3. Push a `v0.1.0` tag so `windows-app.yml` publishes the installer the
   README links to.
4. When `owcs_8c105lnzlam` has ~25 validated heroes, dispatch `autopilot`
   with `mode=process` on one broadcast, audit it on `review.html`, then
   make `process` the scheduled default.

### Test status

109 suites (new: `test_label_batch.py`, 25 checks — 109/109 green after the encoding fix below), `render_check.js` over
14 pages, `test_meta_hub.py`, `check_packaging.py`, and the CI gates
(`export --check`, `self-fill --check`, `label_batch --index --check`) all
green.

---


## Fourteenth pass (2026-08-15) — the site fills itself

> Additive to every pass below. This one touched **no** detector, no
> database schema, no publishing gate and no review flow. It closed the gap
> between "the data updates itself" and "the site updates itself".

### The problem, in one paragraph

`match-finder` has been running unattended every six hours for weeks and
committing `assets/data/matchfinder.v1.json` — 92 candidates, **63 scored
as likely OWCS broadcasts**. Nothing on the published site read that file.
The only consumer was the operator's own localhost portal
(`serve.py /api/matchfinder`). So the live site's games list said "No games
yet · nothing has been submitted" while sixty-three real broadcasts sat in
a committed file two directories away, and the published dataset's own
timestamp had not moved since 2026-08-08.

### What now happens with nobody watching

**`pipeline/automation/self_fill.py` (new)** builds
`assets/data/discovered.v1.js` (`window.OWCS_DISCOVERED`, schema
`discovered.v1`) as a **pure, offline, stdlib-only function of four
committed files**: the scan, `config/owcs_calendar.json`,
`assets/data/public_data.v1.js`, and the match-finder workflow's own cron
(so the site can say "next scan due in 5h" without a second copy of the
schedule drifting). For each broadcast it derives:

* **a reading of the title** — event, stage, day, week, region(s), phase,
  fixture — where the title literally says so, `null` where it does not,
  plus a `confidence` word for how much was understood. `Day N` is stripped
  from the event name (it identifies one broadcast) while `Stage N` is kept
  (it identifies the event), which is what makes five days of the Midseason
  Championship roll up into one event row instead of five orphan videos.
* **a calendar link with its evidence** — `date` → `date+region` →
  `date+region+stage`. A title naming two regions ("NA/EMEA Stage 2") links
  to **both** regional events, because it genuinely belongs to both. When
  several events fit and the title distinguishes none of them, the link is
  **refused**, every candidate is listed, and the row says why.
* **a lifecycle state** — `published` / `review` / `working` / `queued` /
  `found` / `ignored`, joined against the published record by video id
  (streamUrl, `sources[]`, vodSources, capture run). A broadcast already
  published is never offered as an undiscovered find.
* **the next action**, as both a site link and the exact command.

**The site renders it.** Dashboard gains a "Filling itself" band and a
fifth tile; the games list gains a `found` group, a scan-status strip and a
`Found automatically` filter; `game.html?video=<id>` is a real page for a
broadcast nobody submitted; `submit.html` offers the newest finds as
one-click chips and autofills event/region/fixture from the parsed title;
`tools.html` gains an Automatic discovery panel (last scan, interval, next
expected, source errors, missing inputs); site search indexes them for free
because they enter the shared `G.all()` model.

**Two bugs the work turned up, both real:**

1. `page-games.js` filtered the official schedule on `e.startsAt` and
   formatted `e.timeKnown` — **neither field has ever been emitted** by
   `export_data.build_calendar_events` (it writes `startDate`/`endDate`/
   `verified`). The filter dropped every row, so the "on the official
   schedule" section silently rendered as nothing on every page load. The
   contract test that was supposed to guard this grep'd the page source for
   the string `timeKnown`, which the broken code contained — so it passed.
   The test now compares against the exporter's **real output** and fails if
   the page reads a calendar field the export cannot supply.
2. `match_finder.fetch_streams_tab` read only `timestamp` from the
   flat-playlist dump. A finished livestream carries `release_timestamp`
   far more often, which is why **60 of 92** archived broadcasts had no air
   date at all — and a dateless broadcast can never be placed on the
   calendar. It now reads both, and `--fill-dates N` spends a bounded
   number of metadata-only lookups per scan (15 in the workflow) giving the
   remaining dateless rows their real date, so the archive completes itself
   over successive runs instead of hammering the source in one burst.

### Guarantees kept

`self_fill` reads four files and writes one. It cannot publish a
composition, approve a source, approve a layout, download a video or touch
the DB — asserted by a test that walks the payload's **keys** (not its
text: "Calling All Heroes" is a real event, so a substring scan for
"heroes" would be both false-positive and no proof of anything). Every
discovered row is labelled machine-discovered in the UI, and the human
review gate before anything becomes match data is untouched.

The artifact carries **no wall clock** — `generatedAt` is copied from the
scan — so identical inputs produce identical bytes, an unchanged scan
commits nothing, and `self-fill --check` is a usable CI gate. It is wired
into `ci.yml` next to the export reproducibility check.

### Files

**New:** `pipeline/automation/self_fill.py`, `pipeline/test_self_fill.py`
(40 checks), `assets/data/discovered.v1.js` (generated).

**Changed:** `pipeline/automation/match_finder.py` (release_timestamp,
`fetch_video_metadata`, `fill_missing_dates`), `pipeline/automation/cli.py`
(`self-fill` command, `--fill-dates`, `--no-self-fill`, self-fill wired
into `find-matches`), `.github/workflows/match-finder.yml` (commits the new
artifact, runs the date backfill, reports the site layer in the job
summary), `.github/workflows/ci.yml` (the `--check` gate),
`pipeline/test_public_export_contracts.py` (the calendar contract now
guards field names against the exporter),
`assets/js/app/{core,games,page-games,page-dashboard,page-game,page-tools,page-submit}.js`,
`assets/css/owcs.css` (indigo stat accent), all 13 product pages (one
script tag), `index.html` + `games.html` + `tools.html` (new hosts),
`README.md`.

### Test status

**106 suites green** (105 before + `test_self_fill.py`), `render_check.js`
green across all 13 pages, `check_packaging.py` green,
`self-fill --check` green. Verified in jsdom against the real committed
data: 63 rows on the games list, the dashboard band, the schedule table
rendering for the first time, and the per-broadcast page.

### Known limits / next

* **`calendarLinked` is currently 0 against real data**, and honestly so:
  most archived broadcasts predate the calendar's only windows, and the
  2026 Stage 2 entries are three same-window events the titles do not
  distinguish. It rises on its own as `--fill-dates` completes the archive
  and as verified events are added to `config/owcs_calendar.json`.
* **One verified channel.** `ow_esports_global` is the only enabled entry
  in the broadcast registry, so that is the whole discovery surface. Adding
  a channel is an evidence question, not a code one — never guess an id.
* The discovery layer is ~160 KB of pretty-printed JSON (kept readable for
  reviewable diffs). If it becomes a load concern, drop `likeness.reasons`
  for ignored rows before compacting the whole file.

---

## Thirteenth pass (2026-08-09) — the face gets quieter: broadcast tooling

> Additive to the twelfth pass below, and orthogonal to everything under
> it: this pass touched **no** pipeline, detector, database or safety-gate
> code, and removed **no** product functionality. It is a visual pass over
> the shared design system and the app shell.

### What changed, in one sentence

The candy-brutalist look was reverted and the design system was rebuilt
around the direction the file always claimed in its own header —
**professional esports broadcast tooling** — with the Overwatch data, not
the interface chrome, carrying the visual weight.

### Why

The twelfth pass ran too many loud treatments at once: poster-scale
uppercase headlines, a highlighter block behind the hero sentence, six
saturated accents competing, zero radius, 2–5px structural borders, hard
offset shadows, chunky uppercase buttons, two stacked navigation rows and
a scrolling ticker. The result read as a gaming theme applied to a product
rather than as an instrument — which is a credibility problem, because the
single strongest claim this product makes is that a person checked the
data.

### What the system looks like now

* **Palette.** Neutral dark surfaces (`#090a0d` → `#1c2028`), hairline
  `#272b34` borders, one warm accent (`--gold: #f3a72f`). Colour is
  semantic only: gold published, amber needs a human, cyan working,
  emerald evidence, indigo machine-detected, red blocked. **`--lime`,
  `--magenta` and decorative `--violet` no longer exist as tokens** — a
  saturated colour on this site now always means something.
* **Geometry.** Real radii again (4 / 6 / 8 / 12 / pill), one 1px border
  weight, `--bw-2` and `--bw-3` kept only for the two places a heavier
  rule earns itself.
* **Depth.** Every `Npx Npx 0` shadow is gone. Most panels cast none;
  elevated surfaces get `0 1px 2px` + `0 8px 30px` at low alpha.
  Hierarchy comes from surface steps and borders.
* **Type.** Saira Condensed is now *reserved* — page titles, section
  headings, scores, large numerals. Nothing is uppercased by the system.
  Archivo carries body, nav, forms and labels; IBM Plex Mono carries
  technical metadata, timestamps and commands.
* **Structure.** `owcs.css` is one pass with **no override layer**. The
  token block is the source of truth and `:root` is declared exactly once;
  `test_meta_hub.py` fails the build if a second one appears.

### The shell: three rows of chrome became one

The permanent `.subnav` row and the scrolling `.ticker` are both gone.

* The five secondary destinations (Teams · Guides · How it works · Tools ·
  Calibrate) moved into a `<details>` **overflow menu** at the end of the
  primary nav — plus the design system — and are appended to the existing
  mobile sheet at ≤880px, where there is no room for a second control. No
  destination was lost.
* The ticker became `.dataline`: one static row, built from the same
  export values, that reads *Production dataset · Updated 1d ago · 8
  published compositions · 1 of 6 games published · 1 waiting on review*.
  It still refuses to render rather than printing placeholders, and
  staleness is now stated **in the word "stale"** as well as in amber.

### The data got promoted

* **Dashboard hero** is compact and mixed-case; "reviewed match data" is
  accent *colour*, not a yellow rectangle. Two buttons, then the tiles.
* **Stat cards** are analytics tiles: neutral surface, semantic colour on
  the number only, a "Review queue →" affordance, and an accent left edge
  **only when the count is non-zero** — a clear queue now looks calm.
* **Match cards** lead with tournament/stage, then team marks + score,
  then the actual **published hero line-ups** (`G.cardComps`), then maps.
  Pipeline state moved to a small footer rule under the match.
* **Game detail** opens with a real scoreboard (`.matchbar`): two large
  team plates and the score. The `<h1>` is kept for assistive tech.

### The trust model is untouched

Published / reviewed / auto-high / detected / manual / needs-review /
rejected / partial / failed / stale / demo all keep their meanings and
their glyphs. `.trust`, `.gate`, `.spine`, evidence crops, confidence
meters and the `detected → corrected` diff all still render; they are just
quieter. No check in `test_site.py` was weakened.

### Files changed

**`assets/css/owcs.css`** (1,619 → 1,588 lines) — rewritten as a single
coherent pass. Section 23 (the brutal layer) is deleted; the components
that only existed there (`.slab`, `.guide`, `.cmdline`, `.gate`, `.trust`,
`.spine`, `.numeral`, `.role-key`, `.hl`) are folded into the main system
in restrained form. New: `.dataline`, `.more`, `.matchbar`, `.stat__cta`,
`.game-card__fixture` / `__comps` / `__state`.

**`assets/js/app/shell.js`** — `buildTicker` → `buildDataline`; the rail
became the overflow menu (desktop `<details>` + mobile sheet section),
with Escape and outside-click handling.

**`assets/js/app/games.js`** — `G.cardComps()` and a rebuilt `G.card()`.

**`assets/js/app/page-dashboard.js`**, **`page-game.js`**,
**`page-styleguide.js`**, **`page-guide.js`**, **`index.html`** and the
per-page eyebrow accents.

**`assets/css/calibrate.css`** — literal colours mapped onto the new
tokens; the adapter block is unchanged.

**`pipeline/test_meta_hub.py`** — rewritten to guard the *new* system: no
override layer, one `:root`, real radii, no hard shadows, no decorative
colour tokens, no `.ticker`, no `.subnav`, headings not uppercased, and
the alert-edge-only-when-non-zero rule.

**New: `pipeline/render_check.js`** — loads every product page in jsdom,
runs its scripts, and asserts no script error, one nav row, no marquee, a
single status line, and that **every class the page renders is one the
stylesheet defines** (which is how an unstyled block survives a redesign).
Needs `npm install jsdom`; it is the only check outside the python suites.

### Known, and pre-existing

`pipeline/test_serve.py` has two failures ("run with frames gone → 400
with remedy", "evidence job = layout debug, crop report, THEN vision
dashboard"). Both are job-ordering / on-disk-frames concerns in
`serve.py`; neither is touched by this pass.

---

## Twelfth pass (superseded by the thirteenth, above) — candy brutalism

> Additive to the eleventh pass below, and deliberately orthogonal to it:
> this pass touched **no** pipeline, detector, database or safety-gate code.
> It is a design pass over the app shell, plus two robustness fixes that
> headless QA turned up on the way.

### What changed, in one sentence

The one design system (`owcs.css`) kept every component, every class name
and every colour *meaning* it had, and had its **geometry and palette
re-cut**: hard structural borders, solid offset shadows with no blur, zero
radius anywhere, poster-scale compressed headlines, and a saturated candy
accent pair on top of the existing signal colours.

### How it was done, and why that matters for the next person

The token block in `owcs.css` was **rewritten in place**, not replaced. The
names are frozen — 1,000 lines of component CSS underneath and every page
script reference them — so setting `--r-1..4` and `--r-pill` to `0` re-cut
roughly 200 `border-radius` declarations without one of them being edited,
and redefining `--sh-1..3` as solid offsets re-cut every shadow the same
way. A ~600-line **brutal layer** is then appended last for the components
that genuinely did not exist before.

The consequence worth knowing: **you can revert the look without reverting
the pass.** Restore the old `:root` values and the product returns to the
broadcast-tooling aesthetic with the new components still present.

Colour meanings were left alone on purpose: gold is still published, amber
still needs a human, cyan is still working, emerald is still evidence, red
is still blocked. A louder system that also re-assigned those would have
cost more than it bought.

### Files changed

**`assets/css/owcs.css`** (1,069 → 1,619 lines) — token rewrite in place +
section 23, the brutal layer: `.slab`, `.ticker`, `.subnav`, `.guide`,
`.cmdline`, `.gate`, `.trust`, `.spine`, `.numeral`, `.hl`, `.role-key`,
plus brutalist re-cuts of `.card` `.btn` `.chip` `.stat` `.tbl` `.hdr`
`.ftr` `.palette` `.empty` `.note`, and a print stylesheet.

**`assets/js/app/shell.js`** — a **secondary rail** under the header
(Teams · Guides · How it works · Tools · Calibrate) and a **broadcast
ticker** built entirely from the export: freshness, dataset kind, current
patch, published comp count, games published/tracked, what is waiting on a
person, and the top three picks. The ticker refuses to render rather than
scrolling placeholders, cannot break a page if the tally throws, pauses on
hover/focus, and stops dead under reduced motion. A demo-data bar appears
only when the loaded export says `meta.demo`.

**`assets/js/app/core.js`** — `P.media()` / `P.onMedia()` (guarded media
queries), `P.guide()` / `P.cmd()` (the walkthrough builders) and one
delegated copy handler that reuses the existing `P.copy` fallback.

**New: `guide.html` + `app/page-guide.js`** — six walkthroughs (setup,
submit, calibrate, review, publish, troubleshoot) with 16 copyable
commands, the five human gates written out, and every state a game can
stop in mapped to its next step. It mounts the tracker-connection banner,
so it tells you whether you can actually do the thing right now instead of
letting you find out by failing.

**New: `styleguide.html` + `app/page-styleguide.js`** — the design system
rendered by the product's own helpers (`P.stateChip`, `P.teamPlate`,
`P.compStrip`, `P.confMeter`, `P.scorePlate`, `P.empty`, `P.note`,
`P.guide`, `P.cmd`), so it cannot drift from what ships.

**`pipeline/test_site.py`** — the two new pages added to `PRODUCT_PAGES`.
Nothing else in that suite was touched or relaxed.

**New: `pipeline/test_meta_hub.py`** — ~70 checks over the design layer.

### The IA rule this pass ran into, and obeyed

The first version of the rail carried Heroes, Maps and Comps.
`test_site.py` failed it, correctly: hero/map/composition data are **tabs
on the stats page, not destinations**, and `label: "Heroes"` appearing
anywhere in `shell.js` is exactly how the page-per-dataset architecture the
redesign removed grows back. The rail was cut to the five real secondary
destinations instead. **That test was not weakened to make the design fit.**

### Two robustness fixes (both pre-existing, both real)

1. `shell.js` called `window.matchMedia` **unguarded at module top level**.
   In any renderer without it — jsdom, some embedded webviews, several
   headless screenshot tools — that threw before a single line of the
   module ran, so the header, nav, search *and* footer silently never
   built and every page rendered as bare unstyled sections. Now routed
   through `P.media()`. `motion.js` had the same shape and keeps its own
   copy of the guard because it defers and can run before `core.js`.
2. `app/motion.js` likewise. Both pinned by regression checks in
   `test_meta_hub.py`, which fails on any new unguarded call.

### How to test it (Windows PowerShell, from the repo root)

```powershell
py pipeline\test_site.py
py pipeline\test_meta_hub.py
py pipeline\serve.py
```

Then walk these at a desktop width and again at 390px:

```
http://localhost:8000/index.html       dashboard, ticker, tiles
http://localhost:8000/guide.html       six walkthroughs, 16 commands, five gates
http://localhost:8000/styleguide.html  every component, chip and trust state
http://localhost:8000/games.html       game cards, hover pressure
http://localhost:8000/review.html      the workspace under the new geometry
http://localhost:8000/stats.html       tables and tabs under the new geometry
```

Check specifically:

- **Reduced motion.** Settings → Accessibility → Visual effects → Animation
  effects **off**, then reload. The ticker must stop moving *and keep its
  text* (it wraps); hover pressure must become a border change; reveals
  must be inert.
- **Keyboard.** Tab from the top: skip link first. Every card that presses
  under the cursor does the same on `:focus-visible`. `/` or Ctrl-K opens
  search.
- **The demo bar.** It only appears when the loaded export sets
  `meta.demo`. The current production export does not, so you should not
  see it — if you do, the page is on fixture data.

### What was verified, and how

- **Tests.** `test_site.py`, `test_meta_hub.py`,
  `test_public_export_contracts.py`, `test_desktop_website.py`,
  `test_desktop_pages.py`, `test_site_paths.py`, `test_calibrate_web.py`
  and `test_assets.py` all pass.
- **Headless page QA.** All 15 pages loaded in a real DOM (jsdom) against a
  local server with scripts executing: **0 console errors**, shell built on
  every product page, exactly one `<h1>` each, no image without `alt`, no
  button without an accessible name. This is what found the `matchMedia`
  bug. The harness is not committed — it needs an npm dependency the repo
  does not otherwise have.

### What is NOT done

1. **Visual QA at real widths was not performed.** No browser was available
   in the environment this was built in. Structure, DOM and console are
   verified; **pixels are not**. The responsive rules are written and the
   breakpoints are conservative, but walk the list above at 1440px and
   390px before calling this finished.
2. **Generated reports** (`reports/auto/*/index.html`, `layout.html`,
   `crops.html`) still use the old dark theme from the Python constants.
   `test_site.py` pins `#060b15`, so restyling them means updating that
   test in the same commit.
3. **`assets/css/appliance.css`** (the desktop app's stylesheet) and
   `calibrate.css` were not touched, so the packaged Windows app and the
   calibration wizard still look like the previous system. They are
   self-contained surfaces; porting the tokens across is mechanical.
4. **Control-room pages call `fetch` unguarded** in about a dozen places.
   Unlike the public-site cases this is not a rendering risk in a real
   browser — they are local-only surfaces that genuinely need an API — so
   it was left alone, but it is the same shape of hazard.

---

## CURRENT STATUS (2026-08-08, eleventh pass) — stop downloading broadcasts to look at them

> Additive to the tenth pass below. The detection, calibration, evidence and
> review architecture is unchanged; what changed is how many bytes it costs
> to reach it.

### The problem

`capture.py` downloaded an entire ~720p broadcast — gigabytes for a
nine-hour OWCS stream — to keep about a hundred sampled frames, and threw
the file away afterwards. Calibrating a HUD needs about a dozen frames and
paid the same price. Every re-calibration paid it again.

Nothing about the task requires the file. An MP4 on a CDN is served with
byte ranges, and ffmpeg can seek in one: give it a direct media URL and
`-ss` BEFORE `-i` and it range-requests its way to the frame. A few hundred
kilobytes, not a few gigabytes.

### What was built

`pipeline/remote_frames.py` — ONE `yt-dlp -g` per source resolves a direct
video-only media URL (1080p preferred; audio is irrelevant to reading a
HUD), and everything after that is ffmpeg against that URL. Frames are
cached deterministically by video + timestamp + resolution, with a
provenance manifest that deliberately does not record the signed URL.

`plan_batches` is the economic decision, as a pure function: offsets 60
seconds apart are separate seeks, because a range read across the gap
transfers the gap; a one-second dense burst is ONE contiguous read, because
those bytes were coming anyway. A run is split before it can exceed
`DEFAULT_BATCH_SPAN`, so a dense pass can never quietly become a download.

`pipeline/calibrate_remote.py` — the adaptive scan, and the new default
calibration workflow. 60s → 30s → 15s, where the last rung only looks near
offsets that already showed HUD structure. It stops as soon as a trial
calibration clears `calibrate_source`'s own floor with margin.

Two properties are easy to lose and are pinned by tests:

* **the existing filter chooses the frames.** The layout-free chip screen
  only nominates candidates; once a provisional layout exists, everything
  acquired goes through `gameplay_state.classify_frame` and only
  `gameplay` survives. Desk, replays, scoreboards and breaks are rejected
  by the same code production detection trusts.
* **the floor is not this module's to relax.** Survivors are handed to
  `calibrate_source.py --frames-dir` — the real CLI, in-process — so the
  confidence floor, the refusal, the marker preservation, the annotated
  sheet and the provenance block are exactly what they were.

`select_and_calibrate` is deliberately acquisition-agnostic. That is what
makes the benchmark honest: both paths run identical downstream logic and
differ only in how the frames arrived.

### The scaling fix the benchmark found

The first implementation fetched a whole pass before evaluating it. On a
nine-hour broadcast that is 540 offsets — ~135 MB to answer a question two
dozen frames settle. Fixed by `spread_first` (visit the ladder by recursive
bisection, so the first 24 samples sweep the WHOLE broadcast rather than
its first 24 minutes) plus chunked evaluation every 24 frames. The scan's
cost now tracks how fast it finds evidence, not how long the broadcast is.

### The full-map timeline is untouched, and now cheaper to run

`ingest_map`'s baseline + 1-second dense recapture is the thing that makes
the hero timeline accurate and it was explicitly not to be replaced by
30/60-second sampling. It is not. Two changes around it:

* `FrameServer.prefetch` pulls each contiguous dense run in one ffmpeg call
  instead of one per second — and `test_dense_recapture.py` requires the
  result to be **byte-identical** to the per-frame path, which it is. If it
  ever stops being identical the batching must go, and the test says so.
* `FrameServer` can source those offsets by HTTP range (`--remote-url`), so
  a swap can be re-checked without a local clip. The local path is
  unaffected.

### Measured (`docs/CAPTURE-BENCHMARK.md`)

Against a broadcast-shaped fixture built from this repo's own committed
OWCS frames, served over a byte-range HTTP server that counts what it
sends:

| | 30 min | 60 min |
|---|---|---|
| old (full download) | 136.2 MB | 272.7 MB |
| new (sparse) | 13.4 MB | 19.8 MB |
| reduction | 10.2x | 13.8x |

The interesting result is not the bandwidth. At 60 minutes the two paths
disagree by 61px, and measured against the committed reference layout the
FULL-DOWNLOAD path is the one that drifted — 82px, more than a portrait
width, i.e. boxes on the wrong heroes — while the sparse path held 21px in
both runs. `calibrate_source`'s grid fit can latch onto a spurious
edge blob when handed more, noisier frames; feeding it fewer, better-spread
ones turns out to be a correctness property, not only a bandwidth one. That
sensitivity is pre-existing and was left alone on purpose.

`test_calibrate_remote.py` now requires the sparse layout to land within
30px of the committed reference, slot by slot. It measures 15px.

### Not measured here

The real-VOD leg. YouTube is blocked by this environment's network policy,
so `benchmark_capture.py --url` has not been run; the one untested link is
`yt-dlp -g` and whether googlevideo honours ranges as reliably as the test
server. The command to run it is in `docs/CAPTURE-BENCHMARK.md`. If a CDN
refuses ranges, `remote_frames` says so and `capture.py --full-download`
still works.


## HISTORICAL (superseded — 2026-08-08, tenth pass) — one product, one workflow, one design system

> Additive to the ninth pass below. Nothing in the pipeline's safety,
> evidence or promotion architecture was changed; a product layer was built
> over it and the twenty-one pages that were competing with each other were
> deleted.

### The problem this pass fixed

The repo had grown three front ends — a public "nocturne" fan site
(`public.css` + `assets/js/public/*`), a control room (`style.css` +
`data.js` + `app.js`), and a portal guide (`portal-guide.css`) — across
twenty-nine HTML pages with eight top-level navigation entries. A dataset
that existed got a page: tournaments, calendar, heroes, maps, comps, swaps,
team-coverage, sources, runs, calibration, beta-ops, prep. A newcomer could
not tell what the product *was*, and the one thing it does — turn a
broadcast into reviewed data — was a link at the bottom of the front page.

### The information architecture now

Five nav entries, in workflow order: **Dashboard · Games · Submit · Review ·
Stats**. That is the whole primary navigation, asserted by
`pipeline/test_site.py` so it cannot creep back.

| was | is |
|---|---|
| `matches.html`, `match.html`, `runs.html`, `sources.html`, `tournaments.html`, `tournament.html`, `calendar.html` | `games.html` (one row per game, whatever state) + `game.html` |
| `portal.html`, `intake.html`, `run.html` | `submit.html` (start) + `game.html` (watch, live log, blockers) |
| `admin.html`, `fact-admin.html` | `review.html` |
| `heroes.html`, `hero.html`, `maps.html`, `comps.html`, `swaps.html`, `team-coverage.html` | `stats.html` (five tabs) + nested `hero.html` / `team.html` |
| `calibration.html`, `beta-ops.html`, `prep.html`, `team-prep.html` | `tools.html` (seven collapsed sections) |

`404.html` is now the legacy-URL map: every removed page names where it went
and takes you there, cancelled by any interaction. One file instead of
twenty-one redirect stubs.

### What was deleted

Twenty-one pages, `assets/js/public/` (21 files), `app.js`, `ui.js`, the old
`motion.js`, `landing-hero.js` (already orphaned), `public.css`,
`portal-guide.css`, and — the big one — `three.min.js` + `vanta.net.min.js`
(630 KB of WebGL for a background texture that a static gradient does
better). `style.css` survives, renamed `appliance.css`, because it is what
the packaged Windows app's two screens are built on and rewriting those was
not this pass's job.

Net: **−21 pages, −630 KB of vendored JS, −3 design systems, +1.**

### The review workspace

The best screen in the product, and the one the whole architecture exists
to serve. Every detection sits beside the frame it was read from;
confidence is a bar, not a sentence; the hero picker is search-first;
`j`/`k` move, `a` approves, `c` corrects, `f` flags, `⇧A` approves every
clean read on the map. A "clean" read is `mean ≥ 0.90` with `min ≥ 0.81` —
the same floor the pipeline's own auto-publish gate uses, mirrored so the
word means one thing.

**The rule it enforces:** a human decision never overwrites raw detection
evidence. Every decision records what the detector said (hero, confidence,
observation count, detector version, evidence paths) *and* what the person
said, with a name and a timestamp. Approvals/rejections go to the desktop
API, which sets `manual_override`. Hero corrections deliberately do **not**
have a live write path — they export as `corrections/corrections.json`, the
same file `apply_corrections.py` already reads, so the change lands in git
with its justification and can be undone by deleting a line.

### Demo data can no longer reach a page

`public_fixture.v1.js` moved from `assets/data/` to `pipeline/fixtures/`.
The old rule was a load *order* ("production first, fixture as a
fallback"), which meant a broken or empty export silently published
invented games under a small ribbon. Pages now render the production export
or an honest empty state. `check_packaging.py` and
`test_public_export_contracts.py` assert no page can load the fixture.

### Motion

Kept: Lenis smooth scroll, one entrance reveal per element, a scroll
hairline, count-up. Removed: the Vanta/three.js ambience, decrypting
headings, magnetic buttons, tilt and spotlight — cursor effects that make
targets move away from the pointer. `prefers-reduced-motion` and Save-Data
disable everything, and the reveal system still cannot permanently withhold
content (`.rv-in` first, watchdog, `beforeprint`). Two real bugs found by
driving it in a browser and fixed: the workspace re-played its entrance
animation after every decision (removed), and `motion.js` was hijacking
programmatic `focus({preventScroll:true})` and throwing the reviewer a
thousand pixels up the page after every approval (now gated on
`:focus-visible`).

### Testing

`test_public_site.py` and `test_static_pages.py` (709 lines asserting the
shape of the old three-stack world) are replaced by
`pipeline/test_site.py`, which guards, in order of what would hurt most to
lose: the credibility rules, the information architecture, "no demo data
can reach a page", and the basics that rot silently (skip links, focus
rings, reduced motion, empty states, self-hosted assets, no dead links).

Verified in headless Chromium at 1440px and 390px: every page, zero console
errors, zero horizontal overflow, no permanently-invisible content, the
submit flow end to end in both connected and read-only modes, the review
workspace driven entirely by keyboard, the evidence lightbox, the mobile nav
sheet, `prefers-reduced-motion`, and the 404 redirect map.


## HISTORICAL (superseded — 2026-08-06, ninth pass) — an optional LLM advisor, fenced so it cannot become evidence

> Additive to the eighth pass below; nothing in it is changed or retracted.
> This pass answers a product question — "should users be able to add their
> own Claude/Gemini/ChatGPT key to improve calibration and the website?" —
> and the answer that shipped is deliberately narrower than the question.

### What was asked for vs what was built, and why

The ask was an API-key feature that improves **calibration** and the
**website**. Both of those, taken literally, are the wrong places:

- **Calibration is geometry, not language.** `calibrate_source.py` finds
  saturated chip blobs, RANSACs a uniform-pitch 5-slot grid over blob
  *edges*, places portraits by local texture, and refuses below a 0.55
  confidence floor with explicit reasons. Models are poor at pixel-accurate
  box regression and — worse for this repo — cannot report their own
  uncertainty the way that pipeline already does. Replacing any of it would
  trade a reproducible measurement for a confident guess.
- **The website has no server to hold a key.** It is static on GitHub
  Pages, and `calibrate.html` promises in its own copy that nothing is
  uploaded. A key in the browser means `localStorage` plus a direct
  provider call (Anthropic gates that behind a header literally named
  `anthropic-dangerous-direct-browser-access`), and asking the public to
  paste a billing credential into a fan site is the phishing pattern even
  when done honestly. **The public site was left completely untouched.**

What *is* language-shaped is the residue both of those leave behind: OCR
text no fuzzy matcher can place, and correct-but-opaque failure reasons.
That is what shipped.

### What shipped

| file | what it is |
|---|---|
| `pipeline/llm_advisor.py` | the whole feature — provider abstraction (Claude/OpenAI/Gemini over stdlib `urllib`, no SDK), closed-vocabulary name suggestions, calibration triage, offline rule fallback |
| `pipeline/test_llm_advisor.py` | 74 offline checks against a fake transport; most of them test refusals |
| `desktop/owcs_desktop/credentials.py` | three new `KNOWN_KEYS` entries — the control room UI is data-driven from `describe()`, so it surfaced with no JS change |
| `pipeline/calibrate_source.py` | `--explain` flag; wording only, never geometry |
| `README.md` | the boundary, stated publicly, plus an honest-limits entry |

### The five rules, enforced in code rather than in a prompt

1. **Advisory only.** Every return value carries `advisory: true`,
   `binding: false` and a `provenance` block naming provider + model.
   `assert_never_binding()` raises if one reaches a persistence path — that
   is the tripwire that keeps this true as the repo grows.
2. **Closed vocabulary.** `suggest_team`/`suggest_player` may only return an
   id from the caller-supplied list. Anything else — an invented team, a
   reformatted id, a near-miss — is refused and downgraded to an
   abstention. This is the guard that protects `player_identify.py`'s
   central promise that the pipeline cannot invent a person.
3. **Gap-filling only.** Both suggesters take the deterministic result and
   refuse to run when it already resolved. The fuzzy matcher is never
   second-guessed.
4. **Off by default.** No key ⇒ triage falls back to a rule table that
   ships to everyone, and name matching behaves exactly as before. A dead
   or misconfigured provider degrades to the same rules. There is no code
   path where a missing key is an error.
5. **Never logs a key.** Provider selection reports NAMES only; keys travel
   in headers (Gemini's too — not the query string, so it cannot land in a
   proxy access log). Asserted in the tests.

### Verified

- `pipeline/test_llm_advisor.py` — **74/74**.
- Full offline suite — **101/101 suites pass** (`for t in pipeline/test_*.py`),
  with `opencv-python-headless` installed. Two suites
  (`test_calibration_dashboard`, `test_calibration_health`) fail on a box
  *without* cv2; confirmed pre-existing by stashing this branch's changes.
- `check_packaging.py` — 43 checks, 8 pre-existing warnings.
- `export_data.py --check --public` — both exports reproducible.
- End-to-end with **no key at all**: `calibrate_source.py --frames-dir
  <blank frame> --explain` refuses at 0.00 and prints actionable offline
  triage.
- Gap-filling proven against the real teams table: `FLCNS` and `ZET4 DIV`
  both return `None` from `match_team` and are resolved by a stubbed
  advisor to `falcons`/`zeta`; a stub answering `khaos_esports` (not in the
  table) is **refused**.

### Honest gaps

- **Live suggestion quality is unmeasured.** Everything above is tested
  against a fake provider. There is no labelled set of real OCR misreads to
  score a real model on, so the advisor's *usefulness* is unproven even
  though its *safety* is tested. Treat a suggestion as a prompt to go look.
- **No UI consumes `suggest_team`/`suggest_player` yet.** They are reachable
  from the CLI (`--suggest-team`) and ready for the review inbox, but the
  human-gate screen that would show a suggestion next to its evidence crop
  is not built. That is the natural next pass, and it is deliberately the
  point at which a human sees it — not a point at which anything is stored.
- **`MIN_SUGGESTION_CONFIDENCE` (0.70) is a judgement call**, not a measured
  threshold, unlike `unknown_floor` which was fitted to 2,008 held-out
  crops. Re-measure if this ever feeds anything automated.

---

## HISTORICAL (superseded — 2026-08-02, eighth pass) — hero coverage becomes a claim that has to be earned

> Additive to the seventh pass below. That pass finished the *application*.
> This one goes after the thing the previous handoff listed as its biggest
> honest gap — "hero template coverage is still 8–17 of 52 heroes" — and
> finds that the number was the *least* of the problem. Coverage was
> measurable. Whether any of it **worked** was not, and when the machinery
> to measure that got built, it found four real defects, three of them
> shipping in production template sets.

### The headline, stated the way the coverage page states it

**8/52 heroes covered · 8 validated on held-out frames**, on the best
package (`owcs_jksix_qwc`). Not 52/52. Not close to it. What changed is
that those eight are now *proven* rather than *present*, and that the
repository can now tell the difference — per hero, per package, in the UI.

| | before this pass | after |
|---|---|---|
| templates in the package | 40 files, 8 heroes | 32 files, 8 heroes |
| traceable to a source frame | 0 | 32 of 32 |
| scored on frames they never saw | never | 1,861 trials |
| held-out accuracy | unmeasured | 99.73% (1,856 / 1,861) |
| confident WRONG answers | unmeasured | **0** |
| an uncovered hero reads UNKNOWN | assumed | 95.4% of the time, measured |

That last row is the one that mattered most, and it is covered below.

### Four defects the measurement found

**1. Three committed templates were not portraits.**
`templates/owcs_jksix_qwc/mauga.v1.png` was a 35x35 block of solid grey
(std 0.06). `kiriko.v4` and `sym.v4` were near-black fade frames. The cause
is `harvest_templates.pick_variants`, which picked maximally-*different*
crops with no quality floor — and a fade-to-black is maximally different
from a portrait *by construction*, so it wins that contest every time it
appears in the candidate pool. `pipeline/template_quality.py` is the gate
that now runs first, in both the old tool and the new forge, and
`test_the_committed_production_set_has_no_rejects` is the regression guard
that would have caught this on the day it was committed.

**2. The templates were templates for a PLAYER, not a hero.**
The calibrated 52x52 slot includes a flat separator bar and the player-name
strip under the portrait. Held-out validation caught enemy Lúcio being read
as `juno` at 0.695 — purely because the strip said `OX` rather than
`YASTRO`. `pipeline/portrait_roi.py` finds the boundary from the footage
itself rather than by eye: over 400 real crops, rows 25-29 of 35 have a
within-row variance under 10% of the busiest row (a flat bar), so the
portrait ends at 25/35 = **0.714**. Applied as `portrait_roi` on the layout,
to template and probe alike, 1,891 held-out crops went **98.36% → 99.84%**
with every confident wrong answer removed.

**3. `MIN_MARGIN` was 0.04, and the MEDIAN impostor margin is 0.071.**
This is the big one. To test it, `template_validate.leave_one_out` removes
one hero's templates and feeds that hero's own real crops back in — every
one of them *must* come back UNKNOWN, because a set without that hero
genuinely cannot know what it is looking at. With the old thresholds,
**34.3% came back as a confident wrong hero.** The previous handoff's claim
that "an uncovered hero honestly reports UNKNOWN" was, in practice, false —
and at 8-of-52 coverage that is not an edge case, it is what happens on
every frame to 44 heroes.

Measured over 2,008 held-out crops:

| floor / margin | correct | wrong | unknown portraits correctly refused |
|---|---|---|---|
| 0.35 / 0.04 (old) | 99.80% | 1 | **58.1%** |
| 0.35 / 0.12 | 99.80% | 1 | 86.1% |
| 0.60 / 0.12 (now) | 98.51% | 0 | **97.4%** |
| 0.70 / 0.12 | 98.01% | 0 | 97.4% |

`MIN_MARGIN` is now **0.12** globally (no measured recall cost, +28 points
of impostor rejection) and `owcs_jksix_qwc` sets `unknown_floor: 0.60`.
Paying 1.3% of correct reads to stop a package from naming the 44 heroes it
cannot know is the trade this project exists to make.

**4. One build window leaves holes for heroes who come and go.**
Lúcio holds one slot all map and swaps in and out of another. Building every
template from a single early window put all four Lúcio templates inside the
first appearance, and 9% of held-out Lúcio frames came back UNKNOWN. The
forge now takes the build slice **per stint**. Lúcio: 221/221, zero unknown.

### What got built

Six new modules, each doing one thing, deliberately so that the thing which
builds templates and the thing which judges them cannot share a source of
truth:

* **`template_quality.py`** — ACCEPT / REVIEW / REJECT for one crop. Size,
  sharpness, contrast, flatness, overlay bands, correlation with another
  hero's template (the only thing that can catch a mislabelled cluster),
  duplication, and provenance. Official hero art is rejected **by name** as
  a template source.
* **`template_evidence.py`** — labelled crops from a real ingest run. Labels
  come from *stint consensus*: 307 agreeing reads decide a slot's hero, and
  that label then applies to every crop in the stint **including the ones
  the detector got wrong**, which is what makes the label independent of
  the template being tested. Every crop records `labelSource`, and the
  manifest says in as many words that this is not human labelling.
* **`template_validate.py`** — held-out scoring. A crop counts only if no
  template of that hero was cut from the same source within `--min-gap`
  seconds of it, re-derived from the written provenance rather than from
  the forge's say-so. Four verdicts, and `UNVERIFIABLE` (no provenance → no
  provable separation) is never rounded up to a pass.
* **`template_forge.py`** — runs the above in the one order that produces a
  trustworthy result: build slice → dead zone → holdout, gate, provenance,
  validate, and promote **only** the heroes that earned it.
* **`hero_coverage.py`** — four questions per hero (covered / sound /
  traceable / proven), never collapsed into one number, with the blocker and
  the next action for each.
* **`hero_gap_finder.py`** — the other half of coverage: which missing heroes
  this pipeline has *already recorded footage of* (from `hero_stints`, with
  the match, slot and offsets), and what is present in footage that a
  package cannot name (persistent UNKNOWN clusters → **unlabelled** review
  candidates; it cannot know which hero it is looking at and does not
  pretend to).

Plus, in the control room: a **Hero coverage** view with a 52-cell grid per
package, colour-coded by state, every cell carrying its blocker and next
action; the template-review inbox; the false-match rate and the named
confusable pairs; and a button that answers "where can the missing heroes be
found?" from the database. `assets.heroReadiness` is a new health check,
because `assets.templates` counted *files* and read as a green tick while a
package could see 8 of 52.

### A thing that was built, measured, and thrown away

Juno and Kiriko are the entire remaining false-match problem (38% of Juno
crops read as Kiriko when Juno is absent). Their hue centroids are 0.98
apart — nearly the full width of the space — so a colour veto looked
obvious, and one was implemented end to end. Measured against the real
crops it **blocked 0 of 53 leaks** while vetoing legitimate reads: the
specific Juno crops that leak are chromatically Kiriko-like, and the
group-level separation that motivated it does not survive at the individual
crop. Using the per-hero centroid instead blocked 52 of 53 leaks at the
price of vetoing 35% of correct reads. Both were removed rather than
shipped. A mechanism that provides false confidence is worse than no
mechanism, and the honest fix is a better Juno template from a second
broadcast.

### What was NOT achieved (say it plainly)

* **52/52 is not close.** 44 of 52 heroes have never appeared in any
  broadcast this pipeline has processed. This container's egress policy
  returns 403 for YouTube (`curl -sS "$HTTPS_PROXY/__agentproxy/status"`
  confirms a policy denial), so no new footage could be harvested. Every
  number above comes from the one broadcast already committed to the
  repository, `reports/ingest/qad-twis-nepal`. **Reprocessing what is here
  cannot cover the other 44** — that needs footage containing them, and
  `hero_gap_finder.py --layout <id>` says exactly that rather than
  suggesting busywork.
* **Every threshold is fitted to one source.** `unknown_floor` 0.60 came
  from 2,008 crops of a single broadcast, and at that floor the lowest
  correct read (0.403) and the highest wrong read (0.442) overlap. It is a
  judgement call with the evidence written next to it in the layout file,
  not a clean separation. Re-measure on the second source.
* **Ground truth is detector consensus, not human eyes.** Strong — a stint's
  label is decided by hundreds of agreeing frames, so no single template can
  influence the crop it is tested on — but it cannot catch a *systematically*
  mislabelled set. `template_evidence.py --labels human.json` accepts real
  human labels and marks them differently; nobody has supplied any.
* **The other three packages are untouched.** `owcs_8c105lnzlam` (7 heroes)
  and the root `templates/` set (17) are unprovenanced and therefore
  UNVERIFIABLE; `owcs_nd5lllwdky0` has none. They are honestly reported as
  such rather than assumed fine. Re-forging them needs their own ingest
  evidence, which does not exist in this repository.
* **No Windows run.** Everything was verified on Linux (100 offline suites,
  the packaging gate, the export reproducibility gate) and in headless
  Chromium against a live `serve.py`. The frozen bundle was not rebuilt this
  pass; nothing here touches the packaging or service code, but the
  `windows-app` workflow has not run against these commits.

### Verified in a real browser, not just asserted

Headless Chromium against a live `pipeline/serve.py`: the **Hero coverage**
view renders 260 grid cells across five packages, the eight validated heroes
are green and the rest correctly amber/grey, the detector profile
(`portrait ROI [0,0,1,0.714] · UNKNOWN below 0.6`), the leave-one-out
false-match rate and both named confusable pairs are all shown, the
harvest-plan button returns the real database answer, and the Overview
header carries `HERO DETECTION 8/52 proven`. Zero console errors, zero page
errors.

### For the next session, in priority order

1. **Get one more broadcast.** Everything above is one source deep, and
   almost every remaining limitation dissolves with a second. The whole loop
   is one command once a map has been ingested:
   ```
   python3 pipeline/template_forge.py --from-report reports/ingest/<id> \
       --layout layouts/<id>.json --promote-to templates/<id>
   ```
   It builds the evidence manifest, gates every crop, writes provenance,
   validates on held-out frames, and promotes only the heroes that passed.
2. **Re-measure the thresholds** against two sources before trusting 0.60.
3. **A better `juno` template** is the whole remaining false-match story.
4. **Re-forge `owcs_8c105lnzlam` and the root set** once they have evidence,
   which will move 24 heroes from UNPROVEN to READY or expose that they were
   never as good as their file count suggested.

## HISTORICAL (superseded — 2026-08-02, seventh pass) — the Windows app closes the loop and is merged

> Additive to the sixth pass below. That pass made the *site* explain
> itself. This one finishes the *application*: the clean-machine CI job
> that had never gone green now does, five real bugs it uncovered are
> fixed, "publish" now means the live website rather than a local file,
> unsigned contributions are trusted rather than refused, and everything
> is merged to `main` at `2634785` — no open branch, no pending PR.

### Where things actually stand

`main` is at `2634785`. The `windows-app` workflow (test → build →
clean-install → release) auto-triggered on that push and **passed in
full** — run `30767680348`, all four jobs green (test, build,
clean-install including uninstall, release correctly skipped because
this wasn't a tag push). This is the first time the clean-install job
has gone green on the actual merge commit, not one behind it.

99 `pipeline/test_*.py` suites pass. The packaging gate passes. The tree
is clean after a full test run (see the reproducibility guard below).

### The clean-machine job, finally green

The previous handoff (a separate, tightly-scoped document handed to this
session) said: *"Work the clean-install job to green. Everything after
`--version` has never executed."* It now has, on a real clean
`windows-latest` runner with no Python/ffmpeg/yt-dlp preinstalled:
silent install, health checks, the real end-to-end readiness test,
control-room HTTP surface + worker start, service survival through the
control room being killed, `--stop-service`, three repair actions, clean
uninstall. Getting there took five real bugs, each found by actually
running the frozen bundle rather than reading the code:

1. **cp1252 killed `--readiness` after everything else worked.**
   `--readiness` printed its own suite label containing `→` to a
   GUI-subsystem exe's stdout, which Windows gives an ANSI-code-page
   encoding (cp1252 on English installs) with no U+2192. Two-part fix:
   `owcs_app.py` calls `_force_utf8_io()` at **module level** (before
   argparse, before any mode) to reconfigure stdout/stderr;
   `paths.apply_environment()` sets `PYTHONIOENCODING=utf-8:replace` for
   every child. Separately, `subprocess.run(..., text=True)` decodes with
   the *locale's* encoding — the same cp1252 — so `yt-dlp -J`'s JSON
   (which carries the video's real title) could raise
   `UnicodeDecodeError` on a non-Latin broadcast title, inside
   `subprocess`, before `json.loads` ever ran. 38 capture sites across
   `pipeline/` and `desktop/` now pass `encoding="utf-8", errors="replace"`
   via a shared `pipeline/proc_text.PIPE_TEXT` / `paths.PIPE_TEXT`
   constant. `pipeline/test_subprocess_text.py` is an AST walk that fails
   the build if any new capture site decodes by locale — grep would have
   matched the docstrings that discuss the hazard, so it parses instead.

2. **The uninstaller waited forever.** Inno Setup has `MsgBox` (always
   displays, ignores `/SUPPRESSMSGBOXES`) and `SuppressibleMsgBox`
   (honours it, returns a supplied default). The data-deletion prompt
   used the former, so an unattended uninstall — this CI job, any
   upgrade, any managed rollout — hung on a dialog nobody could click
   until the job's own 60-minute ceiling killed it. Fixed with
   `SuppressibleMsgBox(..., IDNO)` — `IDNO` because a silent default that
   deletes someone's results is exactly the silent decision this
   installer promises never to make. `pipeline/test_windows_packaging.py`
   now greps the `[Code]` section for a bare `MsgBox(` call (regex, minus
   Pascal `{ }` comments) and fails if one exists.

3. **An update left the service permanently off.** `apply_update()` sets
   a stop flag before the installer replaces files, and that flag
   deliberately *survives reboots* — that's what makes the tray's Pause
   durable. Both are correct; they are not the same thing. The flag now
   carries a `reason` (`supervisor.STOP_USER` vs `STOP_MAINTENANCE`).
   `resume_after_maintenance()` runs once as the service starts and
   clears only a maintenance stop, never a user's pause.

4. **A cleanly-stopped service read as "Running."** Health, repair, the
   tray and the web API each asked `not beat.get("stale")` to decide if
   the service was up. Staleness only means *recent* — a service that
   exits cleanly writes one last heartbeat saying `running: false`, and
   that heartbeat is fresh for the next few minutes. So the health page
   said `Running (pid 13484)` about a dead process, and "Resume" said
   "already running" and started nothing — a button that reports success
   and does nothing. `supervisor.is_running(beat)` is now the one place
   that decides, and `pipeline/test_desktop_service.py` has an AST guard
   (`test_nothing_judges_the_service_running_by_staleness_alone`) that
   fails if any module outside `supervisor.py` goes back to the old
   pattern.

5. **`repair.start-worker` inherited its caller's stdout and hung.**
   `close_fds=True` doesn't cover fds 0/1/2. Capturing the output of a
   repair action that spawns the background service blocked until the
   *service* exited (this hung the verification for this handoff, which
   is how it was found); once the parent exited, the service's next
   `print` hit a pipe with no reader. Streams now redirect to
   `paths.supervisor_log()` instead of inheriting.

   **Bonus, found by the CI run that finally went green rather than by a
   crash:** `repair.autostart`, run from the console twin (as CI and any
   terminal-based support step do), rebuilt the Run key from
   `sys.executable` — which is whichever binary is calling — and
   registered `OWCSCompTracker-cli.exe` for sign-in. One click on
   "Repair automatic startup" would have flashed a console window at
   every future sign-in, the one thing the two-exe split exists to
   prevent. Fixed with `paths.gui_executable()`, the mirror of the
   existing `cli_executable()`. CI's repair step now reads back the Run
   key and the app's own `--check --json` and fails if either disagrees
   with what was just "repaired" — a repair that exits 0 into a worse
   state is exactly the failure mode a green run had been hiding.

### Two things the user asked for directly, done this pass

**"All users will be trusted to edit correctly because it is a
prototype."** This settles the open question the previous handoff
flagged rather than decided. Four routes — review decisions, layout
edits, layout imports, intake — used to refuse to act on an unsigned
request. All four gates are gone. What did **not** go: the *record*.
`webapi.attribute(raw)` returns the name if given, or the literal string
`"anonymous"` if not — never blank, never invented. Refusing a blank name
never verified anything (the field is free text), so removing the
refusal loses nothing; inventing a plausible-looking name to fill the
column would have been the one genuinely harmful option, because it
would put a false attribution into the audit trail the column exists
for. If a future session is asked to tighten this back up, the four call
sites are `review_decide`, `calibration_save`, `calibration_import`,
`intake/submit` in `desktop/owcs_desktop/webapi.py` — all route through
`attribute()` now.

**"Continue making it into an application that can update the website
and application."** Before this pass, "publish" meant regenerating
`assets/data/public_data.v1.js` *inside the installed payload* and
stopping — which updates only what the local control room serves.
Nothing a member of the public could see. New
`desktop/owcs_desktop/website.py` uploads the generated dataset to the
site's repository over the **GitHub Contents API** (stdlib `urllib`
only — no git binary to vendor, no working copy of the repo on a
laptop, no merge to resolve). A GitHub token is a normal vault
credential (`GITHUB_TOKEN`, DPAPI-protected like the others); the repo
and branch are normal settings (`publishRepo` default
`cvree/owcscomp.tracker`, `publishBranch` default `main`).

Safety properties, each with a test that fails without it:

* the demo fixture (`window.OWCS_PUBLIC = window.OWCS_PUBLIC || {…}`) is
  refused **by name**, checked before the generic "does this define the
  global" check — uploading it would replace the live site with sample
  data that looks real;
* every upload is **read back and compared** before being called
  published — "published" means observed, not assumed;
* every attempt (including refused ones) is appended to
  `reports/publish-history.json` — a refused publish is exactly what
  someone looks up later;
* the token never appears in any route's response, in the history file,
  or in an error string — `TestPublish` in
  `pipeline/test_desktop_website.py` checks all three explicitly with a
  canary token string.

`autoPublishToSite` (default **off**) lets the background service finish
the job itself: only for a job whose state is literally `PUBLISHED` (the
pipeline's own gate, never guessed at), only when the setting is on,
only when `website.describe()` says every precondition already holds,
and it never raises — it runs inside the loop that has to outlive every
individual failure, so an unreachable website is a log line, not a
crash. The toggle lives in the Publishing panel next to the manual
button, not buried in Settings.

### A change made and then reverted, on purpose

Tried making `calibrate.html`'s wizard POST a finished layout straight
into the running desktop app (same-origin fetch to
`/api/desktop/calibration/import`) instead of download → re-import by
hand. Backed it out. `pipeline/test_calibrate_web.py::TestItWorksWithoutAServer`
exists specifically so the page's stated promise — *your video never
leaves the browser, this runs with no backend* — is verified rather
than trusted, and it forbids the page from making any runtime network
call at all, full stop. Even though the change would only have fired
when the page detected it was being served by the app itself, weakening
that test to allow it was not worth saving one download-and-reimport
step. What survived from the attempt: a real gap in test coverage
(`calibration_import` was never checked from the *import* side for
stripping `hud_probe`), now closed.

**If a future session wants this convenience**, the honest way to get
it without touching that test: a *separate* page (not `calibrate.html`)
that only exists inside the installed payload and is never linked from
anything served publicly, so "does calibrate.html call an API" stays
true by construction.

### Traps hit this pass, worth not re-learning

* **A test that got its own gate removed started actually writing.**
  Removing the `calibration_save` attribution gate meant a test that used
  to fail at the gate started running past it and rewriting
  `layouts/owcs-demo.json` **in the repository**, because layouts are
  written under `app_root()` and the test hadn't sandboxed that. Two
  unrelated computer-vision suites (`test_ocr_hud.py`,
  `test_slot_localize.py`) then failed against a layout nobody had
  knowingly changed — confusing, because those suites touch nothing
  discussed here. `pipeline/test_release_reproducibility.py::TestTheSuiteLeavesTheTreeClean`
  already existed for exactly this shape of bug (it lists suites to
  re-run and asserts the tree is clean after); `test_desktop_api.py` and
  `test_desktop_website.py` are now in that list. **The lesson
  generalizes: any suite that CAN write to a committed path belongs in
  that guard's list, whether or not it does so today** — "doesn't
  currently trigger the bug" is not the same as "safe."
* **A Windows-shaped test passed on Linux and failed on Windows CI, in
  the same run that was otherwise green.** The autostart regression test
  built its fixture with extension-less filenames
  (`OWCSCompTracker`), which is correct on Linux but not what
  `gui_executable()` looks for on Windows (`OWCSCompTracker.exe`) — so
  the test passed locally and failed in CI against code that was
  actually correct. Fixed by parametrizing the test over both platform
  shapes (pinning `sys.platform` and building the matching filename)
  rather than trusting the host OS to be representative. This is the
  same class of trap the previous handoff already warned about
  ("write tests that assert invariants, not developer-machine
  strings") — a POSIX-vs-Windows filename is the same shape of mistake
  as a POSIX-vs-Windows path.
* **Inno Setup's two message-box functions look interchangeable and are
  not.** `MsgBox` always shows; only `SuppressibleMsgBox` (with an
  explicit default) honours `/SUPPRESSMSGBOXES`. Anything added to
  `[Code]` in `installer.iss` that might run unattended (an upgrade, a
  managed deploy, CI) must use the latter.
* **A "fake runner" test double can go stale the moment production adds
  a kwarg.** Three fakes standing in for `subprocess.run` in test files
  took a narrow, enumerated signature; adding `**paths.PIPE_TEXT` to a
  real call site broke them immediately. A fake for `subprocess.run`
  should accept `**kw` and ignore what it doesn't care about, not
  enumerate every parameter it happened to know about when written.

### What was NOT proven this pass (say so plainly, don't round up)

* **No real VOD was downloaded or processed.** This container's egress
  policy returns 403 for YouTube (`curl -sS "$HTTPS_PROXY/__agentproxy/status"`
  confirms it's a policy denial, not a transient failure). Everything
  about the pipeline, the readiness test, and the publish path was
  proven against the synthetic broadcast the repo's own test suite
  builds with ffmpeg, and — for the site publish — against a *scripted*
  fake GitHub in `pipeline/test_desktop_website.py`. `website.publish()`
  has never been fired at the real `api.github.com`, because that needs
  a real fine-grained token this session doesn't have and shouldn't
  fabricate. If a token is available in a future session, the honest
  next step is one real publish against a scratch repository (not
  `cvree/owcscomp.tracker` directly) to prove the Contents API
  round-trip end to end, before trusting it against production.
* **Nobody clicked through the setup wizard.** The wizard's routes are
  proven wired (`pipeline/test_desktop_pages.py`'s dead-control checks),
  and `--setup` is proven to open it in the frozen bundle, but no human
  or scripted browser session walked API-keys → system-check →
  storage → autostart → readiness-test end to end.
* **A reboot was not literally tested** (CI cannot reboot a runner).
  What's proven is the mechanism: `resume_after_maintenance()` clears a
  maintenance stop when the service next starts, verified by starting a
  fresh `Supervisor()` against a stop flag set with
  `reason=STOP_MAINTENANCE` and asserting the flag is gone and work
  gets claimed.
* **Hero template coverage is still 8–17 of 52 heroes per broadcast
  package.** This is by design, not a regression — templates come only
  from real harvested footage, and an uncovered hero honestly reports
  `UNKNOWN` rather than guessing — but it means detection on an
  uncommon hero pick will legitimately come back unknown until more
  broadcasts are harvested. Not something a code change fixes.

### Working style that got results this pass, worth continuing

* **Build and run the frozen bundle locally before every push**, against
  a scratch `OWCS_HOME` (`export OWCS_HOME=/some/scratch/dir`). This
  caught bugs 3, 4 and 5 above — CI would only have surfaced them after
  a 20+ minute round trip each, and #5 was found because the *local*
  verification hung, not because a test failed.
  ```
  python3 -m PyInstaller --noconfirm --distpath dist --workpath build packaging/owcs.spec
  OWCS_HOME=/scratch dist/OWCSCompTracker/OWCSCompTracker-cli --check
  OWCS_HOME=/scratch dist/OWCSCompTracker/OWCSCompTracker-cli --readiness
  ```
* **Prove a new guard test is non-vacuous before trusting it**: revert
  the fix, confirm the new test fails, re-apply, confirm it passes.
  Every behavioral test added this pass (the encoding round-trip, the
  installer's `SuppressibleMsgBox` check, `is_running()`, the autostart
  console-twin regression) was checked this way, not just written and
  assumed correct.
* **Run the full `pipeline/test_*.py` suite plus `check_packaging.py`
  after every change**, not just the file that changed — the
  layout-rewrite regression above was caught by two suites with no
  apparent connection to what changed.
* **When a direct instruction settles an open question the previous
  handoff flagged, say so explicitly and move on** — don't re-litigate
  it. The trusted-users question was raised, not re-argued, once the
  user confirmed it.

## HISTORICAL (superseded — 2026-07-31, sixth pass) — the site explains itself

> Additive to the fifth pass below. The pipeline worked; the *site* was
> still shaped like the tool that built it. This pass is entirely about
> what a visitor sees and can do.

### 1. The front page was an operator console

`index.html` was the paste-a-link portal, so the first thing a fan met was
a form that cannot work on static hosting, with the actual results (the
verified Nepal map, the swap evidence, the stats) demoted to footer links.

* **`index.html` is now the public front door** (public shell,
  `assets/js/public/page-home.js`): what the site is, the honest size of
  the dataset computed live from `publicComps()` — never rounded up, never
  a "coming soon" — the featured verified map rendered in full (both
  line-ups from real broadcast crops, the confirmed swaps, the winner),
  the five-step explanation, the published limits, and one-line
  descriptions of every surface.
* **The portal moved to `portal.html`**, unchanged in function, with a
  banner saying it is the back office and that reading the data never
  needs it. `intake.html` redirects there; every control-room page gained
  a Portal link; the tests that asserted "index.html is a control-room
  page" now assert it of `portal.html`.

### 2. Nothing defined its own terms

**`how-it-works.html`** is the manual: what "verified" means (reviewed vs
auto-high, and that everything else is withheld rather than greyed out),
the five stages, the evidence chain, the swap rejection ledger, how the
stats are counted, and what the tracker refuses to claim. Its glossary is
rendered by the site's own `P.chipStatus` / `P.chipCapture` / `P.badgeSrc`
helpers, so a label change in `core.js` changes the glossary too — a
glossary that can silently drift is worse than none. It is in the nav on
every public page.

### 3. Getting anywhere took too many hops

Site search lives in `shell.js`: a header button plus `/` and ⌘/Ctrl-K,
indexing matches, teams, heroes, maps, tournaments and the site's own
pages from `public_data.v1.js`. No service, no index artifact.

### 4. Real defects fixed on the way

* **Sample rosters were published as fact.** `players` rows carrying
  `source='sample'` (GEN-TAN1, FLC-DAM2, …) are fixture rows for the
  offline tests; the public export shipped them as if they were real
  line-ups. `export_data.py` now filters them from `_current_roster` and
  from the exported `players` list — a team whose only lineups are
  fixtures exports an empty roster, which is the honest answer. The
  internal control-room dataset (`assets/js/data.js`) is untouched: it is
  allowed to carry its labelled demo. Covered by two new contract tests.
* **A closed search palette covered the whole page.** `.palette` set
  `display:grid`, which beats the UA `[hidden]` rule; found by screenshot,
  fixed with an explicit `.palette[hidden]`.
* **"Score detail unavailable"** now says which part is missing —
  "Twisted Minds won this map. The per-round scoreline was not read from
  the broadcast" — and the empty `– : –` plate is dropped entirely when no
  score exists, so a blank can't read as a zero.
* **The match page hid its own product behind a tab.** The overview now
  carries the line-ups and confirmed swaps; when there are none it states
  the reason, from the same `whyNoComps()` the Comps tab uses.
* **Empty schedule sections cost a screen each.** Live/Upcoming collapse
  to one line, and every match card now says whether its compositions
  exist yet ("✓ 8 verified compositions" / "Captured; detections still
  waiting on human review").
* **Zero-data dossiers read like breakage.** Hero and team pages lead with
  a sentence saying whether anything has been captured, so four zeroes are
  legible as coverage rather than as a loss record. Team "tracking
  coverage" is a readable list instead of red chips whose meaning lived in
  a tooltip. Publisher artwork moved below the evidence sections and is
  size-capped.
* **Webfonts blocked first paint** on every page (a `<link>` to
  fonts.googleapis.com). Now loaded non-render-blocking with a `<noscript>`
  fallback; the CSS already had real fallback stacks.
* The static portal's "no intake snapshot (HTTP 404)" error is now stated
  as the normal state of a hosted copy, with the commands to change it.

### 5. Test + doc state

`test_public_site.py` gained the front-door/explainer contract and a
repo-wide dead-page-link check (every `href="*.html"` in every page must
resolve). `test_public_export_contracts.py` gained the sample-player
rules. README, `docs/AUTOMATION.md` and `serve.py`'s startup banner point
at the new page names.

Two suites fail in a container without `ffmpeg`/`yt-dlp` on PATH
(`test_calibration_tools.py`, and the `worker-doctor` case in
`test_automation_cli_import_isolation.py`) — environmental, unrelated to
this pass; everything else passes plus `check_packaging.py`.


## HISTORICAL (superseded — 2026-07-29, fifth pass) — making the finder actually work

> Additive to the fourth pass below. The fourth pass BUILT the match
> finder; this pass made it work in the two places it didn't.

### 1. The live site could never populate itself

The finder wrote `assets/data/matchfinder.v1.json`, but nothing refreshed
it, so a visitor to the Pages site would forever see "No broadcasts
discovered yet" unless the operator scanned locally and committed. New
**`.github/workflows/match-finder.yml`** runs `find-matches` every 6 hours
(`43 */6 * * *`) plus `workflow_dispatch`, and commits the snapshot when it
changes. A GitHub-hosted runner is also the only place in this system with
real YouTube egress, which is exactly what the finder needs.

Safety: it installs `yt-dlp` for the metadata-only `--flat-playlist` dump
and stages **only** the snapshot — never the DB, the public dataset or a
layout. `--queue-likely` is deliberately NOT used in CI (the job DB is
gitignored runtime state that does not exist on a runner, so queueing there
would write jobs nowhere and imply an approval the workflow has no business
granting). It shares the `owcs-generated-data` concurrency group with
discovery/pipeline/update-data, and validates (`test_match_finder.py` +
packaging) before committing.

### 2. Three real defects the first version had

* **The streams URL was wrong for the one real channel.** The registry's
  `sourceUrl` for `ow_esports_global` is a legacy custom URL
  (`youtube.com/OW_Esports`), and appending `/streams` to that is not the
  canonical form. `channel_streams_url()` now builds
  `/channel/<channelId>/streams` from the confirmed id, which always
  resolves; the sourceUrl is a fallback only.
* **CI would have reset the archive every 6 hours.** The ledger is
  gitignored, so a runner starts with none — every scheduled scan would
  have re-stamped `firstSeenAt` and forgotten every broadcast that had
  scrolled out of the RSS window. `load_ledger()` now falls back to the
  committed snapshot, stripping the per-candidate `job` field (live intake
  state joined at report time; a stale copy must never be re-published).
* **A dead automation DB could have published an EMPTY snapshot over every
  broadcast ever found.** `build_report`'s `JobStore(db_path)` was outside
  the inner guard, so an open failure hit the outer handler and returned
  zero candidates — which the workflow would then commit. The intake-state
  join is optional enrichment now: a store failure costs the `job` field,
  is reported in `sourceErrors`, and never the candidate list.

The test written for that third fix initially passed for the wrong reason
(`JobStore` creates missing parent dirs, so the "unopenable" path opened
fine). It now uses a directory as the DB path, which sqlite genuinely
cannot open — so the guard is actually exercised.

### 3. An always-failing VOD source (found from the operator's Run page)

`owcs-is7ehd0nf84` (CR vs ZETA Korea GF, ObsSojourn POV) was committed
`enabled: true` pointing at `layouts/obssojourn_pov.json`, **which was
never calibrated**. It appeared in the Run dropdown and died at preflight
with "layout not found" on every single run. It is now `enabled: false`
with a `disabledReason` naming the exact `calibrate_source.py` command from
`docs/INGEST-CR-ZETA-KRGF.md` that would enable it.

New packaging check **`check_video_sources`**: an ENABLED source whose
layout file is missing is a HARD FAIL; a disabled one must say why. Proven
to bite — flipping that source back to `enabled: true` fails the gate with
the remedy. This is why the gate is now 31 checks, not 27.

### Pasting a specific broadcast — verified end to end (offline)

`https://www.youtube.com/live/2NE1nq75sv8?si=…` parses to video id
`2NE1nq75sv8`, canonical `watch?v=2NE1nq75sv8`, job
`record:2ne1nq75sv8:source`; every alternate spelling collapses to that one
job and the `si=` tracking param is dropped with a recorded warning. A real
`ingest-link` run stops at `pending-approval` with the exact
`approve-source` command. **The download is NOT refused for a fresh link**:
`check_detection_assets` returns `checked=False` when there is no
`expectedLayoutId`, and layout resolution runs after the download by
design — so template coverage is the ceiling on what detection can NAME,
not a gate on whether the broadcast can be processed at all.

---

## HISTORICAL (superseded — 2026-07-29, fourth pass) — one portal + the auto match finder

> Additive to the three passes below, which remain accurate.

### What this pass was for

The site felt like two websites in one: a marketing landing (`index.html`
with its own nav), a public results site (`shell.js` with a nine-item nav),
and ten operator/lab pages with a third nav. And finding the next broadcast
still meant opening YouTube yourself. This pass collapsed all of it into
**one site with one flow — paste a YouTube link (or click one the finder
found) → calibrated, reviewed comps** — and added a $0 auto match finder.

### The auto match finder (`pipeline/automation/match_finder.py`, new)

Two **permanently free, no-key, no-quota** sources per VERIFIED registry
channel, merged:

* the channel's public RSS feed
  (`https://www.youtube.com/feeds/videos.xml?channel_id=…`) — stdlib
  urllib + xml.etree; ~15 newest videos with title/published/description;
* the channel's `/streams` tab via `yt-dlp --flat-playlist -J` — the full
  livestream archive (bounded by `--limit`), carrying the duration + live
  status RSS lacks.

Every video is scored with the SAME tuned `broadcast_likeness` gate intake
trusts; a promo/guide shows up labeled `unlikely` WITH reasons, never
silently dropped or ingested. The ledger (`data/match_finder.json`,
gitignored operator state) is idempotent and accumulative: re-scans never
duplicate, `firstSeenAt` is never lost, and a broadcast that leaves the
feed window is kept. The static snapshot
(`assets/data/matchfinder.v1.json`, committed) is what GitHub Pages
renders. A dead source is a **recorded** `sourceErrors` row — the other
source still contributes, and the report builder never raises.

Surfaces: `cli.py find-matches [--dry-run|--limit|--channel-url|--json]`;
`--queue-likely` is the agentic mode — every likely broadcast not yet in
the pipeline is registered through the SAME `ingest_link` gate as a pasted
URL (metadata only; nothing downloaded, nothing approved). serve.py adds
`GET /api/matchfinder` (read-only, never 500s) and the allowlisted
`find-matches` action. Only registry channels that are enabled + verified
with a confirmed `channelId` are scanned; `scan_channels()` enforces it.

### The one-portal simplification

* **`index.html` is now the portal**: paste box front and center → auto
  match finder (one **Ingest** button per candidate feeds the exact same
  paste flow — no second code path) → the live pipeline with every human
  gate as a button → links to the result pages. The old marketing landing
  (fake pillars, donation tier, FAQ) is gone.
* **`intake.html` is a redirect stub** to `index.html#pipeline` so old
  bookmarks and printed commands keep working.
* **`shell.js` nav trimmed to 5 result pages + Portal** (Matches,
  Calendar, Teams, Heroes, Stats); Tournaments/Comps/Swaps/Maps moved to
  the shell footer ("More data"). `public.css` no longer hides the admin
  nav entry on desktop — the Portal pill is visible at every width.
  `test_public_site.py`'s "Maps is in the public nav" check was updated to
  "reachable from the shell footer" (deliberate demotion, noted inline).
* The lab pages (run/runs/calibration/sources/admin/…) are untouched and
  reachable from the portal footer under "Advanced tools".

### Verified in a real browser (Chromium + live serve.py, this pass)

18/18 checks: paste box + control-room detection; match finder renders a
seeded 3-candidate ledger with likely/unlikely chips (reasons in the
tooltip), rank order (likely+untracked first), Ingest buttons; **Scan for
new matches** launches the real `find-matches` job from the page, and —
with this sandbox's YouTube egress blocked — the re-rendered panel shows
both source errors verbatim while the ledger keeps its candidates (archive
semantics); pipeline summary + download-auth panel populate; intake.html
redirects; public nav shows exactly MATCHES/CALENDAR/TEAMS/HEROES/STATS/
PORTAL; no real console errors (the only failures are fonts.googleapis.com,
blocked in this sandbox). Full suite: **87 suites green** (86 + new
`test_match_finder.py`, 19 tests) + packaging gate.

### Still true / unchanged

Human gates unchanged everywhere (source, layout, detection review,
publication; `--auto-accept` covers segment identity only). The three open
blockers from the second pass are untouched: harvest
`templates/owcs_nd5lllwdky0/`, fix the CR–ZETA/`owcs_youtube_2026`
placeholder anchors, populate `matches.scheduled_at` (the calendar shows
"time TBA" until then). YouTube egress is still blocked in this sandbox, so
the finder has never been run against the real feed from here — first run
on the operator's machine is `python pipeline/automation/cli.py
find-matches --dry-run`.

---

## HISTORICAL (superseded — 2026-07-29, third pass) — the calendar system

> Additive to the two passes below, which remain accurate.

### What was actually broken

`calendar.html` rendered fine — grid, agenda, navigation and URL state all
worked. The break was upstream, and in two places:

1. **The official calendar never reached the site.**
   `config/owcs_calendar.json` (4 season events with stage windows) was
   loaded by `sync-calendar` into the automation DB's `source_events`
   ledger — and stopped there. `export_data.py --public` had no
   `calendarEvents` key at all, so the public calendar could only show
   matches that had *already been ingested*. It had no idea a stage was
   even running: an August with three live stage windows rendered
   identically to an empty month in 2027.
2. **Every match time was a fabrication.** `matches.scheduled_at` is NULL
   for all 15 rows; the exporter derived `"{date}T00:00:00+00:00"` and
   published it as `scheduledAt` with nothing marking it as derived. The
   UI could not tell a real midnight kickoff from an unknown time.

(The 12 matches missing from the public export are *correct* — they are
synthetic sample fixtures, excluded deliberately. `export-coverage` names
each one.)

### What was built

* **`calendarEvents` in the public dataset** — exported straight from the
  committed config (not the operator's job DB, so a public build never
  needs it), sorted by start date, with `verified` carried through
  **unchanged**. Every current event is `verified: false`, and the site
  now says so on each band rather than laundering seed dates into fact.
* **`timeKnown` on every match** — false when the instant was derived from
  a bare date. The calendar renders "time TBA"; populate `scheduled_at`
  and it becomes a real time automatically.
* **`korea` / `japan` / `global` added to the regions catalog and the
  region-badge CSS.** The official calendar uses regions the match dataset
  never did, so the Korea band was rendering its raw id as a label and
  falling back to an untinted grey.
* **`calendar.html` is now a schedule, not an archive**: official event
  bands per month (with "running now"), a day tint across each stage
  window, upcoming/live/past match states, a **Next up** block, a
  **Today** button distinct from "Latest match", and a default view that
  opens on the current month when the season is live around now.
* **An empty month inside a stage window now says something different**
  from an empty month outside one — "Stage running, nothing tracked yet,
  paste a link in the control room to start one" vs. the flat "no tracked
  matches".

### Verified in a browser (real Chromium, live `serve.py`)

July 2026: 3 event bands, all "running now", all flagged unverified; 31
in-window day tints; today marked; 2 tracked matches; "time TBA" on both
(neither has a real start time). August 2026: "3 official event windows, no
tracked matches yet" + the stage-running empty state. March 2027: the plain
empty state, no bands. With a live + two future matches injected, **Next
up** listed 3 in the right order (live first), rendered real times
(`12:00 PM`, `05:30 PM`) and "time TBA" for the date-only one. No console
errors. 86 suites green; 7 new calendar contract tests.

### Still true

Match *times* remain unknown until something populates `scheduled_at`
(FACEIT sync or the official calendar adapter), and the four event windows
stay `verified: false` until confirmed against the official Overwatch
Esports schedule — which was not reachable from this environment.

---

## HISTORICAL (2026-07-29, second pass) — YouTube ingestion resilience + full browser control

> Supersedes the "match-day autofill" section below, which is still
> accurate about the autopilot loop; this pass fixed what happened when the
> loop actually hit a real YouTube download failure.

### The blocker, precisely diagnosed

`record:nd5lllwdky0:source` failed with `yt-dlp` picking format 398 and
getting `HTTP Error 403: Forbidden`. Three separate defects turned that
into a dead end rather than a retry:

1. **The error was opaque.** `classify_download_error` produced
   `unknown_error` for a media 403, so nothing downstream could tell "the
   signed URL expired" (fixable: refresh / IPv4 / cookies) from "the video
   is gone" (not fixable).
2. **`retry-job` did not restore a runnable state.** It cleared the
   backoff timer and left the job in `RETRY_SCHEDULED` — a state
   `ops.run_one_job` has no branch for. Every retry then reported "no
   automatic action defined", forever.
3. **Nothing proved media bytes could be downloaded** before committing to
   a multi-hour VOD, and nothing checked that the layout could detect at
   all. `templates/owcs_nd5lllwdky0/` **does not exist**, so that job could
   never have produced a composition even with a perfect download.

### What was built

**`pipeline/ytdlp_opts.py`** (new, stdlib-only) owns yt-dlp policy:

* **Explicit local auth.** `OWCS_YTDLP_COOKIES_FROM_BROWSER` (chrome/edge/
  firefox + 4 more, allowlisted), `OWCS_YTDLP_BROWSER_PROFILE`,
  `OWCS_YTDLP_FORCE_IPV4`, `OWCS_YTDLP_IMPERSONATE`, `OWCS_YTDLP_EXTRA_ARGS`.
  **Browser-cookie access is OFF by default** and there is no code path in
  this repo that writes a `cookies.txt` — cookies are read directly from
  the browser by yt-dlp, or not at all. Extra args go through a safe
  allowlist; `--cookies`, `--exec`, `-o`, credential flags etc. are refused
  by name with a reason.
* **Redaction.** Signed googlevideo URLs (a time-limited credential),
  `sig`/`pot`/`token`/`ip` params, cookie specs, browser profile paths and
  every sensitive flag value are stripped before anything is logged,
  written to a job payload, exported, or sent to the browser.
  `video_ingest._run_live` now redacts each child line *before printing it*.
* **Dependency detection with exact remediation** — yt-dlp version **and
  whether the PATH binary matches this interpreter's `yt_dlp`** (the most
  confusing Windows failure: you "update yt-dlp" and nothing changes),
  ffmpeg, ffprobe, JS runtime, `yt-dlp-ejs`, `curl_cffi`. Detection never
  installs or upgrades anything; it prints the command.
* **Classification.** `youtube_media_forbidden`, `youtube_bot_check`,
  `youtube_rate_limited`, `youtube_video_unavailable`, `proxy_blocked`, …
  each with its own remedy, and a `RETRYABLE_CODES` set so an unavailable
  video stops the ladder instead of walking six rungs to the same answer.

**The bounded fallback ladder** (`video_ingest.py`), six rungs, each tried
at most once — no inner retry loop, because re-requesting the same expired
signed URL is exactly how a queue wedges:
`normal` → `refresh-signed-url` (`--no-cache-dir`, forces a fresh player
extraction) → `force-ipv4` → `browser-cookies` → `browser-cookies+
impersonate` → `alternate-format` (≤720p progressive, marked as a quality
downgrade). Rungs 4/5 are inert unless configured, and appear in the record
as explicit **skips** rather than silent absences.

**`media_download_probe`** pulls a few seconds of REAL media through the
same signed-URL path a full download uses and validates it with ffprobe.
Metadata succeeding proves nothing — that is precisely the failure mode
here. The probe reports which rung worked, and `download_full_video`
starts there.

**Partial-file safety.** A `.part` is resumed only when its recorded format
matches (a sidecar `.fmt` file); a rung that overrides the selector
discards unprovable bytes first, because splicing two formats produces a
file that only fails later, at detection. A **complete, valid** download is
never deleted, and `_clear_partial` only ever touches `.part`/`.ytdl`/
`.fmt`.

**State machine.** Failures now record `resumeState`/`failedInState` and
the sanitized `downloadAttempts` ladder; `ops.retry_job` restores the
recorded stage (ARCHIVED for a download failure) **without re-opening the
audited source approval**, and refuses to make an unapproved source
downloadable. The autopilot handles `RETRY_SCHEDULED` itself when the
backoff is due. `link_status` reports the real state — a retry-scheduled
job is never mislabelled ARCHIVED.

**`pipeline/detection_assets.py`** (new) answers "can this layout actually
detect?" BEFORE a byte is downloaded, and `worker.assert_detection_assets`
refuses the download when it cannot. The honest current answer:

| layout | verdict |
|---|---|
| `owcs_jksix_qwc` | **ready** (40 templates, structural `hud_probe`) |
| `owcs_nd5lllwdky0` | templates dir does not exist |
| `owcs_8c105lnzlam` (CR–ZETA) | 21 templates, but the anchor is a self-declared PLACEHOLDER and its PNG is absent |
| `owcs_youtube_2026` | anchor declared but not on disk |
| `owcs-demo` | no `templates_dir` |

Because templates can only be cut FROM the broadcast's own frames, a hard
refusal would be an unresolvable chicken-and-egg — so there is exactly one
explicit escape hatch, `--for-harvest`, which is recorded on the job and is
never the default.

**The website now drives everything.** `POST /api/action` runs one
allowlisted CLI action (retry / autopilot / approve-source / reject-source
/ resolve-layout / approve-layout / propose-identity / accept-proposed /
detect / detect --write / publish dry-run / publish / media-probe /
export-public / intake-export), with a typed name required for every
audited approval and a browser confirm on the irreversible ones.
`GET /api/download-status` feeds a **download-authentication panel**:
yt-dlp version + install match, cookie mode configured or not, JS runtime,
`yt-dlp-ejs`/`curl_cffi`, API-key **presence**, last probe result, live
fallback rung, and per-layout detection readiness. No secret reaches the
browser — a test asserts the profile value never appears in the response.

**A real bug found by testing in a browser rather than assuming:**
`build_action_cmd` returned its label in the tuple slot the handler read as
an *error*, so every single action 400'd. Fixed, and `test_serve.py` now
pins the contract.

### Acceptance run (2026-07-29)

* Full offline suite: **86 suites, 0 failures.** `check_packaging.py` OK
  (27 checks, 8 warnings). `test_release_reproducibility.py` OK.
* `worker-doctor`: **READY** — and now also prints the download stack, the
  resolved auth config and per-layout detection readiness.
* **Real media probe: PASSED** against a reachable host — real `yt-dlp
  2026.07.04` + real `ffmpeg`, 192,962 bytes of genuine 1280×720 media,
  ffprobe-validated, rung `normal`. The full `download_full_video` path was
  also exercised for real (933,136 bytes, then a second call correctly
  REUSED it instead of re-downloading).
* **The probe against `nD5lLLWDkY0` itself: FAILED, environmentally.**
  This container's egress gateway answers **403 to `CONNECT
  www.youtube.com:443`** (`curl "$HTTPS_PROXY/__agentproxy/status"` →
  `connect_rejected`, "policy denial"). That is the environment's network
  policy, not yt-dlp and not the pipeline; it is classified honestly as
  `proxy_blocked` (a distinct code from `youtube_media_forbidden`) with the
  remedy "this host cannot reach YouTube media at all". **No real YouTube
  VOD was downloaded in this environment, and none of the above claims
  otherwise.**
* `retry-job record:nd5lllwdky0:source` → **ARCHIVED** (downloadable stage
  restored), source still `approved` by `connor`, `resumeState=ARCHIVED`,
  1 attempt recorded, `lastErrorCode=proxy_blocked`. The job is
  **recoverable**: on a host that can reach YouTube, `autopilot --job
  record:nd5lllwdky0:source` resumes from exactly there.

### What a real host needs to do next

1. `python pipeline\automation\cli.py worker-doctor` — expect READY.
2. `python pipeline\automation\cli.py media-probe --url "https://www.youtube.com/watch?v=nD5lLLWDkY0"`.
   If it reports `youtube_media_forbidden` or `youtube_bot_check`, set
   `OWCS_YTDLP_COOKIES_FROM_BROWSER=chrome` (or `edge`) and re-run — the
   ladder's rungs 4/5 activate automatically.
3. **Harvest `templates/owcs_nd5lllwdky0/`** — until then that layout is
   correctly refused, and `--for-harvest` is how you download the VOD in
   order to cut them.
4. `retry-job` then `autopilot --job record:nd5lllwdky0:source`.

---

## HISTORICAL (2026-07-29, first pass) — match-day autofill: the free-agent autopilot + browser link intake

> **This is the ONLY authoritative status section.** Every `## HISTORICAL
> (superseded — …)` section below is kept for context and is out of date
> wherever it conflicts with this one. When the code and any document
> disagree, the code wins.

### The decision this pass had to make (and why)

The brief offered a choice: **finish the `owcs-nd5lllwdky0` calibration**
(harvest + label hero templates, re-measure `hud_probe`) **or build the
agentic free-agent workflow**. This environment denies `www.youtube.com`
egress (policy 403, same as the 2026-07-27 pass) and template harvesting
requires real VOD frames — so finishing that calibration here was
*physically impossible*, not merely deprioritized. The agentic workflow was
the only option that is both implementable offline and what match day
actually needs: with it, tomorrow's operator pastes one link per finished
broadcast and the machine does everything that doesn't require human
judgment. The nd5lllwdky0 template harvest remains the top real-host TODO
(unchanged instructions in the 2026-07-27 addendum below) — and because
that layout's anchor is production-level, it covers every Stage 2 Playoffs
broadcast once done.

### What was built — one paste now runs to the first human gate

```powershell
python pipeline/automation/cli.py convert-link --url "<youtube-url>" --requested-by "<you>"
```

**`pipeline/automation/autopilot.py` — the free-agent loop.**
`ops.run_one_job` (2026-07-27) advanced a job by exactly one step and left
the "repeatedly" to an operator retyping `run-job`. `run_autopilot` is that
loop, holding the job's resource lease for the whole pass (re-entrant with
`worker.download_job`'s own acquire/release, never stealing a live lock),
with a no-progress guard and a `--max-steps` cap so it can never spin. It
also closes **two genuine gaps that made URL→comps impossible without a
Python console**, found by walking the state machine end to end:

* **Nothing ever called `segmentation.extract_segment_clip`.** Detection
  hard-requires `extracted_path` (`build_ingest_args` raises "run
  segmentation.extract_segment_clip first"), and no CLI command, worker
  branch, or ops step ran it. The autopilot now extracts every approved
  segment's clip (from the full-resolution source; the proxy refusal is
  unchanged) before attempting detection.
* **Nothing advanced NEEDS_REVIEW → READY_FOR_DETECTION.** After
  `accept-proposed`/`segment-approve`, `run-job` still reported "waiting on
  human review". The autopilot advances when the review is actually done
  (>=1 approved segment, none pending) — a legal edge the state machine
  already declared.

**The human gates are unchanged and test-enforced.** The autopilot stops,
names the gate, and prints the exact next command at: source approval,
layout approval, segment review (without `--auto-accept`), detection
review (**always** — comps never reach production automatically, flag or
no flag), and publication. `--auto-accept` covers exactly one gate
(segment identity): it runs the proposer and accepts through the SAME
`segment_identity.accept_proposed` completeness/blocking gate a human
uses, recording `--accepted-by` in every reviewer note; a refusal there
stops the loop for a human. Nothing got looser — a person just stops
retyping values the machine already proved.

**New CLI commands** (`pipeline/automation/cli.py`): `convert-link --url`
(ingest + autopilot + intake-export refresh in one command — THE match-day
entry point) and `autopilot --job|--url` (re-enter the loop after clearing
a gate). Both import-light (no cv2 at argparse time), both refresh
`assets/data/intake.v1.json` unless `--no-export`, both end with the same
honest summary (`state / outcome / steps / BLOCKED / next command`).

**`intake.html` is now the site prototype that takes new links.** With the
local control room (`pipeline/serve.py`) the page detects the API, enables
a paste form, POSTs `/api/intake/link`, tails the convert log live from
`/api/status`, and re-renders from the new `GET /api/intake` (the LIVE
report built by the same `build_intake_report` the CLI uses, so page and
CLI can never disagree). On static hosting (GitHub Pages) it stays
read-only by construction: the form only builds the exact `convert-link`
command to copy, and the committed `intake.v1.json` snapshot renders as
before. New serve endpoints: `GET /api/intake` (never 500s) and
`POST /api/intake/link` (offline URL validation via the SAME
`link_intake.parse_link` — a bad paste is refused with its stable code and
nothing launches; intake jobs get a 4-hour timeout instead of the default
30 minutes because a full-VOD download is legitimate work).

**Verified in a real browser this pass** (Playwright/Chromium against a
live `serve.py`): control-room mode detected, form enabled, a real POST
launched `convert-link`, the live log streamed to completion, the panel
re-rendered with the job at its honest gate; static mode (plain
`http.server`) showed the read-only fallback and the correct command
preview. Also verified end-to-end offline via CLI: paste → DISCOVERED →
approve-source → ARCHIVED → download attempt → classified network failure
(this sandbox's 403) → RETRY_SCHEDULED with `retry-job` as next command.

### Tests

New `pipeline/test_automation_autopilot.py` (23 tests: every human gate
stops the loop — including detection review WITH `--auto-accept`; stage
chaining; auto-accept propose→accept→advance and gate-held refusal;
extraction runs once and its failure is a visible blocker; no-progress
guard; live locks never stolen; CLI wiring via real subprocesses).
`pipeline/test_serve.py` extended (live report shape; refused pastes launch
nothing; canonical-URL argv; `--auto-accept` opt-in; intake timeout). Full
suite green: **85 suites** + `check_packaging.py`.

### Honest gaps / next blockers (match day, 2026-07-30)

* **Hero templates for `owcs_nd5lllwdky0` still don't exist** — detection
  on Stage 2 Playoffs broadcasts will honestly report
  `NEEDS_TEMPLATES`/UNKNOWN slots until a human harvests + labels them on
  the real host (`build_hero_templates.py`, ~30 min with the calibrated
  crops). Do this BEFORE the matches if comp autofill is wanted same-day.
* **No real download ran here** (egress-denied sandbox, again). The loop
  downstream of the download is offline-proven; the Windows worker
  validation steps in `docs/AUTOMATION.md` are unchanged.
* `--auto-accept` still requires the identity proposer to succeed (OCR
  consensus, roster match); a blocked/incomplete proposal stops for a
  human by design.
* Detection review and publication remain manual by design — the autofill
  ceiling is "evidence-backed candidates ready for one human yes".

---

## HISTORICAL (superseded — 2026-07-27) — URL-only intake to audited public data (Phases 1-8)

> Superseded only in its "next steps": the Phases 1-8 architecture below is
> still exactly what runs — the 2026-07-29 pass added the autopilot loop,
> the `convert-link`/`autopilot` commands and the browser link intake ON
> TOP of it, and closed the extraction/review-advance gaps it left.

### The headline: an operator now pastes ONE link

```powershell
python pipeline/automation/cli.py ingest-link --url "<youtube-url>"
```

That is the whole intake. No match id, channel id, video id, team names or
layout id from the operator — every one of those is either derived from the
URL and its public metadata, resolved automatically from evidence later, or
left honestly `UNKNOWN` for a human to fill in with a named reason.

### What was built this pass

**Phase 1 — URL intake + authorization** (`pipeline/automation/link_intake.py`)
Canonical parsing of every YouTube spelling (`watch?v=`, `youtu.be/`,
`/live/`, `/embed/`, `/shorts/`, `/v/`, `youtube-nocookie`, `?t=`/`#t=`
timestamps, playlist + tracking params) down to ONE video id, ONE canonical
URL and ONE deterministic job key. Pasting the same broadcast in five
spellings attaches to the same job and records each paste in an audit
history — it never creates a second job. YouTube metadata retrieval;
automatic approval only for a channel in the VERIFIED
`config/broadcast_channels.json` registry; everything else blocks on
`approve-source --confirm`, which records who approved it, when and why. A
metadata failure (no key, quota, network, deleted video) still records the
link and refuses auto-approval — evidence you don't have can't authorize
anything. Broadcast-likeness warnings reuse the existing tuned
`broadcast_matching.broadcast_likeness` gate, so a promo/guide/Shorts upload
is flagged even on the official channel.

**Phase 2 — full-VOD acquisition + 360p scan proxy** (`worker.py`,
`video_ingest.py`)
Duration is probed BEFORE any bytes are fetched, then a duration-aware disk
preflight refuses up front when the estimated 720p footprint (bitrate ×
duration × 1.5 safety, including the proxy) will not fit — with the numbers
behind the refusal recorded on the job. One resumable 720p download
(`--continue`, ONE pinned format so a resume stays valid; a killed download
resumes rather than restarts). Full media metadata: sha256, duration,
resolution, codec, container, source URL, format selector, yt-dlp/ffmpeg
versions, timestamps. Then ONE local 360p scan proxy: every scanning pass
(gameplay classification, OCR, layout fingerprinting, segmentation) reads the
proxy; detection and clip extraction read the full-resolution original and
`extract_segment_clip` REFUSES a proxy path outright. A proxy failure never
loses a good multi-hour download — it is recorded as a classified proxy error
and `scan_path_for` returns `None` rather than silently downgrading.

**Phase 3 — layout resolution + honest segmentation**
(`pipeline/automation/layout_resolver.py`)
Broadcast fingerprinting across representative frames, scored with the SAME
structural HUD probe (`gameplay_state.probe_hud`) production detection
trusts: a layout that belongs to this broadcast reproduces its own chip-row +
portrait geometry, a foreign one scores 0. Automatic reuse of a committed
layout above the score bar and with a clear margin; ambiguity between two
equally-good layouts goes to a human instead of a coin flip; no match at all
falls through to `calibrate_source.py`, whose OWN confidence floor is
enforced unchanged — below it, a HARD refusal, and `approve-layout` will not
publish a calibration the calibrator itself refused. Marker harvesting saves
a representative frame per broadcast state; `round_emblem`/`highlight` have
no automatic classifier and are always reported missing rather than
fabricated. **A real defect was fixed here**: segmentation required an
`anchor` template, and the one fully-proven layout (`owcs_jksix_qwc`) has
none — so it could not segment its own broadcast at all. It now prefers the
structural probe (matching `ingest_map.py`) and falls back to the anchor
template, strengthening rather than loosening the gameplay-state rules.
Candidates carry three spread thumbnails and a per-reason rejection tally.

**Phase 4 — automatic segment identity** (`map_identify.py`,
`player_identify.py`, `pipeline/automation/segment_identity.py`, `intake.html`)
Map name by OCR consensus against the catalog, with mode taken FROM the
catalog rather than OCR'd independently (a second weaker signal could only
disagree with itself); team consensus per side; side continuity tracked by
chip-row hue so a mid-window side swap is DETECTED and blocks the side
assignment; chronological map order; nameplate OCR against the match roster.
A nameplate matching nobody becomes a recorded CANDIDATE — there is no code
path that creates a `players` row. Ten slots hold ten distinct people, so a
duplicate makes BOTH slots `UNKNOWN`. Every signal carries
`{value, source, confidence, reason, evidence}`, is mirrored into
`ingest_findings`, and every disagreement becomes a named review task.
`accept-proposed` approves a segment from its proposal in one action, through
the SAME `approve_segment` gate, and refuses a blocked or incomplete
proposal. `intake.html` is the read-only operator panel: stage, exact next
command, segment timeline, thumbnails, proposed vs human-confirmed values,
blocking reasons, and the accept/edit/split/merge/reject commands.

**Phase 5 — template coverage, honestly** (`pipeline/template_bootstrap.py`)
Coverage is measured against the FULL roster, not against what happens to
exist. The real numbers today: `templates/owcs_jksix_qwc` covers **8 of 52
heroes (15.4%)**, `templates/owcs_8c105lnzlam` 7/52, the shared
`templates/` 17/52. Every uncovered hero is named; detection reports UNKNOWN
for them and never guesses. Existing sets are REUSED, never re-harvested.
Official hero art is used ONLY to propose a cluster label — never written
into a template set, because an official render is not a broadcast HUD
portrait. Low-margin clusters are surfaced for human review. Provenance is
recorded per template file. Packaging now HARD-FAILS a detection-capable
layout with no resolvable `templates_dir`, and hard-fails a template
filename matching no hero id (detection would load it as a phantom hero).

**Phase 6 — supporting match facts** (`pipeline/score_read.py`)
Map scores read as a PAIR under temporal consensus and a monotonicity rule
(a score never decreases; a read that would is discarded with its reason).
Winners DERIVED from the final score, never OCR'd separately; a level score
yields no winner. Series score read from the between-maps card and
cross-checked against established map winners — a contradiction is reported,
not resolved. Best-of inferred only when the evidence forces it. Map order
and VOD timestamps from segment windows. `operator_value` records a
human-supplied fact as `source='operator'` with their name, so it can never
be mistaken for a measurement.

**Phase 7 — production export completeness** (`pipeline/export_data.py`)
The production export now carries every contract the pages and docs require:
`mapResults`, `heroStints`, `rejectedSwaps`, `compFrequency`, `compWinRate`,
`heroPickRates` (pick/win/swap), `teamHeroPools`, `teamMapRecords`,
`mapStats`, `modeStats`. Every aggregate is computed from the approved comp
snapshots IN THAT FILE, after provisional blocking, so it can never include a
withheld match — and a test recomputes them from the file's own rows to catch
drift. `provisional_reasons` is the explicit gate: a match with an
incomplete ingest run publishes its calendar facts and NO maps,
compositions, swaps or bans, with the reason recorded in
`meta.withheldMatches`. Win rates are `null` (unknown) rather than `0` when
nothing is decided. Production/fixture switching was already correct and is
now test-enforced across every public page.

**Phase 8 — workflow + release reliability**
`discovery`, `pipeline` and `update-data` all write `data/owcs.sqlite`,
`assets/js/data.js` and `assets/data/public_data.v1.js` but used THREE
different concurrency groups, so they could race and clobber each other's
commits — they now share one `owcs-generated-data` group. `pipeline.yml`'s
layout default was the explicitly-labelled PLACEHOLDER starter profile
(guessed rectangles, no `hud_probe`), which produced confident-looking
garbage; it now defaults to the one calibrated package. The
`REPLACE_WITH_INTERNAL_MATCH_ID` placeholder video source is gone, and a test
stops another from being committed. `test_release_reproducibility.py` builds
a fresh `git archive`, extracts it to a different path, runs the packaging
gate + worker diagnostics + the CLI there, verifies no absolute path or drive
letter is baked into any committed artifact, verifies every layout's
templates and markers exist in the extraction, and re-runs a known detection
from the clean extraction.

### Two real bugs fixed along the way

* **Segmentation could not run on the only proven layout** (Phase 3, above).
* **Publication was permanently blocked by its own gate.** `publish.py` ran
  `validate_data.py --strict`, which treats WARNINGS as failures — and this
  project's warnings are its normal steady state ("10 map(s) have replay
  codes but no tracker comp yet (these are the manual-correction queue)").
  Publication was therefore impossible for as long as any map was
  un-processed, i.e. always, and a real error could not be distinguished from
  the backlog. Errors still refuse publication; warnings are surfaced in the
  result.

### Honest gap — no real VOD was downloaded this pass

The environment's egress policy denies `www.youtube.com` (a policy `403`, not
a flaky network). Everything above is implemented and offline-tested, and the
calibration→approval path, the detection regression, and the packaging gate
all run for real. **No real YouTube VOD was fetched and no new match went
through the loop end to end.** The exact Windows commands to finish that
validation on a real host are in `docs/AUTOMATION.md` under "Real-host
validation".

### Database migration

`ingest_findings` is rebuilt in place (SQLite cannot ALTER a CHECK
constraint) to widen its `kind` and `status` vocabularies for the Phase 4/6
findings. Additive, idempotent, no row rewritten — see
`db._widen_ingest_findings`.

### New CLI commands

`ingest-link`, `link-status`, `approve-source`, `resolve-layout`,
`approve-layout`, `propose-identity`, `accept-proposed`, `segment-split`,
`segment-merge`, `intake-export`.

---

### Addendum (same day, separate pass) — new capture target `owcs-nd5lllwdky0` + two resolution-scaling bugs fixed

Landed alongside the intake work above and fully compatible with it: a new
real broadcast registered as a capture/calibration target, run live
end-to-end on the Windows worker (real `yt-dlp`/`ffmpeg`/network). Capture,
calibration and evidence only — **zero comps written**. The two bug fixes
below are in shared code (`capture.py`, `frame_filter.py`) and therefore
apply to the `ingest-link` path above as well.

#### The load-bearing lesson: an anchor must be match-state INVARIANT

Worth reading before calibrating any future broadcast, because it is silent
when you get it wrong. The first anchor cut for this layout was the centre
round-state row, which on the calibration frame reads `0  0%  <lock>  0%  0`
(Control map, 0-0, pre-unlock). That readout **is match state** — on an
Escort map mid-series the same region reads `STOP THE PAYLOAD … 1 / 2`.
Tested against a genuine full-HUD frame from a *different match* ~1h20m
later in the same VOD, the anchor scored **-0.15** and `frame_filter`
rejected real gameplay as `no-hud`. Nothing errored; the run just reported
0 crops, which reads exactly like "that window wasn't gameplay".

It was only caught by deliberately testing the layout against a **different
match in the same VOD** rather than the one it was calibrated on. Do that
every time.

The anchor is now the persistent broadcast chyron
`OWCS 2026 | STAGE 2 | PLAYOFFS`. Measured across 15 real frames spanning
four broadcast states:

| frame state | score | verdict |
|---|---|---|
| live gameplay, Control map 1 | 0.92 – 1.00 | accept |
| live gameplay, Escort map 4 (1-2) | 0.82 | accept (**was -0.15**) |
| intro / map-pick card | -0.10 – 0.17 | reject |
| post-event champions graphic | -0.03 | reject |
| team WIN card | -0.01 | reject |
| REPLAY | 0.06 | reject |

`min_score` 0.55 sits in the gap. Rejecting replays matters — a replay
renders a full HUD showing a **past** comp.

Consequence: because the anchor is production-level rather than
match-level, `layouts/owcs_nd5lllwdky0.json` is **reusable for every match
in this VOD and for other VODs from the same OWCS 2026 Stage 2 Playoffs
production**. A new broadcast from that production needs only a new source
row, not a fresh calibration. `test_owcs_nd5lllwdky0_source.py` now asserts
the anchor stays off the centre HUD, sits in the upper chrome band, and
keeps a wide margin, so an over-fitted anchor cannot quietly return.

Also corrected by this: live gameplay starts ~**0:40:30**, not after
0:40:50 — the old anchor was rejecting real gameplay and made the intro
look longer than it is. `--fast` caps the window to 30s, so
`--start 0:40:00 --fast` samples only intro frames and honestly reports 0
crops; use `0:41:00` for a window that lands on play.

Added a new real broadcast as a saved automation-capture/calibration target
and ran the full capture → filter → layout-debug → crop-evidence pipeline
against it live on this machine (real `yt-dlp`/`ffmpeg`, real network —
this session's environment could reach YouTube, unlike some prior
sandboxed sessions noted below). **No hero comps were written — capture,
calibration, and evidence only, as scoped.**

**Source slug**: `owcs-nd5lllwdky0` — `data/sources/video_sources.json`,
VOD `https://www.youtube.com/watch?v=nD5lLLWDkY0` ("OWCS 2026 | NA/EMEA |
Stage 2 Playoffs Day 3"). Shows up in `sources.html`, the `run.html`
source dropdown (verified live in a real browser against
`pipeline/serve.py`), and the exported `assets/js/data.js` /
`OWCS_DATA.videoSources` — confirmed both by an offline test and by
inspecting the live DOM.

**Exact test commands** (both run clean on this Windows machine):
```
python pipeline/run_owcs_auto.py --source owcs-nd5lllwdky0 --start 0:40:00 --end 0:40:40 --every 10 --fast --force
python pipeline/run_owcs_auto.py --source owcs-nd5lllwdky0 --start 0:40:00 --end 0:41:00 --every 10 --height 1080 --force
```

**40:00 was honestly intro, not gameplay.** At ~40:24 the broadcast is on
the match intro / map-pick screen (Geekay Esports left, a Twisted
Minds-style pink-fist logo right, "Lower Final", "FT3", 0-0, pick/ban
icons) — confirmed by actually viewing the extracted frame. The smoke-test
run over 0:40:00-0:40:30 correctly produced **0 crops**: the (now-real,
see below) anchor template rejected all 3 frames with `no-hud`, and the
report says so plainly rather than fabricating hero-slot evidence.

**First usable gameplay HUD window: 0:41:00-0:41:30.** Tried the exact
nearby windows the brief suggested; frames at 41:00/41:10/41:20 all show
both team HUD rows (Twisted Minds vs Geekay Esports, Control map, "First
to 3") with all 10 hero portraits. That run: **3/3 frames pass the
gameplay filter, 30/30 crops produced, 0 skipped.**

**Layout status: calibrated, not placeholder.** `layouts/owcs_nd5lllwdky0.json`
started from `layouts/owcs_jksix_qwc.json`'s geometry (same event, Stage 2
Playoffs Day 2 — a same-production seed, not a blind guess) but
`slots_a`/`slots_b`/`anchor` were then measured against this VOD's own
real frames: chip/portrait cell edges located by HSV color-cluster
detection on the ability-charge chips, cross-checked against one
distinctively-colored (saturated yellow) portrait, iterated visually via
`build_layout_debug.py` + `build_crop_report.py` against the real captured
frame until every box hugs a portrait. `hud_probe` is still the unverified
`owcs_jksix_qwc` seed (round-tracking geometry) — out of scope for this
pass, called out explicitly in the layout's own `_comments`.

**Crops: verified, by eye, not just by count.** Reviewed enlarged montages
of all 10 slots across all 3 frames. Team A boxes are clean throughout.
Team B boxes at the very start of the window (t=41:00/41:10) catch a
sliver of the neighboring ability-charge-percentage chip text along with
the portrait — a real, honestly-observed imprecision at this VOD's ceiling
resolution (640x360 — see below), not hidden. Boxes stay in bounds after
scaling at 640x360, 854x480 (both real fallback resolutions this VOD
actually returned across runs), and native 1920x1080 — covered by an
offline test.

**Detection: did not run — templates don't exist yet.** Every report
honestly shows `detect: skipped — no hero templates for layout`. Building
`templates/owcs_nd5lllwdky0/` is out of scope for this pass (capture/
calibration/evidence only, per the brief).

**A real, load-bearing capture-reliability finding for this VOD**: its
DASH video-only formats (h264 135/298/299, VP9, AV1 — itags that flow fine
for other sources per this file's own prior notes) either **stall** or
**403** on `--download-sections` for this specific video, confirmed by
probing formats 135/298/299 directly. Only the muxed 640x360 progressive
format (itag 18) reliably section-downloads. `run_owcs_auto.py`'s existing
fallback ladder already handles this correctly and honestly — `--height
1080` still lands on 640x360, and the run report says so explicitly
(`requested <=1080p · actual 640x360 ⚠ lower than requested`), with every
attempted format + outcome in the "Capture attempts" table. This is a
property of the VOD/account, not a bug — nothing needed fixing there.

**Two real bugs were found and fixed** while getting the anchor template
to actually work at this VOD's resolution (both affect every source, not
just this one):
* `pipeline/frame_filter.py`'s `filter_frames` never scaled the layout to
  the frame's actual size before scoring the anchor/replay/reject
  templates — it used the layout's native-1920x1080 rect directly against
  whatever resolution the clip actually downloaded at (640x360, 854x480,
  ...), so any anchor always scored ~0 the moment a capture fell back to a
  lower resolution (which `--fast` always does, and any stalled/403'd DASH
  rung also does). `pipeline/automation/segmentation.py` already had the
  right pattern (`capture.scale_layout_to_frame` once off the first
  frame); `frame_filter.py` now does the same.
* `pipeline/capture.py`'s `region_score` never resized the template image
  itself to match a differently-sized crop — only `detect.py`'s hero-slot
  matching already did that ("templates cut at one capture resolution
  match at any other"). The same fix now applies to anchor/replay/reject
  templates: `region_score` resizes the template to the crop's exact size
  before `matchTemplate`, a no-op when they already match. Verified live:
  the same real anchor template scored 0.00 against an 854x480 frame
  before the fix (this VOD's format ladder genuinely returned 640x360 on
  one run and 854x480 on the next) and 0.62-1.0 after.

**Tests**: new `pipeline/test_owcs_nd5lllwdky0_source.py` (30 checks —
source registration + export, layout structural validity + in-bounds
scaling at 640x360/854x480/1920x1080, 30-crop fixture-frame evidence, real
anchor template honesty on synthetic gameplay-vs-intro-shaped frames, the
region_score cross-resolution regression, and both documented CLI
commands parsing/resolving correctly). Extended `test_static_pages.py`
(source registered + exported, mirroring the existing owcs-8c105lnzlam
check) and `test_frame_filter_highlight.py` (generic region_score resize
regression, independent of this one source). All pre-existing suites still
pass (see "Package cleanly" below).

**Browser-verified live** against `pipeline/serve.py`: `owcs-nd5lllwdky0`
appears in the `run.html` source dropdown, preflight reports "Ready", a
fast capture launched from the browser streamed its log to completion
without hanging, the report/layout/crops links all opened cleanly, and
`runs.html` links `layout.html` + `crops.html` for every real run. No
console errors on `run.html`/`runs.html`/`sources.html`. One stale
`data/auto_runs.json` record (from an exploratory window whose report
folder was deleted during cleanup) was found and removed so `runs.html`
never links a dead report.

### Honest gaps / next blockers
- Hero templates for this source (`templates/owcs_nd5lllwdky0/`) don't
  exist yet — detection stays `skipped` until a human harvests them from
  the now-calibrated crops (`build_hero_templates.py`), same workflow as
  every other calibrated source in this repo.
- `hud_probe` is still the unverified `owcs_jksix_qwc` seed, not
  re-measured for this broadcast — fine for `run_owcs_auto.py` (doesn't
  use it) but round-tracking (`ingest_map.py`) for this source shouldn't
  be trusted yet.
- The team-B ability-charge-chip text bleed at the very start of the
  gameplay window (t=41:00/41:10) is a real, small imprecision at this
  VOD's 640x360 capture ceiling — acceptable for calibration evidence, but
  worth another pass if a higher-resolution capture of this VOD ever
  becomes downloadable (it currently isn't: DASH formats stall/403 for
  this specific video).
- No match/team pairing, no `ingest_map.py --write`, no comps — entirely
  out of scope for this pass by design.

---

## HISTORICAL (superseded — 2026-07-26) — Closed-loop beta: worker, segmentation, detection wiring, publication (Phases E/F/G/I)

Everything below this section down to the next `## CURRENT STATUS` marker is
historical context; when it conflicts with this section, this section wins.
Full detail in `docs/AUTOMATION.md`'s "Beta Sprint — Phases E/F/G/I" section.

Built the remaining pieces the prior Phase A-D3 passes explicitly deferred:
the self-hosted worker (download + metadata capture, reusing `video_ingest.py`/
`download_vod_clip.py` unchanged), assisted map segmentation (candidate
generation reusing `capture.py`'s existing HUD-anchor classifier, full
review-action CRUD, ffmpeg extraction), wiring an approved segment into the
existing `ingest_map.py` detector/swap system (unchanged — this pass only
drives it automatically), and human-gated publication (`process-approved-job
--publish`: promote, regenerate + validate the export, packaging/secret/
media checks, a scoped commit + push — PR/CI/merge/Pages stay the existing
flow). One job now travels the whole loop: `ARCHIVED` ("ready") ->
`DOWNLOADING` -> `DOWNLOADED` -> `SEGMENTING` -> `NEEDS_REVIEW` ->
`READY_FOR_DETECTION` -> `PROCESSING` -> `NEEDS_REVIEW` -> `APPROVED` ->
`PUBLISHED`, plus a new explicit `CANCELLED` terminal state. New CLI:
`create-job`, `list-jobs`, `show-job`, `claim-job`, `release-job`,
`retry-job [--force]`, `cancel-job`, `reset-stale-lock`, `resume-job`,
`run-job`, `job-coverage [--save]`, `worker-run`, `segment-list`,
`segment-approve`, `segment-reject`, `detect-job [--write]`,
`process-approved-job [--publish]`. New read-only ops dashboard:
`beta-ops.html` (fed by `assets/data/job_coverage.v1.json`). 94 new offline
checks across 5 new test suites + extensions to 5 existing ones — see
`docs/AUTOMATION.md` for the full list.

### Honest gap — no real match was processed end-to-end this pass

This session's sandboxed environment has an egress policy that explicitly
denies `www.youtube.com` (confirmed via the proxy's own diagnostics — a
policy `403`, not a flaky network) and ships no `ffmpeg`/`yt-dlp`/`opencv`
by default (installed for this session only, to run the tests). Every piece
above is built and offline-tested — `worker-run` was smoke-tested live
through the real CLI with a real `yt-dlp`/`ffmpeg`, hit the real network
boundary, and failed safely with a classified error — but **no real VOD was
downloaded and no real match went through the loop**. That needs the
self-hosted Windows worker machine this repo's docs already point at for
every prior real-VOD ingestion. Next session, on that machine:

```
python pipeline/automation/cli.py create-job --match <id> --video-id <id> \
    --source-url <official-vod-url> --channel-id UCiAInBL9kUzz1XRxk66v-gw \
    --team-a <id> --team-b <id> --layout-id <layout-id>
python pipeline/automation/cli.py worker-run --worker-id <name> --max-jobs 1
# repeat worker-run / run-job as the job advances through SEGMENTING,
# review with segment-list / segment-approve, detect-job, detect-job --write,
# then: python pipeline/automation/cli.py process-approved-job --job <id> --publish
```

---

## HISTORICAL (superseded — 2026-07-26) — Phase D3: official hero presentation assets

Everything below this section down to the next `## CURRENT STATUS` marker is
historical context; when it conflicts with this section, this section wins.
Full detail in `docs/AUTOMATION.md` ("Phase D3").

Every one of the 52 public hero ids now has a real, authoritative portrait,
full artwork, and icon — sourced from Blizzard's own official hero pages
(overwatch.blizzard.com/en-us/heroes/<slug>/), never a guess. Separate from
(and never blended with) the pre-existing evidence-only broadcast-crop
portraits: those still mean "this hero was actually detected being played
in a tracked match"; the new official art means "this is what the hero
looks like," used only on encyclopedia-style surfaces.

**52/52 resolved.** All 52 heroes turned out to be real, currently-live
Overwatch heroes (the real game kept shipping new heroes past training
cutoff, through mid-2026) — confirmed live via web search before writing
any fetch code. Three real naming quirks in Blizzard's own CMS were found
and handled explicitly (never patched with a blanket guess): CMS revision
suffixes (`Juno_v2`, `Mei_02` — direct match tried first so a hero whose
real name itself ends in a number, `Soldier: 76`, is never mistaken for a
revision-suffixed file), diacritics (`Torbjörn`/`Lúcio` normalize to match
Blizzard's ASCII filenames), and a pre-release dev codename (Wuyang's asset
is filed under `Aqua.png`, independently corroborated by outside reporting
at reveal time — recorded explicitly with full provenance, never silently
masked).

New: `pipeline/build_hero_official_assets.py` (fetch + portrait/artwork/icon
generation + WebP, idempotent, `--dry-run`/`--hero-id`/`--force`), a new
`heroOfficial` section in `asset_manifest.json` (role, curated aliases,
source, attribution, usage note, dimensions, hash), a new `A.heroOfficialFace`/
`applyHeroOfficial` resolver in `assets.js` (same monogram placeholder
`heroFace()` already uses — the intentional unknown-hero fallback — swapped
for the real portrait once resolved), a new "Official presentation" panel
on `hero.html`, and official portraits on `heroes.html`'s "not yet sighted"
cards. `pipeline/test_hero_official_assets.py` (23 checks, offline).

AVIF explicitly `null` (same documented limitation as the Phase D2 team
logo pipeline — no AVIF encoder in this stdlib/existing-deps environment).
~11MB of committed image assets (52 heroes × portrait/artwork/icon × PNG/
JPG/WebP).

### Honest gaps / next blockers
- No hero currently needs a human review pass (52/52 resolved) — the
  `KNOWN_CODENAMES` override table exists for the one case (Wuyang) that
  needed it; a future new hero release may need a similar one-line addition
  if Blizzard's CMS ever files an asset under an unrevealed codename again.
- `aliases` is a small, deliberately conservative curated list — most
  2026-era heroes have no separately-documented civilian name and correctly
  show an empty aliases list rather than a guessed one.

---

## HISTORICAL (superseded — 2026-07-25) — Phase D2.1: production team population, verified logos, match export repair

Everything below this section down to the next `## CURRENT STATUS` marker is
historical context; when it conflicts with this section, this section wins.
Full detail in `docs/AUTOMATION.md` ("Phase D2.1").

**Match export repair.** Root cause found and fixed: `export_data.py`'s
`build_public_payload` only surfaced a match via a completed CV ingest run
or `_discovered_window_matches` (required `competition_id`/`lifecycle_status`
set AND a spot inside the rolling discovery window) — a real, evidenced
legacy match with neither (predating the Phase B automation columns) fell
through and silently vanished from the calendar, match directory,
tournament pages, team history, search, and stats. New
`pipeline/automation/match_repair.py` classifies every match's
`fixture_kind` (production vs the 12 `sample:*` demo rows from
`pipeline/sample_data.json` — evidence-based, never guessed) and backfills
`lifecycle_status` only from the match's own pre-existing `status` field
(`final→finished`/`live→live`/`upcoming→scheduled`; `unknown` stays
unresolved for a human). The export gate itself is fixed so a concluded
(`status='final'`) real match is never excluded by the rolling window
(that window governs discovery recency, not export retention) while
synthetic rows stay correctly hidden. `m-cr-zeta-krgf` and `m-cr-zeta-ccuf`
now export; `m01`–`m12` correctly do not. New
`pipeline/automation/match_export_coverage.py` reports exactly why every
excluded match isn't public. New CLI: `match-audit`, `match-repair
[--write] [--coverage]`, `export-coverage`. New `discovery.yml` dispatch
modes: `match-audit`, `match-repair-dryrun`, `export-dryrun`; the `sync`
path now always runs `match-repair --write` (needs no API key) before
regenerating the export. 2 new test suites (`test_automation_match_repair.py`,
`test_match_export_coverage.py`), 34 new checks, all offline.

**Team population.** Ran live against this repo's real `FACEIT_API_KEY`/
`YOUTUBE_API_KEY` GitHub Actions secrets via `workflow_dispatch` on this
phase's branch: 262 real matches exist in the 2 enabled FACEIT competitions
but 0 fall inside the current 30-day window; the verified YouTube channel's
recent uploads are all short-form social clips, not match VODs. Honest
"nothing new today" — no team fabricated to force a different result. The
existing 9 teams (from earlier CV/manual ingestion) remain the complete,
evidenced registry.

**First verified logo batch.** Real primary-source candidates found via web
search (each org's own domain) for the 9 known teams, run through the
existing `team_assets.py` state machine unmodified. **Published** (official
site, ≥150px, all variants): Crazy Raccoon, ZETA DIVISION, Team Falcons,
Spacestation Gaming, Twisted Minds. **Held for a human** (validated but
below a 150px auto-approve bar): NRG (72px), Al Qadsiah (50px). **No
candidate found** (needs a human): Gen.G Esports (site only exposed a
sponsor banner, not their own mark), Quick Esports (rebranded to "Vanir
Quick", ambiguous current identity — never merged on name similarity).
Found and fixed two real bugs surfaced only by actually publishing for the
first time: `build_asset_manifest.py` never recognized a published
candidate (`team_assets.py` writes `assetCandidates[].state=="published"`,
the manifest builder read a flat `sourceUrl` field nothing ever wrote), and
`publish_candidate` wrote Windows backslash paths into `logo_url` — a
browser can never load `assets\img\teams\x\logo.png` — fixed with a
`_site_relpath()` helper, regression-tested.

**Team Coverage dashboard**: `team-coverage.html` gained a 16-filter bar
(needs-review, missing identity/region/FACEIT-id/roster, roster conflict,
missing/candidate/approved/fallback logo, missing broadcast, no captured
maps, historical, unsigned, academy, duplicate-name conflict) plus explicit
FACEIT-id/logo-state columns and a remediation hint per blocking issue.

**Shared asset resolver audit**: confirmed (no changes needed) — a single
`P.teamPlate()` in `core.js` already renders every team logo, used
consistently by all 11 public page scripts.

### Honest gaps / next blockers
- NRG and Al Qadsiah logos need a human to find a higher-resolution
  official source than their site favicons.
- Gen.G and Quick Esports need a human to locate/confirm an official mark
  (Gen.G: find the real brand asset, not a sponsor banner; Quick Esports:
  resolve the Vanir Quick rebrand before sourcing a logo at all).
- The team registry's coarse `region` values ("Asia") don't match
  `config/automation.yml`'s finer regions list (korea/japan/pacific/china) —
  a pre-existing mismatch (not introduced this pass) that surfaces as
  `unsupported` in the coverage report for 4 real, active teams. Needs a
  human to assign each team's correct fine-grained region; not guessed here.
- Real team/match discovery still finds nothing in-window as of this pass —
  rerun `match-repair`/discovery dry-runs periodically; the infrastructure
  is live and will pick up new activity automatically once it falls inside
  the 30-day window.

---

## HISTORICAL (superseded — 2026-07-24) — Phase C: YouTube broadcast discovery

Read-only official-schedule + YouTube broadcast discovery, built on the
Phase A/B spine. Never downloads video, never records, never writes hero
compositions, never enables unattended production linking. Full detail in
`docs/AUTOMATION.md` ("Phase C") and `docs/YOUTUBE-DISCOVERY.md`.

**Update (same day, follow-up branch `claude/verified-owcs-youtube-channel`):**
a live GitHub Actions `mode=verify-channels` dispatch confirmed
`ow_esports_global` — channelId `UCiAInBL9kUzz1XRxk66v-gw` ("Overwatch
Esports"), uploads playlist `UUiAInBL9kUzz1XRxk66v-gw`, 1 quota unit. It is
now the only `enabled: true` / `verifiedStatus: verified` registry entry;
regional channels and China remain disabled exactly as before (no
human-sourced URL / different platform, never guessed).

**Update 2 (same day, branch `claude/phase-c-real-dryrun-fix`):** the first
real `broadcast-dryrun` Actions run found 7 in-window videos but
`videos_scored` came back 0 — diagnosed and fixed. Root cause: dry-run
discovery never surfaced its discovered videos to the matching stage (only
the write-path did, and dry-run never writes), and matching only built
targets from `scheduled_matches` (empty, since `broadcast-dryrun` never runs
`sync_faceit`/`sync_calendar`). Fixed: discovered videos now always flow
into matching regardless of dry-run; matching pools targets from THREE
sources (FACEIT matches, automation-DB source_events, and the always-
available committed calendar seed) so a video is never required to match a
specific FACEIT match; every video now gets one of 7 explicit
classifications so `videosScored == sum(classifications)` always holds —
see `docs/AUTOMATION.md`'s "Phase C real dry-run fix" section. Also fixed
the reported "videos seen: 1000" inefficiency: playlist pagination now stops
at the lookback boundary (+2-day buffer) instead of walking a channel's full
history, and the YouTube client gained a TTL response cache so repeated
dry-runs don't re-spend quota. 8 new tests + 3 extended files, all offline.

**Update 3 (same day, branch `claude/phase-c-broadcast-classification-refinement`):**
the corrected dry-run scored all 7 real videos but classified all 7 as
`event-level-candidate`, including six plainly short-form promotional/
instructional uploads (a 6-second lootbox promo; several 1.5–2.5 minute
tips/perk/patch videos) — a flat +40 official-channel bonus outweighed the
lone −15 short-duration penalty. Fixed with a new `broadcast_likeness()`
pre-filter stage (livestream metadata, duration, tournament/match-format
terms vs. instructional keywords — no single duration cutoff, no hard-coded
title) that runs BEFORE target scoring: an "unlikely" video is classified
`unrelated-official-upload` immediately, never scored against any target.
Also fixed report clarity: candidate video×target PAIR counts were being
conflated with DISTINCT VIDEO counts (e.g. "21" meaning 7 videos × 3
targets, not 21 videos) — `match_broadcasts` now separates
`totalCandidatePairsEvaluated` from `distinctVideos`, and every per-video
result carries explicit `reasons` and `targetsFiltered` (which targets were
excluded and why). See `docs/AUTOMATION.md`'s "Phase C broadcast-
classification refinement" section and `docs/YOUTUBE-DISCOVERY.md`'s
"Broadcast-likeness pre-filter" section. 15 new tests, all offline,
including a sanitized end-to-end regression shaped exactly like the 7 real
videos.

* **C1** `config/broadcast_channels.json` gained sourceUrl/ownershipEvidence/
  uploadsPlaylistId/verificationMethod/verifiedDate/verifiedStatus/
  disabledReason/preferredLayout on every entry + `cli.py verify-channels`.
  `ow_esports_global` is now API-verified (see the Update above); regional
  channels (Korea/Japan/Pacific) and China remain disabled — no
  human-sourced official URL yet / different platform, never guessed.
* **C2** `pipeline/automation/youtube_api.py` — dependency-light Data API v3
  client (channels/playlistItems/videos/search.list), injectable transport,
  quota-unit accounting + exhaustion detection, sanitized errors (the API key
  can never reach a log, cache filename, or exception message), deterministic
  cache keys.
* **C3** `broadcast_discovery.py` — cheapest-path-first discovery (uploads
  playlist before search.list fallback), normalizes upcoming/live/completed/
  archived/VOD broadcasts, rolling 14-day + horizon window, idempotent
  `broadcast_videos` ledger + `broadcast:<video-id>` jobs.
* **C4** `broadcast_matching.py` — explainable additive scoring (channel
  authority, team/competition/title-pattern text match, region/language,
  time proximity/conflict, live status, duration plausibility) into
  HIGH/MEDIUM/LOW bands; HIGH proposes a link (never auto-applied), MEDIUM
  opens a review task, LOW is rejected. One video can link many matches and
  vice versa (`broadcast_candidates`).
* **C6** `coverage.py` gained `build_broadcast_coverage` — 11 explicit states
  (schedule-discovered … published) + an honest `cancelled` bucket, so no
  configured match/event can silently disappear from the report; also
  surfaces quota used, last successful refresh, last source error.
* **C7** `owcs_calendar.py` gained a live `http_fetcher` that resiliently
  parses the official schedule's `__NEXT_DATA__` (Next.js) blob — any parse
  failure degrades to "fetched nothing" rather than raising or fabricating
  match pairings/times; the committed seed stays authoritative.
* New CLI: `verify-channels`, `calendar-dryrun`, `broadcast-dryrun`,
  `discover-broadcasts`. New workflow_dispatch modes on `discovery.yml`
  (read-only, sanitized-artifact output, no video download/recording/comp
  writes ever).
* **4 new test suites** (`test_automation_youtube_api.py`,
  `test_automation_broadcast_discovery.py`,
  `test_automation_broadcast_matching.py`,
  `test_automation_owcs_calendar.py`) + extensions to
  `test_automation_{schema,config,coverage}.py`. All offline, no network/key.

### Honest gaps
- Regional channels (Korea/Japan/Pacific) still have no evidenced official
  URL — `verify-channels` can't resolve an id without one, and none is
  guessed. China stays explicitly out of scope (bilibili, not YouTube).
- No broadcast has actually been discovered/matched yet — that needs a live
  `discover-broadcasts`/`broadcast-dryrun` Actions run now that one channel
  is enabled; production linking stays off regardless (HIGH confidence only
  proposes a candidate, per the roadmap's Phase C scope boundary).
- Phase E (self-hosted recording), F (segmentation), G (detector/layout/
  template automation) and I (auto-publication PRs) are still not built —
  they plug into this spine when they land.

---

## PREVIOUS SESSION (2026-07-23) — "nocturne" public redesign, swap intelligence, asset registry

This session rebuilt the public site into a dark-gothic esports
intelligence surface and shipped the swap-intelligence layer. Everything
below is verified: **all 44 offline suites green** (incl. the new
`test_assets.py`), `check_packaging.py` OK, and every public page
screenshotted in headless Chromium at 1440/820/390 with **zero
non-font/pre-existing console errors** (`docs/screenshots/`).

### 1. Swap + round data exported (real DB rows, nothing derived)
`export_data.py` now writes `heroSwaps` (all temporal-consensus verdicts:
2 confirmed with before/after evidence crops, 8 rejected with reasons) and
per-map `rounds` windows into `public_data.v1.js`. Contract documented in
`docs/PUBLIC_DATA_CONTRACT.md`; the fixture gained matching demo rows.
Evidence paths are dropped to null if the file is missing — the UI can
never render a broken crop.

### 2. Asset registry (never guess, never break)
- `pipeline/build_asset_manifest.py` → `assets/data/asset_manifest.json`:
  audited registry of every team/hero image (source, attribution, dims,
  hash, review status). 14 heroes have verified broadcast-crop portraits;
  the rest are explicit `fallback-monogram`. All 9 teams are explicit
  `fallback-crest` — **no verified official logo could be fetched from
  this sandbox** (network policy blocks all non-registry hosts), so team
  marks render as designed inline-SVG crests. Candidate official sources
  are documented in `assets/data/team_asset_sources.json`; drop a verified
  `assets/img/teams/<id>/logo.png` + source URL and re-run the builder to
  flip a team to `verified-official`.
- `assets/js/public/assets.js`: client resolver — crest SVG (can't 404),
  hero face (real crop or role monogram), role icons, per-team accent
  hues. `core.js` team plates + hero tiles delegate to it.
- `pipeline/test_assets.py` proves every hero/team id in both datasets
  resolves to a real file or an intentional fallback.

### 3. "Nocturne" design system (public.css rewritten)
Near-black blue-black bases, bone-white type, gold/emerald/crimson/violet
accent system, clipped-corner broadcast panels, engraved dividers, noise
+ stained-glass atmosphere, energy-trace card hovers, verified seals.
Every pre-existing selector contract kept (all string-level tests pass
unchanged). Cinzel added as the serif accent face on public pages.

### 4. New public pages (all on the shared shell, all evidence-first)
`calendar.html` (month grid + agenda from real scheduledAt),
`heroes.html` (analytics directory; "not yet sighted" section is honest
absence), `hero.html?id=` (dossier: rates, teams, swap activity,
portrait provenance from the manifest), `comps.html` (distinct verified
lineups grouped by team+heroes), `swaps.html` (confirmed swaps with
crops + the rejected honesty ledger). Nav/footer updated; admin links
moved to mobile menu + footer so the desktop rail never overflows.

### 5. Homepage hero rebuilt (index.html)
The Tracer mascot scene is replaced by the real detection story: the
actual `frame_2394.jpg`, the autocalibrated slot rects drawn at their
true normalized positions, scanline → locate → identify → swap flare →
verdict panel with the real Juno/Lúcio crops → conf 0.817 count-up →
gold seal. GSAP timeline in `assets/js/landing-hero.js` (~6 s, plays
once); reduced-motion/mobile/no-GSAP get the complete static final
state. Landing-only gothic overrides appended to style.css; control-room
pages untouched.

### 6. Scrolling fixed at the root
`motion.js`: ONE Lenis instance guard + ONE GSAP ticker loop
(`gsap.ticker.add(t => lenis.raf(t*1000))`), ScrollTrigger.update from
Lenis' scroll event, ScrollTrigger.refresh on window load, anchors
routed through `lenis.scrollTo`, progress hairline re-measures page
length per frame. `shell.js` no longer spawns its own fallback Lenis
(the second racing instance was the root cause of broken scrolling).
Touch stays native (`syncTouch:false`); reduced-motion never boots the
engine.

### 7. Automation foundation installed (Roadmap Phase A + discovery scaffolding)
New standalone package `pipeline/automation/` — the persistent job/state spine
the *Complete Automation Roadmap* hangs off. Stdlib-only (sqlite3 + a tiny
dependency-free YAML parser), so it runs in the same offline env as CI; it
never writes hero comps. Delivered: the automation job DB
(`schema.sql` — persistent queue, not workflow artifacts), the explicit
`DISCOVERED…PUBLISHED/FAILED` state machine (illegal jumps rejected; failures
retain full context and dead-letter to `FAILED_PERMANENT`, never deleted),
deterministic idempotent job keys (`models.py`), lease locks with heartbeats +
crash-steal (`locks.py`), the operator config `config/automation.yml`, the
curated FACEIT competition + broadcast-channel registries
(`config/faceit_competitions.json`, `config/broadcast_channels.json` — all
placeholder IDs, all disabled by design), and the rolling 14-day completeness
report (`coverage.py`, `cli.py coverage`). Operator CLI:
`python pipeline/automation/cli.py {init-db,config,registries,coverage,status}`.
Six new offline suites (`test_automation_*.py`) all green. Full details +
go-live steps in **`docs/AUTOMATION.md`**. Recording/segmentation/detection/
publication automation are the roadmap's later passes and plug into this spine.

### 8. Phase B — automatic calendar ingestion (FACEIT + official OWCS)
Production discovery pipeline on the Phase-A spine, stdlib-only and fully
offline-tested. `faceit_api.py` (FACEIT Data API client + fact-only
normalizer, injectable transport, response caching, forfeit/cancel/live/
scheduled lifecycle mapping — never comps), `owcs_calendar.py` +
`config/owcs_calendar.json` (official event-level adapter), `reconcile.py`
(B4 warnings, never overwrites), `discovery.py` (idempotent upsert into the
content DB with stable ids `faceit-<matchId>` + alias-safe team resolution,
rolling 14-day + horizon window, per-match broadcast-discovery jobs +
`scheduled_matches` ledger in the automation DB, API-failure retry jobs,
dry-run purity). `export_data.py` now surfaces discovered scheduled matches
into `public_data.v1.js` so `calendar.html` populates (facts before CV, I3);
guarded so a pre-migration DB never crashes the export. New CLI:
`sync-faceit`, `sync-calendar`, `sync-all [--dry-run] [--export]
[--fixture-dir]`. Hourly `.github/workflows/discovery.yml` — safe by default
(dry-run only until registries enabled + `FACEIT_API_KEY` set; opens a
data-update PR only on validated calendar change). Four new suites
(`test_automation_{faceit_api,discovery,reconcile,calendar_export}.py`) green.
Content `matches` gained `lifecycle_status` / `capture_status` /
`competition_id` (additive migration). Details + go-live steps + required
secret in **`docs/AUTOMATION.md`**.

### Not done / honest gaps
- Team logos remain designed crests until a human fetches + verifies
  official marks (see §2 — the pipeline and manifest are ready).
- Phase B registries are placeholder IDs (disabled) and need real FACEIT
  championship ids + the `FACEIT_API_KEY` secret before the hourly workflow
  does anything but a dry-run health check. `config/owcs_calendar.json`
  dates are unverified placeholders.
- Phase C+ (YouTube broadcast discovery), the self-hosted recording worker
  (E), segmentation (F) and auto-publication (I) are not built yet — they
  enqueue onto the same spine when they land.
- CR-ZETA (`m-cr-zeta-ccuf`) still has no `ingest_map.py --write`; the
  new pages will gain breadth automatically when it lands.
- Hero portraits are 96px broadcast crops — sharp at tile size, soft at
  the 120px dossier size; harvesting higher-res crops would fix that.

---

## PREVIOUS SESSION (2026-07-20) — real portraits, clickable teams, Calibration Lab

This session built the "ultimate" autocalibration + stat-viewing layer on top
of the existing pipeline. Everything below is verified live in headless
Chromium (control-room server + all four pages, zero non-font console errors)
and by the offline suite (**36 suites green under Python 3.11**; the only
non-passing suite, `test_calibration_tools.py`, needs a real `ffmpeg` binary
this sandbox lacks — it was already failing before this session for the same
reason).

### 1. Real hero portraits from actual broadcast crops
`pipeline/build_hero_portraits.py` turns the harvested per-source template
crops (`templates/<source>/*.png`) into public portrait assets
(`assets/img/heroes/<id>.png`, 96px) + `manifest.json`. **Honesty rule
enforced in code and tests:** only real broadcast crops are used — the
root-level synthetic starter set is never touched. Each portrait picks the
best variant by a deterministic quality score (nameplate trimmed off, hue
diversity + sharpness floor kill dead/ult/damage-flash states) and records
which exact crop it came from. 14 heroes have real portraits today (the two
calibrated broadcasts' rosters). `export_data.py` attaches `portraitUrl` to
both `data.js` and `public_data.v1.js`; `core.js` hero tiles already render
it, so portraits now show on stats, match, team and calibration pages.
Heroes without a harvested crop still fall back to role-tinted monograms.

### 2. Clickable teams + a real team page
`team.html` + `assets/js/public/page-team.js`: team header (record, region,
tournaments), 4 summary cards (match/map record, heroes fielded, team-map
appearances), a **role-grouped hero pool with portraits and per-hero
evidence links**, and match history — all built from `OWCS_STATS`, so the
same verified-comps-only credibility rule applies unchanged. `teamPlate`
gained an `opt.link` that renders a real `<a>` to `team.html?id=…`; it's
enabled only at call sites NOT already nested inside another anchor (no
`<a>`-in-`<a>`) — match VS band, comps/bans rows, standings, tournament
team cards, and the stats drill-down.

### 3. Stats drill-down (click a hero → per-team breakdown)
Every hero row on `stats.html` is now expandable (click / Enter / Space,
`aria-expanded`, URL-persisted via `?hero=`): it opens a panel with the
hero's real portrait, portrait provenance, and a **per-team pick/W–L
breakdown** with evidence links, computed by the new `S.heroDetail()` in
`stats.js` (same appearances as the pick-rate table, so nothing new is
invented). Meta-snapshot cards became clickable buttons that jump to and
open the matching hero's drill-down, and now carry portraits.

### 4. Calibration Lab (the autocalibration dashboard)
`calibration.html` (control-room shell, in the nav on every control page) +
`pipeline/calibration_status.py` + `GET /api/calibration` & `/api/portraits`
on `serve.py`. For every real source it reports, **honestly, only what's on
disk and in the DB**: layout + native size, auto-calibrator confidence,
`hud_probe` present (without it the gameplay filter reads zero frames),
round-emblem rect, reject-marker count (+ whether the PNGs resolve),
per-source template coverage vs the 52-hero roster (with a bar), calibration
reports found, and ingest-run status counts. Each source is graded
ok / warn / fail with explicit "what's left" reasons and a copy-ready
`calibrate_source.py` command. It also shows the real harvested portraits
with provenance. Works live against the control-room server and degrades to
a `data.js`-derived static view on plain hosting.

### Also fixed (pre-existing, blocked 4 test suites)
`pipeline/ingest_map.py:1076` had a multiline-f-string that only parses on
Python 3.12+ (PEP 701); it made the core ingest module un-importable on
3.11 and broke `test_map_ingestion`, `test_calibration_health`,
`test_ingest_ocr_wiring`, `test_post_unlock_grace`. Rewritten to a 3.11-safe
form (110 checks unblocked).

### New/changed files
NEW: `calibration.html`, `team.html`, `assets/js/public/page-team.js`,
`assets/img/heroes/*` (14 portraits + manifest),
`pipeline/build_hero_portraits.py`, `pipeline/calibration_status.py`,
`pipeline/test_calibration_dashboard.py`.
MODIFIED: `export_data.py` (portraitUrl), `serve.py` (2 endpoints),
`ingest_map.py` (f-string fix), `core.js`/`stats.js`/`page-stats.js`/
`page-match.js`/`page-tournament.js` (links + drill-down),
`public.css` (team/drill/calibration styles), `run/runs/sources/admin.html`
(Calibration nav link), the three affected test suites, regenerated
`data.js` + `public_data.v1.js`.

### Not done / honest gaps (unchanged from before + notes)
- The CR-ZETA match (`m-cr-zeta-ccuf`) still has **no `ingest_map.py
  --write`** — so it does not appear in `public_data.v1.js` yet (only the
  Nepal `m-qad-twis-s2po` match does). Portraits, the Calibration Lab and
  the team/stats drill-downs all work now; they'll simply gain breadth the
  moment CR-ZETA is written. The next-command block below still applies.
- The Nepal broadcast isn't registered as a *source* row in
  `video_sources.json` (only its match/layout exist), so the Calibration
  Lab lists the two registered sources; add a source row if you want its
  card too.
- `ffmpeg` is required for `test_calibration_tools.py` and for any real
  clip work — not present in this sandbox.

---


## HISTORICAL (superseded — 2026-07-19)

**Repo is pushed and in sync with GitHub** (`origin/main` ==
local `main`, nothing uncommitted). A fresh clone gets everything below.
Everything under this section down to the next `## PREVIOUS SESSION`
marker is historical context; when it conflicts with this section, this
section wins.

### What shipped this session (on top of 07-18's Nepal milestone)

* **Evidence pages upgraded to the honest-read standard everywhere.**
  `build_crop_report.py`, `capture_hero_crops.py`, and
  `vision_dashboard.py` all now use `detect.read_slot()` (top hero,
  runner-up, margin, explicit `UNKNOWN` + reason) instead of the old
  bare-score `match_slot()`. Scope note: the *production* accept/reject
  path (`detect.py`'s `read_frame_comps()`/`validate()`, used by
  `hero_overlay_detect.py` → `detections.json` →
  `promote_detections.py` → real `comp_snapshots` writes) still uses the
  old bare-score matcher — user explicitly chose "debug tooling only"
  scope when asked, so that one's a known, deliberately-deferred gap.
* **Every report now includes a hero crop report.** Wired
  `build_crop_report.process()` into `ingest_map.py`'s own report step
  (previously only `run_owcs_auto.py` runs had one), with a
  `name_filter` fix for stale `base*.jpg` leftovers that accumulate in
  a reused `frames_dir` across re-runs, and correct footer nav links per
  caller (`run_report_href`/`layout_href` params on `process()`).
* **`vision_dashboard.py` is now generated automatically**, not just on
  manual invocation — it's step 8/9 in `run_owcs_auto.py`'s pipeline and
  in `serve.py`'s "regenerate evidence" job.
* **Pick-rate stats are real and now visually prominent.** Turned out
  `hero_stints` → derived comp snapshots → `public_data.v1.js` →
  `stats.js` was already correctly wired (not a gap); added a
  role-grouped "Meta snapshot" visual (Tank/Damage/Support columns,
  ranked within role, gold leader marker) to `stats.html` above the
  existing sortable table.
* **Found + fixed a real exporter bug**: `export_data.py`'s
  `build_payload()` used a single **hardcoded** tournament id
  (`"owcs-2026-naemea-s2po"`) and *reassigned* (not appended)
  `tournaments_out` inside the per-match loop — harmless with exactly
  one real match, but it would have silently mislabeled every match once
  a second real match existed. Fixed: `_tournament_id()` derives a slug
  from each match's real `event_name`/`season`/`stage`, and tournaments
  now accumulate in a dict keyed by that id. Verified with a synthetic
  2-tournament test (see session transcript) — no test file covers this
  yet, worth adding `test_export_data.py` if touching this again.

### IN PROGRESS — second real match (Crazy Raccoon vs ZETA DIVISION)

Started ingesting a second real match beyond Nepal, to prove the
multi-match path and give the pick-rate stats real breadth. **Not
finished — this is the actual goal to hand off.**

* **Source**: `owcs-8c105lnzlam` (`video_sources.json`), YouTube VOD
  `https://www.youtube.com/watch?v=8C105lNzLAM`, "Champions Clash Upper
  Finals | OWCS 2026 | Crazy Raccoon vs ZETA DIVISION" (official
  Overwatch Esports channel, 102 min, uploaded 2026-06-03). Confirmed
  from the broadcast overlay itself: **Map 1 is Control, "FIRST TO 3"**
  (best of 5 rounds), OWCS Champions Clash Day 3 Upper Final.
* **Layout is DONE and committed**: `layouts/owcs_8c105lnzlam.json` was
  already calibrated in an earlier session (slots_a/slots_b, real player
  names HEESANG/STALK3R/JUNBIN/CHORONG/VIGILANTE vs
  KNIFE/PROPER/MEALGARU/VIOL2T/SHU). This session added the missing
  **`hud_probe` block** (chip boxes derived from the same
  `chip_x = slot_x - 54` geometry already documented in the layout's
  own `_comments`, verified against a real t=365s frame: all 10 chips
  clear `sat_min=90/val_min=150` with 0.51-0.89 saturated-pixel
  fraction, comfortably above the `MIN_SAT_FRAC=0.25` gate). Without
  this the pipeline read **zero gameplay frames** across a 13-minute
  scan — `hud_probe` is required by `gameplay_state.classify_frame()`
  and this layout never had one.
* **Match record created and committed** (honest, no fabricated facts):
  `matches.id = 'm-cr-zeta-ccuf'`, teams `cr`/`zeta` (already existed),
  `event_name='OWCS 2026 Champions Clash'`, `round='Upper Finals'`,
  `date='2026-06-03'`, `score_a=0/score_b=0/winner_team=NULL` (unknown,
  never guessed). **No `map_results`/`hero_stints`/`ingest_runs` rows
  yet** — `ingest_map.py --write` was never run.
* **Template coverage is partial**: only 7 heroes harvested for this
  broadcast so far (`templates/owcs_8c105lnzlam/`: ball, cass, jetcat,
  lucio, mizuki, tracer, winston — 21 files incl. `.a`/`.b` variants).
  A dry-run scan showed `calibration_health: ok` but
  `full_house_rate: 0.588` — heroes outside these 7 correctly read
  `UNKNOWN` rather than guessing, which means some slots may end up with
  no established `hero_stint` at all until more templates are harvested.
  This is honest incomplete-coverage behavior, not a bug.
* **Round 1 is fully captured and clean**: dry-run over stream offsets
  0–780s found `rounds: [(1, 325, 694), (2, 725, 779‑cutoff)]`,
  `calibration_health: ok`, round 2 starts at 725s but the scan window
  ended at 780s before it finished — **need more footage**.
  `confirmed_swaps: 8`, `rejected_swaps: 58` (temporal consensus
  correctly filtering noise from the template gap, not a red flag).
* **What's NOT committed / won't transfer to a new machine** (all
  gitignored, local-only, and this machine hit real download
  bandwidth contention doing this — expect ~1.1 MB/s per stream, don't
  run concurrent downloads of the same VOD):
  - `work/clips/owcs-8c105lnzlam_map1_v2.mp4` — a full 1080p clip of
    stream offsets 0–1080s (18 min), just finished downloading.
  - `reports/ingest/cr-zeta-ccuf-m1-scan/` — the dry-run scan's
    report/crops/evidence (safe to delete; regenerate anytime).
  - Earlier abandoned attempts (`owcs-8c105lnzlam_map1_full.mp4`,
    `_map1_ext.mp4`) — safe to delete.

#### Exact next steps on the new machine

1. `git pull`, confirm `layouts/owcs_8c105lnzlam.json` has a
   `hud_probe` block and `matches` has `m-cr-zeta-ccuf` (it will, both
   are committed).
2. Re-download the clip (this is the part that doesn't transfer):
   `python pipeline/download_vod_clip.py --source owcs-8c105lnzlam
   --start 0:00 --end 18:00 --height 1080 --out
   work/clips/owcs-8c105lnzlam_map1.mp4` (~660 MB, ~10 min at this
   machine's observed ~1.1 MB/s — budget accordingly, and don't run it
   twice concurrently).
3. Dry-run first to confirm round 2's actual end (it wasn't captured
   before offset 780s in the 13-min version — the 18-min clip *should*
   cover it, but hasn't been dry-run yet):
   `python pipeline/ingest_map.py --clip
   work/clips/owcs-8c105lnzlam_map1.mp4 --clip-offset 0 --start 0
   --end 1080 --layout layouts/owcs_8c105lnzlam.json --source-id
   owcs-8c105lnzlam --ingest-id cr-zeta-ccuf-m1 --match m-cr-zeta-ccuf
   --map-order 1 --team-a cr --team-b zeta` — check the printed
   `rounds:` list. Since this is "first to 3," the map could legitimately
   run past 1080s if it goes 3-2; extend the window and re-download
   further if the last detected round still looks cut off.
4. Decide whether to harvest more hero templates first (via
   `capture_hero_crops.py`'s review workflow against this scan's crops)
   for fuller comp coverage, or accept the partial-coverage result as-is
   — both are legitimate, it's a judgment call on how complete this
   needs to be before writing.
5. `--write` once satisfied, then `python pipeline/export_data.py
   --public` to regenerate `assets/data/public_data.v1.js`, then check
   `stats.html`'s Meta Snapshot and `runs.html`'s Vision Lab card for
   the new ingest — this is what actually proves the multi-match path
   and enriches the pick-rate data.

## PREVIOUS SESSION — 2026-07-18 — GitHub packaging + real hero detection

**The pipeline now processes a COMPLETE map end-to-end and the real data
renders on the public site.** Everything below this section is historical
context; when it conflicts with this section, this section wins.

### Packaged for GitHub (latest)

The repo is now a clean git project ready to publish:

* **`.gitignore`** keeps source/docs/tests/layouts/per-source template
  dirs/schema/public pages/`data/owcs.sqlite`/`public_data.v1.js` and the
  **essential milestone evidence** (`reports/ingest/qad-twis-nepal/`,
  `reports/capture_trial/`, `reports/calibration/owcs-jksix-qwc/`); drops
  the 7 GB `work/` tree, all media, caches, DB sidecars, and the 4.7 MB
  template `_candidates/` scratch.
* **Workflows** (`.github/workflows/`): new **`ci.yml`** (offline test
  suite + `check_packaging.py` + public-export regeneration on push/PR)
  and **`pages.yml`** (static Pages deploy). The pre-existing
  `pipeline.yml` / `update-data.yml` are fixed — the stale
  `layouts/owcs-asia-2026.json` reference is gone and both are now
  **manual-only** (`workflow_dispatch`, no cron/push triggers) so they
  can't race CI or auto-mutate the committed milestone.
* **`pipeline/check_packaging.py`** is the reproducibility gate (template
  dirs, marker assets, DB milestone, evidence-path resolution, page load
  order). `requirements.txt` pins the deps.
* **Portable ZIP**: `owcs-comp-tracker-github-ready.zip`
  (`C:\Users\eppol\Downloads\`) extracts clean and passes
  `check_packaging.py` + the offline suite standalone.
* **GitHub push is the one remaining manual step**: `gh` CLI is not
  installed on this machine and no token is present, so the remote
  repo + push must be done after `gh auth login` (or with a PAT). Exact
  commands are in the final session response and below under
  "Publishing to GitHub".

#### Publishing to GitHub (once authenticated)

```powershell
winget install --id GitHub.cli -e     # if gh is missing
gh auth login                          # interactive: GitHub.com > HTTPS > browser
cd "C:\Users\eppol\Claude Code\owcs"
gh repo create owcs-comp-tracker --private --source=. --remote=origin --push
```

The repo is already `git init`-ed with `main` checked out and one
commit staged/made locally, so if you prefer plain git after auth:
`git remote add origin <url> && git push -u origin main`.

### What is true right now

* **Full-map production ingestion works.** The Al Qadsiah vs Twisted
  Minds **Nepal** map (OWCS 2026 NA/EMEA Stage 2 Playoffs Day 2,
  `https://www.youtube.com/live/jkSiX___Qwc`, stream offsets
  ~30:05–46:18) is fully ingested: 3 control rounds, 299 sampled frames
  (196 hero-readable, 103 skipped with reasons), 1950 accepted slot
  reads, **2 confirmed swaps** (ZOX Juno→Lúcio @39:54 in round 2 and
  @42:55 in round 3), 4 setup-phase comp toggles, 7 rejected suspected
  swaps — all with evidence crops. Map winner recorded: **Twisted
  Minds**. Comps: QAD = Shion/Sym/Mauga/Kiriko/Juno(→Lúcio); TM =
  Sojourn/Sym/D.Va/Lúcio/Kiriko (identities evidenced in
  `work/nepal_labels.json`).
* **Auto-calibration** (`pipeline/calibrate_source.py`): computational
  HUD calibration from multiple frames — HSV blob rows + RANSAC grid fit
  + pixel-evidence verification (temporal stability, hue diversity,
  texture) + cross-side pitch/y agreement; writes a reusable profile
  (native 1080p rects + normalized rects + `hud_probe` + confidence +
  warnings) and an annotated sheet under `reports/calibration/<source>/`.
  Refuses below confidence 0.55 with explicit reasons. Nepal profile:
  `layouts/owcs_jksix_qwc.json` (confidence 0.91).
* **Real gameplay-state filter** (`pipeline/gameplay_state.py`):
  structural chip-row probe (color-agnostic) + portrait-texture floor +
  layout reject markers. The Nepal layout carries three cut-from-broadcast
  markers: `HIGHLIGHTS` banner, `REPLAY` chyron, scoreboard header —
  replays/scoreboards can no longer fake comps.
* **Detector** (`pipeline/detect.py`): ranked candidates + runner-up +
  margin + per-hero scores; `read_slot()` returns UNKNOWN instead of
  guessing. Per-source template sets with any number of state variants
  (`<hero>.v1.png`…): `templates/owcs_jksix_qwc/` (8 heroes × 5
  variants, includes dead/ult states), `templates/owcs_8c105lnzlam/`
  (CR-ZETA regression set, 21 files).
* **Temporal consensus** (`pipeline/ingest_map.py`): per-slot hysteresis;
  a swap needs ≥3 consecutive reads (or 2 strong) spanning ≥3 s, margin,
  AND mean displacement of the old hero's own score ≥0.04 (kills
  dead-portrait lookalikes); a candidate run can't bridge >20 s gaps.
  Round boundaries come from clustering the center point-emblem (lock =
  setup, letter = combat round); side identity is tracked per round via
  chip hue continuity + crossover detection.
* **Staged, idempotent DB writes**: new tables `ingest_runs`,
  `slot_observations`, `map_rounds`, `hero_stints`, `hero_swaps`
  (see `pipeline/schema.sql`). Rerunning the same
  (match, map, detector_version) replaces its own CV rows and never
  touches `manual_override=1` or `status='reviewed'` rows (upserts carry
  WHERE guards).
* **Production public export**: `python pipeline/export_data.py --public`
  writes `assets/data/public_data.v1.js` (`meta.demo=false`) from the DB
  only — comp snapshots derived from approved hero stints with evidence
  chains. All five public pages load it BEFORE the fixture; the fixture
  is now a guarded fallback (`window.OWCS_PUBLIC = window.OWCS_PUBLIC ||
  …`). Static hosting unchanged. The real match renders on
  `match.html?id=m-qad-twis-s2po` (comps, swaps, confidence, evidence
  links) and `stats.html` (pick/win rates from verified comps).
* **Reports**: `reports/ingest/qad-twis-nepal/report.html` (full-map
  report) and `review.html` (every confirmed/rejected change point with
  crops). Calibration sheet: `reports/calibration/owcs-jksix-qwc/`.
* **Tests: 29 suites green** including the new
  `pipeline/test_map_ingestion.py` (calibration, gameplay filter,
  temporal consensus incl. displacement/gap guards, emblem rounds, side
  swaps, idempotent writes, manual-correction survival, public.v1 export
  shape, template/marker packaging, page wiring).
* **ROOT CAUSE of the vanished `templates/owcs_8c105lnzlam/`**:
  `test_pipeline_synthetic.py` used to `rmtree(templates/)` wholesale.
  Fixed — it now only replaces root-level synthetic PNGs, and
  `test_map_ingestion.py` fails loudly if any layout's `templates_dir`
  or marker asset is missing from the repo.

### Machine quirks (still true)

* `yt-dlp` needs `--js-runtimes node` on this machine.
* googlevideo throttles sustained plain-HTTP streams to ~0.7 MB/s and
  403s mid-download on direct URLs; `--download-sections` stalls.
  **What works**: full-file `yt-dlp` download (chunked, ~30 MB/s; loop
  to resume `.part` after 403s — only the map's byte prefix is needed),
  then cut locally with ffmpeg. Full 720p60 VOD kept at
  `work/vods/jksix_298_full.mp4`; Nepal cut at
  `work/clips/nepal_720p.mp4` (clip t=0 ⇔ stream offset 1795 s).

### Repeatable workflow for a NEW VOD/map

1. Download + cut the map window (see quirks above), e.g. to
   `work/clips/<map>.mp4`, noting the clip's stream-offset origin.
2. Calibrate: `python pipeline/calibrate_source.py --clip <clip>
   --times t1,t2,…(6-8 spread gameplay times) --source-id <slug>
   --out layouts/<slug>.json` → review
   `reports/calibration/<slug>/sheet.png`.
3. Harvest templates: `python pipeline/harvest_templates.py --clip
   <clip> --times start:end:10 --layout layouts/<slug>.json --out
   templates/<slug> --cluster` → identify clusters
   (montage + scoreboards/hex panels/killfeed), write
   `work/<slug>_labels.json`, then rerun with
   `--labels … --variants 5`.
4. (Once per broadcast package) cut reject markers
   (HIGHLIGHTS/REPLAY/scoreboard) into `layouts/<slug>-*.png` and add a
   `round_emblem` rect — see `layouts/owcs_jksix_qwc.json` for the
   shapes; recalibration preserves these keys.
5. Ingest: `python pipeline/ingest_map.py --clip <clip> --clip-offset
   <origin> --start <s> --end <e> --layout layouts/<slug>.json
   --source-id <slug> --ingest-id <id> --match <match-id> --map-order n
   --map-id <map> --map-winner <team> --team-a <left-team>
   --team-b <right-team> --every 5 [--write]` (dry-run first; teams/
   match rows must exist — see `m-qad-twis-s2po` insert pattern).
6. Review `reports/ingest/<id>/report.html` + `review.html`.
7. Export: `python pipeline/export_data.py --public` and reload the
   site (`python pipeline/serve.py` → e.g.
   `http://localhost:8000/match.html?id=<match-id>`).

### Honest limitations

* Per-round control percentages (scoreDetail) are not read; map winner
  comes from the operator (`--map-winner`), not OCR.
* Series-level match score isn't ingested (only map 1 of this match).
* Round-boundary times are ±1 emblem-sample (~5 s); round-1 start reads
  ~1940 s (first clean emblem read) vs ~1863 s actual unlock.
* Hero identification for template labeling is human-in-the-loop by
  design (evidence recorded in `work/nepal_labels.json`).
* Nepal capture is 720p; the layout profile is resolution-independent
  but the reject-marker templates are cut at 720p (re-cut if you capture
  at another resolution).

## PREVIOUS SESSION — REAL HERO DETECTION WORKS (P2 gate PASSED)

Mission: analyze the capture reports and make hero detection actually work.
**Result: all 3 captured frames of the CR-vs-ZETA window (6:00-6:30) now
detect all 10 slots correctly — confidences 0.90-1.0, zero quarantines,
crops.html shows 30/30 OK, and the promotion gate classifies 6/6 team
snapshots as HIGH while still writing ZERO comps.** 28 suites green.

### What the report analysis found (root cause)

Viewing the actual frames (the Read tool renders PNGs) showed the
placeholder layout was aimed at the WRONG part of the HUD: A-slot boxes sat
on the empty top banner and B-slots on the map pills, while the real
portraits live in a row of [ult-chip][portrait] cells BELOW the team name
bars (orange chips = team A, blue = team B). Every prior LOW/NO-MATCH score
was measuring wallpaper.

### Layout recalibration (layouts/owcs_8c105lnzlam.json)

Chips located by HSV blob detection + a measured uniform pitch of 47.5px at
854x480 (B side mirrors A: 854-18-46 = B5 chip). Portrait = chip_x+24, y=46,
24x24 @480p -> stored at 1080p native (x54px cells, pitch ~106.8). Verified
by re-rendering layout_debug: every box frames a portrait exactly.

### Hero identification (evidence chain, not guesswork)

The 2026 roster contains 8 heroes past the model's knowledge (anran,
domina, emre, jetpack-cat, mizuki, shion, sierra, vendetta — fetched from
the OverFast API with official portraits + hitpoint tables), so identities
were established from broadcast evidence:
- spectator hex panels (name + HP + portrait): STALK3R/KNIFE = Cassidy
  (250), JUNBIN = Wrecking Ball (725 exactly — unique), PROPER = Tracer
  (175 exactly — unique; portrait confirmed at 90px), MEALGARU = Winston
  (625 + primal 1126 + bubble interior), VIOL2T = Jetpack Cat (225 +
  first-person cockpit-paws POV)
- the mid-round TAB scoreboard (large portraits + role icons): CHORONG =
  Lucio, HEESANG = Tracer, VIGILANTE = Mizuki (dark hood + pale angular
  mask; the a5/b5 art matches no other support; SHU's 250 setup panel
  matches mizuki's 250 total)
- cross-slot correlation on the captured frames proves the mirrors
  (a2<->b1 cass 0.84, a1<->b2 tracer 0.65) and that the live-fight comp ==
  the captured comp (all slots 0.62-0.91 vs a live frame).

FINAL: CR = tracer cass ball lucio mizuki · ZETA = cass tracer winston
jetcat mizuki. (Liquipedia confirms the match: CR 3-1, May 23 2026.)

### Templates + detection changes

- NEW `templates/owcs_8c105lnzlam/` (layout's templates_dir points here;
  the shared synthetic starter set is untouched): 21 real 24x24 crops, up
  to 3 STATE VARIANTS per hero via the loader's .a/.b scheme picked by
  greedy min-correlation (Ball's portrait swaps hamster/mech art mid-game —
  one template per hero is brittle; this fixed 2 false quarantines).
- `detect.match_slot` now resizes templates to the slot size in BOTH
  directions (was: only downsize) — templates cut at one capture
  resolution match at any other; a no-op at equal sizes so the
  detection-regression lock still passes.
- `_ytdlp_dump_json` retries transient probe failures 2x (a live "Video
  unavailable" flake killed a run at the probe step).
- DB reference roster: +8 2026 heroes in sample_data.json (52 total;
  id `jetcat` for Jetpack Cat). Reference data only — still ZERO comps
  (verified: comp_snapshots source='cv' count = 0).

### Downloading around YouTube throttling (important for next session)

Repeated `--download-sections` calls get hard-throttled (stall forever)
after ~6-8 requests/hour. What KEPT working: `yt-dlp --extractor-args
"youtube:player_client=android" -g -f 135` for a direct googlevideo URL,
then `ffmpeg -ss <t> -i <url> -t <len> -c copy` — that's the same strategy
as the pipeline's built-in direct-url fallback. h264 DASH (135) and muxed
(18) flow; AV1 (397) and VP9 (302) stall; 1080p exists only as HLS (301-x)
and is impractical to section-cut.

### Verified end-to-end

`run_owcs_auto --source owcs-8c105lnzlam --start 0:06:00 --end 0:06:30
--every 10 --fast` -> PARTIAL (filter still honestly skipped — anchor
template remains a placeholder by design), detection step OK:
  t=360  A 1.0   B 1.0
  t=370  A 0.952 B 0.965
  t=380  A 0.897 B 0.928
crops.html: 3 frames x 10/10 slots, 30 OK / 0 LOW / 0 NO-MATCH / 0 BAD BOX.
promote_detections dry run: 6 high, 0 needs-review, nothing written.

### Next (unchanged rules)

- The promote gate can now genuinely pass; pairing + `--write` remains a
  HUMAN decision. Filter anchor template still to cut (same-resolution
  crop needed). Templates are per-source; other VODs need their own
  calibration+labeling pass (the workflow above is repeatable).

---

## PREVIOUS SESSION — "uplink" motion system (Lenis + GSAP + Vanta)

Site-wide UI upgrade: both shells now share ONE motion engine,
`assets/js/motion.js`, that makes every page come online like a broadcast
graphics package — without touching the visual identity (navy broadcast
desk, single amber accent) or either shell's architecture.

**Vendored (all local, no CDN at runtime):** `three.min.js` (r134, 601KB),
`vanta.net.min.js` (0.5.24), `ScrollTrigger.min.js` (3.12.5 — matches the
existing gsap 3.12.5) alongside the existing lenis 1.1.14 + gsap core.

**Engine layers** (each optional, each crash-isolated via `safely()`, all
disabled under prefers-reduced-motion or Save-Data):
- **flow** — Lenis smooth scroll on BOTH shells, synced to GSAP's ticker +
  ScrollTrigger; inner scroll regions (`.console-body`) auto-tagged
  `data-lenis-prevent` so the live log keeps native wheel.
- **entrance** — one fast page-load timeline (nav → headline → panels,
  power3, <1s, `clearProps` after). Skips elements owned by the public
  shell's `.rv` reveal system (no double animation).
- **reveals** — below-the-fold `.hud`/`[data-rv]` cards rise in once
  (ScrollTrigger.batch → IntersectionObserver → instant fallback chain).
- **decrypt** — `.eyebrow` / `.hud-kicker` labels resolve from scrambled
  glyphs, once, in view (broadcast-terminal feel).
- **physics** — magnetic primary buttons, ≤1.6° card tilt + spotlight
  tracking on `.hud.lift` / `.card--spot` (fine-pointer devices only).
- **progress** — 2px amber/gold scroll hairline on long pages.
- **ambience** — Vanta NET tactical grid (steel-blue #35507e points,
  transparent background, mouse-reactive) with a fallback chain: WebGL
  probe fails / <760px / reduced motion → the old 2D canvas net → static
  CSS gradient. Public pages get it fullscreen behind `#pub-atmosphere`;
  control room only `index.html` opts in via `<body data-vanta="net">` —
  work surfaces (run/runs/admin) stay calm on purpose.

**Wiring:** 8 control pages load lenis+gsap+ScrollTrigger+motion.js (index
also three+vanta); 5 public pages load the full stack. `shell.js` delegates
ambience/count-ups to the engine but keeps owning the `.rv` contract
(page scripts still call `P.observeReveals(root)`). `ui.js` untouched apart
from coexisting. CSS motion layers appended to both stylesheets
(`.scroll-progress`, ambience holders, hud spotlight, pill transitions,
live-log line entry).

**Verified live** (serve.py + Chromium): engine boots on both shells, Vanta
NET active on WebGL on index + all public pages, Lenis running with the
console excluded, a full fast capture streamed through the upgraded
run.html (PARTIAL in 4s, 8/8 timeline steps, report CTA) — zero console
errors on index/run/runs/tournaments/tournament-bracket/match-evidence/
stats. **28 suites all green** (static-page + public-site suites extended:
engine layers present, WebGL guard + fallback net, vendored files exist,
every page wired, index vanta opt-in, no-CDN rule still enforced).

Note: `three.min.js` adds ~601KB (deferred) to pages that use Vanta; pages
render fully before it loads and work without it.

---

## PREVIOUS SESSION — capture reliability on a real Windows machine

Mission: make browser-driven captures finish reliably. **Verified live on
Windows 11 against the real CR-vs-ZETA VOD (`owcs-8c105lnzlam`,
0:06:00–0:06:30): fresh forced download → full 8-step PARTIAL run in ~9s**,
report + layout.html + crops.html (30/30 slots) + runs.html + export all
green, zero console errors. **28 test suites, all passing on Windows.**

### Root causes found ON a real machine (and fixed)

1. **cp1252 UnicodeEncodeError killed EVERY terminal run** before the
   pipeline even started ('→' in log lines). Fix: `db.utf8_stdout()`
   reconfigures stdout/stderr to UTF-8/replace on import — output can never
   crash a run again. (serve.py runs were unaffected; terminal runs died.)
2. **yt-dlp ignores an installed Node.js** — modern yt-dlp only enables Deno
   by default. Fix: `video_ingest.detect_js_runtime()/js_runtime_args()`
   auto-pass `--js-runtimes node` to every yt-dlp call.
3. **YouTube DASH video-only section downloads stall** (format 397 prints
   'Destination' then zero bytes for the whole guard window) even WITH a JS
   runtime, while progressive/muxed formats flow instantly. Fix: `--fast`
   runs put `best[height<=H]` (muxed) FIRST in the ladder
   (`clip_format_ladder(prefer_muxed=True)`); normal runs keep
   quality-first + the stall guard.
4. **Transient "Video unavailable"** from YouTube killed a run at probe
   (observed once, succeeded seconds later). Fix: `_ytdlp_dump_json` retries
   2x with a 3s wait.
5. **Windows backslashes in generated HTML** (`src="candidates\x.png"`) —
   all relpath-into-HTML sites now emit forward slashes.

### New: preflight (setup problems can no longer fail a run late)

`pipeline/preflight.py` — checks python/ffmpeg/ffprobe/yt-dlp/JS-runtime/
opencv/**database tables**/source/layout/writable-folders, each with an
exact remedy. Wired in three places:
- **run_owcs_auto step 1 of 8** ("preflight"): logs warnings, FAILS the run
  immediately (with remedies) on hard problems, and **auto-initializes a
  missing/blank DB** (schema + heroes/maps/teams reference rows, idempotent,
  never comps) so "no such table: heroes" can't happen at the export step.
- **GET /api/preflight** on serve.py (read-only) → the new **Capture
  readiness panel** on run.html (per-check OK/WARN/FAIL chips).
- CLI: `python pipeline/preflight.py --source owcs-8c105lnzlam` (+`--json`,
  `--fix-db`).

### New: last-resort capture path + full attempt reporting

- `_download_youtube_clip` now walks the format ladder on **errors as well
  as stalls**, records every attempt (`strategy/format/outcome/seconds/
  note`), and after the ladder is exhausted tries **direct media URL
  (`yt-dlp -g`) + plain ffmpeg cut** (stream copy, then re-encode) under the
  same stall guard. Its failure never masks the original error; the original
  exception carries `.attempts`.
- `download_clip` returns `attempts` + actual `resolution` (new
  `probe_clip_resolution` via ffprobe), **deletes a corrupt fresh download**
  (cache can never be poisoned), and reports cached-clip resolution on
  REUSE. Verified live: an 8-byte stub cache is deleted + re-downloaded.
- The run record + report now show: requested vs **actual resolution** (with
  a ⚠ when lower), clip path + reused/fresh, **every capture attempt**,
  frames planned/extracted/kept, layout native + scaled size (factor),
  **crops expected vs actual (10/frame)**, skipped slots with exact reasons,
  detection/export status, preflight table, and the exact next action on
  failure.

### Capture success is now independent of detection

`run_status_of`: detection skipped/error, filter-not-ready, or an
evidence-page problem → **PARTIAL, never failed**. A capture succeeds when
clip + frames + layout debug + crops + export succeed.

### run.html (control room)

Capture readiness panel (preflight chips) · **Start fast capture** /
**Start normal capture** / **Force re-download** buttons · Latest-run box
with **Open latest report / Open latest crops / Rebuild evidence** (uses new
GET /api/latest-run) · 8-step timeline incl. Preflight. No comp-writing
buttons; promote_detections.py untouched.

### Tests

**28 suites all green on Windows** (+`test_capture_reliability.py`, 46
checks: JS-runtime opt-in, muxed-first ladder, preflight DB auto-init +
source/layout checks, ladder-on-error, direct-url fallback + never-masks,
corrupt-download deletion, resolution probe, report contents, status
independence, page markup). test_run_owcs_auto/test_clip_stall updated for
the 8-step contract.

### Exact commands (verified on this machine)

```
python pipeline/init_db.py --with-sample     (or let preflight auto-init)
python pipeline/serve.py                     ->  http://localhost:8000/run.html
   pick owcs-8c105lnzlam · 0:06:00–0:06:30 · every 10 · Start fast capture
python pipeline/preflight.py --source owcs-8c105lnzlam   (readiness in a terminal)
python pipeline/run_owcs_auto.py --source owcs-8c105lnzlam --start 0:06:00 --end 0:06:30 --every 10 --fast --force
python pipeline/run_owcs_auto.py --local work/clips/<clip>.mp4 --start 0 --end 0:00:30 --every 10 --fast
```

### Known limitations

- `--fast` muxed-first usually lands 360p–480p (YouTube's progressive
  formats); normal runs still request DASH quality first and may spend one
  stall-guard window (180s) before falling back on machines where DASH
  sections stall. Actual resolution is always reported.
- Layouts scale automatically for same-aspect sizes (1080p layout → 640x360
  frames, factor reported); aspect mismatches skip per-slot with reasons.
- Detection quality is untouched this session (synthetic starter templates →
  LOW/NO-MATCH on real frames is expected); comps still NEVER auto-written.

---

## PREVIOUS SESSION — primary real VOD + cache safety + comp gate

Set up the first real end-to-end calibration target and the safe path to comps.

**A. New primary real-VOD source** `owcs-8c105lnzlam` (Crazy Raccoon vs ZETA
DIVISION, youtube `8C105lNzLAM`). Reference frame t=0:06:06 (366s) has a clean
10-portrait HUD. Dedicated calibration layout `layouts/owcs_8c105lnzlam.json`
(placeholder rects, ready to nudge). Shows on sources.html, selectable in
run.html. Test command:
`python pipeline/run_owcs_auto.py --source owcs-8c105lnzlam --start 0:06:00 --end 0:06:40 --every 10 --fast --force`

**B. Clip cache safety** (`video_ingest.probe_clip_valid` + InvalidClip;
wired into `download_vod_clip.download_clip`):
- a cached clip is validated (4KB byte-floor + ffprobe video-stream check when
  available) BEFORE reuse; an invalid/corrupt cache (e.g. 8-byte stub) is
  auto-deleted and re-downloaded, never fed to ffmpeg.
- a freshly-downloaded corrupt clip raises `InvalidClip` with a clear message
  ("cached clip invalid/corrupt …"), NOT a misleading "ffmpeg not found".
- probe failures now surface yt-dlp's real stderr; new remedies for SSL/network
  ("could not read vod metadata", "certificate_verify_failed", "sign in to
  confirm") so a network problem no longer reads as "yt-dlp not found".

**C. Safe comp-promotion gate** — NEW `pipeline/promote_detections.py`:
- reads a run's `detections.json`, classifies each per-team snapshot into
  `high` (all 5 slots ≥ threshold AND overall ≥ promote floor AND ≥2 consistent
  consecutive snapshots agree) vs `needs-review`.
- DRY RUN by default: writes `review_queue.json`, ZERO comps.
- writes `source='cv'` comps ONLY with `--write` AND explicit pairing
  (`--match/--map-order/--team-a/--team-b`); idempotent per (frame_hash, team);
  never deletes/overrides manual rows. FACEIT supplies structure only.
- the run report now shows a "Comp promotion (gated — nothing written yet)"
  section with the exact command, shown only when detection actually ran.
- runs.html links `review queue` alongside detections.json.

**Verified end-to-end** (the real VOD download itself can't run in this sandbox
— its TLS proxy blocks YouTube with a self-signed-cert SSL error, which the new
probe remedy explains correctly). Proven with a synthetic 1080p CR-vs-ZETA HUD
clip through the real layout: frames → filter (honestly "not ready", no anchor
template) → detection → 10-slot crop report (20 cells / 2 frames, OK/LOW/
NO-MATCH labels) → layout debug → promote gate correctly writing ZERO comps
(all frames quarantined, honesty invariant holds).

**Tests: 18 suites, all green** (+`test_promote_and_cache.py`: 20 checks for
cache safety + the promotion gate incl. idempotency and manual-override
preservation). Fixture demo verified.

---

## HISTORICAL (superseded) — control-room redesign + YouTube stall fix

Two things landed on top of the previous control-room build:

**A. Full visual redesign** (see the design-system section further down):
one shared `assets/css/style.css` v2 layer + `assets/js/ui.js`; index is now
a real landing/dashboard; run/runs/sources are HUD-styled control surfaces;
generated reports (run report, layout.html, crops.html) share the dark theme.
New offline suite `pipeline/test_static_pages.py`. No pipeline logic changed
by the redesign.

**B. YouTube clip-download no longer hangs.** The real bug: `yt-dlp
--download-sections` prints `Destination: ...` then never sends another byte,
and the old runner heart-beat forever. Fixed in `pipeline/video_ingest.py`:

- `_run_live` gained a **stall guard**: it distinguishes *real byte/frame
  progress* (`_is_progress`) from metadata banners and our own heartbeats. If
  no real progress arrives within `stall_timeout` seconds it kills the whole
  process tree (`_kill_proc_tree`, POSIX process-group / Windows `taskkill
  /T`) and raises `StallTimeout`.
- `_download_youtube_clip` now walks a **format fallback ladder**
  (`clip_format_ladder`) on a stall — simpler/smaller formats that usually
  start flowing (…480p → 720p muxed → `worst`). Only if *every* rung stalls
  does it give up.
- The `No supported JavaScript runtime found` warning is detected
  (`_saw_js_runtime_warning`) and surfaced as concrete setup advice.
- Timeouts thread through: `download_vod_clip.download_clip(stall_timeout=…)`
  → `run_owcs_auto.run_auto(stall_timeout=…)`. `--fast` uses **75s**, normal
  **180s** (`FAST_STALL_TIMEOUT` / `DEFAULT_STALL_TIMEOUT`), tunable via
  `--stall-timeout`. A stalled run gets `runStatus="timeout"` (grouped under
  "Failed" in runs.html, red pill in the report) and a clear remedy: *"YouTube
  section download stalled. Try a local MP4 (--local), another VOD, browser
  cookies, or install a JS runtime for yt-dlp."*
- New offline suite `pipeline/test_clip_stall.py` (22 checks): stalled process
  is killed, heartbeats aren't progress, real progress resets the clock,
  fallback ladder is walked + can recover, `--fast` uses the shorter timeout,
  JS-runtime warning surfaced, run maps stall → timeout status + remedy.

Verified with a fake stalling `yt-dlp` on PATH end-to-end: a `--fast` run
kills each stalled format in ~3s (test) / 75s (default), walks the ladder,
recovers if a later format flows, and otherwise fails as `timeout` with the
remedy — no endless heartbeats. Server stays responsive throughout.

**Test status: 17 suites, all green** (was 16; +`test_clip_stall.py`, and
`test_static_pages.py` from part A). Fixture demo verified.

Docs: `docs/windows-setup.md` gained a JS-runtime section + a "if a clip
download stalls" playbook.

---

## START HERE (new session)

Unzip, then everything runs from the browser:

```
pip install yt-dlp opencv-python-headless   (once; ffmpeg on PATH)
python pipeline/serve.py                     ->  http://localhost:8000/run.html
```

Run page: pick source `owcs-afcxdimpsle`, keep the prefilled 1:30:00–1:30:30
`--fast` window, click **Start run**, watch the live log, then follow the
report link / Runs page. Terminal is no longer required for run / test /
calibrate loops (see docs/control-room.md).

## What this session delivered

1. **NEW `pipeline/serve.py`** — local control-room server replacing
   `python -m http.server`: same static site + local-only JSON API
   (127.0.0.1, stdlib only, argv-list subprocess, ONE job at a time,
   409 on concurrent start). Endpoints: ping / sources / status?since=N
   (incremental live log tail) / run / evidence / test. Jobs are command
   SEQUENCES that stop at the first failure with the exit code in the log.
   This is a local dev tool, not a hosted backend — the public site stays
   static; user explicitly requested browser-driven test/debug.
2. **NEW `run.html`** — the control room page: source dropdown (from the
   API), window/every/height fields, --fast / force / with-audio toggles,
   Start run + Run all tests buttons, dark live-log panel with colored
   heartbeat/error/success lines, status pill, report link extracted from
   the log when the run finishes. Falls back to instructions when the API
   is absent (static hosting still works).
3. **runs.html** — per-run **regenerate evidence** button (appears only when
   the API is up): re-runs build_layout_debug + build_crop_report from the
   run's existing frames_raw, no re-download — the calibration loop.
4. Nav "Run" links; run_owcs_auto's final hint now points at serve.py
   (matching test assertion updated).
5. Fix found by tests: Handler.log_message crashed on int args (404 path),
   killing the connection — now str()-safe and only logs POST /api/ calls.

## Test status

**15 suites, 355 checks, all passing.** New `test_serve.py` (offline: real
ThreadingHTTPServer on an ephemeral localhost port + injected fake process
runner): ping/sources/static serving, 7 invalid /api/run payloads all
rejected 400 with named reasons and ZERO launches, argv built exactly
(--fast / --with-audio opt-in), incremental since=N tail, 409 while running,
evidence 404/400-with-remedy/correct two-command chain, chain stops at first
failing step with exit code, test job includes every suite. Fixture demo OK.

**Live-verified in this sandbox:** real serve.py + real API-driven --fast
run on a synthetic MP4 end to end (7/7 steps, PARTIAL, report link in log),
then API-driven evidence regeneration (layout.html + crops.html rebuilt),
run.html/runs.html served 200.

## Where the project stands vs BLUEPRINT.md

- Phase 1 (runs.html + per-run reports): DONE.
- Download optimization (video-only default, --fast, heartbeat, cache
  states, ext-rename fix): DONE.
- Phase 2 (layout.html + crops.html evidence, validate_layout): DONE code-
  side. **P2→P3 GATE OPEN: needs a real run on a machine with network —
  verify >=3 real frames in crops.html with all 10 boxes on portraits
  (calibrate layouts/owcs_youtube_2026.json via the browser loop).**
- Phase 3 next after the gate: real templates cut from verified crops +
  eval_detection.py measured accuracy. Phase 4 (gated comp promotion)
  after >=95% slot accuracy. Still ZERO comps in the DB (hard rule).

## Environment notes

Author pipeline files via bash heredocs if Edit-tool sync issues appear;
run tests from a /tmp copy (outputs folder can be write-once).

---

# OWCS Comp Tracker — Handoff (Phase 2: calibration & evidence)

## What this session delivered (Blueprint Phase 2)

1. **`validate_layout()`** (build_layout_debug.py) — advisory schema checks:
   5+5 slots, [x,y,w,h] shape, positive sizes, boxes/anchor/replay/score_map
   inside the declared frame size. Surfaced in layout.html, never blocking.
2. **`layout.html` per run** — `write_layout_html()`: validation box
   (green ok / amber warnings), every annotated debug frame embedded, slot
   coordinates, and the exact NO-re-download re-run commands
   (build_layout_debug + build_crop_report --frames-dir <same frames>).
   Standalone `build_layout_debug.py` main() now also emits it.
3. **NEW `pipeline/build_crop_report.py` → `crops.html`** — all 10 slot crops
   per frame (first 8 frames), each cell showing the crop, the best-matching
   hero template image, the score, and an OK / LOW / NO-MATCH pill
   (OK >= layout match_threshold 0.6, LOW >= 0.35 floor). No templates →
   loud "crops only" banner. Out-of-bounds slots degrade PER-SLOT to a
   "BAD BOX [coords] outside WxH frame" cell — verified live: 720p smoke
   frames against the 1080p layout produce exactly 15 BAD BOX cells with
   reasons, and 15 valid crops.
4. **Wired into the auto run** — `_step_debug` now writes annotated images +
   layout.html + crops.html (evidence pages best-effort, non-fatal); step
   detail reports "N annotated, M crops, K layout warning(s)"; run report
   index and runs.html cards link both pages.

## Test status

**14 suites, 352 checks, all passing** (+22: new `test_layout_evidence.py`
covering validate_layout warnings, layout.html contents/commands/links,
crop report with+without templates, BAD BOX degradation, label thresholds,
real `_step_debug` integration, report links). Fixture demo OK. End-to-end
local smoke run verified: run folder now contains
index.html / layout.html / crops.html / crops/ / layout_debug/.

## Calibration loop now (browser-first, per blueprint Phase 2)

```
1. python pipeline/run_owcs_auto.py --source owcs-afcxdimpsle --start 1:30:00 --end 1:32:00 --every 30
2. http://localhost:8000/runs.html -> run -> "layout debug"
3. Boxes off? edit layouts/owcs_youtube_2026.json, then (no re-download):
   python pipeline/build_layout_debug.py --layout layouts/owcs_youtube_2026.json --frames-dir work/auto/<run>/frames_raw --out reports/auto/<run>/layout_debug
   python pipeline/build_crop_report.py  --layout layouts/owcs_youtube_2026.json --frames-dir work/auto/<run>/frames_raw --report-dir reports/auto/<run>
4. Refresh layout.html / crops.html; repeat until all 10 boxes hold one portrait.
```

P2→P3 gate (from BLUEPRINT): >=3 real frames (different maps/teams) with all
10 boxes verified correct in crops.html — needs your machine (real frames).

## Still true / not yet

- Zero comps in the DB; no template tuning; no accuracy chasing (Phase 3).
- Crop scores currently come from the 17 synthetic starter templates —
  informative only, expect LOW/NO-MATCH on real frames until Phase 3.

---

# OWCS Comp Tracker — Handoff (download speed session)

## What this session delivered (on top of Phase 1 below)

**Goal: YouTube window downloads feel fast, visible, and reliable.**

1. **Video-only downloads by default.** `clip_format()` in `video_ingest.py`:
   `bestvideo[height<=H]/best[height<=H]/best` — no audio stream, no merge
   step (the old `bv*+ba` format downloaded audio too; that merge is also
   what produced the `...mp4.webm` filename). `--with-audio` opts back in
   (run_owcs_auto.py + download_vod_clip.py; `--video-only` accepted for
   explicitness on the clip tool).
2. **Ext-append rename fix.** If yt-dlp writes `clip.mp4.webm`, the single
   candidate is renamed back to the expected path so caching + ffmpeg keep
   working (ffmpeg sniffs content, not extension).
3. **`--fast` smoke mode** on run_owcs_auto: caps window at 30s, 480p
   (unless --height explicit), sampling >=10s. Detection then skips with the
   explained resolution reason — expected; the mode proves capture->report.
4. **Heartbeat in `_run_live`:** reader thread + queue (Windows-safe, no
   select); if no output for 12s prints
   `[yt-dlp] still downloading... elapsed Xs (no output for Ys)`.
   `heartbeat_every`/`idle_msg` injectable for tests.
5. **Cache states announced:** `download_clip` logs REUSING (complete clip),
   RESUME (found `.part`), DELETING (--force removes clip + .part).
   `--force` added as alias of `--force-clip` on run_owcs_auto.
6. **Direct no-clip extraction:** intentionally NOT wired into run_owcs_auto —
   per-timestamp remote seeking proved unreliable deep into VODs (prev
   handoff); documented as the explicit fallback instead.
7. **`docs/fast-workflow.md`** — smoke / normal / calibration commands.

Test status: **13 suites, 330 checks, all passing** (+19 this session:
format selection, yt-dlp cmd audio assertions, run_auto with_audio threading,
ext-rename, --fast window/height/every/explicit-height/small-window,
heartbeat fires + no spam, REUSING/RESUME/DELETING cache messages).
Fixture demo OK; `--fast` local smoke run verified end to end incl. data.js.

Real-network commands to verify on your machine (sandbox has no yt-dlp):
```
python pipeline\run_owcs_auto.py --source owcs-afcxdimpsle --start 1:30:00 --end 1:30:30 --every 10 --fast
python pipeline\run_owcs_auto.py --source owcs-afcxdimpsle --start 1:30:00 --end 1:32:00 --every 30 --height 480
python pipeline\download_vod_clip.py --source owcs-afcxdimpsle --start 1:30:00 --end 1:32:00 --out work/clips/test.webm --video-only
```

---

# OWCS Comp Tracker — Handoff (Phase 1: runs.html + per-run reports)

## What this session delivered (Blueprint §4 — Phase 1 complete)

**1. Per-step status records.** `run_owcs_auto.py` now records every step as
`{name, status, detail, out}` in the run record (`steps` array, 7 steps:
probe / clip / frames / filter / detect / layout-debug / export). Statuses:
`ok` / `skipped` / `error` / `failed` / `not-run`. On failure the failing step
is named and all remaining steps are explicit `not-run` — never silently absent.
Run-level label `runStatus`: `ok` / `partial` / `failed` (blueprint §2 labels).
The record also stores `layout` and resolved `height`.

**2. Rich per-run report.** `reports/auto/<run_id>/index.html` is now a real
report: status pill, summary table, colored step table, layout-debug thumbnails
(first 8), error box with a **remedy line** (`remedy_for()` maps yt-dlp/ffmpeg/
seek/window errors to exact next actions), links to detections.json /
layout_debug/ / runs.html. Generated by one pure string-template helper
(`build_report_html`), HTML-escaped, wrapped best-effort (report failure never
kills a run). Reports are produced on success AND failure.

**3. New `runs.html`.** Expandable run cards from `OWCS_DATA.autoRuns`:
run/mode/status pills, window/frames/detection/layout meta, links to the full
report + debug images, `<details>` step table with per-step pills. Client-side
`runStatus` fallback for pre-upgrade records. Empty state shows the exact
commands to run. Nav links added on sources.html and admin.html.

**4. Automation bug fixes found while smoke-testing:**
- **Detection preflight** (`detect_preflight`): before detection runs, the frame
  resolution is checked against the layout's `frame_width/height` and every slot
  box is bounds-checked. Mismatches now yield
  `skipped — frame is 1280x720 but layout expects 1920x1080 — re-run with
  --height 1080 ...` instead of a raw `cv2.resize` assertion crash.
- **Self-consistent default height:** `--height` now defaults to the layout's
  `frame_height` (was hardcoded 720 while the default layout is 1080p — the
  defaults could never produce detectable frames). Explicit `--height` still wins.
- **Export self-reference fix:** the run record is completed (export step, final
  `runStatus`, `finishedAt`) and upserted BEFORE `export_data` runs, so `data.js`
  is never one status behind for the current run (previously the site showed
  6/7 steps and stale status until the *next* run exported). If export then
  throws, the export step flips `ok → failed` in place (no duplicate row) and
  the run downgrades to `failed`.

## Test status

**13 suites, 311 checks, all passing** (was 278; +33 this session:
step records, success+failure reports, remedy mapping, HTML escaping,
report non-fatality, preflight, layout-height default, export self-reference,
export-failure downgrade). Fixture demo verified. End-to-end smoke run
(synthetic MP4, local mode) verified: PARTIAL run, complete 7-step table in
exported `data.js`, confirmed via node against the real `runs.html` contract.

## Files changed

- `pipeline/run_owcs_auto.py` — steps tracking, `remedy_for`, `run_status_of`,
  `detect_preflight`, `_layout_frame_height`, `build_report_html`, safe
  `write_report_index`, height default, export ordering fix.
- `runs.html` — NEW.
- `sources.html`, `admin.html` — nav gained a Runs link (one line each).
- `pipeline/test_run_owcs_auto.py` — +33 checks (see above).

## Verified commands (Windows, real network optional)

```
python pipeline\run_owcs_auto.py --local <clip.mp4> --start 0 --end 0:30 --every 10
python pipeline\run_owcs_auto.py --source owcs-afcxdimpsle --start 1:30:00 --end 1:32:00 --every 30
python -m http.server 8000    ->  http://localhost:8000/runs.html
```
Note: with the height default fix, `--source` runs against the 1080p layout now
download 1080p clips by default. Pass `--height 720` to keep smaller clips
(detection will then be skipped with the explained resolution reason).

## Environment notes (unchanged from previous handoff)

Run tests from a `/tmp` copy; author pipeline files via bash heredocs if the
Read/Edit sync quirk reappears; `outputs` files may be immutable once written.

## Next (Blueprint Phase 2 — do NOT start Phase 3/4 work)

1. Real-machine verification of the two commands above (this sandbox has no
   yt-dlp/network).
2. Phase 2: `layout.html` per-run (extend `build_layout_debug.py`) + new
   `pipeline/build_crop_report.py` → `crops.html`, then calibrate
   `layouts/owcs_youtube_2026.json` against real frames.
   Gate to pass first (P1→P2): both failed and successful runs produce complete
   linked reports — DONE in fixtures; confirm once on a real run.
3. Still zero comps written to the DB; no full-VOD passes (hard rules).

---

## Session update — highlight rejection + detection-regression lock

**Delivered, all offline/deterministic, full suite = 21 suites / 0 fail.**

### 1. HIGHLIGHT / reject-marker frame rejection (installed, feature OFF)
Additive, backward-compatible. New optional layout key `reject` (a LIST of
marker dicts) → banners (HIGHLIGHT/HIGHLIGHTS/POTG) reject a frame the same
way `replay` does. Absent key = feature OFF = unchanged behavior.
- `pipeline/capture.py`: `_load_reject_markers(layout)` + `reject_reason(gray,
  markers)` (the single OCR-extension point — a future `kind:"text"` branch
  plugs in here, no filter rewrite); `is_gameplay(...,rejects=None)` checks
  rejects FIRST (so a banner is caught even without the HUD anchor);
  `scale_layout_to_frame` scales reject rects; `process_video` loads+passes them.
- `pipeline/frame_filter.py`: loads + passes `rejects`.
- `layouts/owcs_youtube_2026.json`: inert `_reject_example` (rename → `reject`
  to activate; still needs a real `-highlight.png` crop cut).
- Tests: `pipeline/test_frame_filter_highlight.py` (24 checks).
- NOT done on purpose: no real highlight template cut, no OCR, feature not active.

### 2. Detection-regression lock (tests only, froze current behavior)
`pipeline/test_detection_regression.py` (43 checks) locks TODAY's detector
before any masked-template work. Reuses `test_pipeline_synthetic` fixtures;
isolated temp templates (real `templates/` untouched); no DB/network.
Freezes: golden read (exact heroes both sides + confidence ≥ threshold),
side orientation (slots_a→a/left, slots_b→b/right; fails on swap), low-confidence
quarantine (blank frame → clear `low-confidence` reason), duplicate-hero
quarantine (behavior lives in `detect.validate`), and a tint-cast invariance
lock (grayscale + TM_CCOEFF_NORMED is tint-invariant on synthetic icons →
scores stay ≥0.9).

**Important nuance for the NEXT session:** the tint test locks the *invariance
property on synthetic icons only*. It is NOT proof that real broadcast team-tint
is handled. The real red/blue broadcast-tint acceptance test needs actual tinted
crops and belongs to the future **masked-template matching** patch (add an alpha
mask to `detect.match_slot` via `cv2.matchTemplate(..., mask=...)`, design ref:
overtrack-cv's tab processor — concept only, AGPL, never copied). When that
patch lands, add a real-crop tint acceptance test alongside these locks.

### Still not done (unchanged hard rules)
No comps written to DB, no full-VOD run, no detection/template/promote/FACEIT/
team-side logic changes this pass.

---

# SESSION: Public site milestone — Tournament Hub, Match Detail, Stats foundation

## What shipped

A complete public fan-facing layer next to (not instead of) the control-room
pages. **5 public pages · 16 new source files · 1 new test suite ·
27/27 suites green · 0 console errors** verified in headless Chromium at
1280px and 380px.

### New public pages
| Page | URL | What it does |
|---|---|---|
| Tournaments | `tournaments.html` | Filterable event index (region/year/tier/status, URL-persisted, reset, count, empty state) |
| Tournament detail | `tournament.html?id=kyoto-inv-2026` | Event header + 8 tabs: Overview, **Bracket**, Matches, Standings, Teams, Maps & bans, VODs, **Capture status** |
| Match detail | `match.html?id=pm-ubsf1` | VS band + 7 tabs: Overview, Maps (typed score widgets), Bans, **Comps**, VOD, **Evidence**, Review |
| Stats | `stats.html` (rebuilt as public) | Region-first segmented control + tournament/team/map filters, sortable hero pick/win table, ban table — verified comps only, every row evidence-linked |
| Matches | `matches.html` (rebuilt as public) | Live / Upcoming / Recent schedule, region filter, capture chips, local-time rendering |

### Architecture decisions
- **Two shells, zero collisions.** Public pages use `assets/css/public.css` +
  `assets/js/public/*`; all control-room pages keep `style.css`/`ui.js`
  untouched (asserted by tests). Nav cross-links both worlds.
- **One data contract.** Everything renders from `window.OWCS_PUBLIC`
  (`assets/data/public_fixture.v1.js`, `meta.demo:true` → visible ribbon).
  Full spec in `docs/PUBLIC_DATA_CONTRACT.md`. `export_data.py` never writes
  the fixture path (tested); a future production export writes
  `public_data.v1.js` with the same shape.
- **Credibility rules enforced in one place.** `OWCS_PUB.publicComps()`
  (core.js): review status ∈ {reviewed, auto-high} only, source ∈ {cv,
  manual} only, manual `overridesId` hides (never deletes) the CV row. The
  fixture deliberately contains a `needs-review` snapshot and the tests +
  a node functional check prove it never renders.
- **Vendored motion, no CDN at runtime:** `assets/vendor/lenis.min.js`
  (v1.1.14) + `gsap.min.js` (v3.12.5). **Vanta was skipped on purpose** —
  it requires three.js (~600 KB); replaced with a ~40-line canvas particle
  ambience in shell.js (20 fps, pauses when hidden, off under
  reduced-motion). React Bits patterns ported to vanilla: spotlight cards,
  count-up numbers, animated tab underline.
- **Design system ("arena"):** navy-charcoal surfaces, Saira Condensed /
  Archivo / IBM Plex Mono, region+source+role color tokens. Signature
  elements: skewed broadcast plates, gold winner path in brackets, teal
  evidence tick on every verified fact. Status chips always glyph+word,
  never color alone. 44px targets, keyboard tabs (arrows/Home/End),
  focus-visible rings, prefers-reduced-motion kill switch.
- **Bracket readability:** upper row = UB rounds + GF with gold winner
  path and "loser → Lower Bracket X" labels; lower row beneath; ≤720px a
  side switcher (Upper/Lower/GF) swaps full-width stacked columns instead
  of squeezing columns. Legend explains every mark.
- **Evidence chain UX:** Match → VOD → Run → frames → approved comps as a
  step chain; run card shows requested vs actual resolution (mismatch ⚠ —
  the 720p fixture run demonstrates it); frames + crops link to the real
  `reports/capture_trial/` assets; Review tab shows exact terminal
  commands and states the site never executes anything.

### Files added
```
assets/css/public.css                assets/js/public/core.js
assets/data/public_fixture.v1.js     assets/js/public/shell.js
assets/vendor/lenis.min.js           assets/js/public/stats.js
assets/vendor/gsap.min.js            assets/js/public/page-tournaments.js
tournaments.html                     assets/js/public/page-tournament.js
tournament.html                      assets/js/public/page-match.js
match.html                           assets/js/public/page-stats.js
docs/PUBLIC_DATA_CONTRACT.md         assets/js/public/page-matches.js
pipeline/test_public_site.py
```
Files modified: `stats.html`, `matches.html` (rebuilt as public pages),
`pipeline/test_static_pages.py` (those two moved to a public-shell
assertion; old-shell coverage otherwise unchanged).

### Tests
- `python3 pipeline/test_public_site.py` — 89 checks: fixture schema +
  referential integrity (bracket feeds, run ids, hero/map ids), typed
  scoreDetail per mode (all 6 modes exercised), comp credibility rules,
  evidence paths resolve to real files, capture ladder honesty
  (incl. resolution-mismatch fixture), page shell/a11y markup,
  demo/production separation, control-room pages untouched.
- All 27 suites pass: `for f in pipeline/test_*.py; do python3 "$f"; done`
- Node functional smoke (manual): publicComps excludes needs-review +
  overridden CV, includes manual override; Tracer 2 picks / 50% WR correct.

### Windows verification
```
cd owcs
for %f in (pipeline\test_*.py) do python %f
python -m http.server 8000
```
Then open:
```
http://localhost:8000/tournaments.html
http://localhost:8000/tournament.html?id=kyoto-inv-2026&tab=bracket
http://localhost:8000/tournament.html?id=na-open-q4-2026        (empty states)
http://localhost:8000/match.html?id=pm-ubsf1&tab=comps           (verified comps + correction)
http://localhost:8000/match.html?id=pm-ubsf1&tab=evidence        (evidence chain + real frames)
http://localhost:8000/match.html?id=pm-groups-forfeit            (forfeit + failed capture)
http://localhost:8000/stats.html?region=asia
http://localhost:8000/matches.html
```

### Known limitations / next milestone
- Hero portraits are role-colored monogram tiles (no hero art in repo);
  `heroes[].portraitUrl` is already supported when assets exist.
- Team logos are deterministic monogram plates; `teams[].logoUrl` supported.
- Teams/Players public pages not built (control-room `teams.html` remains);
  nav intentionally lists only built destinations.
- Production export (`public_data.v1.js` writer in `export_data.py`) is the
  natural next chunk — the contract doc specifies exactly what to emit,
  and the page script-tag swap is one line per page.
- Google Fonts load from CDN with full system fallbacks; fully offline
  environments render with Arial Narrow/system-ui automatically.
