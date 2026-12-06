/* =====================================================================
   OWCS Comp Tracker — app/core.js
   The one data + rendering layer the whole product shares.

   Two datasets exist and they mean different things. Keeping them
   separate is the credibility model, so this file never merges them:

     window.OWCS_PUBLIC (assets/data/public_data.v1.js)
        PUBLISHED data. Human-approved, evidence-backed, safe to show a
        fan as fact. Everything on a published game page comes from here.

     window.OWCS_DATA (assets/js/data.js)
        The WORKING record — processing runs, registered sources, the
        internal match list. Used to answer "what is happening", never
        to state a result.

   Vanilla JS, no framework, no build step. Every renderer returns an
   HTML string and escapes everything that came from data.
   ===================================================================== */
(function () {
  "use strict";

  const P = (window.OWCS = window.OWCS || {});
  const D = window.OWCS_PUBLIC || null;
  const W = window.OWCS_DATA || null;
  P.pub = D;
  P.work = W;

  /* The THIRD dataset, and the only one that fills itself: what the
     unattended scan has found on the official broadcast channels
     (assets/data/discovered.v1.js, rebuilt by the scheduled match-finder
     workflow). It is neither published fact nor local working state — it
     is "these broadcasts exist and here is what their own titles say" —
     so it is kept separate from both and every renderer that touches it
     labels it as machine-discovered. */
  P.disc = window.OWCS_DISCOVERED || null;
  P.discovered = () => (P.disc && P.disc.broadcasts) || [];
  P.discoveredEvents = () => (P.disc && P.disc.events) || [];
  /* The archive by competitive year. The `season: null` row is the events
     whose titles never state one — it is kept, not hidden, because "we do
     not know which season these belong to" is itself information. */
  P.discoveredSeasons = () => (P.disc && P.disc.seasons) || [];
  P.discoveredEvent = (key) =>
    P.discoveredEvents().filter((e) => e.key === key)[0] || null;
  /* How much of the archive has a real air date, and the scan's own reason
     when most of it does not. Never a bare "date unknown". */
  P.dateCoverage = () => (P.disc && P.disc.dateCoverage) || null;
  /* Hours since the scan that produced the discovery layer, or null when
     no scan has ever run. Computed here, not stored in the artifact: the
     artifact is a pure function of its inputs and holds no wall clock. */
  P.scanAgeHours = () => {
    const when = P.disc && P.disc.scan && P.disc.scan.generatedAt;
    if (!when) return null;
    const ms = new Date(when).getTime();
    return isNaN(ms) ? null : (Date.now() - ms) / 3600000;
  };
  P.scanStale = () => {
    const age = P.scanAgeHours();
    const limit = (P.disc && P.disc.scan && P.disc.scan.staleAfterHours) || 24;
    return age == null ? true : age > limit;
  };

  /* ---------------------------------------------------------- escaping */
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  P.esc = esc;

  /* ------------------------------------------------------------ lookups */
  const index = (arr) => {
    const m = new Map();
    (arr || []).forEach((x) => x && x.id != null && m.set(x.id, x));
    return m;
  };
  const IDX = P.idx = {
    teams: index(D && D.teams),
    heroes: index(D && D.heroes),
    maps: index(D && D.mapsCatalog),
    tournaments: index(D && D.tournaments),
    matches: index(D && D.matches),
    runs: index(D && D.captureRuns),
    regions: index(D && D.regions),
  };
  P.team = (id) => IDX.teams.get(id) || null;
  P.hero = (id) => IDX.heroes.get(id) || { id: id, name: id || "Unknown", role: "" };
  P.mapInfo = (id) => IDX.maps.get(id) || { id: id, name: id || "Unknown map", mode: "" };
  P.tournament = (id) => IDX.tournaments.get(id) || null;
  P.match = (id) => IDX.matches.get(id) || null;
  P.captureRun = (id) => IDX.runs.get(id) || null;
  P.regionName = (id) => (IDX.regions.get(id) || { name: id || "—" }).name;
  P.heroes = () => (D && D.heroes) || [];
  P.teams = () => (D && D.teams) || [];
  P.maps = () => (D && D.mapsCatalog) || [];

  /* Everything the product will show a fan as a fact.

     PUBLISH-THEN-AUDIT. This used to be ["reviewed", "auto-high"]: a
     detection reached these pages only after a person signed it off. That
     is a review-BEFORE-publication model and it does not survive an
     unattended pipeline — nobody is standing at the gate, so the gate is
     just a place data stops.

     Everything the DETECTOR accepted is published now, carrying the tier
     it earned, and a person audits it here afterwards (review.html reads
     this same published dataset). The detector's own bar is untouched: an
     unreadable slot is UNKNOWN and never becomes a composition at all.
     'rejected' is the one state that never publishes — it is the record of
     something judged wrong, and publishing it would publish a known error.

     The gate lives in the exporter; this mirrors it so a page and the
     export can never disagree about what is publishable. */
  P.PUBLISHED = ["reviewed", "auto-high", "needs-review"];
  /* The subset behind which there is either a person or overwhelming
     agreement. Not a publication gate — a LABEL, so a reader can always
     tell what is behind a number. */
  P.AUDITED = ["reviewed", "auto-high"];
  /* Kept: several call sites read P.APPROVED meaning "what publishes". */
  P.APPROVED = P.PUBLISHED;

  P.AUDIT_TIERS = {
    "reviewed": "confirmed",
    "auto-high": "strong",
    "needs-review": "provisional",
  };
  /* An unrecognised state reads as the WEAKEST tier. An unknown
     provenance is not a confirmed one. */
  P.auditTier = (row) => (row && row.auditTier)
    || P.AUDIT_TIERS[row && row.reviewStatus] || "provisional";

  P.publishedComps = (filter) => {
    if (!D) return [];
    const overridden = new Set(
      (D.compSnapshots || []).filter((c) => c.overridesId).map((c) => c.overridesId));
    return (D.compSnapshots || []).filter((c) => {
      if (P.PUBLISHED.indexOf(c.reviewStatus) < 0) return false;
      if (c.source !== "cv" && c.source !== "manual") return false;
      if (overridden.has(c.id)) return false;
      return !filter || filter(c);
    });
  };

  /* The YouTube video id inside a URL, in every form the datasets use
     (watch?v=, youtu.be/, /live/, /embed/). Returns null for anything
     else — this is how a discovered broadcast is recognised as one the
     site already has a match or a run for. */
  P.videoId = (url) => {
    const s = String(url || "");
    const m = s.match(/[?&]v=([A-Za-z0-9_-]{6,})/) ||
      s.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/) ||
      s.match(/youtube\.com\/(?:live|embed|shorts)\/([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : null;
  };

  /* --------------------------------------------------------------- time */
  /* Dates are formatted thousands of times per render (every card, row
     and tooltip), and `toLocale*String(undefined, opts)` builds a fresh
     Intl.DateTimeFormat on every call — the single most expensive line in
     a page render. One formatter per shape, built on first use, gives the
     identical string (that is exactly what toLocale*String does inside),
     and each distinct input is formatted once. */
  const memoFmt = (opts, bad) => {
    let f = null;
    const seen = new Map();
    return (iso) => {
      if (!iso) return bad;
      const key = typeof iso === "string" ? iso : null;   /* only strings are memoised */
      let s = key !== null ? seen.get(key) : undefined;
      if (s !== undefined) return s;
      const d = new Date(iso);
      if (isNaN(d)) s = bad;
      else {
        try { f = f || new Intl.DateTimeFormat(undefined, opts); s = f.format(d); }
        catch (e) { s = d.toLocaleString(undefined, opts); }
      }
      if (key !== null) {
        if (seen.size > 5000) seen.clear();
        seen.set(key, s);
      }
      return s;
    };
  };
  P.fmtDate = memoFmt({ month: "short", day: "numeric", year: "numeric" }, "Date unknown");
  P.fmtDateTime = memoFmt({ month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }, "—");
  P.fmtRel = (iso) => {
    if (!iso) return "";
    const ms = new Date(iso).getTime();
    if (isNaN(ms)) return "";
    const diff = Date.now() - ms;
    const abs = Math.abs(diff);
    const units = [[86400000, "d"], [3600000, "h"], [60000, "m"]];
    for (let i = 0; i < units.length; i++) {
      if (abs >= units[i][0]) {
        const n = Math.round(abs / units[i][0]);
        return diff >= 0 ? n + units[i][1] + " ago" : "in " + n + units[i][1];
      }
    }
    return diff >= 0 ? "just now" : "any moment";
  };
  /* A span of broadcast runtime, for reading rather than seeking:
     "5h 43m", "48m". Distinct from fmtClock, which is a position inside
     one VOD. Returns null — never "0m" — when the source gave no
     duration, so a caller has to decide what to say instead. */
  P.fmtRuntime = (seconds) => {
    const n = Number(seconds);
    if (!isFinite(n) || n <= 0) return null;
    const h = Math.floor(n / 3600);
    const m = Math.round((n % 3600) / 60);
    if (!h) return m + "m";
    return m ? h + "h " + m + "m" : h + "h";
  };
  /* Runtime totalled across many broadcasts, where minutes are noise:
     "1,728 hours". */
  P.fmtHours = (seconds) => {
    const n = Number(seconds);
    if (!isFinite(n) || n <= 0) return null;
    const h = Math.round(n / 3600);
    return h.toLocaleString() + (h === 1 ? " hour" : " hours");
  };

  /* seconds into a VOD -> 1:02:03 */
  P.fmtClock = (s) => {
    if (s == null || isNaN(s)) return "—";
    const t = Math.max(0, Math.round(Number(s)));
    const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = t % 60;
    const pad = (n) => String(n).padStart(2, "0");
    return h ? h + ":" + pad(m) + ":" + pad(sec) : m + ":" + pad(sec);
  };
  P.dataAge = () => (D && D.meta && D.meta.generatedAt) || null;
  P.isStale = (hours) => {
    const gen = P.dataAge();
    if (!gen) return true;
    return Date.now() - new Date(gen).getTime() > (hours || 24) * 3600000;
  };

  /* Every dataset a page has loaded, with when it was last refreshed and
     how old it may get before it is called stale. The footer used to print
     one timestamp, the VOD export's, which is rewritten only when a comp is
     published. So a page whose numbers came from a spreadsheet imported
     yesterday read "generated 8 days ago, dataset older than 24h", and the
     one clock a visitor was shown described none of what they were reading.
     Each source answers for itself here; a source the page did not load is
     not listed, because the page shows nothing from it.

     `checked` is the last time the source was successfully polled even if
     nothing had changed; staleness is judged on that, since an unchanged
     spreadsheet that was checked an hour ago is current. */
  P.freshness = () => {
    const out = [];
    const add = (id, label, at, checked, hours, href) => {
      if (!at && !checked) return;
      const ref = new Date(checked || at).getTime();
      out.push({ id: id, label: label, at: at || checked, checked: checked || at, staleAfterHours: hours,
        href: href || null, stale: isNaN(ref) ? true : Date.now() - ref > hours * 3600000 });
    };
    const xs = window.OWCS_EXTERNAL_SUMMARY || null;
    if (xs && xs.snapshot) {
      const la = xs.lastAttempt && xs.lastAttempt.status === "ok" ? xs.lastAttempt.at : null;
      add("sheet", "Results and comps (community spreadsheet)", xs.snapshot.importedAt, la, 24, "how-it-works.html#sources");
    }
    const sc = window.OWCS_SCHEDULE || null;
    const lp = sc && sc.meta && sc.meta.generatedFrom && sc.meta.generatedFrom.liquipedia;
    if (lp && lp.fetchedAt) add("schedule", "Start times (Liquipedia)", lp.fetchedAt, null, 36, "series.html#sx-sources");
    const scan = P.disc && P.disc.scan;
    if (scan && scan.generatedAt) add("scan", "Broadcast scan", scan.generatedAt, null, scan.staleAfterHours || 24, null);
    if (D && D.meta && D.meta.generatedAt && !D.meta.demo) {
      /* The VOD export has no schedule: it is rewritten when a reading is
         published. Its age is stated, never called stale. */
      add("vod", "VOD-read comps (last export)", D.meta.generatedAt, null, Infinity, null);
    }
    return out;
  };

  /* ------------------------------------------------- spreadsheet icons
     The community sheet's own pictures (sheet_icons.v1.js, written by
     `sheet_sync.py icons`): team logos, hero faces, maps, modes and roles,
     keyed by the ids the site uses. They are what the sheet shows, so they
     come first everywhere; the older sources stay as the fallback. */
  const SHEET_ICONS = window.OWCS_SHEET_ICONS || {};
  P.sheetIcon = (kind, id) => {
    const t = SHEET_ICONS[kind];
    return (t && id != null && t[id]) || null;
  };
  const mapKey = (m) => {
    if (!m) return null;
    if (typeof m === "object") return m.id || m.map || m.name;
    return m;
  };
  /* A map's picture: by catalogue id ('esperanca'), or by name when the
     name is all a caller has. */
  P.mapArt = (m) => {
    const k = mapKey(m);
    if (!k) return null;
    const direct = P.sheetIcon("maps", k);
    if (direct) return direct;
    const want = String(k).normalize("NFKD").replace(/[^A-Za-z0-9]/g, "").toLowerCase();
    const cat = ((window.OWCS_DATA || {}).mapsCatalog) || [];
    const hit = cat.find((x) => String(x.name || "").normalize("NFKD")
      .replace(/[^A-Za-z0-9]/g, "").toLowerCase() === want);
    return hit ? P.sheetIcon("maps", hit.id) : null;
  };
  P.modeIcon = (mode, px) => {
    const src = P.sheetIcon("modes", mode);
    px = px || 16;
    return src ? '<img class="mode-icon" src="' + esc(src) + '" alt="" title="' + esc(mode) +
      '" width="' + px + '" height="' + px + '" loading="lazy" decoding="async">' : "";
  };
  /* Role marks, drawn in the game's own shapes: a shield for Tank, three
     rounds for Damage, a cross for Support. They take currentColor. */
  const ROLE_PATH = {
    Tank: "M4.6 2.5h14.8c.6 0 1.1.5 1.1 1.1V11c0 5.4-3.7 9-8.5 10.9C7.2 20 3.5 16.4 3.5 11V3.6c0-.6.5-1.1 1.1-1.1Z",
    Damage: "M2.6 9Q2.6 4.2 5.2 2.5Q7.8 4.2 7.8 9V17H2.6ZM2.6 18.6h5.2V21.5H2.6ZM9.4 9Q9.4 4.2 12 2.5Q14.6 4.2 14.6 9V17H9.4ZM9.4 18.6h5.2V21.5H9.4ZM16.2 9Q16.2 4.2 18.8 2.5Q21.4 4.2 21.4 9V17H16.2ZM16.2 18.6h5.2V21.5H16.2Z",
    Support: "M8.6 2.5h6.8v6.1h6.1v6.8h-6.1v6.1H8.6v-6.1H2.5V8.6h6.1Z"
  };
  P.roleIcon = (role, px) => {
    const d = ROLE_PATH[role];
    px = px || 16;
    return d ? '<svg class="role-icon" viewBox="0 0 24 24" width="' + px + '" height="' + px +
      '" fill="currentColor" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>' : "";
  };

  /* ------------------------------------------------------- hero artwork */
  const ART = new Set(window.OWCS_HERO_ART || []);
  const ROLE_HUE = { Tank: 210, Damage: 4, Support: 145 };
  P.roleHue = (role) => (role in ROLE_HUE ? ROLE_HUE[role] : 265);
  /* Two letters that tell heroes apart: "D.Mon" -> DM, "D.Va" -> DV,
     "Junker Queen" -> JQ, "Doctrine" -> DO. One letter made D.Mon,
     D.Va, Doctrine and Doomfist the same "D". */
  P.heroInitials = (h) => {
    const words = String((h && h.name) || "?").normalize("NFKD").replace(/[^A-Za-z0-9.: -]/g, "")
      .split(/[\s.:-]+/).filter(Boolean);
    const s = words.length > 1 ? words[0][0] + words[1][0] : (words[0] || "?").slice(0, 2);
    return s.toUpperCase();
  };

  /* The face inside a portrait cell. Official presentation art when we
     have it (so an operator recognises a hero instantly), otherwise a
     role-tinted monogram — a designed fallback, never a broken image and
     never a guess at who this is. */
  P.heroFace = (hero, px) => {
    px = px || 62;
    const name = (hero && hero.name) || "";
    const sheetFace = hero && P.sheetIcon("heroes", hero.id);
    if (sheetFace) {
      return '<img src="' + esc(sheetFace) + '" alt="" title="' + esc(name) + '" loading="lazy" decoding="async"' +
        ' width="' + px + '" height="' + px + '" data-fallback="' + esc(P.heroInitials(hero)) +
        '" data-px="' + px + '" data-mono-h="' + P.roleHue(hero && hero.role) + '">';
    }
    if (hero && ART.has(hero.id)) {
      const base = "assets/img/heroes/official/" + encodeURIComponent(hero.id) + "/";
      const file = px <= 40 ? "icon.webp" : "portrait.webp";
      return '<img src="' + base + file + '" alt="" title="' + esc(name) + '" loading="lazy" decoding="async"' +
        ' width="' + px + '" height="' + px + '" data-fallback="' + esc(P.heroInitials(hero)) +
        '" data-px="' + px + '" data-mono-h="' + P.roleHue(hero && hero.role) + '">';
    }
    return P.heroMono(hero, px);
  };
  /* The designed stand-in: a role-tinted tile the SAME size as the
     picture it replaces. It used to be width:100% of a wrapper that had
     no size of its own, so in a comp strip it collapsed to a sliver. */
  P.heroMono = (hero, px, initials, hue) => {
    px = px || 62;
    const name = (hero && hero.name) || "";
    return '<span class="hero-mono" title="' + esc(name) + '" style="--mono-h:' +
      (hue != null ? hue : P.roleHue(hero && hero.role)) + ";--mono-px:" + px + 'px"' +
      ' aria-hidden="true">' + esc(initials || P.heroInitials(hero)) + "</span>";
  };
  P.heroArtwork = (heroId) =>
    ART.has(heroId) ? "assets/img/heroes/official/" + encodeURIComponent(heroId) + "/artwork.webp" : null;
  /* The 3:2 crop, framed on the hero rather than on the middle of the
     splash — what to use anywhere the art is shown as a banner. Cropping
     the full artwork with object-fit lands on whatever happens to be in
     the centre of the scene, which for most heroes is not the hero. */
  P.heroCard = (heroId) =>
    ART.has(heroId) ? "assets/img/heroes/official/" + encodeURIComponent(heroId) + "/card.webp" : null;

  /* --------------------------------------------------- team accent hues */
  const TEAM_HUES = {
    qadsiah: 43, twis: 275, cr: 203, zeta: 152, falcons: 88,
    gen: 38, nrg: 12, ssg: 320, quick: 190,
  };
  const hashHue = (str) => {
    let h = 0;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return h;
  };
  P.teamHue = (id) => (id in TEAM_HUES ? TEAM_HUES[id] : hashHue(id));

  const CREST = "M12 1 H36 L47 12 V30 L24 47 L1 30 V12 Z";
  P.teamCrest = (team) => {
    const id = team ? team.id : "tbd";
    const code = (team && team.code) || "?";
    const hue = P.teamHue(id);
    const fs = code.length >= 4 ? 12 : code.length === 3 ? 14 : 17;
    const gid = "cg-" + String(id).replace(/[^a-z0-9-]/gi, "");
    return '<svg class="crest" viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="' + gid + '" cx="50%" cy="30%" r="75%">' +
      '<stop offset="0%" stop-color="hsl(' + hue + ' 46% 24%)"/>' +
      '<stop offset="100%" stop-color="hsl(232 30% 8%)"/></radialGradient></defs>' +
      '<path d="' + CREST + '" fill="url(#' + gid + ')" stroke="hsl(' + hue + ' 52% 44%)" stroke-width="1.3"/>' +
      '<text x="24" y="25" text-anchor="middle" dominant-baseline="central"' +
      ' font-family="Saira Condensed, Arial Narrow, sans-serif" font-weight="700"' +
      ' font-size="' + fs + '" fill="hsl(' + hue + ' 70% 78%)">' + esc(code) + "</text></svg>";
  };

  /* Every org gets an icon, everywhere. The verified logo when there is
     one; otherwise the team's crest, which is drawn from its own code and
     hue so it is stable and recognisable, never a blank square. Accepts a
     team row, a team id, or the raw {id, name} a broadcast printed for a
     team the dataset does not know yet. */
  P.teamCode = (name) => {
    const words = String(name || "?").replace(/[^A-Za-z0-9. ]/g, " ").trim().split(/\s+/);
    return (words.length > 1 ? words.map((w) => w[0]).join("") : words[0]).slice(0, 4).toUpperCase();
  };
  P.teamMark = (teamOrId, px) => {
    let t = typeof teamOrId === "string" ? P.team(teamOrId) : teamOrId;
    /* An id outside the registry (a sheet-only "x-…" team) still has a
       name and, usually, the sheet's logo. */
    if (!t && typeof teamOrId === "string" && teamOrId) {
      t = { id: teamOrId, name: P.anyTeamName ? P.anyTeamName(teamOrId) : teamOrId };
    }
    if (t && !t.logoUrl && t.id && P.team(t.id)) t = P.team(t.id);
    if (t && !t.code) t = { id: t.id || t.name, name: t.name, code: P.teamCode(t.name) };
    const sheetLogo = t && P.sheetIcon("teams", t.id);
    if (sheetLogo) t = Object.assign({}, t, { logoUrl: sheetLogo });
    if (t && t.logoUrl) {
      const size = px ? ' width="' + px + '" height="' + px + '"' : "";
      const tone = LOGO_TONE[t.logoUrl];
      return '<img class="tmark' + (tone ? " is-" + tone + "mark" : "") + '" src="' + esc(t.logoUrl) + '" alt=""' + size +
        ' loading="lazy" decoding="async" data-fallback="' + esc(t.code || "?") + '">';
    }
    return P.teamCrest(t);
  };

  /* Logo tone (owner, 2026-12-06: every logo must read). A team mark that
     is nearly all black (T1, ZETA) vanishes on navy, and a nearly white
     one vanishes on ice. Each logo is sampled once, the first time it
     loads; the answer is kept per browser, so a redraw or the next page
     plates it at once. CSS (.tmark.is-darkmark / .is-lightmark) gives it
     a plate that contrasts. */
  const TONE_KEY = "owcs.logoTone.v1";
  const LOGO_TONE = (() => { try { return JSON.parse(localStorage.getItem(TONE_KEY) || "{}") || {}; } catch (e) { return {}; } })();
  function sampleTone(img) {
    const url = img.getAttribute("src");
    if (!url || Object.prototype.hasOwnProperty.call(LOGO_TONE, url)) {
      if (url && LOGO_TONE[url]) img.classList.add("is-" + LOGO_TONE[url] + "mark");
      return;
    }
    let tone = "";
    try {
      const n = 32, c = document.createElement("canvas");
      c.width = c.height = n;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n).data;
      let opaque = 0, lum = 0, edge = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 160) continue;
        opaque += 1;
        lum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
      }
      /* A square tile (an app icon) brings its own background. */
      const at = (x, y) => d[(y * n + x) * 4 + 3];
      const m = n >> 1;
      edge = [at(m, 0), at(m, n - 1), at(0, m), at(n - 1, m)].filter((a) => a > 240).length;
      if (opaque > 20 && edge < 4) {
        const avg = lum / opaque;
        tone = avg < 70 ? "dark" : avg > 215 ? "light" : "";
      }
    } catch (e) { return; /* a cross-origin logo: leave it as it is */ }
    LOGO_TONE[url] = tone;
    try { localStorage.setItem(TONE_KEY, JSON.stringify(LOGO_TONE)); } catch (e) { /* private window */ }
    if (tone) document.querySelectorAll('img.tmark[src="' + url.replace(/"/g, '\\"') + '"]').forEach((x) => x.classList.add("is-" + tone + "mark"));
  }
  document.addEventListener("load", (e) => {
    const img = e.target;
    if (img && img.tagName === "IMG" && img.classList.contains("tmark")) sampleTone(img);
  }, true);

  /* ------------------------------------------------------------ audience
     Two audiences, one site. Fans read maps and comps; a handful of
     admins submit, review and name heroes. The admin pages stay reachable
     by URL and are never linked from the public chrome. Opening any of
     them (or ?admin=1) switches this browser into admin mode, which adds
     the admin links back; ?admin=0 leaves it. */
  P.ADMIN_PAGES = ["admin.html", "games.html", "submit.html", "review.html", "label.html",
    "tools.html", "guide.html", "styleguide.html", "calibrate.html", "sheet-sync.html"];
  P.pageName = () => location.pathname.split("/").pop() || "index.html";
  P.isAdminPage = () => P.ADMIN_PAGES.indexOf(P.pageName()) >= 0;
  P.isAdmin = (() => {
    let on = false;
    try {
      const flag = new URL(location.href).searchParams.get("admin");
      if (flag === "0") localStorage.removeItem("owcs.admin");
      else if (flag === "1" || P.ADMIN_PAGES.indexOf(location.pathname.split("/").pop()) >= 0) {
        localStorage.setItem("owcs.admin", "1");
      }
      on = localStorage.getItem("owcs.admin") === "1";
    } catch (err) {
      on = P.ADMIN_PAGES.indexOf(location.pathname.split("/").pop()) >= 0;
    }
    /* Mark the page, so admin-only detail (the "unmapped" registry
       marks, for one) can be shown by a stylesheet rule instead of an
       if in every renderer. */
    if (on) document.documentElement.classList.add("is-admin");
    return () => on;
  })();

  /* --------------------------------------------------------- components */
  P.teamPlate = (teamOrId, opt) => {
    opt = opt || {};
    const t = typeof teamOrId === "string" ? P.team(teamOrId) : teamOrId;
    const size = opt.size ? " team--" + opt.size : "";
    const win = opt.win ? " team--win" : "";
    if (!t) {
      return '<span class="team' + size + '"><span class="team__logo">' +
        P.teamCrest(null) + '</span><span class="team__name">' +
        esc(opt.tbd || "Not identified") + "</span></span>";
    }
    const mark = P.teamMark(t);
    const inner = '<span class="team__logo">' + mark + "</span>" +
      '<span class="team__name">' + esc(opt.short ? (t.code || t.name) : t.name) + "</span>";
    if (opt.link) {
      return '<a class="team' + size + win + '" href="team.html?id=' + encodeURIComponent(t.id) +
        '">' + inner + "</a>";
    }
    return '<span class="team' + size + win + '">' + inner + "</span>";
  };

  P.heroTile = (heroId, opt) => {
    opt = opt || {};
    const h = P.hero(heroId);
    const size = opt.size ? " hero--" + opt.size : "";
    const px = opt.size === "xs" ? 28 : opt.size === "sm" ? 40 : opt.size === "lg" ? 84 : 62;
    const body = '<span class="hero__face">' + P.heroFace(h, px) + "</span>" +
      '<span class="hero__name">' + esc(h.name) + "</span>" +
      '<span class="visually-hidden">' + esc(h.name) + (h.role ? ", " + esc(h.role) : "") + "</span>";
    /* `title` is the no-JS answer to "who is this"; `data-hero` is what
       the hover card hangs off. Both, so the tile is never a mystery. */
    const attrs = ' data-role="' + esc(h.role || "") + '" data-hero="' + esc(h.id) +
      '" title="' + esc(h.name) + (h.role ? " — " + esc(h.role) : "") + '"';
    if (opt.link) {
      return '<a class="hero' + size + '" href="hero.html?id=' + encodeURIComponent(h.id) + '"' +
        attrs + ">" + body + "</a>";
    }
    return '<span class="hero' + size + '"' + attrs + ">" + body + "</span>";
  };

  P.compStrip = (heroIds, opt) =>
    '<span class="comp' + ((opt && opt.tight) ? " comp--tight" : "") + '">' +
    (heroIds || []).map((h) => P.heroTile(h, opt)).join("") + "</span>";

  /* Confidence is a bar, not a sentence. Bands match the pipeline's own
     auto-publish floor so the colour means the same thing the gate does. */
  P.confBand = (v) => (v == null ? "unknown" : v >= 0.9 ? "high" : v >= 0.75 ? "medium" : "low");
  P.confMeter = (v, opt) => {
    opt = opt || {};
    if (v == null) {
      return '<span class="conf" data-band="unknown"><span class="conf__bar"></span>' +
        '<span>not scored</span></span>';
    }
    const pct = Math.max(0, Math.min(100, Math.round(v * 100)));
    return '<span class="conf' + (opt.lg ? " conf--lg" : "") + '" data-band="' + P.confBand(v) +
      '" title="Detector confidence ' + pct + '%">' +
      '<span class="conf__bar"><span class="conf__fill" style="width:' + pct + '%"></span></span>' +
      "<span>" + pct + "%</span></span>";
  };

  /* One state vocabulary for the whole product. Internal machine states
     map onto five words a person can act on. */
  const STATE_WORDS = {
    published: { label: "Published", kind: "published",
      say: "Approved and live on the public pages." },
    review: { label: "Needs review", kind: "review",
      say: "The detector finished — a person has to confirm it." },
    working: { label: "Processing", kind: "working",
      say: "Working through the video right now." },
    queued: { label: "Queued", kind: "queued",
      say: "Accepted and waiting its turn." },
    blocked: { label: "Blocked", kind: "blocked",
      say: "Stopped on something a person has to fix." },
    /* Indigo, the colour this system already reserves for "a machine said
       so". A found broadcast is exactly that: the scan located it on an
       official channel and nobody has looked at it yet. */
    found: { label: "Found automatically", kind: "detected",
      say: "The scan found this broadcast. Nothing has been read from it yet." },
    ignored: { label: "Not a match broadcast", kind: "queued",
      say: "Scored as something other than a match broadcast — kept so the "
        + "archive is complete, never offered as data." },
  };
  P.STATE_WORDS = STATE_WORDS;
  P.stateChip = (state, textOverride) => {
    const s = STATE_WORDS[state] || STATE_WORDS.queued;
    return '<span class="chip" data-state="' + esc(s.kind) + '" title="' + esc(s.say) + '">' +
      '<span class="dot' + (state === "working" ? " pulse" : "") + '"></span>' +
      esc(textOverride || s.label) + "</span>";
  };

  P.scorePlate = (a, b, winner) => {
    if (a == null && b == null)
      return '<span class="score score--none">No score recorded</span>';
    return '<span class="score" aria-label="Score ' + esc(a == null ? "unknown" : a) +
      " to " + esc(b == null ? "unknown" : b) + '">' +
      '<span class="' + (winner === "a" ? "win" : "") + '">' + esc(a == null ? "–" : a) + "</span>" +
      '<span class="sep">:</span>' +
      '<span class="' + (winner === "b" ? "win" : "") + '">' + esc(b == null ? "–" : b) + "</span></span>";
  };

  P.empty = (glyph, title, hint) =>
    '<div class="empty" role="status"><span class="empty__glyph" aria-hidden="true">' + glyph +
    '</span><span class="empty__title">' + esc(title) + "</span>" +
    (hint ? '<span class="empty__hint">' + hint + "</span>" : "") + "</div>";

  const ICONS = {
    info: '<path d="M12 8h.01M11 12h1v4h1" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="2" fill="none"/>',
    warn: '<path d="M12 3 22 20H2Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9v5M12 17h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    error: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 9l6 6M15 9l-6 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    ok: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="m8 12.5 2.6 2.6L16 9.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  };
  P.note = (kind, title, body, actions) =>
    '<div class="note" data-kind="' + esc(kind) + '" role="' +
    (kind === "error" ? "alert" : "note") + '">' +
    '<svg class="note__ic" viewBox="0 0 24 24" aria-hidden="true">' + (ICONS[kind] || ICONS.info) + "</svg>" +
    "<div>" + (title ? "<strong>" + esc(title) + "</strong>" : "") + (body || "") + "</div>" +
    (actions ? '<div class="note__actions">' + actions + "</div>" : "") + "</div>";

  P.breadcrumbs = (items) =>
    '<nav class="breadcrumbs" aria-label="Breadcrumb">' + items.map((it, i) => {
      const last = i === items.length - 1;
      const seg = it.href && !last
        ? '<a href="' + esc(it.href) + '">' + esc(it.label) + "</a>"
        : "<span" + (last ? ' aria-current="page"' : "") + ">" + esc(it.label) + "</span>";
      return seg + (last ? "" : '<span class="sep" aria-hidden="true">›</span>');
    }).join("") + "</nav>";

  P.diag = (summary, bodyHtml) =>
    '<details class="diag"><summary>' + esc(summary) + '</summary>' +
    '<div class="diag__body">' + bodyHtml + "</div></details>";

  /* The class is load-bearing: the two-column term/definition layout used
     to live only under `.diag__body dl`, so the same helper rendered as a
     tidy grid inside a diagnostics block and as browser-default stacked
     <dt>/<dd> anywhere else. The style belongs to the component, not to
     one of the places it appears. */
  P.dl = (pairs) =>
    '<dl class="dl">' + pairs.filter((p) => p && p[1] != null && p[1] !== "")
      .map((p) => "<dt>" + esc(p[0]) + "</dt><dd>" + esc(p[1]) + "</dd>").join("") + "</dl>";

  /* --------------------------------------------------------- URL + DOM */
  P.qs = (key) => new URL(location.href).searchParams.get(key);
  P.setQs = (kv) => {
    const u = new URL(location.href);
    Object.keys(kv).forEach((k) => {
      const v = kv[k];
      if (v == null || v === "" || v === "all") u.searchParams.delete(k);
      else u.searchParams.set(k, v);
    });
    history.replaceState(null, "", u);
  };
  P.$ = (sel, root) => (root || document).querySelector(sel);
  P.$$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));
  P.mount = (id, html) => {
    const el = document.getElementById(id);
    if (!el) return null;
    el.innerHTML = html;
    if (P.observeReveals) P.observeReveals(el);
    return el;
  };

  /* Redraw a section in place (owner, 2026-12-06: switching region or
     time on Meta "feels like opening a whole new site"). The new markup is
     merged into what is on screen: an element that is still there is
     kept (its picture never reloads, its entrance never replays), only
     the attributes and text that differ change, and a number that
     changes fades in. Children with data-key are matched by key, so a
     hero who moves glides to the new place (FLIP), a new one fades in.
     The section's height eases between the old and new size. Reduced
     motion or a first draw is a plain innerHTML. */
  const motionOK = () => !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const keyOf = (n) => (n.nodeType === 1 && n.getAttribute("data-key")) || null;
  P.morph = (id, html) => {
    const el = typeof id === "string" ? document.getElementById(id) : id;
    if (!el) return null;
    if (!el.firstElementChild || !el.animate || !motionOK()) {
      el.innerHTML = html;
      if (P.observeReveals) P.observeReveals(el);
      return el;
    }
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const keyed = (root) => Array.from(root.querySelectorAll("[data-key]"))
      .filter((n) => !n.parentElement.closest("[data-key]") || !root.contains(n.parentElement.closest("[data-key]")));
    const before = new Map();
    keyed(el).forEach((n) => before.set(n.getAttribute("data-key"), n.getBoundingClientRect()));
    const h0 = el.getBoundingClientRect().height;
    const changed = new Set();
    const morphNode = (a, b) => {
      if (a.nodeType !== 1) {
        if (a.nodeValue !== b.nodeValue) {
          a.nodeValue = b.nodeValue;
          if (/\d/.test(b.nodeValue || "") && a.parentElement) changed.add(a.parentElement);
        }
        return;
      }
      Array.from(a.attributes).forEach((at) => { if (!b.hasAttribute(at.name)) a.removeAttribute(at.name); });
      Array.from(b.attributes).forEach((at) => { if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value); });
      if (a.tagName === "INPUT" && document.activeElement !== a) a.value = b.getAttribute("value") || "";
      morphKids(a, b);
    };
    const morphKids = (a, b) => {
      const olds = Array.from(a.childNodes);
      const byKey = new Map();
      olds.forEach((n) => { const k = keyOf(n); if (k) byKey.set(k, n); });
      const used = new Set();
      let i = 0;
      const out = Array.from(b.childNodes).map((nb) => {
        const k = keyOf(nb);
        let na = null;
        if (k) {
          const c = byKey.get(k);
          if (c && !used.has(c) && c.nodeName === nb.nodeName) na = c;
        } else {
          while (i < olds.length && (used.has(olds[i]) || keyOf(olds[i]))) i++;
          if (i < olds.length && olds[i].nodeType === nb.nodeType && olds[i].nodeName === nb.nodeName) na = olds[i++];
        }
        if (!na) return nb;
        used.add(na);
        morphNode(na, nb);
        return na;
      });
      olds.forEach((n) => { if (!used.has(n)) n.remove(); });
      out.forEach((n, j) => { if (a.childNodes[j] !== n) a.insertBefore(n, a.childNodes[j] || null); });
    };
    morphKids(el, tpl.content);
    if (P.observeReveals) P.observeReveals(el);
    const ease = "cubic-bezier(.2, .6, .3, 1)";
    keyed(el).forEach((n) => {
      const r0 = before.get(n.getAttribute("data-key"));
      if (!r0) { n.animate([{ opacity: 0, transform: "translateY(8px) scale(.98)" }, { opacity: 1, transform: "none" }], { duration: 320, easing: ease }); return; }
      const r1 = n.getBoundingClientRect();
      const dx = r0.left - r1.left, dy = r0.top - r1.top;
      const sx = r1.width ? r0.width / r1.width : 1, sy = r1.height ? r0.height / r1.height : 1;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1 && Math.abs(sx - 1) < 0.01 && Math.abs(sy - 1) < 0.01) return;
      n.animate([{ transformOrigin: "0 0", transform: "translate(" + dx + "px," + dy + "px) scale(" + sx + "," + sy + ")" },
        { transformOrigin: "0 0", transform: "none" }], { duration: 380, easing: ease });
    });
    changed.forEach((n) => { if (n.isConnected) n.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 420, easing: ease }); });
    const h1 = el.getBoundingClientRect().height;
    if (Math.abs(h1 - h0) > 2) {
      const ov = el.style.overflow;
      el.style.overflow = "clip";
      const an = el.animate([{ height: h0 + "px" }, { height: h1 + "px" }], { duration: 320, easing: ease });
      an.onfinish = an.oncancel = () => { el.style.overflow = ov; };
    }
    return el;
  };

  /* A broken image must never leave a hole. Capture-phase because `error`
     does not bubble. */
  document.addEventListener("error", (e) => {
    const img = e.target;
    if (!(img instanceof HTMLImageElement) || !img.dataset.fallback) return;
    const holder = document.createElement("span");
    holder.innerHTML = P.heroMono({ name: img.title || "" }, Number(img.dataset.px) || img.width || 32,
      img.dataset.fallback, img.dataset.monoH);
    img.replaceWith(holder.firstChild);
  }, true);

  /* -------------------------------------------------------------- tabs */
  /* Work for a tab nobody is looking at waits until it is opened. A page
     that redraws every view of itself on each change (the time range, a
     filter) would otherwise rebuild hidden panels nobody can see. When the
     host sits inside a hidden tab panel the draw is queued — latest wins —
     and runs the moment the panel is shown: from a MutationObserver, so in
     the same task as the tab click and before anything is painted; the
     panel never appears empty. Anywhere else it simply runs now. */
  const lazyQueue = new Map();
  let lazyWatch = null;
  P.whenShown = (host, fn) => {
    const el = typeof host === "string" ? document.getElementById(host) : host;
    const panel = el && el.closest && el.closest('[role="tabpanel"]');
    if (!panel || !panel.hidden || !window.MutationObserver) {
      if (panel) lazyQueue.delete(panel);
      fn();
      return;
    }
    if (!lazyWatch) {
      lazyWatch = new MutationObserver((records) => records.forEach((r) => {
        const p = r.target;
        if (p.hidden || !lazyQueue.has(p)) return;
        const run = lazyQueue.get(p);
        lazyQueue.delete(p);
        run();
      }));
    }
    if (!lazyQueue.has(panel)) lazyWatch.observe(panel, { attributes: true, attributeFilter: ["hidden"] });
    lazyQueue.set(panel, fn);
  };

  P.initTabs = (root, opt) => {
    opt = opt || {};
    const tabs = P.$$('[role="tab"]', root);
    const panels = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
    const select = (tab, push) => {
      tabs.forEach((t, i) => {
        const on = t === tab;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        if (panels[i]) panels[i].hidden = !on;
      });
      if (push !== false && opt.key) P.setQs({ [opt.key]: tab.dataset.tab });
      if (opt.onChange) opt.onChange(tab.dataset.tab);
    };
    tabs.forEach((t) => {
      t.addEventListener("click", () => select(t));
      t.addEventListener("keydown", (e) => {
        const i = tabs.indexOf(t);
        let next = null;
        if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (e.key === "Home") next = tabs[0];
        if (e.key === "End") next = tabs[tabs.length - 1];
        if (next) { e.preventDefault(); next.focus(); select(next); }
      });
    });
    let initial = tabs[0];
    if (opt.key) {
      const want = P.qs(opt.key);
      const found = tabs.filter((t) => t.dataset.tab === want)[0];
      if (found) initial = found;
    }
    if (initial) select(initial, false);
    return { select: (name) => {
      const t = tabs.filter((x) => x.dataset.tab === name)[0];
      if (t) select(t);
    } };
  };

  /* ------------------------------------------------------------- toast */
  P.toast = (message, kind) => {
    let host = document.querySelector(".toasts");
    if (!host) {
      host = document.createElement("div");
      host.className = "toasts";
      host.setAttribute("role", "status");
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    const t = document.createElement("div");
    t.className = "toast";
    t.dataset.kind = kind || "info";
    t.textContent = message;
    host.appendChild(t);
    setTimeout(() => t.remove(), 5200);
  };

  P.copy = (text, okMessage) => {
    const done = () => P.toast(okMessage || "Copied to the clipboard", "ok");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, () => P.toast("Could not copy — select and copy manually", "error"));
      return;
    }
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { P.toast("Could not copy", "error"); }
    ta.remove();
  };

  /* ---- optional platform APIs, guarded --------------------------------
     `window.matchMedia` is not universally present: it is missing in
     jsdom, in some embedded webviews, and in several headless renderers
     and screenshot tools. Calling it unguarded at the top of a module —
     which shell.js did — throws before a single line of that module
     runs, so the header, nav, search and footer silently never build and
     the page renders as bare unstyled sections. A progressive-enhancement
     query must never be able to do that, so every read goes through here
     and defaults to "no, the user did not ask for this". */
  P.media = (query) => {
    try { return !!(window.matchMedia && window.matchMedia(query).matches); }
    catch (e) { return false; }
  };
  P.onMedia = (query, handler) => {
    try {
      if (!window.matchMedia) return;
      const mq = window.matchMedia(query);
      if (mq.addEventListener) mq.addEventListener("change", handler);
      else if (mq.addListener) mq.addListener(handler);
    } catch (e) { /* optional API; never fatal */ }
  };

  /* ---- the guide layer ------------------------------------------------
     Product requirement: any technical step keeps a walkthrough within
     reach, and the walkthrough has to be unmistakable rather than a
     footnote. Two builders plus a delegated copy handler cover every
     case on the site.

     THE PAGE NEVER EXECUTES A COMMAND. On the hosted copy there is no
     server behind a static site; on a local copy the tracker's own API
     handles real actions. A guide builds the exact command and hands it
     over — pretending otherwise is the one thing this project refuses
     to do everywhere else, and it would be no more acceptable here. */
  P.cmd = (command, note) =>
    '<div class="cmdline"><code>' + esc(command) + "</code>" +
    '<button type="button" class="cmdline__copy" data-copy="' + esc(command) + '">Copy</button>' +
    (note ? '<p class="cmdline__note">' + note + "</p>" : "") + "</div>";

  P.guide = (title, intro, steps, opt) => {
    opt = opt || {};
    const body = (steps || []).map((s) => {
      const state = s.done ? ' data-done="1"' : (s.blocked ? ' data-blocked="1"' : "");
      const parts = [];
      if (s.body) parts.push('<p class="gs-body">' + s.body + "</p>");
      if (s.command) parts.push(P.cmd(s.command, s.commandNote));
      if (s.note) parts.push('<p class="gs-body dim">' + s.note + "</p>");
      return "<li" + state + '><div><p class="gs-title">' + esc(s.title) + "</p>" +
        parts.join("") + "</div></li>";
    }).join("");
    return '<details class="guide"' + (opt.open ? " open" : "") +
      (opt.id ? ' id="' + esc(opt.id) + '"' : "") + ">" +
      "<summary>" + esc(title) + "</summary>" +
      '<div class="guide__body">' +
        (intro ? "<p>" + intro + "</p>" : "") +
        '<ol class="guide-steps">' + body + "</ol>" +
      "</div></details>";
  };

  /* One delegated listener covers every command block on the page, now
     and after any re-render, without each page script wiring its own. */
  document.addEventListener("click", (e) => {
    const btn = e.target.closest && e.target.closest(".cmdline__copy[data-copy]");
    if (!btn) return;
    P.copy(btn.dataset.copy, "Command copied — run it in your terminal");
    btn.textContent = "Copied";
    btn.dataset.copied = "1";
    setTimeout(() => { btn.textContent = "Copy"; delete btn.dataset.copied; }, 2200);
  });

  P.download = (filename, text, mime) => {
    const blob = new Blob([text], { type: mime || "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
})();
