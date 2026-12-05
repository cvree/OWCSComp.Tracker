/* =====================================================================
   OWCS Comp Tracker — app/heroview.js
   One hero in a dialog over the page that opened it: its tier, pick,
   win and ban in the window on screen, then who it wins with and who it
   struggles into (app/lab.js heroTables, the same tables as the hero
   page).

     P.heroView.open(heroId, { res, label, from })
     P.heroView.attach(getOpts, host)

   `res` is a tierstats compute() result (the page's current window and
   region), `label` names that window, `from` is the element clicked
   (focus returns to it on close). The page never navigates: the open
   hero lives in the URL hash (#hero=<id>) so Back closes it. attach()
   also turns every plain click on a hero link inside `host` into the
   dialog; a click with Ctrl, Cmd, Shift or the middle button still
   opens the full hero page in a new tab, as a link should.

   Owner's call (2026-12-05): a hero clicked on the Meta page opens here,
   never on a new screen. "Best with" leads; "Played most with",
   "Hardest against" and "Best against" follow.
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  const T = window.OWCS_SHEET_TIERS;
  const S = P && P.tierStats;
  const U = P && P.tierUI;
  const L = P && P.lab;
  if (!P || !T || !S || !U || !L) return;
  const esc = P.esc;
  const pct = U.pct;
  const HASH = "#hero=";
  const MIN = 4, TOP = 6;

  let dlg = null, box = null, from = null, openId = null, ctx = null, source = null;

  /* ---------------------------------------------------------- drawing */
  const X_ICON = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" ' +
    'stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

  function head(res, h, row, all, label) {
    const art = P.heroCard(h.id) || P.heroArtwork(h.id);
    const where = [label, res.region ? (U.REGION_SHORT[res.region] || res.region) : ""].filter(Boolean).join(" · ");
    let rank = "";
    if (row && row.tier) {
      const mates = all.filter((r) => r.role === row.role && r.tier).sort(S.byStanding);
      const i = mates.indexOf(row);
      if (i >= 0) rank = "#" + (i + 1) + " " + row.role;
    }
    const stat = (v, k) => '<span class="hv-stat"><b>' + v + "</b><i>" + k + "</i></span>";
    return '<div class="mv__bar"><button type="button" class="sv__x mv__x" data-hv-close aria-label="Close">' + X_ICON + "</button></div>" +
      '<header class="mv__head hv__head" style="--role-h:' + P.roleHue(h.role) + (art ? ";background-image:url('" + esc(art) + "')" : "") + '">' +
      '<span class="hv__role">' + (row && row.tier ? '<span class="mv-tier" data-tier="' + esc(row.tier) + '">' + esc(row.tier) + "</span>" : "") +
        esc(rank || h.role || "") + "</span>" +
      '<h2 class="mv__title" id="hv-title">' + esc(h.name) + "</h2>" +
      (row ? '<p class="hv__stats">' + stat(pct(row.pickShare), "pick") +
        stat(row.decided ? pct(row.adjWin, 1) : "—", "adj. win") +
        (row.banShare > 0 ? stat(pct(row.banShare), "ban") : "") + "</p>" : "") +
      (where ? '<p class="mv__sub">' + esc(where) + "</p>" : "") +
      "</header>";
  }

  /* One teammate or opponent. A tap swaps the dialog to that hero. */
  function pair(r) {
    const x = P.hero(r.id);
    const w = Math.round(r.win * 100);
    return '<li><button type="button" class="hv-pair" data-hv-hero="' + esc(x.id) + '" title="' +
      esc(x.name + ": " + r.w + "–" + r.l + " together, " + pct(r.win) + " (pulled toward 50% on small samples)") + '">' +
      '<span class="hv-pair__face">' + P.heroFace(x, 32) + "</span>" +
      '<span class="hv-pair__name">' + esc(x.name) + "</span>" +
      '<span class="hv-pair__rec">' + r.w + "–" + r.l + "</span>" +
      '<span class="hv-pair__win" data-dir="' + (w > 50 ? "up" : w < 50 ? "down" : "flat") + '">' + pct(r.win) + "</span>" +
      '<span class="hv-pair__bar" aria-hidden="true"><span style="width:' + w + '%"></span></span>' +
      "</button></li>";
  }

  function box3(title, sub, rows) {
    return '<div class="mv-role hv-col"><h4>' + esc(title) + "</h4>" +
      '<p class="dim small hv-col__sub">' + esc(sub) + "</p>" +
      (rows.length ? '<ul class="hv-pairs">' + rows.map(pair).join("") + "</ul>"
        : '<p class="dim small">Not enough maps together yet.</p>') + "</div>";
  }

  function render() {
    const res = ctx.res;
    const h = P.hero(ctx.id);
    const all = res.heroTiers("*");      /* fresh rows each call: find the hero in this one list */
    const row = all.filter((r) => r.id === h.id)[0] || null;
    const t = L.heroTables(T, h.id, { asOf: res.asOf, from: res.from, region: res.region, min: MIN, top: TOP });
    const full = "hero.html?id=" + encodeURIComponent(h.id) + (location.search ? "&" + location.search.slice(1) : "");
    let body;
    if (!t.maps) {
      body = '<p class="dim">' + esc(h.name) + " was not in a recorded line-up in this window. Widen the time range to see partners and counters.</p>";
    } else {
      body =
        '<p class="hv__base">' + esc(h.name) + "’s team: <b>" + t.base.w + "–" + t.base.l + "</b> over " + t.maps +
          " map" + (t.maps === 1 ? "" : "s") + ".</p>" +
        '<section class="mv-sec hv-best"><h3 class="mv-sec__h">Best with' +
          ' <span class="mv-sec__note">teammates with the best record alongside</span></h3>' +
          (t.bestWith.length ? '<ul class="hv-pairs hv-pairs--lead">' + t.bestWith.map(pair).join("") + "</ul>"
            : '<p class="dim small">Not enough maps together yet.</p>') + "</section>" +
        '<div class="mv-roles hv-cols">' +
          box3("Played most with", "The usual partners.", t.mostWith) +
          box3("Hardest against", "Enemy heroes it does worst into.", t.hardestAgainst) +
          box3("Best against", "Enemy heroes it does best into.", t.bestAgainst) +
        "</div>" +
        '<p class="dim small hv__note">Each row is the record of ' + esc(h.name) + "’s team. Pairs need " + MIN +
          " decided maps; small samples are pulled toward 50%, and every row keeps its real W–L. Tap a hero to open it.</p>";
    }
    return head(res, h, row, all, ctx.label) +
      '<div class="mv__body hv__body">' + body +
        '<p class="hv__foot"><a class="sec-link" href="' + esc(full) + '">Every map ' + esc(h.name) + " was played on →</a></p>" +
      "</div>";
  }

  /* ------------------------------------------------------------ dialog */
  function ensure() {
    if (dlg) return;
    dlg = document.createElement("dialog");
    dlg.className = "sv mv hv";
    dlg.setAttribute("aria-labelledby", "hv-title");
    dlg.innerHTML = '<div class="sv__box mv__box hv__box" tabindex="-1"></div>';
    box = dlg.firstChild;
    document.body.appendChild(dlg);
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg || e.target.closest("[data-hv-close]")) { requestClose(); return; }
      const b = e.target.closest("[data-hv-hero]");
      if (b) open(b.dataset.hvHero, { res: ctx.res, label: ctx.label, from: from });
    });
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); requestClose(); });
    window.addEventListener("popstate", () => {
      const id = idFromHash();
      if (!id && dlg.open) shut();
      else if (id && id !== openId && source) show(id, source());
    });
  }

  const idFromHash = () => (location.hash.indexOf(HASH) === 0 ? decodeURIComponent(location.hash.slice(HASH.length)) : null);

  function show(id, opts) {
    opts = opts || {};
    if (!opts.res || !P.idx || !P.idx.heroes || !P.idx.heroes.has(id)) return false;
    ensure();
    if (opts.from) from = opts.from;
    openId = id;
    ctx = { res: opts.res, id: id, label: opts.label || "" };
    box.innerHTML = render();
    box.scrollTop = 0;
    if (!dlg.open) dlg.showModal();
    box.focus({ preventScroll: true });
    return true;
  }

  function shut() {
    if (!dlg || !dlg.open) return;
    openId = null;
    dlg.close();
    if (from && from.isConnected) from.focus({ preventScroll: true });
    from = null;
  }

  function requestClose() {
    if (history.state && history.state.hv) history.back();      /* popstate shuts it */
    else {
      shut();
      if (idFromHash()) history.replaceState(history.state, "", location.pathname + location.search);
    }
  }

  function open(id, opts) {
    if (!show(id, opts)) return false;
    const h = HASH + encodeURIComponent(id);
    if (location.hash === h) return true;
    /* hero to hero inside the dialog replaces the entry: one Back closes it */
    if (history.state && history.state.hv) history.replaceState({ hv: id }, "", h);
    else history.pushState({ hv: id }, "", h);
    return true;
  }

  /* Hero links inside `host` open the dialog: anchors to hero.html?id=…
     and anything carrying data-hero. A modified click keeps the link. */
  function idOf(el) {
    if (el.dataset.hero) return el.dataset.hero;
    const m = /(?:^|\/)hero\.html\?(?:.*&)?id=([^&#]+)/.exec(el.getAttribute("href") || "");
    return m ? decodeURIComponent(m[1]) : null;
  }
  function attach(getOpts, host) {
    source = getOpts;
    (host || document).addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if (e.target.closest("dialog")) return;
      const el = e.target.closest('[data-hero], a[href^="hero.html?"]');
      if (!el) return;
      const id = idOf(el);
      if (!id) return;
      if (open(id, Object.assign({}, getOpts(), { from: el }))) e.preventDefault();
    });
    const id = idFromHash();
    if (id && !show(id, getOpts())) history.replaceState(history.state, "", location.pathname + location.search);
  }

  P.heroView = { open: open, attach: attach };
})();
