/* =====================================================================
   OWCS Comp Tracker — app/shell.js
   The shared chrome: one header row, five-item nav with an overflow
   menu, a quiet dataset provenance line, search, footer, reveals.

   The chrome above the content is deliberately one row plus one thin
   status line. It used to be three (nav, secondary rail, scrolling
   ticker), which meant a person arriving at any page met roughly 150px
   of product furniture before a single fact about Overwatch.

   The navigation is the product's answer to "what is this for". It has
   exactly five entries and they are the five things a person does here,
   in the order they do them:

       Dashboard · Games · Submit · Review · Stats

   Everything else — teams, heroes, tournaments, sources, calibration,
   diagnostics, the evidence archive — is reached from the screen it
   belongs to, or from Tools. A dataset does not earn a nav slot.
   ===================================================================== */
(function () {
  "use strict";

  /* The StatSparrOW mark, small drawing with its ice keyline for the navy
     header and footer (desktop/build_icon.py → svg_inner("small", ICE)).
     test_brand.py holds this copy to the generator. */
  const BRAND_MARK = '<svg viewBox="0 0 64 64" width="100%" height="100%" focusable="false">' +
    '<g fill="#F5F9FC" stroke="#F5F9FC" stroke-width="5" stroke-linejoin="round"><path d="M10.56 49.82C11.77 39.32 16.2 29.93 23.38 24.68L24.26 20.53Q25.15 17.88 26.81 15.95L22.72 12.85L31.83 10.81L27.47 6.28C34.98 5.61 44.93 7.27 50.18 14.18L52 16.67L51.84 23.74L50.35 26.78C53.77 32.69 53.5 42.09 46.31 47.89C40.79 52.31 29.46 54.52 18.52 50.04Z"/><path d="M23.93 46.34C19.51 46.78 13.99 47.89 11.11 49.55L6.64 56.29C5.97 57.34 6.52 58.22 7.91 57.67Z"/><path d="M46.53 26.56L37.47 28.82L39.85 30.54C36.09 34.07 30.56 36.84 22.27 37.55C15.64 38.11 11.22 39.87 9.34 46.62C18.41 45.12 29.46 44.85 36.09 41.26C39.4 39.32 42.17 36.01 43.33 32.75L45.37 34.46Z"/><path d="M51.56 18.1L58.19 21.14L49.35 24.73Z"/><path d="M25.31 17.33L32.77 16.39L32.5 20.98L23.93 21.53Z"/><path d="M32.33 16.94L34.76 14.51L50.79 14.45L52 16.61L51.84 17.55L48.08 23.02L36.42 24.4L32.06 20.42Z"/></g><path fill="#2EE8BD" d="M10.56 49.82C11.77 39.32 16.2 29.93 23.38 24.68L24.26 20.53Q25.15 17.88 26.81 15.95L22.72 12.85L31.83 10.81L27.47 6.28C34.98 5.61 44.93 7.27 50.18 14.18L52 16.67L51.84 23.74L50.35 26.78C53.77 32.69 53.5 42.09 46.31 47.89C40.79 52.31 29.46 54.52 18.52 50.04Z"/><path fill="#218FFE" d="M23.93 46.34C19.51 46.78 13.99 47.89 11.11 49.55L6.64 56.29C5.97 57.34 6.52 58.22 7.91 57.67Z"/><path fill="#071A2D" d="M46.53 26.56L37.47 28.82L39.85 30.54C36.09 34.07 30.56 36.84 22.27 37.55C15.64 38.11 11.22 39.87 9.34 46.62C18.41 45.12 29.46 44.85 36.09 41.26C39.4 39.32 42.17 36.01 43.33 32.75L45.37 34.46Z"/><path fill="#071A2D" d="M51.56 18.1L58.19 21.14L49.35 24.73Z"/><path fill="#071A2D" stroke="#071A2D" stroke-width="0.7" stroke-linejoin="round" d="M25.31 17.33L32.77 16.39L32.5 20.98L23.93 21.53Z"/><path fill="#071A2D" stroke="#071A2D" stroke-width="0.7" stroke-linejoin="round" d="M32.33 16.94L34.76 14.51L50.79 14.45L52 16.61L51.84 17.55L48.08 23.02L36.42 24.4L32.06 20.42Z"/><path fill="#218FFE" d="M33.88 19.04L36.2 15.73L50.68 15.67L51.12 16.55L47.69 22.3L37.64 23.08Z"/>' + "</svg>";

  const P = window.OWCS;
  const esc = P.esc;
  /* Guarded. An unguarded matchMedia call here threw on every renderer
     that does not implement it, which killed this whole module before it
     built the header, nav, search or footer. See P.media in core.js. */
  const reduced = P.media("(prefers-reduced-motion: reduce)");

  /* Two audiences, two navigations.

     NAV is the public site, and it is what nearly everyone sees: every
     map with its comps, the overall comps, and the teams. Nothing on it
     asks a fan to submit, review or label anything.

         Meta · Comps · Matches · Tiers · Teams

     The Draft Lab page is parked: it still works by URL, but
     nothing links to it until it is ready to come back.

     ADMIN_NAV is the pipeline, in the order an admin works it. It is
     shown only on the admin pages themselves (P.ADMIN_PAGES), and the
     public chrome links to it only when this browser is in admin mode.

         Dashboard · Games · Submit · Review · Stats

     RAIL is the admin overflow menu — the remaining operator tools —
     and is never a second public navigation. */
  /* Five fan destinations, each named for the question it answers:
     what is winning (Meta, the home page), what teams run (Comps), how
     heroes do (Hero: pick, win and ban rates, and the tier list), what to play (Draft — and Versus, under Teams),
     who is who (Teams) and what happened (Matches).
     Tiers and Matches were reachable only through links inside other
     pages; a destination nobody can find from the header is one most
     people never reach. */
  const NAV = [
    { href: "index.html", label: "Meta", note: "What's winning right now: top heroes, bans, best comp per map",
      match: ["index.html", "", "game.html", "map.html"] },
    { href: "stats.html", label: "Comps", note: "Every map: how often it is played and what teams run on it",
      match: ["stats.html", "meta.html"] },
    { href: "series.html", label: "Matches", note: "Results, series by series",
      match: ["series.html"] },
    { href: "tiers.html", label: "Hero", note: "Every hero's pick, win and ban rate, and the S–D tier list",
      match: ["tiers.html", "hero.html"] },
    /* Order on the owner's word (2026-12-05, later): Meta, Comps, Matches, Tiers, Teams.
       Tiers became Hero, a hero statistics page, on 2026-12-06. */
    { href: "teams.html", label: "Teams", note: "Every team, what they run, and head-to-head",
      match: ["teams.html", "team.html", "versus.html"] },
  ];
  P.PUBLIC_NAV = NAV;

  const ADMIN_NAV = [
    { href: "admin.html", label: "Dashboard", match: ["admin.html"] },
    { href: "games.html", label: "Games", match: ["games.html"] },
    { href: "submit.html", label: "Submit", match: ["submit.html"] },
    { href: "review.html", label: "Review", match: ["review.html"], pip: "review" },
    { href: "stats.html", label: "Stats", match: ["stats.html"] },
  ];

  const RAIL = [
    { href: "index.html", label: "Public site", note: "Maps and comps, as fans see them",
      match: [] },
    { href: "label.html", label: "Name the heroes", note: "Teach the tracker a new hero",
      match: ["label.html"] },
    { href: "tools.html", label: "Tools & diagnostics", note: "For operators",
      match: ["tools.html"] },
    { href: "sheet-sync.html", label: "Source health", note: "The spreadsheet import and its review queue",
      match: ["sheet-sync.html"] },
    { href: "calibrate.html", label: "Calibrate", note: "Teach the tracker a new HUD",
      match: ["calibrate.html"] },
    { href: "guide.html", label: "Guides", note: "Every task, walked through",
      match: ["guide.html"] },
    { href: "how-it-works.html", label: "How it works", note: "In plain language",
      match: ["how-it-works.html"] },
  ];

  /* --------------------------------------------------------- header */
  function buildHeader() {
    const here = location.pathname.split("/").pop() || "index.html";
    const counts = P.games ? P.games.counts() : { review: 0 };
    const adminPage = P.isAdminPage();
    const items = adminPage ? ADMIN_NAV : NAV;

    const link = (n) => {
      const cur = n.match.indexOf(here) >= 0;
      const pip = n.pip === "review" && counts.review
        ? '<span class="pip" aria-hidden="true">' + counts.review + "</span>" +
          '<span class="visually-hidden">' + counts.review + " waiting</span>"
        : "";
      return '<a href="' + n.href + '"' + (cur ? ' aria-current="page"' : "") +
        (n.note ? ' title="' + esc(n.note) + '"' : "") + ">" +
        esc(n.label) + pip + (n.note ? '<small class="nav__note">' + esc(n.note) + "</small>" : "") + "</a>";
    };

    const rail = adminPage
      ? '<p class="nav__sep" aria-hidden="true">More</p>' +
        RAIL.map((r) =>
          '<a class="nav--secondary" href="' + r.href + '"' +
          (r.match.indexOf(here) >= 0 ? ' aria-current="page"' : "") + ">" +
          esc(r.label) + "</a>").join("")
      : P.isAdmin()
        ? '<a class="nav--admin" href="admin.html">Admin</a>'
        : "";
    const moreMenu = adminPage
      ? '<details class="more" id="more-menu">' +
          '<summary aria-label="More destinations">More</summary>' +
          '<div class="more__panel">' +
            RAIL.map((r) =>
              '<a href="' + r.href + '"' +
              (r.match.indexOf(here) >= 0 ? ' aria-current="page"' : "") + ">" +
              esc(r.label) + "<small>" + esc(r.note) + "</small></a>").join("") +
            '<span class="more__sep" aria-hidden="true"></span>' +
            '<a href="styleguide.html">Design system<small>Every component, in one place</small></a>' +
          "</div>" +
        "</details>"
      : "";

    const hdr = document.createElement("header");
    hdr.className = "hdr";
    hdr.innerHTML =
      '<div class="hdr__in">' +
        '<a class="brand" href="' + (adminPage ? "admin.html" : "index.html") + '">' +
          /* The sparrow, drawn by desktop/build_icon.py, which also
             writes the favicon and the app icons. */
          '<span class="brand__mark" aria-hidden="true">' + BRAND_MARK + "</span>" +
          '<span class="brand__name"><span class="brand__word"><span class="brand__org">STAT</span> SPARROW</span>' +
            (adminPage ? "<small>admin</small>" : "") + "</span>" +
        "</a>" +
        /* On a phone the overflow destinations join the same sheet;
           at desktop widths CSS hides them and the <details> menu in
           hdr__tools carries them — one list per breakpoint, never two. */
        '<nav class="nav" id="nav" aria-label="Primary">' + items.map(link).join("") + rail +
        "</nav>" +
        '<div class="hdr__tools">' + moreMenu +
          /* Search is off for now (owner, 2026-12-06): buildSearch is kept
             for when it comes back, but no button opens it. */
          (adminPage ? "" : '<button class="btn btn--ghost btn--sm help-btn" id="help-btn" aria-haspopup="dialog" ' +
            'aria-label="Help" title="Help (press ?)">' +
            '<span aria-hidden="true" class="help-btn__q">?</span><span class="u-nowrap help-btn__w">Help</span></button>') +
          '<button class="btn btn--ghost btn--sm nav-toggle" id="nav-toggle" ' +
            'aria-expanded="false" aria-controls="nav">Menu</button>' +
        "</div>" +
      "</div>";

    const skip = document.querySelector(".skip-link");
    if (skip) skip.after(hdr); else document.body.prepend(hdr);

    /* One quiet provenance line, not a scrolling marquee — for admins.
       On the public pages it read "77 maps indexed · 1 with comps" above
       a Comps page listing 1,306 comps: the strip counts the pipeline's
       broadcast reads, which is an operator's question. A fan's version
       of it (where the data comes from, when it was last generated) is
       in the footer and behind each page's ⓘ source badge. */
    const line = P.isAdmin() || P.isAdminPage() ? buildDataline() : null;
    let tail = hdr;
    if (line) { hdr.after(line); tail = line; }

    /* Demo data must never be mistakable for production. The provenance
       line says so in words; this bar says so at a glance. It renders
       only when the loaded export says so, so it cannot be left on by
       accident. */
    if (P.pub && P.pub.meta && P.pub.meta.demo) {
      const ribbon = document.createElement("div");
      ribbon.className = "slab slab--amber";
      ribbon.setAttribute("role", "note");
      ribbon.style.cssText =
        "padding:10px var(--s-5);border-radius:0;border-left:0;border-right:0;border-top:0";
      ribbon.innerHTML = '<p><span class="trust" data-trust="demo">Demo data</span> ' +
        "Every team, score and composition on this build is a labelled fixture. " +
        "Production exports replace this dataset. " +
        '<a href="how-it-works.html">What that means →</a></p>';
      tail.after(ribbon);
    }

    const nav = hdr.querySelector("#nav");
    const toggle = hdr.querySelector("#nav-toggle");
    const more = hdr.querySelector("#more-menu");
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (more && more.open) {
        more.open = false;
        const s = more.querySelector("summary");
        if (s) s.focus();
        return;
      }
      if (nav.classList.contains("open")) {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
    /* A tap outside either sheet closes it — on a phone the toggle is
       the only other way out and it is easy to miss, and a <details>
       menu that stays open after you click the page feels broken. */
    document.addEventListener("click", (e) => {
      if (more && more.open && !more.contains(e.target)) more.open = false;
      if (!nav.classList.contains("open")) return;
      if (nav.contains(e.target) || toggle.contains(e.target)) return;
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    });
  }

  /* ------------------------------------------------------- dataline
     Where the dataset stands, said once and quietly. This replaces the
     scrolling broadcast ticker that used to sit under the header: the
     facts were worth keeping, the marquee was not. It does not move, it
     does not repeat itself, and it costs one 30px row.

         ● Production dataset · Updated 1d ago · 8 published compositions

     Every value is READ FROM THE EXPORT. There is no placeholder copy
     in here, and if the dataset has too little to say the line is not
     rendered at all rather than printing a row of dashes — an invented
     status line would be the most visible lie on the site. */
  function buildDataline() {
    const D = P.pub;
    if (!D) return null;
    const items = [];
    const push = (value, opt) => {
      const o = opt || {};
      items.push('<span class="dataline__item"' +
        (o.tone ? ' data-tone="' + o.tone + '"' : "") + ">" +
        (o.dot === false ? "" : '<span class="dataline__dot" aria-hidden="true"></span>') +
        (o.strong ? "<b>" + esc(value) + "</b>" : esc(value)) + "</span>");
    };

    const demo = !!(D.meta && D.meta.demo);
    push(demo ? "Demo fixture" : "Production dataset",
      { tone: demo ? "warn" : "ok", strong: true });

    const gen = P.dataAge();
    if (gen) {
      /* The word "stale" is added, not implied by the colour: a person
         who cannot see the amber still learns the same fact. */
      const stale = P.isStale(24);
      push("Updated " + (P.fmtRel(gen) || P.fmtDateTime(gen)) + (stale ? " · stale" : ""),
        { dot: false, tone: stale ? "warn" : "" });
    }

    /* current patch: newest entry in the exported patch list, or nothing */
    const patches = ((D.patches && D.patches.length) ? D.patches
      : ((window.OWCS_PATCHES || {}).patches || []).map((x) => ({ id: x.id, name: x.name, from: x.owcsFrom || x.date }))).slice()
      .sort((a, b) => String(b.from || "").localeCompare(String(a.from || "")));
    if (patches[0]) push("Patch " + (patches[0].name || patches[0].id), { dot: false });

    const comps = P.publishedComps();
    if (!P.isAdminPage()) {
      /* The public line counts what a fan can use: maps and comps. The
         pipeline's queue (review, processing) is admin business. */
      if (P.mapFeed) {
        const maps = P.mapFeed.maps();
        push(maps.length + " map" + (maps.length === 1 ? "" : "s") + " indexed", { dot: false });
        const read = maps.filter(P.mapFeed.hasComp).length;
        push(read + " with comps", { dot: false });
      } else {
        push(comps.length + " published line-up" + (comps.length === 1 ? "" : "s"), { dot: false });
      }
    } else {
      push(comps.length + " published composition" + (comps.length === 1 ? "" : "s"),
        { dot: false });
    }

    if (P.games && P.isAdminPage()) {
      const c = P.games.counts();
      /* The TOTAL is only honest on a page that loaded the working record
         (assets/js/data.js). Pages that do not — teams, stats — cannot see
         the capture runs that never became a match, so the same sentence
         read "1 of 254 games published" on the dashboard and "1 of 252" on
         teams: one strip, two totals, on a site whose whole claim is that
         it does not state what it cannot back. Where the denominator is
         not knowable, the strip states the numerator alone rather than a
         number that is quietly wrong. */
      if (P.work) {
        push(c.published + " of " + c.total + " games published", { dot: false });
      } else {
        push(c.published + " published game" + (c.published === 1 ? "" : "s"),
          { dot: false });
      }
      if (c.review) push(c.review + " waiting on review", { tone: "warn" });
      if (c.working) push(c.working + " processing", { tone: "live" });
    }

    if (items.length < 3) return null;
    const el = document.createElement("div");
    el.className = "dataline";
    el.setAttribute("aria-label", "Dataset status");
    el.innerHTML = '<div class="dataline__in">' + items.join("") +
      "</div>";
    return el;
  }

  /* --------------------------------------------------------- search
     Substring matching was the wrong tool for this index: an operator who
     remembers "qadsia" or types "midseson" got nothing back, and every
     result looked identical, so picking the right game out of sixty-seven
     meant reading sixty-seven near-identical strings. Fuse.js (Apache-2.0,
     github.com/krisk/Fuse) does the matching now — typo-tolerant, weighted
     so a team's name outranks the tournament it played in — and each row
     carries the thing it is: the hero's portrait, the team's crest, the
     game's state chip. Without Fuse it falls back to the substring scorer,
     so search still works with the vendor file missing. */
  function buildSearch() {
    const items = [];
    const add = (it) => items.push(it);

    const adminPage = P.isAdminPage();
    if (P.games) {
      P.games.all().filter((g) => adminPage || g.state === "published").forEach((g) => {
        const a = P.team(g.teamA), b = P.team(g.teamB);
        const st = P.STATE_WORDS[g.state] || { label: g.state };
        add({
          type: "game", label: g.title, sub: g.tournamentName || "",
          href: g.href, state: g.state, badge: st.label,
          mark: (a || b)
            ? '<span class="palette__vs">' + P.teamMark(a) + P.teamMark(b) + "</span>"
            : "",
          terms: [g.title, a && a.name, a && a.code, b && b.name, b && b.code,
            g.tournamentName].filter(Boolean).join(" "),
        });
      });
    }
    P.teams().forEach((t) => add({
      type: "team", label: t.name, sub: P.regionName(t.region),
      href: "team.html?id=" + encodeURIComponent(t.id),
      mark: '<span class="palette__mark">' + P.teamMark(t) + "</span>",
      terms: [t.name, t.code, (t.aliases || []).join(" ")].join(" "),
    }));
    P.heroes().forEach((h) => add({
      type: "hero", label: h.name, sub: h.role || "",
      href: "hero.html?id=" + encodeURIComponent(h.id),
      mark: '<span class="palette__mark">' + P.heroFace(h, 32) + "</span>",
      terms: [h.name, h.id, h.role].filter(Boolean).join(" "),
    }));
    (P.maps ? P.maps() : []).forEach((m) => add({
      type: "map", label: m.name, sub: m.mode || "",
      href: "index.html?map=" + encodeURIComponent(m.id),
      terms: [m.name, m.mode, m.id].filter(Boolean).join(" "),
    }));

    const PUBLIC_PAGES = [
      ["Maps", "index.html", "Every map, map by map, with both comps"],
      ["Comps", "stats.html", "Most-run comps and hero picks"],
      ["Heroes", "stats.html?tab=heroes", "Pick rates by hero"],
      ["Hero", "tiers.html", "Every hero's pick, win and ban rate by role, map and region; the S–D tier list"],
      ["Tier list", "tiers.html?view=tiers", "S–D hero tiers map by map, by date"],
      ["Versus", "versus.html", "Any two teams head to head: odds, maps, form, meetings"],
      ["Meta explorer", "meta.html", "Filter time-weighted VOD usage and spreadsheet history"],
      ["Scout a team", "meta.html?tab=scout", "Last 5 or 10 maps: comfort, bans, heroes, comps"],
      ["Teams", "teams.html", "Every org, with its mark"],
      ["Series", "series.html", "Every series the community spreadsheet documents"],
    ];
    const ADMIN_PAGES = [
      ["Admin dashboard", "admin.html", "Where the pipeline stands"],
      ["Games", "games.html", "Every game, whatever state it is in"],
      ["Submit a game", "submit.html", "Paste a broadcast link"],
      ["Review", "review.html", "Confirm or correct detections"],
      ["Name the heroes", "label.html", "Teach the tracker a new hero, one card at a time"],
      ["Tools & diagnostics", "tools.html", "For operators"],
      ["Source health", "sheet-sync.html", "Spreadsheet import, reconciliation, review queue"],
      ["Calibrate a broadcast", "calibrate.html", "Teach the tracker a new HUD"],
      ["Guides", "guide.html", "Step-by-step walkthroughs for every task"],
      ["Guide: submit a game", "guide.html#submit", "From a pasted link to a queued job"],
      ["Guide: review detections", "guide.html#review", "The human gates, in order"],
      ["Guide: publish", "guide.html#publish", "Promote reviewed detections and export"],
      ["Guide: when something is blocked", "guide.html#troubleshoot", "Each blocked state and the next command"],
      ["Design system", "styleguide.html", "Every component, chip and evidence state"],
    ];
    PUBLIC_PAGES.concat(P.isAdmin() ? ADMIN_PAGES : []).forEach((r) => add({ type: "page", label: r[0], sub: r[2], href: r[1],
      terms: r[0] + " " + r[2] }));

    /* Weights encode what people actually search by: the name of the thing
       first, what it belongs to second. `ignoreLocation` matters because a
       team code sits at the end of a game title, not the start. */
    let fuse = null;
    if (typeof window.Fuse === "function") {
      try {
        fuse = new window.Fuse(items, {
          includeScore: true,
          ignoreLocation: true,
          threshold: 0.38,
          keys: [{ name: "label", weight: 0.6 }, { name: "terms", weight: 0.3 },
                 { name: "sub", weight: 0.1 }],
        });
      } catch (err) { fuse = null; }
    }

    /* Plural heads a group of them; singular labels one row. */
    const KIND = { game: "Games", team: "Teams", hero: "Heroes", map: "Maps", page: "Go to" };
    const ONE = { game: "Game", team: "Team", hero: "Hero", map: "Map", page: "Page" };
    const wrap = document.createElement("div");
    wrap.className = "palette";
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="palette__scrim" data-close></div>' +
      '<div class="palette__box" role="dialog" aria-modal="true" aria-label="Search">' +
        '<div class="palette__field">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" ' +
            'stroke-width="2" stroke-linecap="round">' +
            '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 4.5 4.5"/></svg>' +
          '<input type="search" id="palette-input" autocomplete="off" spellcheck="false" ' +
            'placeholder="Search games, teams, heroes, maps…" role="combobox" ' +
            'aria-expanded="true" aria-controls="palette-list" aria-autocomplete="list">' +
        "</div>" +
        '<ul class="palette__list" id="palette-list" role="listbox" aria-label="Results"></ul>' +
        '<p class="palette__hint"><kbd>↑</kbd><kbd>↓</kbd> move · <kbd>↵</kbd> open · ' +
          "<kbd>esc</kbd> close</p>" +
      "</div>";
    document.body.appendChild(wrap);

    const input = wrap.querySelector("#palette-input");
    const list = wrap.querySelector("#palette-list");
    let shown = [], cursor = 0, lastFocus = null;

    const substring = (q) => {
      const scored = [];
      items.forEach((it) => {
        const i = (it.label + " " + it.terms).toLowerCase().indexOf(q);
        if (i >= 0) scored.push({ it: it, s: i + (it.type === "page" ? 2 : 0) });
      });
      return scored.sort((a, b) => a.s - b.s).map((r) => r.it);
    };

    function results(query) {
      if (!query) {
        /* An empty palette is a launcher, not an empty state: the places
           worth going, plus whatever is actually waiting on a person. */
        const attention = P.games && adminPage
          ? P.games.all().filter((g) => g.state === "review" || g.state === "blocked").slice(0, 4)
          : [];
        const quick = items.filter((it) => it.type === "page").slice(0, 8);
        return attention
          .map((g) => items.find((it) => it.href === g.href))
          .filter(Boolean)
          .concat(quick)
          .slice(0, 10);
      }
      if (fuse) return fuse.search(query, { limit: 14 }).map((r) => r.item);
      return substring(query.toLowerCase()).slice(0, 14);
    }

    function render(q) {
      const query = q.trim();
      shown = results(query);
      cursor = 0;
      if (!shown.length) {
        list.innerHTML = '<li class="palette__empty">Nothing matches “' + esc(q) +
          "”. Try a team, a hero or a map.</li>";
        return;
      }
      let lastKind = null;
      list.innerHTML = shown.map((it, i) => {
        const head = it.type !== lastKind && !query
          ? '<li class="palette__group" role="presentation">' + esc(KIND[it.type] || it.type) + "</li>"
          : "";
        lastKind = it.type;
        return head +
          '<li role="option" id="p-opt-' + i + '" aria-selected="' + (i === 0) + '" ' +
          'class="palette__row' + (i === 0 ? " on" : "") + '" data-href="' + esc(it.href) + '">' +
          (it.mark || '<span class="palette__mark palette__mark--kind">' +
            esc((KIND[it.type] || "?").slice(0, 1)) + "</span>") +
          '<span class="palette__text"><span class="l">' + esc(it.label) + "</span>" +
          (it.sub ? '<span class="s">' + esc(it.sub) + "</span>" : "") + "</span>" +
          (it.state ? P.stateChip(it.state) : '<span class="k">' + esc(ONE[it.type] || it.type) + "</span>") +
          "</li>";
      }).join("");
    }
    function move(d) {
      if (!shown.length) return;
      cursor = (cursor + d + shown.length) % shown.length;
      /* Group headings are list items too, so the cursor walks the rows
         themselves rather than every child of the list. */
      P.$$(".palette__row", list).forEach((el, i) => {
        const on = i === cursor;
        el.classList.toggle("on", on);
        el.setAttribute("aria-selected", on ? "true" : "false");
        if (on) el.scrollIntoView({ block: "nearest" });
      });
      input.setAttribute("aria-activedescendant", "p-opt-" + cursor);
    }
    function open() {
      lastFocus = document.activeElement;
      wrap.hidden = false;
      document.documentElement.classList.add("palette-open");
      input.value = "";
      render("");
      input.focus();
    }
    function close() {
      wrap.hidden = true;
      document.documentElement.classList.remove("palette-open");
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }
    const go = (i) => { if (shown[i]) location.href = shown[i].href; };

    input.addEventListener("input", () => render(input.value));
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
      else if (e.key === "Enter") { e.preventDefault(); go(cursor); }
      else if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "Tab") {
        /* the dialog holds focus: one input, so Tab cycles back to it */
        e.preventDefault();
      }
    });
    list.addEventListener("click", (e) => {
      const row = e.target.closest("[data-href]");
      if (row) location.href = row.dataset.href;
    });
    wrap.addEventListener("click", (e) => {
      if (e.target.dataset.close !== undefined) close();
    });
    const btn = document.getElementById("search-btn");
    if (btn) btn.addEventListener("click", open);
    document.addEventListener("keydown", (e) => {
      if (!wrap.hidden) return;
      const typing = /^(input|textarea|select)$/i.test(e.target.tagName || "") ||
        e.target.isContentEditable;
      if ((e.key === "/" && !typing) || ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey))) {
        e.preventDefault();
        open();
      }
    });
  }

  /* --------------------------------------------------------- footer */
  function buildFooter() {
    const gen = P.dataAge();
    const stale = P.isStale(24);
    const fresh = P.freshness ? P.freshness() : [];
    const f = document.createElement("footer");
    f.className = "ftr";
    f.innerHTML =
      '<div class="ftr__in">' +
        '<div><h2 class="ftr__brand"><span class="brand__mark" aria-hidden="true">' + BRAND_MARK + "</span>" +
          '<span class="brand__word"><span class="brand__org">STAT</span> SPARROW</span></h2>' +
        "</div>" +
        "<div><h2>Explore</h2><ul>" +
          '<li><a href="index.html">Meta</a></li>' +
          '<li><a href="stats.html">Comps</a></li>' +
          '<li><a href="series.html">Matches</a></li>' +
          '<li><a href="stats.html?tab=heroes">Heroes</a></li>' +
          '<li><a href="tiers.html">Hero</a></li>' +
          '<li><a href="teams.html">Teams</a></li>' +
          '<li><a href="versus.html">Versus</a></li>' +
          '<li><a href="meta.html">Meta explorer</a></li>' +
        "</ul></div>" +
        (P.isAdmin()
          ? "<div><h2>Admin</h2><ul>" +
              '<li><a href="admin.html">Dashboard</a></li>' +
              '<li><a href="games.html">Games</a></li>' +
              '<li><a href="submit.html">Submit a game</a></li>' +
              '<li><a href="review.html">Review</a></li>' +
              '<li><a href="label.html">Name the heroes</a></li>' +
            "</ul></div>" +
            "<div><h2>Operators</h2><ul>" +
              '<li><a href="guide.html">Guides — every step, walked through</a></li>' +
              '<li><a href="tools.html">Tools &amp; diagnostics</a></li>' +
              '<li><a href="sheet-sync.html">Source health</a></li>' +
              '<li><a href="calibrate.html">Calibrate a broadcast</a></li>' +
              '<li><a href="styleguide.html">Design system</a></li>' +
              '<li><a href="how-it-works.html#run-it-yourself">Run your own copy</a></li>' +
              '<li><a href="index.html?admin=0">Leave admin mode</a></li>' +
            "</ul></div>"
          : "") +
      "</div>" +
      '<div class="ftr__in ftr__meta">' +
        /* Per-source refresh times are for admins; fans see none
           (owner, 2026-12-05). The list stays in the page, hidden, for the
           live staleness check (tests/browser/live.mjs). Help still says
           when the data last updated. */
        (fresh.length
          ? '<ul class="ftr__fresh" aria-label="How current each data source is"' + (P.isAdmin() ? "" : " hidden") + ">" + fresh.map((x) =>
              '<li data-source="' + esc(x.id) + '"' + (x.stale ? ' data-stale="true"' : "") + ">" +
              '<span class="ftr__src">' + esc(x.label) + "</span> " +
              '<time datetime="' + esc(x.at) + '" title="' + esc(P.fmtDateTime(x.at)) + '">' +
              esc(new Date(x.at).getTime() > Date.now() ? "just now" : P.fmtRel(x.at) || P.fmtDateTime(x.at)) + "</time>" +
              (x.checked !== x.at ? " · checked " + esc(P.fmtRel(x.checked) || P.fmtDateTime(x.checked)) : "") +
              (x.stale ? ' <b class="ftr__stale">stale: no refresh in over ' + x.staleAfterHours + "h</b>" : "") +
              "</li>").join("") + "</ul>"
          : "<span>Data generated " + esc(gen ? P.fmtDateTime(gen) : "—") + "</span>" +
            (stale ? '<span style="color:var(--amber)">dataset older than 24h</span>' : "")) +
        "<span>Independent fan project · not affiliated with Blizzard or the OWCS</span>" +
        (P.isAdmin() ? "" : '<a class="ftr__admin" href="admin.html" rel="nofollow">Admin</a>') +
      "</div>";
    document.body.appendChild(f);
  }

  /* No reveal-on-scroll: content is simply there. Kept as a no-op for
     the page scripts that still call it. */
  function initReveals() {
    if (!reduced) document.documentElement.classList.add("motion-on");
  }
  P.observeReveals = P.observeReveals || function () {};

  /* ------------------------------------------------ rows that scroll
     A segmented control wider than the screen scrolls sideways. It now
     says so — a fade on whichever end has more behind it (owcs.css,
     `.seg[data-clip]`) — and the chosen option is always scrolled into
     view, so "Japan" selected is never "Japan" hidden off the right
     edge. Segs are rendered by page scripts after boot, so one observer
     re-checks whenever the page changes, at most once a frame. */
  function initScrollRows() {
    /* Measure, then write: reading a row's widths after writing another
       row's data-clip would force a fresh style + layout pass per row. */
    const want = (el) => {
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 1) return null;
      const atStart = el.scrollLeft <= 1, atEnd = el.scrollLeft >= max - 1;
      return atStart ? "end" : atEnd ? "start" : "both";
    };
    const apply = (el, v) => {
      if (el.getAttribute("data-clip") === v) return;
      if (v === null) el.removeAttribute("data-clip"); else el.setAttribute("data-clip", v);
    };
    const clip = (el) => apply(el, want(el));
    const seen = new WeakSet();
    let queued = false;
    const scan = () => {
      queued = false;
      const els = Array.prototype.slice.call(document.querySelectorAll(".seg"));
      const scrollTo = [];
      els.forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        el.addEventListener("scroll", () => clip(el), { passive: true });
        const on = el.querySelector('[aria-pressed="true"],[aria-selected="true"],[aria-current]');
        if (on && el.scrollWidth > el.clientWidth) scrollTo.push([el, Math.max(0, on.offsetLeft - el.clientWidth / 3)]);
      });
      scrollTo.forEach((x) => { x[0].scrollLeft = x[1]; });
      const states = els.map(want);
      els.forEach((el, i) => apply(el, states[i]));
    };
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(scan); } };
    queue();
    addEventListener("resize", queue, { passive: true });
    if (window.MutationObserver) new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
    document.addEventListener("click", (e) => {
      const b = e.target.closest && e.target.closest(".seg button, .seg a");
      if (b && b.scrollIntoView) b.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  /* ---------------------------------------------------------- visits
     A visit counter for the Help dialog. The site is static, so the
     counts live in Abacus (abacus.jasoncameron.dev, a free key/value
     counter with CORS). A device counts once per place every 6 hours:
     localStorage remembers when this device last counted from each time
     zone, so a reload or a second page within 6 hours does not count,
     and the same device in a different place does. The place is read
     from the browser's time zone, never an IP lookup, and is bucketed
     into the OWCS regions so the breakdown means something here.
     Local copies (file://, localhost) never touch the network. */
  const VISIT_NS = "owcscomp-tracker";
  const VISIT_API = "https://abacus.jasoncameron.dev/";
  const VISIT_GAP = 6 * 3600000;
  const VISIT_SEEN = "owcs.visits.v1";
  const VISIT_CACHE = "owcs.visits.cache.v1";
  const VISIT_REGIONS = [
    ["na", "North America"], ["sa", "South America"], ["emea", "EMEA"],
    ["korea", "Korea"], ["japan", "Japan"], ["china", "China"],
    ["pacific", "Pacific"], ["asia", "Rest of Asia"], ["other", "Elsewhere"],
  ];
  const TZ_SA = /^(America\/(Argentina\/|Buenos_Aires|Catamarca|Cordoba|Jujuy|Mendoza|Rosario|Sao_Paulo|Santiago|Punta_Arenas|Lima|Bogota|Caracas|La_Paz|Montevideo|Asuncion|Guayaquil|Cayenne|Paramaribo|Guyana|Fortaleza|Recife|Belem|Manaus|Bahia|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Porto_Acre|Eirunepe|Araguaina|Maceio|Santarem|Noronha)|Brazil\/|Chile\/)/;
  const TZ_ME = /^Asia\/(Dubai|Riyadh|Qatar|Tehran|Jerusalem|Tel_Aviv|Baghdad|Kuwait|Bahrain|Amman|Beirut|Damascus|Muscat|Aden|Istanbul|Tbilisi|Yerevan|Baku|Nicosia|Famagusta|Gaza|Hebron)$/;
  const TZ_CN = /^(Asia\/(Shanghai|Chongqing|Chungking|Harbin|Urumqi|Kashgar|Hong_Kong|Macau|Macao)|PRC|Hongkong)$/;
  const TZ_PAC = /^(Australia\/|Pacific\/|Antarctica\/|NZ|Asia\/(Manila|Singapore|Bangkok|Jakarta|Kuala_Lumpur|Kuching|Ho_Chi_Minh|Saigon|Taipei|Makassar|Ujung_Pandang|Jayapura|Pontianak|Phnom_Penh|Vientiane|Yangon|Rangoon|Brunei|Dili)$)/;
  const visitRegion = (tz) => {
    if (!tz) return "other";
    if (tz === "Asia/Seoul" || tz === "ROK") return "korea";
    if (tz === "Asia/Tokyo" || tz === "Japan") return "japan";
    if (TZ_CN.test(tz)) return "china";
    if (tz === "Pacific/Honolulu" || /^(US|Canada|Mexico)\//.test(tz)) return "na";
    if (TZ_PAC.test(tz)) return "pacific";
    if (TZ_SA.test(tz)) return "sa";
    if (/^America\//.test(tz)) return "na";
    if (TZ_ME.test(tz) || /^(Europe|Africa|Atlantic|Arctic)\//.test(tz) ||
        /^(GB|Eire|Iceland|Turkey|Israel|Egypt|Iran|Portugal|Poland|Libya)$/.test(tz)) return "emea";
    if (/^(Asia|Indian)\//.test(tz)) return "asia";
    return "other";
  };
  P.visitRegion = visitRegion;
  /* Whether this copy of the site may call outside services: not from a
     local copy (file://, localhost or a LAN address), which is also how
     the test suites serve it, so they never add to the count. */
  const netOk = () => {
    if (!/^https?:$/.test(location.protocol)) return false;
    return !/^(localhost|127\.|0\.0\.0\.0|\[::1\]|192\.168\.|10\.)/.test(location.hostname);
  };
  const visits = { total: null, regions: {}, mine: null, counted: false, next: null, at: 0, loading: null, pending: null };
  const abacus = (verb, key) => fetch(VISIT_API + verb + "/" + VISIT_NS + "/" + key,
    { cache: "no-store", keepalive: verb === "hit", credentials: "omit", referrerPolicy: "no-referrer" })
    .then((r) => (r.status === 404 ? { value: 0 } : r.ok ? r.json() : null))
    .then((j) => (j && typeof j.value === "number" ? j.value : null))
    .catch(() => null);
  const readSeen = () => {
    try { return JSON.parse(localStorage.getItem(VISIT_SEEN) || "{}") || {}; } catch (e) { return null; }
  };
  function countVisit() {
    let tz = "";
    try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* none */ }
    visits.mine = visitRegion(tz);
    if (P.isAdminPage() || !netOk()) return;
    const seen = readSeen();
    if (!seen) return;           /* no storage: it could not tell a repeat, so it does not count */
    const now = Date.now();
    Object.keys(seen).forEach((k) => { if (!(now - Number(seen[k]) < VISIT_GAP)) delete seen[k]; });
    const place = tz || visits.mine;
    if (seen[place]) {
      visits.next = Number(seen[place]) + VISIT_GAP;
      try { localStorage.setItem(VISIT_SEEN, JSON.stringify(seen)); } catch (e) { /* fine */ }
      return;
    }
    seen[place] = now;
    try { localStorage.setItem(VISIT_SEEN, JSON.stringify(seen)); } catch (e) { return; }
    visits.counted = true;
    visits.next = now + VISIT_GAP;
    visits.pending = Promise.all([abacus("hit", "visits"), abacus("hit", "visits-" + visits.mine)])
      .then((v) => {
        if (v[0] != null) visits.total = v[0];
        if (v[1] != null) visits.regions[visits.mine] = v[1];
      });
  }
  /* Every region's count, once a page load (or once in 5 minutes across
     pages, from sessionStorage), so opening Help twice costs nothing. */
  function loadVisits() {
    if (visits.loading) return visits.loading;
    if (!netOk()) return (visits.loading = Promise.resolve(false));
    let cached = null;
    try { cached = JSON.parse(sessionStorage.getItem(VISIT_CACHE) || "null"); } catch (e) { cached = null; }
    const merge = (total, regions) => {
      /* A count read earlier can only be lower than the truth: keep the higher. */
      if (total != null) visits.total = Math.max(visits.total || 0, total);
      Object.keys(regions).forEach((k) => {
        if (regions[k] != null) visits.regions[k] = Math.max(visits.regions[k] || 0, regions[k]);
      });
    };
    if (cached && Date.now() - cached.at < 5 * 60000 && !visits.counted) {
      merge(cached.total, cached.regions || {});
      visits.at = cached.at;
      return (visits.loading = Promise.resolve(true));
    }
    visits.loading = Promise.resolve(visits.pending)
      .then(() => Promise.all([abacus("get", "visits")]
        .concat(VISIT_REGIONS.map((r) => abacus("get", "visits-" + r[0])))))
      .then((v) => {
        if (v.every((x) => x == null)) return false;
        const regions = {};
        VISIT_REGIONS.forEach((r, i) => { regions[r[0]] = v[i + 1]; });
        merge(v[0], regions);
        visits.at = Date.now();
        try {
          sessionStorage.setItem(VISIT_CACHE, JSON.stringify({ at: visits.at, total: visits.total, regions: visits.regions }));
        } catch (e) { /* fine */ }
        return true;
      });
    return visits.loading;
  }
  const VISIT_STEPS = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000];
  const nextMilestone = (n) => VISIT_STEPS.find((m) => m > n) || Math.pow(10, Math.ceil(Math.log10(n + 1)));
  const fmtLeft = (ms) => {
    const m = Math.max(1, Math.ceil(ms / 60000));
    return m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + "m";
  };
  const reduceMotion = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* The Help dialog's visits panel: the total counts up when it opens; a
     region's bar, hovered or tapped, puts that region's count in the big
     number, and tapping it again (or the number) goes back to the total. */
  function visitsPanel(root) {
    const numEl = root.querySelector(".visits__n");
    const ofEl = root.querySelector(".visits__of");
    const barsEl = root.querySelector(".visits__bars");
    const meEl = root.querySelector(".visits__me");
    const goalEl = root.querySelector(".visits__goal");
    let shown = 0, raf = 0, picked = null, ticker = 0;
    const tween = (to) => {
      cancelAnimationFrame(raf);
      if (to == null) { numEl.textContent = "—"; shown = 0; return; }
      const from = shown;
      if (reduceMotion() || from === to) { shown = to; numEl.textContent = to.toLocaleString(); return; }
      const t0 = performance.now(), dur = Math.min(1100, 450 + Math.abs(to - from) * 2);
      const step = (t) => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        shown = Math.round(from + (to - from) * e);
        numEl.textContent = shown.toLocaleString();
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    const show = (id) => {
      const total = visits.total;
      barsEl.querySelectorAll(".visits__bar").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.region === picked));
        b.classList.toggle("is-peek", b.dataset.region === id && id !== picked);
      });
      root.classList.toggle("is-region", !!id);
      if (!id) {
        ofEl.textContent = "visits, all regions";
        tween(total);
        if (total != null) {
          const goal = nextMilestone(total), prev = VISIT_STEPS.filter((m) => m <= total).pop() || 0;
          goalEl.hidden = false;
          goalEl.querySelector("span").textContent = (goal - total).toLocaleString() + " more to reach " + goal.toLocaleString();
          goalEl.style.setProperty("--p", Math.round(((total - prev) / Math.max(1, goal - prev)) * 100) + "%");
        } else goalEl.hidden = true;
        return;
      }
      const name = (VISIT_REGIONS.find((r) => r[0] === id) || [id, id])[1];
      const n = visits.regions[id] || 0;
      const sum = VISIT_REGIONS.reduce((a, r) => a + (visits.regions[r[0]] || 0), 0);
      ofEl.textContent = name + (sum ? " · " + Math.round((n / sum) * 100) + "%" : "");
      goalEl.hidden = true;
      tween(n);
    };
    const paintMe = () => {
      if (!netOk()) { meEl.hidden = true; return; }
      meEl.hidden = false;
      const left = visits.next ? visits.next - Date.now() : 0;
      meEl.dataset.state = visits.counted ? "counted" : "wait";
      meEl.textContent = visits.counted ? "Your visit counted" :
        left > 0 ? "Counted · again in " + fmtLeft(left) : "Counted";
    };
    const paintBars = () => {
      const rows = VISIT_REGIONS.map((r) => ({ id: r[0], name: r[1], n: visits.regions[r[0]] || 0 }))
        .filter((r) => r.n > 0 || r.id === visits.mine)
        .sort((a, b) => b.n - a.n || (a.id === visits.mine ? -1 : 1));
      const max = Math.max(1, ...rows.map((r) => r.n));
      barsEl.hidden = visits.total == null;
      barsEl.innerHTML = rows.map((r, i) =>
        '<li><button type="button" class="visits__bar" data-region="' + r.id + '" aria-pressed="false"' +
          (r.id === visits.mine ? ' data-me="true"' : "") + ' style="--w:' + (r.n ? Math.max(3, (r.n / max) * 100) : 0).toFixed(1) +
          '%;--i:' + i + '">' +
          '<span class="visits__name">' + esc(r.name) + (r.id === visits.mine ? ' <b class="visits__you">You</b>' : "") + "</span>" +
          '<span class="visits__track" aria-hidden="true"><span class="visits__fill"></span></span>' +
          '<span class="visits__val">' + r.n.toLocaleString() + "</span></button></li>").join("");
    };
    barsEl.addEventListener("click", (e) => {
      const b = e.target.closest(".visits__bar");
      if (!b) return;
      picked = picked === b.dataset.region ? null : b.dataset.region;
      show(picked);
    });
    barsEl.addEventListener("mouseover", (e) => {
      const b = e.target.closest(".visits__bar");
      if (b && e.pointerType !== "touch" && matchMedia("(hover: hover)").matches) show(b.dataset.region);
    });
    barsEl.addEventListener("mouseleave", () => show(picked));
    barsEl.addEventListener("focusin", (e) => { const b = e.target.closest(".visits__bar"); if (b) show(b.dataset.region); });
    barsEl.addEventListener("focusout", (e) => { if (!barsEl.contains(e.relatedTarget)) show(picked); });
    numEl.addEventListener("click", () => { picked = null; show(null); });
    return {
      open() {
        shown = 0; picked = null;
        paintMe();
        clearInterval(ticker);
        ticker = setInterval(paintMe, 30000);
        root.classList.add("is-loading");
        numEl.textContent = netOk() ? "…" : "—";
        ofEl.textContent = "visits, all regions";
        goalEl.hidden = true;
        barsEl.hidden = true;
        loadVisits().then(() => {
          root.classList.remove("is-loading");
          paintBars();
          root.classList.remove("is-in");
          void root.offsetWidth;
          root.classList.add("is-in");
          show(null);
        });
      },
      close() { clearInterval(ticker); cancelAnimationFrame(raf); },
    };
  }

  /* The newest commit on the repo's main branch, for the Last updated
     details: when the site itself last changed on GitHub. Fetched the first
     time the details open, kept for 10 minutes across pages. */
  const GH_REPO = "cvree/OWCSComp.Tracker";
  const GH_CACHE = "owcs.gh.last.v1";
  let ghLoad = null;
  function lastCommit() {
    if (ghLoad) return ghLoad;
    if (!netOk()) return (ghLoad = Promise.resolve(null));
    try {
      const c = JSON.parse(sessionStorage.getItem(GH_CACHE) || "null");
      if (c && Date.now() - c.fetched < 10 * 60000) return (ghLoad = Promise.resolve(c));
    } catch (e) { /* none */ }
    ghLoad = fetch("https://api.github.com/repos/" + GH_REPO + "/commits?sha=main&per_page=1",
      { headers: { Accept: "application/vnd.github+json" }, credentials: "omit" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const c = j && j[0];
        const at = c && c.commit && ((c.commit.committer && c.commit.committer.date) || (c.commit.author && c.commit.author.date));
        if (!at) return null;
        const out = { at: at, href: c.html_url || ("https://github.com/" + GH_REPO + "/commits/main"), sha: String(c.sha || "").slice(0, 7), fetched: Date.now() };
        try { sessionStorage.setItem(GH_CACHE, JSON.stringify(out)); } catch (e) { /* fine */ }
        return out;
      })
      .catch(() => null);
    return ghLoad;
  }

  /* ------------------------------------------------------------- help
     One place that answers "what is this page for" and "what does that
     number mean". Every stat on the site is one of a dozen ideas; they
     were explained in a different paragraph on every page, or not at all. */
  const GLOSSARY = [
    ["pick", "Pick %", "How often teams ran this hero: the share of team-maps (each map counts once per team) where it was in the line-up."],
    ["win", "Win %", "The plain share of those maps that were won."],
    ["adj", "Adj. win", "Win rate weighed for who it was against and what was at stake: a win over a strong team, at a big event or deep in the bracket counts for more. Small samples are pulled toward 50%. 50% is average; above 55% is very good."],
    ["value", "Value", "Wins above what the matchups predicted. +2.0 means about two more wins than expected; negative means it lost more than it should have."],
    ["tier", "Tier S–D", "S defines the meta (picked a lot and winning), A is strong, B is solid, C is situational, D is rarely worth it right now. Tiers mix how often a hero is picked with how much its wins are worth."],
    ["ban", "Ban %", "The share of maps where a team banned this hero. Each team bans one hero per map, and the two bans are always from different roles."],
    ["trend", "▲ ▼ trend", "Change in pick % against the window of the same length just before, in percentage points. NEW means not picked in the previous window."],
    ["comp", "Comp / line-up", "The five heroes a team started a map with (1 tank, 2 damage, 2 support). Mid-map swaps are shown separately."],
    ["mostrun", "Most-run vs winning most", "Most-run is the comp played most often on that map. Winning most is the comp (run at least twice) with the best adjusted win, shown when it differs."],
    ["vsothers", "Vs others", "A comp's record against different comps only; mirror matches (same comp on both sides) are left out."],
    ["upset", "Upset / underdog", "A win where the model gave the winner under a 40% chance beforehand, from both teams' strength just before the map."],
    ["power", "Team power", "An Elo-style rating for every team, seeded by region and updated after every map. It is what \"expected\" and \"underdog\" are measured against."],
  ];
  P.GLOSSARY = GLOSSARY;

  function buildHelp() {
    if (P.isAdminPage()) return;
    const btn = document.getElementById("help-btn");
    if (!btn) return;
    const wrap = document.createElement("div");
    wrap.className = "palette help";
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="palette__scrim" data-close></div>' +
      '<div class="palette__box help__box" role="dialog" aria-modal="true" aria-labelledby="help-title" tabindex="-1">' +
        '<div class="help__hd"><h2 id="help-title">Help</h2>' +
          '<div class="help__acts">' +
          '<button type="button" class="btn btn--ghost btn--sm help-upd" id="help-upd" aria-expanded="false" aria-controls="help-fresh" hidden></button>' +
          '<button type="button" class="btn btn--ghost btn--sm" data-close aria-label="Close help">Close <kbd aria-hidden="true">Esc</kbd></button></div></div>' +
        '<div class="help__body">' +
          '<div class="help__fresh" id="help-fresh" hidden></div>' +
          '<section class="visits" id="help-visits" aria-labelledby="visits-h">' +
            '<div class="visits__hd"><h3 class="help__h" id="visits-h">Site visits</h3>' +
              '<span class="visits__me" hidden></span></div>' +
            '<div class="visits__big"><button type="button" class="visits__n" aria-live="polite" aria-label="Show all regions">—</button>' +
              '<span class="visits__of">visits, all regions</span></div>' +
            '<p class="visits__goal" hidden><span></span><i aria-hidden="true"></i></p>' +
            '<ol class="visits__bars" hidden></ol>' +
          "</section>" +
          '<h3 class="help__h">Where to go</h3><ul class="help__pages">' +
          NAV.map((n) => '<li><a href="' + n.href + '"><b>' + esc(n.label) + "</b><span>" + esc(n.note) + "</span></a></li>").join("") +
          "</ul>" +
          '<h3 class="help__h">What the numbers mean</h3><dl class="help__terms">' +
          GLOSSARY.map((g) => '<div id="term-' + g[0] + '"><dt>' + esc(g[1]) + "</dt><dd>" + esc(g[2]) + "</dd></div>").join("") +
          "</dl>" +
          '<h3 class="help__h">Shortcuts</h3><p class="help__keys"><kbd>?</kbd> this help · ' +
          '<kbd>Esc</kbd> close. Hover or tap any hero picture to see who it is; hover a comp for its full record.</p>' +
        "</div>" +
      "</div>";
    document.body.appendChild(wrap);
    const box = wrap.querySelector(".help__box");
    /* Last updated: the newest refresh of the data this page loaded, on a
       button; it opens the list of every source with its exact time.
       Drawn on each open, so "2 hours ago" is never a stale phrase. */
    const upd = wrap.querySelector("#help-upd");
    const freshEl = wrap.querySelector("#help-fresh");
    const vp = visitsPanel(wrap.querySelector("#help-visits"));
    const when = (iso) => (new Date(iso).getTime() > Date.now() ? "just now" : (P.fmtRel(iso) || P.fmtDateTime(iso)));
    const paintFresh = () => {
      const list = (P.freshness ? P.freshness() : []).filter((x) => x.at && !isNaN(new Date(x.at).getTime()));
      if (!list.length) { upd.hidden = true; freshEl.hidden = true; return; }
      const newest = list.reduce((a, x) => (new Date(x.at) > new Date(a.at) ? x : a));
      const stale = list.some((x) => x.stale);
      upd.hidden = false;
      upd.innerHTML = '<span class="help-upd__dot" data-stale="' + stale + '" aria-hidden="true"></span>' +
        '<span>Last updated <b>' + esc(when(newest.at)) + "</b></span>" +
        '<span class="help-upd__chev" aria-hidden="true">▾</span>';
      upd.setAttribute("aria-label", "Last updated " + when(newest.at) + (stale ? ", one source is stale" : "") +
        ". Show when each data source was refreshed");
      freshEl.innerHTML = '<h3 class="help__h">Last updated</h3>' +
        '<ul class="help__fresh-list">' + list.map((x) => '<li' + (x.stale ? ' data-stale="true"' : "") + ">" +
          '<span class="help__fresh-src">' + (x.href ? '<a href="' + esc(x.href) + '">' + esc(x.label) + "</a>" : esc(x.label)) + "</span>" +
          '<time datetime="' + esc(x.at) + '">' + esc(when(x.at)) + '<span class="dim"> · ' + esc(P.fmtDateTime(x.at)) + "</span></time>" +
          (x.checked && x.checked !== x.at ? '<span class="dim small">checked ' + esc(when(x.checked)) + "</span>" : "") +
          (x.stale ? '<b class="help__fresh-stale">stale: no refresh in over ' + x.staleAfterHours + "h</b>" : "") +
          "</li>").join("") + '<li class="help__fresh-gh" id="help-gh" hidden></li></ul>' +
        '<p class="help__fresh-note dim small">Times are when each source was last pulled in; the pages reflect it on the next load. ' +
        '<button type="button" class="help__reload" id="help-reload">Reload for the latest</button></p>';
    };
    const paintGh = () => lastCommit().then((c) => {
      const li = freshEl.querySelector("#help-gh");
      if (!li || !c) return;
      li.hidden = false;
      li.innerHTML = '<span class="help__fresh-src"><a href="' + esc(c.href) + '" target="_blank" rel="noopener">Last GitHub update</a></span>' +
        '<time datetime="' + esc(c.at) + '">' + esc(when(c.at)) + '<span class="dim"> · ' + esc(P.fmtDateTime(c.at)) + "</span></time>" +
        (c.sha ? '<span class="dim small">commit ' + esc(c.sha) + "</span>" : "");
    });
    upd.addEventListener("click", () => {
      const show = freshEl.hidden;
      freshEl.hidden = !show;
      upd.setAttribute("aria-expanded", String(show));
      if (show) { wrap.querySelector(".help__body").scrollTop = 0; paintGh(); }
    });
    freshEl.addEventListener("click", (e) => { if (e.target.closest("#help-reload")) location.reload(); });
    let last = null;
    const open = (term) => {
      last = document.activeElement;
      paintFresh();
      if (!freshEl.hidden) paintGh();
      wrap.hidden = false;
      vp.open();
      document.documentElement.classList.add("palette-open");
      wrap.querySelectorAll(".is-hit").forEach((el) => el.classList.remove("is-hit"));
      const hit = term && wrap.querySelector("#term-" + term);
      if (hit) {
        hit.classList.add("is-hit");
        hit.scrollIntoView({ block: "center" });
      } else {
        wrap.querySelector(".help__body").scrollTop = 0;
      }
      box.focus();
    };
    const close = () => {
      if (wrap.hidden) return;
      wrap.hidden = true;
      vp.close();
      document.documentElement.classList.remove("palette-open");
      if (last && last.focus) last.focus();
    };
    P.openHelp = open;
    btn.addEventListener("click", () => open());
    wrap.addEventListener("click", (e) => { if (e.target.closest("[data-close]")) close(); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !wrap.hidden) { e.stopPropagation(); close(); return; }
      if (e.key !== "?" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      if (wrap.hidden) open(); else close();
    }, true);
    /* Any `.term[data-term]` on a page opens its definition. */
    document.addEventListener("click", (e) => {
      const t = e.target.closest(".term[data-term]");
      if (!t) return;
      e.preventDefault();
      open(t.dataset.term);
    });
  }

  /* A labelled jargon word: dotted underline, the definition on hover,
     the full glossary on click. */
  P.term = (key, text) => {
    const g = GLOSSARY.find((x) => x[0] === key);
    return '<button type="button" class="term" data-term="' + esc(key) + '"' +
      (g ? ' title="' + esc(g[2]) + '"' : "") + ">" + esc(text || (g ? g[1] : key)) + "</button>";
  };

  /* ----------------------------------------------------------- boot */
  document.addEventListener("DOMContentLoaded", () => {
    buildHeader();
    buildFooter();
    try { countVisit(); } catch (err) { if (window.console) console.warn("[shell] countVisit skipped:", err); }
    [buildHelp].forEach((fn) => {
      try { fn(); } catch (err) { if (window.console) console.warn("[shell] " + fn.name + " skipped:", err); }
    });
    initReveals();
    /* Conveniences: if either throws, the page it decorates still works. */
    [initScrollRows].forEach((fn) => {
      try { fn(); } catch (err) { if (window.console) console.warn("[shell] " + fn.name + " skipped:", err); }
    });
    if (window.OWCSMotion) window.OWCSMotion.boot();
    /* Probe for a local tracker on every page: the nav, the dashboard and
       the submit form all change shape depending on the answer. */
    if (P.api) P.api.probe();
  });
})();
