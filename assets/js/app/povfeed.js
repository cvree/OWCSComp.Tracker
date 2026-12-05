/* =====================================================================
   OWCS Comp Tracker — app/povfeed.js
   The home page's "Player POVs": ObsSojourn's newest uploads, one video
   per player per series, grouped by series, highest event level first (newest within a level). Each
   tile opens that player's POV on YouTube.

   Data: assets/data/pov_vods.v1.js (window.OWCS_POV_VODS), refreshed by
   pipeline/pov_feed.py from the channel's public feed. Titles read

       [ Player ] Tagline | Team A vs Team B | Event

   Only OWCS series are shown; the channel also posts collegiate and
   other events, which the "All on YouTube" link still reaches.
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  const DATA = window.OWCS_POV_VODS;
  if (!P) return;
  const esc = P.esc;
  const PAGE = 4;                       /* series per page */
  const OWCS = /\bOWCS\b|World Finals|Midseason|Champions Clash/i;
  const TITLE = /^\s*\[\s*([^\]]+?)\s*\]\s*(.*?)\s*\|\s*(.+?)\s+vs\.?\s+(.+?)\s*\|\s*(.+?)\s*$/i;

  /* ----------------------------------------------------- team lookup */
  const norm = (s) => String(s || "").toLowerCase().replace(/^the\s+/, "").replace(/[^a-z0-9]/g, "");
  /* Looser key for titles typed by hand: "Risk" is "Team Risk", "Gatos
     Guappos" is "Gatos Guapos". Drops a leading/trailing "team",
     "esports" or "gaming" and doubled letters. */
  const loose = (s) => norm(s).replace(/^team|team$|esports$|gaming$/g, "").replace(/(.)\1+/g, "$1");
  let names = null;
  const looseNames = new Map();
  function teamId(name) {
    if (!names) {
      names = new Map();
      const T = window.OWCS_SHEET_TIERS;
      if (T && T.teams) Object.keys(T.teams).forEach((id) => {
        const row = T.teams[id];
        const nm = Array.isArray(row) ? row[0] : row && row.name;
        names.set(norm(nm), id);
        if (!looseNames.has(loose(nm))) looseNames.set(loose(nm), id);
      });
      ((P.pub && P.pub.teams) || []).forEach((t) => {
        if (t && t.id) {
          names.set(norm(t.name), t.id); if (t.code) names.set(norm(t.code), t.id);
          looseNames.set(loose(t.name), t.id);
        }
      });
    }
    return names.get(norm(name)) || (loose(name) && looseNames.get(loose(name))) || null;
  }

  /* ------------------------------------------------------- grouping */
  function series() {
    const vids = (DATA && DATA.videos) || [];
    const groups = new Map();
    vids.forEach((v) => {
      const m = TITLE.exec(v.title || "");
      if (!m) return;
      const ev = m[5];
      if (!OWCS.test(ev)) return;
      const key = norm(m[3]) + "|" + norm(m[4]) + "|" + norm(ev);
      let g = groups.get(key);
      if (!g) groups.set(key, g = { a: m[3], b: m[4], event: ev, latest: "", povs: [] });
      g.povs.push({ id: v.id, player: m[1], tag: m[2], published: v.published, duration: v.duration });
      if ((v.published || "") > g.latest) g.latest = v.published || "";
    });
    const out = Array.from(groups.values());
    out.forEach((g) => g.povs.sort((x, y) => x.player.localeCompare(y.player, undefined, { sensitivity: "base" })));
    /* Highest level of play first, among recent uploads (owner,
       2026-12-05): World Finals, then international events, grand
       finals, playoffs, then the stage. Ties and anything older than
       RECENT days before the newest upload go newest first. */
    const newest = out.reduce((m, g) => (g.latest > m ? g.latest : m), "");
    const cut = newest ? new Date(Date.parse(newest) - RECENT * 86400000).toISOString() : "";
    out.forEach((g) => { g.level = g.latest >= cut ? level(g.event) : 0; });
    return out.sort((x, y) => (y.level - x.level) || (y.latest > x.latest ? 1 : y.latest < x.latest ? -1 : 0));
  }
  const RECENT = 21;
  function level(ev) {
    const e = String(ev || "");
    if (/World Finals/i.test(e)) return 6;
    if (/Champions Clash|Midseason|Major/i.test(e)) return 5;
    if (/Grand Final/i.test(e)) return 4;
    if (/Playoff|Final|Third Place|Bracket/i.test(e)) return 3;
    if (/Group|Stage|Swiss|Regular/i.test(e)) return 2;
    return 1;
  }

  /* -------------------------------------------------------- drawing */
  const fmtLen = (s) => {
    if (!s) return "";
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(sec).padStart(2, "0");
  };
  const day = (iso) => {
    const d = iso ? new Date(iso) : null;
    return d && !isNaN(d) ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "";
  };

  function team(name) {
    const id = teamId(name);
    const inner = '<span class="pv-team__logo">' + P.teamMark(id ? id : { id: name, name: name }, 28) + "</span>" +
      '<span class="pv-team__name">' + esc(name) + "</span>";
    return id
      ? '<a class="pv-team" href="team.html?id=' + encodeURIComponent(id) + '">' + inner + "</a>"
      : '<span class="pv-team">' + inner + "</span>";
  }

  function pov(p) {
    const url = "https://www.youtube.com/watch?v=" + encodeURIComponent(p.id);
    return '<li><a class="pv-pov" href="' + esc(url) + '" target="_blank" rel="noopener" title="' +
      esc(p.player + " — " + p.tag + " (opens YouTube)") + '">' +
      '<span class="pv-pov__thumb"><img src="https://i.ytimg.com/vi/' + esc(p.id) + '/mqdefault.jpg" alt="" width="320" height="180" loading="lazy" decoding="async">' +
        (p.duration ? '<span class="pv-pov__len mono">' + fmtLen(p.duration) + "</span>" : "") + "</span>" +
      '<span class="pv-pov__player">' + esc(p.player) + "</span>" +
      '<span class="pv-pov__tag">' + esc(p.tag) + "</span>" +
      "</a></li>";
  }

  function card(g) {
    return '<article class="pv-series">' +
      '<header class="pv-series__head">' +
        team(g.a) + '<span class="pv-series__vs">vs</span>' + team(g.b) +
        '<span class="pv-series__ev dim small">' + esc(g.event) + (g.latest ? " · " + esc(day(g.latest)) : "") + "</span>" +
      "</header>" +
      '<ul class="pv-povs">' + g.povs.map(pov).join("") + "</ul>" +
      "</article>";
  }

  let shown = PAGE;
  function render() {
    const host = document.getElementById("pov");
    if (!host) return;
    const all = series();
    const ch = (DATA && DATA.channel) || {};
    /* the channel links live here, not in index.html, which names no
       third-party URL (pipeline/test_site.py) */
    const link = document.getElementById("pov-channel");
    if (link && ch.url && !link.firstChild) {
      link.outerHTML = '<a class="sec-link" href="' + esc(ch.url) + '" target="_blank" rel="noopener">All on YouTube →</a>';
      const lede = document.getElementById("pov-lede");
      if (lede) lede.innerHTML = "From " +
        '<a href="' + esc(ch.url) + '" target="_blank" rel="noopener">' + esc(ch.name || "ObsSojourn") + "</a>.";
    }
    if (!all.length) {
      host.innerHTML = P.empty("◇", "No player POVs yet",
        "ObsSojourn’s newest OWCS uploads appear here. " +
        (ch.url ? '<a href="' + esc(ch.url) + '" target="_blank" rel="noopener">See the channel →</a>' : ""));
      return;
    }
    const left = all.length - Math.min(shown, all.length);
    host.innerHTML = '<div class="pv-list">' + all.slice(0, shown).map(card).join("") + "</div>" +
      (left > 0 ? '<div class="row u-mt-5"><button type="button" class="btn btn--ghost" id="pov-more">Show ' +
        Math.min(PAGE, left) + " more series</button></div>" : "");
    const more = document.getElementById("pov-more");
    if (more) more.addEventListener("click", () => { shown += PAGE; render(); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", render);
  else render();

  P.povFeed = { series: series, teamId: teamId, level: level };
})();
