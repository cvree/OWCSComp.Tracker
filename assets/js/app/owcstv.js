/* =====================================================================
   OWCS Comp Tracker — app/owcstv.js
   OWCS TV: the official Twitch channel inside the World Finals tab.

     P.owcsTV.mount(el, opts)   draw the set into el
     P.owcsTV.paint()           redraw the off-air screen and the bar
                                (the player itself is never touched)

   opts.channel()   the Twitch channel to tune to (the next series'
                    stream in the schedule; ow_esports when it names none)
   opts.offAir(st)  the HTML of the off-air screen for state st
   opts.onLive()    the channel just went live while the page was open

   States: idle (not tuned in), loading, offline, online, failed, off
   (the viewer switched the TV off). The off-air screen covers the
   player in every state but online. Twitch's own embed script reports
   ONLINE and OFFLINE, so the page needs no API key.

   The off-air screen with the next series' timer is the default; the
   timer (or anywhere on the screen) tunes in (owner, 2026-12-06). Twitch
   needs a host name, so a page without one links out instead. The set is
   always the wide theatre layout, and the chat always sits beside it on
   https (no toggles).
   ===================================================================== */
(function () {
  "use strict";
  const P = window.OWCS;
  if (!P) return;
  const esc = P.esc;
  const SCRIPT = "https://player.twitch.tv/js/embed/v1.js";

  let el = null, opts = null, player = null, state = "idle", channel = "ow_esports", guard = null, scriptP = null, wasLive = false;
  const embeddable = () => !!location.hostname && /^https?:$/.test(location.protocol);
  const auto = () => location.protocol === "https:";

  function script() {
    if (window.Twitch && window.Twitch.Player) return Promise.resolve();
    if (scriptP) return scriptP;
    scriptP = new Promise((ok, no) => {
      const s = document.createElement("script");
      s.src = SCRIPT;
      s.async = true;
      s.onload = () => (window.Twitch && window.Twitch.Player ? ok() : no());
      s.onerror = () => { scriptP = null; no(); };
      document.head.appendChild(s);
    });
    return scriptP;
  }

  function setState(s) { state = s; paint(); }

  function start() {
    if (!embeddable()) { setState("failed"); return; }
    if (player) return;
    setState("loading");
    clearTimeout(guard);
    guard = setTimeout(() => { if (state === "loading") setState("failed"); }, 15000);
    script().then(() => {
      if (state !== "loading") return;
      const T = window.Twitch.Player;
      const box = el.querySelector(".wf-tv__player");
      box.innerHTML = '<div id="wf-tv-embed"></div>';
      try {
        player = new T("wf-tv-embed", { channel: channel, parent: [location.hostname], width: "100%", height: "100%", muted: true, autoplay: true });
      } catch (e) { setState("failed"); return; }
      player.addEventListener(T.READY, () => { if (state === "loading") setState("offline"); });
      player.addEventListener(T.OFFLINE, () => { if (state !== "off") setState("offline"); });
      player.addEventListener(T.ONLINE, live);
      player.addEventListener(T.PLAYING, () => { if (state !== "online" && state !== "off") live(); });
    }, () => { if (state === "loading") setState("failed"); });
  }

  function live() {
    if (state === "off") return;
    const first = state !== "online";
    setState("online");
    try { player.play(); } catch (e) { /* the player plays itself */ }
    if (first) {
      el.classList.remove("is-flash");
      void el.offsetWidth;
      el.classList.add("is-flash");
      setTimeout(() => el && el.classList.remove("is-flash"), 1600);
      if (wasLive === false && opts.onLive) opts.onLive();
      wasLive = true;
    }
  }

  function chat() {
    const box = el.querySelector(".wf-tv__chat");
    /* Always on https; elsewhere (the test server) once tuned in, so a
       page nobody tuned never calls Twitch. */
    const want = embeddable() && state !== "failed" && (auto() || state !== "idle");
    box.hidden = !want;
    el.classList.toggle("has-chat", want);
    if (want && !box.firstChild) {
      box.innerHTML = '<iframe title="Twitch chat" src="https://www.twitch.tv/embed/' + encodeURIComponent(channel) +
        "/chat?darkpopout&amp;parent=" + encodeURIComponent(location.hostname) + '"></iframe>';
    } else if (!want) box.innerHTML = "";
  }

  const STATUS = { online: "Live", offline: "Off air", loading: "Tuning in", failed: "Off air", idle: "Off air" };
  function paint() {
    if (!el) return;
    el.dataset.state = state;
    const stage = el.closest(".wf-stage");
    if (stage) stage.classList.add("is-theater");
    const off = el.querySelector(".wf-tv__off");
    off.hidden = state === "online";
    if (state !== "online") off.innerHTML = opts.offAir(state);
    const tw = "https://www.twitch.tv/" + encodeURIComponent(channel);
    el.querySelector(".wf-tv__bar").innerHTML =
      '<span class="wf-tv__status' + (state === "online" ? " is-live" : "") + '"><i aria-hidden="true"></i>' + STATUS[state] + "</span>" +
      '<a class="wf-tv__ch" href="' + tw + '" rel="noopener" target="_blank">twitch.tv/<b>' + esc(channel) + "</b></a>" +
      '<span class="wf-grow"></span>' +
      '<span class="wf-tv__clock" data-tv-clock>' + esc((opts.clock && opts.clock()) || "") + "</span>";
    chat();
  }

  function onClick(e) {
    const b = e.target.closest("[data-tv]");
    /* The timer, or anywhere else on the off-air screen, plays the game. */
    const screen = !b && e.target.closest(".wf-tv__off") && !e.target.closest("a,button");
    if ((!b || !el.contains(b)) && !screen) return;
    if ((screen || b.dataset.tv === "start") && (state === "idle" || state === "failed")) {
      if (!embeddable()) { window.open("https://www.twitch.tv/" + encodeURIComponent(channel), "_blank", "noopener"); return; }
      player = null;
      start();
    }
  }

  function mount(node, o) {
    el = node;
    opts = o;
    channel = (o.channel && o.channel()) || channel;
    el.innerHTML = '<div class="wf-tv__body"><div class="wf-tv__screen">' +
      '<div class="wf-tv__player"></div><div class="wf-tv__off"></div>' +
      '<div class="wf-tv__flash" aria-hidden="true"><b>Live</b></div></div>' +
      '<div class="wf-tv__chat" hidden></div></div><div class="wf-tv__bar"></div>';
    el.addEventListener("click", onClick);
    state = "idle";
    paint();
  }

  P.owcsTV = {
    mount: mount,
    paint: paint,
    state: () => state,
    channel: () => channel,
  };
})();
