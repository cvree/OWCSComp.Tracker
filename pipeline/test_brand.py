#!/usr/bin/env python3
"""Guard the StatSparrow Nerd Visor mark across every product surface."""
from __future__ import annotations

import glob
import importlib.util
import os
import re
import subprocess
import sys
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def generator():
    spec = importlib.util.spec_from_file_location(
        "build_icon", os.path.join(ROOT,"desktop","build_icon.py"))
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod

def read(*parts):
    with open(os.path.join(ROOT,*parts),encoding="utf-8") as file:
        return file.read()

class Brand(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.g = generator()

    def test_generated_assets_are_current(self):
        run = subprocess.run(
            [sys.executable,os.path.join(ROOT,"desktop","build_icon.py"),"--check"],
            capture_output=True,text=True,cwd=ROOT)
        self.assertEqual(run.returncode,0,run.stdout+run.stderr)

    def test_header_and_footer_use_the_generator_geometry(self):
        js = read("assets","js","app","shell.js")
        mark = re.search(r'const BRAND_MARK = .*?\n\s*\x27(.*?)\x27 \+ "</svg>";',js,re.S)
        self.assertIsNotNone(mark)
        self.assertEqual(mark.group(1),self.g.shapes())
        self.assertEqual(js.count('aria-hidden="true">\x27 + BRAND_MARK'),2)
        self.assertEqual(js.count('<span class="brand__org">Stat</span>Sparrow'),2)

    def test_favicon_removes_small_dots_but_keeps_visor(self):
        icon = read("assets","img","favicon.svg")
        self.assertIn(self.g.shapes(small=True),icon)
        self.assertNotIn('cx="24" cy="40"',icon)
        self.assertIn('M44 25h9v9h-9z',icon)
        self.assertEqual(len(self.g.render(16)),16)

    def test_every_page_links_both_favicons_and_touch_icon(self):
        for path in sorted(glob.glob(os.path.join(ROOT,"*.html"))):
            html = read(os.path.basename(path))
            if 'http-equiv="refresh"' in html: continue
            for fragment in ('href="assets/img/favicon.svg"',
                             'href="assets/img/favicon.ico"',
                             'href="assets/img/brand/apple-touch-icon.png"',
                             'name="theme-color" content="#071A2D"'):
                self.assertIn(fragment,html,os.path.basename(path))

    def test_old_logo_is_gone(self):
        for css in ("owcs.css","appliance.css","desktop.css"):
            path = os.path.join(ROOT,"assets","css",css)
            if os.path.isfile(path):
                self.assertNotIn("brand--pub",read("assets","css",css))
        self.assertNotIn('aria-hidden="true">CT</span>',
                         read("assets","js","app","shell.js"))

if __name__=="__main__":
    unittest.main(verbosity=2)
