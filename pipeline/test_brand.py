#!/usr/bin/env python3
"""
test_brand.py: one brand, StatSparrOW, everywhere (docs/BRAND.md).

  * desktop/build_icon.py is the only drawing of the sparrow: every file it
    owns (favicons, brand SVGs, home-screen icon, .ico, .png) matches it;
  * the header and footer's inline copy (BRAND_MARK in app/shell.js) is the
    generator's own small drawing, so the page mark cannot drift;
  * the mark uses the site's four brand tokens and nothing else;
  * the wordmark in the header and footer reads STATSPARROW, one word, and the old
    name and the old five-slot mark are gone from public surfaces;
  * every page carries the StatSparrOW title, site-name metadata and the
    favicon, .ico and home-screen icon links;
  * the 16 px icon still shows each part of the bird, and the keylined
    mark keeps its edge on dark and light grounds.

Run: python3 pipeline/test_brand.py
"""
from __future__ import annotations

import glob
import importlib.util
import os
import re
import struct
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import proc_text  # noqa: E402  (UTF-8 subprocess decoding)

TOKENS = {"#2EE8BD", "#218FFE", "#071A2D", "#F5F9FC"}


def generator():
    spec = importlib.util.spec_from_file_location("build_icon", os.path.join(ROOT, "desktop", "build_icon.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def read(*parts: str) -> str:
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


def pages() -> list[tuple[str, str]]:
    out = []
    for path in sorted(glob.glob(os.path.join(ROOT, "*.html"))):
        with open(path, encoding="utf-8") as f:
            html = f.read()
        if 'http-equiv="refresh"' not in html:
            out.append((os.path.basename(path), html))
    return out


def contrast(a, b) -> float:
    def lum(c):
        ch = [v / 255 for v in c]
        ch = [v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in ch]
        return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2]
    hi, lo = sorted((lum(a), lum(b)), reverse=True)
    return (hi + 0.05) / (lo + 0.05)


class Generator(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.g = generator()

    def test_every_brand_file_matches_the_generator(self):
        r = subprocess.run([sys.executable, os.path.join(ROOT, "desktop", "build_icon.py"), "--check"],
                           capture_output=True, cwd=ROOT, **proc_text.PIPE_TEXT)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_the_mark_uses_only_the_site_tokens(self):
        for rel in ("assets/img/favicon.svg", "assets/img/brand/statsparrow.svg",
                    "assets/img/brand/statsparrow-on-dark.svg", "assets/img/brand/statsparrow-flat.svg"):
            colours = set(c.upper() for c in re.findall(r"#[0-9A-Fa-f]{6}", read(*rel.split("/"))))
            self.assertTrue(colours, rel)
            self.assertLessEqual(colours, TOKENS, rel)
        css = read("assets", "css", "owcs.css")
        for name, hexv in (("--mint", "#2EE8BD"), ("--blue", "#218FFE"), ("--navy", "#071A2D"), ("--ice", "#F5F9FC")):
            self.assertIn("%s: %s;" % (name, hexv), css, name)

    def test_the_svgs_are_named_statsparrow(self):
        for rel in ("assets/img/favicon.svg", "assets/img/brand/statsparrow.svg"):
            svg = read(*rel.split("/"))
            self.assertIn('aria-label="StatSparrOW"', svg, rel)
            self.assertIn('viewBox="0 0 64 64"', svg, rel)

    def test_the_favicon_keyline_flips_on_dark_chrome(self):
        svg = read("assets", "img", "favicon.svg")
        self.assertIn("prefers-color-scheme: dark", svg)
        self.assertIn('class="k" fill="#071A2D"', svg)

    def test_the_icos_hold_the_sizes_a_tab_and_a_tray_need(self):
        for rel, need in (("assets/img/favicon.ico", {16, 32, 48}),
                          ("desktop/assets/owcs.ico", {16, 32, 256})):
            with open(os.path.join(ROOT, *rel.split("/")), "rb") as f:
                data = f.read()
            _, kind, count = struct.unpack("<HHH", data[:6])
            self.assertEqual(kind, 1, rel)
            sizes = {data[6 + 16 * i] or 256 for i in range(count)}
            self.assertLessEqual(need, sizes, rel)

    def test_the_touch_icon_is_opaque_and_180px(self):
        px = self.g.render(180, "detail", key=self.g.ICE, rim=None, ground=self.g.NAVY, glow=True, zoom=0.8)
        self.assertEqual(px.shape[:2], (180, 180))
        self.assertTrue((px[..., 3] == 255).all())


class SmallSizes(unittest.TestCase):
    """At 16 px each part of the bird must still be there in its colour."""

    @classmethod
    def setUpClass(cls):
        cls.g = generator()

    def near(self, px, colour, tol=40):
        d = abs(px[..., :3].astype(int) - colour).sum(axis=-1)
        return int(((d < tol) & (px[..., 3] > 200)).sum())

    def test_sixteen_px_keeps_body_wing_visor_and_tail(self):
        px = self.g.render(16)
        self.assertGreaterEqual(self.near(px, self.g.MINT), 30)        # body
        self.assertGreaterEqual(self.near(px, self.g.BLUE), 4)         # lens + tail
        self.assertGreaterEqual(self.near(px, self.g.NAVY, 60), 8)    # wing, beak, visor, rim
        blue_rows = sorted({y for y, x in zip(*((abs(px[..., :3].astype(int) - self.g.BLUE).sum(-1) < 60)
                                                & (px[..., 3] > 200)).nonzero())})
        self.assertLess(min(blue_rows), 8, "no lens in the head")
        self.assertGreater(max(blue_rows), 10, "no tail")

    def test_the_bird_fills_the_small_canvas(self):
        px = self.g.render(16)
        ys, xs = (px[..., 3] > 0).nonzero()
        self.assertGreaterEqual(int(xs.max() - xs.min() + 1), 14)
        self.assertGreaterEqual(int(ys.max() - ys.min() + 1), 14)

    def test_the_keyline_holds_contrast_on_both_grounds(self):
        dark, light = (5, 20, 36), (245, 249, 252)
        self.assertGreater(contrast(self.g.ICE, dark), 7)              # on-dark keyline
        self.assertGreater(contrast(self.g.NAVY, light), 7)            # primary keyline
        self.assertGreater(contrast(self.g.NAVY, self.g.BLUE), 4.5)    # primary on lead blue
        self.assertGreater(contrast(self.g.NAVY, self.g.MINT), 7)      # wing on body


class Site(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.g = generator()
        cls.shell = read("assets", "js", "app", "shell.js")

    def test_the_header_mark_is_the_generators_mark(self):
        m = re.search(r"const BRAND_MARK = .*?\n\s*'(<g .*?)' \+ \"</svg>\";", self.shell, re.S)
        self.assertIsNotNone(m, "BRAND_MARK not found in shell.js")
        self.assertEqual(m.group(1), self.g.svg_inner("small", self.g.ICE))
        self.assertIn('class="brand__mark" aria-hidden="true">\' + BRAND_MARK', self.shell)

    def test_the_wordmark_reads_statsparrow_in_header_and_footer(self):
        lock = '<span class="brand__word"><span class="brand__org">STAT</span>SPARROW</span>'
        self.assertEqual(self.shell.count(lock), 2, "header and footer")
        words = re.sub(r"<[^>]+>", "", lock)
        self.assertEqual(words, "STATSPARROW")
        self.assertNotIn("Comp Tracker</span>", self.shell)

    def test_the_old_marks_are_gone(self):
        self.assertNotIn('aria-hidden="true">CT</span>', self.shell)
        self.assertNotIn("<rect", self.shell.split("const BRAND_MARK", 1)[1].split("</svg>", 1)[0])
        for rel in ("mark.svg", "mark-lime.svg", "mark-ink.svg"):
            self.assertFalse(os.path.exists(os.path.join(ROOT, "assets", "img", "brand", rel)), rel)
        for css in ("owcs.css", "appliance.css", "desktop.css"):
            text = read("assets", "css", css)
            self.assertNotIn("brand--pub", text, css)
            self.assertNotIn(".brand-mark", text, css)

    def test_every_page_carries_the_name_and_the_icons(self):
        for name, html in pages():
            with self.subTest(page=name):
                title = re.search(r"<title>(.*?)</title>", html).group(1)
                self.assertIn("StatSparrOW", title)
                self.assertNotIn("Comp Tracker", title)
                self.assertIn('<meta name="application-name" content="StatSparrOW">', html)
                self.assertIn('<meta property="og:site_name" content="StatSparrOW">', html)
                self.assertIn('<meta name="apple-mobile-web-app-title" content="StatSparrOW">', html)
                self.assertIn('href="assets/img/favicon.ico"', html)
                self.assertIn('href="assets/img/favicon.svg"', html)
                self.assertIn('href="assets/img/brand/apple-touch-icon.png"', html)

    def test_titles_set_by_script_use_the_new_name(self):
        for path in glob.glob(os.path.join(ROOT, "assets", "js", "app", "*.js")):
            with open(path, encoding="utf-8") as f:
                js = f.read()
            for line in re.findall(r"document\.title = .*", js):
                self.assertNotIn("Comp Tracker", line, os.path.basename(path))


if __name__ == "__main__":
    unittest.main(verbosity=2)
