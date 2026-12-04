/* =====================================================================
   OWCS Comp Tracker — app/motion.js
   A deliberately small motion engine.

   What survived the redesign, and why:
     flow      Native scrolling (compositor-threaded, wheel-smoothed by
               the browser) with gliding in-page anchors, and pointer
               events paused while the page moves so hovers never repaint
               mid-scroll. Lenis was removed: see initFlow.
     reveals   Content rises in once as it enters view. Orientation, not
               decoration — and it can NEVER withhold content (see below).
     progress  A 2px hairline showing position on long pages.
     countUp   Numbers on the dashboard settle rather than snap.

   What was removed, and why:
     Vanta/three.js  616 KB of WebGL for a background texture. It cost
                     more than everything else on the page combined and
                     added nothing a static gradient does not.
     decrypt text    Headings that scramble themselves are movement where
                     a reader is trying to read.
     magnetic / tilt / spotlight
                     Cursor gimmicks that make targets move away from the
                     pointer. Actively worse for aiming at a button.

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

  /* lenis stays null: callers still check it before using it. */
  const M = (window.OWCSMotion = { reduced: reduced, booted: false, lenis: null });

  function safely(name, fn) {
    try { return fn(); } catch (err) {
      if (window.console) console.warn("[motion] " + name + " skipped:", err);
      return undefined;
    }
  }

  /* ------------------------------------------------------------ flow
     The browser scrolls. Lenis used to: it moved the page from a
     main-thread rAF loop, so every busy frame (a re-render, an image
     decoding, a hover repaint) became a visible stutter, its easing added
     lag between the wheel and the page, and a dialog's "no scroll" could
     not hold because it scrolled the page with scrollTo(). Native
     scrolling runs on the compositor and every current browser already
     smooths wheel input, so the page simply scrolls.

     In-page anchors glide (html's scroll-padding-top keeps them clear of
     the sticky header). */
  function initFlow() {
    document.addEventListener("click", (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href^="#"]');
      if (!a || a.getAttribute("href") === "#") return;
      let target = null;
      try { target = document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1))); } catch (err) { return; }
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      history.replaceState(history.state, "", a.getAttribute("href"));
    });
  }

  /* ------------------------------------------------------ scrolling
     While the page is moving, the content under a resting pointer would
     change :hover on every frame: card lifts, glows and tooltips, each
     one a repaint of the page in the middle of a scroll. That was most of
     the jank. html.is-scrolling turns pointer events off on the page body
     until the wheel has been still for a moment (owcs.css).

     Only a wheel turns it on, never a scroll event: a scroll made by code
     (a tab scrolled into view, an anchor, a test driver bringing a button
     into view before clicking it) must leave the next click alone. A wheel
     over something that scrolls inside itself (a dialog, a sideways row)
     is not a page scroll, so it does not count either. */
  function initScrollState() {
    const root = document.documentElement;
    let timer = 0, on = false;
    const settle = () => { timer = 0; on = false; root.classList.remove("is-scrolling"); };
    const inner = (el) => {
      for (; el && el !== document.body && el !== root; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight + 1) {
          const oy = getComputedStyle(el).overflowY;
          if (oy === "auto" || oy === "scroll") return true;
        }
      }
      return false;
    };
    addEventListener("wheel", (e) => {
      if (!on) {
        if (e.ctrlKey || !e.deltaY || root.scrollHeight <= innerHeight || inner(e.target)) return;
        on = true; root.classList.add("is-scrolling");
      }
      clearTimeout(timer);
      timer = setTimeout(settle, 140);
    }, { passive: true });
    addEventListener("pointerdown", () => { if (on) { clearTimeout(timer); settle(); } }, { passive: true });
  }

  /* ------------------------------------------------------- progress */
  function initProgress() {
    if (reduced) return;
    if (document.body.scrollHeight < window.innerHeight * 1.8) return;
    const bar = document.createElement("div");
    bar.className = "scroll-progress";
    bar.setAttribute("aria-hidden", "true");
    document.body.appendChild(bar);
    let ticking = false;
    const update = () => {
      ticking = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      bar.style.transform = "scaleX(" + (max > 0 ? Math.min(1, window.scrollY / max).toFixed(4) : 0) + ")";
    };
    addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(update);
    }, { passive: true });
    update();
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
    safely("flow", initFlow);
    safely("scrolling", initScrollState);
    safely("progress", initProgress);
    safely("counts", () => $$("[data-count-to]").forEach(M.countUp));
  };
})();
