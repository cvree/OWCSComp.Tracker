/* =====================================================================
   OWCS Comp Tracker — app/timerange.js
   One time range for the whole site.

   Every page that counts comps or heroes reads the same range, shows the
   same control, and redraws when it changes. The control sits in a slim
   bar that sticks under the header, so the range is never more than a
   glance and a tap away however far down a page someone has scrolled.

   Default: the last 7 days. People open this site for what is winning
   now; a season average buries this week's meta under February's.

   On the bar: 24 hours · 7 days · 30 days · Custom (owner, 2026-12-05).
   Custom opens a short menu of the other windows that matter, so dates
   are rarely needed, with the date fields last:
     1 · 2 · 3               the last 24 / 48 / 72 hours (whole match days)
     7 · 14 · 30 · 60 · 90   the last N days
                             All of these count back from the newest map in
                             view (the region's own newest map when a region
                             is chosen, so a region that has not played this
                             week is not simply empty).
     patch                   since the newest balance patch
                             (assets/data/patches.v1.js), up to the newest
                             map; its "previous window" is the patch before
                             it, so the arrows show how the meta moved
     prevpatch               the whole patch before that one
     custom                  any from / to, by date

   Region: a page can put a region menu in the bar (opt.regions), so the
   region sits beside the dates however far down the page someone is.

   State: ?t=1 … ?t=90 | ?t=patch | ?t=prevpatch | ?t=custom&tf=…&tt=…
   The URL wins, so a shared link shows what its sender saw; otherwise the
   last range this browser chose is remembered (localStorage, a per-viewer
   convenience — a missing or blocked store simply means the default).
   Older links (?range= / ?asof= / ?from= on tiers, ?w= on home, ?cw= on
   comps) are read once and translated; an old season or stage link opens
   the default window.

   Dates in the spreadsheet are ESTIMATED from the official schedule
   (config/external/sheet_schedule.json); the control says so.
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  const T = window.OWCS_SHEET_TIERS;
  const PATCHES = window.OWCS_PATCHES;
  if (!P) return;
  const esc = P.esc;

  /* On the bar: 24 hours, 7 days, 30 days, Custom. Custom's menu
     suggests the rest. */
  const DEFAULT = "7";
  const HOURS = ["1", "2", "3"];
  const DAYS = ["1", "2", "3", "7", "14", "30", "60", "90"];
  const QUICK = [["1", "24 hours"], ["7", "7 days"], ["30", "30 days"]];
  const quickList = () => QUICK.concat([["custom", "Custom"]]);
  const PREV = "prevpatch";
  /* Custom's suggestions, most useful first. */
  /* One patch entry only, "Patch": the newest patch (owner, 2026-12-05).
     Old ?t=prevpatch links land on it too (see clean). */
  const more = () => (latestPatch() ? [[PATCH, "Patch"]] : [])
    .concat([["2", "48 hours"], ["3", "72 hours"], ["14", "14 days"], ["60", "60 days"], ["90", "90 days"]]);
  const inMore = (t) => more().some((x) => x[0] === t);
  const STORE = "owcs.range.v1";
  /* "Last 24 hours" for 1–3 days, "Last 30 days" otherwise. */
  const isHours = (t) => HOURS.indexOf(String(t)) >= 0;
  const PATCH = "patch";
  const longLabel = (t) => (t === PATCH ? "Patch" : t === PREV ? "Last patch" :
    isHours(t) ? "Last " + Number(t) * 24 + " hours" : "Last " + t + " days");
  const shortLabel = (t) => (t === PATCH ? "Patch" : t === PREV ? "Last patch" : isHours(t) ? Number(t) * 24 + " hours" : t + " days");

  const DAY = 86400000;
  const addDays = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
  const span = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / DAY) + 1;
  const fmt = (iso) => (iso ? (P.fmtDate ? P.fmtDate(iso) : iso) : "—");
  const valid = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso || "");

  /* ------------------------------------------------------------ data */
  const maxDate = () => ((T && T.dates) || {}).max || null;
  const minDate = () => ((T && T.dates) || {}).min || null;

  /* Is match m one of the region's games? The rule lives in
     app/tierstats.js (a map is a region's when one of its teams is from
     there, wherever it was played); this copy is for a page without it. */
  const HOME = ["na", "emea", "korea", "japan", "china", "pacific"];
  function inRegion(m, region) {
    const teams = (T && T.teams) || {};
    if (P.tierStats && P.tierStats.inRegion) return P.tierStats.inRegion(m, region, teams);
    if (!region) return true;
    if (region === "none") return !m.r;
    if (HOME.indexOf(region) < 0) return m.r === region;
    const home = (t) => (teams[t] || [])[1] || (HOME.indexOf(m.r) >= 0 ? m.r : null);
    return home(m.a) === region || home(m.b) === region;
  }

  /* The newest map in a region (or overall). */
  function latest(region) {
    if (!T || !region) return maxDate();
    let d = null;
    (T.matches || []).forEach((m) => {
      if (m.d && inRegion(m, region) && (!d || m.d > d)) d = m.d;
    });
    return d || maxDate();
  }

  /* Balance patches, newest first, each with `from`: the first day its
     window counts (owcsFrom when the tournament lagged the live game). */
  function patchList() {
    const list = ((PATCHES && PATCHES.patches) || []).filter((p) => p && valid(p.owcsFrom || p.date))
      .map((p) => Object.assign({}, p, { from: p.owcsFrom || p.date }));
    return list.sort((a, b) => (a.from < b.from ? 1 : a.from > b.from ? -1 : 0));
  }
  const latestPatch = () => patchList()[0] || null;

  /* ----------------------------------------------------------- state */
  function readStore() {
    try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { return null; }
  }
  function writeStore(v) {
    try { localStorage.setItem(STORE, JSON.stringify(v)); } catch (e) { /* a blocked store only loses the memory */ }
  }

  function fromLegacy() {
    const range = P.qs("range"), asof = P.qs("asof"), from = P.qs("from"), w = P.qs("w"), cw = P.qs("cw");
    if (range === "custom" || (asof && valid(asof))) {
      const to = valid(asof) ? asof : maxDate();
      const f = range === "custom" && valid(from) ? from : (DAYS.indexOf(range) >= 0 ? addDays(to, -(Number(range) - 1)) : null);
      return f ? { t: "custom", tf: f, tt: to } : null;
    }
    if (DAYS.indexOf(range) >= 0) return { t: range };
    if (w === "30" || cw === "30" || cw === "60" || cw === "90") return { t: w === "30" ? "30" : cw };
    return null;
  }

  function clean(v) {
    if (!v || !v.t) return null;
    if (DAYS.indexOf(String(v.t)) >= 0) return { t: String(v.t) };
    if (v.t === PATCH && latestPatch()) return { t: PATCH };
    if (v.t === PREV && latestPatch()) return { t: PATCH };
    if (v.t === "custom" && valid(v.tf) && valid(v.tt) && v.tf <= v.tt) return { t: "custom", tf: v.tf, tt: v.tt };
    return null;
  }

  let state = clean({ t: P.qs("t"), tf: P.qs("tf"), tt: P.qs("tt") }) || clean(fromLegacy()) || clean(readStore()) ||
    { t: DEFAULT };

  /* -------------------------------------------------------- resolving */
  /* opt.region: count relative windows back from that region's newest map.
     Returns { key, from, to, days, label, short, prev } — `from` null means
     "from the start"; `prev` is the window of equal length just before,
     for rising / falling arrows. */
  function resolve(opt) {
    opt = opt || {};
    const max = latest(opt.region) || maxDate();
    const t = state.t;
    if (DAYS.indexOf(t) >= 0) {
      const n = Number(t);
      const from = addDays(max, -(n - 1));
      return { key: t, from: from, to: max, days: n, label: longLabel(t), short: shortLabel(t),
        prev: { from: addDays(from, -n), to: addDays(from, -1), days: n } };
    }
    if (t === PATCH && latestPatch()) {
      const p = latestPatch(), before = patchList()[1];
      const from = p.from, to = max && max >= from ? max : from, n = span(from, to);
      const pto = addDays(from, -1);
      return { key: t, from: from, to: to, days: n, patch: p, label: "Patch · " + fmt(from), short: "Patch",
        /* The window before is the previous patch, whatever its length:
           "before the patch" is the comparison people want. */
        prev: before ? { from: before.from, to: pto, days: span(before.from, pto), patch: before }
          : { from: addDays(from, -n), to: pto, days: n } };
    }
    if (t === PREV && patchList()[1]) {
      const list = patchList(), p = list[1], before = list[2];
      const to = addDays(list[0].from, -1), from = p.from, n = span(from, to);
      return { key: t, from: from, to: to, days: n, patch: p, label: "Last patch · " + fmt(from) + " – " + fmt(to), short: "Last patch",
        prev: before ? { from: before.from, to: addDays(from, -1), days: span(before.from, addDays(from, -1)), patch: before }
          : { from: addDays(from, -n), to: addDays(from, -1), days: n } };
    }
    if (t === "custom") {
      const n = span(state.tf, state.tt);
      return { key: t, from: state.tf, to: state.tt, days: n, label: fmt(state.tf) + " – " + fmt(state.tt), short: "Custom",
        prev: { from: addDays(state.tf, -n), to: addDays(state.tf, -1), days: n } };
    }
    /* Unreachable (clean() only lets the presets above through), kept so
       a caller never gets undefined. */
    state = { t: DEFAULT };
    return resolve(opt);
  }

  /* The range as words that fit inside a sentence: "the last 14 days",
     "the last 24 hours", "Oct 1 – Oct 14". */
  const phrase = (opt) => {
    const r = resolve(opt);
    if (DAYS.indexOf(r.key) >= 0) return longLabel(r.key).replace(/^Last/, "the last");
    if (r.key === PATCH) return "since the " + fmt(r.from) + " patch";
    if (r.key === PREV) return "the " + fmt(r.from) + " patch";
    return r.label;
  };
  /* What the rising / falling arrows compare against, in words. */
  const prevPhrase = () => ((state.t === PATCH || state.t === PREV) && latestPatch() ? "the previous patch" : "the previous window");

  /* Options for app/compbook.js and app/tierstats.js. */
  const buildOpts = (opt) => { const r = resolve(opt); return { asOf: r.to, from: r.from || null }; };

  /* ---------------------------------------------------------- changes */
  const listeners = [];
  function set(v) {
    const next = clean(v);
    if (!next) return;
    state = next;
    writeStore(state);
    P.setQs({ t: state.t === DEFAULT ? null : state.t, tf: state.tf || null, tt: state.tt || null,
      range: null, asof: null, from: null, w: null, cw: null });
    document.querySelectorAll("[data-trange]").forEach(paint);
    listeners.forEach((fn) => { try { fn(resolve()); } catch (e) { if (window.console) console.warn("[timerange]", e); } });
  }
  const onChange = (fn) => { listeners.push(fn); };

  /* ---------------------------------------------------------- control */
  function controlHtml(host) {
    const r = resolve({ region: (host && host.dataset.region) || null });
    const sel = (v) => (state.t === v ? " selected" : "");
    const extra = state.t === "custom" || inMore(state.t);
    const open = !!(host && host._open);
    const quick = '<div class="seg trange__seg" role="group" aria-label="Time range">' + quickList().map((q) => {
      if (q[0] !== "custom") {
        return '<button type="button" data-t="' + q[0] + '" aria-pressed="' + (state.t === q[0]) + '">' + esc(q[1]) + "</button>";
      }
      /* Custom carries the window chosen from its menu: "Patch ▾". */
      return '<button type="button" data-t-more aria-haspopup="true" aria-expanded="' + open + '" aria-pressed="' + extra + '">' +
        esc(extra && state.t !== "custom" ? shortLabel(state.t) : "Custom") + ' <span class="trange__caret" aria-hidden="true">▾</span></button>';
    }).join("") + "</div>";
    const dates = '<span class="trange__dates">' +
      '<label><span class="visually-hidden">From</span><input class="input" type="date" data-tf value="' +
        esc(state.tf || r.from || minDate() || "") + '" min="' + esc(minDate() || "") + '" max="' + esc(maxDate() || "") + '"></label>' +
      '<span class="dim">to</span>' +
      '<label><span class="visually-hidden">To</span><input class="input" type="date" data-tt value="' +
        esc(state.tt || r.to || maxDate() || "") + '" min="' + esc(minDate() || "") + '" max="' + esc(maxDate() || "") + '"></label></span>';
    const menu = '<div class="trange__pop" role="group" aria-label="More time ranges"' + (open ? "" : " hidden") + ">" +
      '<div class="trange__sugg">' + more().map((x) => '<button type="button" class="trange__chip" data-t="' + x[0] + '" aria-pressed="' +
        (state.t === x[0]) + '">' + esc(x[1]) + "</button>").join("") + "</div>" +
      '<div class="trange__pick"><span class="trange__pick-k">Dates</span>' + dates + "</div></div>";
    /* On a phone the whole choice is one menu, so the pinned bar is one
       row high: every window, then dates. */
    const all = '<label class="trange__all"><span class="visually-hidden">Time range</span>' +
      '<select class="input" data-t-select>' +
      QUICK.map((q) => '<option value="' + q[0] + '"' + sel(q[0]) + ">" + esc(q[1]) + "</option>").join("") +
      '<optgroup label="More">' + more().map((x) => '<option value="' + x[0] + '"' + sel(x[0]) + ">" + esc(x[1]) + "</option>").join("") +
      '<option value="custom"' + sel("custom") + ">Pick dates…</option></optgroup>" +
      "</select></label>";
    const custom = '<span class="trange__custom"' + (state.t === "custom" ? "" : " hidden") + ">" + dates.replace(/data-tf /, "data-tf data-phone ").replace(/data-tt /, "data-tt data-phone ") + "</span>";
    /* The region menu, when the page asked for one (opt.regions). */
    const regs = host && host._regions;
    const cur = (host && host.dataset.region) || "";
    const region = regs && regs.length ? '<label class="trange__region' + (host._regionButtons ? " trange__region--phone" : "") +
      '"><span class="visually-hidden">Region</span>' +
      '<select class="input" data-t-region aria-label="Region">' + regs.map((x) => '<option value="' + esc(x[0]) + '"' +
        (String(x[0]) === cur ? " selected" : "") + ">" + esc(x[1]) + "</option>").join("") + "</select></label>" : "";
    /* opt.regionButtons: the regions as a row of buttons right of the
       time buttons (a menu on a phone). */
    const regSeg = regs && regs.length && host._regionButtons ? '<div class="seg trange__regs" role="group" aria-label="Region">' +
      regs.map((x) => '<button type="button" data-t-reg="' + esc(x[0]) + '" aria-pressed="' + (String(x[0]) === cur) + '">' +
        esc(x[1]) + "</button>").join("") + "</div>" : "";
    return '<div class="trange__in">' +
      '<span class="trange__k" aria-hidden="true">◷</span>' + (host._regionButtons ? "" : region) +
      '<span class="trange__q">' + quick + menu + "</span>" + all + (host._regionButtons ? region + regSeg : "") + custom +
      '<span class="trange__res" data-tr-res aria-live="polite"></span></div>';
  }

  function paint(host) {
    const r = resolve({ region: host.dataset.region || null });
    host.innerHTML = controlHtml(host);
    if (host._slot) {
      const inn = host.querySelector(".trange__in");
      host._slot.classList.add("trange__slot");
      inn.insertBefore(host._slot, host.querySelector("[data-tr-res]"));
    }
    const res = host.querySelector("[data-tr-res]");
    if (res) {
      /* The hour windows count back from the newest match, not from now
         (on a day with no matches "the last 24 hours" would be empty), so
         the bar says which day that is. */
      const latestNote = "";
      const patchNote = r.patch ? ' <span class="dim">(' + (r.patch.url ? '<a href="' + esc(r.patch.url) +
        '" target="_blank" rel="noopener">' + esc(r.patch.name || "patch") + "</a>" : esc(r.patch.name || "patch")) +
        (r.prev && r.prev.patch ? ", vs " + esc(r.prev.patch.name || "the patch before") : "") + ")</span>" : "";
      /* A region that has not played since: say so, so a window weeks
         behind the season's newest map does not read as stale data. */
      const reg = host.dataset.region || "";
      const last = reg && r.key !== "custom" ? latest(reg) : null;
      const quietNote = last && maxDate() && last < addDays(maxDate(), -2) ? ' <span class="trange__quiet" title="Relative windows count back from this region\'s newest map. The newest map overall is ' +
        esc(fmt(maxDate())) + '.">· no games in this region since ' + esc(fmt(last)) + "</span>" : "";
      res.innerHTML = (r.from && r.from !== r.to ? esc(fmt(r.from)) + " – " : "") + esc(fmt(r.to)) + latestNote + patchNote + quietNote +
        (host._note ? ' · <span class="trange__note">' + host._note + "</span>" : "");
    }
  }

  /* Mount the bar into `host` (an element or id). opt.region scopes the
     relative windows; opt.sticky (default true) pins it under the header.
     opt.regions ([[id, label], …], "" = all) puts a region menu in the
     bar; opt.onRegion(id) hears when it changes (the bar rescopes itself). */
  function mount(host, opt) {
    opt = opt || {};
    const el = typeof host === "string" ? document.getElementById(host) : host;
    if (!el) return null;
    el.setAttribute("data-trange", "");
    el.classList.add("trange");
    if (opt.sticky !== false) el.classList.add("trange--sticky");
    if (opt.region) el.dataset.region = opt.region;
    if (opt.regions) el._regions = opt.regions;
    if (opt.regionButtons) el._regionButtons = true;
    if (opt.onRegion) el._onRegion = opt.onRegion;
    /* opt.slot: a page's own control (the Hero page's view tabs), kept
       alive across repaints and placed right of the time buttons. */
    if (opt.slot) el._slot = opt.slot;
    paint(el);
    opening(el);
    if (!el._wired) {
      el._wired = true;
      el.addEventListener("click", (e) => {
        const rg = e.target.closest && e.target.closest("[data-t-reg]");
        if (rg) {
          setRegion(el, rg.dataset.tReg);
          if (el._onRegion) el._onRegion(rg.dataset.tReg);
          const again = el.querySelector('[data-t-reg="' + rg.dataset.tReg + '"]');
          if (again) again.focus({ preventScroll: true });
          return;
        }
        const m = e.target.closest && e.target.closest("[data-t-more]");
        if (m) { toggleMenu(el, !el._open); return; }
        const b = e.target.closest && e.target.closest("[data-t]");
        if (!b) return;
        el._open = false;
        set({ t: b.dataset.t });
        const again = el.querySelector(b.classList.contains("trange__chip") ? "[data-t-more]" : '[data-t="' + b.dataset.t + '"]');
        if (again) again.focus({ preventScroll: true });
      });
      el.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && el._open) { toggleMenu(el, false); const m = el.querySelector("[data-t-more]"); if (m) m.focus(); }
      });
      el.addEventListener("change", (e) => {
        const t = e.target;
        if (t.matches("[data-t-region]")) {
          setRegion(el, t.value);
          if (el._onRegion) el._onRegion(t.value);
          return;
        }
        if (t.matches("[data-t-select]")) {
          if (!t.value) return;
          if (t.value === "custom" && state.t === "custom") return;
          if (t.value === "custom") {
            const r = resolve({ region: el.dataset.region || null });
            set({ t: "custom", tf: r.from || minDate(), tt: r.to || maxDate() });
          } else set({ t: t.value });
        } else if (t.matches("[data-tf],[data-tt]")) {
          const scope = t.closest(".trange__dates") || el;
          let f = scope.querySelector("[data-tf]").value, to = scope.querySelector("[data-tt]").value;
          if (!valid(f) || !valid(to)) return;
          /* Moving one end past the other carries the other end along:
             a "from" after "to" means the window moves forward, so "to"
             goes to the newest map; a "to" before "from" moves back. */
          if (f > to) {
            if (t.matches("[data-tf]")) to = maxDate() && maxDate() >= f ? maxDate() : f;
            else f = addDays(to, -13) < (minDate() || to) ? (minDate() || to) : addDays(to, -13);
          }
          el._open = state.t === "custom" || el._open;
          set({ t: "custom", tf: f, tt: to });
        }
      });
    }
    return el;
  }

  /* A bar right under the page's blue head sits on that blue, as on the
     Meta page (owner, 2026-12-06: colour every page like Meta). The head's
     blue reaches down behind the bar by the bar's own height. */
  function opening(el) {
    let prev = el.previousElementSibling;
    while (prev && !prev.children.length && !prev.textContent.trim()) prev = prev.previousElementSibling;
    const head = prev && (prev.classList.contains("page-head") ? prev : prev.querySelector(":scope > .page-head"));
    if (!head) return;
    el.classList.add("trange--opening");
    head.classList.add("has-bar");
    const fit = () => { const h = el.offsetHeight + "px"; head.style.setProperty("--bar-h", h); el.style.setProperty("--bar-h", h); };
    fit();
    if (window.ResizeObserver && !el._fit) { el._fit = new ResizeObserver(fit); el._fit.observe(el); }
  }

  /* Custom's menu: open under the button, closed by a choice, Escape or
     a click anywhere else. */
  function toggleMenu(el, open) {
    el._open = !!open;
    const pop = el.querySelector(".trange__pop"), btn = el.querySelector("[data-t-more]");
    if (pop) pop.hidden = !open;
    if (btn) btn.setAttribute("aria-expanded", String(!!open));
    if (open && pop) {
      const first = pop.querySelector('[aria-pressed="true"]') || pop.querySelector("button");
      if (first) first.focus({ preventScroll: true });
    }
  }
  document.addEventListener("click", (e) => {
    document.querySelectorAll("[data-trange]").forEach((el) => {
      if (el._open && !el.querySelector(".trange__q").contains(e.target)) toggleMenu(el, false);
    });
  });

  /* A page can put a short note on the bar ("204 maps"). */
  function note(host, html) {
    const el = typeof host === "string" ? document.getElementById(host) : host;
    if (!el) return;
    el._note = html || "";
    paint(el);
  }
  /* Keep a region-scoped bar in step with the page's region filter. */
  function setRegion(host, region) {
    const el = typeof host === "string" ? document.getElementById(host) : host;
    if (!el) return;
    if (region) el.dataset.region = region; else delete el.dataset.region;
    paint(el);
  }

  /* For an empty or thin result: one tap to a wider window. */
  function widenHtml(inBar) {
    const next = (["30", "60", "90"].indexOf(state.t) >= 0 ? (state.t === "90" ? [] : ["90"]) : ["30"]).concat(latestPatch() && state.t !== PATCH ? [PATCH] : []);
    if (!next.length) return "";
    if (inBar) {
      return '<span class="trange__widen trange__widen--bar">' + next.map((t) => '<button type="button" class="trange__wbtn" data-t-widen="' +
        t + '">' + esc(shortLabel(t)) + "</button>").join("") + "</span>";
    }
    return '<span class="row trange__widen">' + next.map((t) => '<button type="button" class="btn btn--sm btn--ghost" data-t-widen="' +
      t + '">' + esc(longLabel(t)) + "</button>").join("") + "</span>";
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-t-widen]");
    if (b) set({ t: b.dataset.tWiden });
  });

  P.timeRange = { DEFAULT: DEFAULT, get: () => Object.assign({}, state), resolve: resolve, phrase: phrase, prevPhrase: prevPhrase,
    patches: patchList, latestPatch: latestPatch, buildOpts: buildOpts, set: set,
    onChange: onChange, mount: mount, note: note, setRegion: setRegion, widenHtml: widenHtml, addDays: addDays, longLabel: longLabel };
})();
