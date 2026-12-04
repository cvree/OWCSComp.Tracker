#!/usr/bin/env python3
"""The spreadsheet's pictures as the site's icons (external_sheet/icons.py).

Offline: which picture is which comes from the committed raw layer, so the
mapping is checked here against the real sheet; the byte path is checked
with a synthetic workbook."""
from __future__ import annotations

import hashlib
import io
import os
import sys
import tempfile
import unittest
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from external_sheet.icons import build_index, write_icons  # noqa: E402
from external_sheet.store import Paths, read_raw  # noqa: E402
from external_sheet.sync import Bundle  # noqa: E402


class Index(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        paths = Paths()
        raw = read_raw(paths)
        if not raw:
            raise unittest.SkipTest("no raw layer committed")
        bundle = Bundle.load(paths)
        cls.idx = build_index(raw["workbook"], bundle.aliases(), bundle.layout_cfg)

    def test_every_kind_is_found(self):
        for kind, least in (("teams", 20), ("heroes", 40), ("maps", 20), ("modes", 4), ("roles", 3)):
            self.assertGreaterEqual(len(self.idx[kind]), least, kind)

    def test_one_picture_names_one_thing(self):
        seen = {}
        for kind, table in self.idx.items():
            for cid, h in table.items():
                self.assertNotIn(h, seen, f"{kind}:{cid} shares a picture with {seen.get(h)}")
                seen[h] = f"{kind}:{cid}"

    def test_role_icons_are_not_heroes(self):
        roles = set(self.idx["roles"].values())
        self.assertFalse(roles & set(self.idx["heroes"].values()))


class TeamRegions(unittest.TestCase):
    """Where a team is from, as the sheet's team index tabs file it."""

    def test_index_tabs_place_teams(self):
        from external_sheet.team_regions import team_regions
        paths = Paths()
        raw = read_raw(paths)
        if not raw:
            raise unittest.SkipTest("no raw layer committed")
        tr = team_regions(raw["workbook"], Bundle.load(paths).aliases())
        self.assertGreater(len(tr), 40)
        self.assertTrue(set(tr.values()) <= {"na", "emea", "korea", "japan", "china", "pacific"})
        self.assertEqual(tr.get("team-liquid"), "na")
        self.assertEqual(tr.get("team-peps"), "emea")


class Write(unittest.TestCase):
    def test_writes_only_indexed_pictures_and_the_index(self):
        try:
            import cv2
            import numpy as np
        except ImportError:
            raise unittest.SkipTest("opencv not installed")
        img = np.zeros((400, 300, 4), np.uint8)
        img[..., 1] = 200
        img[:200, :, 3] = 255
        png = cv2.imencode(".png", img)[1].tobytes()
        h = hashlib.sha1(png).hexdigest()[:10]
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("xl/media/image1.png", png)
            z.writestr("xl/media/image2.png", b"not used")
        with tempfile.TemporaryDirectory() as d:
            os.makedirs(os.path.join(d, "img", "teams"))
            stale = os.path.join(d, "img", "teams", "gone.webp")
            open(stale, "wb").write(b"x")
            counts = write_icons(buf.getvalue(), {"teams": {"t1": h}, "heroes": {"ana": "0000000000"}},
                                 os.path.join(d, "img"), os.path.join(d, "x.js"), rel_root=d)
            self.assertEqual(counts["teams"], 1)
            self.assertEqual(counts["missing"], 1)
            self.assertFalse(os.path.exists(stale))
            out = cv2.imread(os.path.join(d, "img", "teams", "t1.webp"), cv2.IMREAD_UNCHANGED)
            self.assertEqual(max(out.shape[:2]), 160)
            self.assertEqual(out.shape[2], 4)
            self.assertIn('"t1":"img/teams/t1.webp"', open(os.path.join(d, "x.js"), encoding="utf-8").read())


if __name__ == "__main__":
    unittest.main(verbosity=2)
