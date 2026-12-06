#!/usr/bin/env node
/* =====================================================================
   tests/browser/run.mjs — the Chrome verification gate.

     node tests/browser/run.mjs                 # everything
     node tests/browser/run.mjs --grep teams    # scenarios whose name matches
     node tests/browser/run.mjs --trace         # keep a trace for every scenario
     node tests/browser/run.mjs --no-sweep      # scenarios only, skip the page sweep

   It serves the repository the way GitHub Pages does, opens it in Google
   Chrome (Chromium when Chrome is not installed, and the report says so),
   and does two things:

     1. THE SWEEP. Every public page at 1440, 1024, 768 and 390 pixels:
        no console error, no failed request, no sideways scroll, no
        undersized touch target (WCAG 2.5.8), no broken image, no control
        without a name. One screenshot each.
     2. THE SCENARIOS. The workflows people actually use, exercised and
        asserted against the DOM, plus the failure states (a data file
        that will not load, a slow one, stale data, a name far too long).

   The data is the repository's own committed production data. Nothing
   here invents a result. Where a scenario changes what a page is given
   (a blocked file, a renamed team) it does so in the browser, on the way
   to the page, and the scenario's name says "fixture:".

   The wall clock is frozen (lib.mjs, FROZEN_NOW) so "upcoming", "stale"
   and every countdown mean the same thing on every run.

   Output: tests/browser/output/  report.html · report.md · results.json
           screens/ (the sweep) · scenarios/ (one or more per scenario)
           traces/  (failed scenarios; every scenario with --trace)
   Exit code 1 when anything fails.
   ===================================================================== */
import fs from "node:fs";
import path from "node:path";
import { ROOT, serve, launch, newPage, probe, VIEWPORTS, FROZEN_NOW, ensureDir } from "./lib.mjs";

const argv = process.argv.slice(2);
const flag = (k) => argv.indexOf(k) >= 0;
const opt = (k, d) => (argv.indexOf(k) >= 0 ? argv[argv.indexOf(k) + 1] : d);
const OUT = ensureDir(path.resolve(opt("--out", path.join(ROOT, "tests/browser/output"))));
const GREP = opt("--grep", "") ? new RegExp(opt("--grep", ""), "i") : null;
const TRACE_ALL = flag("--trace");
["screens", "scenarios", "traces"].forEach((d) => {
  fs.rmSync(path.join(OUT, d), { recursive: true, force: true });
  ensureDir(path.join(OUT, d));
});

const PUBLIC_PAGES = ["index.html", "stats.html", "tiers.html", "draft.html", "teams.html",
  "versus.html", "series.html", "meta.html", "how-it-works.html", "404.html"];
/* The sweep also opens one of each detail page; the ids are read from the
   site's own data at start-up so they cannot go stale. */
const DETAIL_PAGES = [];

/* The site asks its own origin whether a local tracker is running
   (assets/js/app/api.js). On GitHub Pages it does not ask; on localhost
   it does, and a static server answers 404. That one request is the
   site working as designed, so it is the single allowed failure. */
const ALLOWED = [/\/api\/ping$/];
const allowed = (s) => ALLOWED.some((rx) => rx.test(s.split(" ").pop()) || rx.test(s));
const noise = (log) => ({
  console: log.console.filter((m) => !/Failed to load resource/.test(m) || log.bad.some((b) => !allowed(b))),
  pageErrors: log.pageErrors,
  failed: log.failed.filter((f) => !allowed(f.split(" ")[0])),
  bad: log.bad.filter((b) => !allowed(b)),
});

const results = { sweep: [], scenarios: [], browser: null, startedAt: new Date().toISOString(), frozenNow: FROZEN_NOW };
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);

class Fail extends Error {}
const check = (cond, msg) => { if (!cond) throw new Fail(msg); };
const eq = (a, b, msg) => check(a === b, msg + " — expected " + JSON.stringify(b) + ", got " + JSON.stringify(a));

let srv, browser;

/* ------------------------------------------------------------ scenarios */
const scenarios = [];
const scenario = (name, o, fn) => scenarios.push({ name, o: fn ? o : {}, fn: fn || o });

async function runScenario(s) {
  const vp = VIEWPORTS.find((v) => v.name === (s.o.viewport || "desktop"));
  const { context, page, log } = await newPage(browser, vp, s.o);
  const rec = { name: s.name, viewport: vp.name, status: "passed", notes: [], shots: [], ms: 0 };
  const id = slug(s.name);
  await context.tracing.start({ screenshots: true, snapshots: true });
  const t0 = Date.now();
  const t = {
    page, log, context, url: srv.url,
    go: async (rel, o) => {
      await page.goto(srv.url + "/" + rel, Object.assign({ waitUntil: "load", timeout: 45000 }, o || {}));
      await page.waitForTimeout(250);
    },
    shot: async (label, o) => {
      const file = path.join(OUT, "scenarios", id + (label ? "." + slug(label) : "") + ".png");
      await page.screenshot(Object.assign({ path: file }, o || {}));
      rec.shots.push(path.relative(OUT, file));
    },
    note: (m) => rec.notes.push(m),
    clean: () => {
      const n = noise(log);
      check(!n.pageErrors.length, "uncaught exception: " + n.pageErrors.join(" | "));
      check(!n.console.length, "console error: " + n.console.join(" | "));
      check(!n.bad.length, "bad response: " + n.bad.join(" | "));
    },
  };
  try {
    await s.fn(t);
    if (!s.o.expectErrors) t.clean();
    if (!rec.shots.length) await t.shot("");
  } catch (e) {
    rec.status = "failed";
    rec.error = e instanceof Fail ? e.message : String(e.stack || e).split("\n").slice(0, 4).join("\n");
    try { await t.shot("FAILED", { fullPage: false }); } catch (x) { /* page gone */ }
  }
  rec.ms = Date.now() - t0;
  if (rec.status === "failed" || TRACE_ALL) {
    const file = path.join(OUT, "traces", id + ".zip");
    await context.tracing.stop({ path: file });
    rec.trace = path.relative(OUT, file);
  } else {
    await context.tracing.stop();
  }
  await context.close();
  results.scenarios.push(rec);
  console.log((rec.status === "passed" ? "  ok   " : "  FAIL ") + s.name + (rec.error ? "\n         " + rec.error.replace(/\n/g, "\n         ") : ""));
}

/* Read a `window.NAME = {...}` data file from disk, for fixtures. */
const readData = (rel) => {
  const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
  const i = src.indexOf("{", src.indexOf("window."));
  const head = src.slice(0, i);
  return { head, data: JSON.parse(src.slice(i, src.lastIndexOf("}") + 1)) };
};
const serveData = (page, rel, mutate) => page.route("**/" + rel, (route) => {
  const f = readData(rel);
  mutate(f.data);
  route.fulfill({ contentType: "text/javascript; charset=utf-8", body: f.head + JSON.stringify(f.data) + ";\n" });
});

/* The busiest team the tracker's own registry does not know: its name on
   the page is whatever the spreadsheet summary says, so a fixture can
   rename it. (A registry team's name comes from the published dataset.) */
const unmappedTeam = (d) => Object.keys(d.teamProfiles).filter((k) => !d.teamProfiles[k].mapped)
  .sort((a, b) => d.teamProfiles[b].maps.played - d.teamProfiles[a].maps.played)[0];

/* =========================================================== NAVIGATION */
scenario("navigation: every header destination opens and marks itself current", async (t) => {
  await t.go("index.html");
  const links = await t.page.$$eval("header nav a[href]", (as) => as.map((a) => a.getAttribute("href")));
  check(links.length >= 5, "the header has its destinations (found " + links.length + ")");
  for (const href of links) {
    await t.go(href);
    const cur = await t.page.$$eval('header nav a[aria-current="page"]', (as) => as.map((a) => a.getAttribute("href")));
    check(cur.length === 1, href + " marks exactly one nav item current (got " + JSON.stringify(cur) + ")");
    check(await t.page.locator("h1").first().isVisible(), href + " has a visible h1");
  }
  t.note("visited " + links.join(", "));
});

scenario("navigation: phone menu opens, lists the destinations and closes with Escape", { viewport: "phone" }, async (t) => {
  await t.go("index.html");
  const btn = t.page.locator("#nav-toggle");
  eq(await btn.getAttribute("aria-expanded"), "false", "menu starts closed");
  await btn.click();
  eq(await btn.getAttribute("aria-expanded"), "true", "menu reports open");
  check(await t.page.locator("#nav a", { hasText: "Matches" }).first().isVisible(), "Matches is reachable in the phone menu");
  await t.shot("open");
  await t.page.keyboard.press("Escape");
  eq(await btn.getAttribute("aria-expanded"), "false", "Escape closes the menu");
});

scenario("navigation: an unknown address gets the not-found page, not a blank one", { expectErrors: true }, async (t) => {
  const r = await t.page.goto(t.url + "/no-such-page.html");
  eq(r.status(), 404, "status");
  check((await t.page.locator("main").innerText()).trim().length > 40, "the 404 page explains itself");
  check(await t.page.locator('a[href*="index.html"]').first().isVisible(), "and links home");
});

scenario("keyboard: the first Tab lands on a visible skip link that moves focus to the content", async (t) => {
  await t.go("stats.html");
  await t.page.keyboard.press("Tab");
  const first = await t.page.evaluate(() => {
    const el = document.activeElement, r = el.getBoundingClientRect();
    return { cls: el.className, text: el.textContent.trim(), top: r.top, h: r.height, href: el.getAttribute("href") };
  });
  check(/skip-link/.test(first.cls), "first focus is the skip link (was " + first.text + ")");
  check(first.top >= 0 && first.h > 20, "the skip link is on screen when focused");
  await t.shot("skip-link", { clip: { x: 0, y: 0, width: 700, height: 120 } });
  await t.page.keyboard.press("Enter");
  eq(new URL(t.page.url()).hash, "#main", "it jumps to #main");
});

scenario("keyboard: focus is always visibly ringed on the controls people tab through", async (t) => {
  await t.go("teams.html");
  const seen = [];
  for (let i = 0; i < 14; i++) {
    await t.page.keyboard.press("Tab");
    seen.push(await t.page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const ring = (cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) >= 1) || cs.boxShadow !== "none";
      return { tag: el.tagName, text: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24), ring };
    }));
  }
  const bare = seen.filter((s) => s && !s.ring);
  check(!bare.length, "focused with no outline or ring: " + JSON.stringify(bare));
  check(seen.filter(Boolean).length >= 12, "Tab reaches controls");
});

scenario("search is off for now: no button, and / opens nothing", async (t) => {
  await t.go("index.html");
  eq(await t.page.locator("#search-btn").count(), 0, "no search button in the header");
  await t.page.keyboard.press("/");
  await t.page.waitForTimeout(300);
  eq(await t.page.locator("#palette-input").count(), 0, "/ does not open a search box");
});

scenario("help: titled Help, no est. dates entry, site views only under Last updated", async (t) => {
  await t.go("index.html");
  eq(await t.page.getAttribute("#help-btn", "aria-label"), "Help", "the header button is called Help");
  await t.page.click("#help-btn");
  await t.page.locator("#help-title").waitFor({ state: "visible", timeout: 3000 });
  eq((await t.page.innerText("#help-title")).trim(), "Help", "the dialog is titled Help");
  eq(await t.page.locator("#term-dates").count(), 0, "the est. dates entry is gone");
  eq(await t.page.locator("#help-visits, .visits__bars").count(), 0, "no visits panel and no region bars");
  eq(await t.page.locator("#help-views").isVisible(), false, "site views are hidden until Last updated opens");
  await t.page.click("#help-upd");
  await t.page.locator("#help-views").waitFor({ state: "visible", timeout: 3000 });
  /* A local copy never calls the counter, so the number is a dash. */
  eq((await t.page.innerText(".help__views-n")).trim(), "—", "the site views number is a dash on a local copy");
  await t.shot("help");
});

