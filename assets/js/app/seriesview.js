/* =====================================================================
   OWCS Comp Tracker — app/seriesview.js
   One series, map by map, in a dialog that grows out of whatever was
   clicked: the scoreline, each map's two line-ups and bans, the running
   score, and the odds where they make a story (an upset map, a series
   won as the underdog, a comeback, a reverse sweep).

     P.seriesView.open(matchIndex, { from: element, focus: mapId })

   Odds come from app/tierstats.js: the whole-history sweep, so a map's
   chance is the one the model gave from both teams' strength just before
   it was played, whatever window the page is showing.

   The open series lives in the URL (#series=<match id>): Back closes it,
   and a link opens it.
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  const T = window.OWCS_SHEET_TIERS;
  const S = P && P.tierStats;
  const U = P && P.tierUI;
  if (!P || !T || !S || !U) return;
  const esc = P.esc;
  const UPSET = 0.4;            /* the site's upset line: under a 40% chance */
  const HASH = "#series=";

  let dlg = null, box = null, from = null, openId = null;
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------ maths */
  let perCache = null;
  const per = () => (perCache || (perCache = S.compute(T, U.roles(), {}).per));

  /* Chance to win a first-to-k series when each map is won with p. */
  function seriesChance(p, k) {
    let s = 0, c = 1;                      /* c = C(k-1+j, j) */
    for (let j = 0; j < k; j++) {
      s += c * Math.pow(p, k) * Math.pow(1 - p, j);
      c = c * (k + j) / (j + 1);
    }
    return s;
  }

  function build(mi) {
    const m = T.matches[mi];
    if (!m) return null;
    const maps = T.maps.filter((x) => x.m === mi).sort((a, b) => (a.o || 0) - (b.o || 0));
    if (!maps.length) return null;
    const odds = per();
    let a = 0, b = 0;
    const low = { a: { d: 0, at: "" }, b: { d: 0, at: "" } };   /* each side's deepest hole, and the score then */
    const rows = maps.map((mp) => {
      if (mp.w === "a") a += 1; else if (mp.w === "b") b += 1;
      if (b - a > low.a.d) low.a = { d: b - a, at: a + "–" + b };
      if (a - b > low.b.d) low.b = { d: a - b, at: b + "–" + a };
      const r = odds.get(mp.id);
      const e = r && mp.w ? (mp.w === "a" ? r.ea : 1 - r.ea) : null;   /* the winner's chance */
      return { mp: mp, a: a, b: b, e: e, ea: r ? r.ea : null };
    });
    const k = m.bo ? Math.ceil(m.bo / 2) : Math.max(a, b);
    const win = a > b ? "a" : b > a ? "b" : null;
    const first = rows.find((r) => r.ea != null);
    let pre = null;
    if (win && first && k > 0) {
      const p = win === "a" ? first.ea : 1 - first.ea;
      pre = seriesChance(p, k);
    }
    return { m: m, mi: mi, rows: rows, a: a, b: b, k: k, win: win, pre: pre,
      deficit: win ? low[win].d : 0, deficitAt: win ? low[win].at : "",
      upsets: rows.filter((r) => r.e != null && r.e < UPSET).length };
  }

  /* ---------------------------------------------------------- drawing */
  const name = (id) => U.teamName(id);
  const code = (id) => { const t = P.team && P.team(id); return (t && t.code) || P.teamCode(name(id)); };
  const mark = (id, px) => P.teamMark({ id: id, name: name(id) }, px);

  function facts(X) {
    const out = [];
    if (!X.win) return out;
    const w = name(X.m[X.win]);
    const lost = X.win === "a" ? X.b : X.a;
    const won = X.win === "a" ? X.a : X.b;
    if (X.pre != null) {
      out.push(X.pre < 0.5
        ? '<li class="sv-fact sv-fact--hot"><span class="sv-tag">Series upset</span>' + esc(w) + " won it as a <b>" + U.pct(X.pre) + "</b> underdog</li>"
        : '<li class="sv-fact">' + esc(w) + " went in <b>" + U.pct(X.pre) + "</b> favourites</li>");
    }
    if (X.deficit >= 2 && lost === X.deficit && won === X.k) out.push('<li class="sv-fact sv-fact--hot"><span class="sv-tag">Reverse sweep</span>from 0–' + X.deficit + " down</li>");
    else if (X.deficit >= 1) out.push('<li class="sv-fact">Came back from <b>' + X.deficitAt + "</b> down</li>");
    if (!lost && won >= 2) out.push('<li class="sv-fact">Clean sweep</li>');
    else if (!X.deficit && X.k > 1 && lost === X.k - 1 && won === X.k) out.push('<li class="sv-fact">Went the distance</li>');
    if (X.upsets) out.push('<li class="sv-fact"><b>' + X.upsets + "</b> map upset" + (X.upsets === 1 ? "" : "s") + "</li>");
    return out;
  }

  function side(X, r, s) {
    const mp = r.mp, sd = mp[s] || {}, team = X.m[s];
    const won = mp.w === s;
    const ban = (sd.bn || []).map((h) => '<span class="sv-ban" title="' + esc(P.hero(h).name) + ' banned">' +
      P.heroFace(P.hero(h), 24) + "</span>").join("");
    return '<div class="sv-side"' + (won ? " data-won" : mp.w ? " data-lost" : "") + ">" +
      '<span class="sv-side__t" title="' + esc(name(team)) + '">' + esc(code(team)) + "</span>" +
      ((sd.c || []).length ? U.faces(U.byRole(sd.c), 32) : '<span class="dim sv-side__none">No line-up recorded</span>') +
      ban + "</div>";
  }

  function mapRow(X, r, i, focus) {
    const mp = r.mp;
    const art = P.mapArt ? P.mapArt(mp.map) : null;
    const lead = r.a > r.b ? "a" : r.b > r.a ? "b" : "";
    const upset = r.e != null && r.e < UPSET;
    const winner = mp.w ? name(X.m[mp.w]) : "";
    return '<li class="sv-map"' + (mp.id === focus ? " data-focus" : "") + (upset ? " data-upset" : "") + ">" +
      '<div class="sv-map__art"' + (art ? ' style="background-image:url(\'' + esc(art) + '\')"' : "") + '><span>' + (i + 1) + "</span></div>" +
      '<div class="sv-map__body">' +
        '<div class="sv-map__top">' +
          '<span class="sv-map__name">' + (P.modeIcon ? P.modeIcon(mp.mode, 14) : "") + esc(U.mapName(mp.map)) + "</span>" +
          (upset ? '<span class="sv-tag sv-tag--sm" title="' + esc(winner + " had a " + U.pct(r.e) + " chance to win this map") + '">Upset · ' + U.pct(r.e) + "</span>" : "") +
          '<span class="sv-map__score" title="Series score after this map"><b' + (lead === "a" ? " data-lead" : "") + ">" + r.a +
            "</b>–<b" + (lead === "b" ? " data-lead" : "") + ">" + r.b + "</b></span>" +
        "</div>" +
        side(X, r, "a") + side(X, r, "b") +
        (mp.w ? "" : '<p class="sv-map__nores dim">No result recorded</p>') +
      "</div></li>";
  }

  function render(X, focus) {
    const m = X.m;
    const team = (s) => '<span class="sv-team sv-team--' + s + '"' + (X.win === s ? " data-won" : X.win ? " data-lost" : "") + ">" +
      '<span class="sv-team__mark">' + mark(m[s], 40) + "</span>" +
      '<span class="sv-team__name">' + esc(name(m[s])) + "</span></span>";
    const ev = [U.matchLabel(m), m.bo ? "Bo" + m.bo : "", U.fmtDate(m.d)].filter(Boolean).map(esc).join(" · ");
    const missing = m.bo && X.win && Math.max(X.a, X.b) < X.k;
    const f = facts(X);
    return '<header class="sv__head">' +
        '<p class="sv__ev">' + ev + "</p>" +
        '<button type="button" class="sv__x" data-sv-close aria-label="Close">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
        '<h2 class="sv__score" id="sv-title">' + team("a") +
          '<span class="sv__num"><b' + (X.win === "a" ? " data-won" : "") + ">" + X.a + "</b><i>–</i><b" + (X.win === "b" ? " data-won" : "") + ">" + X.b + "</b></span>" +
          team("b") + "</h2>" +
        (f.length ? '<ul class="sv__facts">' + f.join("") + "</ul>" : "") +
      "</header>" +
      '<ol class="sv__maps">' + X.rows.map((r, i) => mapRow(X, r, i, focus)).join("") + "</ol>" +
      (missing ? '<p class="sv__foot dim">The sheet has ' + X.rows.length + " of this series’ maps.</p>" : "");
  }

  /* ------------------------------------------------------------ dialog */
  function ensure() {
    if (dlg) return;
    dlg = document.createElement("dialog");
    dlg.className = "sv";
    dlg.setAttribute("aria-labelledby", "sv-title");
    dlg.innerHTML = '<div class="sv__box" tabindex="-1"></div>';
    box = dlg.firstChild;
    document.body.appendChild(dlg);
    /* a click on the dim backdrop is a click on the <dialog> itself */
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg || e.target.closest("[data-sv-close]")) requestClose();
    });
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); requestClose(); });
    window.addEventListener("popstate", () => {
      const id = idFromHash();
      if (!id && dlg.open) shut();
      else if (id && id !== openId) openById(id);
    });
  }

  const idFromHash = () => (location.hash.indexOf(HASH) === 0 ? decodeURIComponent(location.hash.slice(HASH.length)) : null);

  /* The card and the dialog share a view-transition name for the length
     of the swap, so the browser morphs one into the other. Without View
     Transitions (or with reduced motion) the dialog fades up on its own. */
  function swap(fromEl, toEl, change) {
    if (!document.startViewTransition || reduced() || !fromEl || !fromEl.isConnected || !toEl) {
      change();
      return Promise.resolve();
    }
    document.documentElement.classList.add("sv-vt");
    fromEl.style.viewTransitionName = "sv-card";
    const t = document.startViewTransition(() => {
      fromEl.style.viewTransitionName = "";
      change();
      toEl.style.viewTransitionName = "sv-card";
    });
    return t.finished.catch(() => {}).then(() => {
      toEl.style.viewTransitionName = "";
      document.documentElement.classList.remove("sv-vt");
    });
  }

  function show(mi, opts) {
    opts = opts || {};
    const X = build(mi);
    if (!X) return false;
    ensure();
    from = opts.from || null;
    openId = X.m.id;
    const fill = () => {
      box.innerHTML = render(X, opts.focus);
      box.scrollTop = 0;
      if (!dlg.open) dlg.showModal();
      const f = box.querySelector(".sv-map[data-focus]");
      if (f && f.previousElementSibling) f.scrollIntoView({ block: "nearest" });
      box.focus({ preventScroll: true });          /* Tab goes to Close next; no ring on open */
    };
    if (opts.instant) fill(); else swap(from, box, fill);
    return true;
  }

  function shut() {
    if (!dlg || !dlg.open) return;
    const back = from && from.isConnected ? from : null;
    openId = null;
    swap(box, back, () => {
      dlg.close();
      if (back) {
        const btn = back.querySelector("[data-series]") || back;
        btn.focus({ preventScroll: true });
      }
    });
  }

  function requestClose() {
    if (history.state && history.state.sv) history.back();      /* popstate shuts it */
    else {
      shut();
      if (idFromHash()) history.replaceState(history.state, "", location.pathname + location.search);
    }
  }

  function open(mi, opts) {
    const m = T.matches[mi];
    if (!m || !show(mi, opts)) return;
    const h = HASH + encodeURIComponent(m.id);
    if (location.hash === h) return;
    if (history.state && history.state.sv) history.replaceState({ sv: m.id }, "", h);
    else history.pushState({ sv: m.id }, "", h);
  }

  function openById(id, opts) {
    const mi = T.matches.findIndex((x) => x && x.id === id);
    return mi >= 0 ? show(mi, opts) : false;
  }

  /* A shared link opens straight onto the series. */
  function boot() {
    const id = idFromHash();
    if (id && !openById(id, { instant: true })) history.replaceState(history.state, "", location.pathname + location.search);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  P.seriesView = { open: open, build: build, seriesChance: seriesChance };
})();
