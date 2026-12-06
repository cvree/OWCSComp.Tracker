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

   The fun layer, all of it the viewer's own:
     * OWCS TV (app/owcstv.js): the channel live, or an off-air screen
       with the next series and its countdown;
     * pick'em: a right call scores 100 minus the chance the model gave
       the team picked (rounded to 5, at least 10), so an upset pays more.
       The chance is kept from the moment of the pick;
     * call the bracket: a pick carries its winner (and loser) into the
       series it feeds, along the schedule's winTo / loseTo, so the
       viewer can call every series down to the champion;
     * bursts on a pick, and one toast only when it means something: a
       call that came true, or the stream going live off screen.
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
  const ODDS_KEY = "owcs.picks.odds";
  const SEEN_KEY = "owcs.picks.seen";
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (e) { return d; } };
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window */ } };
  const follows = new Set(load(FOLLOW_KEY, []));
  const picks = load(PICK_KEY, {});
  const saveFollows = () => keep(FOLLOW_KEY, Array.from(follows));
  const odds = load(ODDS_KEY, {});
  const seen = load(SEEN_KEY, {});
  const savePicks = () => { keep(PICK_KEY, picks); keep(ODDS_KEY, odds); };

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
  /* A team's badge opens its roster for this event (app/rosterview.js). */
  const rosterBtn = (t, html) => (t && t.id && P.rosterView ? P.rosterView.button(t.id, EVENT_ID, html, t.name) : html);
  const rankChip = (t) => {
    const r = rankOf(t);
    if (!r) return model ? '<span class="wf-rk wf-rk--none">Not rated yet</span>' : "";
    return '<span class="wf-rk" title="Power rank">#' + r.rank + "</span>";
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
    return "";
  };
  const roundOf = (m) => (m.round && m.round !== "Results" && m.round !== "Match" ? m.round : "");
  const boText = (m) => (m.bestOf ? "Best of " + m.bestOf : "Format TBA");


  /* ---------------------------------------------------------- results */
  const winKeyOf = (m) => {
    if (!isDone(m)) return null;
    const [a, b] = sides(m);
    if (m.winner === "A" || m.winner === "a") return a && a.key;
    if (m.winner === "B" || m.winner === "b") return b && b.key;
    if (a && m.winner === a.id) return a.key;
    if (b && m.winner === b.id) return b.key;
    return null;
  };

  /* ---------------------------------------------------------- bracket
     Each series' two sides as the viewer's own bracket has them: the
     schedule's team where it names one, otherwise the winner (or loser)
     of the unplayed series that feeds the slot, as the viewer called it.
     Only a round the event holds once (Upper Final, Grand Final…) can be
     followed this way; a slot fed by a round of four series stays open. */
  let BR = new Map();
  function buildBracket(list) {
    const out = new Map();
    const count = new Map();
    list.forEach((m) => { if (m.round) count.set(m.round, (count.get(m.round) || 0) + 1); });
    const resolve = (m) => {
      if (out.has(m.id)) return out.get(m.id);
      const r = { sides: sides(m), pred: [false, false], from: [null, null], feeds: [] };
      out.set(m.id, r);
      if (isDone(m) || (r.sides[0] && r.sides[1]) || count.get(m.round) !== 1) return r;
      const feeders = list.filter((f) => f !== m && !isDone(f) && (f.winTo === m.round || f.loseTo === m.round)).sort(byTime);
      const empty = [0, 1].filter((i) => !r.sides[i]);
      if (feeders.length !== empty.length) return r;
      feeders.forEach((f, n) => {
        const i = empty[n];
        const fr = resolve(f);
        const win = f.winTo === m.round;
        r.from[i] = (win ? "Winner, " : "Loser, ") + (f.round || "previous series");
        r.feeds.push(f.id);
        const pk = picks[f.id];
        const chosen = fr.sides.find((x) => x && x.key === pk);
        if (!chosen) return;
        const s = win ? chosen : fr.sides.find((x) => x && x.key !== pk) || null;
        if (s) { r.sides[i] = s; r.pred[i] = true; }
      });
      return r;
    };
    list.slice().sort(byTime).forEach(resolve);
    return out;
  }
  const sidesNow = (m) => (BR.get(m.id) || { sides: sides(m) }).sides;

  /* --------------------------------------------------------- pick'em */
  function chanceOf(a, b, bestOf) {
    if (!model || !a || !b || !a.id || !b.id) return null;
    const p = model.pMap(a.id, b.id);
    if (p == null) return null;
    return bestOf ? model.series(p, bestOf) : p;
  }
  /* The chance the model gives the team picked in m, or null. */
  const pickChance = (m, key) => {
    const [a, b] = sidesNow(m);
    const p = chanceOf(a, b, m.bestOf);
    if (p == null || !a || !b) return null;
    return key === a.key ? p : key === b.key ? 1 - p : null;
  };
  const worth = (p) => (p == null ? 50 : Math.max(10, Math.min(100, Math.round((100 * (1 - p)) / 5) * 5)));
  const worthOf = (m, key) => worth(odds[m.id] != null && picks[m.id] === key ? odds[m.id] : pickChance(m, key));
  /* Pick'em ranks, Bronze to Champion like the game's own ladder. */
  const TITLES = [[0, "Bronze"], [50, "Silver"], [120, "Gold"], [200, "Platinum"], [300, "Diamond"],
    [420, "Master"], [560, "Grandmaster"], [720, "Champion"]];
  function tally(list) {
    let pts = 0, right = 0, wrong = 0, streak = 0, best = 0;
    list.filter((m) => isDone(m) && picks[m.id]).sort(byTime).forEach((m) => {
      const w = winKeyOf(m);
      if (!w) return;
      if (picks[m.id] === w) { right += 1; pts += worthOf(m, w); streak += 1; best = Math.max(best, streak); }
      else { wrong += 1; streak = 0; }
    });
    const open = list.filter((m) => !isDone(m));
    const called = open.filter((m) => sidesNow(m).some((s) => s && s.key === picks[m.id])).length;
    let ti = 0;
    TITLES.forEach((t, i) => { if (pts >= t[0]) ti = i; });
    return { pts: pts, right: right, wrong: wrong, streak: streak, best: best, open: open.length, called: called,
      title: TITLES[ti][1], next: TITLES[ti + 1] || null, floor: TITLES[ti][0] };
  }
  const grandFinal = (list) => list.find((m) => m.winTo === "Champion") || null;

  /* --------------------------------------------------------------- fx
     Bursts in the team's colour on a pick, confetti on a call that came
     true. Nothing moves under prefers-reduced-motion or Save-Data. */
  const reduced = () => !!(window.OWCSMotion && window.OWCSMotion.reduced) ||
    (() => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } })();
  const GOLD = "#f1c75b";
  function burst(r, colors, n, spread) {
    if (reduced() || !r || !document.body) return;
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const layer = document.createElement("div");
    layer.className = "wf-fxl";
    layer.setAttribute("aria-hidden", "true");
    let html = "";
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, d = spread * (0.35 + Math.random() * 0.65);
      html += '<i class="' + (i % 3 ? "" : "is-dot") + '" style="left:' + x.toFixed(0) + "px;top:" + y.toFixed(0) + "px;--dx:" +
        (Math.cos(ang) * d).toFixed(0) + "px;--dy:" + (Math.sin(ang) * d * 0.8 + spread * 0.35).toFixed(0) + "px;--r:" +
        (Math.random() * 720 - 360).toFixed(0) + "deg;--c:" + colors[i % colors.length] + ";animation-delay:" + (Math.random() * 80).toFixed(0) + 'ms"></i>';
    }
    layer.innerHTML = html;
    (dlg && dlg.open ? dlg : document.body).appendChild(layer);
    setTimeout(() => layer.remove(), 1500);
  }
  const confetti = (colors) => burst({ left: innerWidth / 2, top: innerHeight * 0.32, width: 0, height: 0 }, colors.concat([GOLD, "#e8eaee"]), 80,
    Math.min(innerWidth * 0.48, 460));
  let toastTimer = null, toastRun = null;
  function toast(html, action) {
    const t = host && host.querySelector(".wf-toast");
    if (!t) return;
    t.innerHTML = '<span class="wf-toast__msg">' + html + "</span>" +
      (action ? '<button type="button" class="btn btn--sm btn--primary" data-toast>' + esc(action.label) + "</button>" : "") +
      '<button type="button" class="wf-toast__x" data-toast-x aria-label="Dismiss">×</button>';
    toastRun = action ? action.run : null;
    t.hidden = false;
    t.classList.remove("is-in");
    void t.offsetWidth;
    t.classList.add("is-in");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 6000);
  }
  function hideToast() {
    const t = host && host.querySelector(".wf-toast");
    if (!t) return;
    t.classList.remove("is-in");
    setTimeout(() => { if (!t.classList.contains("is-in")) t.hidden = true; }, 260);
  }
  /* Count a number up to its new value. */
  const shown = {};
  function countTo(el, key, to) {
    const from = shown[key] == null ? to : shown[key];
    shown[key] = to;
    if (!el) return;
    if (from === to || reduced()) { el.textContent = to; return; }
    const t0 = performance.now(), dur = 900;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    el.closest(".wf-pe") && el.closest(".wf-pe").classList.add("is-bump");
  }

  /* ------------------------------------------------------------ picks */
  function pickBtn(m, t, mine, opt) {
    const p = pickChance(m, t.key);
    const on = mine === t.key;
    const pts = on ? worthOf(m, t.key) : worth(p);
    const upset = p != null && p < 0.5;
    return '<button type="button" class="wf-pick' + (mine && !on ? " is-dim" : "") + (opt && opt.pred ? " is-pred" : "") +
      '" aria-pressed="' + on + '" data-pick="' + esc(m.id) + '" data-team="' + esc(t.key) + '"' +
      (colorOf(t) ? ' style="--tc:' + colorOf(t) + '"' : "") + ">" + badge(t, "sm") +
      '<span class="wf-pick__n">' + esc(t.name) + (opt && opt.pred ? '<small>your call</small>' : "") + "</span>" +
      '<span class="wf-pts' + (upset ? " is-upset" : "") + '" title="' + (upset ? "Upset: " : "") + pts + ' points if right">+' + pts + "</span></button>";
  }
  function pickControl(m, big) {
    if (isDone(m)) return resultLine(m);
    const [a, b] = sidesNow(m);
    if (!a || !b) return '<p class="wf-who__wait"><button type="button" class="btn btn--sm btn--ghost" data-goto="bracket">Call it in your bracket</button></p>';
    const mine = picks[m.id];
    const pr = BR.get(m.id) || { pred: [false, false] };
    return '<div class="wf-who"><div class="wf-who__row" role="group" aria-label="Who wins? ' + esc(a.name + " or " + b.name) + '">' +
      '<span class="wf-who__q">' + (big ? "Who wins? Make your call" : "Who wins?") + "</span>" +
      pickBtn(m, a, mine, { pred: pr.pred[0] }) + pickBtn(m, b, mine, { pred: pr.pred[1] }) + "</div></div>";
  }
  function resultLine(m) {
    const [a, b] = sides(m);
    const winKey = winKeyOf(m);
    const w = winKey ? (a && a.key === winKey ? a : b) : null;
    const hi = Math.max(m.scoreA || 0, m.scoreB || 0), lo = Math.min(m.scoreA || 0, m.scoreB || 0);
    const score = m.scoreA != null && m.scoreB != null ? hi + "–" + lo : "";
    const mine = picks[m.id];
    const call = mine && winKey ? (mine === winKey ? '<span class="wf-call is-right">Called it +' + worthOf(m, winKey) + "</span>"
      : '<span class="wf-call is-wrong">Missed</span>') : "";
    return '<p class="wf-result">' + (w ? "<b>" + esc(w.name) + "</b> won" + (score ? " " + score : "") : "Result pending") + " " + call + "</p>";
  }

  /* ------------------------------------------------------------- draw */
  let host = null;
  let day = null;
  let timer = null;
  let just = null;          // the control just pressed: it pops once
  let celebrated = false;

  function nextMatch(list, now) {
    // The most live series: of those on now, the one that started last.
    const live = list.filter((m) => isLive(m, now)).sort(byTime).pop();
    if (live) return live;
    return list.filter((m) => !isDone(m) && startOf(m) != null && startOf(m) > now).sort(byTime)[0] || null;
  }

  function followBar(list) {
    const seen2 = new Map();
    list.forEach((m) => sides(m).forEach((t) => { if (t && !seen2.has(t.key)) seen2.set(t.key, t); }));
    const teams = Array.from(seen2.values()).sort((x, y) => {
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
    if (!nx) return '<p class="wf-mine">No series left for your teams.</p>';
    const t = startOf(nx);
    return '<p class="wf-mine"><b>Your next series</b> <span>' + sides(nx).map((s) => esc(s ? s.name : "TBD")).join(" vs ") + "</span>" +
      '<span class="dim">' + (t != null ? esc((F_WD ? F_WD.format(new Date(t)) : "") + " " + fTime(t)) : "Date TBA") + "</span>" +
      '<button type="button" class="btn btn--sm btn--ghost" data-jump="' + esc(nx.id) + '">Show it</button></p>';
  }

  /* The match stage: the featured series around OWCS TV. Its parts
     are drawn into the persistent .wf-hero box so the player is never
     torn down: the header (with the viewer's rank in its top-right
     corner), each team beside the TV, the odds and the call under it,
     and the viewer's pick'em along the bottom. */
  function stageParts(m, now, list) {
    const me = meStrip(list);
    const rank = rankBadge(list);
    if (!m) {
      return { id: "", cls: "", style: "", logoA: "", logoB: "", a: "", b: "", ft: "", me: me,
        hd: '<div class="wf-hero__tag"><span class="wf-pill">World Finals</span><span id="wf-hero-h">Every series with a time has been played</span></div>' + rank };
    }
    const [a, b] = sides(m);
    const c = chance(m);
    const live = isLive(m, now);
    const t = startOf(m);
    const fav = c ? (c.p >= 0.5 ? "a" : "b") : null;
    const mine = picks[m.id];
    const plate = (s2, which) => {
      if (!s2) return '<div class="wf-side wf-side--' + which + '">' + badge(null, "xl") + '<div><p class="wf-side__nm wf-side__nm--tbd">To be decided</p></div></div>';
      const r = rankOf(s2);
      return '<div class="wf-side wf-side--' + which + (mine === s2.key ? " is-mine" : "") + '">' + rosterBtn(s2, badge(s2, "xl")) + "<div>" +
        '<p class="wf-side__nm">' + esc(s2.name) + "</p>" +
        '<p class="wf-side__meta">' + (r ? '<span class="wf-bigrk">#' + r.rank + "<small>power rank</small></span>" : model ? '<span class="wf-rk wf-rk--none">Not rated yet</span>' : "") + "</p>" +
        ((fav === which || mine === s2.key) ? '<p class="wf-side__meta">' + (fav === which ? '<span class="wf-fav">Favoured</span>' : "") +
          (mine === s2.key ? '<span class="wf-mypick">Your pick</span>' : "") + "</p>" : "") +
        (formRow(s2) ? '<p class="wf-side__meta">' + formRow(s2) + "</p>" : "") +
        (regionOf(s2) ? '<p class="wf-side__meta dim small">' + esc(regionOf(s2)) + "</p>" : "") + "</div></div>";
    };
    const ra = rankOf(a), rb = rankOf(b);
    const pa = c ? Math.round(c.p * 100) : 0;
    const odds2 = c ? '<div class="wf-odds"><div class="wf-odds__lab"><div>' + pa + "%<small>" + esc(a.name) + " win chance" +
      (c.perMap ? " per map" : "") + "</small></div><div>" + (100 - pa) + "%<small>" + esc(b.name) + " win chance" +
      (c.perMap ? " per map" : "") + '</small></div></div><div class="wf-tug' + (mine ? " is-picked" : "") + '" role="img" aria-label="' +
      esc(a.name + " " + pa + "%, " + b.name + " " + (100 - pa) + "%") + '"><i class="wf-tug__a" style="width:' +
      (c.p * 100).toFixed(1) + '%"></i><i class="wf-tug__b"></i>' +
      (mine && a && b && (mine === a.key || mine === b.key) ? '<span class="wf-tug__me wf-tug__me--' + (mine === a.key ? "a" : "b") + '" aria-hidden="true">You</span>' : "") +
      "</div></div>"
      : a && b ? '<p class="wf-odds__none small dim">' + (modelState === "loading" || modelState === "idle" ? "Working out the odds…" : "No odds yet") + "</p>" : "";
    const style = [colorOf(a) ? "--ca:" + colorOf(a) + ";--ta:" + colorOf(a) : "",
      colorOf(b) ? "--cb:" + colorOf(b) + ";--tb:" + colorOf(b) : ""].filter(Boolean).join(";");
    return {
      id: m.id, cls: live ? "is-live" : "", style: style, logoA: logoOf(a) || "", logoB: logoOf(b) || "",
      hd: '<div class="wf-hero__tag"><span class="wf-pill' + (live ? " is-live" : "") + '"><i aria-hidden="true"></i>' + (live ? "Live now" : "Next up") + "</span>" +
        '<span id="wf-hero-h">World Finals' + (roundOf(m) ? " · " + esc(roundOf(m)) : "") + (event().location ? " · " + esc(event().location) : "") + "</span>" +
        '<span class="wf-hero__when">' + (t != null ? esc((F_DAY ? F_DAY.format(new Date(t)) : "") + " · " + fTime(t) + " " + tz(t)) : "Time TBA") +
        (m.bestOf ? " · " + esc(boText(m)) : "") + "</span></div>" + rank,
      a: plate(a, "a"), b: plate(b, "b"),
      ft: odds2 +
        '<dl class="wf-facts"><div><dt>Format</dt><dd>' + esc(boText(m)) + (m.bestOf ? "<small>first to " + Math.ceil(m.bestOf / 2) + " maps</small>" : "") + "</dd></div>" +
        "<div><dt>Power rank gap</dt><dd>" + (ra && rb ? (Math.abs(ra.rank - rb.rank) === 1 ? "1 place" : Math.abs(ra.rank - rb.rank) + " places") : "—") + "</dd></div>" +
        (routeText(m) ? '<div class="wf-facts__route"><dt>Next for each</dt><dd>' + routeText(m) + "</dd></div>" : "") + "</dl>" +
        '<div class="wf-hero__cta">' + pickControl(m, true) + '<span class="wf-grow"></span>' +
        (m.wiki ? '<a class="btn btn--ghost" href="' + esc(m.wiki) + '" rel="noopener">Bracket on Liquipedia</a>' : "") + "</div>",
      me: me,
    };
  }

  function card(m, now) {
    const [a, b] = sides(m);
    const c = chance(m);
    const t = startOf(m);
    const mine = [a, b].some((s) => s && follows.has(s.key));
    const done = isDone(m);
    const wk = winKeyOf(m);
    const pr = BR.get(m.id) || { sides: [a, b], pred: [false, false], from: [null, null] };
    const tm = (s, i, right, p) => {
      const pred = !s && pr.pred[i] ? pr.sides[i] : null;
      if (s) {
        return '<div class="wf-tm' + (right ? " wf-tm--r" : "") + (wk ? (wk === s.key ? " is-won" : " is-lost") : "") + '">' + rosterBtn(s, badge(s)) +
          '<div class="wf-tm__n"><span class="wf-tm__name">' + esc(s.name) + "</span>" +
          '<span class="wf-tm__meta">' + rankChip(s) + (p != null && !done ? "<span>" + Math.round(p * 100) + "% to win" + (c.perMap ? " a map" : "") + "</span>" : "") + "</span></div></div>";
      }
      return '<div class="wf-tm wf-tm--tbd' + (right ? " wf-tm--r" : "") + '">' + badge(null) + '<div class="wf-tm__n"><span class="wf-tm__name">To be decided</span>' +
        (pred ? '<span class="wf-tm__meta"><span class="wf-tm__pred">Your call: ' + esc(pred.name) + "</span></span>"
          : pr.from[i] ? '<span class="wf-tm__meta">' + esc(pr.from[i]) + "</span>" : "") + "</div></div>";
    };
    const mid = done && m.scoreA != null && m.scoreB != null
      ? '<span class="wf-m__x wf-m__score" aria-label="' + m.scoreA + " to " + m.scoreB + '"><b' + (m.scoreA > m.scoreB ? ' class="is-hi"' : "") + ">" + m.scoreA +
        "</b>–<b" + (m.scoreB > m.scoreA ? ' class="is-hi"' : "") + ">" + m.scoreB + "</b></span>"
      : '<span class="wf-m__x" aria-hidden="true">VS</span>';
    return '<article class="wf-m' + (mine ? " is-mine" : "") + (isLive(m, now) ? " is-live" : "") + (done ? " is-done" : "") + '" id="wf-' + esc(m.id) + '" data-match="' + esc(m.id) + '">' +
      (mine ? '<span class="wf-m__flag">Your team</span>' : "") +
      '<div class="wf-m__t">' + (t != null ? "<b>" + esc(fTime(t)) + "</b><small>" + esc(tz(t)) + "</small>" : "<b>TBA</b>") +
      "<small>" + esc(m.bestOf ? "Bo" + m.bestOf : "Format TBA") + "</small>" + (roundOf(m) ? '<small class="wf-m__round">' + esc(roundOf(m)) + "</small>" : "") + (isLive(m, now) ? '<span class="wf-pill is-live"><i aria-hidden="true"></i>Live</span>' : "") + "</div>" +
      '<div class="wf-m__pair">' + tm(a, 0, false, c ? c.p : null) + mid + tm(b, 1, true, c ? 1 - c.p : null) + "</div>" +
      '<div class="wf-m__side">' + pickControl(m, false) + (routeText(m) ? '<p class="wf-m__route small">' + routeText(m) + "</p>" : "") + "</div></article>";
  }

  /* The viewer's bracket: every unplayed series, in columns by how many
     unplayed series come before it, then the champion. */
  function bracket(list) {
    const left = list.filter((m) => !isDone(m)).sort(byTime);
    if (!left.length) return "";
    const depth = new Map();
    const dOf = (m) => {
      if (depth.has(m.id)) return depth.get(m.id);
      depth.set(m.id, 0);
      const r = BR.get(m.id);
      const feeds = r ? r.feeds.map((id) => left.find((x) => x.id === id)).filter(Boolean) : [];
      const d = feeds.length ? 1 + Math.max.apply(null, feeds.map(dOf)) : 0;
      depth.set(m.id, d);
      return d;
    };
    left.forEach(dOf);
    const cols = [];
    left.forEach((m) => { const d = depth.get(m.id); (cols[d] = cols[d] || []).push(m); });
    const node = (m) => {
      const r = BR.get(m.id) || { sides: sides(m), pred: [false, false], from: [null, null] };
      const mine = picks[m.id];
      const both = r.sides[0] && r.sides[1];
      const t = startOf(m);
      const slot = (s, i) => {
        if (!s) return '<div class="wf-bslot is-open"><span class="wf-lg wf-lg--sm wf-lg--tbd" aria-hidden="true"><b>?</b></span><span>' + esc(r.from[i] || "To be decided") + "</span></div>";
        if (!both) return '<div class="wf-bslot is-wait">' + badge(s, "sm") + "<span>" + esc(s.name) + "</span></div>";
        return pickBtn(m, s, mine, { pred: r.pred[i] }).replace('class="wf-pick', 'class="wf-pick wf-bslot');
      };
      return '<div class="wf-bn' + (mine && both && r.sides.some((s) => s.key === mine) ? " is-called" : "") + (m.winTo === "Champion" ? " is-gf" : "") +
        '" id="wf-bn-' + esc(m.id) + '" role="group" aria-label="' + esc((roundOf(m) || "Series") + ": who wins?") + '">' +
        '<p class="wf-bn__h"><b>' + esc(roundOf(m) || "Series") + "</b><span>" + (t != null ? esc((F_WD ? F_WD.format(new Date(t)) : "") + " " + fTime(t)) : "TBA") +
        (m.bestOf ? " · Bo" + m.bestOf : "") + "</span></p>" + slot(r.sides[0], 0) + slot(r.sides[1], 1) + "</div>";
    };
    const gf = grandFinal(list);
    const champKey = gf && picks[gf.id];
    const champ = gf && (BR.get(gf.id) || { sides: [] }).sides.find((s) => s && s.key === champKey);
    const trophy = '<svg class="wf-cup" viewBox="0 0 48 48" aria-hidden="true"><path d="M14 6h20v10a10 10 0 0 1-20 0V6Z" fill="currentColor"/>' +
      '<path d="M14 9H7v4a8 8 0 0 0 8 8M34 9h7v4a8 8 0 0 1-8 8" fill="none" stroke="currentColor" stroke-width="3"/>' +
      '<path d="M21 26h6v7h-6zM15 36h18v6H15z" fill="currentColor"/></svg>';
    const champCol = '<div class="wf-bcol wf-bcol--champ"><div class="wf-champ' + (champ ? " is-set" : "") + '"' + (champ && colorOf(champ) ? ' style="--tc:' + colorOf(champ) + '"' : "") + ">" +
      (champ ? badge(champ, "xl") : trophy) + '<p class="wf-champ__k">' + (champ ? "Your champion" : "Champion") + "</p>" +
      '<p class="wf-champ__n">' + (champ ? esc(champ.name) : "?") + "</p></div></div>";
    const T2 = tally(list);
    return '<section class="wf-bk" id="wf-bracket" aria-labelledby="wf-bk-h"><div class="wf-bk__hd"><h3 id="wf-bk-h">Call the bracket</h3>' +
      '<span class="wf-bk__n"><b>' + T2.called + "</b>/" + T2.open + "</span>" + '<span class="wf-grow"></span>' +
      (Object.keys(picks).some((id) => list.some((m) => m.id === id)) ? '<button type="button" class="btn btn--sm btn--ghost" data-share>Share my picks</button>' : "") + "</div>" +
      '<div class="wf-bk__row">' + cols.map((c) => '<div class="wf-bcol">' + c.map(node).join("") + "</div>").join('<span class="wf-bk__arrow" aria-hidden="true"></span>') +
      '<span class="wf-bk__arrow" aria-hidden="true"></span>' + champCol + "</div></section>";
  }

  /* The viewer's rank, in the stage's top-right corner. */
  const RANK_ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2 28 8v9c0 6.5-5 11.3-12 13-7-1.7-12-6.5-12-13V8Z" fill="currentColor" opacity=".22"/>' +
    '<path d="M16 2 28 8v9c0 6.5-5 11.3-12 13-7-1.7-12-6.5-12-13V8Z" fill="none" stroke="currentColor" stroke-width="2"/>' +
    '<path d="m16 9 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7Z" fill="currentColor"/></svg>';
  function rankBadge(list) {
    const T2 = tally(list);
    return '<div class="wf-myrank" data-rank="' + esc(T2.title.toLowerCase()) + '" title="Your pick\u2019em rank">' +
      '<span class="wf-myrank__ic">' + RANK_ICON + "</span>" +
      '<span class="wf-myrank__t"><small>Your rank</small><b>' + esc(T2.title) + "</b></span></div>";
  }
  /* The viewer's pick'em, along the bottom of the stage. */
  function meStrip(list) {
    const T2 = tally(list);
    const span = T2.next ? T2.next[0] - T2.floor : 1;
    const prog = T2.next ? Math.max(4, Math.min(100, ((T2.pts - T2.floor) / span) * 100)) : 100;
    const gf = grandFinal(list);
    const champKey = gf && picks[gf.id];
    const champ = gf && (BR.get(gf.id) || { sides: [] }).sides.find((s2) => s2 && s2.key === champKey);
    return '<section class="wf-pe" aria-labelledby="wf-pe-h" data-rank="' + esc(T2.title.toLowerCase()) + '">' +
      '<div class="wf-pe__score"><p class="wf-pe__k" id="wf-pe-h">Your pick\u2019em</p>' +
      '<p class="wf-pe__pts"><b id="wf-pts">' + (shown.pts == null ? T2.pts : shown.pts) + "</b><span>pts</span></p></div>" +
      '<div class="wf-pe__climb"><p class="wf-pe__title"><span class="wf-rank">' + esc(T2.title) + "</span>" +
      (T2.next ? '<span class="dim">' + (T2.next[0] - T2.pts) + " to " + esc(T2.next[1]) + "</span>" : "") + "</p>" +
      '<div class="wf-pe__bar" aria-hidden="true"><i style="width:' + prog.toFixed(0) + '%"></i></div></div>' +
      '<dl class="wf-pe__stats"><div><dt>Right</dt><dd class="is-right">' + T2.right + "</dd></div><div><dt>Missed</dt><dd>" + T2.wrong +
      "</dd></div><div><dt>Streak</dt><dd" + (T2.streak >= 2 ? ' class="is-hot"' : "") + ">" + T2.streak + "</dd></div></dl>" +
      (T2.open ? '<button type="button" class="wf-pe__go" data-goto="bracket"><span><b>' + T2.called + "</b> of " + T2.open + " called</span>" +
        '<span class="wf-pe__ring" style="--p:' + (T2.open ? (T2.called / T2.open) * 100 : 0).toFixed(0) + '"></span></button>' : "") +
      (gf && !isDone(gf) ? '<button type="button" class="wf-pe-champ' + (champ ? " is-set" : "") + '" data-goto="bracket"' +
        (champ && colorOf(champ) ? ' style="--tc:' + colorOf(champ) + '"' : "") + ">" + (champ ? badge(champ, "sm") : '<span class="wf-lg wf-lg--sm wf-lg--tbd" aria-hidden="true"><b>?</b></span>') +
        '<span><small>Your champion</small><b>' + (champ ? esc(champ.name) : "Pick the Grand Final") + "</b></span></button>" : "") +
      "</section>";
  }

  /* The bracket dialog: every open series, click a winner in each, down
     to the champion. Opened from "Your champion" and "N of M called". */
  let dlg = null, dlgFrom = null;
  function ensureDialog() {
    if (dlg) return dlg;
    dlg = document.createElement("dialog");
    dlg.className = "sv wf wf-bkdlg";
    dlg.setAttribute("aria-labelledby", "wf-bk-h");
    dlg.innerHTML = '<div class="sv__box wf-bkdlg__box" tabindex="-1"><button type="button" class="sv__x" data-bk-close aria-label="Close">' +
      '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' +
      '<div class="wf-bkdlg__body"></div></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg || e.target.closest("[data-bk-close]")) { closeBracket(); return; }
      onClick(e);
    });
    dlg.addEventListener("close", () => { if (dlgFrom && dlgFrom.isConnected) dlgFrom.focus({ preventScroll: true }); dlgFrom = null; });
    return dlg;
  }
  function fillBracket() {
    if (!dlg) return;
    const list = matchesOf(event());
    dlg.querySelector(".wf-bkdlg__body").innerHTML = bracket(list) ||
      '<section class="wf-bk"><div class="wf-bk__hd"><h3 id="wf-bk-h">Call the bracket</h3></div><p class="dim">Every series has been played.</p></section>';
  }
  function openBracket(from, focusId) {
    ensureDialog();
    dlgFrom = from || null;
    fillBracket();
    if (!dlg.open) dlg.showModal();
    const target = (focusId && document.getElementById(focusId)) || dlg.querySelector(".wf-bn:not(.is-called)") || dlg.querySelector(".wf-bn");
    const first = target && target.querySelector("button");
    if (target) {
      target.scrollIntoView({ block: "nearest", inline: "center" });
      target.classList.remove("is-flash"); void target.offsetWidth; target.classList.add("is-flash");
    }
    if (first) first.focus({ preventScroll: true }); else dlg.querySelector(".sv__box").focus();
  }
  function closeBracket() { if (dlg && dlg.open) dlg.close(); }

  /* The off-air screen: the next series, its countdown, a calendar file. */
  function offAir(st) {
    const list = matchesOf(event());
    const now = Date.now();
    const nx = nextMatch(list, now);
    const tv = P.owcsTV;
    const ch = tv ? tv.channel() : "ow_esports";
    const tw = "https://www.twitch.tv/" + encodeURIComponent(ch);
    const live = nx && isLive(nx, now);
    const [a, b] = nx ? sides(nx) : [null, null];
    const k = st === "loading" ? "Tuning in" : live ? "On now" : "Off air";
    const acts = nx && !live && startOf(nx) != null ? '<button type="button" class="btn btn--ghost" data-ics="' + esc(nx.id) + '">Add to calendar</button>' : "";
    /* The timer is always there, and it is the play button (owner, 2026-12-06). */
    const play = '<svg class="wf-air__play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
    const clock = (txt) => (st === "loading" ? '<p class="wf-air__clock" id="wf-tvclock">' + esc(txt) + "</p>"
      : '<button type="button" class="wf-air__clock" id="wf-tvclock-btn" data-tv="start" aria-label="Play the stream">' + play +
        '<span id="wf-tvclock">' + esc(txt) + "</span></button>");
    const style = [colorOf(a) ? "--ca:" + colorOf(a) : "", colorOf(b) ? "--cb:" + colorOf(b) : ""].filter(Boolean).join(";");
    return '<div class="wf-air"' + (style ? ' style="' + style + '"' : "") + '><div class="wf-air__scan" aria-hidden="true"></div>' +
      '<p class="wf-air__k"><span class="wf-air__dot' + (st === "loading" ? " is-tuning" : "") + '" aria-hidden="true"></span>' + k + "</p>" +
      (nx ? '<div class="wf-air__m">' + badge(a, "lg") + '<span class="wf-air__vs">VS</span>' + badge(b, "lg") + "</div>" +
        '<p class="wf-air__t">' + esc([a ? a.name : "TBD", b ? b.name : "TBD"].join(" vs ")) + "</p>" +
        '<p class="wf-air__r">' + esc(["World Finals", roundOf(nx)].filter(Boolean).join(" · ")) + "</p>" +
        clock(clockText(nx, now))
        : '<p class="wf-air__t">That\u2019s a wrap</p>' + clock("twitch.tv/" + ch)) +
      (acts ? '<div class="wf-air__acts">' + acts + "</div>" : "") + "</div>";
  }
  const clockText = (m, now) => (isLive(m, now) ? "On now" : countdown(m, now));
  /* The timer on the TV's bar, under the player too. */
  function barClock() {
    const now = Date.now();
    const nx = nextMatch(matchesOf(event()), now);
    return nx ? clockText(nx, now) : "";
  }
  function countdown(m, now) {
    const t = startOf(m);
    if (t == null) return "Time TBA";
    let s = Math.max(0, Math.floor((t - now) / 1000));
    const d = Math.floor(s / 86400); s %= 86400;
    const hms = pad(Math.floor(s / 3600)) + ":" + pad(Math.floor((s % 3600) / 60)) + ":" + pad(s % 60);
    return (d ? d + "d " : "") + hms;
  }

  function draw() {
    if (!host) return;
    const ev = event();
    const list = matchesOf(ev);
    const now = Date.now();
    BR = buildBracket(list);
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
    const T2 = tally(list);
    const st = stageParts(nx, now, list);
    const hero = host.querySelector(".wf-hero");
    hero.dataset.heroMatch = st.id;
    hero.className = "wf-hero wf-stage is-theater" + (st.cls ? " " + st.cls : "") + (st.id ? "" : " is-none");
    hero.setAttribute("style", st.style);
    if (st.logoA) hero.dataset.logoA = st.logoA; else delete hero.dataset.logoA;
    if (st.logoB) hero.dataset.logoB = st.logoB; else delete hero.dataset.logoB;
    hero.querySelector(".wf-hero__hd").innerHTML = st.hd;
    hero.querySelector(".wf-hero__a").innerHTML = st.a;
    hero.querySelector(".wf-hero__b").innerHTML = st.b;
    hero.querySelector(".wf-hero__ft").innerHTML = st.ft;
    hero.querySelector(".wf-hero__me").innerHTML = st.me;
    countTo(host.querySelector("#wf-pts"), "pts", T2.pts);
    if (dlg && dlg.open) fillBracket();
    host.querySelector(".wf-dyn").innerHTML =
      followBar(list) + mineStrip(list, now) +
      '<nav class="wf-days" aria-label="World Finals days">' + keys.map(dayBtn).join("") + "</nav>" +
      '<div class="wf-dayhead"><h3>' + esc(title) + '</h3><p class="small dim">Your picks: <b class="wf-count">' + made + "</b> of " + open.length + " open series</p></div>" +
      '<div class="wf-list">' + groups.get(day).map((m) => card(m, now)).join("") + "</div>";
    if (P.owcsTV) P.owcsTV.paint();
    if (just) {
      const el = q(just);
      if (el) el.classList.add("is-just");
      just = null;
    }
    tick();
    celebrate(list);
  }

  /* A call that came true since the last visit: one toast, and confetti
     when any was right. Shown once per series. */
  function celebrate(list) {
    if (celebrated) return;
    const fresh = list.filter((m) => isDone(m) && picks[m.id] && winKeyOf(m) && !seen[m.id]);
    if (!fresh.length) return;
    celebrated = true;
    fresh.forEach((m) => { seen[m.id] = 1; });
    keep(SEEN_KEY, seen);
    const right = fresh.filter((m) => picks[m.id] === winKeyOf(m));
    if (!right.length) return;
    const pts = right.reduce((n, m) => n + worthOf(m, winKeyOf(m)), 0);
    const first = right[0];
    const w = sides(first).find((s) => s && s.key === winKeyOf(first));
    setTimeout(() => {
      toast("<b>" + (right.length === 1 ? "You called it" : "You called " + right.length) + "</b> " +
        (right.length === 1 && w ? esc(w.name) + " won · " : "") + '<span class="wf-pts">+' + pts + "</span>");
      confetti(right.map((m) => colorOf(sides(m).find((s) => s && s.key === winKeyOf(m)))).filter(Boolean));
    }, 700);
  }

  function tick() {
    if (!host) return;
    const list = matchesOf(event());
    const now = Date.now();
    const nx = nextMatch(list, now);
    /* The featured series changed (one went live, or ended): put the new
       one up at once, and the Live pills on the cards with it. */
    const shownHero = host.querySelector(".wf-hero");
    if (shownHero && (shownHero.dataset.heroMatch || "") !== (nx ? nx.id : "")) { draw(); return; }
    const tvc = host.querySelector("#wf-tvclock");
    if (tvc && nx) tvc.textContent = clockText(nx, now);
    const bc = host.querySelector("[data-tv-clock]");
    if (bc) bc.textContent = nx ? clockText(nx, now) : "";
    if (!nx || startOf(nx) == null) return;
    const s = Math.max(0, Math.floor((startOf(nx) - now) / 1000));
    if (shownHero) shownHero.classList.toggle("is-soon", s > 0 && s < 15 * 60);
  }

  /* -------------------------------------------------------- actions */
  function pick(id, k, btn) {
    const m = matchesOf(event()).find((x) => x.id === id);
    if (!m) return;
    if (picks[id] === k) { delete picks[id]; delete odds[id]; }
    else {
      picks[id] = k;
      const p = pickChance(m, k);
      if (p != null) odds[id] = p; else delete odds[id];
      const t = sidesNow(m).find((s) => s && s.key === k);
      if (btn) {
        const r = btn.getBoundingClientRect();
        const isChamp = m.winTo === "Champion";
        burst(r, [colorOf(t) || "#e8eaee", isChamp ? GOLD : "#e8eaee"], isChamp ? 40 : 18, isChamp ? 160 : 70);
      }
    }
    /* A changed call can knock a later one out of the bracket: drop any
       call for a series whose two sides no longer include it. */
    let pruned = true;
    while (pruned) {
      pruned = false;
      BR = buildBracket(matchesOf(event()));
      matchesOf(event()).forEach((x) => {
        if (isDone(x) || !picks[x.id]) return;
        const sd = sidesNow(x);
        if (sd[0] && sd[1] && !sd.some((s) => s.key === picks[x.id])) { delete picks[x.id]; delete odds[x.id]; pruned = true; }
      });
    }
    savePicks();
  }

  function icsFile(m) {
    const t = startOf(m);
    if (t == null) return;
    const [a, b] = sides(m);
    const st = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const escI = (s) => String(s).replace(/[\;,]/g, "\\$&").replace(/\n/g, "\\n");
    const url = ((m.streams || [])[0] || {}).url || "https://www.twitch.tv/ow_esports";
    const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//OWCS Comp Tracker//World Finals//EN", "BEGIN:VEVENT",
      "UID:" + m.id + "@owcs-comp-tracker", "DTSTAMP:" + st(Date.now()), "DTSTART:" + st(t), "DTEND:" + st(t + lengthMs(m)),
      "SUMMARY:" + escI((a ? a.name : "TBD") + " vs " + (b ? b.name : "TBD") + " · OWCS World Finals" + (roundOf(m) ? " " + roundOf(m) : "")),
      "URL:" + url, "DESCRIPTION:" + escI(url), "BEGIN:VALARM", "TRIGGER:-PT15M", "ACTION:DISPLAY", "DESCRIPTION:Starting soon", "END:VALARM",
      "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([body], { type: "text/calendar" }));
    link.download = "owcs-" + (roundOf(m) || "series").toLowerCase().replace(/[^a-z0-9]+/g, "-") + ".ics";
    document.body.appendChild(link);
    link.click();
    setTimeout(() => { URL.revokeObjectURL(link.href); link.remove(); }, 1000);
  }

  function share(btn) {
    const list = matchesOf(event()).slice().sort(byTime);
    BR = buildBracket(list);
    const lines = list.filter((m) => picks[m.id]).map((m) => {
      const s = sidesNow(m).concat(sides(m)).find((x) => x && x.key === picks[m.id]);
      if (!s) return null;
      const w = winKeyOf(m);
      return (roundOf(m) || "Series") + ": " + s.name + (m.winTo === "Champion" ? " 🏆" : "") + (w ? (w === s.key ? " ✓" : " ✗") : "");
    }).filter(Boolean);
    const T2 = tally(list);
    const url = location.origin + location.pathname + "?view=finals";
    const text = "My OWCS World Finals calls" + (T2.right + T2.wrong ? " (" + T2.pts + " pts, " + T2.title + ")" : "") + "\n" + lines.join("\n");
    const done = (ok) => {
      if (!btn) return;
      btn.textContent = ok ? "Copied" : "Could not copy";
      setTimeout(() => { if (btn.isConnected) btn.textContent = "Share my picks"; }, 1800);
    };
    if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) {
      navigator.share({ title: "My World Finals calls", text: text, url: url }).catch(() => {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text + "\n" + url).then(() => done(true), () => done(false));
    } else done(false);
  }

  function onClick(e) {
    const f = e.target.closest("[data-follow-team]");
    const p = e.target.closest("[data-pick]");
    const d = e.target.closest("[data-day]");
    const j = e.target.closest("[data-jump]");
    const g = e.target.closest("[data-goto]");
    const ic = e.target.closest("[data-ics]");
    if (e.target.closest("[data-toast]")) { const run = toastRun; hideToast(); if (run) run(); return; }
    if (e.target.closest("[data-toast-x]")) { hideToast(); return; }
    if (e.target.closest("[data-share]")) { share(e.target.closest("[data-share]")); return; }
    if (ic) { const m = matchesOf(event()).find((x) => x.id === ic.dataset.ics); if (m) icsFile(m); return; }
    if (g) {
      openBracket(g, g.dataset.goto === "bracket" ? null : g.dataset.goto);
      return;
    }
    if (f) {
      const k = f.dataset.followTeam;
      if (follows.has(k)) follows.delete(k); else follows.add(k);
      saveFollows();
      just = '[data-follow-team="' + cssEsc(k) + '"]';
      redraw(just);
    } else if (p) {
      const id = p.dataset.pick, k = p.dataset.team;
      const inBracket = !!p.closest(".wf-bk");
      pick(id, k, p);
      just = (inBracket ? ".wf-bk " : "") + '[data-pick="' + cssEsc(id) + '"][data-team="' + cssEsc(k) + '"]';
      redraw(just);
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
    const el = sel && q(sel);
    if (el) el.focus({ preventScroll: true });
  }
  /* A control lives on the page or, while it is open, in the bracket
     dialog: look there first. */
  const q = (sel) => (dlg && dlg.open && dlg.querySelector(sel)) || host.querySelector(sel);

  /* The Twitch channel of the series on now or next, from the schedule. */
  function channelOf() {
    const list = matchesOf(event());
    const nx = nextMatch(list, Date.now()) || list.slice().sort(byTime).reverse()[0];
    const tw = nx && (nx.streams || []).map((s) => (/twitch\.tv\/([A-Za-z0-9_]+)/.exec(s.url || "") || [])[1]).filter(Boolean)[0];
    return tw || "ow_esports";
  }

  function mount(el) {
    host = el;
    if (!event()) {
      host.innerHTML = P.note ? P.note("info", "The World Finals are not in the schedule", "<p>The Upcoming tab has everything that is.</p>")
        : "<p>The World Finals are not in the schedule.</p>";
      return;
    }
    host.innerHTML = '<div class="wf"><h2 class="visually-hidden">World Finals</h2>' +
      '<section class="wf-hero wf-stage" aria-labelledby="wf-hero-h"><div class="wf-hero__hd"></div>' +
      '<div class="wf-hero__row"><div class="wf-hero__a"></div><div class="wf-tv"></div><div class="wf-hero__b"></div></div>' +
      '<div class="wf-hero__ft"></div><div class="wf-hero__me"></div></section>' +
      '<div class="wf-dyn"></div><div class="wf-toast" role="status" aria-live="polite" hidden></div></div>';
    host.addEventListener("click", onClick);
    if (P.owcsTV) {
      P.owcsTV.mount(host.querySelector(".wf-tv"), {
        channel: channelOf,
        offAir: offAir,
        clock: barClock,
        onLive: () => {
          const tv = host.querySelector(".wf-tv");
          const r = tv && tv.getBoundingClientRect();
          if (r && (r.bottom < 0 || r.top > innerHeight)) {
            toast("<b>Live now</b> on " + esc(P.owcsTV.channel()), { label: "Watch", run: () => tv.scrollIntoView({ block: "start" }) });
          }
        },
      });
    } else host.querySelector(".wf-tv").remove();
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
