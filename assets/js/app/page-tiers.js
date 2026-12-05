/* =====================================================================
   OWCS Comp Tracker — app/page-tiers.js
   tiers.html: S–D hero and comp tiers per map, a team power ranking, for
   a chosen viewing date and range. All maths in app/tierstats.js; this
   file only reads the controls and draws.

   Data: window.OWCS_SHEET_TIERS (spreadsheet imported; dates ESTIMATED
   from the official schedule, config/external/sheet_schedule.json).
   State lives in the URL so a view can be linked:
     ?t=1|2|3|7|14|30|60|90|custom&tf=…&tt=…&region=…&map=…&role=…&tab=…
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
  const REGIONS = [["", "All regions"], ["na", "North America"], ["emea", "EMEA"], ["korea", "Korea"],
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

  const state = { region: REGIONS.some((r) => r[0] === P.qs("region")) ? P.qs("region") : "", map: P.qs("map") || "", role: P.qs("role") || "" };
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
  const mapName = (id) => (id === "*" || !id ? "All maps" : P.mapInfo(id).name || id);
  const fmtDate = (iso) => (iso ? P.fmtDate(iso) : "—");
  const matchLabel = (m) => {
    if (!m) return "";
    const stage = STAGE_NAMES[m.s] || m.s || "";
    const where = m.r === "international" || !m.r ? stage : (REGION_SHORT[m.r] || m.r) + " " + stage;
    return where + (m.f ? " · " + m.f : "");
  };
  const sampleClass = (n) => (n >= 20 ? "sample" : n >= 6 ? "sample sample--small" : "sample sample--tiny");

  /* --------------------------------------------------------- filters */
  function renderFilters() {
    const sel = (key, label, opts) => '<label class="field"><span class="mx-label">' + esc(label) +
      '</span><select class="input" data-key="' + key + '">' + opts.map((o) => '<option value="' + esc(o[0]) + '"' +
        (String(state[key]) === String(o[0]) ? " selected" : "") + ">" + esc(o[1]) + "</option>").join("") +
      "</select></label>";
    const el = document.getElementById("filters");
    /* Region lives in the pinned time-range bar (beside the dates, in
       view all the way down the tier list); role stays here. */
    el.innerHTML = '<div class="mx-grid">' +
      sel("role", "Role", [["", "All roles"]].concat(ROLE_ORDER.map((r) => [r, r]))) +
      "</div>";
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

  function opts() {
    const w = TR.buildOpts({ region: state.region || null });
    return { asOf: w.asOf, from: w.from || null, region: state.region || null };
  }

  /* ---------------------------------------------------------- render */
  function update() {
    P.setQs({ region: state.region, map: state.map, role: state.role });
    R = S.compute(T, ROLES, opts());
    missingMap = state.map && !R.bucket(state.map) ? state.map : "";
    if (missingMap) state.map = "";
    renderSummary();
    renderMaps();
    /* Each tab is drawn when it is (or next becomes) visible. */
    P.whenShown("p-heroes", renderHeroes);
    P.whenShown("p-comps", renderComps);
    P.whenShown("p-bans", renderBans);
    P.whenShown("p-power", renderPower);
  }

  function renderProvenance() {
    P.mount("provenance", P.tierUI ? P.tierUI.sourceBadge() : "");
  }

  function renderSummary() {
    const B = R.bucket("*");
    const n = B ? B.maps : 0;
    const region = (REGIONS.find((r) => r[0] === (state.region || "")) || REGIONS[0])[1];
    P.mount("summary", '<p class="small">' +
      (n ? "<strong>" + n + "</strong> maps (" + B.decided + " with a recorded winner) " +
        (B.from === B.to ? "on <strong>" + esc(fmtDate(B.to)) + "</strong>"
          : "between <strong>" + esc(fmtDate(B.from)) + "</strong> and <strong>" + esc(fmtDate(B.to)) + "</strong>") +
        " · " + esc(region) +
        " · team power as of <strong>" + esc(fmtDate(R.asOf)) + "</strong>"
        : "No maps in this time range.") +
      ' <span class="dim">(estimated dates)</span></p>' + (n < 20 ? TR.widenHtml() : "") +
      (missingMap ? '<p class="small u-mt-2" role="status">' + esc(mapName(missingMap)) +
        " wasn't played in this range (it may have been out of the map pool), so all maps are shown. " +
        "Widen the time range to see it.</p>" + TR.widenHtml() : ""));
    TR.note("tr-range", "<b>" + n + "</b> pro map" + (n === 1 ? "" : "s"));
  }

  function renderMaps() {
    const all = R.bucket("*");
    const btn = (id, label, n, mode) => '<button type="button" class="tr-map" data-map="' + esc(id) + '" aria-pressed="' +
      (state.map === id ? "true" : "false") + '"' + (mode ? ' title="' + esc(mode) + '"' : "") + ">" + esc(label) +
      ' <span class="count">' + n + "</span></button>";
    const el = P.mount("maps", btn("", "All maps", all ? all.maps : 0) +
      R.maps.map((b) => btn(b.map, mapName(b.map), b.maps, b.mode)).join(""));
    if (el && !el.dataset.bound) {
      el.dataset.bound = "1";
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-map]");
        if (!b) return;
        state.map = b.dataset.map;
        update();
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
        (state.map ? "" : " on " + esc(mapName(r.best.map))) + ", " + esc(matchLabel(m)) + ".");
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
  const TIER_NAME = { S: "Meta-defining", A: "Strong", B: "Solid", C: "Situational", D: "Avoid for now" };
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
        '<span class="tr-card__stats"><span><b>' + pct(r.adjWin, 1) + "</b> adj. win</span>" +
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
          '<h2 class="tr-tier__title" id="tier-' + esc(t.id) + '"><span class="visually-hidden">Tier ' + esc(t.id) + ": </span>" +
            esc(TIER_NAME[t.id] || "Tier " + t.id) + "</h2>" +
          '<span class="tr-tier__count">' + list.length + " hero" + (list.length === 1 ? "" : "es") + "</span>" +
        "</header>" +
        '<div class="tr-tier__main">' +
          '<p class="tr-tier__blurb">' + esc(t.blurb || "") + "</p>" +
          '<ol class="tr-roster">' + list.map((r, i) => heroCard(r, t.id, i)).join("") + "</ol>" +
          '<details class="tr-tier__more"><summary>See the numbers for tier ' + esc(t.id) +
            " <span class=\"dim\">· pick, win, adj. win, value, and why</span></summary>" +
            '<div class="table-wrap u-mt-3"><table class="tbl tbl--compact tr-tbl">' + HERO_HEAD + "<tbody>" +
            list.map((r) => heroRow(r, B)).join("") + "</tbody></table></div></details>" +
        "</div></section>";
    }).join("");
    const low = rows.filter((r) => r.lowSample);
    P.mount("p-heroes",
      '<h2 class="u-mt-5">' + esc(mapName(state.map)) + (B.mode ? ' <span class="dim small">' + esc(B.mode) + "</span>" : "") +
      ' <span class="sample">' + B.maps + " maps · " + B.teamMaps + " team-maps</span></h2>" +
      (html || P.empty("◇", "Not enough picks to tier", "Widen the range.")) +
      (low.length ? '<details class="card u-mt-5 tr-low"><summary>Low sample (' + low.length + " heroes on under " +
        pct(W.minPickShare) + " of team-maps, or under " + esc(String(W.minPicks)) + " weighted listings)</summary>" +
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
    (state.map ? "&cm=" + encodeURIComponent(state.map) : "");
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
          '<h3 class="tr-tier__title"><span class="visually-hidden">Tier ' + esc(t.id) + ": </span>" + esc(TIER_NAME[t.id] || "Tier " + t.id) + "</h3>" +
          '<span class="tr-tier__count">' + inTier.length + " comp" + (inTier.length === 1 ? "" : "s") + "</span></header>" +
          '<div class="tr-tier__main"><div class="tc-grid">' + cards + "</div></div></section>";
      }).join("");
    } else {
      body = '<div class="tc-grid tc-grid--flat u-mt-5">' + shown.map((r, i) => compCard(r, i, maxShare)).join("") + "</div>";
    }

    P.mount("p-comps",
      '<h2 class="u-mt-5">' + esc(mapName(state.map)) + ' <span class="sample">' + B.teamMaps + " team-maps · " + ok.length + " tiered comps</span></h2>" +
      '<p class="small dim">A comp is the five heroes a team\'s players were listed with first, where all five are known. ' +
      "A comp needs " + esc(String(W.compMinMaps)) + " runs to get a tier, and tiers are cut across every comp on the map. " +
      "Tap a hero to see only the comps with it.</p>" + bar + body);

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
          '<span class="bn-poster__after">' + roleIcon(h.role, 14) + esc(h.role || "") + " · the banning team won " + pct(r.afterWin) + "</span>" +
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
      const list = bp.rows.filter((r) => r.role === role);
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
        '<p class="small dim">The most-banned hero in each role, and how often it goes. Tap a map for its full ban list.</p>' +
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
      '<p class="small dim">The two bans that land on the same map most often.</p><div class="bn-pairs u-mt-4">' +
      bp.pairs.map((p2) => {
        const hs = P.tierUI.byRole(p2.heroes);
        return '<span class="bn-pair" title="' + esc(hs.map((h) => P.hero(h).name).join(" + ")) + '">' +
          hs.map((id) => '<span class="bn-pair__face">' + P.heroFace(P.hero(id), 52) + "</span>").join('<span class="bn-pair__plus">+</span>') +
          '<span class="bn-pair__n"><b>' + p2.n + "×</b><span>" + pct(p2.rate) + " of maps</span></span></span>";
      }).join("") + "</div>" : "";
    P.mount("p-bans",
      '<h2 class="u-mt-5">' + esc(mapName(state.map)) + ' <span class="sample">' + bp.maps + " maps · " + bp.total + " bans</span></h2>" +
      '<p class="small hm-rule"><b>How bans work:</b> each team bans one hero per map and the two teams can\'t ban the same role, ' +
      "so a map loses heroes from two different roles. \"Won\" is how the team that banned it did.</p>" +
      '<div class="bn-posters u-mt-5">' + top3.map(poster).join("") + "</div>" +
      '<h3 class="bn-h u-mt-6">Which role gets banned</h3>' + split +
      '<div class="bn-cols u-mt-5">' + cols + "</div>" + byMap + pairs);
    const el = document.getElementById("p-bans");
    if (el && !el.dataset.bound) {
      el.dataset.bound = "1";
      el.addEventListener("click", (e) => {
        const b = e.target.closest("[data-map]");
        if (!b) return;
        state.map = b.dataset.map;
        update();
        const maps = document.getElementById("maps");
        if (maps) maps.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
      });
    }
  }

  /* ------------------------------------------------------------ power */
  function renderPower() {
    let rows = R.power;
    if (state.region && state.region !== "international" && state.region !== "asia") rows = rows.filter((r) => r.region === state.region);
    const move = (r) => {
      if (!r.prevRank || r.prevRank === r.rank) return '<span class="dim">–</span>';
      const d = r.prevRank - r.rank;
      return '<span class="tr-move" data-dir="' + (d > 0 ? "up" : "down") + '">' + (d > 0 ? "▲" : "▼") + Math.abs(d) + "</span>";
    };
    P.mount("p-power",
      '<p class="small dim u-mt-5">Power as of <strong>' + esc(fmtDate(R.asOf)) + "</strong>: an Elo rating that starts " +
      "at the team's region tier and moves after every map (more at bigger events and deeper in the bracket), plus a " +
      "bonus or penalty for the team's record in its current regional stage. Movement is since the start of the range" +
      (R.from ? " (" + esc(fmtDate(R.from)) + ")" : "") + ". This is what decides how much each hero's win is worth.</p>" +
      '<div class="table-wrap u-mt-4"><table class="tbl tbl--compact"><thead><tr>' +
      '<th scope="col" class="num">#</th><th scope="col">Move</th><th scope="col">Team</th><th scope="col">Region</th>' +
      '<th scope="col" class="num">Power</th><th scope="col" class="num">Elo</th><th scope="col" class="num">Standings</th>' +
      '<th scope="col" class="num">Maps W–L</th><th scope="col">Current stage</th><th scope="col">Last played</th></tr></thead><tbody>' +
      rows.map((r) => "<tr>" +
        '<td class="num">' + r.rank + "</td><td>" + move(r) + "</td>" +
        "<td>" + P.anyTeamPlate(r.team, { size: "sm" }) + "</td>" +
        '<td class="small">' + esc(REGION_SHORT[r.region] || "—") + "</td>" +
        '<td class="num"><strong>' + Math.round(r.power) + "</strong></td>" +
        '<td class="num">' + Math.round(r.elo) + "</td>" +
        '<td class="num">' + signed(r.bonus, 0) + "</td>" +
        '<td class="num">' + r.w + "–" + r.l + "</td>" +
        '<td class="small">' + (r.stage ? esc((REGION_SHORT[r.stage.key.split("/")[0]] || "") + " " +
          (STAGE_NAMES[r.stage.key.split("/")[1]] || "")) + " · " + r.stage.w + "–" + r.stage.l : "—") + "</td>" +
        '<td class="small">' + esc(fmtDate(r.last)) + "</td></tr>").join("") +
      "</tbody></table></div>");
  }

  /* -------------------------------------------------------------- how */
  function renderHow() {
    const ev = W.eventWeight || {};
    const rt = W.regionTier || {};
    const li = (k, v) => "<tr><th scope=\"row\">" + esc(k) + '</th><td class="num">' + esc(String(v)) + "</td></tr>";
    P.mount("p-how",
      '<div class="lane-grid u-mt-5">' +
      '<section class="card"><h2>A win is not just a win</h2><p class="small">Every map result gets a <strong>value</strong>:</p>' +
      '<p class="mono small">importance × (result − expected)</p>' +
      '<ul class="small"><li><strong>importance</strong> = event weight × bracket weight (tables below).</li>' +
      "<li><strong>expected</strong> = the winner's chance from both teams' power just before that map. Beating a stronger team " +
      "earns a lot, beating a much weaker one very little, and losing to a weaker team costs a lot.</li>" +
      "<li><strong>Adjusted win</strong> = 50% + a hero's summed value ÷ (its summed importance + " + esc(String(W.shrink)) +
      "). The extra " + esc(String(W.shrink)) + " pulls small samples toward 50%, so a 3–0 hero can't top a 40–25 one.</li>" +
      "<li>Each listing counts by order: a player's only hero = 1; two heroes = " + esc((W.listWeights || {})["2"].join(" / ")) +
      "; three = " + esc((W.listWeights || {})["3"].join(" / ")) + ". The sheet lists heroes, not time played.</li></ul>" +
      '<h3 class="u-mt-4">Tiers</h3><p class="small">Cut within each role on each map. Score = ' +
      esc(String((W.pick || {}).weight)) + " × √(pick share ÷ most-picked in the role) + " + esc(String((W.win || {}).weight)) +
      " × adjusted win scaled over 50% ± " + pct((W.win || {}).span) + ", out of 100. " +
      (W.tiers || []).map((t) => "<strong>" + esc(t.id) + "</strong> ≥ " + (t.min < 0 ? "anything" : t.min)).join(" · ") +
      ". Heroes on under " + pct(W.minPickShare) + " of team-maps (or under " + esc(String(W.minPicks)) +
      " weighted listings) are shown as low sample.</p></section>" +
      '<section class="card"><h2>Power ranking</h2><p class="small">Elo starts at the region tier and moves by ' +
      esc(String((W.elo || {}).k)) + " × importance × (result − expected) after every map. International results are what " +
      "move regions against each other. A team's record in its current regional stage adds up to ±" +
      Math.round(((W.standings || {}).blend || 0) * ((W.standings || {}).points || 0)) + " points.</p>" +
      '<div class="table-wrap u-mt-3"><table class="tbl tbl--compact tbl--fit"><caption>Region tier (starting rating)</caption><tbody>' +
      Object.keys(rt).map((k) => li(k === "default" ? "Other / unknown" : (REGION_SHORT[k] || k), rt[k])).join("") + "</tbody></table></div></section>" +
      '<section class="card"><h2>Event weight</h2><div class="table-wrap u-mt-3"><table class="tbl tbl--compact tbl--fit"><tbody>' +
      Object.keys(ev).map((k) => li(STAGE_NAMES[k] || (k === "asia/stage-1" ? "Asia Stage 1 championship" : k), "× " + ev[k])).join("") +
      "</tbody></table></div></section>" +
      '<section class="card"><h2>Bracket weight</h2><div class="table-wrap u-mt-3"><table class="tbl tbl--compact tbl--fit"><tbody>' +
      (W.bracketWeight || []).map((p) => li(p[0], "× " + p[1])).join("") + li("anything else", "× " + W.bracketDefault) +
      li("“Group A/B …” rounds", "× " + W.groupPrefixFactor + " more") + "</tbody></table></div></section>" +
      "</div>" +
      '<p class="small dim u-mt-5">Every number above lives in <span class="mono">config/tier_weights.json</span>; stage dates in ' +
      '<span class="mono">config/external/sheet_schedule.json</span>. Edit either and run ' +
      '<span class="mono">python3 pipeline/sheet_sync.py rebuild</span>.</p>');
  }

  /* ------------------------------------------------------------ boot */
  document.addEventListener("DOMContentLoaded", () => {
    if (!T || !T.maps || !T.maps.length) {
      P.mount("p-heroes", P.empty("◇", "No spreadsheet import yet", "Run the sheet-sync workflow to build the tier data."));
      return;
    }
    renderProvenance();
    TR.mount("tr-range", { region: state.region || null, regions: REGIONS,
      onRegion: (v) => { state.region = v; update(); } });
    TR.onChange(update);
    renderFilters();
    renderHow();
    update();
    P.initTabs(document, { key: "tab" });
  });
})();
