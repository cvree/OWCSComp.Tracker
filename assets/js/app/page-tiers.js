/* =====================================================================
   OWCS Comp Tracker — app/page-tiers.js
   tiers.html, the Hero page: one sortable table of every hero's pick,
   win and ban rate (laid out like the game's own hero statistics page),
   and, as other views of the same filters, the S–D tier list, comp tiers
   and bans. All maths in app/tierstats.js; this file only reads the
   controls and draws.

   Data: window.OWCS_SHEET_TIERS (spreadsheet imported; dates ESTIMATED
   from the official schedule, config/external/sheet_schedule.json).
   State lives in the URL so a view can be linked:
     ?t=1|2|3|7|14|30|60|90|custom&tf=…&tt=…&region=…&map=…&role=…
     &view=stats|tiers|comps|bans&sort=hero|pick|win|ban&dir=asc|desc
   (old ?tab=heroes|comps|bans links open the matching view).
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  const T = window.OWCS_SHEET_TIERS;
  const S = P && P.tierStats;
  if (!P || !S) return;
  const esc = P.esc;
  const W = (T && T.weights) || {};
  const reduced = () => !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

  const ROLES = {};
  P.heroes().forEach((h) => { ROLES[h.id] = h.role; });
  const ROLE_ORDER = ["Tank", "Damage", "Support"];
  const REGIONS = [["", "All regions"], ["na", "NA"], ["emea", "EMEA"], ["korea", "Korea"],
    ["japan", "Japan"], ["china", "China"], ["pacific", "Pacific"]];
  /* The time range is the site-wide one (app/timerange.js): the bar under
     the header, 7 days unless changed, with the stages and custom dates
     that this page's own "viewing date / range / jump to" used to offer. */
  const TR = P.timeRange;
  const STAGE_NAMES = { "pre-season": "Pre-Season Bootcamp", "stage-1": "Stage 1", "stage-2": "Stage 2",
    "stage-3": "Stage 3", "champions-clash": "Champions Clash", "midseason-championship": "Midseason Championship",
    "world-finals": "World Finals" };
  const REGION_SHORT = { na: "NA", emea: "EMEA", korea: "Korea", japan: "Japan", china: "China",
    pacific: "Pacific", asia: "Asia", international: "International" };

  const VIEWS = [["stats", "Statistics"], ["tiers", "Tier list"], ["comps", "Comp tiers"], ["bans", "Bans"]];
  const OLD_TAB = { heroes: "tiers", comps: "comps", bans: "bans" };
  const SORTS = ["hero", "pick", "win", "ban"];
  const wantView = P.qs("view") || OLD_TAB[P.qs("tab")] || "stats";
  const state = { region: REGIONS.some((r) => r[0] === P.qs("region")) ? P.qs("region") : "", map: P.qs("map") || "", role: P.qs("role") || "",
    view: VIEWS.some((v) => v[0] === wantView) ? wantView : "stats",
    sort: SORTS.indexOf(P.qs("sort")) >= 0 ? P.qs("sort") : "hero", dir: P.qs("dir") === "desc" ? "desc" : P.qs("dir") === "asc" ? "asc" : "" };
  if (!state.dir) state.dir = state.sort === "hero" ? "asc" : "desc";
  let R = null;
  let missingMap = "";

  /* --------------------------------------------------------- helpers */
  const pct = (v, d) => (v == null || !isFinite(v) ? "—" : (v * 100).toFixed(d == null ? 0 : d) + "%");
  const signed = (v, d) => (v == null || !isFinite(v) ? "—" : (v >= 0 ? "+" : "−") + Math.abs(v).toFixed(d == null ? 1 : d));
  const teamName = (id) => {
    const t = id && P.team(id);
    if (t) return t.name;
    return (T.teams[id] || [])[0] || P.anyTeamName(id);
  };
  /* state.map is "" for all maps, or one or more map ids joined by
     commas: the map buttons toggle, so several maps can be read as one. */
  const picked = () => (state.map ? state.map.split(",").filter(Boolean) : []);
  const oneName = (id) => P.mapInfo(id).name || id;
  const mapName = (id) => {
    const ids = id && id !== "*" ? String(id).split(",").filter(Boolean) : [];
    if (!ids.length) return "All maps";
    return ids.length <= 3 ? ids.map(oneName).join(" + ") : ids.length + " maps";
  };
  const fmtDate = (iso) => (iso ? P.fmtDate(iso) : "—");
  const matchLabel = (m) => {
    if (!m) return "";
    const stage = STAGE_NAMES[m.s] || m.s || "";
    const where = m.r === "international" || !m.r ? stage : (REGION_SHORT[m.r] || m.r) + " " + stage;
    return where + (m.f ? " · " + m.f : "");
  };
  const sampleClass = (n) => (n >= 20 ? "sample" : n >= 6 ? "sample sample--small" : "sample sample--tiny");

  /* --------------------------------------------------------- filters */
  /* One row of labelled menus, as on the game's hero statistics page:
     role, map, region and the view. */
  function renderFilters() {
    const sel = (key, label, opts) => '<label class="hs-field"><span class="hs-field__k">' + esc(label) +
      '</span><select class="hs-select" data-key="' + key + '">' + opts.map((o) => '<option value="' + esc(o[0]) + '"' +
        (String(state[key]) === String(o[0]) ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("") +
      "</select></label>";
    const maps = (R ? R.maps : []).slice().sort((a, b) => mapName(a.map).localeCompare(mapName(b.map)));
    const mapOpts = [["", "All maps"]].concat(maps.map((b) => [b.map, mapName(b.map)]));
    if (state.map && !mapOpts.some((o) => o[0] === state.map)) mapOpts.push([state.map, mapName(state.map)]);
    const el = document.getElementById("filters");
    el.innerHTML =
      sel("role", "Role", [["", "All roles"]].concat(ROLE_ORDER.map((r) => [r, r]))) +
      sel("map", "Map", mapOpts) +
      sel("region", "Region", REGIONS);
    if (!el.dataset.bound) {
      el.dataset.bound = "1";
      el.addEventListener("change", (e) => {
        const k = e.target.dataset.key;
        if (!k) return;
        state[k] = e.target.value;
        if (k === "region") TR.setRegion("tr-range", state.region);
        update();
      });
    }
  }

  /* The views, on top (owner, 2026-12-06): each its own tab; where the
     page is too narrow for the row, one "View" button opens them as a
     menu. Both are drawn; CSS shows the one that fits. */
  function renderViewbar() {
    const el = document.getElementById("viewbar");
    if (!el) return;
    const cur = VIEWS.find((v) => v[0] === state.view) || VIEWS[0];
    el.innerHTML = '<div class="hs-tabs" role="tablist" aria-label="View">' + VIEWS.map((v) =>
      '<button type="button" role="tab" class="hs-tab" data-view="' + v[0] + '" aria-selected="' + (v[0] === state.view) + '">' +
      esc(v[1]) + "</button>").join("") + "</div>" +
      '<div class="hs-vmenu"><button type="button" class="hs-vmenu__btn" aria-haspopup="true" aria-expanded="false">' +
      '<span class="hs-vmenu__k">View</span><b>' + esc(cur[1]) + '</b><span class="hs-vmenu__chev" aria-hidden="true">▾</span></button>' +
      '<div class="hs-vmenu__list" role="menu" hidden>' + VIEWS.map((v) => '<button type="button" role="menuitemradio" data-view="' + v[0] +
        '" aria-checked="' + (v[0] === state.view) + '">' + esc(v[1]) + "</button>").join("") + "</div></div>";
    if (el.dataset.bound) return;
    el.dataset.bound = "1";
    const close = () => {
      const l = el.querySelector(".hs-vmenu__list"), b = el.querySelector(".hs-vmenu__btn");
      if (l) l.hidden = true;
      if (b) b.setAttribute("aria-expanded", "false");
    };
    el.addEventListener("click", (e) => {
      const btn = e.target.closest(".hs-vmenu__btn");
      if (btn) {
        const l = el.querySelector(".hs-vmenu__list");
        l.hidden = !l.hidden;
        btn.setAttribute("aria-expanded", String(!l.hidden));
        if (!l.hidden) (l.querySelector('[aria-checked="true"]') || l.firstChild).focus();
        return;
      }
      const v = e.target.closest("[data-view]");
      if (!v) return;
      close();
      if (v.dataset.view === state.view) return;
      state.view = v.dataset.view;
      renderViewbar();
      showView();
    });
    document.addEventListener("click", (e) => { if (!el.contains(e.target)) close(); });
    el.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { close(); const b = el.querySelector(".hs-vmenu__btn"); if (b && getComputedStyle(b).display !== "none") b.focus(); }
      if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && e.target.closest(".hs-tab")) {
        const tabs = Array.from(el.querySelectorAll(".hs-tab"));
        const i = tabs.indexOf(e.target.closest(".hs-tab"));
        const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
        n.focus(); n.click();
      }
    });
  }

  /* Which view is on screen. The statistics table lives on the blue
     section; the tier list, comps and bans below it on navy. */
  function showView() {
    P.setQs({ view: state.view === "stats" ? "" : state.view, tab: "" });
    const stats = state.view === "stats";
    document.getElementById("p-stats").hidden = !stats;
    document.getElementById("views").hidden = stats;
    document.querySelector("main > .hs").classList.toggle("hs--top", !stats);
    [["tiers", "p-heroes"], ["comps", "p-comps"], ["bans", "p-bans"]].forEach((v) => {
      document.getElementById(v[1]).hidden = state.view !== v[0];
    });
  }

  function opts() {
    const w = TR.buildOpts({ region: state.region || null });
    return { asOf: w.asOf, from: w.from || null, region: state.region || null };
  }

  /* ---------------------------------------------------------- render */
  function update() {
    P.setQs({ region: state.region, map: state.map, role: state.role });
    R = S.compute(T, ROLES, opts());
    /* A map not played in this range drops out of the pick. */
    const gone = picked().filter((id) => !R.bucket(id));
    missingMap = gone.join(",");
    if (gone.length) {
      state.map = picked().filter((id) => gone.indexOf(id) < 0).join(",");
      P.setQs({ map: state.map });
    }
    renderSummary();
    renderViewbar();
    renderFilters();
    /* Each view is drawn when it is (or next becomes) visible. */
    P.whenShown("p-stats", renderStats);
    P.whenShown("p-heroes", renderHeroes);
    P.whenShown("p-comps", renderComps);
    P.whenShown("p-bans", renderBans);
  }

  function renderProvenance() {
    P.mount("provenance", P.tierUI ? P.tierUI.sourceBadge() : "");
  }

  function renderSummary() {
    const B = R.bucket("*");
    const n = B ? B.maps : 0;
    /* The range bar already says how many maps; only an empty or thin
       window needs a line here. */
    P.mount("summary", (n ? "" : '<p class="small u-mt-4">No maps in this time range.</p>') + (n < 20 ? TR.widenHtml() : "") +
      (missingMap ? '<p class="small u-mt-2" role="status">' + esc(mapName(missingMap)) +
        (missingMap.indexOf(",") < 0 ? " wasn't" : " weren't") + " played in this range" +
        (state.map ? "." : ", so all maps are shown.") + "</p>" + TR.widenHtml() : ""));
    TR.note("tr-range", "<b>" + n + "</b> map" + (n === 1 ? "" : "s"));
  }

  /* ------------------------------------------------------ statistics */
  /* Every hero picked or banned in the filters: pick, win and ban rate,
     each a number over a bar. Click a column head to sort by it (high to
     low, then low to high); the default is the heroes A–Z. */
  const COLS = [["hero", "Hero"], ["pick", "Pick rate"], ["win", "Win rate"], ["ban", "Ban rate"]];
  function statRows() {
    const key = state.map || "*";
    const B = R.bucket(key);
    if (!B) return [];
    const rows = R.heroTiers(key).map((r) => ({ id: r.id, role: r.role, pick: r.pickShare,
      win: r.decided > 0 ? r.adjWin : null, ban: r.banShare, tier: r.tier }));
    const seen = new Set(rows.map((r) => r.id));
    R.bans(key).forEach((b) => {
      if (seen.has(b.id) || !P.hero(b.id)) return;
      rows.push({ id: b.id, role: b.role || P.hero(b.id).role, pick: 0, win: null, ban: b.rate, tier: null });
    });
    return state.role ? rows.filter((r) => r.role === state.role) : rows;
  }

  function renderStats() {
    const B = R.bucket(state.map || "*");
    if (!B) { P.mount("p-stats", '<div class="hs-empty">' + P.empty("◇", "No maps in this range", "Widen the date range or pick another region.") + "</div>"); return; }
    const rows = statRows();
    const name = (r) => (P.hero(r.id) || {}).name || r.id;
    const dir = state.dir === "asc" ? 1 : -1;
    const val = (r) => (r[state.sort] == null ? -1 : r[state.sort]);
    rows.sort(state.sort === "hero" ? (a, b) => dir * name(a).localeCompare(name(b))
      : (a, b) => dir * (val(a) - val(b)) || name(a).localeCompare(name(b)));
    const maxPick = rows.reduce((m, r) => Math.max(m, r.pick), 0) || 1;
    const maxBan = rows.reduce((m, r) => Math.max(m, r.ban), 0) || 1;
    const wins = rows.filter((r) => r.win != null).map((r) => r.win);
    const lo = wins.length ? Math.min.apply(null, wins) : 0.4, hi = wins.length ? Math.max.apply(null, wins) : 0.6;
    const w = (v, max) => Math.max(v > 0 ? 2 : 0, Math.round((v / max) * 100));
    const cell = (kind, v, width) => '<td class="hs-stat" data-kind="' + kind + '"><span class="hs-stat__v">' +
      (v == null ? "—" : pct(v, 1)) + '</span><span class="hs-bar" aria-hidden="true"><span style="width:' + width + '%"></span></span></td>';
    const head = COLS.map((c) => {
      const on = state.sort === c[0];
      const arrow = on && c[0] !== "hero" ? '<span class="hs-sort__dir" aria-hidden="true">' + (state.dir === "asc" ? "↑" : "↓") + "</span>" : "";
      return '<th scope="col"' + (on ? ' aria-sort="' + (state.dir === "asc" ? "ascending" : "descending") + '"' : "") +
        (c[0] === "hero" ? ' class="hs-hero-h"' : "") + '><button type="button" class="hs-sort" data-sort="' + c[0] + '">' +
        esc(c[1]) + arrow + "</button></th>";
    }).join("");
    const body = rows.map((r) => {
      const h = P.hero(r.id) || { id: r.id, name: r.id, role: r.role };
      return '<tr data-hero="' + esc(r.id) + '">' +
        '<th scope="row" class="hs-hero"><a href="hero.html?id=' + encodeURIComponent(r.id) + '">' +
          '<span class="hs-face">' + P.heroFace(h, 44) + "</span>" +
          '<span class="hs-role" title="' + esc(h.role || "") + '">' + roleIcon(h.role, 14) + "</span>" +
          '<span class="hs-name">' + esc(h.name) + "</span></a></th>" +
        cell("pick", r.pick, w(r.pick, maxPick)) +
        cell("win", r.win, r.win == null ? 0 : Math.max(2, Math.round(hi > lo ? ((r.win - lo) / (hi - lo)) * 100 : 50))) +
        cell("ban", r.ban, w(r.ban, maxBan)) + "</tr>";
    }).join("");
    P.mount("p-stats", rows.length
      ? '<div class="hs-wrap"><table class="hs-table"><caption class="visually-hidden">Hero statistics, ' + esc(mapName(state.map)) +
        "</caption><thead><tr>" + head + "</tr></thead><tbody>" + body + "</tbody></table></div>"
      : '<div class="hs-empty">' + P.empty("◇", "No heroes in this range", "Widen the date range or pick another role.") + "</div>");
    const el = document.getElementById("p-stats");
    if (el && !el.dataset.bound) {
      el.dataset.bound = "1";
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-sort]");
        if (!b) return;
        const k = b.dataset.sort;
        if (state.sort === k) state.dir = state.dir === "asc" ? "desc" : "asc";
        else { state.sort = k; state.dir = k === "hero" ? "asc" : "desc"; }
        P.setQs({ sort: state.sort === "hero" ? "" : state.sort, dir: (state.sort === "hero" ? state.dir === "asc" : state.dir === "desc") ? "" : state.dir });
        renderStats();
        const again = el.querySelector('[data-sort="' + k + '"]');
        if (again) again.focus({ preventScroll: true });
      });
    }
  }

  /* ---------------------------------------------------- hero blurbs */
  /* A hero's line in the table, written as sentences a person would say
     about it. Every number in it is one the row already shows. */
  /* "an 11% underdog", "an 89% chance", "a 32% underdog" */
  const aPct = (txt) => (/^(8|11|18)/.test(txt) ? "an " : "a ") + txt;
  const andList = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);
  function heroBlurb(r, B) {
    const out = [];
    out.push("Picked on " + pct(r.pickShare) + " of team-maps" + (state.map ? " here" : "") +
      " (" + r.apps + " time" + (r.apps === 1 ? "" : "s") + ").");
    if (r.decided >= 1) {
      const v = r.value;
      out.push("Won " + pct(r.rawWin) + " of its maps (" + pct(r.adjWin, 1) +
        " once opponent strength and stakes are weighed).");
      if (v != null && isFinite(v)) {
        out.push(Math.abs(v) < 0.05 ? "That is about as many wins as expected."
          : "That is " + Math.abs(v).toFixed(1) + (v > 0 ? " more" : " fewer") + " wins than expected.");
      }
    }
    if (r.best && r.best.e != null) {
      const m = T.matches[r.best.match];
      out.push("Its biggest win: " + esc(teamName(r.best.team)) + " beat " + esc(teamName(r.best.opp)) +
        (r.best.e < 0.5 ? " as " + aPct(pct(r.best.e)) + " underdog" : "") +
        (picked().length === 1 ? "" : " on " + esc(mapName(r.best.map))) + ", " + esc(matchLabel(m)) + ".");
    }
    if (r.worst && r.worst.e != null && r.worst.e >= 0.6) {
      const m = T.matches[r.worst.match];
      out.push("Its worst loss: " + esc(teamName(r.worst.team)) + " lost to " + esc(teamName(r.worst.opp)) +
        " with " + aPct(pct(r.worst.e)) + " chance to win, " + esc(matchLabel(m)) + ".");
    }
    if (r.teams.length) out.push("Played most by " + andList(r.teams.slice(0, 3).map((t) => esc(teamName(t[0])))) + ".");
    if (r.banShare >= 0.02) out.push("Banned on " + pct(r.banShare) + " of maps.");
    return out.join(" ");
  }

  function heroRow(r, B) {
    const comp = (r.comps || []).find((c) => c.n >= 2);
    return "<tr>" +
      '<td class="tr-hero">' + P.heroTile(r.id, { size: "sm", link: true }) + "</td>" +
      '<td class="small">' + esc(r.role || "—") + "</td>" +
      '<td class="num">' + pct(r.pickShare) + "</td>" +
      '<td class="num">' + pct(r.rawWin) + "</td>" +
      '<td class="num"><strong>' + pct(r.adjWin, 1) + "</strong></td>" +
      '<td class="num">' + signed(r.value) + "</td>" +
      '<td class="num"><span class="' + sampleClass(r.decided) + '">' + r.decided.toFixed(1) + "</span></td>" +
      '<td class="tr-desc small">' + heroBlurb(r, B) +
      (comp ? '<div class="tr-comp u-mt-2"><span class="dim">Most-run comp (' + comp.n + "):</span> " +
        P.compStrip(comp.heroes, { size: "xs", tight: true }) + "</div>" : "") + "</td></tr>";
  }

  /* The tier list itself: one picture card per hero, and the card gets
     smaller, quieter and greyer from S down to D, so the gap between
     tiers reads before a single number does. */
  /* Just the letter: the old names ("Meta-defining" …) were jargon (owner, 2026-12-06). */
  const TIER_NAME = {};
  function heroCard(r, tier, i) {
    const h = P.hero(r.id);
    const big = tier === "S" || tier === "A";
    const art = big ? (P.heroCard(r.id) || P.heroArtwork(r.id)) : null;
    const px = tier === "B" ? 64 : tier === "C" ? 52 : 44;
    const v = r.value;
    return '<li><a class="tr-card" href="hero.html?id=' + encodeURIComponent(r.id) + '" data-hero="' + esc(r.id) +
      '" style="--role-h:' + P.roleHue(h.role) + '" title="' + esc(h.name + " — " + pct(r.pickShare) + " pick, " +
        pct(r.adjWin, 1) + " adj. win, value " + signed(v)) + '">' +
      (big ? '<span class="tr-card__art">' + (art ? '<img src="' + esc(art) + '" alt="" loading="lazy" decoding="async">'
        : '<span class="tr-card__mono" aria-hidden="true">' + esc(P.heroInitials(h)) + "</span>") + "</span>"
        : '<span class="tr-card__face">' + P.heroFace(h, px) + "</span>") +
      '<span class="tr-card__body">' +
        '<span class="tr-card__pos">#' + (i + 1) + "</span>" +
        '<span class="tr-card__name">' + esc(h.name) + "</span>" +
        '<span class="tr-card__role">' + esc(h.role || "") + "</span>" +
        '<span class="tr-card__stats"><span><b>' + pct(r.adjWin, 1) + "</b> win</span>" +
          "<span><b>" + pct(r.pickShare) + "</b> pick</span></span>" +
        (big ? '<span class="tr-card__val" data-dir="' + (v > 0.05 ? "up" : v < -0.05 ? "down" : "flat") + '">' +
          signed(v) + ' <span class="tr-card__valw">wins </span>vs expected</span>' : "") +
      "</span></a></li>";
  }

  const HERO_HEAD = '<thead><tr><th scope="col">Hero</th><th scope="col">Role</th>' +
    '<th scope="col" class="num" title="Order-weighted share of team-maps listing this hero">Pick</th>' +
    '<th scope="col" class="num" title="Raw share of decided maps won">Win</th>' +
    '<th scope="col" class="num" title="Win rate after weighing event, bracket and opponent power; pulled toward 50% on small samples">Adj. win</th>' +
    '<th scope="col" class="num" title="Importance-weighted wins above what the two teams\' power predicted">Value</th>' +
    '<th scope="col" class="num" title="Order-weighted decided maps behind the win numbers">Maps</th>' +
    '<th scope="col">What the numbers say</th></tr></thead>';

  function renderHeroes() {
    const B = R.bucket(state.map || "*");
    if (!B) { P.mount("p-heroes", P.empty("◇", "No maps in this range", "Widen the date range or pick another region.")); return; }
    let rows = R.heroTiers(state.map || "*");
    if (state.role) rows = rows.filter((r) => r.role === state.role);
    const roleRank = (r) => { const i = ROLE_ORDER.indexOf(r.role); return i < 0 ? 9 : i; };
    const html = (W.tiers || []).map((t) => {
      /* Inside a tier the order is the ranking, led by pick rate (see
         standing() in tierstats.js). Role is shown on each card, so it
         does not drive the order. */
      const list = rows.filter((r) => r.tier === t.id).sort(S.byStanding);
      if (!list.length) return "";
      return '<section class="tr-tier u-mt-5" data-tier="' + esc(t.id) + '" aria-labelledby="tier-' + esc(t.id) + '">' +
        '<header class="tr-tier__rank">' +
          '<span class="tr-tier__letter" aria-hidden="true">' + esc(t.id) + "</span>" +
          '<h2 class="tr-tier__title visually-hidden" id="tier-' + esc(t.id) + '">' + esc(t.id) + " tier</h2>" +
          '<span class="tr-tier__count">' + list.length + " hero" + (list.length === 1 ? "" : "es") + "</span>" +
        "</header>" +
        '<div class="tr-tier__main">' +
          '<ol class="tr-roster">' + list.map((r, i) => heroCard(r, t.id, i)).join("") + "</ol>" +
          '<details class="tr-tier__more"><summary>Numbers</summary>' +
            '<div class="table-wrap u-mt-3"><table class="tbl tbl--compact tr-tbl">' + HERO_HEAD + "<tbody>" +
            list.map((r) => heroRow(r, B)).join("") + "</tbody></table></div></details>" +
        "</div></section>";
    }).join("");
    const low = rows.filter((r) => r.lowSample);
    P.mount("p-heroes",
      '<h2 class="u-mt-5">' + esc(mapName(state.map)) + (B.mode ? ' <span class="dim small">' + esc(B.mode) + "</span>" : "") +
      ' <span class="sample">' + B.maps + " maps</span></h2>" +
      (html || P.empty("◇", "Not enough picks to tier", "Widen the range.")) +
      (low.length ? '<details class="card u-mt-5 tr-low"><summary>Rarely picked · ' + low.length + "</summary>" +
        '<div class="table-wrap u-mt-3"><table class="tbl tbl--compact tr-tbl">' + HERO_HEAD + "<tbody>" +
        low.map((r) => heroRow(r, B)).join("") + "</tbody></table></div></details>" : ""));
  }

  /* ------------------------------------------------------------ comps */
  /* Comp cards, not a table: five big portraits, a win ring, a W–L pip
     strip and a pick meter, grouped into the same S–D bands as the hero
     tiers. Tap a portrait to keep only comps with that hero (tap more to
     narrow further); the sort switch flattens the bands into one ranking. */
  const compState = { heroes: (P.qs("ch") || "").split(",").filter(Boolean), sort: P.qs("cs") || "tier" };
  const COMP_SORTS = [["tier", "By tier"], ["played", "Most played"], ["win", "Best win"]];
  const compKey = (heroes) => heroes.slice().sort().join("+");
  const compHref = (r) => "stats.html?tab=comps&cmin=1&cc=" + encodeURIComponent(compKey(r.heroes)) +
    (picked().length === 1 ? "&cm=" + encodeURIComponent(state.map) : "");
  const teamMark = (id, px) => P.teamMark({ id: id, name: teamName(id) }, px);

  function pips(w, l) {
    const W2 = Math.round(w), L2 = Math.round(l), tot = W2 + L2;
    if (!tot) return '<span class="tc-pips tc-pips--none">No result recorded</span>';
    if (tot > 16) {
      return '<span class="tc-split" title="' + W2 + " won, " + L2 + ' lost"><span class="tc-split__w" style="flex:' + W2 +
        '"></span><span class="tc-split__l" style="flex:' + L2 + '"></span></span>';
    }
    let out = "";
    for (let i = 0; i < W2; i++) out += '<i class="tc-pip" data-r="w"></i>';
    for (let i = 0; i < L2; i++) out += '<i class="tc-pip" data-r="l"></i>';
    return '<span class="tc-pips" title="' + W2 + " won, " + L2 + ' lost">' + out + "</span>";
  }

  function compCard(r, i, maxShare) {
    const heroes = P.tierUI.byRole(r.heroes);
    const want = new Set(compState.heroes);
    const aw = r.adjWin == null ? 0.5 : r.adjWin;
    const v = r.value || 0;
    const dir = v > 0.05 ? "up" : v < -0.05 ? "down" : "flat";
    return '<article class="tc-card" data-tier="' + esc(r.tier || "") + '" data-heroes="' + esc(heroes.join(" ")) + '" style="--i:' + Math.min(i, 12) + '">' +
      '<header class="tc-card__top">' +
        '<span class="tc-rank">#' + (i + 1) + "</span>" +
        '<span class="tr-badge" data-tier="' + esc(r.tier || "") + '">' + esc(r.tier || "–") + "</span>" +
        '<span class="tc-card__maps"><b>' + r.apps + "</b> map" + (r.apps === 1 ? "" : "s") + "</span>" +
      "</header>" +
      '<div class="tc-heroes">' + heroes.map((id) => {
        const h = P.hero(id);
        return '<button type="button" class="tc-hero" data-hero="' + esc(id) + '" data-role="' + esc(h.role || "") + '" aria-pressed="' +
          (want.has(id) ? "true" : "false") + '" title="' + esc(h.name + " — show only comps with " + h.name) + '">' +
          '<span class="tc-hero__face">' + P.heroFace(h, 76) + "</span>" +
          '<span class="tc-hero__name">' + esc(h.name) + "</span></button>";
      }).join("") + "</div>" +
      '<div class="tc-stats">' +
        '<span class="tc-ring" style="--p:' + (aw * 100).toFixed(1) + '" title="Adjusted win: weighed for event, bracket and opponent power">' +
          "<b>" + pct(r.adjWin, 1) + "</b><small>adj. win</small></span>" +
        '<span class="tc-facts">' +
          '<span class="tc-fact"><span class="tc-fact__k">Record</span><b class="tc-fact__v">' + Math.round(r.wins) + "–" + Math.round(r.losses) + "</b>" + pips(r.wins, r.losses) + "</span>" +
          '<span class="tc-fact"><span class="tc-fact__k">Pick</span><b class="tc-fact__v">' + pct(r.pickShare, 1) + "</b>" +
            '<span class="tc-meter"><span style="width:' + Math.max(4, Math.round((r.pickShare / (maxShare || 1)) * 100)) + '%"></span></span></span>' +
          '<span class="tc-val" data-dir="' + dir + '" title="Importance-weighted wins above what the two teams\' power predicted">' +
            (dir === "up" ? "▲ " : dir === "down" ? "▼ " : "") + signed(v) + " wins vs expected</span>" +
        "</span>" +
      "</div>" +
      '<footer class="tc-card__foot">' +
        '<span class="tc-teams">' + (r.teams || []).slice(0, 4).map((t) => '<span class="tc-team" title="' + esc(teamName(t[0]) + " ran it " + Math.round(t[1]) + "×") + '">' +
          '<span class="tc-team__mark">' + teamMark(t[0], 22) + "</span><span class=\"tc-team__n\">" + Math.round(t[1]) + "</span></span>").join("") + "</span>" +
        '<a class="tc-go" href="' + esc(compHref(r)) + '">Full record →</a>' +
      "</footer></article>";
  }

  function renderComps() {
    const B = R.bucket(state.map || "*");
    if (!B) { P.mount("p-comps", ""); return; }
    const rows = R.compTiers(state.map || "*");
    const ok = rows.filter((r) => !r.lowSample);
    const maxShare = ok.reduce((m, r) => Math.max(m, r.pickShare || 0), 0);
    /* Every hero that appears in a tiered comp, for the filter strip. */
    const seen = new Map();
    ok.forEach((r) => r.heroes.forEach((h) => seen.set(h, (seen.get(h) || 0) + r.apps)));
    compState.heroes = compState.heroes.filter((h) => seen.has(h));
    const roleRank = (id) => { const k = ROLE_ORDER.indexOf(P.hero(id).role); return k < 0 ? 9 : k; };
    const pool = Array.from(seen.keys()).sort((a, b) => roleRank(a) - roleRank(b) || seen.get(b) - seen.get(a));
    const want = compState.heroes;
    const list = ok.filter((r) => want.every((h) => r.heroes.indexOf(h) >= 0));
    const by = compState.sort === "played" ? (a, b) => b.apps - a.apps || b.adjWin - a.adjWin
      : compState.sort === "win" ? (a, b) => b.adjWin - a.adjWin || b.apps - a.apps
        : (a, b) => S.byStanding(a, b) || b.apps - a.apps;
    list.sort(by);
    const shown = list.slice(0, 60);

    const bar = '<div class="tc-bar">' +
      '<div class="tc-sort" role="group" aria-label="Sort comps">' + COMP_SORTS.map((o) =>
        '<button type="button" data-sort="' + o[0] + '" aria-pressed="' + (compState.sort === o[0] ? "true" : "false") + '">' + esc(o[1]) + "</button>").join("") + "</div>" +
      '<div class="tc-filter"><span class="tc-filter__k">Must include</span><div class="tc-filter__heroes">' +
        pool.map((id) => {
          const h = P.hero(id);
          return '<button type="button" class="tc-chip" data-hero="' + esc(id) + '" data-role="' + esc(h.role || "") + '" aria-pressed="' +
            (want.indexOf(id) >= 0 ? "true" : "false") + '" title="' + esc(h.name + " · in " + seen.get(id) + " comp line-ups") + '">' +
            P.heroFace(h, 34) + "</button>";
        }).join("") + "</div>" +
        (want.length ? '<button type="button" class="tc-clear" data-clear="1">Clear ✕</button>' : "") +
      "</div></div>";

    let body;
    if (!ok.length) body = P.empty("◇", "No comp was run " + esc(String(W.compMinMaps)) + "+ times in this range", "Widen the range or pick All maps.");
    else if (!shown.length) body = P.empty("◇", "No tiered comp has all of those heroes", "Tap a highlighted hero to drop it, or clear the filter.");
    else if (compState.sort === "tier") {
      let idx = 0;
      body = (W.tiers || []).map((t) => {
        const inTier = shown.filter((r) => r.tier === t.id);
        if (!inTier.length) return "";
        const cards = inTier.map((r) => compCard(r, idx++, maxShare)).join("");
        return '<section class="tr-tier tc-tier u-mt-5" data-tier="' + esc(t.id) + '">' +
          '<header class="tr-tier__rank"><span class="tr-tier__letter" aria-hidden="true">' + esc(t.id) + "</span>" +
          '<h3 class="tr-tier__title visually-hidden">' + esc(t.id) + " tier</h3>" +
          '<span class="tr-tier__count">' + inTier.length + " comp" + (inTier.length === 1 ? "" : "s") + "</span></header>" +
          '<div class="tr-tier__main"><div class="tc-grid">' + cards + "</div></div></section>";
      }).join("");
    } else {
      body = '<div class="tc-grid tc-grid--flat u-mt-5">' + shown.map((r, i) => compCard(r, i, maxShare)).join("") + "</div>";
    }

    P.mount("p-comps",
      '<h2 class="u-mt-5">' + esc(mapName(state.map)) + ' <span class="sample">' + ok.length + " comps</span></h2>" +
      bar + body);

    const el = document.getElementById("p-comps");
    if (el && !el.dataset.bound) {
      el.dataset.bound = "1";
      el.addEventListener("click", (e) => {
        const s2 = e.target.closest("[data-sort]");
        const h = e.target.closest("button[data-hero]");
        const c = e.target.closest("[data-clear]");
        if (s2) compState.sort = s2.dataset.sort;
        else if (c) compState.heroes = [];
        else if (h) {
          const id = h.dataset.hero;
          const k = compState.heroes.indexOf(id);
          if (k >= 0) compState.heroes.splice(k, 1); else compState.heroes.push(id);
        } else return;
        P.setQs({ ch: compState.heroes.join(","), cs: compState.sort === "tier" ? "" : compState.sort });
        renderComps();
      });
      /* Hovering a hero lights up every comp that runs them. */
      const lite = (id) => el.querySelectorAll(".tc-card").forEach((card) => {
        const has = id && (" " + card.dataset.heroes + " ").indexOf(" " + id + " ") >= 0;
        card.classList.toggle("is-lit", !!has);
        card.classList.toggle("is-dim", !!id && !has);
      });
      let lit = null;
      const hover = (id) => { if (id !== lit) { lit = id; lite(id); } };
      el.addEventListener("mouseover", (e) => { const h = e.target.closest("button[data-hero]"); hover(h ? h.dataset.hero : null); });
      el.addEventListener("mouseleave", () => hover(null));
    }
  }

  /* ------------------------------------------------------------- bans */
  /* What pros take off the board here. Each team bans one hero a map and
     the two teams can't ban the same role, so bans read by role: the
     three most-banned heroes as big "banned" posters, the role split as
     one bar, each role's ban list, every map's usual bans as map cards
     (tap one to open its own list) and the pairs that go together. */
  const roleIcon = (role, px) => (P.roleIcon ? P.roleIcon(role, px) : "");
  function renderBans() {
    const key = state.map || "*";
    const bp = R.banProfile(key);
    if (!bp || !bp.rows.length) { P.mount("p-bans", P.empty("⊘", "No bans recorded in this range", "Widen the range.")); return; }
    const top3 = bp.rows.slice().sort((a, b) => b.rate - a.rate).slice(0, 3);
    const poster = (r, i) => {
      const h = P.hero(r.id);
      const art = P.heroCard(r.id) || P.heroArtwork(r.id);
      return '<a class="bn-poster" href="hero.html?id=' + encodeURIComponent(r.id) + '" data-place="' + (i + 1) + '" style="--role-h:' + P.roleHue(h.role) + '">' +
        '<span class="bn-poster__art">' + (art ? '<img src="' + esc(art) + '" alt="" loading="lazy" decoding="async">'
          : '<span class="bn-poster__face">' + P.heroFace(h, 120) + "</span>") + "</span>" +
        '<span class="bn-stamp" aria-hidden="true">Banned</span>' +
        '<span class="bn-poster__body">' +
          '<span class="bn-poster__place">#' + (i + 1) + " most banned</span>" +
          '<span class="bn-poster__name">' + esc(h.name) + "</span>" +
          '<span class="bn-poster__rate"><b>' + pct(r.rate) + '</b> of maps</span>' +
          '<span class="bn-poster__after">' + roleIcon(h.role, 14) + esc(h.role || "") + "</span>" +
        "</span></a>";
    };
    const split = '<div class="bn-split" role="img" aria-label="' + esc(ROLE_ORDER.map((role) => role + " " + pct((bp.byRole[role] || {}).share || 0)).join(", ") + " of bans") + '">' +
      ROLE_ORDER.map((role) => {
        const x = bp.byRole[role];
        const sh = x ? x.share : 0;
        return sh ? '<span class="bn-split__seg" data-role="' + esc(role) + '" style="flex:' + sh.toFixed(3) + '">' + roleIcon(role, 18) +
          "<b>" + esc(role) + "</b><span>" + pct(sh) + "</span></span>" : "";
      }).join("") + "</div>";
    const heroLine = (r, max) => {
      const h = P.hero(r.id);
      return '<a class="bn-row" href="hero.html?id=' + encodeURIComponent(r.id) + '" title="' + esc(h.name + ": banned on " + pct(r.rate) +
        " of maps; the team that banned it won " + pct(r.afterWin) + " (" + pct(r.afterAdj, 1) + " weighed)") + '">' +
        '<span class="bn-row__face">' + P.heroFace(h, 48) + "</span>" +
        '<span class="bn-row__mid"><span class="bn-row__name">' + esc(h.name) + "</span>" +
          '<span class="bn-row__bar"><span style="width:' + Math.max(3, Math.round((r.rate / max) * 100)) + '%"></span></span></span>' +
        '<span class="bn-row__end"><b class="bn-row__rate">' + pct(r.rate) + '</b><span class="bn-row__after">' + pct(r.afterWin) + " won</span></span></a>";
    };
    const cols = ROLE_ORDER.map((role) => {
      const x = bp.byRole[role];
      /* Highest ban rate first, always (owner, 2026-12-06). */
      const list = bp.rows.filter((r) => r.role === role).sort((a, b) => b.rate - a.rate);
      const max = list.reduce((m, r) => Math.max(m, r.rate), 0) || 1;
      return '<section class="bn-col" data-role="' + esc(role) + '"><h3 class="bn-col__hd">' + roleIcon(role, 22) + esc(role) + " bans" +
        (x ? ' <span class="bn-col__share">' + pct(x.share) + " of bans</span>" : "") + "</h3>" +
        (list.length ? '<div class="bn-col__list">' + list.slice(0, 8).map((r) => heroLine(r, max)).join("") + "</div>"
          : '<p class="dim small">None in this range.</p>') + "</section>";
    }).join("");
    let byMap = "";
    if (!state.map) {
      const slot = (B, role) => {
        const p2 = R.banProfile(B.map);
        const r = p2 && p2.byRole[role] && p2.byRole[role].top[0];
        if (!r) return '<span class="bn-slot bn-slot--none" data-role="' + esc(role) + '"><span class="bn-slot__face">' + roleIcon(role, 22) + '</span><span class="bn-slot__name">No ban</span><span class="bn-slot__pct">—</span></span>';
        const h = P.hero(r.id);
        return '<span class="bn-slot" data-role="' + esc(role) + '" title="' + esc(role + " ban: " + h.name + ", " + pct(r.rate) + " of maps") + '">' +
          '<span class="bn-slot__face">' + P.heroFace(h, 52) + "</span>" +
          '<span class="bn-slot__name">' + esc(h.name) + '</span><span class="bn-slot__pct">' + pct(r.rate) + "</span></span>";
      };
      byMap = '<h3 class="bn-h u-mt-7">The usual bans on every map</h3>' +
        '<div class="bn-maps u-mt-4">' + R.maps.map((B) => {
          const art = P.mapArt ? P.mapArt(B.map) : null;
          return '<button type="button" class="bn-map" data-map="' + esc(B.map) + '">' +
            '<span class="bn-map__hd"' + (art ? ' style="background-image:url(\'' + esc(art) + '\')"' : "") + ">" +
              '<span class="bn-map__name">' + esc(mapName(B.map)) + "</span>" +
              '<span class="bn-map__n">' + B.maps + " map" + (B.maps === 1 ? "" : "s") + "</span></span>" +
            '<span class="bn-map__slots">' + ROLE_ORDER.map((role) => slot(B, role)).join("") + "</span></button>";
        }).join("") + "</div>";
    }
    const pairs = bp.pairs.length ? '<h3 class="bn-h u-mt-7">Banned together</h3>' +
      '<div class="bn-pairs u-mt-4">' +
      bp.pairs.map((p2) => {
        const hs = P.tierUI.byRole(p2.heroes);
        return '<span class="bn-pair" title="' + esc(hs.map((h) => P.hero(h).name).join(" + ")) + '">' +
          hs.map((id) => '<span class="bn-pair__face">' + P.heroFace(P.hero(id), 52) + "</span>").join('<span class="bn-pair__plus">+</span>') +
          '<span class="bn-pair__n"><b>' + p2.n + "×</b><span>" + pct(p2.rate) + " of maps</span></span></span>";
      }).join("") + "</div>" : "";
    P.mount("p-bans",
      '<h2 class="u-mt-5">' + esc(mapName(state.map)) + ' <span class="sample">' + bp.maps + " maps · " + bp.total + " bans</span></h2>" +
      '<div class="bn-posters u-mt-5">' + top3.map(poster).join("") + "</div>" +
      '<h3 class="bn-h u-mt-6">Bans by role</h3>' + split +
      '<div class="bn-cols u-mt-5">' + cols + "</div>" + byMap + pairs);
    const el = document.getElementById("p-bans");
    if (el && !el.dataset.bound) {
      el.dataset.bound = "1";
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-map]");
        if (!b) return;
        state.map = b.dataset.map;
        update();
        const maps = document.getElementById("filters");
        if (maps) maps.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
      });
    }
  }

  /* ------------------------------------------------------------ boot */
  document.addEventListener("DOMContentLoaded", () => {
    if (!T || !T.maps || !T.maps.length) {
      P.mount("p-heroes", P.empty("◇", "No spreadsheet import yet", "Run the sheet-sync workflow to build the tier data."));
      return;
    }
    renderProvenance();
    /* Region is a menu in the filter row, as on the game's page; the bar
       follows it so its relative windows count back from that region. */
    /* The view tabs ride in the range bar, right of the time buttons
       (owner, 2026-12-06). */
    TR.mount("tr-range", { region: state.region || null, slot: document.getElementById("viewbar") });
    TR.onChange(update);
    showView();
    update();
  });
})();
