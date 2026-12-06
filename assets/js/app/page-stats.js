/* =====================================================================
   OWCS Comp Tracker — app/page-stats.js
   The Comps page: six views of one published dataset. Comps lead,
   because that is what people open it for; "By map" answers "what do
   teams run on Busan?"; heroes, maps, teams and swaps follow. They are
   six questions about the same rows, so they are six tabs.

   Every table states its sample size. A pick rate computed from one map
   is not wrong, it is just small — saying so is the difference between
   a tracker and a rumour.
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  const D = P.pub;
  const esc = P.esc;
  const pct = (v) => (v == null ? "—" : Math.round(v * 100) + "%");
  /* The broadcast-read (VOD) record is a pipeline check, a handful of
     maps beside the spreadsheet's thousands: admins only (owner,
     2026-12-05: no text about how the site works). */
  const VOD = P.isAdmin();

  document.addEventListener("DOMContentLoaded", () => {
    P.evidence.wire(document);
    renderCoverage();
    renderHeroes();
    renderSheetHeroes();
    renderComps();
    renderByMap();
    renderMaps();
    renderTeams();
    renderSwaps();
    if (P.compBookPage) P.compBookPage.mount();
    P.initTabs(document, { key: "tab" });
    /* The full comp list has no tab of its own: a "see every comp" link
       (?tab=comps) opens it in place of the tabs, and any tab closes it. */
    const pc = document.getElementById("p-comps");
    if (pc) {
      const linked = P.qs("tab") === "comps";
      pc.hidden = !linked;
      P.$$('[role="tab"]').forEach((t) => {
        if (linked) {
          t.setAttribute("aria-selected", "false");
          const panel = document.getElementById(t.getAttribute("aria-controls"));
          if (panel) panel.hidden = true;
        }
        t.addEventListener("click", () => { pc.hidden = true; });
      });
    }
  });

  /* The spreadsheet's headline numbers and coverage, as their own labelled
     row under the VOD one — two series, never one total. */
  function sheetCoverage() {
    if (!P.extHeadline || !P.extSummary || !P.extSummary.snapshot) return "";
    return '<div class="u-mt-5"><p class="label">' + P.srcBadge("sheet") + " The community spreadsheet, counted separately</p>" +
      '<div class="u-mt-3">' + P.extHeadline() + "</div>" +
      '<div class="u-mt-4">' + P.extCoverageCard({ labelled: true }) + "</div></div>";
  }

  function renderSheetHeroes() {
    const host = document.getElementById("p-heroes");
    if (!host || !P.mountExtHeroesBlock) return;
    /* Whole-season counts by stage and region: undated, so they cannot
       follow the time range; kept, closed, for anyone who wants them. */
    host.insertAdjacentHTML("beforeend", '<details class="about-data card u-mt-6"><summary>' +
      '<span class="about-data__title">Whole-season appearances and bans</span></summary>' +
      '<div class="about-data__body"><div class="u-mt-4" id="sheet-heroes"></div></div></details>');
    P.mountExtHeroesBlock("sheet-heroes");
  }

  /* --------------------------------------------------------- coverage */
  function renderCoverage() {
    const comps = P.publishedComps();
    const maps = new Set(comps.map((c) => c.mapId));
    const games = new Set(comps.map((c) => c.matchId));
    const teams = new Set(comps.map((c) => c.teamId));
    const el = document.getElementById("coverage");
    if (!el) return;              /* the "About these numbers" block is gone (owner, 2026-12-05) */
    if (!comps.length) {
      el.innerHTML = P.note("info", "No comps read yet",
        "<p>Every table below counts line-ups read off the broadcast. None have been read " +
        "yet, so they are empty — deliberately. The maps themselves are already on the " +
        '<a href="index.html">home page</a>, ready to watch.</p>',
        P.isAdmin()
          ? '<a class="btn btn--sm btn--primary" href="submit.html">Submit a game</a>' +
            '<a class="btn btn--sm btn--ghost" href="review.html">Open the review queue</a>'
          : "") + sheetCoverage();
      return;
    }
    const tile = (k, v, note) =>
      '<div class="stat"><span class="stat__k">' + esc(k) + '</span>' +
      '<span class="stat__v">' + v + "</span>" +
      '<span class="stat__note">' + esc(note) + "</span></div>";
    el.innerHTML = '<p class="label">' + P.srcBadge("vod") + " Read off the broadcast</p>" +
      '<div class="grid grid--4 u-mt-3">' +
      tile("Line-ups read", comps.length, "each one linked to its frame") +
      tile("Maps with comps", maps.size, "both teams read hero by hero") +
      tile("Series", games.size, "with at least one map read") +
      tile("Teams", teams.size, "seen in a read line-up") +
      "</div>" + sheetCoverage();
  }

  /* ----------------------------------------------------------- heroes */
  function renderHeroes() {
    const rows = ((D && D.heroPickRates) || []).slice()
      .sort((a, b) => b.picks - a.picks || b.pickRate - a.pickRate);
    const host = document.getElementById("p-heroes");
    if (!VOD) return;
    if (!rows.length) {
      host.innerHTML = P.empty("◇", "No hero has been read in a line-up yet",
        "Hero numbers appear the moment the first map is read.");
      return;
    }
    /* The table below carries every column; the chart answers the one
       question people open this tab for — who is being played — without
       making them rank twelve numbers by eye. Both, not either: the chart
       is the shape, the table is the record. */
    const picked = rows.slice(0, 14);
    const sample = P.publishedComps().length;
    const chart = P.chart ? P.chart.bars(picked.map((r) => {
      const h = P.hero(r.hero);
      return {
        label: h.name, value: r.picks, role: h.role,
        note: r.pickRate != null ? pct(r.pickRate) + " of line-ups" : "",
        href: "hero.html?id=" + encodeURIComponent(h.id),
        mark: '<span class="hero__face">' + P.heroFace(h, 26) + "</span>",
      };
    }), {
      byRole: true,
      title: "Times picked" + (rows.length > picked.length
        ? " — top " + picked.length + " of " + rows.length : ""),
      caption: "Out of " + sample + " approved line-up" + (sample === 1 ? "" : "s") +
        ". Bars are coloured by role; every value is also in the table below.",
    }) : "";

    const roleSplit = P.chart
      ? P.chart.roleSplit(
        P.publishedComps().reduce((all, c) => all.concat(c.heroes || []), []),
        { title: "Role split across every approved line-up",
          caption: "One count per hero slot, so five per line-up." })
      : "";

    host.innerHTML =
      '<p class="dim small u-mt-5">Counted across ' + rows.length +
      " hero(es) that appear in approved line-ups. Pick rate is the share of approved " +
      "line-ups the hero appears in; swap rate is how often they were swapped in or out " +
      "mid-map." + "</p>" +
      (chart ? '<div class="card u-mt-5">' + chart + "</div>" : "") +
      (roleSplit ? '<div class="card u-mt-4">' + roleSplit + "</div>" : "") +
      '<div class="table-wrap u-mt-5"><table class="tbl">' +
      "<thead><tr><th>Hero</th><th>Role</th><th class=\"num\">Picks</th>" +
      "<th class=\"num\">Pick rate</th><th class=\"num\">Win rate</th>" +
      "<th class=\"num\">Swapped</th></tr></thead><tbody>" +
      rows.map((r) => {
        const h = P.hero(r.hero);
        return "<tr>" +
          '<td><a class="hero hero--xs" href="hero.html?id=' + encodeURIComponent(h.id) +
          '" data-role="' + esc(h.role || "") + '" style="width:auto;grid-auto-flow:column;' +
          'align-items:center;gap:10px;text-decoration:none">' +
          '<span class="hero__face">' + P.heroFace(h, 28) + "</span>" +
          '<span style="font-weight:600;font-size:13.5px;color:var(--tx)">' + esc(h.name) +
          "</span></a></td>" +
          "<td>" + esc(h.role || "—") + "</td>" +
          '<td class="num">' + r.picks + "</td>" +
          '<td class="num">' + pct(r.pickRate) + "</td>" +
          '<td class="num">' + pct(r.winRate) + '<span class="dim small"> (' +
          r.wins + "–" + r.losses + ")</span></td>" +
          '<td class="num">' + (r.swappedTo + r.swappedFrom) + "</td>" +
          "</tr>";
      }).join("") +
      "</tbody><caption>Counted from every published composition — each one " +
      "carries the tier it earned (confirmed, strong or provisional) and the " +
      "frames it was read from. A hero absent from this table has not been " +
      "seen in a published line-up — not that it was never played." +
      "</caption></table></div>";
  }

  /* ------------------------------------------------------------ comps */
  function renderComps() {
    const freq = (D && D.compFrequency) || [];
    const winRates = {};
    ((D && D.compWinRate) || []).forEach((c) => { winRates[c.id] = c; });
    const host = document.getElementById("p-comps");
    if (!VOD) { host.innerHTML = '<div id="comp-book"></div>'; return; }
    /* The spreadsheet's comp book leads (page-compbook.js fills it); the
       broadcast-read comps follow as their own labelled section. Two
       sources, side by side, never added together. */
    const vodHead = '<div class="sec-head u-mt-6"><h2>Read off the broadcast</h2>' +
      '<span class="label">' + P.srcBadge("vod") + "</span></div>";
    if (!freq.length) {
      host.innerHTML = '<div id="comp-book"></div>' + vodHead + P.empty("◇", "No full comp has been read yet",
        "A comp is five heroes on one team on one map, read off the broadcast.");
      return;
    }
    host.innerHTML = '<div id="comp-book"></div>' + vodHead +
      '<p class="dim small">Every distinct five-hero comp the tracker has read off a VOD, ' +
      'most-played first, each linked to the frame it came from. <a href="?tab=bymap">See them map by map →</a></p>' +
      '<div class="stack u-mt-4">' + freq.slice()
        .sort((a, b) => b.appearances - a.appearances).map((c) => {
          const w = winRates[c.id];
          return '<div class="card rv"><div class="u-flex u-between u-center u-gap-4 u-wrap">' +
            P.compStrip(c.heroes, { link: true, size: "sm" }) +
            '<div class="row">' +
            '<span class="chip chip--outline">' + c.appearances + " appearance" +
            (c.appearances === 1 ? "" : "s") + "</span>" +
            (w ? '<span class="chip" data-state="' + (w.winRate >= 0.5 ? "evidence" : "queued") +
              '"><span class="dot"></span>' + pct(w.winRate) + " on " + w.decidedMaps +
              " decided map" + (w.decidedMaps === 1 ? "" : "s") + "</span>" : "") +
            "</div></div>" +
            '<div class="row u-mt-4"><span class="dim small">Played by</span>' +
            c.teamIds.map((t) => P.teamPlate(t, { size: "sm", link: true })).join("") + "</div>" +
            evidenceLine(c.evidence) + "</div>";
        }).join("") + "</div>";
  }

  /* ----------------------------------------------------------- by map
     Every map in the pool that has comps, and what each team ran on it —
     the question "what do teams play on Busan?" answered directly. */
  function renderByMap() {
    const host = document.getElementById("p-bymap");
    if (!VOD) { host.innerHTML = '<div id="cb-bymap-wrap"></div>'; return; }
    const F = P.mapFeed;
    const read = F ? F.maps().filter(F.hasComp) : [];
    const sheetHead = '<div id="cb-bymap-wrap"></div><div class="sec-head u-mt-6"><h2>Read off the broadcast</h2>' +
      '<span class="label">' + P.srcBadge("vod") + "</span></div>";
    if (!read.length) {
      host.innerHTML = sheetHead + P.empty("◇", "No map has comps yet",
        'Every indexed map is on the <a href="index.html">home page</a>; comps appear ' +
        "beside each one as it is read.");
      return;
    }
    const byMap = new Map();
    read.forEach((m) => {
      if (!byMap.has(m.map)) byMap.set(m.map, []);
      byMap.get(m.map).push(m);
    });
    const order = Array.from(byMap.keys())
      .sort((a, b) => byMap.get(b).length - byMap.get(a).length ||
        P.mapInfo(a).name.localeCompare(P.mapInfo(b).name));
    host.innerHTML = sheetHead +
      '<p class="dim small">Each map in the pool that has been read, with every ' +
      "comp run on it. The home page has the same maps in broadcast order.</p>" +
      '<div class="stack u-mt-4">' + order.map((id) => {
        const info = P.mapInfo(id);
        const rows = byMap.get(id);
        return '<section class="card rv"><div class="sec-head" style="margin:0">' +
          '<h2 style="font-size:1.2rem">' + esc(info.name) +
          (info.mode ? ' <span class="dim small">' + esc(info.mode) + "</span>" : "") + "</h2>" +
          '<a class="sec-link" href="index.html?map=' + encodeURIComponent(id) + '">' +
          rows.length + " map" + (rows.length === 1 ? "" : "s") + " →</a></div>" +
          '<div class="mf-maps u-mt-4">' + rows.map(F.mapCard).join("") + "</div></section>";
      }).join("") + "</div>";
  }

  function evidenceLine(evidence) {
    if (!evidence || !evidence.length) return "";
    return '<p class="dim small u-mt-3">Seen in ' + evidence.map((e) =>
      '<a href="game.html?id=' + encodeURIComponent(e.matchId) + '">' +
      esc((P.match(e.matchId) ? gameTitle(e.matchId) : e.matchId)) + "</a>").join(", ") + ".</p>";
  }
  function gameTitle(matchId) {
    const m = P.match(matchId);
    if (!m) return matchId;
    const a = P.team(m.teamA), b = P.team(m.teamB);
    return (a ? a.code || a.name : "?") + " vs " + (b ? b.code || b.name : "?");
  }

  /* ------------------------------------------------------------- maps
     Every map in the game's map catalog gets a row. A map nobody has
     played (or nobody has read yet) reads "No matches yet" — it is never
     hidden, because a gap you cannot see looks like coverage. */
  function allMapStats() {
    const byId = new Map();
    ((D && D.mapStats) || []).forEach((m) => byId.set(m.map, m));
    /* The catalog is the source of truth for which maps exist; a map the
       stats export somehow lacks still gets an empty row. */
    P.maps().forEach((c) => {
      if (!byId.has(c.id)) {
        byId.set(c.id, { map: c.id, name: c.name, mode: c.mode, played: 0,
          decided: 0, matchIds: [] });
      }
    });
    /* A map with no mode sorts after every mode (not "~" + localeCompare,
       which collates punctuation first). */
    const byMode = (a, b) => (!a.mode - !b.mode) || String(a.mode || "").localeCompare(String(b.mode || ""));
    return Array.from(byId.values()).map((m) => {
      const info = P.mapInfo(m.map);
      return Object.assign({}, m, {
        name: m.name && m.name !== m.map ? m.name : info.name,
        mode: m.mode || info.mode || "",
        played: m.played || 0, decided: m.decided || 0, matchIds: m.matchIds || [],
      });
    }).sort((a, b) => b.played - a.played ||
      byMode(a, b) || a.name.localeCompare(b.name));
  }

  function renderMaps() {
    const stats = allMapStats();
    const modes = (D && D.modeStats) || [];
    const played = stats.filter((m) => m.played > 0);
    const host = document.getElementById("p-maps");
    if (!VOD) { host.innerHTML = '<div id="cb-maps-wrap"></div>'; return; }

    /* The spreadsheet's maps lead (page-compbook.js fills #cb-maps-wrap,
       following the time range); what was read off the broadcast follows
       as its own labelled section. Two sources, never added together. */
    /* Closed by default: it is a much smaller record (whole season, one
       map today) and the spreadsheet table above already lists every map. */
    host.innerHTML = '<div id="cb-maps-wrap"></div>' +
      '<details class="about-data card u-mt-7" id="maps-vod"><summary><span class="about-data__title">Read off the broadcast ' +
      P.srcBadge("vod") + '</span><span class="dim small">' + played.length + " of " + stats.length +
      " maps with approved line-ups, whole season</span></summary><div class=\"about-data__body\">" +
      '<p class="dim small u-mt-4">Maps whose line-ups were read off a VOD and approved: a separate, much smaller record ' +
      "than the spreadsheet, never added to it.</p>" +
      (modes.length
        ? '<div class="grid grid--4 u-mt-5">' + modes.map((m) =>
          '<div class="stat"><span class="stat__k">' + esc(m.mode) + "</span>" +
          '<span class="stat__v">' + m.played + "</span>" +
          '<span class="stat__note">played of ' + m.maps + " map(s) in the pool</span></div>"
        ).join("") + "</div>"
        : "") +
      (played.length > 1 && P.chart
        ? '<div class="card u-mt-5">' + P.chart.bars(played.map((m) => ({
            label: m.name, value: m.played, note: m.mode,
          })), {
            title: "Maps by times played",
            caption: "Counted from approved line-ups only, so a map played on a " +
              "broadcast nobody has reviewed yet shows as zero.",
          }) + "</div>"
        : "") +
      '<p class="dim small u-mt-5">All ' + stats.length + " map" + (stats.length === 1 ? "" : "s") +
        " in the pool — " + played.length + " with approved line-ups, " +
        (stats.length - played.length) + " with no matches read yet.</p>" +
      (stats.length
        ? '<div class="table-wrap u-mt-4"><table class="tbl" id="maps-table">' +
          "<thead><tr><th>Map</th><th>Mode</th><th class=\"num\">Played</th>" +
          "<th class=\"num\">Decided</th><th>Games</th></tr></thead><tbody>" +
          stats.map((m) => '<tr data-map="' + esc(m.map) + '"' +
            (m.played ? "" : ' class="dim"') + "><td><b>" + esc(m.name) + "</b></td><td>" +
            esc(m.mode || "—") + '</td><td class="num">' + m.played + '</td><td class="num">' +
            (m.played ? m.decided : "—") + "</td><td>" +
            (m.matchIds.length
              ? m.matchIds.map((id) =>
                '<a href="game.html?id=' + encodeURIComponent(id) + '">' + esc(gameTitle(id)) +
                "</a>").join(", ")
              : '<span class="dim small">No matches yet</span>') +
            "</td></tr>").join("") +
          "</tbody><caption>Counted from approved line-ups only, so a map played on a " +
          "broadcast nobody has read yet shows as no matches.</caption></table></div>"
        : P.empty("◇", "No maps in the catalog", "The map list did not load.")) +
      "</div></details>";
  }

  /* ------------------------------------------------------------ teams */
  function renderTeams() {
    /* The public tab is app/page-compbook.js's drawTeams, which follows the
       time range; this broadcast-read record (a few old maps) is for admins. */
    if (!VOD) return;
    const pools = (D && D.teamHeroPools) || [];
    const records = {};
    ((D && D.teamMapRecords) || []).forEach((r) => { records[r.teamId] = r; });
    const host = document.getElementById("p-teams");
    if (!pools.length) {
      host.innerHTML = P.empty("◇", "No team has comps read yet",
        'The <a href="teams.html">team directory</a> lists everyone the tracker knows about.');
      return;
    }
    host.innerHTML =
      '<p class="small u-mt-6">' + P.srcBadge("vod") + " Read off the broadcast</p>" +
      '<div class="stack u-mt-4">' + pools.map((p) => {
        const rec = records[p.teamId];
        return '<div class="card rv"><div class="u-flex u-between u-center u-gap-4 u-wrap">' +
          P.teamPlate(p.teamId, { link: true, size: "lg" }) +
          '<span class="chip chip--outline">' + p.poolSize + " hero" + (p.poolSize === 1 ? "" : "es") + " · " +
          p.appearances + " map" + (p.appearances === 1 ? "" : "s") + "</span></div>" +
          '<div class="comp u-mt-4">' + p.heroes.map((h) =>
            P.heroTile(h.hero, { size: "sm", link: true })).join("") + "</div>" +
          (rec && rec.maps.length
            ? '<p class="dim small u-mt-4">' + rec.maps.map((m) =>
              esc(P.mapInfo(m.map).name) + " " + m.wins + "–" + m.losses).join(" · ") + "</p>"
            : "") + "</div>";
      }).join("") + "</div>";
  }

  /* ------------------------------------------------------------ swaps */
  function renderSwaps() {
    /* Broadcast-read swaps: a handful of maps, whatever the time range, so
       admins only (owner, 2026-12-05). */
    if (!VOD) {
      ["t-swaps", "p-swaps"].forEach((id) => { const el = document.getElementById(id); if (el) el.remove(); });
      return;
    }
    const confirmed = ((D && D.heroSwaps) || []).filter((s) => s.status === "confirmed");
    const rejected = P.isAdmin() ? (D && D.rejectedSwaps) || [] : [];
    const host = document.getElementById("p-swaps");
    if (!confirmed.length && !rejected.length) {
      host.innerHTML = P.empty("◇", "No swap evidence yet",
        "Mid-map hero swaps appear here once a map has been read.");
      return;
    }
    const row = (s, ok) =>
      '<div class="well"><div class="u-flex u-center u-gap-3 u-wrap">' +
      P.teamPlate(s.teamId, { size: "sm", short: true }) +
      '<span class="diff"><span class="diff__was">' + P.heroTile(s.fromHero, { size: "sm" }) +
      '</span><span class="diff__arrow">→</span>' + P.heroTile(s.toHero, { size: "sm" }) + "</span>" +
      '<span class="dim small">' + esc(P.fmtClock(s.offset)) + " · slot " + esc(s.slot) + "</span>" +
      '<span class="spacer"></span>' +
      (s.confidence != null && P.isAdmin() ? P.confMeter(s.confidence) : "") +
      '<a class="btn btn--sm btn--quiet" href="game.html?id=' + encodeURIComponent(s.matchId) +
      '">Open game</a></div>' +
      (!ok && s.reason ? '<p class="dim small u-mt-3">' + esc(s.reason) + "</p>" : "") +
      "</div>";

    host.innerHTML =
      (confirmed.length
        ? '<h2 class="u-mt-6" style="font-size:1.1rem">Swaps (' + confirmed.length +
          ')</h2><div class="stack u-mt-4">' + confirmed.map((s) => row(s, true)).join("") + "</div>"
        : "") +
      (rejected.length
        ? '<h2 class="u-mt-6" style="font-size:1.1rem">Rejected candidates (' + rejected.length +
          ')</h2><div class="stack u-mt-4">' + rejected.map((s) => row(s, false)).join("") + "</div>"
        : "");
  }
})();
