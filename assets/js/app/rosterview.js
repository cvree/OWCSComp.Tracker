/* =====================================================================
   OWCS Comp Tracker — app/rosterview.js
   A team's roster for one event, in a dialog: the players by role, the
   coaches and staff, and where each of them streams.

     P.rosterView.open(teamId, eventId, { from: element })
     P.rosterView.has(teamId, eventId)      -> true when a roster is on file
     P.rosterView.button(teamId, eventId, innerHtml, name)
                                            -> innerHtml wrapped in a button
                                               that opens it (or innerHtml)

   Any element with data-roster="<team id>" (and data-roster-event) opens
   it on click, on every page that loads this file and rosters.v1.js.
   Data: window.OWCS_ROSTERS (pipeline/liquipedia_rosters.py).
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  const R = window.OWCS_ROSTERS;
  if (!P || !R || !R.events) return;
  const esc = P.esc;
  const S = window.OWCS_SCHEDULE;
  const EVENTS = (S && S.events) || [];

  /* An event the team played, newest first, for a team with no roster
     on file for the event asked about. */
  function find(teamId, eventId) {
    if (!teamId) return null;
    const at = eventId && R.events[eventId] && R.events[eventId][teamId];
    if (at) return { ev: eventId, t: at };
    const order = EVENTS.map((e) => e.id).reverse();
    Object.keys(R.events).forEach((k) => { if (order.indexOf(k) < 0) order.push(k); });
    for (let i = 0; i < order.length; i++) {
      const t = R.events[order[i]] && R.events[order[i]][teamId];
      if (t) return { ev: order[i], t: t };
    }
    return null;
  }
  const has = (teamId, eventId) => !!find(teamId, eventId);

  const evName = (id) => {
    const e = EVENTS.find((x) => x.id === id);
    return e ? e.name : id;
  };
  const teamName = (id, t) => (P.anyTeamName ? P.anyTeamName(id) : (t && t.lp) || id);

  /* ------------------------------------------------------------ marks */
  const flag = (cc) => {
    if (!cc || !/^[a-z]{2}$/i.test(cc)) return "";
    const up = cc.toUpperCase();
    return String.fromCodePoint(0x1F1E6 + up.charCodeAt(0) - 65, 0x1F1E6 + up.charCodeAt(1) - 65);
  };
  const LINK = {
    twitch: { label: "Twitch", live: true },
    chzzk: { label: "CHZZK", live: true },
    soop: { label: "SOOP", live: true },
    bilibili: { label: "Bilibili", live: true },
    douyu: { label: "Douyu", live: true },
    huya: { label: "Huya", live: true },
    kick: { label: "Kick", live: true },
    youtube: { label: "YouTube" },
    x: { label: "X" },
  };
  const ICON = {
    twitch: '<path d="M5 3 3.5 6.5V19H8v2.5h2.5L13 19h3.5l4.5-4.5V3H5Zm14 10.5-2.75 2.75H12l-2.5 2.5v-2.5H6V5h13v8.5ZM15 7.5h-1.75v4.75H15V7.5Zm-4.5 0H8.75v4.75h1.75V7.5Z"/>',
    youtube: '<path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.5 2.5 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.5 2.5 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8ZM10 15V9l5.2 3L10 15Z"/>',
    x: '<path d="M17.5 3h3l-6.6 7.6L21.7 21h-6.1l-4.8-6.3L5.3 21h-3l7.1-8.1L2 3h6.2l4.3 5.7L17.5 3Zm-1 16.2h1.7L7.6 4.7H5.8l10.7 14.5Z"/>',
    live: '<circle cx="12" cy="12" r="3.2"/><path d="M7.1 7.1a7 7 0 0 0 0 9.8M16.9 7.1a7 7 0 0 1 0 9.8M4.3 4.3a11 11 0 0 0 0 15.4M19.7 4.3a11 11 0 0 1 0 15.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  };
  const icon = (k) => '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor">' +
    (ICON[k] || ICON.live) + "</svg>";

  function links(person, handle) {
    const list = (person && person.links) || [];
    if (!list.length) return "";
    return '<span class="rv-links">' + list.map((l) => {
      const k = l[0], url = l[1], d = LINK[k] || { label: k };
      return '<a class="rv-link rv-link--' + esc(k) + (d.live ? " is-live" : "") + '" href="' + esc(url) +
        '" target="_blank" rel="noopener" title="' + esc(handle + " on " + d.label) + '">' + icon(k) +
        "<span>" + esc(d.label) + "</span></a>";
    }).join("") + "</span>";
  }

  function personRow(r, i) {
    const p = (r.p && R.people[r.p]) || null;
    const cc = (p && p.cc) || r.flag;
    const tags = [];
    if (r.sub) tags.push("Sub");
    if (r.dnp) tags.push("Did not play");
    const name = p && p.name && p.name.toLowerCase() !== r.h.toLowerCase() ? p.name : "";
    const handle = p && p.wiki
      ? '<a class="rv-p__h" href="' + esc(p.wiki) + '" target="_blank" rel="noopener">' + esc(r.h) + "</a>"
      : '<span class="rv-p__h">' + esc(r.h) + "</span>";
    return '<li class="rv-p' + (r.dnp ? " is-dnp" : "") + '" style="--i:' + i + '">' +
      '<span class="rv-p__flag"' + (p && p.country ? ' title="' + esc(p.country) + '"' : "") + ">" +
      (flag(cc) ? '<span role="img" aria-label="' + esc((p && p.country) || cc.toUpperCase()) + '">' + flag(cc) + "</span>" : "") + "</span>" +
      '<span class="rv-p__id">' + handle +
      (name ? '<span class="rv-p__nm">' + esc(name) + (p.local && p.local !== p.name ? " · " + esc(p.local) : "") + "</span>" : "") +
      (r.staff ? '<span class="rv-p__role">' + esc(r.staff) + "</span>" : "") +
      (tags.length ? '<span class="rv-p__tags">' + tags.map((t) => "<i>" + esc(t) + "</i>").join("") + "</span>" : "") + "</span>" +
      links(p, r.h) + "</li>";
  }

  const ROLES = ["Tank", "Damage", "Support", "Flex"];
  function body(teamId, ev, t) {
    const players = t.roster.filter((r) => !r.staff && !r.former);
    const staff = t.roster.filter((r) => r.staff && !r.former);
    let i = 0;
    const group = (title, rows) => rows.length
      ? '<section class="rv-g"><h3 class="rv-g__h">' + esc(title) + '<span class="rv-g__n">' + rows.length + "</span></h3>" +
        '<ul class="rv-list">' + rows.map((r) => personRow(r, i++)).join("") + "</ul></section>" : "";
    const byRole = ROLES.map((role) => {
      const rows = players.filter((r) => (r.role || "Flex") === role);
      rows.sort((a, b) => (a.dnp ? 1 : 0) - (b.dnp ? 1 : 0) || (a.sub ? 1 : 0) - (b.sub ? 1 : 0));
      return group(role, rows);
    }).join("");
    return '<header class="rv__head"><span class="rv__mark">' + P.teamMark(teamId, 56) + "</span>" +
      '<div class="rv__ttl"><p class="rv__ev">' + esc(evName(ev)) + "</p>" +
      '<h2 id="rv-h">' + esc(teamName(teamId, t)) + "</h2>" +
      '<p class="rv__facts"><span><b>' + players.filter((r) => !r.dnp).length + "</b> played</span>" +
      (players.some((r) => r.dnp) ? "<span><b>" + players.filter((r) => r.dnp).length + "</b> on the bench</span>" : "") +
      (staff.length ? "<span><b>" + staff.length + "</b> staff</span>" : "") + "</p></div></header>" +
      '<div class="rv__body">' + byRole + group("Coaches and staff", staff) + "</div>" +
      (t.near && P.isAdmin && P.isAdmin() ? '<p class="rv__admin small dim">Players from ' + esc(evName(t.near)) +
        ": Liquipedia fills this event's line-up from match data the importer could not read yet.</p>" : "") +
      '<footer class="rv__foot">' + (t.src ? '<a class="btn btn--sm btn--ghost" href="' + esc(t.src) +
        '" target="_blank" rel="noopener">Liquipedia ↗</a>' : "") + "</footer>";
  }

  /* ----------------------------------------------------------- dialog */
  let dlg = null, from = null;
  function ensure() {
    if (dlg) return dlg;
    dlg = document.createElement("dialog");
    dlg.className = "sv rv";
    dlg.setAttribute("aria-labelledby", "rv-h");
    dlg.innerHTML = '<div class="sv__box rv__box" tabindex="-1"><button type="button" class="sv__x" data-rv-close aria-label="Close">' +
      '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>' +
      '<div class="rv__in"></div></div>';
    document.body.appendChild(dlg);
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg || e.target.closest("[data-rv-close]")) dlg.close();
    });
    dlg.addEventListener("close", () => {
      if (from && from.isConnected) from.focus({ preventScroll: true });
      from = null;
    });
    return dlg;
  }
  function open(teamId, eventId, opt) {
    const hit = find(teamId, eventId);
    if (!hit) return false;
    ensure();
    from = (opt && opt.from) || document.activeElement;
    dlg.querySelector(".rv__in").innerHTML = body(teamId, hit.ev, hit.t);
    if (!dlg.open) dlg.showModal();
    const box = dlg.querySelector(".sv__box");
    box.scrollTop = 0;
    box.focus({ preventScroll: true });
    return true;
  }

  function button(teamId, eventId, inner, name, cls) {
    if (!has(teamId, eventId)) return inner;
    return '<button type="button" class="rv-btn' + (cls ? " " + cls : "") + '" data-roster="' + esc(teamId) + '"' +
      (eventId ? ' data-roster-event="' + esc(eventId) + '"' : "") + ' aria-label="' + esc((name || teamName(teamId)) + " roster") +
      '" title="' + esc((name || teamName(teamId)) + " roster") + '">' + inner + "</button>";
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-roster]");
    if (!b || (dlg && dlg.contains(b))) return;
    if (open(b.dataset.roster, b.dataset.rosterEvent || null, { from: b })) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);

  P.rosterView = { open: open, has: has, button: button };
})();