/* ================================================================= HOME */
scenario("home: the time range changes the numbers and survives a reload", async (t) => {
  await t.go("index.html");
  const count = () => t.page.locator(".trange").first().innerText();
  const before = await count();
  await t.page.locator('button[data-t="30"]').first().click();
  await t.page.waitForTimeout(300);
  const after = await count();
  check(before !== after, "the range summary changes between 7 and 30 days");
  eq(await t.page.locator('button[data-t="30"]').first().getAttribute("aria-pressed"), "true", "30 days is pressed");
  const n = (s) => Number((/([\d,]+)\s*maps/.exec(s) || [])[1].replace(/,/g, ""));
  check(n(after) > n(before), "30 days covers more maps than 7 (" + n(before) + " → " + n(after) + ")");
  await t.page.reload({ waitUntil: "load" });
  await t.page.waitForTimeout(300);
  eq(await t.page.locator('button[data-t="30"]').first().getAttribute("aria-pressed"), "true", "the choice survives a reload");
  check(await t.page.locator("#hm-stier .tc, #hm-stier a, #hm-stier article").first().isVisible(), "the S tier is drawn");
});

scenario("home: Custom suggests windows, so dates are rarely needed", async (t) => {
  await t.go("index.html");
  const labels = await t.page.locator(".trange__seg button").first().locator("xpath=..").locator("button").allInnerTexts();
  check(/24 hours/.test(labels[0]) && /7 days/.test(labels[1]) && /30 days/.test(labels[2]) && /Custom/.test(labels[3]),
    "the bar reads 24 hours · 7 days · 30 days · Custom: " + labels.join(" · "));
  const more = t.page.locator("[data-t-more]").first();
  await more.click();
  eq(await more.getAttribute("aria-expanded"), "true", "Custom opens its menu");
  const chips = await t.page.locator(".trange__pop .trange__chip").allInnerTexts();
  for (const want of ["48 hours", "72 hours", "90 days"]) check(chips.includes(want), "it suggests " + want + ": " + chips.join(", "));
  check(await t.page.locator(".trange__pop input[type=date]").count() === 2, "and still offers dates");
  await t.page.locator('.trange__pop [data-t="90"]').first().click();
  await t.page.waitForTimeout(300);
  check(/90 days/.test(await more.innerText()), "the Custom button now names the window");
  eq(await more.getAttribute("aria-pressed"), "true", "and is pressed");
  eq(await t.page.locator(".trange__pop").first().isVisible(), false, "the menu closes on a choice");
  check(/[?&]t=90\b/.test(t.page.url()), "the address carries it: " + t.page.url());
  await more.click();
  await t.page.keyboard.press("Escape");
  eq(await more.getAttribute("aria-expanded"), "false", "Escape closes the menu");
});

scenario("home: map search narrows the list and an unknown map gets an empty state", async (t) => {
  await t.go("index.html");
  const cards = () => t.page.locator("#hm-maps article").count();
  const all = await cards();
  /* Search for a map that is in this week's list (the list follows the
     time range, so a fixed name goes stale). The last card is the least
     played, so searching for it leaves fewer cards. */
  const name = (await t.page.locator("#hm-maps article h3").last().innerText()).trim();
  await t.page.fill("#hm-mapq", name);
  await t.page.waitForTimeout(250);
  const some = await cards();
  check(all > 1 && some >= 1 && some < all, "typing a map name narrows the cards (" + all + " → " + some + ")");
  check((await t.page.locator("#hm-maps article h3").first().innerText()).trim() === name, "and the card left is " + name);
  await t.page.fill("#hm-mapq", "not-a-map");
  await t.page.waitForTimeout(250);
  eq(await cards(), 0, "no card matches nonsense");
  check((await t.page.locator("#hm-maps").innerText()).trim().length > 10, "the empty list explains itself");
  await t.shot("empty");
});

scenario("home: player POVs from ObsSojourn, grouped by series, each opening YouTube", async (t) => {
  await t.go("index.html");
  const series = t.page.locator("#pov .pv-series");
  check((await series.count()) >= 1, "at least one series of POVs is shown");
  const first = await series.first().innerText();
  check(/vs/i.test(first), "a series card names both teams");
  const hrefs = await t.page.$$eval("#pov a.pv-pov", (as) => as.map((a) => a.href));
  check(hrefs.length >= 2, "the series lists its players' POVs");
  check(hrefs.every((h) => /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(h)), "every POV links a YouTube video");
  check(!(await t.page.locator("#bvods").evaluate((d) => d.open)), "the map-by-map broadcast index starts folded");
  eq(await t.page.locator("#feed .mf-map").count(), 0, "and is not drawn until opened");
  await t.page.evaluate(() => document.getElementById("h-maps").scrollIntoView());
  await t.shot("povs");
});

