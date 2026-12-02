/* =====================================================================
   OWCS Comp Tracker — app/rankings.js
   The live power rankings at the top of teams.html.

   The numbers are not new: they are tierStats.sweep(), the same Elo +
   standings-bonus power the tiers page ranks teams by, replayed over the
   community spreadsheet's results. This file only presents them so they
   are worth poking at:

     · region chips and a World Finals filter; ranks renumber within
       whatever is in view, and movement compares like with like
     · movement over 7 / 30 / 90 days
     · a power bar, a season sparkline and the last five series per team
     · titles won this season (from the schedule's champions)
     · a row opens into its season: record, peak, best upset, last series
     · a head-to-head predictor: two teams, Bo3/5/7, map and series odds
       and the likeliest scorelines, defaulting to the next World Finals
       series whose two teams are known

   The two data files are large, so they load after the page has drawn,
   behind a skeleton; the directory below works without them.
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  if (!P) return;
  const esc = P.esc;

  const REGIONS = [["", "All"], ["korea", "Korea"], ["china", "China"], ["na", "NA"], ["emea", "EMEA"],
    ["japan", "Japan"], ["pacific", "Pacific"]];
  const REGION_SHORT = { na: "NA", emea: "EMEA", korea: "KR", japan: "JP", china: "CN", pacific: "PAC", asia: "Asia" };
  const WINDOWS = [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]];
  const ACTIVE_DAYS = 75;
  const SHOW_FIRST = 12;
  const DAY = 86400000;
  const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
  const pct = (v) => Math.round(v * 100) + "%";
  const fmtDate = (iso) => (iso ? P.fmtDate(iso) : "—");

  const state = {
    region: P.qs("pr") || "",
    win: P.qs("pw") || "30",
    wf: P.qs("pwf") === "1",
    all: P.qs("pall") === "1",
    more: false,
    q: "",
    open: null,
    a: P.qs("ha") || "",
    b: P.qs("hb") || "",
    bo: Number(P.qs("hbo")) || 0,
  };
  let M = null;   // the model, built once both data files are in
  let host = null;

  /* ------------------------------------------------------------ mount */
  function mount(id) {
    host = document.getElementById(id);
    if (!host) return;
    host.innerHTML = skeleton();
    const T0 = window.OWCS_SHEET_TIERS, S0 = window.OWCS_SCHEDULE;
    const load = (cond, src) => (cond ? Promise.resolve(true)
      : P.loadScriptOnce ? P.loadScriptOnce(src) : Promise.resolve(false));
    Promise.all([
      load(T0, "assets/data/sheet_tiers.v1.js"),
      load(S0, "assets/data/schedule.v1.js"),
    ]).then(() => {
      const T = window.OWCS_SHEET_TIERS;
      if (!T || !P.tierStats || !(T.maps || []).length) {
        host.innerHTML = '<section class="band pr" aria-labelledby="pr-h">' + head(null) +
          P.empty("◇", "Rankings are not available right now",
            "The results file did not load. The team directory below still works.") + "</section>";
        return;
      }
      try {
        M = build(T, window.OWCS_SCHEDULE || null);
      } catch (e) {
        if (window.console) console.error(e);
        host.innerHTML = '<section class="band pr">' + head(null) +
          P.empty("◇", "Rankings could not be worked out", "The team directory below still works.") + "</section>";
        return;
      }
      if (!state.a || !M.byTeam.has(state.a) || !state.b || !M.byTeam.has(state.b)) {
        const nx = M.nextUp;
        state.a = nx ? nx.a : (M.base[0] && M.base[0].team) || "";
        state.b = nx ? nx.b : (M.base[1] && M.base[1].team) || "";
        if (!state.bo) state.bo = nx && nx.bo ? nx.bo : 5;
      }
      if (!state.bo) state.bo = 5;
      draw();
      wire();
    });
  }

  function skeleton() {
    return '<section class="band pr" aria-labelledby="pr-h" aria-busy="true">' + head(null) +
      '<div class="pr-skel" aria-hidden="true">' + Array.from({ length: 6 }, (_, i) =>
        '<div class="pr-skel__row skeleton" style="--i:' + i + '"></div>').join("") + "</div>" +
      '<p class="visually-hidden" role="status">Loading the rankings…</p></section>';
  }

  function head(m) {
    const live = m && m.wf && m.wf.live;
    return '<div class="sec-head pr-head"><div><p class="eyebrow">' +
      (live ? '<span class="pr-live"><span class="pr-live__dot"></span>Live</span> ' : "") +
      "Season 2026" + "</p>" +
      '<h2 id="pr-h" class="pr-title">Power rankings</h2></div>' +
      (m ? '<p class="dim small pr-asof">Ratings through <b>' + esc(fmtDate(m.asOf)) + "</b>" +
        (m.wf ? " · " + esc(m.wf.name) + " " + esc(m.wf.when) : "") + "</p>" : "") + "</div>";
  }

  /* ------------------------------------------------------------ model */
  function build(T, SCH) {
    const S = P.tierStats;
    const asOf = (T.dates || {}).max;
    const start = (T.dates || {}).min;
    const now = S.sweep(T, asOf, null);
    const teams = T.teams || {};
    const name = (id) => {
      const t = id && P.team(id);
      if (t) return t.name;
      if (teams[id]) return teams[id][0];
      return P.anyTeamName ? P.anyTeamName(id) : id;
    };

    /* Series, in the order they were played, with the pre-series odds
       (the expectation for its first map, from ratings before it). */
    const series = new Map();
    S.ordered(T).forEach((mp) => {
      const m = T.matches[mp.m];
      if (!m || !m.a || !m.b || m.d > asOf) return;
      let s = series.get(mp.m);
      if (!s) {
        const per = now.per.get(mp.id);
        s = { m: m, wa: 0, wb: 0, ea: per ? per.ea : null };
        series.set(mp.m, s);
      }
      if (mp.w === "a") s.wa += 1;
      else if (mp.w === "b") s.wb += 1;
    });
    const log = new Map();
    series.forEach((s) => {
      if (s.wa === s.wb) return;
      const aWon = s.wa > s.wb;
      [["a", "b", aWon], ["b", "a", !aWon]].forEach((x) => {
        const t = s.m[x[0]];
        if (!log.has(t)) log.set(t, []);
        log.get(t).push({
          d: s.m.d, opp: s.m[x[1]], won: x[2],
          us: x[0] === "a" ? s.wa : s.wb, them: x[0] === "a" ? s.wb : s.wa,
          exp: s.ea == null ? null : (x[0] === "a" ? s.ea : 1 - s.ea),
          stage: s.m.s, ev: s.m.ev, f: s.m.f, r: s.m.r,
        });
      });
    });

    /* Power over the season, sampled weekly, for the sparklines. */
    const dates = [];
    for (let d = start; d < asOf; d = addDays(d, 7)) dates.push(d);
    dates.push(asOf);
    const hist = new Map();
    dates.forEach((d, i) => {
      const R = i === dates.length - 1 ? now : S.sweep(T, d, null);
      R.table.forEach((r) => {
        if (!hist.has(r.team)) hist.set(r.team, []);
        hist.get(r.team).push([i, r.power, d]);
      });
    });

    /* Power at the start of each movement window. */
    const before = {};
    WINDOWS.forEach((w) => {
      const R = S.sweep(T, addDays(asOf, -Number(w[0])), null);
      before[w[0]] = new Map(R.table.map((r) => [r.team, r.power]));
    });

    /* Titles and the World Finals, from the schedule. */
    const titles = new Map();
    let wf = null;
    const wfTeams = new Set();
    let nextUp = null;
    if (SCH && SCH.events) {
      SCH.events.forEach((e) => {
        if (e.champion) {
          if (!titles.has(e.champion)) titles.set(e.champion, []);
          titles.get(e.champion).push(e.name);
        }
      });
      const ev = SCH.events.find((e) => e.stage === "world-finals" && !e.champion);
      if (ev) {
        const today = new Date().toISOString().slice(0, 10);
        const w = ev.window || [];
        wf = { name: ev.name, live: !!(w[0] && w[1] && today >= w[0] && today <= w[1]),
          when: w[0] && w[1] ? fmtRange(w[0], w[1]) : "", place: ev.location || ev.city || "" };
        const ms = (SCH.matches || []).filter((m) => m.event === ev.id);
        ms.forEach((m) => { if (m.teamA) wfTeams.add(m.teamA); if (m.teamB) wfTeams.add(m.teamB); });
        const open = ms.filter((m) => m.state !== "done" && m.teamA && m.teamB && m.date)
          .sort((x, y) => {
            /* Start time, not the day: four series share a day, and the
               importer's order is the bracket's, not the broadcast's. */
            const ka = x.startsAt ? Date.parse(x.startsAt) : Date.parse(x.date + "T23:59:00Z");
            const kb = y.startsAt ? Date.parse(y.startsAt) : Date.parse(y.date + "T23:59:00Z");
            return ka - kb || (x.game || 0) - (y.game || 0);
          });
        if (open[0]) nextUp = { a: open[0].teamA, b: open[0].teamB, bo: open[0].bestOf || 5,
          label: (open[0].round || "") + " · " + fmtDate(open[0].date) +
          (open[0].startsAt && Date.parse(open[0].startsAt) <= Date.now() ? " · on now" : "") };
      }
    }

    const activeFrom = addDays(asOf, -ACTIVE_DAYS);
    const base = now.table.map((r) => {
      const sl = log.get(r.team) || [];
      const sw = sl.filter((s) => s.won).length;
      const h = hist.get(r.team) || [];
      const peak = h.reduce((p, x) => (!p || x[1] > p[1] ? x : p), null);
      const upset = sl.filter((s) => s.won && s.exp != null && s.exp < 0.42)
        .reduce((u, s) => (!u || s.exp < u.exp ? s : u), null);
      return Object.assign({}, r, {
        name: name(r.team), series: sl, sw: sw, sl: sl.length - sw, hist: h, peak: peak, upset: upset,
        titles: titles.get(r.team) || [], wf: wfTeams.has(r.team), active: !!(r.last && r.last >= activeFrom),
      });
    });
    return { asOf: asOf, start: start, base: base, byTeam: new Map(base.map((r) => [r.team, r])),
      before: before, wf: wf, nextUp: nextUp, samples: dates.length, name: name,
      scale: ((T.weights || {}).elo || {}).scale || 400 };
  }

  function fmtRange(a, b) {
    const da = new Date(a + "T00:00:00Z"), db = new Date(b + "T00:00:00Z");
    const mo = (d) => d.toLocaleString("en-US", { month: "short", timeZone: "UTC" });
    return mo(da) + " " + da.getUTCDate() + "–" + (mo(da) === mo(db) ? "" : mo(db) + " ") + db.getUTCDate();
  }

  /* -------------------------------------------------------- the board */
  function inView() {
    let rows = M.base;
    if (!state.all) rows = rows.filter((r) => r.active || r.wf);
    if (state.region) rows = rows.filter((r) => r.region === state.region);
    if (state.wf) rows = rows.filter((r) => r.wf);
    /* Ranked within the view, and movement is the same view's order at
       the start of the window: a team does not "climb" because a team
       from another region dropped out of the filter. */
    const prev = M.before[state.win] || new Map();
    const then = rows.filter((r) => prev.has(r.team))
      .sort((a, b) => prev.get(b.team) - prev.get(a.team));
    const prevPos = new Map(then.map((r, i) => [r.team, i + 1]));
    return rows.map((r, i) => Object.assign({}, r, {
      pos: i + 1, prevPos: prevPos.get(r.team) || null,
      delta: prev.has(r.team) ? r.power - prev.get(r.team) : null,
    }));
  }

  function draw() {
    const rows = inView();
    const q = state.q.trim().toLowerCase();
    const hits = q ? rows.filter((r) => r.name.toLowerCase().indexOf(q) >= 0) : rows;
    const shown = q || state.more ? hits : hits.slice(0, SHOW_FIRST);
    const hi = rows.length ? rows[0].power : 1600;
    const lo = rows.length ? rows[rows.length - 1].power : 1400;
    const counts = {};
    M.base.filter((r) => state.all || r.active || r.wf).forEach((r) => {
      counts[r.region || ""] = (counts[r.region || ""] || 0) + 1;
    });
    const total = M.base.filter((r) => state.all || r.active || r.wf).length;
    const climber = rows.filter((r) => r.delta != null).reduce((b, r) => (!b || r.delta > b.delta ? r : b), null);
    const faller = rows.filter((r) => r.delta != null).reduce((b, r) => (!b || r.delta < b.delta ? r : b), null);

    host.innerHTML = '<section class="band pr" aria-labelledby="pr-h">' + head(M) +
      '<p class="dim small pr-lede">Who is strongest right now. Every map of the season moves a team’s rating — more at the big ' +
      'events and deeper in a bracket, more for beating a stronger team — the same power the ' +
      '<a href="tiers.html?tab=power">tier lists</a> weigh wins by. Tap a team to open its season, or pit two against each other below.</p>' +
      controls(counts, total) +
      (rows.length ? podium(rows) + movers(climber, faller) : "") +
      '<ol class="pr-list" id="pr-list" aria-label="Power rankings">' +
      (shown.length ? shown.map((r) => row(r, hi, lo)).join("")
        : '<li class="pr-none">' + (q ? "No team in view matches “" + esc(state.q) + "”." : "No team in view. Try another region.") + "</li>") +
      "</ol>" +
      (!q && hits.length > SHOW_FIRST
        ? '<div class="pr-more"><button type="button" class="btn btn--sm btn--ghost" data-pr="more">' +
          (state.more ? "Show the top " + SHOW_FIRST : "Show all " + hits.length + " teams") + "</button></div>"
        : "") +
      '<p class="dim small pr-foot">' + (state.all ? "Every team with a decided map this season." :
        "Teams that played in the last " + ACTIVE_DAYS + " days" + (M.wf ? ", plus everyone at the " + esc(M.wf.name) : "") +
        ". ") + ' <button type="button" class="pr-link" data-pr="all" aria-pressed="' + state.all + '">' +
        (state.all ? "Hide inactive teams" : "Include inactive teams") + "</button></p>" +
      versus() + "</section>";
    animateIn();
  }

  function controls(counts, total) {
    const seg = (key, items, cur, label) => '<div class="seg pr-seg" role="group" aria-label="' + esc(label) + '">' +
      items.map((it) => '<button type="button" data-pr="' + key + '" data-v="' + esc(it[0]) + '" aria-pressed="' +
        (String(cur) === it[0]) + '">' + esc(it[1]) +
        (it[2] != null ? '<span class="count">' + it[2] + "</span>" : "") + "</button>").join("") + "</div>";
    const regionItems = REGIONS.map((r) => [r[0], r[1], r[0] ? counts[r[0]] || 0 : total])
      .filter((r) => !r[0] || r[2] || state.region === r[0]);
    return '<div class="pr-controls">' +
      seg("region", regionItems, state.region, "Region") +
      '<div class="pr-controls__right">' +
      '<span class="pr-ctl-label" id="pr-win-l">Movement over</span>' +
      seg("win", WINDOWS, state.win, "Movement over") +
      (M.wf ? '<button type="button" class="pr-toggle" data-pr="wf" aria-pressed="' + state.wf + '">' +
        '<span class="pr-toggle__box" aria-hidden="true"></span>' + esc(M.wf.name) + " only</button>" : "") +
      '<label class="pr-search"><span class="visually-hidden">Find a team</span>' +
      '<input type="search" id="pr-q" class="input" placeholder="Find a team" autocomplete="off" value="' +
      esc(state.q) + '"></label>' +
      "</div></div>";
  }

  function podium(rows) {
    const top = rows.slice(0, 3);
    if (top.length < 3) return "";
    const order = [top[1], top[0], top[2]];
    return '<div class="pr-podium" aria-label="Top three">' + order.map((r) =>
      '<a class="pr-pod" data-place="' + r.pos + '" href="team.html?id=' + encodeURIComponent(r.team) + '" style="--hue:' + hue(r.team) + '">' +
      '<span class="pr-pod__place">' + r.pos + '</span><span class="pr-pod__mark">' + mark(r, 56) + "</span>" +
      '<span class="pr-pod__name">' + esc(r.name) + "</span>" +
      '<span class="pr-pod__power"><b data-count="' + Math.round(r.power) + '">' + Math.round(r.power) + "</b> power</span>" +
      (r.titles.length ? '<span class="pr-pod__titles">' + trophies(r.titles) + "</span>" : "") +
      '<span class="pr-pod__step" aria-hidden="true"></span></a>').join("") + "</div>";
  }

  function movers(up, down) {
    const days = state.win;
    const one = (r, kind) => !r || !r.delta || (kind === "up" ? r.delta <= 0 : r.delta >= 0) ? "" :
      '<button type="button" class="pr-mover" data-pr="open" data-team="' + esc(r.team) + '" data-dir="' + kind + '">' +
      '<span class="pr-mover__k">' + (kind === "up" ? "Biggest climber" : "Biggest drop") + "</span>" +
      '<span class="pr-mover__t">' + mark(r, 22) + esc(r.name) + "</span>" +
      '<span class="pr-mover__v">' + (kind === "up" ? "▲ +" : "▼ −") + Math.abs(Math.round(r.delta)) + "</span></button>";
    const h = one(up, "up") + one(down, "down");
    return h ? '<div class="pr-movers" aria-label="Movers over the last ' + days + ' days">' + h + "</div>" : "";
  }

  function row(r, hi, lo) {
    const span = Math.max(1, hi - lo);
    const w = 12 + 88 * (r.power - lo) / span;
    const open = state.open === r.team;
    const mv = r.prevPos == null ? '<span class="pr-move" data-dir="new" title="Not ranked ' + state.win + ' days ago">NEW</span>'
      : r.prevPos === r.pos ? '<span class="pr-move" data-dir="same" title="Same place as ' + state.win + ' days ago">–</span>'
      : '<span class="pr-move" data-dir="' + (r.prevPos > r.pos ? "up" : "down") + '" title="' +
        (r.prevPos > r.pos ? "Up " : "Down ") + Math.abs(r.prevPos - r.pos) + " since " + state.win + ' days ago">' +
        (r.prevPos > r.pos ? "▲" : "▼") + Math.abs(r.prevPos - r.pos) + "</span>";
    return '<li class="pr-row' + (open ? " is-open" : "") + '" data-team="' + esc(r.team) + '" data-pos="' + r.pos +
      '" style="--hue:' + hue(r.team) + ";--w:" + w.toFixed(1) + "%;--d:" + (r.pos - 1) + '">' +
      '<div class="pr-row__main">' +
      '<span class="pr-rank" data-place="' + (r.pos <= 3 ? r.pos : "") + '">' + r.pos + "</span>" + mv +
      '<a class="pr-team" href="team.html?id=' + encodeURIComponent(r.team) + '">' + mark(r, 28) +
      '<span class="pr-team__name">' + esc(r.name) + "</span></a>" +
      '<span class="pr-tags">' + (r.region && REGION_SHORT[r.region] ? '<span class="pr-tag">' + esc(REGION_SHORT[r.region]) + "</span>" : "") +
      (r.wf ? '<span class="pr-tag pr-tag--wf" title="Playing at the ' + esc(M.wf ? M.wf.name : "World Finals") + '">WF</span>' : "") +
      (r.titles.length ? trophies(r.titles) : "") + "</span>" +
      '<span class="pr-power"><span class="pr-bar" aria-hidden="true"><span class="pr-bar__fill"></span></span>' +
      '<b class="pr-power__v">' + Math.round(r.power) + "</b></span>" +
      spark(r) + form(r) +
      '<button type="button" class="pr-open" data-pr="open" data-team="' + esc(r.team) + '" aria-expanded="' + open +
      '" aria-controls="pr-d-' + esc(r.team) + '" aria-label="' + (open ? "Close " : "Open ") + esc(r.name) + '’s season">' +
      '<span aria-hidden="true">▾</span></button></div>' +
      (open ? detail(r) : "") + "</li>";
  }

  function detail(r) {
    const last = r.series.slice(-6).reverse();
    const stat = (k, v, n) => '<div class="pr-stat"><span class="pr-stat__k">' + esc(k) + '</span><span class="pr-stat__v">' + v +
      "</span>" + (n ? '<span class="pr-stat__n">' + n + "</span>" : "") + "</div>";
    const mapsN = r.w + r.l;
    return '<div class="pr-detail" id="pr-d-' + esc(r.team) + '">' +
      '<div class="pr-stats">' +
      stat("Series", r.sw + "–" + r.sl, r.sw + r.sl ? pct(r.sw / (r.sw + r.sl)) + " won" : "") +
      stat("Maps", r.w + "–" + r.l, mapsN ? pct(r.w / mapsN) + " won" : "") +
      stat("Peak power", r.peak ? Math.round(r.peak[1]) : "—", r.peak ? "week of " + esc(fmtDate(r.peak[2])) : "") +
      stat("Overall rank", "#" + r.rank, "of " + M.base.length + " rated teams") +
      (r.titles.length ? stat("Titles", r.titles.length, esc(r.titles.join(", "))) : "") +
      "</div>" +
      (r.upset ? '<p class="pr-upset"><span class="pr-upset__k">Best upset</span> Beat <b>' + esc(M.name(r.upset.opp)) +
        "</b> " + r.upset.us + "–" + r.upset.them + " as a " + pct(r.upset.exp) + " underdog · " + esc(fmtDate(r.upset.d)) + "</p>" : "") +
      (last.length ? '<ul class="pr-log" aria-label="Latest series">' + last.map((s) =>
        '<li data-won="' + s.won + '"><span class="pr-log__r">' + (s.won ? "W" : "L") + "</span>" +
        '<span class="pr-log__s">' + s.us + "–" + s.them + "</span>" +
        '<span class="pr-log__o">vs ' + esc(M.name(s.opp)) + "</span>" +
        '<span class="pr-log__d dim">' + esc(fmtDate(s.d)) + (s.f ? " · " + esc(s.f) : "") + "</span></li>").join("") + "</ul>" : "") +
      '<div class="pr-detail__cta"><a class="btn btn--sm" href="team.html?id=' + encodeURIComponent(r.team) + '">Open team page →</a>' +
      '<button type="button" class="btn btn--sm btn--ghost" data-pr="pick" data-side="a" data-team="' + esc(r.team) + '">Put in head-to-head</button></div>' +
      "</div>";
  }

  function trophies(list) {
    const n = list.length;
    return '<span class="pr-troph" title="' + esc(n + " title" + (n === 1 ? "" : "s") + " this season: " + list.join(", ")) +
      '"><svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path fill="currentColor" d="M4 1h8v1h3v2.5A3.5 3.5 0 0 1 11.9 8 4 4 0 0 1 9 10.4V12h2.5v2h-7v-2H7v-1.6A4 4 0 0 1 4.1 8 3.5 3.5 0 0 1 1 4.5V2h3zm8 2.2v3.1a2 2 0 0 0 1.5-1.8V3.2zM4 3.2H2.5v1.3A2 2 0 0 0 4 6.3z"/></svg>' +
      (n > 1 ? "<b>" + n + "</b>" : "") + '<span class="visually-hidden">' + n + " title" + (n === 1 ? "" : "s") + "</span></span>";
  }

  function spark(r) {
    const h = r.hist;
    if (h.length < 2) return '<span class="pr-spark pr-spark--none" aria-hidden="true"></span>';
    const W = 96, H = 28, n = M.samples - 1 || 1;
    const vs = h.map((x) => x[1]);
    const mn = Math.min.apply(null, vs), mx = Math.max.apply(null, vs);
    const sp = Math.max(30, mx - mn);
    const mid = (mx + mn) / 2;
    const y = (v) => (H - 3) - ((v - (mid - sp / 2)) / sp) * (H - 6);
    const pts = h.map((x) => (x[0] / n * W).toFixed(1) + "," + y(x[1]).toFixed(1));
    const lastP = pts[pts.length - 1].split(",");
    return '<svg class="pr-spark" viewBox="-2 0 ' + (W + 4) + " " + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="' +
      esc("Power over the season: from " + Math.round(vs[0]) + " to " + Math.round(vs[vs.length - 1]) +
        (r.peak ? ", peak " + Math.round(r.peak[1]) : "")) + '">' +
      '<polyline points="' + pts.join(" ") + '" fill="none" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" pathLength="1"/>' +
      '<circle cx="' + lastP[0] + '" cy="' + lastP[1] + '" r="2.4"/></svg>';
  }

  function form(r) {
    const last = r.series.slice(-5);
    if (!last.length) return '<span class="pr-form" aria-hidden="true"></span>';
    const lbl = "Last " + last.length + " series, oldest first: " + last.map((s) => (s.won ? "won" : "lost")).join(", ");
    return '<span class="pr-form" role="img" aria-label="' + esc(lbl) + '">' + last.map((s) =>
      '<span class="pr-f" data-r="' + (s.won ? "w" : "l") + '" title="' + esc((s.won ? "W " : "L ") + s.us + "–" + s.them +
        " vs " + M.name(s.opp) + " · " + fmtDate(s.d)) + '">' + (s.won ? "W" : "L") + "</span>").join("") + "</span>";
  }

  /* ---------------------------------------------------- head-to-head */
  function seriesOdds(p, bo) {
    const k = Math.ceil(bo / 2);
    const C = (n, r) => { let c = 1; for (let i = 0; i < r; i++) c = c * (n - i) / (i + 1); return c; };
    const lines = [];
    let win = 0;
    for (let j = 0; j < k; j++) {
      const pw = C(k - 1 + j, j) * Math.pow(p, k) * Math.pow(1 - p, j);
      const pl = C(k - 1 + j, j) * Math.pow(1 - p, k) * Math.pow(p, j);
      win += pw;
      lines.push({ a: k, b: j, p: pw }, { a: j, b: k, p: pl });
    }
    lines.sort((x, y) => y.p - x.p);
    return { win: win, lines: lines };
  }

  function versus() {
    const A = M.byTeam.get(state.a), B = M.byTeam.get(state.b);
    const opts = (cur, other) => M.base.filter((r) => r.active || r.wf || r.team === cur).slice()
      .sort((x, y) => x.name.localeCompare(y.name))
      .map((r) => '<option value="' + esc(r.team) + '"' + (r.team === cur ? " selected" : "") +
        (r.team === other ? " disabled" : "") + ">" + esc(r.name) + "</option>").join("");
    let body = '<p class="dim small">Pick two teams.</p>';
    if (A && B && A.team !== B.team) {
      const p = 1 / (1 + Math.pow(10, (B.power - A.power) / M.scale));
      const o = seriesOdds(p, state.bo);
      const fav = o.win >= 0.5 ? A : B;
      const favP = Math.max(o.win, 1 - o.win);
      const verdict = favP < 0.56 ? "A coin flip." : favP < 0.68 ? esc(fav.name) + " are slight favourites."
        : favP < 0.85 ? esc(fav.name) + " are clear favourites." : esc(fav.name) + " should win this comfortably — an upset would be big news.";
      const h2h = A.series.filter((s) => s.opp === B.team);
      const hw = h2h.filter((s) => s.won).length;
      body = '<div class="pr-vs__bar" style="--a:' + (o.win * 100).toFixed(1) + "%;--ha:" + hue(A.team) + ";--hb:" + hue(B.team) +
        '" role="img" aria-label="' + esc(A.name + " " + pct(o.win) + ", " + B.name + " " + pct(1 - o.win)) + '">' +
        '<span class="pr-vs__fa"><b>' + pct(o.win) + "</b></span><span class=\"pr-vs__fb\"><b>" + pct(1 - o.win) + "</b></span></div>" +
        '<p class="pr-vs__verdict" aria-live="polite"><b>' + verdict + "</b> " +
        esc(A.name) + " win a single map " + pct(p) + " of the time; over a Bo" + state.bo + " that becomes " + pct(o.win) + ".</p>" +
        '<div class="pr-vs__grid"><div><p class="pr-ctl-label">Likeliest scores</p><ol class="pr-scores">' +
        o.lines.slice(0, 4).map((l) => '<li><span class="pr-scores__s">' + l.a + "–" + l.b + '</span><span class="pr-scores__bar" style="--p:' +
          (l.p * 100).toFixed(1) + '%;--h:' + hue(l.a > l.b ? A.team : B.team) + '"></span><span class="pr-scores__p">' + pct(l.p) + "</span></li>").join("") +
        "</ol></div><div><p class=\"pr-ctl-label\">This season</p><p class=\"small\">" +
        (h2h.length
          ? esc(A.name) + (hw > h2h.length - hw ? " lead " : hw < h2h.length - hw ? " trail " : " are level ") +
            hw + "–" + (h2h.length - hw) + " in series against " + esc(B.name) + "."
          : "They have not met this season.") +
        "</p><p class=\"small dim u-mt-2\">Power " + Math.round(A.power) + " vs " + Math.round(B.power) + " · ranked #" + A.rank + " and #" + B.rank + ".</p></div></div>";
    }
    const nx = M.nextUp;
    const isNext = nx && A && B && ((nx.a === A.team && nx.b === B.team) || (nx.a === B.team && nx.b === A.team));
    return '<div class="pr-vs card" id="pr-vs" aria-labelledby="pr-vs-h">' +
      '<div class="pr-vs__head"><div><h3 id="pr-vs-h" class="pr-vs__title">Who wins?</h3>' +
      '<p class="dim small">' + (isNext ? "Up next at the " + esc(M.wf.name) + ": " + esc(nx.label) + "."
        : "Head-to-head odds from the two teams’ power right now.") + "</p></div>" +
      '<div class="pr-vs__acts">' +
      (nx && !isNext ? '<button type="button" class="btn btn--sm btn--ghost" data-pr="next">Next World Finals series</button>' : "") +
      '<button type="button" class="btn btn--sm btn--ghost" data-pr="dice">Random matchup</button></div></div>' +
      '<div class="pr-vs__pick">' +
      '<label class="field"><span class="pr-ctl-label">Team A</span><select class="input" data-pr-sel="a">' + opts(state.a, state.b) + "</select></label>" +
      '<button type="button" class="pr-swap" data-pr="swap" aria-label="Swap the two teams"><span aria-hidden="true">⇄</span></button>' +
      '<label class="field"><span class="pr-ctl-label">Team B</span><select class="input" data-pr-sel="b">' + opts(state.b, state.a) + "</select></label>" +
      '<div class="field"><span class="pr-ctl-label" id="pr-bo-l">Series</span><div class="seg" role="group" aria-labelledby="pr-bo-l">' +
      [3, 5, 7].map((n) => '<button type="button" data-pr="bo" data-v="' + n + '" aria-pressed="' + (state.bo === n) + '">Bo' + n + "</button>").join("") +
      "</div></div></div>" + body + "</div>";
  }

  /* ------------------------------------------------------------ glue */
  function mark(r, px) {
    if (P.team(r.team)) return '<span class="pr-mark">' + P.teamMark(r.team, px) + "</span>";
    return '<span class="pr-mark">' + P.teamMark({ id: r.team, name: r.name }, px) + "</span>";
  }
  function hue(id) { return P.teamHue ? P.teamHue(id) : 90; }

  function persist() {
    P.setQs({ pr: state.region, pw: state.win === "30" ? "" : state.win, pwf: state.wf ? "1" : "",
      pall: state.all ? "1" : "", ha: state.a, hb: state.b, hbo: state.bo === 5 ? "" : String(state.bo) });
  }

  function redraw(keepFocus) {
    const sel = keepFocus && document.activeElement && document.activeElement.closest &&
      document.activeElement.closest("#rankings") ? focusKey(document.activeElement) : null;
    persist();
    draw();
    if (sel) {
      const el = host.querySelector(sel);
      if (el) {
        el.focus({ preventScroll: true });
        if (el.id === "pr-q") { const v = el.value; el.setSelectionRange(v.length, v.length); }
      }
    }
  }
  function focusKey(el) {
    if (el.id === "pr-q") return "#pr-q";
    const pr = el.getAttribute("data-pr"), v = el.getAttribute("data-v"), t = el.getAttribute("data-team");
    const s = el.getAttribute("data-pr-sel");
    if (s) return '[data-pr-sel="' + s + '"]';
    if (!pr) return null;
    return '[data-pr="' + pr + '"]' + (v != null ? '[data-v="' + v + '"]' : "") +
      (t && pr === "open" && el.classList.contains("pr-open") ? '.pr-open[data-team="' + t + '"]' : "");
  }

  function wire() {
    host.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pr]");
      if (!b) {
        /* A click anywhere on a row (not on its link) opens it. */
        const li = e.target.closest(".pr-row__main");
        if (li && !e.target.closest("a")) toggle(li.parentElement.getAttribute("data-team"));
        return;
      }
      const k = b.getAttribute("data-pr"), v = b.getAttribute("data-v");
      if (k === "region") { state.region = v; state.more = false; state.open = null; }
      else if (k === "win") state.win = v;
      else if (k === "wf") { state.wf = !state.wf; state.open = null; }
      else if (k === "all") state.all = !state.all;
      else if (k === "more") state.more = !state.more;
      else if (k === "open") return toggle(b.getAttribute("data-team"), b.classList.contains("pr-mover"));
      else if (k === "pick") {
        const t = b.getAttribute("data-team");
        if (state.b === t) state.b = state.a;
        state.a = t;
        redraw(false);
        scrollToVs();
        return;
      }
      else if (k === "swap") { const t = state.a; state.a = state.b; state.b = t; }
      else if (k === "bo") state.bo = Number(v);
      else if (k === "next" && M.nextUp) { state.a = M.nextUp.a; state.b = M.nextUp.b; state.bo = M.nextUp.bo; }
      else if (k === "dice") dice();
      redraw(true);
    });
    host.addEventListener("change", (e) => {
      const s = e.target.getAttribute("data-pr-sel");
      if (!s) return;
      state[s] = e.target.value;
      redraw(true);
    });
    let tmr = 0;
    host.addEventListener("input", (e) => {
      if (e.target.id !== "pr-q") return;
      state.q = e.target.value;
      clearTimeout(tmr);
      tmr = setTimeout(() => redraw(true), 120);
    });
  }

  function toggle(team, reveal) {
    state.open = state.open === team ? null : team;
    if (reveal && state.open) {
      /* A mover may sit below the fold of the list: show everything so
         the row exists, then bring it into view. */
      const rows = inView();
      const at = rows.findIndex((r) => r.team === team);
      if (at >= SHOW_FIRST) state.more = true;
      if (at < 0) { state.region = ""; state.wf = false; }
    }
    redraw(true);
    const li = host.querySelector('.pr-row[data-team="' + CSS.escape(team) + '"]');
    if (li && reveal) {
      li.scrollIntoView({ block: "center", behavior: reduced() ? "auto" : "smooth" });
      const btn = li.querySelector(".pr-open");
      if (btn) btn.focus({ preventScroll: true });
    }
  }

  function dice() {
    const pool = inView().slice(0, 24);
    if (pool.length < 2) return;
    let i = Math.floor(Math.random() * pool.length), j = i;
    while (j === i) j = Math.floor(Math.random() * pool.length);
    state.a = pool[i].team;
    state.b = pool[j].team;
  }

  function scrollToVs() {
    const el = document.getElementById("pr-vs");
    if (el) el.scrollIntoView({ block: "start", behavior: reduced() ? "auto" : "smooth" });
  }

  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Bars grow and the podium numbers count up once, on first draw. */
  let animated = false;
  function animateIn() {
    if (animated) return;
    animated = true;
    if (reduced()) return;
    const sec = host.querySelector(".pr");
    if (!sec) return;
    sec.classList.add("pr--intro");
    requestAnimationFrame(() => requestAnimationFrame(() => sec.classList.add("pr--in")));
    host.querySelectorAll(".pr-pod__power b[data-count]").forEach((b) => {
      const to = Number(b.getAttribute("data-count"));
      const from = Math.round(to * 0.9);
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / 900);
        b.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  P.rankings = { mount: mount, seriesOdds: seriesOdds };
})();
