/* =====================================================================
   OWCS Comp Tracker — app/page-home.js
   The home snapshot, for a high-rank / FACEIT player who wants the best,
   highest-value picks now:

     1. S tier right now      — per role, recent window, rising / falling
     2. Most banned           — ban rate, the usual ban per role, pairs
     3. Every map             — most-run comp (details on hover), S-tier
                                heroes, the usual tank / damage / support ban
     4. Comps that made noise — the biggest wins, upsets accented; a
                                card opens its whole series (app/seriesview.js)
   (the broadcast VOD feed, page-maps.js, stays below)

   Window + region live in the URL (?w=recent|30|stage|season&region=…).
   Maths: app/tierstats.js. Shared drawing: app/tierui.js.
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  const T = window.OWCS_SHEET_TIERS;
  const S = P && P.tierStats;
  const U = P && P.tierUI;
  if (!P || !S || !U) return;
  const esc = P.esc;
  const ROLES = U.roles();
  const pct = U.pct;

  const TR = P.timeRange;
  const REGIONS = [["", "All regions"], ["na", "NA"], ["emea", "EMEA"], ["korea", "Korea"], ["china", "China"],
    ["japan", "Japan"], ["pacific", "Pacific"]];
  const ROLE_ICON = { Tank: P.roleIcon("Tank", 15), Damage: P.roleIcon("Damage", 15), Support: P.roleIcon("Support", 15) };

  const state = { region: REGIONS.some((r) => r[0] === P.qs("region")) ? P.qs("region") : "", mapQ: "", mode: "", allMaps: false, allBans: false };
  const BANS_SHOWN = 5;
  /* How many map cards show before "Show all": almost every map played.
     The maps (most played first) that cover 97% of the window's games,
     at least 12, rounded up to fill the last row of two. Only the long
     tail — a map or two played once — waits behind the button. */
  const MAPS_MIN = 12, MAPS_COVER = 0.97;
  function mapsShown(list) {
    const total = list.reduce((s, B) => s + (B.maps || 0), 0);
    let n = 0, sum = 0;
    while (n < list.length && sum < total * MAPS_COVER) sum += list[n++].maps || 0;
    n = Math.max(n, Math.min(MAPS_MIN, list.length));
    if (n % 2 && n < list.length) n += 1;
    return n;
  }
  let cur = null, prev = null, label = "", link = "";

  /* ----------------------------------------------------------- window
     The site-wide time range (app/timerange.js), 7 days unless the
     visitor picks another. Relative windows count back from the chosen
     region's own newest map. The arrows compare with the window of the
     same length just before — when that window is inside the season. */
  function run() {
    const region = state.region || null;
    const r = TR.resolve({ region: region });
    cur = S.compute(T, ROLES, { asOf: r.to, from: r.from || null, region: region });
    prev = r.prev && r.prev.from >= ((T.dates || {}).min || "")
      ? S.compute(T, ROLES, { asOf: r.prev.to, from: r.prev.from, region: region }) : null;
    label = r.label;
    link = "t=" + encodeURIComponent(r.key) + (r.key === "custom" ? "&tf=" + r.from + "&tt=" + r.to : "");
    if (state.region) link += "&region=" + state.region;
  }

  const tiersHref = (extra) => "tiers.html?" + link + (extra ? "&" + extra : "");

  /* -------------------------------------------------------- controls */
  function renderControls() {
    const seg = (key, opts) => '<div class="seg" role="group" aria-label="Region">' +
      opts.map((o) => '<button type="button" data-' + key + '="' + esc(o[0]) + '" aria-pressed="' +
        (state[key] === o[0] ? "true" : "false") + '">' + esc(o[1]) + "</button>").join("") + "</div>";
    P.mount("hm-controls", seg("region", REGIONS));
  }

  function renderWindowLine() {
    const B = cur.bucket("*");
    const n = B ? B.maps : 0;
    TR.note("hm-range", "<b>" + n + "</b> map" + (n === 1 ? "" : "s") +
      (state.region ? " · " + esc((REGIONS.find((r) => r[0] === state.region) || [])[1]) : ""));
    /* A short window in a quiet region can be thin; say so, and offer
       the wider window in one tap rather than leaving a sparse page. */
    P.mount("hm-window", !n ? "No maps in this window." + TR.widenHtml()
      : (n < 20 ? '<span class="dim">Only ' + n + " maps.</span>" + TR.widenHtml() : ""));
  }

  /* ---------------------------------------------------------- S tier */
  function trendChip(now, before) {
    const vs = P.timeRange && P.timeRange.prevPhrase ? P.timeRange.prevPhrase() : "the previous window";
    if (before == null) return '<span class="trend" data-dir="new" title="Not picked in ' + vs + '">NEW</span>';
    const d = Math.round((now - before) * 100);
    if (Math.abs(d) < 2) return '<span class="trend" data-dir="flat" title="Pick share about the same as ' + vs + '">±' + Math.abs(d) + "</span>";
    return '<span class="trend" data-dir="' + (d > 0 ? "up" : "down") + '" title="Pick share vs ' + vs + ', in points">' +
      (d > 0 ? "▲ " : "▼ ") + Math.abs(d) + "</span>";
  }

  function renderSTier() {
    const rows = cur.heroTiers("*");
    const before = new Map(prev ? prev.heroTiers("*").map((r) => [r.id, r.pickShare]) : []);
    /* The single strongest hero across all three roles: its card's
       border glows pink on hover; its text keeps its colours. */
    const champ = (rows.filter((r) => r.tier === "S" && !r.lowSample).sort(S.byStanding)[0] || {}).id;
    /* One card per S-tier hero. The role's #1 gets the big card; each
       card leans toward the pointer (see bindTilt) and rises in on load. */
    const card = (r, i, all, k) => {
      const art = P.heroCard(r.id) || P.heroArtwork(r.id);
      const h = P.hero(r.id);
      const stat = (v, k2, tip) => '<span class="hm-stat"' + (tip ? ' title="' + esc(tip) + '"' : "") + "><b>" + v + "</b><i>" + k2 + "</i></span>";
      return '<a class="hm-hero' + (i === 0 ? " hm-hero--lead" : "") + (r.id === champ ? " hm-hero--champ" : "") + '" data-tier="' + esc(r.tier) + '" style="--role-h:' + P.roleHue(h.role) +
        ";--i:" + (k * 3 + i) + '" href="hero.html?id=' + encodeURIComponent(r.id) + '" aria-label="' +
        esc(h.name + ", " + r.tier + " tier: " + pct(r.pickShare) + " pick, " + pct(r.adjWin, 1) + " win") + '">' +
        /* Art and its light sit in one clipped layer, so the rounded
           corners hold while the card tilts (Chrome drops overflow
           clipping on 3D-transformed boxes). */
        '<span class="hm-hero__media" aria-hidden="true">' +
        (art ? '<img class="hm-hero__art" src="' + esc(art) + '" alt="" loading="lazy" decoding="async">'
          : '<span class="hm-hero__mono">' + esc(P.heroInitials(h)) + "</span>") +
        '<span class="hm-hero__shade"></span><span class="hm-hero__sheen"></span><span class="hm-hero__wash"></span></span>' +
        '<span class="hm-hero__top" aria-hidden="true"><span class="hm-hero__tier">' + esc(r.tier) + "</span>" +
          '<span class="hm-hero__rank">#' + (i + 1) + "</span></span>" +
        (prev ? '<span class="hm-hero__trend">' + trendChip(r.pickShare, before.get(r.id)) + "</span>" : "") +
        '<span class="hm-hero__body" aria-hidden="true"><span class="hm-hero__name">' + esc(h.name) + "</span>" +
        '<span class="hm-hero__stats">' + stat(pct(r.pickShare), "pick") +
          stat(pct(r.adjWin, 1), "win", "Win rate, weighted for how strong the opponent was") +
          (r.banShare >= 0.03 ? stat(pct(r.banShare), "ban") : "") + "</span></span></a>";
    };
    /* Hero cards and "Also strong" rows open the hero dialog
       (app/heroview.js) over this page; the href is the fallback. */
    const mini = (r) => '<a class="hm-mini" href="hero.html?id=' + encodeURIComponent(r.id) + '" title="' +
      esc(P.hero(r.id).name + ": " + pct(r.pickShare) + " pick, " + pct(r.adjWin, 1) + " win") + '">' +
      P.heroFace(P.hero(r.id), 32) + '<span class="hm-mini__name">' + esc(P.hero(r.id).name) + "</span>" +
      '<span class="hm-mini__v">' + pct(r.pickShare) + "</span>" + (prev ? trendChip(r.pickShare, before.get(r.id)) : "") + "</a>";
    const cols = U.ROLE_ORDER.map((role, k) => {
      const list = rows.filter((r) => r.role === role && !r.lowSample).sort(S.byStanding);
      let top = list.filter((r) => r.tier === "S");
      if (!top.length) top = list.slice(0, 1);
      const next = list.filter((r) => top.indexOf(r) < 0 && (r.tier === "A" || r.tier === "S")).slice(0, 5);
      return '<div class="hm-role" style="--role-h:' + P.roleHue(role) + '"><h3 class="hm-role__hd"><span aria-hidden="true">' + ROLE_ICON[role] + "</span> " + esc(role) + "</h3>" +
        '<div class="hm-role__s">' + top.slice(0, 3).map((r, i, a) => card(r, i, a, k)).join("") + "</div>" +
        (next.length ? '<p class="hm-role__k">Also strong</p><div class="hm-role__a">' + next.map(mini).join("") + "</div>" : "") +
        "</div>";
    }).join("");
    P.mount("hm-stier", '<div class="hm-roles">' + cols + "</div>");
  }

  /* The hero cards lean a few degrees toward the pointer and catch a
     light where it sits. Mouse and pen only; off for reduced motion. */
  function bindTilt(host) {
    const ok = window.matchMedia && window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)");
    if (!host || !ok || !ok.matches) return;
    let on = null;
    const reset = (el) => { if (el) ["--rx", "--ry", "--mx", "--my"].forEach((v) => el.style.removeProperty(v)); };
    host.addEventListener("pointermove", (e) => {
      const el = e.target.closest(".hm-hero");
      if (el !== on) { reset(on); on = el; }
      if (!el || e.pointerType === "touch") return;
      const b = el.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      el.style.setProperty("--ry", ((x - 0.5) * 8).toFixed(2) + "deg");
      el.style.setProperty("--rx", ((0.5 - y) * 6).toFixed(2) + "deg");
      el.style.setProperty("--mx", (x * 100).toFixed(1) + "%");
      el.style.setProperty("--my", (y * 100).toFixed(1) + "%");
    });
    host.addEventListener("pointerleave", () => { reset(on); on = null; });
  }

  /* ------------------------------------------------------------ bans */
  function renderBans() {
    const bp = cur.banProfile("*");
    if (!bp || !bp.rows.length) { P.mount("hm-bans", P.empty("⊘", "No bans recorded in this window", "")); return; }
    const before = new Map(prev && prev.banProfile("*") ? prev.banProfile("*").rows.map((r) => [r.id, r.rate]) : []);
    const all10 = bp.rows.slice(0, 10);
    const top = state.allBans ? all10 : all10.slice(0, BANS_SHOWN);
    const max = top[0].rate || 1;
    const trend = (r) => {
      if (!prev) return "";
      const b = before.get(r.id);
      if (b == null) return '<span class="trend" data-dir="new">NEW</span>';
      const d = Math.round((r.rate - b) * 100);
      return Math.abs(d) < 2 ? '<span class="trend" data-dir="flat">±' + Math.abs(d) + "</span>"
        : '<span class="trend" data-dir="' + (d > 0 ? "up" : "down") + '">' + (d > 0 ? "▲ " : "▼ ") + Math.abs(d) + "</span>";
    };
    const row = (r, i) => {
      const h = P.hero(r.id);
      const tipBody = '<strong class="tip__title">' + esc(h.name) + " — banned on " + pct(r.rate) + " of maps</strong>" +
        '<span class="tip__line">Teams that banned it won <b>' + pct(r.afterWin) + "</b> of those maps (" +
        pct(r.afterAdj, 1) + " weighted for opponent).</span>" +
        (r.teams.length ? '<span class="tip__line">Banned most by ' + r.teams.slice(0, 3).map((t) => esc(U.teamName(t[0])) + " (" + t[1] + ")").join(", ") + "</span>" : "");
      return '<li class="hm-ban">' + U.tip(
        '<span class="hm-ban__rank">' + (i + 1) + "</span>" +
        '<span class="hm-ban__face" style="--role-h:' + P.roleHue(h.role) + '">' + P.heroFace(h, 44) + "</span>" +
        '<span class="hm-ban__who"><span class="hm-ban__name">' + esc(h.name) + '</span><span class="hm-ban__role">' + esc(h.role) + "</span></span>" +
        '<span class="hm-ban__bar"><span style="width:' + Math.round((r.rate / max) * 100) + '%"></span></span>' +
        '<span class="hm-ban__rate">' + pct(r.rate) + "</span>" + trend(r), tipBody, { cls: "tip--row" }) + "</li>";
    };
    const roleCard = (role) => {
      const x = bp.byRole[role];
      if (!x) return "";
      return '<div class="hm-banrole"><p class="hm-banrole__hd"><span aria-hidden="true">' + P.roleIcon(role, 13) + "</span> " + esc(role) +
        ' <span class="dim">· ' + pct(x.share) + "</span></p>" +
        x.top.map((r) => '<p class="hm-banrole__row">' + P.heroFace(P.hero(r.id), 28) + "<span>" + esc(P.hero(r.id).name) +
          "</span><b>" + pct(r.rate) + "</b></p>").join("") + "</div>";
    };
    P.mount("hm-bans",
      '<div class="hm-bans">' +
      '<div><ol class="hm-banlist" aria-label="Most banned heroes">' + top.map(row).join("") + "</ol>" +
      (all10.length > BANS_SHOWN ? '<button type="button" class="btn btn--ghost btn--sm more-btn" data-more-bans aria-expanded="' +
        state.allBans + '">' + (state.allBans ? "Show top " + BANS_SHOWN + " only" : "Show top " + all10.length) + "</button>" : "") +
      "</div>" +
      '<div class="hm-banside">' +
      '<p class="hm-role__k hm-banside__k">Top ban by role</p>' +
      '<div class="hm-banroles">' + U.ROLE_ORDER.map(roleCard).join("") + "</div>" +
      (bp.pairs.length ? '<p class="hm-role__k u-mt-4">Banned together</p><div class="hm-pairs">' +
        bp.pairs.slice(0, 4).map((p) => '<span class="hm-pair">' + U.faces(U.byRole(p.heroes), 26) + "<b>" + p.n + "×</b></span>").join("") + "</div>" : "") +
      '<p class="u-mt-4"><a class="sec-link" href="' + esc(tiersHref("tab=bans")) + '">Bans for every map →</a></p>' +
      "</div></div>");
  }

  /* ------------------------------------------------------------ maps */
  /* A short window often has no line-up run twice on a map. Then the
     card shows the most-run comp over a longer stretch, and says so. */
  let longer = null;
  const LONG_DAYS = 60;
  const topComp = (res, map) => res.compTiers(map).slice()
    .sort((a, b) => b.apps - a.apps || (b.adjWin - a.adjWin) || a.id.localeCompare(b.id))[0] || null;

  const fold = (x) => String(x || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  function renderMapBar() {
    const modes = Array.from(new Set(cur.maps.map((B) => B.mode).filter(Boolean))).sort();
    P.mount("hm-mapbar",
      '<label class="hm-mapbar__q"><span class="visually-hidden">Find a map</span>' +
        '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
        '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5"/></svg>' +
        '<input class="input" type="search" id="hm-mapq" placeholder="Find a map…" autocomplete="off" value="' + esc(state.mapQ) + '"></label>' +
      '<div class="seg" role="group" aria-label="Game mode">' +
        [["", "All modes"]].concat(modes.map((m) => [m, m])).map((o) =>
          '<button type="button" data-mode="' + esc(o[0]) + '" aria-pressed="' + (state.mode === o[0]) + '">' + esc(o[1]) + "</button>").join("") +
      "</div>");
  }

  function renderMaps() {
    longer = null;
    const q = fold(state.mapQ).trim();
    const shown = cur.maps.filter((B) => (!state.mode || B.mode === state.mode) &&
      (!q || fold(U.mapName(B.map)).indexOf(q) >= 0 || fold(B.mode).indexOf(q) >= 0));
    const filtered = q || state.mode;
    const cut = mapsShown(shown);
    const list = filtered || state.allMaps ? shown : shown.slice(0, cut);
    const cards = list.map((B) => {
      let top = topComp(cur, B.map);
      let note = "";
      if ((!top || top.apps < 2) && (TR.resolve().days || 0) < LONG_DAYS) {
        if (!longer) longer = S.compute(T, ROLES, { asOf: cur.asOf, days: LONG_DAYS, region: state.region || null });
        const alt = topComp(longer, B.map);
        if (alt && alt.apps >= 2 && (!top || alt.apps > top.apps)) { top = alt; note = LONG_DAYS + "d"; }
      }
      /* What's winning, when it isn't what's run most: the best adjusted
         win among comps run at least twice (same window as `top`). */
      const pool = (note ? longer : cur).compTiers(B.map).filter((c) => c.apps >= 2 && c.decided >= 2);
      const best = pool.slice().sort((a, b) => b.adjWin - a.adjWin || b.apps - a.apps)[0] || null;
      const showBest = best && top && best.id !== top.id && best.adjWin > top.adjWin + 0.02;
      const heroes = cur.heroTiers(B.map).filter((r) => r.tier === "S").sort(S.byStanding);
      const bp = cur.banProfile(B.map);
      const banCell = (role) => {
        const r = bp && bp.byRole[role] && bp.byRole[role].top[0];
        return r ? '<span class="hm-mban" title="' + esc(P.hero(r.id).name + ": banned on " + pct(r.rate) + " of maps here") + '">' +
          P.heroFace(P.hero(r.id), 44) + "<b>" + pct(r.rate) + "</b></span>" : "";
      };
      const bans = U.ROLE_ORDER.map(banCell).join("");
      const art = P.mapArt ? P.mapArt(B.map) : null;
      const rec = (c) => '<span class="hm-map__n"><b>' + c.apps + "×</b> " + Math.round(c.wins) + "–" + Math.round(c.losses) + "</span>";
      const longNote = note ? '<span class="hm-map__note">last ' + LONG_DAYS + " days</span>" : "";
      return '<article class="hm-map">' +
        '<button type="button" class="hm-map__banner" data-map="' + esc(B.map) + '" aria-haspopup="dialog"' +
          ' aria-label="' + esc("Open everything on " + U.mapName(B.map)) + '"' +
          (art ? ' style="background-image:url(\'' + esc(art) + '\')"' : "") + ">" +
          '<span class="hm-map__mode">' + (P.modeIcon ? P.modeIcon(B.mode, 18) : "") + esc(B.mode || "") + "</span>" +
          "<h3>" + esc(U.mapName(B.map)) + "</h3>" +
          '<span class="hm-map__count">' + B.maps + " map" + (B.maps === 1 ? "" : "s") + "</span></button>" +
        '<div class="hm-map__body">' +
        '<div class="hm-map__row"><span class="hm-map__k">Most played' + longNote + "</span>" +
          (top ? U.comp(top, { px: 60 }) + rec(top) : '<span class="dim">No full line-up yet</span>') + "</div>" +
        (showBest ? '<div class="hm-map__row"><span class="hm-map__k hm-map__k--win">Winning most' + longNote + "</span>" +
          U.comp(best, { px: 60 }) + rec(best) + "</div>" : "") +
        (heroes.length ? '<div class="hm-map__row"><span class="hm-map__k">Best heroes</span>' +
          U.faces(U.byRole(heroes.map((r) => r.id)).slice(0, 6), 52) + "</div>" : "") +
        (bans ? '<div class="hm-map__row"><span class="hm-map__k">Banned most</span><span class="hm-mbans">' + bans + "</span></div>" : "") +
        "</div></article>";
    });
    const more = !filtered && shown.length > cut
      ? '<button type="button" class="btn btn--ghost more-btn" data-more-maps aria-expanded="' + state.allMaps + '">' +
        (state.allMaps ? "Show the " + cut + " most-played maps only" : "Show all " + shown.length + " maps (" + (shown.length - cut) + " more)") + "</button>" : "";
    P.mount("hm-maps", cards.length ? '<div class="hm-mapgrid">' + cards.join("") + "</div>" + more
      : cur.maps.length ? P.empty("◇", "No map matches \u201c" + (state.mapQ || state.mode) + "\u201d", "Clear the search to see every map.")
      : P.empty("◇", "No maps in this window", "Pick a longer window."));
  }

  /* ------------------------------------------------------- highlights */
  function renderUpsets() {
    const list = cur.highlights(8);
    const card = (w) => {
      const m = T.matches[w.match];
      const upset = w.e < 0.4;
      const SV = P.seriesView && P.seriesView.build(w.match);
      /* the series from this card's team's side: a map win can sit in a series loss */
      const mine = SV && (m.a === w.team ? "a" : "b");
      const score = SV ? (mine === "a" ? SV.a + "–" + SV.b : SV.b + "–" + SV.a) : "";
      const verdict = SV && SV.win ? (SV.win === mine ? "Won series" : "Lost series") : "Series";
      const who = SV ? U.teamName(m.a) + " " + SV.a + "–" + SV.b + " " + U.teamName(m.b) : "";
      return '<article class="hm-play"' + (upset ? " data-upset" : "") + (SV ? " data-open" : "") + ">" +
        (SV ? '<button type="button" class="hm-play__open" data-series="' + w.match + '" data-focus="' + esc(w.mapId) + '"' +
          ' aria-label="' + esc("Open the series" + (who ? ": " + who : "")) + '"></button>' : "") +
        '<div class="hm-play__tag">' + (upset ? '<span class="hm-upset">Upset</span> <span>' + pct(w.e) + " to win</span>"
          : "<span>" + pct(w.e) + " to win</span>") + '<span class="hm-play__ev">' + esc(U.matchLabel(m)) + "</span></div>" +
        '<p class="hm-play__who"><b>' + esc(U.teamName(w.team)) + "</b> beat " + esc(U.teamName(w.opp)) + " on " +
        (w.mapId ? '<a href="map.html?ext=' + encodeURIComponent(w.mapId) + '">' + esc(U.mapName(w.map)) + "</a>" : esc(U.mapName(w.map))) +
        ' <span class="dim">· ' + esc(U.fmtDate(m && m.d)) + "</span></p>" +
        '<div class="hm-play__comps">' + U.faces(U.byRole(w.heroes), 34) +
        (w.oppComp ? '<span class="hm-play__k">vs</span>' + U.faces(U.byRole(w.oppComp), 26) : "") + "</div>" +
        '<div class="hm-play__foot"><span></span>' +
        (SV ? '<span class="hm-play__series" aria-hidden="true">' + verdict + " <b>" + score + "</b>" +
          '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg></span>' : "") +
        "</div></article>";
    };
    P.mount("hm-upsets", list.length ? '<div class="hm-plays">' + list.map(card).join("") + "</div>"
      : P.empty("◇", "No full line-ups in this window", ""));
  }

  /* ------------------------------------------------------------ boot */
  function update() {
    P.setQs({ region: state.region });
    TR.setRegion("hm-range", state.region);
    run();
    renderControls();
    renderWindowLine();
    renderSTier();
    renderBans();
    renderMapBar();
    renderMaps();
    renderUpsets();
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!T || !T.maps || !T.maps.length) { P.mount("hm-stier", P.empty("◇", "No data yet", "")); return; }
    TR.mount("hm-range", { region: state.region || null });
    TR.onChange(update);
    update();
    bindTilt(document.getElementById("hm-stier"));
    document.getElementById("hm-bans").addEventListener("click", (e) => {
      if (!e.target.closest("[data-more-bans]")) return;
      state.allBans = !state.allBans;
      renderBans();
    });
    const bar = document.getElementById("hm-mapbar");
    bar.addEventListener("input", (e) => {
      if (e.target.id !== "hm-mapq") return;
      state.mapQ = e.target.value;
      renderMaps();
    });
    bar.addEventListener("click", (e) => {
      const b = e.target.closest("[data-mode]");
      if (!b) return;
      state.mode = b.dataset.mode;
      bar.querySelectorAll("[data-mode]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      renderMaps();
    });
    document.getElementById("hm-upsets").addEventListener("click", (e) => {
      const b = e.target.closest("[data-series]");
      if (!b || !P.seriesView) return;
      P.seriesView.open(Number(b.dataset.series), { from: b.closest(".hm-play"), focus: b.dataset.focus });
    });
    /* A map's banner opens the whole map in a dialog over this page. */
    const mapOpts = () => ({ res: cur, label: label });
    /* A hero opens in a dialog too: the Meta page never sends a click on
       a hero to another screen (owner's call, 2026-12-05). */
    if (P.heroView) P.heroView.attach(mapOpts, document.getElementById("main"));
    if (P.mapView) P.mapView.attach(mapOpts);
    /* The whole card opens the map, not just its banner; the banner
       stays the one button for the keyboard. */
    document.getElementById("hm-maps").addEventListener("click", (e) => {
      const card = e.target.closest(".hm-map");
      const mb = e.target.closest("[data-map]") || (card && card.querySelector("[data-map]"));
      if (mb && P.mapView) { P.mapView.open(mb.dataset.map, Object.assign({ from: mb }, mapOpts())); return; }
      if (!e.target.closest("[data-more-maps]")) return;
      state.allMaps = !state.allMaps;
      renderMaps();
      if (!state.allMaps) document.getElementById("h-every").scrollIntoView({ block: "start" });
    });
    document.getElementById("hm-controls").addEventListener("click", (e) => {
      const b = e.target.closest("[data-region]");
      if (!b) return;
      state.region = b.dataset.region;
      update();
    });
  });
})();