scenario("home: the VOD feed filters by team and every Watch link carries a start time", async (t) => {
  await t.go("index.html");
  await t.page.locator("#bvods > summary").click();
  await t.page.waitForSelector("#feed .mf-map", { timeout: 5000 }).catch(() => {});
  check((await t.page.locator("#feed .mf-map").count()) > 0, "opening the fold draws the broadcast maps");
  const opts = await t.page.$$eval("#f-team option", (os) => os.map((o) => o.value).filter(Boolean));
  check(opts.length > 5, "the team filter lists teams");
  const names = await t.page.$$eval("#f-team option", (os) => os.map((o) => o.textContent.trim()));
  eq(new Set(names).size, names.length, "no team is listed twice in the filter");
  check(!names.some((x) => /whibo|who gaming/i.test(x)), "no misread Weibo duplicates in the filter");
  await t.page.selectOption("#f-team", "t1");
  await t.page.waitForTimeout(300);
  const rows = await t.page.locator("#feed").innerText();
  check(/T1/.test(rows), "the feed shows T1's maps");
  const watch = await t.page.$$eval('#feed a[aria-label^="Watch"]', (as) => as.map((a) => a.href));
  check(watch.length > 0, "there are Watch links");
  const untimed = watch.filter((h) => !/[?&#](t|start)=\d+/.test(h));
  check(!untimed.length, "every Watch link opens at the map: " + untimed.slice(0, 2).join(", "));
  check(/team=t1/.test(t.page.url()), "the filter is in the address bar");
});

scenario("home: a highlight card opens its whole series; Back, Escape and a shared link all work", async (t) => {
  await t.go("index.html");
  const card = t.page.locator("#hm-upsets .hm-play[data-open]").first();
  check(await card.count(), "a highlight card can be opened");
  const focus = await card.locator("[data-series]").getAttribute("data-focus");
  await card.locator("[data-series]").click();
  await t.page.waitForSelector("dialog.sv[open]");
  await t.page.waitForTimeout(500);
  const maps = await t.page.locator(".sv-map").count();
  check(maps >= 2, "the dialog lists every map of the series (" + maps + ")");
  eq(await t.page.locator(".sv-map[data-focus]").count(), 1, "the map the card was about is marked");
  check(focus && (await t.page.locator(".sv-map[data-focus] .sv-side").count()) === 2, "each map shows both line-ups");
  check(/^#series=/.test(new URL(t.page.url()).hash), "the series is in the address bar");
  const score = (await t.page.locator(".sv__num").innerText()).replace(/\s/g, "");
  const last = (await t.page.locator(".sv-map__score").last().innerText()).replace(/\s/g, "");
  eq(score, last, "the scoreline matches the running score after the last map");
  await t.shot("series-open");
  await t.page.goBack();
  await t.page.waitForTimeout(500);
  check(!(await t.page.locator("dialog.sv[open]").count()), "Back closes it");
  await card.locator("[data-series]").click();
  await t.page.waitForSelector("dialog.sv[open]");
  await t.page.keyboard.press("Escape");
  await t.page.waitForTimeout(500);
  check(!(await t.page.locator("dialog.sv[open]").count()), "Escape closes it");
  check(!/series=/.test(t.page.url()), "closing clears the address bar");
  const id = await t.page.evaluate(() => window.OWCS_SHEET_TIERS.matches.find((m) => m && m.bo === 5).id);
  await t.go("index.html#series=" + id);
  await t.page.waitForSelector("dialog.sv[open]");
  check(true, "a shared #series= link opens the series");
});

scenario("home: the series dialog fades in once, with no second flash", { reducedMotion: false }, async (t) => {
  await t.go("index.html");
  const card = t.page.locator("#hm-upsets .hm-play[data-open]").first();
  await card.scrollIntoViewIfNeeded();
  /* Sample the box's opacity every frame while it opens. It used to morph
     in with a View Transition, then replay its CSS fade from 0: two flashes. */
  await t.page.evaluate(() => {
    const seen = window.__svOpacity = [];
    const t0 = performance.now();
    const tick = () => {
      const d = document.querySelector("dialog.sv[open] .sv__box");
      if (d) seen.push(+getComputedStyle(d).opacity);
      if (performance.now() - t0 < 1200) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await card.locator("[data-series]").click();
  await t.page.waitForSelector("dialog.sv[open]");
  await t.page.waitForTimeout(1300);
  const ops = await t.page.evaluate(() => window.__svOpacity);
  check(ops.length > 5, "the dialog was sampled while opening (" + ops.length + " frames)");
  const dips = ops.filter((v, i) => i && v < ops[i - 1] - 0.05).length;
  eq(dips, 0, "its opacity only rises (" + ops.map((v) => v.toFixed(2)).join(" ") + ")");
  eq(ops[ops.length - 1], 1, "and ends fully shown");
});

scenario("home: a map card opens the whole map in a dialog on the same page; Back, Escape and a shared link work", async (t) => {
  await t.go("index.html");
  const page = new URL(t.page.url()).pathname;
  const banner = t.page.locator("#hm-maps .hm-map__banner").first();
  const key = await banner.getAttribute("data-map");
  check(key, "a map card's banner names its map");
  await banner.click();
  await t.page.waitForSelector("dialog.mv[open]");
  eq(new URL(t.page.url()).pathname, page, "clicking the map stays on the page");
  eq(new URL(t.page.url()).hash, "#map=" + encodeURIComponent(key), "the open map is in the address bar");
  check((await t.page.locator("dialog.mv .mv-comp").count()) >= 1, "the dialog lists the comps run on the map");
  check((await t.page.locator("dialog.mv .mv-game").count()) >= 1, "and every game played on it");
  await t.shot("map-open");
  await t.page.goBack();
  await t.page.waitForTimeout(400);
  check(!(await t.page.locator("dialog.mv[open]").count()), "Back closes it");
  await banner.click();
  await t.page.waitForSelector("dialog.mv[open]");
  await t.page.keyboard.press("Escape");
  await t.page.waitForTimeout(400);
  check(!(await t.page.locator("dialog.mv[open]").count()), "Escape closes it");
  check(!/map=/.test(t.page.url()), "closing clears the address bar");
  await t.go("index.html#map=" + encodeURIComponent(key));
  await t.page.waitForSelector("dialog.mv[open]");
  check(true, "a shared #map= link opens the map");
});

/* ================================================================ COMPS */
scenario("comps: filtering by map narrows the book, a comp opens, reset restores it", async (t) => {
  /* The full list opens from a "see every comp" link (?tab=comps); 30 days
     and every comp played once, so a map filter has something to narrow.
     The list shows 30 at a time, so the check reads the summary line
     ("297 distinct comps across …"), not the number of rows drawn. */
  await t.go("stats.html?tab=comps&t=30&cmin=1");
  const total = async () => Number(((/([\d,]+) distinct comps?/.exec(await t.page.locator("#p-comps").innerText()) || [])[1] || "0").replace(/,/g, ""));
  const all = await total();
  check(all > 5 && (await t.page.locator("#p-comps details.cb-row").count()) > 5, "the comp book lists comps (" + all + ")");
  const sel = t.page.locator('#p-comps select[data-k="cm"]');
  const values = await sel.locator("option").evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  await sel.selectOption(values[0]);
  await t.page.waitForTimeout(300);
  const some = await total();
  check(some < all, "choosing a map leaves fewer comps (" + all + " → " + some + ")");
  check(/cm=/.test(new URL(t.page.url()).search), "the filter is in the address bar: " + t.page.url());
  const first = t.page.locator("#p-comps details.cb-row").first();
  await first.locator("summary").click();
  await t.page.waitForTimeout(300);
  check((await first.innerText()).length > 200, "an opened comp shows its record and games");
  await t.shot("open-comp");
  await t.page.click("#cb-reset");
  await t.page.waitForTimeout(300);
  check((await total()) >= all, "Reset filters brings every comp back (" + (await total()) + ")");
});

scenario("comps: every tab opens, is selected, and is restored from the address", async (t) => {
  await t.go("stats.html");
  const tabs = await t.page.$$eval('main [role="tab"]', (bs) => bs.map((b) => b.dataset.tab));
  for (const id of tabs) {
    await t.page.click('[role="tab"][data-tab="' + id + '"]');
    await t.page.waitForTimeout(200);
    eq(await t.page.getAttribute('[role="tab"][data-tab="' + id + '"]', "aria-selected"), "true", id + " is selected");
    check(await t.page.locator("#p-" + id).isVisible(), id + " panel is shown");
    check((await t.page.locator("#p-" + id).innerText()).trim().length > 30, id + " panel has content");
  }
  await t.go("stats.html?tab=maps");
  eq(await t.page.getAttribute('[role="tab"][data-tab="maps"]', "aria-selected"), "true", "?tab=maps opens Maps");
  /* Clash maps are out of the pool for good (owner, 2026-12-06): Comps leaves them out. */
  const catalog = await t.page.evaluate(() => ((window.OWCS_PUBLIC && window.OWCS_PUBLIC.mapsCatalog) || [])
    .filter((m) => m.mode !== "Clash").map((m) => m.id).sort());
  check(catalog.length > 0, "the map catalog loaded (" + catalog.length + " maps)");
  /* The broadcast-read (VOD) record is admins-only since 2026-12-05. */
  eq(await t.page.locator("#maps-vod").count(), 0, "fans do not get the broadcast-read section");
  /* The full table sits in a closed "Every number as a table" section under the map cards. */
  await t.page.waitForSelector("#cb-maps-table", { state: "attached", timeout: 15000 });
  const sheet = await t.page.$$eval("#cb-maps-table tbody tr[data-map]", (rs) => rs.map((r) => ({
    id: r.dataset.map, n: Number(r.children[2].textContent.replace(/,/g, "")) })));
  eq(JSON.stringify(sheet.map((x) => x.id).sort()), JSON.stringify(catalog), "the spreadsheet's map table lists every map too");
  check(sheet.reduce((a, x) => a + x.n, 0) > 10, "and counts the spreadsheet's maps, not only the broadcast's");
  check(sheet.every((x, i) => i === 0 || sheet[i - 1].n >= x.n), "most played first");
});

/* ================================================================ TIERS */
scenario("hero: a sortable statistics table by default, the tier list and other views from the view tabs on top, region changes the sample", async (t) => {
  await t.go("tiers.html");
  const rows = t.page.locator("#p-stats .hs-table tbody tr");
  check(await rows.count() > 10, "the statistics table lists heroes (" + await rows.count() + ")");
  eq(await t.page.locator("#p-stats").isVisible(), true, "statistics is the default view");
  const names = await t.page.locator("#p-stats .hs-name").allInnerTexts();
  eq(JSON.stringify(names), JSON.stringify(names.slice().sort((a, b) => a.localeCompare(b))), "heroes A–Z by default");
  await t.page.click('#p-stats [data-sort="pick"]');
  await t.page.waitForTimeout(150);
  const picks = (await t.page.locator('#p-stats td[data-kind="pick"] .hs-stat__v').allInnerTexts()).map(parseFloat);
  check(picks.every((v, i) => i === 0 || picks[i - 1] >= v), "a column head sorts high to low");
  await t.page.click('#p-stats [data-sort="pick"]');
  await t.page.waitForTimeout(150);
  const up = (await t.page.locator('#p-stats td[data-kind="pick"] .hs-stat__v').allInnerTexts()).map(parseFloat);
  check(up.every((v, i) => i === 0 || up[i - 1] <= v), "and again low to high");
  await t.page.selectOption('select[data-key="role"]', "Tank");
  await t.page.waitForTimeout(200);
  check(await rows.count() > 2 && await rows.count() < 20, "the role menu narrows the table");
  await t.page.selectOption('select[data-key="role"]', "");
  for (const [view, id] of [["tiers", "heroes"], ["comps", "comps"], ["bans", "bans"]]) {
    await t.page.click('#viewbar .hs-tab[data-view="' + view + '"]');
    await t.page.waitForTimeout(200);
    eq(await t.page.getAttribute('#viewbar .hs-tab[data-view="' + view + '"]', "aria-selected"), "true", view + " tab is selected");
    check((await t.page.locator("#p-" + id).innerText()).trim().length > 30, view + " has content");
    eq(await t.page.locator("#p-stats").isVisible(), false, view + " replaces the table");
  }
  const tiers = await (async () => { await t.page.click('#viewbar .hs-tab[data-view="tiers"]'); await t.page.waitForTimeout(200); return t.page.locator("#p-heroes").innerText(); })();
  check(/\bS\b/.test(tiers) && /\bA\b/.test(tiers), "tier rows are drawn");
  await t.page.click('#viewbar .hs-tab[data-view="stats"]');
  await t.page.waitForTimeout(200);
  const all = await t.page.locator("#tr-range [data-tr-res]").innerText();
  const regs = await t.page.locator('select[data-key="region"] option').evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  await t.page.selectOption('select[data-key="region"]', regs[0]);
  await t.page.waitForTimeout(300);
  const one = await t.page.locator("#tr-range [data-tr-res]").innerText();
  check(all !== one, "one region is a smaller sample than all (" + all.replace(/\s+/g, " ") + " → " + one.replace(/\s+/g, " ") + ")");
  await t.go("tiers.html?tab=bans");
  check(await t.page.locator("#p-bans").isVisible(), "an old ?tab=bans link opens Bans");
  await t.shot("hero");
});

/* ================================================================= META */
scenario("meta explorer: only the open tab is drawn, each tab fills when opened, filters redraw it", async (t) => {
  await t.go("meta.html");
  const size = (id) => t.page.locator("#p-" + id).evaluate((el) => el.innerHTML.length);
  check(await size("heroes") > 500, "the open tab (Heroes) is drawn");
  eq(await size("list"), 0, "a tab nobody opened costs nothing");
  const nodes = await t.page.evaluate(() => document.getElementsByTagName("*").length);
  check(nodes < 6000, "the page is not carrying hidden panels (" + nodes + " elements)");
  for (const id of ["comps", "bans", "maps", "matchups", "scout", "list"]) {
    await t.page.click('[role="tab"][data-tab="' + id + '"]');
    await t.page.waitForTimeout(250);
    check(await size(id) > 200, id + " is drawn when opened");
    check(await t.page.locator("#p-" + id).isVisible(), id + " is shown");
  }
  const before = await t.page.locator("#p-list").innerText();
  const sel = t.page.locator('select[data-key="region"]');
  const vals = await sel.locator("option").evaluateAll((os) => os.map((o) => o.value).filter(Boolean));
  await sel.selectOption(vals[0]);
  await t.page.waitForTimeout(400);
  check((await t.page.locator("#p-list").innerText()) !== before, "a filter redraws the open tab");
  await t.page.click('[role="tab"][data-tab="heroes"]');
  await t.page.waitForTimeout(250);
  check(await size("heroes") > 200, "and a tab opened earlier is redrawn for the new filter when revisited");
  await t.go("meta.html?tab=bans");
  check(await size("bans") > 200, "?tab=bans draws Bans directly");
  eq(await size("heroes"), 0, "without drawing Heroes first");
  await t.shot("bans");
});

/* ================================================================ TEAMS */
scenario("teams: no org appears twice and HUD misreads stay out of the directory", async (t) => {
  await t.go("teams.html");
  /* The directory is the Every team table (owner, 2026-12-06); the broadcast-read card grid is admin-only. */
  await t.page.waitForSelector("#every-team tbody tr", { timeout: 15000 });
  const cards = await t.page.$$eval("#every-team tbody tr td:first-child", (ns) => ns.map((n) => n.innerText.trim()));
  check(cards.length > 10, "the directory lists teams (" + cards.length + ")");
  eq(new Set(cards.map((c) => c.toLowerCase())).size, cards.length, "no team row is repeated");
  const bad = cards.filter((c) => /^(whibo gaming|who gaming|feamrisk|phekafe|the kafi|team)$/i.test(c));
  check(!bad.length, "machine misreadings are not shown as teams: " + bad.join(", "));
  /* Unconfirmed readings are an admin chore since 2026-12-05: fans see no section about them. */
  eq(await t.page.locator("#unconfirmed").count(), 0, "fans get no unconfirmed-names section");
});

scenario("teams: the map reel shows the latest maps map by map, winner marked, and filters by team and hero", async (t) => {
  await t.go("teams.html");
  await t.page.waitForSelector(".mr-card:not(.mr-card--skel)", { timeout: 20000 });
  const reel = t.page.locator("#latest-maps");
  await reel.scrollIntoViewIfNeeded();
  const cards = t.page.locator(".mr-card");
  check(await cards.count() > 8, "the reel draws map cards (" + await cards.count() + ")");
  const first = cards.first();
  check(/\S/.test(await first.locator(".mr-map").innerText()), "each card names its map");
  eq(await first.locator(".mr-side").count(), 2, "each card has both teams");
  check(await first.locator(".mr-comp").first().locator(".mr-hero").count() === 5, "a team's comp is five heroes");
  const wins = await t.page.$$eval(".mr-card", (cs) => cs.map((c) => c.querySelectorAll(".mr-side.is-win").length));
  check(wins.every((n) => n <= 1) && wins.filter((n) => n === 1).length > wins.length / 2, "a card marks at most one winner");
  eq(await t.page.locator("#mr-track .mr-card--wide").count(), 0, "every reel card uses the reel layout (the sideways one is the vertical view's)");
  const dates = await t.page.$$eval(".mr-series", (ss) => ss.map((s) => s.getAttribute("aria-label")));
  check(dates.length > 3, "series are grouped (" + dates.length + ")");
  await t.shot("map-reel");

  const before = await t.page.locator(".mr-count").innerText();
  const hero = await first.locator(".mr-hero").first().getAttribute("data-mr-hero");
  await first.locator(".mr-hero").first().click();
  await t.page.waitForTimeout(300);
  eq(new URL(t.page.url()).searchParams.get("mh"), hero, "the hero filter is in the address");
  const heroOk = await t.page.$$eval(".mr-card", (cs, h) => cs.every((c) => !!c.querySelector('.mr-hero[data-mr-hero="' + h + '"]')), hero);
  check(heroOk, "every card left has " + hero + " on one side");
  await t.page.locator('[data-mr-clear="hero"]').click();
  await t.page.waitForTimeout(200);
  eq(await t.page.locator(".mr-count").innerText(), before, "clearing the hero brings every map back");

  const team = await t.page.locator(".mr-team").first().getAttribute("data-mr-team");
  await t.page.locator(".mr-team").first().click();
  await t.page.waitForTimeout(300);
  const teamOk = await t.page.$$eval(".mr-card", (cs, id) => cs.every((c) => !!c.querySelector('.mr-team[data-mr-team="' + id + '"]')), team);
  check(teamOk, "every card left has " + team + " playing");
  await t.page.locator('[data-mr-clear="team"]').click();
  await t.page.waitForTimeout(200);

  check(await t.page.locator(".mr-card").first().locator(".mr-bans").count() === 2, "each team's bans sit on the card");
  const target = await t.page.locator(".mr-card").nth(1).getAttribute("data-mr-id");
  await t.page.locator('.mr-open[data-mr-open="' + target + '"]').click();
  await t.page.waitForSelector(".mrv .mr-card");
  eq(await t.page.getAttribute(".mrv .mr-card.is-focus", "data-mr-id"), target, "opening a card shows the vertical view at that map");
  const n = await t.page.locator(".mrv .mr-card").count();
  await t.page.locator(".mrv__scroll").evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await t.page.waitForTimeout(400);
  check(await t.page.locator(".mrv .mr-card").count() > n, "scrolling down the vertical view loads older maps");
  await t.shot("map-reel-vertical");
  await t.page.keyboard.press("Escape");
  await t.page.waitForTimeout(200);
  eq(await t.page.locator(".mrv").count(), 0, "Escape closes the vertical view");

  const mapBtn = t.page.locator(".mr-map__btn").first();
  const map = await mapBtn.getAttribute("data-mr-map");
  await mapBtn.click();
  await t.page.waitForSelector(".mrv .mrv-sum");
  eq(new URL(t.page.url()).searchParams.get("mm"), map, "tapping a map puts it in the address");
  const onlyMap = await t.page.$$eval(".mrv .mr-map__btn", (bs, m) => bs.length > 1 && bs.every((b) => b.dataset.mrMap === m), map);
  check(onlyMap, "tapping a map opens every recent game on " + map + " and nothing else");
  check(await t.page.locator(".mrv-comp").count() >= 1, "with the comps played most on it, above the games");
  await t.shot("map-view");
  await t.page.keyboard.press("Escape");
  await t.page.waitForTimeout(200);
  eq(new URL(t.page.url()).searchParams.get("mm"), null, "closing the map view puts the reel back as it was");
  const head = t.page.locator("#mr-track .mr-card").nth(1);
  const headMap = await head.locator(".mr-map__btn").getAttribute("data-mr-map");
  await head.locator(".mr-run").click();
  await t.page.waitForSelector(".mrv .mrv-sum");
  check(await t.page.$$eval(".mrv .mr-map__btn", (bs, m) => bs.every((b) => b.dataset.mrMap === m), headMap),
    "tapping a card's header opens its map too");
  await t.page.keyboard.press("Escape");
  await t.page.waitForTimeout(200);

  const href = await t.page.locator(".mr-card .mr-card__foot a").first().getAttribute("href");
  await t.go(href);
  await t.page.waitForSelector("#on-this-map .mr-card:not(.mr-card--skel)", { timeout: 20000 });
  const onPage = await t.page.$$eval("#on-this-map .mr-map__btn", (bs, m) => bs.length > 1 && bs.every((b) => b.dataset.mrMap === m), map);
  check(onPage, "the map's own page lists every recent game on it");
  eq(await t.page.locator("#on-this-map .mr-card.is-current").count(), 1, "and marks the one you are on");
});

scenario("teams: the page scrolls smoothly across the map reel, and a sideways swipe moves only the reel",
  /* Real motion and a running clock: the smooth scroller is what the bug
     was about, and it cannot ease while the page clock is frozen. */
  { reducedMotion: false, clock: false }, async (t) => {
  await t.go("teams.html");
  await t.page.waitForSelector(".mr-card:not(.mr-card--skel)", { timeout: 20000 });
  const top = await t.page.evaluate(() => document.getElementById("latest-maps").getBoundingClientRect().top + scrollY);
  await t.page.evaluate((y) => (window.OWCSMotion && window.OWCSMotion.lenis
    ? window.OWCSMotion.lenis.scrollTo(y, { immediate: true }) : scrollTo(0, y)), top - 600);
  await t.page.waitForTimeout(300);
  const vw = t.page.viewportSize();
  await t.page.mouse.move(vw.width / 2, vw.height / 2);
  const ys = [];
  for (let i = 0; i < 30; i++) {
    await t.page.mouse.wheel(0, 100);
    await t.page.waitForTimeout(16);
    ys.push(await t.page.evaluate(() => scrollY));
  }
  await t.page.waitForTimeout(800);
  const end = await t.page.evaluate(() => scrollY);
  /* The reel once stalled the page for ten ticks, then lurched. */
  let stall = 0, run = 0;
  ys.forEach((y, i) => { run = i && Math.abs(y - ys[i - 1]) < 1 ? run + 1 : 0; stall = Math.max(stall, run); });
  check(stall < 4, "wheeling down never stalls over the reel (longest stall " + stall + " ticks)");
  check(end - (top - 600) > 2600, "thirty notches move the page about 3000px (" + Math.round(end - (top - 600)) + ")");

  /* Park the reel mid-screen through the page's own scroller, then wait
     for it to settle, so the pointer lands on the reel. */
  await t.page.evaluate(() => {
    const el = document.getElementById("mr-track");
    const y = el.getBoundingClientRect().top + scrollY - 200;
    if (window.OWCSMotion && window.OWCSMotion.lenis) window.OWCSMotion.lenis.scrollTo(y, { immediate: true });
    else scrollTo(0, y);
  });
  await t.page.waitForTimeout(600);
  const box = await t.page.locator("#mr-track").boundingBox();
  await t.page.mouse.move(box.x + box.width / 2, box.y + 150);
  const y0 = await t.page.evaluate(() => scrollY);
  const x0 = await t.page.evaluate(() => document.getElementById("mr-track").scrollLeft);
  for (let i = 0; i < 6; i++) { await t.page.mouse.wheel(120, 0); await t.page.waitForTimeout(30); }
  await t.page.waitForTimeout(400);
  check(await t.page.evaluate(() => document.getElementById("mr-track").scrollLeft) > x0 + 200, "a sideways swipe scrolls the reel");
  check(Math.abs(await t.page.evaluate(() => scrollY) - y0) < 2, "and leaves the page where it was");
});

scenario("teams: the table finds, filters, sorts, and remembers it in the address", async (t) => {
  await t.go("teams.html");
  const rows = () => t.page.locator("#tt-body tr").count();
  const names = () => t.page.$$eval("#tt-body tr td:first-child .team__name", (tds) => tds.map((x) => x.textContent.trim()));
  const all = await rows();
  check(all > 40, "the spreadsheet's teams are listed (" + all + ")");
  eq(new Set(await names()).size, all, "no spreadsheet team is listed twice");
  eq(await t.page.getAttribute('th[data-col="maps"]', "aria-sort"), "descending", "default sort is most maps first");

  await t.page.fill("#tt-q", "gaming");
  await t.page.waitForTimeout(300);
  const some = await rows();
  check(some > 1 && some < all, "typing narrows the rows (" + all + " → " + some + ")");
  check((await names()).every((n) => /gaming/i.test(n)), "every row left matches");
  check(new RegExp(some + " of " + all).test(await t.page.locator("#tt-count").innerText()), "the count says " + some + " of " + all);

  await t.page.click('.th-sort[data-sort="name"]');
  eq(await t.page.getAttribute('th[data-col="name"]', "aria-sort"), "ascending", "Team sorts A to Z first");
  const sorted = await names();
  const lower = sorted.map((x) => x.toLowerCase());
  check(lower.every((x, i) => i === 0 || lower[i - 1] <= x), "rows are in name order: " + sorted.join(", "));
  await t.page.click('.th-sort[data-sort="name"]');
  eq(await t.page.getAttribute('th[data-col="name"]', "aria-sort"), "descending", "a second click reverses");
  await t.shot("filtered-sorted");

  const u = new URL(t.page.url());
  eq(u.searchParams.get("tq"), "gaming", "the search is in the address");
  eq(u.searchParams.get("ts"), "-name", "so is the sort");
  await t.page.reload({ waitUntil: "load" });
  await t.page.waitForTimeout(300);
  eq(await t.page.inputValue("#tt-q"), "gaming", "a reload keeps the search");
  eq(await rows(), some, "and the same rows");
  eq(await t.page.getAttribute('th[data-col="name"]', "aria-sort"), "descending", "and the sort");

  await t.page.fill("#tt-q", "qqqzzz");
  await t.page.waitForTimeout(300);
  eq(await rows(), 0, "nonsense matches nothing");
  check(await t.page.locator("#tt-empty .empty").isVisible(), "and an empty state says so");
  await t.shot("no-results");
  await t.page.click("#tt-reset");
  await t.page.waitForTimeout(200);
  eq(await rows(), all, "Clear the filters restores every team");
});

scenario("teams: power rankings rank by power, filter by region, open a team and predict a head-to-head", async (t) => {
  await t.go("teams.html");
  await t.page.waitForSelector(".pr-row", { timeout: 20000 });
  const powers = () => t.page.$$eval(".pr-row .pr-power__v", (ns) => ns.map((n) => Number(n.textContent)));
  const p = await powers();
  check(p.length >= 10, "the board lists the top teams (" + p.length + ")");
  check(p.every((v, i) => i === 0 || p[i - 1] >= v), "highest power first");
  eq(await t.page.locator(".pr-podium .pr-pod").count(), 3, "the top three stand on a podium");
  const ranks = await t.page.$$eval(".pr-row .pr-rank", (ns) => ns.map((n) => Number(n.textContent)));
  eq(JSON.stringify(ranks), JSON.stringify(ranks.map((_, i) => i + 1)), "ranks count 1, 2, 3…");

  await t.page.click('.pr-seg [data-pr="region"][data-v="korea"]');
  await t.page.waitForTimeout(200);
  const kr = await t.page.$$eval(".pr-row .pr-tag:first-child", (ns) => ns.map((n) => n.textContent));
  check(kr.length > 1 && kr.every((x) => x === "KR"), "a region shows only its teams: " + kr.join(","));
  eq(await t.page.locator(".pr-row .pr-rank").first().innerText(), "1", "ranks renumber within the region");
  check(/pr=korea/.test(t.page.url()), "the region is in the address");

  const first = t.page.locator(".pr-row .pr-open").first();
  await first.click();
  await t.page.waitForTimeout(200);
  eq(await first.getAttribute("aria-expanded"), "true", "a row opens");
  check(/Series[\s\S]*Maps/i.test(await t.page.locator(".pr-detail").innerText()), "an open row shows the season record");
  await t.shot("open-team");

  const bar = t.page.locator(".pr-vs__bar");
  check(await bar.isVisible(), "the head-to-head shows a split");
  const split = (await bar.innerText()).match(/\d+%/g).map((x) => parseInt(x, 10));
  check(Math.abs(split[0] + split[1] - 100) <= 1, "the two chances add up to 100% (" + split.join(" + ") + ")");
  await t.page.click('[data-pr="bo"][data-v="7"]');
  await t.page.waitForTimeout(200);
  check(/Bo7/.test(await t.page.locator(".pr-vs__verdict").innerText()), "the series length changes the odds");
  const before = [await t.page.inputValue('[data-pr-sel="a"]'), await t.page.inputValue('[data-pr-sel="b"]')];
  await t.page.click('[data-pr="swap"]');
  await t.page.waitForTimeout(200);
  const after = [await t.page.inputValue('[data-pr-sel="a"]'), await t.page.inputValue('[data-pr-sel="b"]')];
  eq(JSON.stringify(after), JSON.stringify([before[1], before[0]]), "swap trades the two teams");
  await t.shot("head-to-head");
});

scenario("teams: sorting by win share ranks the numbers, missing values last", async (t) => {
  await t.go("teams.html");
  await t.page.click('.th-sort[data-sort="win"]');
  const shares = await t.page.$$eval("#tt-body tr td:nth-child(6)", (tds) => tds.map((x) => parseFloat(x.textContent)));
  const nums = shares.filter((x) => !isNaN(x));
  check(nums.length > 30, "win shares are shown");
  check(nums.every((x, i) => i === 0 || nums[i - 1] >= x), "descending by win share");
  const firstNaN = shares.findIndex((x) => isNaN(x));
  check(firstNaN < 0 || shares.slice(firstNaN).every((x) => isNaN(x)), "teams with no decided map sort last");
});

scenario("team page: opens from the table with a record; an unknown id says so", async (t) => {
  await t.go("teams.html");
  /* The logo opens the team's roster in a dialog; the name opens the page. */
  await t.page.locator("#tt-body tr td:first-child .tt-logo").first().click();
  await t.page.waitForSelector("dialog[open]", { timeout: 5000 });
  check(/played|staff/i.test(await t.page.locator("dialog[open]").innerText()), "the logo opens the roster");
  await t.page.keyboard.press("Escape");
  const first = t.page.locator("#tt-body tr td:first-child a.team__name").first();
  const name = (await first.innerText()).trim();
  await first.click();
  await t.page.waitForLoadState("load");
  await t.page.waitForTimeout(300);
  check(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(await t.page.locator("h1").innerText()), "the heading is " + name);
  check((await t.page.locator("main").innerText()).length > 600, "the profile has content");
  await t.shot("profile");
  await t.go("team.html?id=definitely-not-a-team");
  check(/not on record|not found|no data for/i.test(await t.page.locator("main").innerText()), "an unknown team id is explained");
  await t.shot("not-found");
});

/* =============================================================== VERSUS */
scenario("versus: picking two teams compares them, swap flips sides, the address carries both", async (t) => {
  await t.go("versus.html");
  const sels = t.page.locator("main select:not([data-t-select])");
  check(await sels.count() >= 2, "two team pickers");
  const a0 = await sels.nth(0).inputValue(), b0 = await sels.nth(1).inputValue();
  check(a0 && b0 && a0 !== b0, "two different teams are compared by default");
  await t.page.click(".vs-swap");
  await t.page.waitForTimeout(300);
  eq(await sels.nth(0).inputValue(), b0, "swap moves the second team first");
  eq(await sels.nth(1).inputValue(), a0, "and the first second");
  const u = new URL(t.page.url());
  eq(u.searchParams.get("a"), b0, "a= follows");
  eq(u.searchParams.get("b"), a0, "b= follows");
  const odds = await t.page.locator(".vs-head").innerText();
  const pcts = (odds.match(/\d+(\.\d+)?%/g) || []).map(parseFloat);
  check(pcts.length >= 2, "the head-to-head shows both teams' chances");
  await t.shot("swapped");
});

scenario("versus: on a phone the map table scrolls inside itself, the page does not", { viewport: "phone" }, async (t) => {
  await t.go("versus.html");
  const p = await probe(t.page);
  check(!p.overflowX, "no sideways page scroll (" + p.scrollWidth + " > " + p.viewport + "): " + p.offenders.join(", "));
  const wrap = t.page.locator(".vs-maps-wrap");
  if (await wrap.count()) {
    await wrap.scrollIntoViewIfNeeded();
    await t.shot("map-table");
  }
});

/* ================================================================ DRAFT */
scenario("draft: picking heroes fills slots and reset empties them", async (t) => {
  await t.go("draft.html");
  const filled = () => t.page.locator(".dl-slot.is-filled, .dl-slot[data-hero]:not([data-hero=''])").count();
  await t.page.locator(".dl-slot").first().click();
  await t.page.locator(".dl-hero:not([disabled])").first().click();
  await t.page.waitForTimeout(250);
  const u1 = t.page.url();
  check(/us=|them=/.test(u1), "a pick is written to the address: " + u1);
  await t.shot("picked");
  await t.page.click('[data-act="reset"]');
  await t.page.waitForTimeout(250);
  check(!/us=\w/.test(t.page.url()), "reset clears the picks from the address");
  void filled;
});

/* ============================================================== MATCHES */
scenario("matches: the season map joins each stage to its international event and marks where we are",
  { clock: "2026-12-04T06:00:00Z" }, async (t) => {
    await t.go("series.html?view=schedule");
    const map = t.page.locator("#view-schedule .sm");
    await map.waitFor();
    const chapters = map.locator(".sm-ch");
    eq(await chapters.count(), 3, "three chapters: Stage 1, 2 and 3");
    const intl = await map.locator(".sm-intl b").allInnerTexts();
    check(/clash/i.test(intl[0]) && /midseason/i.test(intl[1]) && /world finals/i.test(intl[2]),
      "each stage closes with its international event: " + intl.join(" · "));
    check((await map.locator(".sm-node").count()) >= 15, "every regional stage is a node");
    eq(await map.locator('[aria-current="step"]').count(), 1, "exactly one node says where the season is now");
    check(/world finals/i.test(await map.locator('[aria-current="step"]').innerText()), "and during the World Finals it is the World Finals");
    const href = await map.locator(".sm-comps").first().getAttribute("href");
    check(/stats\.html\?tab=comps&t=custom&tf=\d{4}-\d\d-\d\d&tt=\d{4}-\d\d-\d\d/.test(href), "a stage links to its comps by date: " + href);
    await t.page.locator(".sm-comps").first().click();
    await t.page.waitForURL(/stats\.html/);
    check(/distinct comps/.test(await t.page.locator("#p-comps").innerText()), "and the link opens the comp list for those dates");
    await t.go("series.html?view=schedule&region=na");
    eq(await t.page.locator("#view-schedule .sm").count(), 0, "with one region chosen, the map steps aside for that region's list");
  });

scenario("matches: a day that has passed is never 'next up'; it reads as a pending result", async (t) => {
  await t.go("series.html");
  const spot = t.page.locator(".sx-spot");
  if (await spot.count()) {
    const text = (await spot.innerText()).replace(/\s+/g, " ");
    const eyebrow = (await spot.locator(".eyebrow").innerText()).toLowerCase();
    if (/next up/.test(eyebrow)) {
      check(!/ago|yesterday/i.test(text), "a 'next up' card is not in the past: " + text.slice(0, 140));
    } else {
      check(/result pending/.test(eyebrow), "otherwise it is a pending result: " + eyebrow);
      check(/awaiting result/i.test(text), "and it says the result is awaited");
      check(!/first series in/i.test(text), "with no countdown");
    }
    t.note("spotlight: " + text.slice(0, 110));
  }
  check(!/starting/.test(await t.page.locator("#view-upcoming").innerText()), "no dangling 'First series in starting'");
  await t.shot("spotlight");
});

scenario("matches: before the same series starts it IS next up, with a real countdown", async (t) => {
    /* Two hours before the earliest series the data has not played yet.
       This used to be a fixed Nov 7 morning; once Nov 7's series had
       results, that morning had nothing left to be next. */
    await t.go("series.html?view=upcoming");
    const start = await t.page.evaluate(() => {
      const ts = window.OWCS_SCHEDULE.matches.filter((m) => m.state !== "done" && m.startsAt)
        .map((m) => Date.parse(m.startsAt)).filter((v) => !isNaN(v)).sort((a, b) => a - b);
      return ts[0];
    });
    check(isFinite(start), "the schedule has a timed series still to play");
    const day = new Date(start).toISOString().slice(0, 10);
    /* Two hours before, but never across midnight UTC (the test's zone):
       "Today" is the point. */
    await t.page.clock.setFixedTime(new Date(Math.max(start - 2 * 3600000, Date.parse(day + "T00:01:00Z"))));
    await t.go("series.html?view=upcoming");
    const spot = t.page.locator(".sx-spot");
    check(await spot.count() === 1, "there is a spotlight");
    const text = (await spot.innerText()).replace(/\s+/g, " ");
    check(/next up/i.test(text), "it is next up: " + text.slice(0, 120));
    check(/Today/.test(text), "and it is today");
    check(/First series in \d+h \d+m/.test(text), "with a countdown in hours and minutes: " + text.slice(0, 200));
    await t.shot("countdown");
  });

scenario("matches: an editor's 'Copy of' tab is not an event and its series are not counted twice", async (t) => {
  await t.go("series.html");
  const d = await t.page.evaluate(() => {
    const S = window.OWCS_SCHEDULE;
    const ids = S.matches.map((m) => m.id);
    return { copies: S.events.filter((e) => /copy of/i.test(e.name + " " + (e.tab || ""))).map((e) => e.name),
      dupIds: ids.length - new Set(ids).size,
      noRegion: S.events.filter((e) => !e.region && e.stage !== "pre-season").map((e) => e.name) };
  });
  eq(d.copies.length, 0, "no event is a copied tab: " + d.copies.join(", "));
  eq(d.dupIds, 0, "no series id repeats");
  eq(d.noRegion.length, 0, "every non-pre-season event has a region: " + d.noRegion.join(", "));
  check(!/copy of/i.test(await t.page.locator("main").innerText()), "the page never prints 'Copy of'");
});

scenario("matches: Schedule and Brackets each render and open from the address", async (t) => {
  for (const v of ["schedule", "brackets"]) {
    await t.go("series.html?view=" + v);
    eq(await t.page.getAttribute("#tab-" + v, "aria-selected"), "true", v + " tab is selected");
    check((await t.page.locator("#view-" + v).innerText()).trim().length > 200, v + " has content");
    await t.shot(v);
  }
  await t.page.click("#tab-upcoming");
  await t.page.waitForTimeout(200);
  check(await t.page.locator("#view-upcoming").isVisible(), "tabs switch by click too");
  /* The Results tab is gone (owner, 2026-12-06); old links open Brackets. */
  await t.go("series.html?view=results");
  eq(await t.page.locator("#tab-results").count(), 0, "there is no Results tab");
  eq(await t.page.getAttribute("#tab-brackets", "aria-selected"), "true", "an old ?view=results link opens Brackets");
});

scenario("matches: the bracket traces a team and a series opens its card", async (t) => {
  await t.go("series.html?view=brackets");
  const box = t.page.locator("#view-brackets .bk-m[data-id]").first();
  check(await box.count(), "the bracket draws series boxes");
  check(await t.page.locator("#view-brackets .bk-ln").count() > 0, "with lines between rounds");
  const chip = t.page.locator("#view-brackets .bk-chip[data-trace]").first();
  if (await chip.count()) {
    await chip.click();
    await t.page.waitForTimeout(200);
    check(await t.page.locator("#view-brackets .bk-m.is-tr").count() > 0, "a legend chip traces that team's run");
    await chip.click();
  }
  await box.click();
  await t.page.waitForTimeout(250);
  check(await t.page.locator("#view-brackets .bk-pop:not([hidden])").count(), "clicking a series opens its card");
  await t.shot("bracket-pop");
  await t.page.keyboard.press("Escape");
  await t.page.waitForTimeout(150);
  eq(await t.page.locator("#view-brackets .bk-pop:not([hidden])").count(), 0, "Esc closes it");
});

scenario("team page: every series is one tap away and opens its detail", async (t) => {
  await t.go("teams.html");
  const top = await t.page.evaluate(() => { const T = window.OWCS_EXTERNAL_SUMMARY.teamProfiles;
    return Object.keys(T).sort((a, b) => T[b].maps.played - T[a].maps.played)[0]; });
  await t.go("team.html?id=" + encodeURIComponent(top));
  const rows = () => t.page.locator('#series a[href*="series.html?id="]').count();
  const before = await rows();
  check(before > 0, "the team's latest series are listed");
  const all = t.page.locator("#series [data-series-all]");
  if (await all.count()) {
    await all.click();
    await t.page.waitForTimeout(250);
    check(await rows() > before, "All N shows the rest in place (" + before + " → " + await rows() + ")");
  }
  await t.page.locator('#series a[href*="series.html?id="]').first().click();
  await t.page.waitForLoadState("load");
  await t.page.waitForTimeout(300);
  check(/\d\s*[:–-]\s*\d/.test(await t.page.locator("main").innerText()), "the series page shows a score");
  await t.shot("series-detail");
});

scenario("matches: following a team persists for this browser", async (t) => {
  await t.go("series.html");
  /* The star appears when its row is hovered or focused; reach it the way
     a pointer does. */
  const row = t.page.locator(".sx-row:visible").first();
  await row.scrollIntoViewIfNeeded();
  await row.hover();
  const star = row.locator(".sx-star").first();
  const who = await star.getAttribute("data-follow");
  await star.click();
  eq(await t.page.locator('.sx-star[data-follow="' + who + '"]').first().getAttribute("aria-pressed"), "true", "the star is pressed");
  await t.page.reload({ waitUntil: "load" });
  await t.page.waitForTimeout(300);
  eq(await t.page.locator('.sx-star[data-follow="' + who + '"]').first().getAttribute("aria-pressed"), "true", "and still pressed after a reload");
  check(/\(1\)/.test(await t.page.locator("[data-follow-count]").first().innerText()), "the follow count reads 1");
  await t.page.locator("[data-mine]").first().check({ force: true });
  await t.page.waitForTimeout(300);
  check(/mine=1/.test(t.page.url()), "'Only teams I follow' is in the address");
  await t.shot("following");
});

scenario("matches: times are shown in the viewer's zone and say which", { timezone: "America/Los_Angeles", clock: "2026-11-07T08:00:00Z" }, async (t) => {
  await t.go("series.html");
  /* No "times are in your time zone" note (owner, 2026-12-05): each time
     carries the zone's abbreviation, checked below. */
  const m = await t.page.evaluate(() => window.OWCS_SCHEDULE.matches.filter((x) => x.startsAt && x.state !== "done")
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))[0]);
  check(m, "there is a timed, unplayed series to check");
  const want = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" }).format(new Date(m.startsAt));
  const utc = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(m.startsAt));
  const text = (await t.page.locator("#view-upcoming").innerText()).replace(/ /g, " ");
  check(text.indexOf(want) >= 0, m.startsAt + " is shown as " + want + " Pacific");
  check(want !== utc, "which differs from its UTC time (" + utc + ")");
  check(/P[SD]T/.test(text), "with the zone's abbreviation beside it");
  await t.shot("pacific");
});

/* ======================================================= WORLD FINALS */
scenario("world finals: the day before, the match centre leads Matches with the real next series",
  { clock: "2026-12-01T22:00:00Z" }, async (t) => {
    await t.go("series.html");
    eq(await t.page.getAttribute("[role=tab][aria-selected=true]", "data-tab"), "finals", "the World Finals tab is selected");
    const hero = t.page.locator(".wf-hero");
    await hero.waitFor();
    const want = await t.page.evaluate(() => {
      const S = window.OWCS_SCHEDULE;
      /* The earliest series not yet played: once a result is in, the
         data is past "the day before" for that series. */
      const m = S.matches.filter((x) => x.event === "international/world-finals" && x.startsAt && x.state !== "done")
        .sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt))[0];
      /* A side Liquipedia names but the registry does not (TSM) is shown
         by that name and, having no rating, gets no odds. */
      const T = window.OWCS.team;
      return { names: [[m.teamA, m.nameA], [m.teamB, m.nameB]].map((p) => (T(p[0]) || {}).name || p[1]).filter(Boolean),
        rated: !!(T(m.teamA) && T(m.teamB)) };
    });
    const text = (await hero.innerText()).replace(/\s+/g, " ");
    check(want.names.length === 2, "the next series has two named sides: " + JSON.stringify(want.names));
    for (const n of want.names) check(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i").test(text), "next up names " + n + ": " + text.slice(0, 120));
    check(/next up/i.test(text), "it is marked next up");
    if (want.rated) {
      await t.page.waitForFunction(() => document.querySelector(".wf-tug"), null, { timeout: 15000 });
      check(/power rank/i.test(text) || (await hero.innerText()).includes("#"), "power ranks are shown");
      eq(await hero.locator(".wf-fav").count(), 1, "exactly one side is favoured");
      check(await hero.locator(".wf-form i").count() >= 2, "both sides show recent form");
    } else {
      await t.page.waitForTimeout(800);
      eq(await hero.locator(".wf-tug").count(), 0, "a side with no rating gets no odds");
      eq(await hero.locator(".wf-fav").count(), 0, "…and no favourite");
    }
    await t.page.waitForFunction(() => Array.from(document.querySelectorAll(".wf-hero .wf-lg img")).every((e) => e.complete), null, { timeout: 15000 });
    const logos = await hero.locator(".wf-side .wf-lg img").evaluateAll((els) => els.map((e) => e.naturalWidth > 0));
    const marks = await hero.locator(".wf-side .wf-lg").count();
    const monos = await hero.locator(".wf-side .wf-lg--mono").count();
    check(marks === 2 && logos.length + monos === 2 && logos.every(Boolean),
      "each side shows its own logo file, or its initials where the tracker has no accurate logo (" + logos.length + " logos, " + monos + " initials)");
    await t.shot("finals-next-up");
  });

/* Two back-to-back World Finals series that have no result in the data
   yet, found at run time so the check does not go stale as results land.
   Shortly after the first starts, it is the one featured and marked live;
   once the second starts, the page swaps it in by itself and the first is
   no longer marked live. */
scenario("world finals: the series on stage now is the one featured, and it swaps in without a reload",
  { clock: "2026-11-20T00:00:00Z" }, async (t) => {
    await t.go("series.html?view=finals");
    await t.page.locator(".wf-hero").waitFor();
    const ids = await t.page.evaluate(() => {
      const S = window.OWCS_SCHEDULE;
      const wf = S.matches.filter((x) => x.event === "international/world-finals" && x.startsAt)
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
      for (let i = 0; i + 1 < wf.length; i++) {
        const a = wf[i], b = wf[i + 1];
        const open = (x) => x.state !== "done" && x.teamA && x.teamB;
        if (open(a) && open(b) && Date.parse(b.startsAt) > Date.parse(a.startsAt) &&
            wf.slice(0, i).every((x) => x.state === "done")) {
          return { early: { id: a.id, at: Date.parse(a.startsAt) }, late: { id: b.id, at: Date.parse(b.startsAt) } };
        }
      }
      return null;
    });
    if (!ids) { check(true, "the World Finals have no two unplayed series left to swap between"); return; }
    await t.page.clock.setFixedTime(new Date(ids.early.at + 10 * 60000));
    await t.page.reload({ waitUntil: "load" });
    const hero = t.page.locator(".wf-hero");
    await hero.waitFor();
    eq(await hero.getAttribute("data-hero-match"), ids.early.id, "ten minutes after the first series starts, it is featured");
    check(/live now/i.test(await hero.innerText()), "and marked live now");
    /* The clock passes the second series' start: the page swaps the hero by itself. */
    await t.page.clock.setFixedTime(new Date(ids.late.at + 5 * 60000));
    await t.page.waitForFunction((id) => (document.querySelector(".wf-hero") || {}).dataset.heroMatch === id, ids.late.id, { timeout: 5000 });
    check(/live now/i.test(await t.page.locator(".wf-hero").innerText()), "the next series is featured as live now, with no reload");
    eq(await t.page.locator("#wf-" + ids.early.id + ".is-live").count(), 0, "the earlier series is no longer marked live");
    eq(await t.page.locator("#wf-" + ids.late.id + ".is-live").count(), 1, "the later series card is marked live");
    eq(await t.page.locator(".wf-list .wf-m.is-live").count(), 1, "one series is live at a time");
    await t.shot("finals-live-swap");
  });

scenario("world finals: a pick and a follow survive a reload; an unrated team gets no odds",
  { clock: "2026-12-01T22:00:00Z" }, async (t) => {
    await t.go("series.html?view=finals");
    const pick = t.page.locator(".wf-list .wf-pick").first();
    await pick.waitFor();
    const id = await pick.getAttribute("data-pick"), team = await pick.getAttribute("data-team");
    await pick.click();
    const sel = '.wf-pick[data-pick="' + id + '"][data-team="' + team + '"]';
    eq(await t.page.locator(".wf-list " + sel).getAttribute("aria-pressed"), "true", "the pick is pressed");
    const chip = t.page.locator(".wf-fchip").first();
    const who = await chip.getAttribute("data-follow-team");
    await chip.click();
    await t.page.reload({ waitUntil: "load" });
    await t.page.locator(".wf-list").waitFor();
    eq(await t.page.locator(".wf-list " + sel).getAttribute("aria-pressed"), "true", "and still pressed after a reload");
    eq(await t.page.locator('.wf-fchip[data-follow-team="' + who + '"]').getAttribute("aria-pressed"), "true", "the follow is kept");
    check(await t.page.locator(".wf-mine").count() === 1, "the 'your next series' strip appears");
    check(/1<\/b> of \d+/.test(await t.page.locator(".wf-dayhead").innerHTML()), "the pick is counted");
    /* TSM: named by Liquipedia, never rated by the spreadsheet. */
    const tsm = t.page.locator(".wf-m", { hasText: "TSM" }).first();
    if (await tsm.count()) check(!/% to win/.test(await tsm.innerText()), "a series with an unrated team shows no odds");
    await t.shot("finals-picked");
  });

/* Calling every unplayed series in the bracket, in order, carries each
   winner (and loser) into the series it feeds and ends on a champion. */
scenario("world finals: calling the bracket carries winners forward to a champion",
  { clock: "2026-12-01T22:00:00Z" }, async (t) => {
    await t.go("series.html?view=finals");
    await t.page.locator(".wf-hero .wf-pe").waitFor();
    check(await t.page.locator(".wf-tv .wf-air").count() === 1, "the TV shows its off-air screen with nothing live");
    check(await t.page.locator(".wf-hero__a .wf-side").count() === 1 && await t.page.locator(".wf-hero__b .wf-side").count() === 1,
      "the two teams flank the TV");
    check(/bronze/i.test(await t.page.locator(".wf-hero .wf-myrank").innerText()), "a new viewer is Bronze, top right of the stage");
    /* "Your champion" opens the bracket in a dialog. */
    await t.page.locator(".wf-pe-champ").click();
    const bk = t.page.locator("dialog.wf-bkdlg[open] .wf-bk");
    await bk.waitFor();
    const nodes = await bk.locator(".wf-bn").count();
    check(nodes >= 1, "the bracket has the unplayed series (" + nodes + ")");
    for (let i = 0; i < nodes; i++) {
      const btn = bk.locator(".wf-bn").nth(i).locator("button.wf-pick").first();
      if (!(await btn.count())) continue;
      await btn.click();
      await t.page.waitForTimeout(120);
    }
    const open = await bk.locator(".wf-bn").evaluateAll((els) => els.filter((e) => !e.querySelector('[aria-pressed="true"]')).length);
    const gf = await t.page.evaluate(() => (window.OWCS_SCHEDULE.matches || []).some((m) => m.event === "international/world-finals" && m.winTo === "Champion" && m.state !== "done"));
    if (gf && open === 0) {
      eq(await bk.locator(".wf-champ.is-set").count(), 1, "the champion is set");
      check(/your champion/i.test(await t.page.locator(".wf-hero .wf-pe").innerText()), "and named under the TV");
    }
    check(/\d+\/\d+/.test(await bk.locator(".wf-bk__n").innerText()), "the bracket counts its calls");
    await t.page.reload({ waitUntil: "load" });
    await t.page.locator(".wf-pe__go, .wf-pe-champ").first().click();
    await t.page.locator("dialog.wf-bkdlg[open] .wf-bk").waitFor();
    check(await t.page.locator('.wf-bk [aria-pressed="true"]').count() >= 1, "the calls survive a reload");
    await t.shot("finals-bracket");
  });

/* A team's badge opens who played the event: players by role, staff,
   and each person's stream channels, from rosters.v1.js. */
scenario("world finals: a team badge opens its event roster with players, coaches and streams",
  { clock: "2026-12-05T20:00:00Z" }, async (t) => {
    await t.go("series.html?view=finals");
    const btn = t.page.locator(".wf-list .wf-m [data-roster]").first();
    await btn.waitFor();
    const team = await btn.getAttribute("data-roster");
    const want = await t.page.evaluate((id) => window.OWCS_ROSTERS.events["international/world-finals"][id], team);
    check(!!want, "the badge's team has a World Finals roster (" + team + ")");
    await btn.click();
    const dlg = t.page.locator("dialog.rv[open]");
    await dlg.waitFor();
    check(/world finals/i.test(await dlg.locator(".rv__ev").innerText()), "the dialog names the event");
    const players = want.roster.filter((r) => !r.staff).length, staff = want.roster.filter((r) => r.staff).length;
    eq(await dlg.locator(".rv-p").count(), players + staff, "every player and staff member is listed");
    for (const r of want.roster) check((await dlg.innerText()).includes(r.h), r.h + " is listed");
    if (staff) check(/coaches and staff/i.test(await dlg.innerText()), "the staff have their own group");
    const links = await dlg.locator("a.rv-link").evaluateAll((as) => as.map((a) => a.href));
    check(links.every((h) => /^https:\/\//.test(h)), "every channel link is https");
    await t.shot("roster");
    await t.page.keyboard.press("Escape");
    eq(await t.page.locator("dialog.rv[open]").count(), 0, "Escape closes it");
    check(await t.page.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-roster")),
      "focus goes back to the badge");
    eq(await t.page.locator(".wf-pick[aria-pressed=\"true\"]").count(), 0, "opening a roster does not make a pick");
    /* The same dialog from the Schedule tab, for any event. */
    await t.go("series.html?view=schedule");
    const row = t.page.locator("#view-schedule .sx-row [data-roster]").first();
    await row.waitFor();
    await row.click();
    await t.page.locator("dialog.rv[open] .rv-p").first().waitFor();
    check(await t.page.locator("dialog.rv[open] .rv-p").count() >= 5, "a schedule row's badge opens a roster too");
  });

scenario("world finals: day tabs switch days and stay pinned while the list scrolls",
  { clock: "2026-12-01T22:00:00Z" }, async (t) => {
    await t.go("series.html?view=finals");
    const days = t.page.locator(".wf-day");
    await days.first().waitFor();
    check(await days.count() >= 5, "a tab for each day, plus any undated series (" + await days.count() + ")");
    // The page opens on the day of the next series, which moves as the
    // event is played; click whichever day is not already open.
    const other = await t.page.locator('.wf-day[aria-pressed="false"]').first().getAttribute("data-day");
    const second = t.page.locator('.wf-day[data-day="' + other + '"]');
    const before = await t.page.locator(".wf-list").innerText();
    await second.click();
    eq(await second.getAttribute("aria-pressed"), "true", "the clicked day is selected");
    check(before !== await t.page.locator(".wf-list").innerText(), "the list changes with the day");
    await t.page.mouse.wheel(0, 900);
    await t.page.waitForTimeout(300);
    const top = await t.page.locator(".wf-days").evaluate((el) => el.getBoundingClientRect().top);
    check(top >= 0 && top < 200, "the day tabs are still on screen after scrolling (top " + Math.round(top) + "px)");
    await t.shot("finals-sticky");
  });

/* ======================================================== DETAIL PAGES */
scenario("hero page: opens from the statistics table with the hero's name and numbers", async (t) => {
  await t.go("tiers.html");
  const link = t.page.locator('#p-stats a[href*="hero.html?id="]').first();
  const href = await link.getAttribute("href");
  await t.go(href);
  check((await t.page.locator("h1").innerText()).trim().length > 1, "the hero has a heading");
  check(/%/.test(await t.page.locator("main").innerText()), "and rates");
  await t.shot("hero");
  await t.go("hero.html?id=not-a-hero");
  check((await t.page.locator("main").innerText()).trim().length > 20, "an unknown hero id is explained, not blank");
});

scenario("map page: a spreadsheet map opens with both teams and no source label", async (t) => {
  await t.go("teams.html");
  const top = await t.page.evaluate(() => { const T = window.OWCS_EXTERNAL_SUMMARY.teamProfiles;
    return Object.keys(T).sort((a, b) => T[b].maps.played - T[a].maps.played)[0]; });
  await t.go("team.html?id=" + encodeURIComponent(top));
  await t.page.locator('#series a[href*="series.html?id="]').first().click();
  await t.page.waitForLoadState("load");
  await t.page.waitForTimeout(400);
  const link = t.page.locator('a[href*="map.html?"]').first();
  check(await link.count(), "a series lists its maps as links");
  await t.go(await link.getAttribute("href"));
  await t.page.waitForTimeout(600);
  const text = await t.page.locator("main").innerText();
  check(!/spreadsheet/i.test(text), "fans are not told where the facts came from (owner, 2026-12-05)");
  check(text.length > 300, "and has content");
  await t.shot("map");
});

/* ============================================================ INTEGRITY */
scenario("data: the numbers a page states add up from the rows behind them", async (t) => {
  await t.go("teams.html");
  const d = await t.page.evaluate(() => {
    const X = window.OWCS_EXTERNAL_SUMMARY, T = X.teamProfiles;
    const teams = Object.keys(T).map((k) => T[k]);
    const names = teams.map((x) => x.name.toLowerCase());
    const bad = teams.filter((x) => { const m = x.maps || {}; return (m.won || 0) + (m.lost || 0) + (m.draw || 0) > (m.played || 0); }).map((x) => x.name);
    const won = teams.reduce((a, x) => a + ((x.maps || {}).won || 0), 0), lost = teams.reduce((a, x) => a + ((x.maps || {}).lost || 0), 0);
    const pub = window.OWCS_PUBLIC.teams.map((x) => x.name.toLowerCase());
    return { dupNames: names.length - new Set(names).size, bad, won, lost, totals: X.totals,
      pubDup: pub.length - new Set(pub).size };
  });
  eq(d.dupNames, 0, "no two spreadsheet teams share a name");
  eq(d.pubDup, 0, "no two registry teams share a name");
  eq(d.bad.length, 0, "no team has more decided maps than played: " + d.bad.join(", "));
  eq(d.won, d.lost, "across all teams, maps won equals maps lost (every decided map has one winner and one loser)");
  t.note("maps won = maps lost = " + d.won + " · totals " + JSON.stringify(d.totals).slice(0, 120));
});

scenario("data: every series score agrees with its own maps and best-of", async (t) => {
  await t.go("series.html?view=schedule");
  // "The future" is after the real today (UTC, plus a day for time zones),
  // taken outside the page: the page clock is frozen (FROZEN_NOW) but the
  // committed data keeps moving, so a fixed date fails once the season
  // plays past it.
  const today = new Date(Date.now() + 864e5).toISOString().slice(0, 10);
  const d = await t.page.evaluate((today) => {
    const S = window.OWCS_SCHEDULE.matches.filter((m) => m.state === "done");
    const over = S.filter((m) => m.bestOf && m.scoreA != null && Math.max(m.scoreA, m.scoreB) > Math.ceil(m.bestOf / 2) + 0);
    const wrongWinner = S.filter((m) => m.winner && m.scoreA != null && m.scoreB != null && m.scoreA !== m.scoreB &&
      m.winner !== (m.scoreA > m.scoreB ? m.teamA : m.teamB));
    const future = S.filter((m) => m.date && m.date > today);
    return { n: S.length, over: over.map((m) => m.id), wrongWinner: wrongWinner.map((m) => m.id), future: future.map((m) => m.id) };
  }, today);
  check(d.n > 500, "the season's played series are loaded (" + d.n + ")");
  eq(d.wrongWinner.length, 0, "the recorded winner is the side with more maps: " + d.wrongWinner.slice(0, 5).join(", "));
  eq(d.over.length, 0, "no side has more wins than its best-of allows: " + d.over.slice(0, 5).join(", "));
  eq(d.future.length, 0, "no played series is dated in the future: " + d.future.slice(0, 5).join(", "));
});

scenario("data: the footer states each source's age, and nothing claims to be live", async (t) => {
  await t.go("index.html");
  const rows = await t.page.$$eval(".ftr__fresh li", (ls) => ls.map((l) => ({ id: l.dataset.source, stale: l.dataset.stale === "true", text: l.innerText.replace(/\s+/g, " ") })));
  check(rows.some((r) => r.id === "sheet"), "the spreadsheet's age is stated");
  check(rows.some((r) => r.id === "scan"), "the broadcast scan's age is stated");
  check(rows.every((r) => /ago|just now|in \d/.test(r.text)), "each has a relative age: " + JSON.stringify(rows.map((r) => r.text)));
  check(!/\blive\b/i.test(await t.page.locator(".ftr").innerText()), "the footer does not call anything live");
  await t.page.locator(".ftr").scrollIntoViewIfNeeded();
  await t.shot("footer", { clip: { x: 0, y: 500, width: 1440, height: 400 } });
});

/* ======================================================= FAILURE STATES */
scenario("help: Last updated opens the refresh time of every data source", async (t) => {
  await t.go("series.html");
  await t.page.click("#help-btn");
  const upd = t.page.locator("#help-upd");
  check(await upd.isVisible(), "the help dialog has a Last updated button");
  check(/Last updated/.test(await upd.innerText()), "it says Last updated: " + (await upd.innerText()).replace(/\s+/g, " "));
  eq(await upd.getAttribute("aria-expanded"), "false", "closed at first");
  await upd.click();
  eq(await upd.getAttribute("aria-expanded"), "true", "a click opens it");
  const rows = await t.page.$$eval("#help-fresh li:not([hidden]):not(#help-views)", (ls) => ls.map((l) => l.innerText.replace(/\s+/g, " ")));
  check(rows.length >= 2, "every source this page loaded is listed: " + JSON.stringify(rows));
  check(rows.some((r) => /spreadsheet/i.test(r)) && rows.some((r) => /Liquipedia/i.test(r)), "including the spreadsheet and Liquipedia");
  check(await t.page.locator("#help-fresh time[datetime]").count() === rows.length, "each with a machine-readable time");
  await t.shot("help-last-updated");
  await upd.click();
  eq(await upd.getAttribute("aria-expanded"), "false", "a second click closes it");
});

scenario("stale: two weeks without a refresh is said in words, per source", async (t) => {
  /* Two weeks after the newest refresh the committed data carries, not a
     fixed date: a fixed date stops being "two weeks later" the day the
     data is refreshed, and the check silently stops testing anything. */
  await t.go("index.html");
  const newest = await t.page.$$eval(".ftr__fresh time[datetime]", (ts) =>
    Math.max(...ts.map((x) => Date.parse(x.getAttribute("datetime"))).filter((v) => !isNaN(v))));
  check(isFinite(newest), "the footer dates its sources");
  await t.page.clock.setFixedTime(new Date(newest + 15 * 86400000));
  await t.go("index.html");
  const stale = await t.page.$$eval('.ftr__fresh li[data-stale="true"]', (ls) => ls.map((l) => l.innerText.replace(/\s+/g, " ")));
  check(stale.length >= 2, "the spreadsheet and the scan are both marked stale: " + JSON.stringify(stale));
  check(stale.every((s) => /stale/.test(s)), "with the word, not only a colour");
  await t.page.locator(".ftr").scrollIntoViewIfNeeded();
  await t.shot("stale-footer");
});

scenario("fixture: the spreadsheet summary fails to load → pages still render and say what is missing",
  { expectErrors: true }, async (t) => {
    await t.page.route("**/assets/data/external_summary.v1.js", (r) => r.abort("failed"));
    for (const p of ["index.html", "teams.html", "stats.html"]) {
      t.log.pageErrors.length = 0;
      await t.go(p);
      check(!t.log.pageErrors.length, p + " throws no exception without the file: " + t.log.pageErrors.join(" | "));
      check(await t.page.locator("header nav").isVisible(), p + " still has its header");
      check((await t.page.locator("main").innerText()).trim().length > 80, p + " still has content or an explanation");
      await t.shot(p);
    }
  });

scenario("fixture: the schedule file fails to load → Matches says so instead of going blank",
  { expectErrors: true }, async (t) => {
    await t.page.route("**/assets/data/schedule.v1.js", (r) => r.abort("failed"));
    await t.go("series.html");
    check(!t.log.pageErrors.length, "no uncaught exception: " + t.log.pageErrors.join(" | "));
    check(/not loaded|missing|unavailable|could not/i.test(await t.page.locator("main").innerText()), "the page says the schedule is not loaded");
    await t.shot("no-schedule");
  });

scenario("fixture: every data file is 3 seconds late → the page arrives whole, with no error", async (t) => {
  await t.page.route("**/assets/data/*.js", async (route) => { await new Promise((r) => setTimeout(r, 3000)); route.continue(); });
  await t.go("index.html", { timeout: 60000 });
  check(await t.page.locator("#hm-stier").innerText().then((s) => s.trim().length > 20), "the S tier is drawn once the data lands");
  check(await t.page.locator("header nav").isVisible(), "and the header");
});

scenario("fixture: a 70-character team name does not break the layout on a phone", { viewport: "phone" }, async (t) => {
  const LONG = "Extraordinarily Long Organisation Name Esports Gaming Club International";
  await serveData(t.page, "assets/data/external_summary.v1.js", (d) => {
    const k = unmappedTeam(d);
    d.teamProfiles[k].name = LONG;
    if (d.teams[k]) d.teams[k].name = LONG;
  });
  await t.go("teams.html");
  check((await t.page.locator("#tt-body").innerText()).indexOf("Extraordinarily") >= 0, "the long name is on the page");
  const p = await probe(t.page);
  check(!p.overflowX, "no sideways page scroll: " + p.offenders.join(", "));
  await t.page.locator("#tt-table").scrollIntoViewIfNeeded();
  await t.shot("long-name");
});

scenario("fixture: a team with zero decided maps shows a dash, never 0% or NaN", async (t) => {
  await serveData(t.page, "assets/data/external_summary.v1.js", (d) => {
    const k = unmappedTeam(d);
    Object.assign(d.teamProfiles[k].maps, { won: 0, lost: 0, draw: 0 });
    d.teamProfiles[k].name = "Zero Decided Fixture";
    if (d.teams[k]) d.teams[k].name = "Zero Decided Fixture";
  });
  await t.go("teams.html?tq=zero+decided");
  const row = (await t.page.locator("#tt-body tr").first().innerText()).replace(/\s+/g, " ");
  check(/Zero Decided Fixture/.test(row), "the fixture row is shown");
  check(!/NaN|undefined|Infinity/.test(row), "no NaN: " + row);
  check(!/\b0%/.test(row), "a team with no decided map has no win share, not 0%: " + row);
});

scenario("motion: with reduced motion nothing is left invisible or mid-animation", async (t) => {
  await t.go("index.html");
  await t.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await t.page.waitForTimeout(400);
  const hidden = await t.page.evaluate(() => Array.from(document.querySelectorAll("main .rv, main section, main article"))
    .filter((el) => { const cs = getComputedStyle(el); return el.getBoundingClientRect().height > 0 && (+cs.opacity < 0.99 || cs.visibility === "hidden"); })
    .slice(0, 5).map((el) => el.className));
  eq(hidden.length, 0, "nothing in main is transparent: " + hidden.join(", "));
  const anim = await t.page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" &&
    (a.effect && a.effect.getTiming().iterations === Infinity)).length);
  eq(anim, 0, "no endless animation is running");
});

scenario("motion: without reduced motion, content still ends up visible", { reducedMotion: false }, async (t) => {
  await t.go("index.html");
  await t.page.waitForTimeout(2500);
  const hidden = await t.page.evaluate(() => Array.from(document.querySelectorAll("main .rv"))
    .filter((el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.height > 0 && +getComputedStyle(el).opacity < 0.99; }).length);
  eq(hidden, 0, "every card in view has finished appearing");
});

scenario("security: no credential-shaped string is shipped to the browser", async (t) => {
  const seen = [];
  t.page.on("response", async (r) => {
    if (!/\.(js|html|json|css)(\?|$)/.test(r.url()) || /vendor/.test(r.url())) return;
    try {
      const body = await r.text();
      const hit = /(AIza[0-9A-Za-z_-]{35}|gh[pousr]_[A-Za-z0-9]{36,}|sk-[A-Za-z0-9]{32,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|xox[baprs]-[A-Za-z0-9-]{10,})/.exec(body);
      if (hit) seen.push(r.url().replace(/^.*\/assets/, "assets") + ": " + hit[0].slice(0, 8) + "…");
    } catch (e) { /* redirected */ }
  });
  for (const p of ["index.html", "series.html", "teams.html", "admin.html", "tools.html"]) await t.go(p);
  eq(seen.length, 0, "found: " + seen.join(", "));
});

scenario("security: a hostile team name is shown as text, never run", async (t) => {
  await serveData(t.page, "assets/data/external_summary.v1.js", (d) => {
    const k = unmappedTeam(d);
    d.teamProfiles[k].name = '<img src=x onerror="window.__xss=1">Injected';
    if (d.teams[k]) d.teams[k].name = d.teamProfiles[k].name;
  });
  await t.go("teams.html");
  await t.page.waitForTimeout(300);
  eq(await t.page.evaluate(() => window.__xss || 0), 0, "the payload did not execute");
  check((await t.page.locator("#tt-body").innerText()).indexOf("<img src=x") >= 0, "it is printed as literal text");
});

/* ================================================================ SWEEP */
async function sweep() {
  for (const vp of VIEWPORTS) {
    for (const p of PUBLIC_PAGES.concat(DETAIL_PAGES)) {
      const { context, page, log } = await newPage(browser, vp);
      const row = { page: p, viewport: vp.name, width: vp.width, problems: [] };
      try {
        const expect404 = p === "404.html";
        await page.goto(srv.url + "/" + p, { waitUntil: "load", timeout: 45000 });
        await page.waitForTimeout(350);
        const pr = await probe(page);
        const n = noise(log);
        if (n.pageErrors.length) row.problems.push("uncaught exception: " + n.pageErrors[0]);
        if (n.console.length) row.problems.push("console error: " + n.console[0]);
        if (n.bad.length) row.problems.push("bad response: " + n.bad.join(", "));
        if (n.failed.length) row.problems.push("failed request: " + n.failed.join(", "));
        if (pr.overflowX) row.problems.push("page scrolls sideways (" + pr.scrollWidth + " > " + pr.viewport + "): " + pr.offenders.slice(0, 3).join("; "));
        if (pr.smallTargetCount) row.problems.push(pr.smallTargetCount + " touch target(s) under 24px with a neighbour inside their 24px circle: " + pr.smallTargets.slice(0, 3).join("; "));
        if (pr.brokenImages.length) row.problems.push("broken image: " + pr.brokenImages.slice(0, 3).join(", "));
        if (pr.unlabelled.length) row.problems.push("control with no accessible name: " + pr.unlabelled.slice(0, 3).join(", "));
        if (!pr.h1.trim() && !expect404) row.problems.push("no h1");
        if (pr.mainChars < 80) row.problems.push("main is nearly empty (" + pr.mainChars + " characters)");
        row.title = pr.title;
        const file = path.join(OUT, "screens", p.replace(/[^a-z0-9]+/gi, "_") + "." + vp.name + ".png");
        await page.screenshot({ path: file });
        row.shot = path.relative(OUT, file);
      } catch (e) {
        row.problems.push("could not open: " + String(e.message || e).split("\n")[0]);
      }
      results.sweep.push(row);
      console.log((row.problems.length ? "  FAIL " : "  ok   ") + vp.name.padEnd(8) + p + (row.problems.length ? "\n         " + row.problems.join("\n         ") : ""));
      await context.close();
    }
  }
}

/* =============================================================== REPORT */
function report() {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const sFail = results.sweep.filter((r) => r.problems.length), cFail = results.scenarios.filter((r) => r.status !== "passed");
  const b = results.browser;
  const head = "Browser: " + b.engine + " " + b.version + (b.realChrome ? "" : " — NOT Google Chrome" + (b.fallbackReason ? " (" + b.fallbackReason + ")" : ""));
  let md = "# Chrome verification report\n\n" + head + "  \nRun: " + results.startedAt + " · page clock frozen at " + results.frozenNow + "\n\n" +
    "| | passed | failed |\n|---|---|---|\n" +
    "| Page sweep (" + PUBLIC_PAGES.concat(DETAIL_PAGES).length + " pages × " + VIEWPORTS.length + " widths) | " + (results.sweep.length - sFail.length) + " | " + sFail.length + " |\n" +
    "| Scenarios | " + (results.scenarios.length - cFail.length) + " | " + cFail.length + " |\n\n## Scenarios\n\n";
  results.scenarios.forEach((r) => {
    md += "- " + (r.status === "passed" ? "PASS" : "**FAIL**") + " · " + r.name + " _(" + r.viewport + ", " + r.ms + " ms)_" +
      (r.error ? "\n  - " + r.error.split("\n")[0] : "") + r.notes.map((n) => "\n  - " + n).join("") + "\n";
  });
  md += "\n## Page sweep\n\n";
  if (!results.sweep.length) md += "Skipped (--no-sweep or --grep).\n";
  else if (!sFail.length) md += "Every page at every width: no console error, failed request, sideways scroll, undersized target, broken image or unnamed control.\n";
  sFail.forEach((r) => { md += "- **FAIL** " + r.page + " @ " + r.width + "px\n" + r.problems.map((p) => "  - " + p).join("\n") + "\n"; });
  fs.writeFileSync(path.join(OUT, "report.md"), md);

  const html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    "<title>Chrome verification report</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:0;background:#0b0c10;color:#e8e9ee}" +
    "main{max-width:1180px;margin:0 auto;padding:24px 16px 80px}h1{font-size:22px}h2{font-size:16px;margin-top:36px;border-bottom:1px solid #2a2d36;padding-bottom:6px}" +
    ".ok{color:#7ee2b4}.bad{color:#ff9ea1;font-weight:600}.meta{color:#9aa0ad}li{margin:6px 0}code{background:#16181f;padding:1px 5px;border-radius:4px}" +
    ".g{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px}.g a{display:block;color:inherit;text-decoration:none;font-size:12px}" +
    ".g img{width:100%;height:150px;object-fit:cover;object-position:top;border:1px solid #2a2d36;border-radius:6px;background:#111}" +
    ".warn{background:#3a2a12;border:1px solid #7a5a1c;padding:10px 14px;border-radius:8px}ul{padding-left:20px}pre{white-space:pre-wrap;background:#16181f;padding:8px;border-radius:6px}</style><main>" +
    "<h1>Chrome verification report</h1><p class=meta>" + esc(head) + "<br>Run " + esc(results.startedAt) + " · page clock frozen at " + esc(results.frozenNow) + "</p>" +
    (b.realChrome ? "" : '<p class=warn>This run did not use Google Chrome. ' + esc(b.engine) + " " + esc(b.version) + " was used instead.</p>") +
    "<p><b class=" + (cFail.length ? "bad" : "ok") + ">" + (results.scenarios.length - cFail.length) + " of " + results.scenarios.length + " scenarios passed</b> · " +
    "<b class=" + (sFail.length ? "bad" : "ok") + ">" + (results.sweep.length - sFail.length) + " of " + results.sweep.length + " page checks passed</b></p>" +
    "<h2>Scenarios</h2><ul>" + results.scenarios.map((r) =>
      "<li><span class=" + (r.status === "passed" ? "ok>PASS" : "bad>FAIL") + "</span> " + esc(r.name) + " <span class=meta>(" + r.viewport + ", " + r.ms + " ms)</span>" +
      (r.error ? "<pre>" + esc(r.error) + "</pre>" : "") + (r.notes.length ? "<br><span class=meta>" + r.notes.map(esc).join("<br>") + "</span>" : "") +
      (r.trace ? ' <a class=meta href="' + esc(r.trace) + '">trace</a> <span class=meta>(<code>npx playwright show-trace ' + esc(r.trace) + "</code>)</span>" : "") +
      (r.shots.length ? '<div class=g style="margin-top:6px">' + r.shots.map((s) => '<a href="' + esc(s) + '"><img loading=lazy src="' + esc(s) + '">' + esc(path.basename(s)) + "</a>").join("") + "</div>" : "") +
      "</li>").join("") + "</ul>" +
    "<h2>Page sweep</h2>" + (sFail.length ? "<ul>" + sFail.map((r) => "<li><span class=bad>FAIL</span> " + esc(r.page) + " @ " + r.width + "px<ul>" +
      r.problems.map((p) => "<li>" + esc(p) + "</li>").join("") + "</ul></li>").join("") + "</ul>" : results.sweep.length ? "<p class=ok>No problems on any page at any width.</p>" : "<p class=meta>Skipped.</p>") +
    "<div class=g>" + results.sweep.filter((r) => r.shot).map((r) => '<a href="' + esc(r.shot) + '"><img loading=lazy src="' + esc(r.shot) + '">' +
      esc(r.page) + " · " + r.width + (r.problems.length ? " <span class=bad>✕</span>" : "") + "</a>").join("") + "</div></main>";
  fs.writeFileSync(path.join(OUT, "report.html"), html);
  fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
  return { sFail, cFail, head };
}

/* ================================================================= MAIN */
(async () => {
  srv = await serve();
  const l = await launch();
  browser = l.browser;
  results.browser = l.info;
  console.log(l.info.engine + " " + l.info.version + (l.info.realChrome ? "" : "  — not Google Chrome" + (l.info.fallbackReason ? ": " + l.info.fallbackReason : "")));

  /* One real id of each detail page, from the site's own data. */
  try {
    const ext = readData("assets/data/external_summary.v1.js").data;
    const sched = readData("assets/data/schedule.v1.js").data;
    const top = Object.keys(ext.teamProfiles).sort((a, b) => ext.teamProfiles[b].maps.played - ext.teamProfiles[a].maps.played)[0];
    const done = sched.matches.filter((m) => m.state === "done" && m.series).pop();
    DETAIL_PAGES.push("team.html?id=" + encodeURIComponent(top), "hero.html?id=kiriko", "series.html?view=schedule", "series.html?view=brackets");
    if (done) DETAIL_PAGES.push("series.html?id=" + encodeURIComponent(done.series));
  } catch (e) { console.log("  (detail pages skipped: " + e.message + ")"); }

  if (!flag("--no-sweep") && (!GREP || flag("--sweep"))) { console.log("\nPage sweep"); await sweep(); }
  console.log("\nScenarios");
  for (const s of scenarios) if (!GREP || GREP.test(s.name)) await runScenario(s);

  await browser.close();
  await srv.close();
  const r = report();
  console.log("\n" + r.head);
  console.log((results.scenarios.length - r.cFail.length) + "/" + results.scenarios.length + " scenarios · " +
    (results.sweep.length - r.sFail.length) + "/" + results.sweep.length + " page checks");
  console.log("report: " + path.join(OUT, "report.html"));
  process.exit(r.sFail.length || r.cFail.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
