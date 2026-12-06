/* =====================================================================
   OWCS Comp Tracker — app/tierstats.js
   The maths behind tiers.html: team power ratings, the value of a win,
   and S–D hero / comp tiers, map by map, for any as-of date and range.

   Input is window.OWCS_SHEET_TIERS (pipeline/external_sheet/tiers.py):
   spreadsheet series with ESTIMATED dates, bracket rounds, map winners
   and order-weighted hero listings; and its `weights` block, a copy of
   config/tier_weights.json, where every constant below is explained.

     importance(map) = event weight x bracket weight
     power(team)     = Elo (seeded by region tier, moved by every map,
                       k x importance) + standings bonus (map-win share
                       in the team's current regional stage)
     expected(map)   = Elo expectation from both teams' power at the
                       moment the map was played (only results BEFORE it)
     value           = importance x (result - expected)

   Ratings always replay the whole history up to the as-of date, whatever
   the range or region filter, so a team's strength never depends on
   which slice is on screen. The range and region only choose which maps
   feed the hero and comp tables.

   Pure functions over plain objects: runs in the browser
   (window.OWCS.tierStats) and in Node for tests (module.exports).
   ===================================================================== */
(function (root) {
  "use strict";

  const HOME = ["na", "emea", "korea", "japan", "china", "pacific"];

  /* ---------------------------------------------------------- regions
     A region is where a TEAM is from, never where a match is played. A
     map belongs to "Korea" when a Korean team played it, wherever it was
     (a league week, the Asia championship, a world LAN), and only the
     Korean side's line-up counts toward Korea's heroes and comps
     (sideIn). A team's home region comes from T.teams ({id: [name,
     region]}); a team with none recorded takes its match's league region.
     "none" is the region-less pre-season. app/timerange.js and
     app/mapreel.js keep the same rule for pages that do not load this file. */
  function homeOf(team, m, teams) {
    const r = ((teams || {})[team] || [])[1];
    if (r) return r;
    return m && HOME.indexOf(m.r) >= 0 ? m.r : null;
  }
  function inRegion(m, region, teams) {
    if (!region) return true;
    if (region === "none") return !m.r;
    if (HOME.indexOf(region) < 0) return m.r === region;
    return homeOf(m.a, m, teams) === region || homeOf(m.b, m, teams) === region;
  }
  /* Does this side's line-up count toward the region? */
  function sideIn(team, m, region, teams) {
    if (!region || HOME.indexOf(region) < 0) return true;
    return homeOf(team, m, teams) === region;
  }
  const DAY = 86400000;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /* ------------------------------------------------------ importance */
  function bracketWeight(format, W) {
    const f = String(format || "").toLowerCase();
    let w = W.bracketDefault != null ? W.bracketDefault : 1;
    for (const pair of W.bracketWeight || []) {
      if (f.indexOf(pair[0]) >= 0) { w = pair[1]; break; }
    }
    if (/^group [a-z]\b/.test(f)) w *= (W.groupPrefixFactor || 1);
    return w;
  }

  function eventWeight(match, W) {
    const ev = W.eventWeight || {};
    if (ev[match.ev] != null) return ev[match.ev];
    if (ev[match.s] != null) return ev[match.s];
    return 1;
  }

  function importance(match, W) {
    return eventWeight(match, W) * bracketWeight(match.f, W);
  }

  /* importance() for a match of this dataset, worked out once: every
     sweep and every aggregate asks for it again, map after map, and it is
     a lower-casing, a scan of the bracket table and a regex each time. */
  function importanceOf(T, mi, m, W) {
    let c = T._imp;
    if (!c || c.W !== W) {
      c = { W: W, v: new Map() };
      Object.defineProperty(T, "_imp", { value: c, enumerable: false, configurable: true, writable: true });
    }
    let v = c.v.get(mi);
    if (v === undefined) { v = importance(m, W); c.v.set(mi, v); }
    return v;
  }

  /* --------------------------------------------------------- dates */
  const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);

  /* Maps in the order they were played: estimated date, then the sheet's
     own series order (already chronological within a stage), then map
     number. Cached on the dataset. */
  function ordered(T) {
    if (T._ordered) return T._ordered;
    const ms = T.matches || [];
    const list = (T.maps || []).filter((mp) => ms[mp.m] && ms[mp.m].d);
    list.sort((a, b) => {
      const da = ms[a.m].d, db = ms[b.m].d;
      return da < db ? -1 : da > db ? 1 : (a.m - b.m) || ((a.o || 0) - (b.o || 0));
    });
    Object.defineProperty(T, "_ordered", { value: list, enumerable: false });
    return list;
  }

  /* ---------------------------------------------------- power ratings */
  /* Replays every map up to `asOf`. Returns the per-map expectation (from
     ratings BEFORE that map), the end-of-day power table and, when `from`
     is given, each team's rank at the start of the range. */
  function sweep(T, asOf, from) {
    const W = T.weights || {};
    const teams = T.teams || {};
    const RT = W.regionTier || {};
    const K = (W.elo || {}).k || 32;
    const SCALE = (W.elo || {}).scale || 400;
    const ST = W.standings || {};
    const elo = new Map();
    const stand = new Map();
    const rec = new Map();
    const per = new Map();
    let before = null;

    const seed = (t) => {
      const r = (teams[t] || [])[1];
      return RT[r] != null ? RT[r] : (RT.default != null ? RT.default : 1500);
    };
    const E = (t) => { if (!elo.has(t)) elo.set(t, seed(t)); return elo.get(t); };
    const bonus = (t) => {
      const s = stand.get(t);
      if (!s) return 0;
      const pr = ST.priorMaps || 0;
      const n = s.w + s.l + pr;
      const pct = n ? (s.w + pr / 2) / n : 0.5;
      return (ST.blend || 0) * (ST.points || 0) * (pct - 0.5) * 2;
    };
    const power = (t) => E(t) + bonus(t);
    const table = () => {
      const rows = Array.from(rec.keys()).map((t) => ({
        team: t, power: power(t), elo: E(t), bonus: bonus(t), seed: seed(t),
        region: (teams[t] || [])[1] || null, w: rec.get(t).w, l: rec.get(t).l,
        last: rec.get(t).last, stage: stand.get(t) || null,
      }));
      rows.sort((a, b) => b.power - a.power || a.team.localeCompare(b.team));
      rows.forEach((r, i) => { r.rank = i + 1; });
      return rows;
    };

    for (const mp of ordered(T)) {
      const m = T.matches[mp.m];
      if (m.d > asOf) break;
      if (from && !before && m.d >= from) before = table();
      if (!m.a || !m.b) continue;
      const imp = importanceOf(T, mp.m, m, W);
      const pa = power(m.a), pb = power(m.b);
      const ea = 1 / (1 + Math.pow(10, (pb - pa) / SCALE));
      per.set(mp.id, { ea: ea, imp: imp, pa: pa, pb: pb });
      if (mp.w !== "a" && mp.w !== "b") continue;
      const ra = mp.w === "a" ? 1 : 0;
      const d = K * imp * (ra - ea);
      elo.set(m.a, E(m.a) + d);
      elo.set(m.b, E(m.b) - d);
      [[m.a, ra], [m.b, 1 - ra]].forEach((p) => {
        const r = rec.get(p[0]) || { w: 0, l: 0, last: null };
        if (p[1]) r.w += 1; else r.l += 1;
        r.last = m.d;
        rec.set(p[0], r);
        if (HOME.indexOf(m.r) >= 0) {
          const key = m.r + "/" + m.s;
          let s = stand.get(p[0]);
          if (!s || s.key !== key) { s = { key: key, w: 0, l: 0 }; stand.set(p[0], s); }
          if (p[1]) s.w += 1; else s.l += 1;
        }
      });
    }
    const now = table();
    const prevRank = new Map((before || now).map((r) => [r.team, r.rank]));
    now.forEach((r) => { r.prevRank = before ? (prevRank.get(r.team) || null) : r.rank; });
    return { per: per, table: now, rankOf: new Map(now.map((r) => [r.team, r])) };
  }

  /* ------------------------------------------------------- filtering */
  function inScope(m, f) {
    if (!m.d || m.d > f.asOf) return false;
    if (f.from && m.d < f.from) return false;
    if (f.region && !inRegion(m, f.region, f.teams)) return false;
    if (f.team && m.a !== f.team && m.b !== f.team) return false;
    return true;
  }

  /* ------------------------------------------------------ aggregation */
  const compKey = (heroes) => heroes.slice().sort().join("+");

  function newAcc(id) {
    return { id: id, picks: 0, apps: 0, n: 0, w: 0, val: 0, imp: 0, best: null, worst: null,
      teams: new Map(), wins: 0, losses: 0, last: null };
  }

  function addResult(acc, x, res, e, imp, ctx) {
    acc.n += x;
    acc.w += x * res;
    const v = x * imp * (res - e);
    acc.val += v;
    acc.imp += x * imp;
    if (res) acc.wins += x; else acc.losses += x;
    if (res && (!acc.best || v > acc.best.v)) acc.best = Object.assign({ v: v }, ctx);
    if (!res && (!acc.worst || v < acc.worst.v)) acc.worst = Object.assign({ v: v }, ctx);
  }

  /* Every map in scope feeds its own bucket and the all-maps bucket "*". */
  function aggregate(T, f, per) {
    const buckets = new Map();
    const bucket = (k, mode) => {
      if (!buckets.has(k)) {
        buckets.set(k, { map: k, mode: mode, maps: 0, teamMaps: 0, decided: 0, banned: 0,
          heroes: new Map(), comps: new Map(), bans: new Map(), banBy: new Map(), banPairs: new Map(),
          heroComps: new Map(), wins: [], from: null, to: null });
      }
      return buckets.get(k);
    };
    const SIDES = ["a", "b"];
    const W = T.weights || {};
    for (const mp of T.maps || []) {
      const m = (T.matches || [])[mp.m];
      if (!m || !inScope(m, f)) continue;
      if (f.maps && !f.maps.has(mp.map)) continue;
      const r = per.get(mp.id);
      /* Everything below that does not depend on the bucket is worked out
         once per map, not once per bucket: the map's own bucket and "*"
         read the same bans, the same comp key and the same context. `ctx`
         is only ever copied (Object.assign), never kept, so sharing it
         between the two buckets is safe. */
      const banned = new Set((mp.a.bn || []).concat(mp.b.bn || []));
      const pairKey = banned.size === 2 ? Array.from(banned).sort().join("|") : null;
      const sideInfo = SIDES.map((side) => {
        const sd = mp[side];
        if (!sd) return null;
        const team = side === "a" ? m.a : m.b;
        const opp = side === "a" ? m.b : m.a;
        const res = mp.w ? (mp.w === side ? 1 : 0) : null;
        const e = r ? (side === "a" ? r.ea : 1 - r.ea) : null;
        const imp = r ? r.imp : importanceOf(T, mp.m, m, W);
        return {
          side: side, sd: sd, team: team, opp: opp, res: res, e: e, imp: imp,
          ctx: { mapId: mp.id, map: mp.map, match: mp.m, team: team, opp: opp, e: e, imp: imp, d: m.d },
          k: sd.c && sd.c.length ? compKey(sd.c) : null,
        };
      });
      for (let ki = 0; ki < 2; ki++) {
        const key = ki ? "*" : mp.map;
        const B = bucket(key, key === "*" ? null : mp.mode);
        B.maps += 1;
        if (mp.w) B.decided += 1;
        B.from = !B.from || m.d < B.from ? m.d : B.from;
        B.to = !B.to || m.d > B.to ? m.d : B.to;
        banned.forEach((h) => B.bans.set(h, (B.bans.get(h) || 0) + 1));
        if (banned.size) B.banned += 1;
        if (pairKey !== null) B.banPairs.set(pairKey, (B.banPairs.get(pairKey) || 0) + 1);
        sideInfo.forEach((si) => {
          if (!si) return;
          if (!sideIn(si.team, m, f.region, f.teams)) return;
          const side = si.side, sd = si.sd, team = si.team, res = si.res, e = si.e, imp = si.imp, ctx = si.ctx;
          /* this side's own ban: how did the team that took it off the board do? */
          (sd.bn || []).forEach((h) => {
            let acc = B.banBy.get(h);
            if (!acc) { acc = newAcc(h); B.banBy.set(h, acc); }
            acc.picks += 1;
            acc.apps += 1;
            acc.teams.set(team, (acc.teams.get(team) || 0) + 1);
            if (!acc.last || m.d > acc.last) acc.last = m.d;
            if (res != null && e != null) addResult(acc, 1, res, e, imp, ctx);
          });
          if (!(sd.h || []).length) return;
          B.teamMaps += 1;
          sd.h.forEach((pair) => {
            const h = pair[0], x = pair[1];
            let acc = B.heroes.get(h);
            if (!acc) { acc = newAcc(h); B.heroes.set(h, acc); }
            acc.picks += x;
            acc.apps += 1;
            acc.teams.set(team, (acc.teams.get(team) || 0) + x);
            if (res != null && e != null) addResult(acc, x, res, e, imp, ctx);
          });
          if (si.k !== null) {
            const k = si.k;
            let acc = B.comps.get(k);
            if (!acc) { acc = newAcc(k); acc.heroes = sd.c.slice(); acc.swaps = new Map(); acc.regions = new Map(); B.comps.set(k, acc); }
            acc.picks += 1;
            acc.apps += 1;
            acc.teams.set(team, (acc.teams.get(team) || 0) + 1);
            acc.regions.set(m.r || "?", (acc.regions.get(m.r || "?") || 0) + 1);
            if (!acc.last || m.d > acc.last) acc.last = m.d;
            /* heroes the line-up swapped to (listed 2nd/3rd), weighted */
            sd.h.forEach((pair) => {
              if (sd.c.indexOf(pair[0]) < 0) acc.swaps.set(pair[0], (acc.swaps.get(pair[0]) || 0) + pair[1]);
            });
            if (res != null && e != null) addResult(acc, 1, res, e, imp, ctx);
            if (res === 1 && e != null && key === "*") {
              B.wins.push(Object.assign({ v: imp * (1 - e), heroes: sd.c.slice(), oppComp: (mp[side === "a" ? "b" : "a"] || {}).c || null }, ctx));
            }
            sd.c.forEach((h) => {
              let hc = B.heroComps.get(h);
              if (!hc) { hc = new Map(); B.heroComps.set(h, hc); }
              hc.set(k, (hc.get(k) || 0) + 1);
            });
          }
        });
      }
    }
    return buckets;
  }

  /* ------------------------------------------------------------ tiers */
  function finishRow(acc, B, W) {
    const shrink = W.shrink != null ? W.shrink : 6;
    return {
      id: acc.id, heroes: acc.heroes || null,
      picks: acc.picks, apps: acc.apps,
      pickShare: B.teamMaps ? acc.picks / B.teamMaps : 0,
      decided: acc.n,
      rawWin: acc.n ? acc.w / acc.n : null,
      value: acc.val,
      adjWin: 0.5 + acc.val / ((acc.imp || 0) + shrink),
      importance: acc.imp,
      best: acc.best, worst: acc.worst,
      banShare: B.maps ? (B.bans.get(acc.id) || 0) / B.maps : 0,
      teams: Array.from(acc.teams.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
      wins: acc.wins, losses: acc.losses, last: acc.last,
      swaps: acc.swaps ? Array.from(acc.swaps.entries()).sort((a, b) => b[1] - a[1]).slice(0, 4) : [],
      regions: acc.regions ? Array.from(acc.regions.entries()).sort((a, b) => b[1] - a[1]) : [],
    };
  }

  /* ------------------------------------------------------------- bans */
  /* One row per banned hero. `rate` = share of maps where either team
     banned it (a hero is never banned by both). `after*` = how the team
     that banned it did on that map, weighed like every other result. */
  function banRows(B, W, roles) {
    return Array.from(B.banBy.values()).map((acc) => {
      const row = finishRow(acc, B, W);
      return { id: acc.id, role: (roles && roles[acc.id]) || "", n: acc.apps,
        rate: B.maps ? (B.bans.get(acc.id) || 0) / B.maps : 0,
        afterWin: row.rawWin, afterAdj: row.adjWin, value: row.value, decided: row.decided,
        teams: row.teams, last: acc.last };
    }).sort((a, b) => b.n - a.n || a.id.localeCompare(b.id));
  }

  /* The usual ban in each role on this map, and how bans split by role.
     Teams never ban the same hero and almost never the same role, so a
     map's bans read naturally as "the tank ban / the damage ban / the
     support ban". */
  function banProfile(B, W, roles) {
    const rows = banRows(B, W, roles);
    const total = rows.reduce((s, r) => s + r.n, 0);
    const byRole = {};
    rows.forEach((r) => {
      const k = r.role || "Other";
      if (!byRole[k]) byRole[k] = { role: k, n: 0, top: [] };
      byRole[k].n += r.n;
      if (byRole[k].top.length < 3) byRole[k].top.push(r);
    });
    Object.values(byRole).forEach((x) => { x.share = total ? x.n / total : 0; });
    const pairs = Array.from(B.banPairs.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 5).map((p) => ({ heroes: p[0].split("|"), n: p[1], rate: B.maps ? p[1] / B.maps : 0 }));
    return { maps: B.maps, banned: B.banned, total: total, rows: rows, byRole: byRole, pairs: pairs };
  }

  /* The wins worth remembering: biggest importance x (1 - expected). */
  function highlights(B, limit) {
    const seen = new Set();
    return B.wins.slice().sort((a, b) => b.v - a.v || String(a.mapId).localeCompare(String(b.mapId)))
      .filter((w) => (seen.has(w.mapId) ? false : (seen.add(w.mapId), true))).slice(0, limit || 10);
  }

  function grade(rows, W, minPicks, opts) {
    const pw = (W.pick || {}).weight != null ? W.pick.weight : 0.5;
    const ww = (W.win || {}).weight != null ? W.win.weight : 0.5;
    const span = (W.win || {}).span || 0.10;
    /* Pick floor: teams pick what is good, so pick rate alone can carry a
       row up to floor x 100 (0.70: the top of A) however its maps went.
       Winning on top of a big pick rate is what makes S. */
    const pf = (W.pick || {}).floor || 0;
    const bands = (W.tiers || []).slice().sort((a, b) => b.min - a.min);
    const eligible = rows.filter((r) => r.picks >= minPicks);
    const maxPick = eligible.reduce((m, r) => Math.max(m, r.pickShare), 0) || 1;
    rows.forEach((r) => {
      const winPart = (clamp((r.adjWin - 0.5) / span, -1, 1) + 1) / 2;
      r.winPart = winPart;
      const pickPart = Math.sqrt(Math.min(1, r.pickShare / maxPick));
      r.score = 100 * Math.max(pw * pickPart + ww * winPart, pf * pickPart);
      r.lowSample = r.picks < minPicks;
      r.tier = r.lowSample ? null : ((bands.find((b) => r.score >= b.min) || bands[bands.length - 1] || {}).id || null);
      r.topPick = false;
    });
    /* The most-picked row is always S, and S's #1 (owner, 2026-12-06):
       heroTiers grades each role on its own, so this is the most-picked
       hero of each role. Ties go to the higher score. Every other row
       keeps the tier its score gives it. */
    if (opts && opts.topPickS && bands.length) {
      const top = eligible.reduce((b, r) => (!b || r.pickShare > b.pickShare ||
        (r.pickShare === b.pickShare && r.score > b.score) ? r : b), null);
      if (top && top.pickShare > 0) { top.tier = bands[0].id; top.topPick = true; }
    }
    rows.sort((a, b) => (b.lowSample ? -1 : 0) - (a.lowSample ? -1 : 0) || b.score - a.score || a.id.localeCompare(b.id));
    return rows;
  }

  /* Order INSIDE a tier. The score decides which tier a row lands in;
     inside it, how often it is picked counts far more than how it wins
     (order.pickWeight, 0.8 unless set): the most-played S-tier hero is
     #1, and a rare pick with a hot win rate sits below the staples.
       pick part = pick share / highest pick share among the graded rows
       order     = 100 x (pickWeight x pick part + (1 - pickWeight) x win part)
     Heroes are compared across roles, so the pick part is against the
     most-picked hero of any role, the same number the cards show. */
  function standing(rows, W) {
    const opw = ((W && W.order) || {}).pickWeight != null ? W.order.pickWeight : 0.8;
    const max = rows.reduce((m, r) => (r.lowSample ? m : Math.max(m, r.pickShare)), 0) || 1;
    rows.forEach((r) => {
      r.order = 100 * (opw * Math.min(1, r.pickShare / max) + (1 - opw) * (r.winPart || 0));
    });
    return rows;
  }
  const TIER_RANK = { S: 0, A: 1, B: 2, C: 3, D: 4 };
  /* Sort comparator: best tier first, then the order above. */
  function byStanding(a, b) {
    const ta = TIER_RANK[a.tier] != null ? TIER_RANK[a.tier] : 9;
    const tb = TIER_RANK[b.tier] != null ? TIER_RANK[b.tier] : 9;
    /* Inside S, each role's most-picked hero comes first (grade()). */
    return ta - tb || (b.topPick ? 1 : 0) - (a.topPick ? 1 : 0) || (b.order || 0) - (a.order || 0) || (b.score || 0) - (a.score || 0) || String(a.id).localeCompare(String(b.id));
  }

  /* Hero rows for one bucket, graded within each role. */
  function heroTiers(B, W, roles) {
    const byRole = new Map();
    B.heroes.forEach((acc) => {
      const row = finishRow(acc, B, W);
      row.role = (roles && roles[acc.id]) || "";
      const hc = B.heroComps.get(acc.id);
      row.comps = hc ? Array.from(hc.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3)
        .map((p) => ({ key: p[0], heroes: (B.comps.get(p[0]) || {}).heroes || p[0].split("+"), n: p[1] })) : [];
      if (!byRole.has(row.role)) byRole.set(row.role, []);
      byRole.get(row.role).push(row);
    });
    const out = [];
    byRole.forEach((rows) => { grade(rows, W, Math.max(W.minPicks != null ? W.minPicks : 1.5, (W.minPickShare || 0) * B.teamMaps), { topPickS: true }).forEach((r) => out.push(r)); });
    return standing(out, W);
  }

  function compTiers(B, W) {
    const rows = Array.from(B.comps.values()).map((acc) => finishRow(acc, B, W));
    return standing(grade(rows, W, W.compMinMaps != null ? W.compMinMaps : 2), W);
  }

  /* "Recent", for the home page: the shortest of `windows` (days) that
     holds at least `minMaps` maps up to the as-of date, else the whole
     season. Returns { days | null, result, prev } where `prev` is the
     window of equal length just before it (for rising / falling). */
  function recent(T, roles, opts) {
    opts = opts || {};
    const wins = opts.windows || [14, 30, 60, 120];
    const minMaps = opts.minMaps || 40;
    /* A region that has not played lately is "recent" up to its own
       latest map, not up to the season's. */
    let asOf = opts.asOf || null;
    if (!asOf && opts.region) {
      (T.matches || []).forEach((m) => {
        if (m.d && inRegion(m, opts.region, T.teams) &&
          (!asOf || m.d > asOf)) asOf = m.d;
      });
    }
    let days = null, cur = null;
    for (const d of wins) {
      const r = compute(T, roles, { asOf: asOf, days: d, region: opts.region });
      const B = r.bucket("*");
      if (B && B.maps >= minMaps) { days = d; cur = r; break; }
    }
    if (!cur) cur = compute(T, roles, { asOf: asOf, region: opts.region });
    const prev = days ? compute(T, roles, { asOf: addDays(cur.from, -1), days: days, region: opts.region }) : null;
    return { days: days, result: cur, prev: prev };
  }

  /* ------------------------------------------------------------ cache
     sweep() and aggregate() are pure functions of the dataset and the
     window, and every page asks for the same few windows over and over: the
     home page computes the current window, the one before it and a 90-day
     fallback on every render, and flipping the time range back and forth
     recomputes windows it has already seen. Results are kept per dataset
     (like `ordered`, the dataset is treated as immutable once loaded), a
     handful at a time, and nothing a caller can reach is shared mutably:
     compute() still builds a fresh result object, `maps` array and tier
     rows on every call. */
  const CACHE_MAX = 24;
  function memo(T, name, key, make) {
    let c = T[name];
    if (!c) { c = new Map(); Object.defineProperty(T, name, { value: c, enumerable: false }); }
    if (c.has(key)) { const v = c.get(key); c.delete(key); c.set(key, v); return v; }
    const v = make();
    c.set(key, v);
    if (c.size > CACHE_MAX) c.delete(c.keys().next().value);
    return v;
  }

  /* ----------------------------------------------------------- driver */
  /* opts: { asOf, from | days, region, team }  roles: {heroId: role} */
  function compute(T, roles, opts) {
    opts = opts || {};
    const W = T.weights || {};
    const maxDate = (T.dates || {}).max || "9999-12-31";
    const asOf = opts.asOf && opts.asOf < maxDate ? opts.asOf : maxDate;
    const from = opts.from || (opts.days ? addDays(asOf, -(Number(opts.days) - 1)) : null);
    const sk = asOf + "|" + (from || "");
    const R = memo(T, "_sweeps", sk, () => sweep(T, asOf, from));
    const f = { asOf: asOf, from: from, region: opts.region || null, team: opts.team || null, teams: T.teams || {} };
    const fk = sk + "|" + (f.region || "") + "|" + (f.team || "");
    const buckets = memo(T, "_aggs", fk, () => aggregate(T, f, R.per));
    /* A key may name several maps at once ("busan,ilios"): their maps
       pooled into one bucket, worked out on demand. */
    const get = (key) => {
      if (!key || key === "*" || String(key).indexOf(",") < 0) return buckets.get(key || "*") || null;
      const ids = String(key).split(",").filter((k) => buckets.has(k)).sort();
      if (!ids.length) return null;
      if (ids.length === 1) return buckets.get(ids[0]);
      const sub = memo(T, "_aggs", fk + "|maps:" + ids.join(","), () =>
        aggregate(T, Object.assign({}, f, { maps: new Set(ids) }), R.per));
      const B = sub.get("*");
      if (B) {
        B.map = ids.join(",");
        const modes = new Set(ids.map((k) => buckets.get(k).mode));
        B.mode = modes.size === 1 ? Array.from(modes)[0] : null;
      }
      return B || null;
    };
    return {
      asOf: asOf, from: from, region: f.region,
      power: R.table, rankOf: R.rankOf, per: R.per,
      maps: Array.from(buckets.values()).filter((b) => b.map !== "*")
        .sort((a, b) => b.maps - a.maps || a.map.localeCompare(b.map)),
      bucket: get,
      heroTiers: (key) => { const B = get(key); return B ? heroTiers(B, W, roles) : []; },
      compTiers: (key) => { const B = get(key); return B ? compTiers(B, W) : []; },
      bans: (key) => { const B = get(key); return B ? banRows(B, W, roles) : []; },
      banProfile: (key) => { const B = get(key); return B ? banProfile(B, W, roles) : null; },
      highlights: (n) => { const B = buckets.get("*"); return B ? highlights(B, n) : []; },
    };
  }

  const api = {
    HOME: HOME, bracketWeight: bracketWeight, eventWeight: eventWeight, importance: importance,
    addDays: addDays, ordered: ordered, sweep: sweep, inRegion: inRegion, sideIn: sideIn, homeOf: homeOf, inScope: inScope, aggregate: aggregate,
    heroTiers: heroTiers, compTiers: compTiers, grade: grade, standing: standing, byStanding: byStanding, compute: compute,
    banRows: banRows, banProfile: banProfile, highlights: highlights, recent: recent,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) { root.OWCS = root.OWCS || {}; root.OWCS.tierStats = api; }
})(typeof window !== "undefined" ? window : null);
