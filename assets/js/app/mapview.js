/* =====================================================================
   OWCS Comp Tracker — app/mapview.js
   One map, whole, in a dialog over the page that opened it: every comp
   run on it, the hero tiers by role, the bans, and every game played on
   it in the window, each opening its series (app/seriesview.js).

     P.mapView.open(mapKey, { res, label, from })

   `res` is a tierstats compute() result (the page's current window and
   region), `label` names that window, `from` is the element clicked
   (focus returns to it on close). The page never navigates: the open
   map lives in the URL hash (#map=<key>) so Back closes it.
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  const T = window.OWCS_SHEET_TIERS;
  const S = P && P.tierStats;
  const U = P && P.tierUI;
  if (!P || !T || !S || !U) return;
  const esc = P.esc;
  const pct = U.pct;
  const HASH = "#map=";
  const COMPS_SHOWN = 8;
  const GAMES_SHOWN = 12;

  let dlg = null, box = null, from = null, openKey = null, ctx = null, source = null;

  /* ------------------------------------------------------------- data */
  function games(res, key) {
    const f = { asOf: res.asOf, from: res.from, region: res.region, team: null, teams: T.teams || {} };
    return (T.maps || []).filter((mp) => {
      if (mp.map !== key) return false;
      const m = T.matches[mp.m];
      return m && S.inScope(m, f);
    }).sort((x, y) => {
      const a = T.matches[x.m], b = T.matches[y.m];
      return String(b.d).localeCompare(String(a.d)) || (y.m - x.m) || ((y.o || 0) - (x.o || 0));
    });
  }

  /* ---------------------------------------------------------- drawing */
  const tier = (t) => t ? '<span class="mv-tier" data-tier="' + esc(t) + '">' + esc(t) + "</span>"
    : '<span class="mv-tier mv-tier--none" title="Too few maps to grade">–</span>';
  const name = (id) => U.teamName(id);
  const code = (id) => { const t = P.team && P.team(id); return (t && t.code) || (P.teamCode ? P.teamCode(name(id)) : name(id)); };

  function head(res, key, B, label) {
    const art = P.mapArt ? P.mapArt(key) : null;
    const where = [label, res.region ? (U.REGION_SHORT[res.region] || res.region) : ""].filter(Boolean).join(" · ");
    /* the close button rides a zero-height sticky bar, so it stays in reach while the dialog scrolls */
    return '<div class="mv__bar"><button type="button" class="sv__x mv__x" data-mv-close aria-label="Close">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' +
      '<header class="mv__head"' + (art ? ' style="background-image:url(\'' + esc(art) + '\')"' : "") + ">" +
      '<span class="hm-map__mode">' + (P.modeIcon ? P.modeIcon(B.mode, 18) : "") + esc(B.mode || "") + "</span>" +
      '<h2 class="mv__title" id="mv-title">' + esc(U.mapName(key)) + "</h2>" +
      '<p class="mv__sub">' + (where ? esc(where) + " · " : "") + "<b>" + B.maps + "</b> map" + (B.maps === 1 ? "" : "s") +
        (B.banned ? " · bans on <b>" + pct(B.banned / B.maps) + "</b>" : "") + "</p>" +
      "</header>";
  }

  function compsSection(res, key, all) {
    const rows = res.compTiers(key).slice().sort((a, b) => b.apps - a.apps || b.adjWin - a.adjWin || a.id.localeCompare(b.id));
    if (!rows.length) return section("Comps run here", '<p class="dim small">No full line-up recorded on this map in this window.</p>');
    const list = all ? rows : rows.slice(0, COMPS_SHOWN);
    const row = (c) => '<li class="mv-comp">' + tier(c.tier) +
      '<span class="mv-comp__faces">' + U.comp(c, { px: 40 }) + "</span>" +
      '<span class="mv-comp__rec"><b>' + c.apps + "×</b> " + Math.round(c.wins) + "–" + Math.round(c.losses) + "</span>" +
      '<span class="mv-comp__win" title="Win rate adjusted for opponent strength and stage">' + (c.decided ? pct(c.adjWin) : "—") + "</span>" +
      '<span class="mv-comp__teams small dim">' + c.teams.slice(0, 3).map((t) => esc(code(t[0]))).join(", ") + "</span></li>";
    return section("Comps run here", '<ol class="mv-comps">' + list.map(row).join("") + "</ol>" +
      (rows.length > COMPS_SHOWN ? '<button type="button" class="btn btn--ghost btn--sm mv-more" data-mv-more="comps">' +
        (all ? "Show the top " + COMPS_SHOWN + " only" : "Show all " + rows.length + " comps") + "</button>" : ""),
      rows.length + " comp" + (rows.length === 1 ? "" : "s"));
  }

  function heroesSection(res, key) {
    const rows = res.heroTiers(key);
    if (!rows.length) return "";
    const cols = U.ROLE_ORDER.map((role) => {
      const mine = rows.filter((r) => r.role === role);
      const graded = mine.filter((r) => r.tier).sort((a, b) => b.score - a.score);
      const rest = mine.length - graded.length;
      return '<div class="mv-role"><h4>' + esc(role) + "</h4>" +
        (graded.length ? '<ul class="mv-heroes">' + graded.slice(0, 8).map((r) => {
          const h = P.hero(r.id);
          return '<li class="mv-hero">' + tier(r.tier) + '<span class="mv-hero__face">' + P.heroFace(h, 32) + "</span>" +
            '<span class="mv-hero__name">' + esc(h.name) + "</span>" +
            '<span class="mv-hero__n" title="Share of line-ups that listed this hero · adjusted win">' + pct(r.pickShare) +
            ' <i>' + (r.decided ? pct(r.adjWin) : "—") + "</i></span></li>";
        }).join("") + "</ul>" : '<p class="dim small">Not enough picks to grade.</p>') +
        (rest ? '<p class="dim small mv-role__rest">+' + rest + " picked too rarely to grade</p>" : "") + "</div>";
    }).join("");
    return section("Heroes by role", '<div class="mv-roles">' + cols + "</div>", "pick share · adj. win");
  }

  function bansSection(res, key) {
    const bp = res.banProfile(key);
    if (!bp || !bp.rows.length) return "";
    const ban = (r) => '<li class="mv-ban">' + '<span class="hm-mban">' + P.heroFace(P.hero(r.id), 36) + "<b>" + pct(r.rate) + "</b></span>" +
      '<span class="mv-ban__name">' + esc(P.hero(r.id).name) + "</span>" +
      '<span class="small dim" title="How the team that banned it did on those maps">' +
        (r.decided ? "banner won " + pct(r.afterWin) : "") + "</span></li>";
    const cols = U.ROLE_ORDER.map((role) => {
      const x = bp.byRole[role];
      return '<div class="mv-role"><h4>' + esc(role) + (x ? ' <span class="dim">' + pct(x.share) + "</span>" : "") + "</h4>" +
        (x ? '<ul class="mv-bans">' + x.top.map(ban).join("") + "</ul>" : '<p class="dim small">No bans.</p>') + "</div>";
    }).join("");
    const pairs = bp.pairs.length ? '<p class="mv-pairs small"><span class="dim">Usual ban pairs:</span> ' + bp.pairs.slice(0, 3).map((p) =>
      '<span class="mv-pair">' + U.faces(U.byRole(p.heroes), 24) + " <b>" + pct(p.rate) + "</b></span>").join("") + "</p>" : "";
    return section("Bans", '<div class="mv-roles">' + cols + "</div>" + pairs, bp.banned + " of " + bp.maps + " maps had bans");
  }

  function gamesSection(list, all) {
    if (!list.length) return "";
    const shown = all ? list : list.slice(0, GAMES_SHOWN);
    const side = (mp, m, s) => {
      const sd = mp[s] || {};
      const won = mp.w === s;
      const bans = (sd.bn || []).map((h) => '<span class="sv-ban" title="' + esc(P.hero(h).name) + ' banned">' +
        P.heroFace(P.hero(h), 24) + "</span>").join("");
      return '<div class="sv-side"' + (won ? " data-won" : mp.w ? " data-lost" : "") + ">" +
        '<span class="sv-side__t" title="' + esc(name(m[s])) + '">' + esc(code(m[s])) + "</span>" +
        ((sd.c || []).length ? U.faces(U.byRole(sd.c), 30) : '<span class="dim sv-side__none">No line-up recorded</span>') +
        bans + "</div>";
    };
    const row = (mp) => {
      const m = T.matches[mp.m];
      const winner = mp.w ? name(m[mp.w]) : "";
      return '<li class="mv-game">' +
        '<div class="mv-game__top">' +
          '<span class="mv-game__who"><b>' + esc(name(m.a)) + '</b> <span class="dim">vs</span> <b>' + esc(name(m.b)) + "</b></span>" +
          '<span class="mv-game__ev small dim">' + esc([U.matchLabel(m), U.fmtDate(m.d)].filter(Boolean).join(" · ")) + "</span>" +
        "</div>" +
        side(mp, m, "a") + side(mp, m, "b") +
        '<div class="mv-game__foot small">' +
          (winner ? '<span><span class="dim">Won by</span> <b>' + esc(winner) + "</b></span>" : '<span class="dim">No result recorded</span>') +
          (P.seriesView ? '<button type="button" class="mv-game__open" data-mv-series="' + mp.m + '" data-focus="' + esc(mp.id) + '">' +
            "Whole series →</button>" : "") +
        "</div></li>";
    };
    return section("Every game on this map", '<ol class="mv-games">' + shown.map(row).join("") + "</ol>" +
      (list.length > GAMES_SHOWN ? '<button type="button" class="btn btn--ghost btn--sm mv-more" data-mv-more="games">' +
        (all ? "Show the latest " + GAMES_SHOWN + " only" : "Show all " + list.length + " games") + "</button>" : ""),
      "newest first");
  }

  function section(title, body, note) {
    return '<section class="mv-sec"><h3 class="mv-sec__h">' + esc(title) +
      (note ? ' <span class="mv-sec__note">' + esc(note) + "</span>" : "") + "</h3>" + body + "</section>";
  }

  function render() {
    const res = ctx.res, key = ctx.key;
    const B = res.bucket(key);
    if (!B) return null;
    return head(res, key, B, ctx.label) +
      '<div class="mv__body">' +
        compsSection(res, key, ctx.allComps) +
        heroesSection(res, key) +
        bansSection(res, key) +
        gamesSection(games(res, key), ctx.allGames) +
      "</div>";
  }

  /* ------------------------------------------------------------ dialog */
  function ensure() {
    if (dlg) return;
    dlg = document.createElement("dialog");
    dlg.className = "sv mv";
    dlg.setAttribute("aria-labelledby", "mv-title");
    dlg.innerHTML = '<div class="sv__box mv__box" tabindex="-1"></div>';
    box = dlg.firstChild;
    document.body.appendChild(dlg);
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg || e.target.closest("[data-mv-close]")) { requestClose(); return; }
      const more = e.target.closest("[data-mv-more]");
      if (more) {
        if (more.dataset.mvMore === "comps") ctx.allComps = !ctx.allComps; else ctx.allGames = !ctx.allGames;
        const top = box.scrollTop;
        box.innerHTML = render();
        box.scrollTop = top;
        return;
      }
      const sv = e.target.closest("[data-mv-series]");
      if (sv && P.seriesView) P.seriesView.open(Number(sv.dataset.mvSeries), { from: sv.closest(".mv-game"), focus: sv.dataset.focus });
    });
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); requestClose(); });
    window.addEventListener("popstate", () => {
      const k = keyFromHash();
      if (!k && dlg.open) shut();
      else if (k && k !== openKey && source) show(k, Object.assign({ instant: true }, source()));
    });
  }

  const keyFromHash = () => (location.hash.indexOf(HASH) === 0 ? decodeURIComponent(location.hash.slice(HASH.length)) : null);

  function show(key, opts) {
    opts = opts || {};
    if (!opts.res || !opts.res.bucket(key)) return false;
    ensure();
    from = opts.from || null;
    openKey = key;
    ctx = { res: opts.res, key: key, label: opts.label || "", allComps: false, allGames: false };
    box.innerHTML = render();
    box.scrollTop = 0;
    if (!dlg.open) dlg.showModal();
    box.focus({ preventScroll: true });
    return true;
  }

  function shut() {
    if (!dlg || !dlg.open) return;
    openKey = null;
    dlg.close();
    if (from && from.isConnected) from.focus({ preventScroll: true });
  }

  function requestClose() {
    if (history.state && history.state.mv) history.back();      /* popstate shuts it */
    else {
      shut();
      if (keyFromHash()) history.replaceState(history.state, "", location.pathname + location.search);
    }
  }

  function open(key, opts) {
    if (!show(key, opts)) return;
    const h = HASH + encodeURIComponent(key);
    if (location.hash === h) return;
    if (history.state && history.state.mv) history.replaceState({ mv: key }, "", h);
    else history.pushState({ mv: key }, "", h);
  }

  /* The page says where its current window comes from, so a shared
     #map= link (or Forward) can open the map straight away. */
  function attach(getOpts) {
    source = getOpts;
    const k = keyFromHash();
    if (k && !show(k, Object.assign({ instant: true }, getOpts()))) {
      history.replaceState(history.state, "", location.pathname + location.search);
    }
  }

  P.mapView = { open: open, attach: attach };
})();
