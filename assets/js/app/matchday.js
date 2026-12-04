/* =====================================================================
   OWCS Comp Tracker — app/matchday.js
   The World Finals match centre: the Matches page's "World Finals" tab.

     P.matchday.event()          the World Finals event, or null
     P.matchday.isDefault()      true from two weeks before the event
                                 until its last series is played
     P.matchday.mount(host)      draw the match centre into host

   What it shows, all of it from the tracker's own data:
     * a "Next up" card: both teams' logos, power rank, "Favoured", a
       win-chance bar for the series and each team's last five series;
     * a "Who wins?" pick on every series whose two teams are known;
     * day tabs that stay pinned while the list scrolls;
     * followed teams (shared with the Upcoming tab's stars).

   Honesty rules, the same as app/schedule.js:
     * teams, times and formats come from window.OWCS_SCHEDULE
       (pipeline/schedule_build.py); nothing is filled in by guesswork. A
       slot with no team reads "To be decided"; a series with no published
       format shows none; a series with no published time sits under
       "Date TBA";
     * power rank, win chance and form come from the community
       spreadsheet through app/tierstats.js and app/lab.js — the same Elo
       model the Tiers and Versus pages use. A team the spreadsheet never
       rated says "Not rated yet" and its series gets no odds;
     * where the winner and the loser of each series go next is printed
       only when the schedule data says so (a row's winTo / loseTo), which
       the Liquipedia importer reads off the bracket's rounds; a round
       name, never a guessed opponent.

   The power model needs the spreadsheet (assets/data/sheet_tiers.v1.js,
   about 1.2 MB), so it is loaded only when this tab is opened. The page
   draws straight away and fills the odds in when it arrives; if it never
   does, everything else still works.

   Picks and follows are per-viewer conveniences in localStorage, every
   read and write wrapped so a private window still works.
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  if (!P) return;
  const esc = P.esc;
  const S = window.OWCS_SCHEDULE || null;
  const EVENT_ID = "international/world-finals";

  /* ------------------------------------------------------------ store */
  const FOLLOW_KEY = "owcs.follow";
  const PICK_KEY = "owcs.picks";
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window */ } };
  const follows = new Set(load(FOLLOW_KEY, []));
  const picks = load(PICK_KEY, {});
  const saveFollows = () => keep(FOLLOW_KEY, Array.from(follows));
  const savePicks = () => keep(PICK_KEY, picks);

  /* ------------------------------------------------------------- data */
  const event = () => (S && (S.events || []).find((e) => e.id === EVENT_ID)) || null;
  const matchesOf = (ev) => {
    if (!ev) return [];
    const byId = new Map((S.matches || []).map((m) => [m.id, m]));
    const ids = [];
    (ev.phases || []).forEach((ph) => (ph.matches || []).forEach((id) => ids.push(id)));
    return ids.map((id) => byId.get(id)).filter(Boolean);
  };
  const HOURS = { 3: 2, 5: 3, 7: 4 };
  const lengthMs = (m) => (HOURS[m.bestOf] || 3) * 36e5;
  const startOf = (m) => (m.startsAt ? new Date(m.startsAt).getTime() : null);
  const isDone = (m) => m.state === "done" || !!m.winner;
  /* The World Finals run on one stage: a series is over, as far as the
     page can tell, once the next series on the schedule has started,
     even before its result reaches the data. Otherwise it runs for at
     most its usual length. A series still waiting on its teams cannot
     be on stage, so a placeholder time (Liquipedia often lists one for
     a final before the semis are done) never ends the live one. */
  const supersededAt = (m, now) => {
    const t = startOf(m);
    let at = Infinity;
    matchesOf(event()).forEach((o) => {
      const u = startOf(o);
      if (o !== m && u != null && u > t && u <= now && u < at && (o.teamA || o.nameA) && (o.teamB || o.nameB)) at = u;
    });
    return at;
  };
  const isLive = (m, now) => {
    const t = startOf(m);
    return t != null && !isDone(m) && now >= t && now < t + lengthMs(m) && now < supersededAt(m, now);
  };
  const byTime = (a, b) => (startOf(a) || Infinity) - (startOf(b) || Infinity) || (a.game || 0) - (b.game || 0);

  /* A side of a series: a known team id, a named-but-unregistered team
     (the schedule printed a name the tracker has no id for), or TBD. */
  const side = (m, s) => {
    const id = m["team" + s], nm = m["name" + s];
    if (id) return { key: id, id: id, name: teamName(id) };
    if (nm) return { key: "raw:" + nm, id: null, name: nm };
    return null;
  };
  const sides = (m) => [side(m, "A"), side(m, "B")];
  const T = () => window.OWCS_SHEET_TIERS || null;
  function teamName(id) {
    const t = P.team(id);
    if (t) return t.name;
    const sh = T() && T().teams && T().teams[id];
    if (sh) return sh[0];
    return P.anyTeamName ? P.anyTeamName(id) : id;
  }
  const REGION = { na: "North America", emea: "EMEA", korea: "Korea", japan: "Japan", china: "China", pacific: "Pacific", asia: "Asia" };
  const regionOf = (t) => {
    const sh = t && t.id && T() && T().teams && T().teams[t.id];
    return sh && sh[1] ? (REGION[sh[1]] || sh[1]) : "";
  };

  /* ------------------------------------------------------------ model
     Power rank and win chance: the Elo sweep of app/tierstats.js as of
     the spreadsheet's last date, over the whole season. Form: each
     team's last five series in the spreadsheet, won or lost on maps. */
  let model = null;              // { rank: Map, form: Map, pMap(a,b) }
  let modelState = "idle";       // idle | loading | ready | failed
  const waiting = [];
  function buildModel() {
    const TT = T(), ST = P.tierStats, L = P.lab;
    if (!TT || !ST || !L) return null;
    const asOf = (TT.dates || {}).max || "9999-12-31";
    const sw = ST.sweep(TT, asOf, null);
    const scale = ((TT.weights || {}).elo || {}).scale || 400;
    const won = new Map();
    (TT.maps || []).forEach((mp) => {
      if (!mp.w) return;
      const r = won.get(mp.m) || { a: 0, b: 0 };
      r[mp.w] += 1;
      won.set(mp.m, r);
    });
    const form = new Map();
    (TT.matches || []).forEach((m, i) => {
      const r = won.get(i);
      if (!r || r.a === r.b) return;
      [["a", m.a], ["b", m.b]].forEach((x) => {
        if (!x[1]) return;
        if (!form.has(x[1])) form.set(x[1], []);
        form.get(x[1]).push({ d: m.d || "", i: i, w: r[x[0]] > r[x[0] === "a" ? "b" : "a"] });
      });
    });
    form.forEach((list, k) => form.set(k, list.sort((x, y) => (y.d < x.d ? -1 : y.d > x.d ? 1 : y.i - x.i)).slice(0, 5)));
    return {
      asOf: asOf,
      rank: sw.rankOf,
      form: form,
      pMap: (a, b) => {
        const ra = sw.rankOf.get(a), rb = sw.rankOf.get(b);
        return ra && rb ? 1 / (1 + Math.pow(10, (rb.power - ra.power) / scale)) : null;
      },
      series: L.seriesWin,
    };
  }
  const SCRIPTS = ["assets/data/sheet_tiers.v1.js", "assets/js/app/tierstats.js", "assets/js/app/lab.js"];
  function loadModel(done) {
    if (modelState === "ready" || modelState === "failed") { done(); return; }
    waiting.push(done);
    if (modelState === "loading") return;
    modelState = "loading";
    const finish = (ok) => {
      try { model = ok ? buildModel() : null; } catch (e) { model = null; }
      modelState = model ? "ready" : "failed";
      waiting.splice(0).forEach((f) => f());
    };
    const already = (src) => /sheet_tiers/.test(src) ? !!window.OWCS_SHEET_TIERS : /tierstats/.test(src) ? !!P.tierStats : !!P.lab;
    const next = (i) => {
      if (i >= SCRIPTS.length) { finish(true); return; }
      if (already(SCRIPTS[i])) { next(i + 1); return; }
      const s = document.createElement("script");
      s.src = SCRIPTS[i];
      s.onload = () => next(i + 1);
      s.onerror = () => finish(false);
      document.head.appendChild(s);
    };
    next(0);
  }
  const rankOf = (t) => (model && t && t.id ? model.rank.get(t.id) || null : null);
  /* The chance side A takes the series: per map from the two powers,
     then first to ceil(n/2) maps when the format is published. */
  function chance(m) {
    const [a, b] = sides(m);
    if (!model || !a || !b || !a.id || !b.id) return null;
    const p = model.pMap(a.id, b.id);
    if (p == null) return null;
    return { p: m.bestOf ? model.series(p, m.bestOf) : p, perMap: !m.bestOf };
  }

  /* ------------------------------------------------------------- time */
  const pad = (n) => (n < 10 ? "0" : "") + n;
  const dayKey = (m) => { const t = startOf(m); if (t == null) return "tba"; const d = new Date(t); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const fmt = (o) => { try { return new Intl.DateTimeFormat(undefined, o); } catch (e) { return null; } };
  const F_TIME = fmt({ hour: "numeric", minute: "2-digit" });
  const F_DAY = fmt({ weekday: "long", month: "long", day: "numeric" });
  const F_WD = fmt({ weekday: "short" });
  const F_MD = fmt({ month: "short", day: "numeric" });
  const F_TZ = fmt({ timeZoneName: "short" });
  const fTime = (t) => (F_TIME ? F_TIME.format(new Date(t)) : new Date(t).toISOString().slice(11, 16));
  const tz = (t) => {
    if (!F_TZ || !F_TZ.formatToParts) return "";
    const p = F_TZ.formatToParts(new Date(t)).filter((x) => x.type === "timeZoneName")[0];
    return p ? p.value : "";
  };
  const dateOfKey = (k) => { const p = k.split("-").map(Number); return new Date(p[0], p[1] - 1, p[2]); };
  const ZONE = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { return ""; } })();

  /* ----------------------------------------------------------- pieces */
  const code = (t) => (P.team(t.id || "") || {}).code || P.teamCode(t.name);
  /* Logos. A team's badge is its own logo file. A full-colour square
     logo (the org's site icon) fills the badge edge to edge; a mark cut
     from the broadcast HUD is white on transparency and sits on a dark
     plate. Each badge, the Next-up card's wash and the win-chance bar
     take their colour from the logo itself: the dominant colour of its
     pixels, read once in a canvas. A logo with no colour in it (a white
     or black mark) gets no colour, so the plate stays neutral — the page
     never invents a team colour. */
  const BAD_LOGOS = {
    /* The registry's file is a crop of the broadcast scoreboard (the
       "S" of the score and a stray portrait), not Team Peps' mark. */
    "team-peps": true,
  };
  /* Teams the schedule names but the registry does not hold yet: their
     official mark, kept beside the others (assets/img/teams/<dir>/, with
     a logo.source.json naming where it came from). */
  const EXTRA_LOGOS = { "raw:TSM": "assets/img/teams/tsm/logo.png" };
  const logoOf = (t) => {
    if (!t) return null;
    const sheet = P.sheetIcon && P.sheetIcon("teams", t.id);
    if (sheet) return sheet;
    const reg = t.id && P.team(t.id);
    if (reg && reg.logoUrl && !BAD_LOGOS[t.id]) return reg.logoUrl;
    return EXTRA_LOGOS[t.key] || null;
  };
  const LOOK = new Map();          // logo url -> { color: "rgb()" | null, square: bool }
  const pending = new Set();
  function sampleLogo(url) {
    if (LOOK.has(url) || pending.has(url)) return;
    pending.add(url);
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      pending.delete(url);
      let look = { color: null, square: false, dark: false };
      try {
        const n = 40, c = document.createElement("canvas");
        c.width = c.height = n;
        const g = c.getContext("2d", { willReadFrequently: true });
        g.drawImage(img, 0, 0, n, n);
        const d = g.getImageData(0, 0, n, n).data;
        const at = (x, y) => d[(y * n + x) * 4 + 3];
        /* a square tile (an app icon, even with rounded corners): opaque
           along the middle of all four edges */
        const mid = Math.floor(n / 2);
        look.square = [at(mid, 0), at(mid, n - 1), at(0, mid), at(n - 1, mid)].every((a) => a > 245) &&
          img.naturalWidth === img.naturalHeight;
        /* the most common saturated hue, averaged over its own pixels */
        const bins = new Map();
        let opaque = 0, lum = 0;
        for (let i = 0; i < d.length; i += 4) {
          if (d[i + 3] < 200) continue;
          opaque += 1;
          lum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          const r = d[i], gg = d[i + 1], b = d[i + 2];
          const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
          /* a colour, not a grey: saturated relative to its own brightness,
             so a deep navy counts and white, black and greys do not */
          if (mx < 40 || (mx - mn) / mx < 0.35 || mx - mn < 24) continue;
          let h = mx === r ? ((gg - b) / (mx - mn)) % 6 : mx === gg ? (b - r) / (mx - mn) + 2 : (r - gg) / (mx - mn) + 4;
          h = Math.floor(((h * 60 + 360) % 360) / 20);
          const e = bins.get(h) || { n: 0, r: 0, g: 0, b: 0 };
          e.n += 1; e.r += r; e.g += gg; e.b += b;
          bins.set(h, e);
        }
        /* a black mark on transparency (TSM) would vanish on a dark plate */
        look.dark = !look.square && opaque > 0 && lum / opaque < 60;
        const top = Array.from(bins.values()).sort((x, y) => y.n - x.n)[0];
        if (top && opaque && top.n / opaque > 0.04) {
          look.color = "rgb(" + Math.round(top.r / top.n) + "," + Math.round(top.g / top.n) + "," + Math.round(top.b / top.n) + ")";
        }
      } catch (e) { /* a tainted or odd image keeps the neutral plate */ }
      LOOK.set(url, look);
      paint();
    };
    img.onerror = () => { pending.delete(url); LOOK.set(url, { color: null, square: false }); };
    img.src = url;
  }
  const lookOf = (t) => { const u = logoOf(t); return (u && LOOK.get(u)) || { color: null, square: false }; };
  const colorOf = (t) => lookOf(t).color;
  /* Colour the badges and bars already on screen once a logo is read. */
  function paint() {
    if (!host) return;
    host.querySelectorAll("[data-logo]").forEach((el) => {
      const look = LOOK.get(el.dataset.logo);
      if (!look) return;
      if (look.color) el.style.setProperty("--tc", look.color);
      el.classList.toggle("is-square", look.square);
      el.classList.toggle("is-darkmark", look.dark);
    });
    const hero = host.querySelector(".wf-hero");
    if (hero) {
      ["a", "b"].forEach((k) => {
        const u = hero.dataset["logo" + k.toUpperCase()];
        const look = u && LOOK.get(u);
        if (look && look.color) { hero.style.setProperty("--c" + k, look.color); hero.style.setProperty("--t" + k, look.color); }
      });
    }
  }
  function badge(t, size) {
    const cls = "wf-lg" + (size ? " wf-lg--" + size : "");
    if (!t) return '<span class="' + cls + ' wf-lg--tbd" aria-hidden="true"><b>?</b></span>';
    const url = logoOf(t);
    if (!url) return '<span class="' + cls + ' wf-lg--mono" aria-hidden="true"><b>' + esc(code(t)) + "</b></span>";
    sampleLogo(url);
    const look = LOOK.get(url);
    return '<span class="' + cls + (look && look.square ? " is-square" : "") + (look && look.dark ? " is-darkmark" : "") + '" data-logo="' + esc(url) + '"' +
      (look && look.color ? ' style="--tc:' + look.color + '"' : "") + ' aria-hidden="true">' +
      '<img src="' + esc(url) + '" alt=""' + (size === "xl" ? "" : ' loading="lazy"') + ' decoding="async" data-px="48" data-fallback="' +
      esc(code(t)) + '"></span>';
  }
  const rankChip = (t) => {
    const r = rankOf(t);
    if (!r) return model ? '<span class="wf-rk wf-rk--none">Not rated yet</span>' : "";
    return '<span class="wf-rk" title="Power rank: Elo from every map in the community spreadsheet">#' + r.rank + "</span>";
  };
  const formRow = (t) => {
    const f = model && t && t.id ? model.form.get(t.id) : null;
    if (!f || !f.length) return "";
    const s = f.map((x) => (x.w ? "W" : "L")).join("");
    return '<span class="wf-form" role="img" aria-label="Last ' + f.length + " series, newest first: " + s.split("").join(" ") + '">' +
      f.map((x) => '<i class="' + (x.w ? "w" : "l") + '" aria-hidden="true">' + (x.w ? "W" : "L") + "</i>").join("") + "</span>";
  };
  /* Where the winner and the loser go: read off the bracket by the
     Liquipedia importer (pipeline/liquipedia_schedule.bracket_routes). */
  const dest = (to) => (to === "Eliminated" ? "out of the event" : to === "Champion" ? "World Champion" : to === "Runner-up" ? "runner-up" : to);
  const routeText = (m) => {
    if (m.winTo || m.loseTo) {
      return (m.winTo ? '<span class="wf-route wf-route--win"><b>Win</b> → ' + esc(dest(m.winTo)) + "</span>" : "") +
        (m.loseTo ? '<span class="wf-route wf-route--lose"><b>Lose</b> → ' + esc(dest(m.loseTo)) + "</span>" : "");
    }
    return '<span class="dim">Where the winner and loser go next is not published yet</span>';
  };
  const roundOf = (m) => (m.round && m.round !== "Results" && m.round !== "Match" ? m.round : "");
  const boText = (m) => (m.bestOf ? "Best of " + m.bestOf : "Format TBA");

  function pickControl(m, big) {
    const [a, b] = sides(m);
    if (isDone(m)) return resultLine(m);
    if (!a || !b) return '<p class="wf-who__wait small dim">Picks open when both teams are set</p>';
    const mine = picks[m.id];
    const btn = (t) => '<button type="button" class="wf-pick' + (mine && mine !== t.key ? " is-dim" : "") +
      '" aria-pressed="' + (mine === t.key) + '" data-pick="' + esc(m.id) + '" data-team="' + esc(t.key) + '">' +
      badge(t, "sm") + "<span>" + esc(t.name) + "</span></button>";
    let verdict = "";
    if (mine) {
      const c = chance(m);
      const mineIsA = mine === a.key;
      const pm = c ? (mineIsA ? c.p : 1 - c.p) : null;
      verdict = '<p class="wf-verdict' + (pm != null && pm < 0.5 ? " is-upset" : "") + '" aria-live="polite">' +
        (pm == null ? "Your pick is saved in this browser." : pm < 0.5 ? "Upset call: you're backing the underdog." : "You picked the favourite.") +
        " Tap it again to clear.</p>";
    }
    return '<div class="wf-who"><div class="wf-who__row" role="group" aria-label="Who wins? ' + esc(a.name + " or " + b.name) + '">' +
      '<span class="wf-who__q">' + (big ? "Who wins? Make your call" : "Who wins?") + "</span>" + btn(a) + btn(b) + "</div>" + verdict + "</div>";
  }
  function resultLine(m) {
    const [a, b] = sides(m);
    const score = m.scoreA != null && m.scoreB != null ? m.scoreA + "–" + m.scoreB : "";
    const winKey = m.winner === "A" || m.winner === "a" ? a && a.key : m.winner === "B" || m.winner === "b" ? b && b.key
      : (a && m.winner === a.id ? a.key : b && m.winner === b.id ? b.key : null);
    const w = winKey ? (a && a.key === winKey ? a : b) : null;
    const mine = picks[m.id];
    const call = mine && winKey ? (mine === winKey ? '<span class="wf-call is-right">Your pick was right</span>' : '<span class="wf-call is-wrong">Your pick missed</span>') : "";
    return '<p class="wf-result">' + (w ? "<b>" + esc(w.name) + "</b> won" + (score ? " " + score : "") : "Result pending") + " " + call + "</p>";
  }

  /* ------------------------------------------------------------- draw */
  let host = null;
  let day = null;
  let timer = null;

  function nextMatch(list, now) {
    // The most live series: of those on now, the one that started last.
    const live = list.filter((m) => isLive(m, now)).sort(byTime).pop();
    if (live) return live;
    return list.filter((m) => !isDone(m) && startOf(m) != null && startOf(m) > now).sort(byTime)[0] || null;
  }

  function followBar(list) {
    const seen = new Map();
    list.forEach((m) => sides(m).forEach((t) => { if (t && !seen.has(t.key)) seen.set(t.key, t); }));
    const teams = Array.from(seen.values()).sort((x, y) => {
      const rx = rankOf(x), ry = rankOf(y);
      return (rx ? rx.rank : 999) - (ry ? ry.rank : 999) || x.name.localeCompare(y.name);
    });
    return '<div class="wf-follow" role="group" aria-label="Follow teams"><span class="wf-follow__k">Follow</span>' +
      teams.map((t) => '<button type="button" class="wf-fchip" aria-pressed="' + follows.has(t.key) + '" data-follow-team="' + esc(t.key) +
        '">' + badge(t, "xs") + "<span>" + esc(t.name) + '</span><span class="wf-star" aria-hidden="true">' + (follows.has(t.key) ? "★" : "☆") +
        "</span></button>").join("") + "</div>";
  }

  function mineStrip(list, now) {
    if (!follows.size) return "";
    const nx = list.filter((m) => !isDone(m) && sides(m).some((t) => t && follows.has(t.key)))
      .filter((m) => startOf(m) == null || startOf(m) + lengthMs(m) > now).sort(byTime)[0];
    if (!nx) return '<p class="wf-mine">Your teams have no series left to play here, or none is drawn yet.</p>';
    const t = startOf(nx);
    return '<p class="wf-mine"><b>Your next series</b> <span>' + sides(nx).map((s) => esc(s ? s.name : "TBD")).join(" vs ") + "</span>" +
      '<span class="dim">' + (t != null ? esc((F_WD ? F_WD.format(new Date(t)) : "") + " " + fTime(t)) : "Date TBA") + "</span>" +
      '<button type="button" class="btn btn--sm btn--ghost" data-jump="' + esc(nx.id) + '">Show it</button></p>';
  }

  function hero(m, now) {
    if (!m) {
      return '<section class="wf-hero card"><p class="eyebrow">World Finals</p><h2 class="wf-hero__none">Every series with a time has been played</h2>' +
        '<p class="dim">Results land on the Results tab as the spreadsheet records them.</p></section>';
    }
    const [a, b] = sides(m);
    const c = chance(m);
    const live = isLive(m, now);
    const t = startOf(m);
    const fav = c ? (c.p >= 0.5 ? "a" : "b") : null;
    const plate = (s, which) => {
      if (!s) return '<div class="wf-side wf-side--' + which + '">' + badge(null, "xl") + '<div><p class="wf-side__nm wf-side__nm--tbd">To be decided</p></div></div>';
      const r = rankOf(s);
      return '<div class="wf-side wf-side--' + which + '">' + badge(s, "xl") + "<div>" +
        '<p class="wf-side__nm">' + esc(s.name) + "</p>" +
        '<p class="wf-side__meta">' + (r ? '<span class="wf-bigrk">#' + r.rank + "<small>power rank</small></span>" : model ? '<span class="wf-rk wf-rk--none">Not rated yet</span>' : "") +
        (fav === which ? '<span class="wf-fav">Favoured</span>' : "") + "</p>" +
        (formRow(s) ? '<p class="wf-side__meta">' + formRow(s) + '<span class="dim small">last 5</span></p>' : "") +
        (regionOf(s) ? '<p class="wf-side__meta dim small">' + esc(regionOf(s)) + "</p>" : "") + "</div></div>";
    };
    const ra = rankOf(a), rb = rankOf(b);
    const odds = c ? '<div class="wf-odds"><div class="wf-odds__lab"><div>' + Math.round(c.p * 100) + "%<small>" + esc(a.name) + " win chance" +
      (c.perMap ? " per map" : "") + "</small></div><div>" + (100 - Math.round(c.p * 100)) + "%<small>" + esc(b.name) + " win chance" +
      (c.perMap ? " per map" : "") + '</small></div></div><div class="wf-tug" role="img" aria-label="' +
      esc(a.name + " " + Math.round(c.p * 100) + "%, " + b.name + " " + (100 - Math.round(c.p * 100)) + "%") + '"><i class="wf-tug__a" style="width:' +
      (c.p * 100).toFixed(1) + '%"></i><i class="wf-tug__b"></i></div></div>'
      : a && b ? '<p class="wf-odds__none small dim">' + (modelState === "loading" || modelState === "idle" ? "Working out the odds…"
        : modelState === "failed" ? "The power model could not load, so there are no odds."
        : "No win chance: " + esc([a, b].filter((s) => !rankOf(s)).map((s) => s.name).join(" and ")) + " has no rated maps in the spreadsheet.") + "</p>" : "";
    const watch = (m.streams || [])[0];
    const heroStyle = [colorOf(a) ? "--ca:" + colorOf(a) + ";--ta:" + colorOf(a) : "",
      colorOf(b) ? "--cb:" + colorOf(b) + ";--tb:" + colorOf(b) : ""].filter(Boolean).join(";");
    return '<section class="wf-hero" aria-labelledby="wf-hero-h" data-hero-match="' + esc(m.id) + '"' + (logoOf(a) ? ' data-logo-a="' + esc(logoOf(a)) + '"' : "") +
      (logoOf(b) ? ' data-logo-b="' + esc(logoOf(b)) + '"' : "") + (heroStyle ? ' style="' + heroStyle + '"' : "") + ">" +
      '<div class="wf-hero__tag"><span class="wf-pill' + (live ? " is-live" : "") + '"><i aria-hidden="true"></i>' + (live ? "Live now" : "Next up") + "</span>" +
      '<span id="wf-hero-h">World Finals' + (roundOf(m) ? " · " + esc(roundOf(m)) : "") + " · " + esc(event().location || "") + "</span></div>" +
      '<div class="wf-vs">' + plate(a, "a") + '<div class="wf-mid"><p class="wf-mid__v" aria-hidden="true">VS</p>' +
      '<div class="wf-clock" id="wf-clock" aria-live="off"></div>' +
      '<p class="wf-mid__when">' + (t != null ? esc((F_DAY ? F_DAY.format(new Date(t)) : "") + " · " + fTime(t) + " " + tz(t)) : "Time TBA") + "</p></div>" +
      plate(b, "b") + "</div>" + odds +
      '<dl class="wf-facts"><div><dt>Format</dt><dd>' + esc(boText(m)) + (m.bestOf ? "<small>first to " + Math.ceil(m.bestOf / 2) + " maps</small>" : "") + "</dd></div>" +
      "<div><dt>Power rank gap</dt><dd>" + (ra && rb ? (Math.abs(ra.rank - rb.rank) === 1 ? "1 place" : Math.abs(ra.rank - rb.rank) + " places") : "—") + "</dd></div>" +
      '<div class="wf-facts__route"><dt>Next for each</dt><dd>' + routeText(m) + "</dd></div></dl>" +
      '<div class="wf-hero__cta">' + pickControl(m, true) + '<span class="wf-grow"></span>' +
      '<a class="btn btn--primary" href="' + esc(watch && watch.url ? watch.url : "https://www.twitch.tv/ow_esports") + '" rel="noopener">Watch on Twitch</a>' +
      (m.wiki ? '<a class="btn btn--ghost" href="' + esc(m.wiki) + '" rel="noopener">Bracket on Liquipedia</a>' : "") + "</div></section>";
  }

  function card(m, now) {
    const [a, b] = sides(m);
    const c = chance(m);
    const t = startOf(m);
    const mine = [a, b].some((s) => s && follows.has(s.key));
    const tm = (s, right, p) => s
      ? '<div class="wf-tm' + (right ? " wf-tm--r" : "") + '">' + badge(s) + '<div class="wf-tm__n"><span class="wf-tm__name">' + esc(s.name) + "</span>" +
        '<span class="wf-tm__meta">' + rankChip(s) + (p != null ? "<span>" + Math.round(p * 100) + "% to win" + (c.perMap ? " a map" : "") + "</span>" : "") + "</span></div></div>"
      : '<div class="wf-tm wf-tm--tbd' + (right ? " wf-tm--r" : "") + '">' + badge(null) + '<div class="wf-tm__n"><span class="wf-tm__name">To be decided</span></div></div>';
    return '<article class="wf-m' + (mine ? " is-mine" : "") + (isLive(m, now) ? " is-live" : "") + '" id="wf-' + esc(m.id) + '" data-match="' + esc(m.id) + '">' +
      (mine ? '<span class="wf-m__flag">Your team</span>' : "") +
      '<div class="wf-m__t">' + (t != null ? "<b>" + esc(fTime(t)) + "</b><small>" + esc(tz(t)) + "</small>" : "<b>TBA</b>") +
      "<small>" + esc(m.bestOf ? "Bo" + m.bestOf : "Format TBA") + "</small>" + (roundOf(m) ? '<small class="wf-m__round">' + esc(roundOf(m)) + "</small>" : "") + (isLive(m, now) ? '<span class="wf-pill is-live"><i aria-hidden="true"></i>Live</span>' : "") + "</div>" +
      '<div class="wf-m__pair">' + tm(a, false, c ? c.p : null) + '<span class="wf-m__x" aria-hidden="true">VS</span>' + tm(b, true, c ? 1 - c.p : null) + "</div>" +
      '<div class="wf-m__side">' + pickControl(m, false) + '<p class="wf-m__route small">' + routeText(m) + "</p></div></article>";
  }

  function draw() {
    if (!host) return;
    const ev = event();
    const list = matchesOf(ev);
    const now = Date.now();
    const nx = nextMatch(list, now);
    const groups = new Map();
    list.slice().sort(byTime).forEach((m) => { const k = dayKey(m); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(m); });
    const keys = Array.from(groups.keys()).sort((x, y) => (x === "tba" ? 1 : y === "tba" ? -1 : x < y ? -1 : 1));
    if (!day || !groups.has(day)) day = (nx && dayKey(nx)) || keys.find((k) => groups.get(k).some((m) => !isDone(m))) || keys[0];
    const todayKey = dayKey({ startsAt: new Date(now).toISOString() });
    const tomKey = dayKey({ startsAt: new Date(now + 864e5).toISOString() });
    const open = list.filter((m) => !isDone(m) && sides(m).every(Boolean));
    const made = open.filter((m) => picks[m.id]).length;
    const dayBtn = (k) => {
      const g = groups.get(k);
      const lit = g.some((m) => sides(m).some((s) => s && follows.has(s.key)));
      const label = k === "tba" ? "Date TBA" : k === todayKey ? "Today" : k === tomKey ? "Tomorrow" : (F_WD ? F_WD.format(dateOfKey(k)) : k);
      return '<button type="button" class="wf-day" aria-pressed="' + (k === day) + '" data-day="' + k + '"><b>' + esc(label) +
        (lit ? '<span class="wf-day__dot" title="A team you follow plays"></span><span class="visually-hidden"> (a team you follow plays)</span>' : "") +
        "</b><span>" + (k === "tba" ? "" : esc(F_MD ? F_MD.format(dateOfKey(k)) : k) + " · ") + g.length + " series</span></button>";
    };
    const title = day === "tba" ? "Date not published yet" : (F_DAY ? F_DAY.format(dateOfKey(day)) : day);
    host.innerHTML =
      '<div class="wf">' +
      '<div class="wf-head"><p class="eyebrow">World Finals · ' + esc(ev.location || "") + "</p>" +
      "<h2>The last event of the season</h2>" +
      '<p class="lede">Star your teams to light up their games, and call the winner of every series. ' +
      "Picks and follows stay in this browser.</p></div>" +
      followBar(list) + mineStrip(list, now) + hero(nx, now) +
      '<nav class="wf-days" aria-label="World Finals days">' + keys.map(dayBtn).join("") + "</nav>" +
      '<div class="wf-dayhead"><h3>' + esc(title) + '</h3><p class="small dim">Your picks: <b class="wf-count">' + made + "</b> of " + open.length + " open series</p></div>" +
      '<div class="wf-list">' + groups.get(day).map((m) => card(m, now)).join("") + "</div>" +
      '<p class="wf-foot small dim">Times are in your time zone' + (ZONE ? " (" + esc(ZONE) + ")" : "") + ". " +
      "Teams, times and formats: " + esc(ev.source || "the schedule") + ", via Liquipedia. " +
      "Win chances come from each team's power: an Elo rating moved by every map in the community spreadsheet" +
      (model ? " up to " + esc(model.asOf) : "") + ", the same model as the Versus page. A model, not a promise. " +
      "Picking the team the model rates lower marks it as an upset call.</p></div>";
    tick();
  }

  function tick() {
    if (!host) return;
    const nx = nextMatch(matchesOf(event()), Date.now());
    /* The featured series changed (one went live, or ended): put the new
       one up at once, and the Live pills on the cards with it. */
    const shown = host.querySelector(".wf-hero");
    if (shown && (shown.dataset.heroMatch || "") !== (nx ? nx.id : "")) { draw(); return; }
    const el = host.querySelector("#wf-clock");
    if (!el) return;
    if (!nx || startOf(nx) == null) { el.innerHTML = ""; return; }
    let s = Math.max(0, Math.floor((startOf(nx) - Date.now()) / 1000));
    if (!s) { el.innerHTML = '<div><b>LIVE</b><span>on now</span></div>'; return; }
    const u = [[Math.floor(s / 86400), "days"], [Math.floor((s % 86400) / 3600), "hrs"], [Math.floor((s % 3600) / 60), "min"], [s % 60, "sec"]];
    el.innerHTML = u.filter((x, i) => i || x[0]).map((x) => "<div><b>" + pad(x[0]) + "</b><span>" + x[1] + "</span></div>").join("");
    el.setAttribute("aria-label", "Starts in " + u.filter((x, i) => i || x[0]).slice(0, 3).map((x) => x[0] + " " + x[1]).join(" "));
  }

  function onClick(e) {
    const f = e.target.closest("[data-follow-team]");
    const p = e.target.closest("[data-pick]");
    const d = e.target.closest("[data-day]");
    const j = e.target.closest("[data-jump]");
    if (f) {
      const k = f.dataset.followTeam;
      if (follows.has(k)) follows.delete(k); else follows.add(k);
      saveFollows();
      redraw('[data-follow-team="' + cssEsc(k) + '"]');
    } else if (p) {
      const id = p.dataset.pick, k = p.dataset.team;
      if (picks[id] === k) delete picks[id]; else picks[id] = k;
      savePicks();
      redraw('[data-pick="' + cssEsc(id) + '"][data-team="' + cssEsc(k) + '"]');
    } else if (d) {
      day = d.dataset.day;
      redraw('[data-day="' + cssEsc(day) + '"]');
      const nav = host.querySelector(".wf-days");
      if (nav && nav.getBoundingClientRect().top < 0) nav.scrollIntoView({ block: "start" });
    } else if (j) {
      const m = matchesOf(event()).find((x) => x.id === j.dataset.jump);
      if (!m) return;
      day = dayKey(m);
      draw();
      const el = document.getElementById("wf-" + m.id);
      if (el) { el.scrollIntoView({ block: "center" }); el.setAttribute("tabindex", "-1"); el.focus({ preventScroll: true }); }
    }
  }
  const cssEsc = (s) => (window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, "\\$&"));
  /* Redraw and put keyboard focus back on the control that was pressed. */
  function redraw(sel) {
    draw();
    const el = sel && host.querySelector(sel);
    if (el) el.focus({ preventScroll: true });
  }

  function mount(el) {
    host = el;
    if (!event()) {
      host.innerHTML = P.note ? P.note("info", "The World Finals are not in the schedule", "<p>The Upcoming tab has everything that is.</p>")
        : "<p>The World Finals are not in the schedule.</p>";
      return;
    }
    host.addEventListener("click", onClick);
    draw();
    loadModel(draw);
    if (!timer) timer = setInterval(() => { if (host && !host.closest("[hidden]")) tick(); }, 1000);
  }

  /* The tab leads the Matches page from two weeks before the first day
     until every series is played. */
  function isDefault(now) {
    const ev = event();
    if (!ev || !ev.window || !ev.window[0]) return false;
    now = now == null ? Date.now() : now;
    const list = matchesOf(ev);
    if (list.length && list.every(isDone)) return false;
    const first = dateOfKey(ev.window[0]).getTime();
    const last = dateOfKey(ev.window[1] || ev.window[0]).getTime() + 2 * 864e5;
    return now >= first - 14 * 864e5 && now <= last;
  }
  const isOver = () => { const l = matchesOf(event()); return !l.length || l.every(isDone); };

  P.matchday = { event: event, isDefault: isDefault, isOver: isOver, mount: mount };
})();
