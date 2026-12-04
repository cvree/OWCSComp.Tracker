/* =====================================================================
   OWCS Comp Tracker — app/motion.js
   A deliberately small motion engine.

   Scrolling is the browser's own, with nothing added: no smooth-scroll
   engine, no reveal-on-scroll, no progress bar, no scroll listeners.
   All that is left here:
     countUp   Numbers on the dashboard settle rather than snap.

   Hard rules: prefers-reduced-motion or Save-Data disables everything;
   no layer may throw; the page is complete with this file absent.
   ===================================================================== */
(function () {
  "use strict";

  /* matchMedia is optional in the platform — absent in jsdom, in some
     embedded webviews and in several headless renderers. Calling it
     unguarded at module top level throws before anything below runs,
     which takes the whole file down over a progressive-enhancement
     query. This file loads with `defer` and may run before core.js has
     defined P.media, so it carries its own copy of the guard. */
  const mq = (q) => {
    try { return !!(window.matchMedia && window.matchMedia(q).matches); }
    catch (e) { return false; }
  };
  const reduced =
    mq("(prefers-reduced-motion: reduce)") ||
    (navigator.connection && navigator.connection.saveData === true);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

  /* lenis stays null: older callers check it and fall back to native. */
  const M = (window.OWCSMotion = { reduced: reduced, booted: false, lenis: null });

  function safely(name, fn) {
    try { return fn(); } catch (err) {
      if (window.console) console.warn("[motion] " + name + " skipped:", err);
      return undefined;
    }
  }

  /* -------------------------------------------------------- countUp
     0 → target over 0.8 s, quadratic ease-out (what GSAP calls
     "power2.out"), on plain requestAnimationFrame. */
  M.countUp = function (el) {
    const target = parseFloat(el.dataset.countTo || el.textContent) || 0;
    const suffix = el.dataset.countSuffix || "";
    const settle = () => { el.textContent = (target % 1 ? target.toFixed(1) : target) + suffix; };
    if (reduced || typeof requestAnimationFrame !== "function") { settle(); return; }
    const DUR = 800;
    let t0 = null;
    const frame = (now) => {
      if (t0 === null) t0 = now;
      const p = Math.min(1, (now - t0) / DUR);
      if (p >= 1) { settle(); return; }
      const v = target * (1 - (1 - p) * (1 - p));
      el.textContent = (target % 1 ? v.toFixed(1) : Math.round(v)) + suffix;
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  };

  /* ---------------------------------------------------------- boot */
  M.boot = function () {
    if (M.booted) return;
    M.booted = true;
    safely("counts", () => $$("[data-count-to]").forEach(M.countUp));
  };
})();
