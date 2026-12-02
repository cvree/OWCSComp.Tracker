/* =====================================================================
   OWCS Comp Tracker — app/mapreel.js
   The latest maps, map by map: a sideways reel, newest series first.

   Every card is one map: the map and its mode, both teams with the five
   heroes the community spreadsheet lists for them, the bans, and which
   team won. The winner is bright; the loser steps back. A series is a
   group of cards under one header carrying the date, the event and the
   final score, so the reel reads as a timeline you scroll through.

   It is built to be played with:
     * tap a team or a hero on any card to filter the reel to it, and the
       filters stack (a team AND a hero) and show as chips you can clear;
     * a region row and a search box narrow it further;
     * drag it with a mouse, flick it on a phone, arrow keys on the reel,
       or the ‹ › buttons; a bar under it says how far through you are;
     * every filter is kept in the address, so a view can be shared.

   Source: assets/data/sheet_tiers.v1.js (pipeline/sheet_sync.py), loaded
   only when the reel mounts, so the Teams page paints without waiting on
   it. Spreadsheet observations, untimed: the dates are the schedule's,
   and a date the schedule only estimates is marked with "≈".

   Mount:  P.mapReel.html()  then  P.mapReel.mount(hostElement)
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  if (!P) return;
  const esc = P.esc;
  const SRC = "assets/data/sheet_tiers.v1.js";
  const BATCH = 14;          /* series drawn per batch as you scroll */
  const ROLE_ORDER = { Tank: 0, Damage: 1, Support: 2 };

  /* Each mode has its own hue and glyph, so a reel of cards is not a
     wall of the same grey box. Hues stay off the lime accent. */
  const MODE = {
    Control:    { h: 196, g: '<circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.6" fill="currentColor"/>' },
    Escort:     { h: 28,  g: '<path d="M4 15h11l3-4h2v6H4z" fill="currentColor"/><circle cx="8" cy="18" r="1.8" fill="currentColor"/><circle cx="16" cy="18" r="1.8" fill="currentColor"/><path d="M6 11V7h6v4" fill="none" stroke="currentColor" stroke-width="2"/>' },
    Hybrid:     { h: 268, g: '<circle cx="8" cy="12" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 9h6l2 3-2 3h-6z" fill="currentColor"/>' },
    Push:       { h: 340, g: '<path d="M3 12h10" stroke="currentColor" stroke-width="2.4"/><path d="M12 6l7 6-7 6z" fill="currentColor"/>' },
    Flashpoint: { h: 52,  g: '<path d="M13 2L5 14h6l-1 8 8-12h-6z" fill="currentColor"/>' },
    Clash:      { h: 0,   g: '<path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>' },
  };
  /* Region and stage names come from app/extui.js where a page loads it;
     a map page does not, so these fall back to the same words. */
  const REGION = { na: "North America", emea: "EMEA", korea: "Korea", japan: "Japan", china: "China",
    pacific: "Pacific", asia: "Asia", international: "International", none: "Pre-Season" };
  const regionName = (r) => (P.extRegionName ? P.extRegionName(r) : REGION[r == null ? "none" : r] || r);
  const stageName = (st) => (P.extStageName ? P.extStageName(st)
    : String(st || "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()));
  const modeOf = (m) => MODE[m] || { h: 220, g: '<rect x="5" y="5" width="14" height="14" rx="3" fill="currentColor"/>' };
  const glyph = (m) => '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">' + modeOf(m).g + "</svg>";

  /* ------------------------------------------------------------ data */
  let model = null;
  function build() {
    const T = window.OWCS_SHEET_TIERS;
    if (!T || !T.matches || !T.maps) return null;
    const teams = T.teams || {};
    const name = (id) => (P.team && P.team(id) ? P.team(id).name : teams[id] ? teams[id][0] : (P.anyTeamName ? P.anyTeamName(id) : id));
    const byMatch = new Map();
    T.maps.forEach((m) => {
      const arr = byMatch.get(m.m) || [];
      arr.push(m);
      byMatch.set(m.m, arr);
    });
    const series = [];
    T.matches.forEach((x, i) => {
      const maps = (byMatch.get(i) || []).slice().sort((a, b) => (a.o || 0) - (b.o || 0));
      if (!maps.length) return;
      let wa = 0, wb = 0;
      const cards = maps.map((m) => {
        if (m.w === "a") wa++;
        else if (m.w === "b") wb++;
        return { m: m, after: [wa, wb] };
      });
      series.push({
        x: x, idx: i, cards: cards, score: [wa, wb],
        names: [name(x.a), name(x.b)],
        when: x.t || (x.d ? x.d + "T12:00:00Z" : ""),
      });
    });
    /* Newest series first; inside a series, maps in the order played. */
    series.sort((p, q) => (q.when || "").localeCompare(p.when || "") || q.idx - p.idx);
    model = { series: series, regions: [], name: name, teams: teams };
    /* Most recently active first, counting the cross-region games a
       region's teams played (so Korea sits up top during Asia Stage 3). */
    const newest = (r) => { const i = series.findIndex((s) => inRegion(s.x, r)); return i < 0 ? Infinity : i; };
    model.regions = Array.from(new Set(series.map((s) => s.x.r || "none")))
      .map((r) => [r, newest(r)]).sort((a, b) => a[1] - b[1]).map((p) => p[0]);
    return model;
  }

  const sortComp = (ids) => (ids || []).slice().sort((a, b) => {
    const ra = ROLE_ORDER[P.hero(a).role], rb = ROLE_ORDER[P.hero(b).role];
    return (ra == null ? 3 : ra) - (rb == null ? 3 : rb);
  });

  /* --------------------------------------------------------- filters */
  /* A home region's games include the Asia championship / LAN games its
     teams played — the rule in app/tierstats.js (inRegion), repeated here
     for the pages that do not load it. */
  const HOME = ["na", "emea", "korea", "japan", "china", "pacific"];
  function inRegion(x, region) {
    const teams = (model && model.teams) || {};
    if (P.tierStats && P.tierStats.inRegion) return P.tierStats.inRegion(x, region, teams);
    if (!region) return true;
    if (region === "none") return !x.r;
    if (x.r === region) return true;
    if (HOME.indexOf(region) < 0 || !x.r || HOME.indexOf(x.r) >= 0) return false;
    return (teams[x.a] || [])[1] === region || (teams[x.b] || [])[1] === region;
  }
  const state = { region: "", team: "", hero: "", q: "", map: "" };
  let current = "";   /* on a map's own page: that map, marked on its card */
  function matches(s) {
    const x = s.x;
    if (state.region && !inRegion(x, state.region)) return false;
    if (state.team && x.a !== state.team && x.b !== state.team) return false;
    if (state.q) {
      const n = state.q.toLowerCase();
      if (s.names.join(" ").toLowerCase().indexOf(n) < 0 &&
          !s.cards.some((c) => P.mapInfo(c.m.map).name.toLowerCase().indexOf(n) >= 0)) return false;
    }
    return true;
  }
  /* The hero filter works per map, not per series: a series in which a
     team ran Juno on one map shows that map, not the other four. */
  const cardOk = (c) => (!state.map || c.m.map === state.map) && (!state.hero ||
    (c.m.a.c || []).indexOf(state.hero) >= 0 || (c.m.b.c || []).indexOf(state.hero) >= 0);
  /* With a search that names a map, only that map's cards are shown. */
  const cardSearchOk = (s, c) => {
    if (!state.q) return true;
    const n = state.q.toLowerCase();
    if (s.names.join(" ").toLowerCase().indexOf(n) >= 0) return true;
    return P.mapInfo(c.m.map).name.toLowerCase().indexOf(n) >= 0;
  };
  function visible() {
    if (!model) return [];
    const out = [];
    model.series.forEach((s) => {
      if (!matches(s)) return;
      const cards = s.cards.filter((c) => cardOk(c) && cardSearchOk(s, c));
      if (cards.length) out.push({ s: s, cards: cards });
    });
    return out;
  }

  /* ------------------------------------------------------------ html */
  const teamObj = (id, nm) => {
    const t = P.team && P.team(id);
    return t || { id: id, name: nm };
  };
  const heroBtn = (id, side, won) => {
    const h = P.hero(id);
    const on = state.hero === id ? ' aria-pressed="true"' : ' aria-pressed="false"';
    return '<button type="button" class="mr-hero" data-role="' + esc(h.role || "") + '" data-hero="' + esc(h.id) +
      '" data-mr-hero="' + esc(h.id) + '"' + on + ' title="' + esc(h.name) + (h.role ? " — " + esc(h.role) : "") +
      " · tap to see every map with " + esc(h.name) + '">' +
      '<span class="mr-hero__face">' + P.heroFace(h, 52) + "</span>" +
      '<span class="mr-hero__name">' + esc(h.name) + "</span></button>";
  };
  /* Bans sit above the heroes, in full colour with a red ring and the
     hero's name, so a viewer reads "they banned Kiriko" at a glance. */
  const BAN_ICON = '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false">' +
    '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2.6"/>' +
    '<path d="M5.6 18.4L18.4 5.6" stroke="currentColor" stroke-width="2.6"/></svg>';
  const banHtml = (ids) => '<div class="mr-bans' + (ids && ids.length ? "" : " mr-bans--none") + '">' +
    '<span class="mr-bans__lbl">' + BAN_ICON + "Ban</span>" +
    (ids && ids.length
      ? ids.map((id) => {
        const h = P.hero(id);
        return '<span class="mr-ban" data-hero="' + esc(h.id) + '" data-role="' + esc(h.role || "") + '" title="' + esc(h.name) + ' — banned">' +
          '<span class="mr-ban__face">' + P.heroFace(h, 28) + "</span>" +
          '<span class="mr-ban__name">' + esc(h.name) + "</span></span>";
      }).join("")
      : '<span class="mr-ban__none">None recorded</span>') +
    "</div>";

  function sideHtml(s, c, key, i) {
    const m = c.m, side = m[key] || {};
    const id = s.x[key], nm = s.names[i];
    const won = m.w === key, lost = m.w && m.w !== "draw" && !won;
    const res = won ? '<span class="mr-res mr-res--win">Win</span>'
      : lost ? '<span class="mr-res mr-res--loss">Loss</span>'
      : m.w === "draw" ? '<span class="mr-res">Draw</span>' : '<span class="mr-res">No result</span>';
    const comp = sortComp(side.c);
    return '<div class="mr-side' + (won ? " is-win" : lost ? " is-loss" : "") + '" style="--th:' + P.teamHue(id) + '">' +
      '<div class="mr-side__top">' +
        '<button type="button" class="mr-team" data-mr-team="' + esc(id) + '" aria-pressed="' + (state.team === id) +
        '" title="Tap to see only ' + esc(nm) + '’s maps">' +
          '<span class="mr-team__logo">' + P.teamMark(teamObj(id, nm), 26) + "</span>" +
          '<span class="mr-team__name">' + esc(nm) + "</span></button>" + res +
      "</div>" +
      banHtml(side.bn) +
      (comp.length
        ? '<div class="mr-comp">' + comp.map((h) => heroBtn(h, key, won)).join("") + "</div>"
        : '<p class="mr-nocomp">Heroes not listed for this map</p>') +
    "</div>";
  }

  function cardHtml(s, c, wide) {
    const m = c.m, info = P.mapInfo(m.map), mode = m.mode || info.mode || "";
    const md = modeOf(mode);
    const wKey = m.w === "a" || m.w === "b" ? m.w : null;
    /* The backdrop is the winner's damage hero — the face of the map. */
    let art = null;
    if (wKey) {
      const comp = sortComp((m[wKey] || {}).c);
      const dps = comp.filter((h) => P.hero(h).role === "Damage")[0] || comp[0];
      art = dps && P.heroCard ? P.heroCard(dps) : null;
    }
    const wName = wKey ? s.names[wKey === "a" ? 0 : 1] : "";
    const run = c.after;
    const runTxt = run[0] === run[1] ? "Series level " + run[0] + "–" + run[1]
      : (run[0] > run[1] ? s.names[0] : s.names[1]) + " lead" + "s " + Math.max(run[0], run[1]) + "–" + Math.min(run[0], run[1]);
    const label = info.name + ", map " + (m.o || "?") + ": " + s.names[0] + " vs " + s.names[1] +
      (wName ? ", " + wName + " won" : ", no winner recorded");
    const here = current && m.id === current;
    return '<article class="mr-card' + (wide ? " mr-card--wide" : "") + (here ? " is-current" : "") + '" role="listitem" data-mr-id="' + esc(m.id) +
      '" aria-label="' + esc(label + (here ? ", the map you are on" : "")) + '" style="--mh:' + md.h +
      (wKey ? ";--wh:" + P.teamHue(s.x[wKey]) : "") + '">' +
      (art ? '<img class="mr-card__art" src="' + esc(art) + '" alt="" loading="lazy" decoding="async">' : "") +
      '<header class="mr-card__head">' +
        '<div class="mr-card__meta"><span class="mr-mode">' + glyph(mode) + esc(mode || "Mode not recorded") + "</span>" +
        (here ? '<span class="mr-here">You are here</span>' : "") +
        '<span class="mr-num">Map ' + esc(m.o || "?") + "</span>" +
        (wide ? "" : '<button type="button" class="mr-open" data-mr-open="' + esc(m.id) + '" aria-label="Open ' + esc(info.name) +
          ' in the vertical view" title="Open in the vertical view">' + EXPAND + "</button>") + "</div>" +
        '<h3 class="mr-map"><button type="button" class="mr-map__btn" data-mr-map="' + esc(m.map) + '" aria-pressed="' +
          (state.map === m.map) + '" title="Tap to see every recent game on ' + esc(info.name) + '">' + esc(info.name) + "</button></h3>" +
        '<p class="mr-run">' + esc(runTxt) + "</p>" +
      "</header>" +
      sideHtml(s, c, "a", 0) +
      '<div class="mr-vs" aria-hidden="true"><span>vs</span></div>' +
      sideHtml(s, c, "b", 1) +
      '<footer class="mr-card__foot">' +
        (state.map === m.map ? "" : '<button type="button" class="mr-card__all" data-mr-map="' + esc(m.map) + '">Every game on ' + esc(info.name) +
          ' <span aria-hidden="true">→</span></button>') +
        '<a href="map.html?ext=' + encodeURIComponent(m.id) + '">Map details <span aria-hidden="true">→</span></a></footer>' +
    "</article>";
  }

  const EXPAND = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">' +
    '<path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function seriesHtml(v, wide) {
    const s = v.s, x = s.x;
    const est = x.dc && x.dc !== "liquipedia";
    const when = x.d ? (est ? "≈ " : "") + P.fmtDate(x.d + "T12:00:00") : "Date not recorded";
    const ev = [x.r ? regionName(x.r) : "", stageName(x.s), x.f || ""].filter(Boolean).join(" · ");
    const [a, b] = s.score;
    const wa = a > b, wb = b > a;
    const crest = (id, nm) => '<span class="mr-sh__logo">' + P.teamMark(teamObj(id, nm), 22) + "</span>";
    return '<section class="mr-series" aria-label="' + esc(s.names[0] + " vs " + s.names[1] + ", " + when) + '">' +
      '<a class="mr-sh" href="series.html?id=' + encodeURIComponent(x.id) + '" title="Open the series">' +
        '<span class="mr-sh__score">' +
          '<span class="mr-sh__t' + (wa ? " is-win" : "") + '">' + crest(x.a, s.names[0]) + "<b>" + esc(s.names[0]) + "</b></span>" +
          '<span class="mr-sh__n"><b' + (wa ? ' class="is-win"' : "") + ">" + a + "</b>–<b" + (wb ? ' class="is-win"' : "") + ">" + b + "</b></span>" +
          '<span class="mr-sh__t' + (wb ? " is-win" : "") + '"><b>' + esc(s.names[1]) + "</b>" + crest(x.b, s.names[1]) + "</span>" +
        "</span>" +
        '<span class="mr-sh__info"><span class="mr-sh__when"' + (est ? ' title="Estimated from the event schedule"' : "") + ">" + esc(when) + "</span>" +
        '<span class="mr-sh__ev">' + esc(ev) + "</span></span>" +
        (v.cards.length < s.cards.length ? '<span class="mr-sh__part">' + v.cards.length + " of " + s.cards.length + " maps match</span>" : "") +
      "</a>" +
      '<div class="mr-series__cards" role="list">' + v.cards.map((c) => cardHtml(s, c, wide)).join("") + "</div>" +
    "</section>";
  }

  /* ------------------------------------------------------------ shell */
  const chev = (d) => '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
    '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  P.mapReel = {};
  P.mapReel.html = () =>
    '<div class="mr" id="mr" aria-label="Latest maps, map by map">' +
      '<div class="mr-bar">' +
        '<div class="seg mr-regions" id="mr-regions" role="group" aria-label="Region"></div>' +
        '<label class="mr-find"><span class="visually-hidden">Find a team or map</span>' +
          '<input class="input" type="search" id="mr-q" placeholder="Team or map…" autocomplete="off" spellcheck="false"></label>' +
        '<div class="mr-nav">' +
          '<button type="button" class="mr-arrow" id="mr-prev" aria-label="Scroll to newer maps">' + chev("M15 5l-7 7 7 7") + "</button>" +
          '<button type="button" class="mr-arrow" id="mr-next" aria-label="Scroll to older maps">' + chev("M9 5l7 7-7 7") + "</button>" +
        "</div>" +
      "</div>" +
      '<div class="mr-active" id="mr-active" aria-live="polite"></div>' +
      '<div class="mr-stage">' +
        '<div class="mr-track" id="mr-track" tabindex="0" aria-roledescription="carousel"' +
          ' aria-label="Maps, newest first. Use the arrow keys to scroll.">' +
          '<div class="mr-skel">' + Array(4).fill('<div class="mr-card mr-card--skel skeleton"></div>').join("") + "</div>" +
        "</div>" +
      "</div>" +
      '<div class="mr-progress"><span class="mr-progress__lbl" id="mr-from"></span>' +
        '<span class="mr-progress__rail"><span class="mr-progress__fill" id="mr-fill"></span></span>' +
        '<span class="mr-progress__lbl" id="mr-to"></span></div>' +
    "</div>";

  /* opts.map:     start filtered to one map (a map's own page)
     opts.current: the sheet map id of the page you are on, marked and
                   scrolled into view */
  P.mapReel.mount = (host, opts) => {
    opts = opts || {};
    const root = host && P.$("#mr", host);
    if (!root) return;
    if (opts.map && !P.qs("mm")) state.map = opts.map;
    current = opts.current || "";
    if (window.OWCS_SHEET_TIERS) return start(root);
    const s = document.createElement("script");
    s.src = SRC;
    s.async = true;
    s.onload = () => start(root);
    s.onerror = () => {
      P.$("#mr-track", root).innerHTML = P.empty("◇", "The maps could not be loaded", "Reload the page to try again.");
    };
    document.head.appendChild(s);
  };

  function start(root) {
    if (!build()) {
      P.$("#mr-track", root).innerHTML = P.empty("◇", "No maps yet", "Maps appear here as the spreadsheet records them.");
      return;
    }
    const track = P.$("#mr-track", root);
    const regionsEl = P.$("#mr-regions", root);
    const q = P.$("#mr-q", root);
    const active = P.$("#mr-active", root);
    const fill = P.$("#mr-fill", root);
    const from = P.$("#mr-from", root), to = P.$("#mr-to", root);

    state.region = P.qs("mr") || "";
    state.team = P.qs("mt") || "";
    state.hero = P.qs("mh") || "";
    state.q = P.qs("mq") || "";
    if (P.qs("mm")) state.map = P.qs("mm");
    if (state.region && model.regions.indexOf(state.region) < 0) state.region = "";
    const initialMap = P.qs("mm") ? "" : state.map;
    q.value = state.q;

    /* Regions, most recently active first, so the region that just
       played is the first one you can reach. */
    const regionBtn = (v, label) => '<button type="button" data-mr-region="' + esc(v) + '" aria-pressed="' +
      (state.region === v) + '">' + esc(label) + "</button>";
    const paintRegions = () => {
      regionsEl.innerHTML = regionBtn("", "All regions") +
        model.regions.map((r) => regionBtn(r, r === "none" ? "Pre-Season" : regionName(r))).join("");
    };

    let list = [], drawn = 0;
    const drawMore = () => {
      if (drawn >= list.length) return;
      const next = list.slice(drawn, drawn + BATCH);
      /* Not next.map(seriesHtml): map passes the index as the second
         argument, which is `wide`, so every series after the first in a
         batch drew in the vertical view's sideways layout. */
      track.insertAdjacentHTML("beforeend", next.map((v) => seriesHtml(v, false)).join(""));
      drawn += next.length;
      reveal();
    };
    const paint = (keepScroll) => {
      list = visible();
      drawn = 0;
      track.innerHTML = "";
      if (!keepScroll) track.scrollLeft = 0;
      if (!list.length) {
        track.innerHTML = '<div class="mr-none">' + P.empty("◇", "No map matches",
          "Nothing in the spreadsheet fits every filter. " +
          '<button type="button" class="btn btn--sm btn--ghost u-mt-3" data-mr-clear="all">Clear the filters</button>') + "</div>";
      } else {
        drawMore();
        /* Enough to fill a wide screen and then some. */
        while (drawn < list.length && track.scrollWidth < track.clientWidth * 2.5) drawMore();
      }
      paintActive();
      progress();
      P.setQs({ mr: state.region || null, mt: state.team || null, mh: state.hero || null, mq: state.q.trim() || null,
        mm: state.map && state.map !== initialMap ? state.map : null });
    };

    const paintActive = () => {
      const maps = list.reduce((n, v) => n + v.cards.length, 0);
      const chips = [];
      if (state.map) {
        const mi = P.mapInfo(state.map), md = modeOf(mi.mode);
        chips.push('<span class="mr-chip mr-chip--map" style="--mh:' + md.h + '"><span class="mr-chip__glyph">' + glyph(mi.mode) + "</span>" +
          esc(mi.name) + (mi.mode ? ' <span class="mr-chip__go">' + esc(mi.mode) + "</span>" : "") +
          '<button type="button" class="mr-chip__x" data-mr-clear="map" aria-label="Show every map, not just ' + esc(mi.name) + '">×</button></span>');
      }
      if (state.team) {
        chips.push('<span class="mr-chip">' + '<span class="mr-chip__logo">' + P.teamMark(teamObj(state.team, model.name(state.team)), 18) + "</span>" +
          esc(model.name(state.team)) +
          ' <a class="mr-chip__go" href="team.html?id=' + encodeURIComponent(state.team) + '">Team page</a>' +
          '<button type="button" class="mr-chip__x" data-mr-clear="team" aria-label="Stop filtering by ' + esc(model.name(state.team)) + '">×</button></span>');
      }
      if (state.hero) {
        const h = P.hero(state.hero);
        chips.push('<span class="mr-chip">' + '<span class="mr-chip__logo">' + P.heroFace(h, 18) + "</span>" + esc(h.name) +
          ' <a class="mr-chip__go" href="hero.html?id=' + encodeURIComponent(h.id) + '">Hero page</a>' +
          '<button type="button" class="mr-chip__x" data-mr-clear="hero" aria-label="Stop filtering by ' + esc(h.name) + '">×</button></span>');
      }
      const newest = list[0] && list[0].s.x.d, oldest = list.length && list[list.length - 1].s.x.d;
      active.innerHTML = '<span class="mr-count"><b>' + maps.toLocaleString("en-US") + "</b> map" + (maps === 1 ? "" : "s") +
        " · <b>" + list.length.toLocaleString("en-US") + "</b> series" +
        (newest ? " · newest " + esc(P.fmtDate(newest + "T12:00:00")) : "") + "</span>" + chips.join("") +
        (!chips.length ? '<span class="mr-hint">Tap a team or a hero on any map to follow it.</span>' : "");
      from.textContent = newest ? "Newest · " + P.fmtDate(newest + "T12:00:00") : "";
      to.textContent = oldest ? P.fmtDate(oldest + "T12:00:00") + " · Oldest" : "";
    };

    const progress = () => {
      const max = track.scrollWidth - track.clientWidth;
      const r = max > 0 ? track.scrollLeft / max : 0;
      /* The bar measures the whole filtered list, not just the batches
         drawn so far, so "half way" means half way. */
      const share = list.length ? drawn / list.length : 1;
      fill.style.width = Math.max(4, Math.min(100, r * share * 100)) + "%";
      /* A few pixels in is still the start. */
      const atStart = track.scrollLeft <= 8, atEnd = track.scrollLeft >= max - 8;
      root.dataset.clip = max <= 8 ? "" : atStart ? "end" : atEnd ? "start" : "both";
      P.$("#mr-prev", root).disabled = atStart;
      P.$("#mr-next", root).disabled = max <= 8 || (atEnd && drawn >= list.length);
    };

    /* Cards fade up as they arrive, once each; reduced motion skips it. */
    let io = null;
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reveal = () => {
      const cards = P.$$(".mr-card:not(.mr-in)", track);
      if (reduced || !("IntersectionObserver" in window)) { cards.forEach((c) => c.classList.add("mr-in")); return; }
      if (!io) {
        io = new IntersectionObserver((es) => es.forEach((e) => {
          if (e.isIntersecting) { e.target.classList.add("mr-in"); io.unobserve(e.target); }
        }), { root: track, rootMargin: "0px 120px 0px 120px" });
      }
      cards.forEach((c) => io.observe(c));
    };

    let raf = 0;
    track.addEventListener("scroll", () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (track.scrollLeft + track.clientWidth > track.scrollWidth - track.clientWidth * 1.2) drawMore();
        progress();
      });
    }, { passive: true });

    /* Wheel: up and down always scroll the PAGE, through the site's
       smooth scroller like everywhere else; only a sideways gesture (a
       trackpad swipe, or Shift + wheel) scrolls the reel. The reel was
       once marked data-lenis-prevent, which handed vertical wheel over it
       to the browser while Lenis was still easing the page: the two
       fought, and scrolling stalled, then lurched, every time the reel
       passed under the pointer. */
    track.addEventListener("wheel", (e) => {
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY) || (e.shiftKey && e.deltaY !== 0);
      if (!sideways) return;                       /* let it reach Lenis */
      e.stopPropagation();                         /* Lenis never sees it */
      if (e.shiftKey && !e.deltaX) {               /* Shift + wheel: one card per notch */
        e.preventDefault();
        track.scrollBy({ left: Math.sign(e.deltaY) * 360, behavior: reduced ? "auto" : "smooth" });
      }                                            /* otherwise the browser scrolls it natively */
    }, { passive: false });

    const step = () => Math.max(320, Math.round(track.clientWidth * 0.8));
    const go = (dir) => track.scrollBy({ left: dir * step(), behavior: reduced ? "auto" : "smooth" });
    P.$("#mr-prev", root).addEventListener("click", () => go(-1));
    const nearEnd = () => track.scrollLeft + track.clientWidth > track.scrollWidth - step() * 1.5;
    P.$("#mr-next", root).addEventListener("click", () => { if (nearEnd()) drawMore(); go(1); });
    track.addEventListener("keydown", (e) => {
      if (e.target !== track) return;
      if (e.key === "ArrowRight") { e.preventDefault(); if (nearEnd()) drawMore(); go(1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(-1); }
      else if (e.key === "Home") { e.preventDefault(); track.scrollTo({ left: 0, behavior: reduced ? "auto" : "smooth" }); }
    });

    /* Drag to scroll with a mouse. Touch and pens scroll natively; a drag
       longer than a few pixels swallows the click it ends on, so letting
       go over a hero does not also filter by it. */
    let drag = null, moved = false;
    track.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      if (e.target.closest("input, select, textarea")) return;
      drag = { x: e.clientX, left: track.scrollLeft };
      moved = false;
    });
    addEventListener("pointermove", (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      if (!moved && Math.abs(dx) > 6) { moved = true; root.classList.add("is-dragging"); }
      if (moved) { track.scrollLeft = drag.left - dx; e.preventDefault(); }
    });
    addEventListener("pointerup", () => {
      if (!drag) return;
      drag = null;
      root.classList.remove("is-dragging");
    });
    track.addEventListener("click", (e) => {
      if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; }
    }, true);
    track.addEventListener("dragstart", (e) => e.preventDefault());

    /* Taps: team, hero, map, region, clear — the same in the reel and in
       the vertical view, so a filter set in either applies to both. */
    const act = (e) => {
      const t = e.target.closest("[data-mr-team]");
      const h = e.target.closest("[data-mr-hero]");
      const r = e.target.closest("[data-mr-region]");
      const c = e.target.closest("[data-mr-clear]");
      const mp = e.target.closest("[data-mr-map]");
      if (t) state.team = state.team === t.dataset.mrTeam ? "" : t.dataset.mrTeam;
      else if (h) state.hero = state.hero === h.dataset.mrHero ? "" : h.dataset.mrHero;
      else if (mp) state.map = mp.dataset.mrMap;
      else if (r) { state.region = r.dataset.mrRegion; paintRegions(); }
      else if (c) {
        const k = c.dataset.mrClear;
        if (k === "all") { state.team = state.hero = state.region = state.q = state.map = ""; q.value = ""; paintRegions(); }
        else state[k] = "";
      } else return false;
      paint();
      return true;
    };
    /* The map a tap means: its name, the "Every game on …" button, or
       anywhere on the card's header (the mode, the art, the score line). */
    const mapTapped = (e) => {
      const mp = e.target.closest("[data-mr-map]");
      if (mp) return mp.dataset.mrMap;
      const head = e.target.closest(".mr-card__head");
      if (!head || e.target.closest("a, button, input")) return "";
      const btn = P.$("[data-mr-map]", head);
      return btn ? btn.dataset.mrMap : "";
    };
    root.addEventListener("click", (e) => {
      const map = mapTapped(e);
      if (map) return openMap(map);
      if (act(e)) return;
      /* A tap on a card that is not on a team, hero or link opens the
         vertical view at that map. */
      const open = e.target.closest("[data-mr-open]");
      const card = e.target.closest(".mr-card[data-mr-id]");
      if (open || (card && !e.target.closest("a, button, input"))) openView((open || card).dataset.mrOpen || card.dataset.mrId);
    });

    /* ---------------------------------------------- the map summary
       Over the games in the current list (so a team or region filter
       narrows it too): the comps run most often on the map, each with
       its record and when it was last played, and the most banned
       heroes. With a team filter, only that team's side counts. */
    const sumHtml = () => {
      const mi = P.mapInfo(state.map), mode = mi.mode || "", md = modeOf(mode);
      const comps = new Map(), bans = new Map();
      let games = 0;
      list.forEach((v) => v.cards.forEach((c) => {
        games++;
        const m = c.m;
        ["a", "b"].forEach((k, i) => {
          if (state.team && v.s.x[k] !== state.team) return;
          const side = m[k] || {};
          (side.bn || []).forEach((h) => bans.set(h, (bans.get(h) || 0) + 1));
          const ids = sortComp(side.c);
          if (ids.length < 5 || (state.hero && ids.indexOf(state.hero) < 0)) return;
          const key = ids.slice().sort().join("|");
          const e = comps.get(key) || { ids: ids, n: 0, w: 0, l: 0, last: v.s.x.d, teams: [] };
          e.n++;
          if (m.w === k) e.w++;
          else if (m.w && m.w !== "draw") e.l++;
          if (e.teams.indexOf(v.s.names[i]) < 0) e.teams.push(v.s.names[i]);
          comps.set(key, e);
        });
      }));
      /* Most played first; a tie goes to the one seen most recently (the
         list is newest first and the sort is stable). */
      const top = Array.from(comps.values()).sort((p, q) => q.n - p.n).slice(0, 8);
      const topBans = Array.from(bans.entries()).sort((p, q) => q[1] - p[1]).slice(0, 8);
      const newest = list[0].s.x.d, oldest = list[list.length - 1].s.x.d;
      const day = (d) => (d ? P.fmtDate(d + "T12:00:00") : "—");
      const who = (t) => esc(t.slice(0, 2).join(", ")) + (t.length > 2 ? " +" + (t.length - 2) : "");
      const face = (id, sz) => {
        const h = P.hero(id);
        return '<span class="mrv-face" data-role="' + esc(h.role || "") + '" title="' + esc(h.name) + '">' + P.heroFace(h, sz) + "</span>";
      };
      return '<section class="mrv-sum" style="--mh:' + md.h + '" aria-label="Comps on ' + esc(mi.name) + '">' +
        '<div class="mrv-sum__head">' +
          '<span class="mr-mode">' + glyph(mode) + esc(mode || "Mode not recorded") + "</span>" +
          '<p class="mrv-sum__facts"><b>' + games.toLocaleString("en-US") + "</b> game" + (games === 1 ? "" : "s") + " on " + esc(mi.name) +
            " · <b>" + comps.size.toLocaleString("en-US") + "</b> different comp" + (comps.size === 1 ? "" : "s") +
            " · " + esc(day(oldest)) + " – " + esc(day(newest)) + "</p>" +
        "</div>" +
        (top.length
          ? '<h3 class="mrv-sum__h">Most played comps</h3><ol class="mrv-comps">' + top.map((e) => {
              const decided = e.w + e.l, pct = decided ? Math.round((e.w / decided) * 100) : null;
              return '<li class="mrv-comp">' +
                '<span class="mrv-comp__faces">' + e.ids.map((id) => face(id, 36)).join("") + "</span>" +
                '<span class="mrv-comp__stats">' +
                  '<span class="mrv-comp__n"><b>' + e.n + "</b> game" + (e.n === 1 ? "" : "s") + "</span>" +
                  '<span class="mrv-comp__wl' + (pct == null ? "" : pct >= 50 ? " is-up" : " is-down") + '">' + e.w + "–" + e.l +
                    (pct == null ? "" : " · " + pct + "%") + "</span>" +
                  '<span class="mrv-comp__who">' + who(e.teams) + "</span>" +
                  '<span class="mrv-comp__last">Last ' + esc(day(e.last)) + "</span>" +
                "</span></li>";
            }).join("") + "</ol>" +
            (comps.size > top.length ? '<p class="mrv-sum__more">' + (comps.size - top.length) + " more comps in the games below.</p>" : "")
          : '<p class="mrv-sum__more">No full five-hero comp is listed for these games.</p>') +
        (topBans.length
          ? '<h3 class="mrv-sum__h">Most banned</h3><div class="mrv-bans">' + topBans.map(([id, n]) =>
              '<span class="mrv-ban">' + face(id, 24) + '<span class="mrv-ban__name">' + esc(P.hero(id).name) + "</span><b>×" + n + "</b></span>").join("") + "</div>"
          : "") +
        '<h3 class="mrv-sum__h mrv-sum__h--list">Every game, newest first</h3>' +
      "</section>";
    };

    /* ------------------------------------------------ the vertical view
       Every map in the current list, one under the other, wide enough to
       read both comps side by side; it opens at the map you tapped and
       scrolls down through the older ones (and up to the newer). Back,
       Escape or × closes it and returns you to where you were. */
    let view = null, vDrawn = 0, vIo = null, opener = null, pushed = false, restore = null;
    const lenis = () => (window.OWCSMotion && window.OWCSMotion.lenis) || null;
    const vDrawMore = () => {
      if (!view || vDrawn >= list.length) return;
      const next = list.slice(vDrawn, vDrawn + BATCH);
      P.$(".mrv__sentinel", view).insertAdjacentHTML("beforebegin", next.map((v) => seriesHtml(v, true)).join(""));
      vDrawn += next.length;
      P.$$(".mr-card:not(.mr-in)", view).forEach((c) => c.classList.add("mr-in"));
    };
    const vHead = () => {
      const maps = list.reduce((n, v) => n + v.cards.length, 0);
      const mi = state.map ? P.mapInfo(state.map) : null;
      P.$(".mrv__title > b", view).textContent = mi ? mi.name : "Latest maps";
      view.setAttribute("aria-label", mi ? "Every recent game on " + mi.name : "Maps, one under the other");
      P.$(".mrv__count", view).innerHTML = "<b>" + maps.toLocaleString("en-US") + "</b> map" + (maps === 1 ? "" : "s") +
        " · <b>" + list.length.toLocaleString("en-US") + "</b> series";
      P.$(".mrv__chips", view).innerHTML = P.$$(".mr-chip", active).map((c) => c.outerHTML).join("");
    };
    const vPaint = (targetId) => {
      const box = P.$(".mrv__scroll", view);
      P.$$(".mr-series, .mr-none, .mrv-sum", box).forEach((n) => n.remove());
      vDrawn = 0;
      vHead();
      if (state.map && list.length) box.insertAdjacentHTML("afterbegin", sumHtml());
      if (!list.length) {
        P.$(".mrv__sentinel", view).insertAdjacentHTML("beforebegin", '<div class="mr-none">' + P.empty("◇", "No map matches",
          '<button type="button" class="btn btn--sm btn--ghost u-mt-3" data-mr-clear="all">Clear the filters</button>') + "</div>");
        return;
      }
      let at = 0;
      if (targetId) list.some((v, i) => (v.cards.some((c) => c.m.id === targetId) ? ((at = i), true) : false));
      while (vDrawn <= at + 2 && vDrawn < list.length) vDrawMore();
      const card = targetId && P.$('.mr-card[data-mr-id="' + targetId + '"]', view);
      if (card) {
        card.classList.add("is-focus");
        /* Below the sticky series header, which is ~70px tall. */
        const top = box.scrollTop + card.getBoundingClientRect().top - box.getBoundingClientRect().top - 84;
        box.scrollTo({ top: Math.max(0, top), behavior: "auto" });
      } else box.scrollTo({ top: 0, behavior: "auto" });
    };
    const closeView = (fromPop) => {
      if (!view) return;
      view.remove();
      view = null;
      /* A map view was a look at one map: closing it puts the reel back
         the way it was. */
      if (restore) { state.map = restore.map; restore = null; paint(); }
      document.removeEventListener("keydown", onKey);
      if (vIo) { vIo.disconnect(); vIo = null; }
      document.documentElement.classList.remove("mrv-open");
      if (lenis()) lenis().start();
      if (pushed && !fromPop) { pushed = false; history.back(); }
      pushed = false;
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
      opener = null;
    };
    /* Tapping a map: every recent game on it, newest first, under a
       summary of the comps teams ran there. */
    function openMap(map) {
      /* The view opens (and takes its history entry) first, so Back and
         × return to an address without the map in it. */
      if (!view) {
        const prev = { map: state.map };
        openView(null);
        restore = prev;
        opener = track;
      }
      state.map = map;
      paint(true);
      vPaint(null);
    }
    function openView(id) {
      if (view) closeView(true);
      opener = P.$('[data-mr-open="' + id + '"]', track) || null;
      view = document.createElement("div");
      view.className = "mrv";
      view.setAttribute("role", "dialog");
      view.setAttribute("aria-modal", "true");
      view.setAttribute("aria-label", "Maps, one under the other");
      view.innerHTML =
        '<div class="mrv__bar">' +
          '<div class="mrv__title"><b>Latest maps</b><span class="mrv__count"></span></div>' +
          '<div class="mrv__chips"></div>' +
          '<button type="button" class="mrv__close" aria-label="Close the vertical view">×</button>' +
        "</div>" +
        '<div class="mrv__scroll" data-lenis-prevent tabindex="-1"><div class="mrv__sentinel" aria-hidden="true"></div></div>';
      document.body.appendChild(view);
      document.documentElement.classList.add("mrv-open");
      if (lenis()) lenis().stop();
      try { history.pushState({ mrv: id }, ""); pushed = true; } catch (err) { pushed = false; }
      vPaint(id);
      const box = P.$(".mrv__scroll", view);
      if ("IntersectionObserver" in window) {
        vIo = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) vDrawMore(); },
          { root: box, rootMargin: "0px 0px 900px 0px" });
        vIo.observe(P.$(".mrv__sentinel", view));
      } else box.addEventListener("scroll", () => {
        if (box.scrollTop + box.clientHeight > box.scrollHeight - 900) vDrawMore();
      }, { passive: true });
      view.addEventListener("click", (e) => {
        if (e.target.closest(".mrv__close")) return closeView();
        const map = mapTapped(e);
        if (map) return openMap(map);
        if (act(e)) vPaint(null);
      });
      document.addEventListener("keydown", onKey);
      P.$(".mrv__close", view).focus({ preventScroll: true });
    }
    /* On the document, not the view: a filter tap redraws the list and
       the focused button goes with it, so focus can land on <body>. */
    function onKey(e) {
      if (!view) return;
      if (e.key === "Escape") { e.preventDefault(); closeView(); }
        else if (e.key === "Tab") {      /* keep focus inside the view */
          const f = P.$$("a[href], button:not([disabled]), input", view).filter((n) => n.offsetParent !== null);
          if (!f.length) return;
          if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
          else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
          else if (!view.contains(document.activeElement)) { e.preventDefault(); f[0].focus(); }
      }
    }
    addEventListener("popstate", () => { if (view) closeView(true); });
    let qt = null;
    q.addEventListener("input", () => { clearTimeout(qt); qt = setTimeout(() => { state.q = q.value.trim(); paint(); }, 140); });
    addEventListener("resize", () => progress(), { passive: true });

    paintRegions();
    paint();
    /* On a map's own page, bring its card into view (drawing further
       batches if it is older than the first few). */
    if (current) {
      let card = null;
      for (let i = 0; i < 40 && !(card = P.$('[data-mr-id="' + current + '"]', track)) && drawn < list.length; i++) drawMore();
      if (card) {
        track.scrollLeft = Math.max(0, track.scrollLeft + card.getBoundingClientRect().left - track.getBoundingClientRect().left - 24);
        progress();
      }
    }
  }
})();
