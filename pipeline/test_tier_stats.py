#!/usr/bin/env python3
"""
test_tier_stats.py — the Tiers page (tiers.html): its input export and its maths.

Python side (pipeline/external_sheet/tiers.py):
  * a series' estimated date comes from config/external/sheet_schedule.json:
    Week N | Day D -> weeks[N] + (D-1) days; LAN days by `days`; a missing
    week is extrapolated 7 days on and marked 'estimate';
  * a player's listed heroes are weighted by list order and sum to 1;
  * a disputed winner never reaches the export;
  * the committed sheet_tiers.v1.js is exactly what the committed inputs
    produce (same gate as `sheet_sync.py check`).

Browser side (assets/js/app/tierstats.js, run in Node):
  * bracket and event weights read the config as documented;
  * Elo: the stronger record ends higher; an upset win is worth more than
    a favourite's win; a map after the as-of date changes nothing;
  * ratings do not depend on the region filter;
  * small samples are pulled toward 50%; low-sample heroes get no tier;
  * the real dataset computes without error and tiers every role.

Skips the Node half (saying so) when `node` is not installed.
Run: python3 pipeline/test_tier_stats.py
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

from external_sheet import tiers as TI  # noqa: E402

NODE = shutil.which("node")
MODULE = os.path.join(ROOT, "assets", "js", "app", "tierstats.js")
EXPORT = os.path.join(ROOT, "assets", "data", "sheet_tiers.v1.js")

SCHEDULE = {"dayStep": 1, "stages": {
    "korea/stage-1": {"weeks": {"1": "2026-03-20", "2": "2026-03-27"}, "confidence": "window"},
    "international/champions-clash": {"days": {"1": "2026-05-22", "2": "2026-05-23"}, "confidence": "window"},
    "pre-season/pre-season": {"weeks": {"1": "2026-02-13"}, "confidence": "estimate"},
}}


def run_node(script: str, payload: dict) -> dict:
    out = subprocess.run([NODE, "-e", script, MODULE], input=json.dumps(payload), capture_output=True,
                         text=True, encoding="utf-8", timeout=120)
    if out.returncode != 0:
        raise AssertionError(out.stderr)
    return json.loads(out.stdout)


class ScheduleDates(unittest.TestCase):
    def test_week_and_day(self):
        m = {"region": "korea", "stageKey": "stage-1", "week": 2, "day": 3}
        self.assertEqual(TI.estimate_date(m, SCHEDULE), ("2026-03-29", "window"))

    def test_lan_days(self):
        m = {"region": "international", "stageKey": "champions-clash", "week": None, "day": 2}
        self.assertEqual(TI.estimate_date(m, SCHEDULE), ("2026-05-23", "window"))

    def test_missing_week_is_extrapolated_and_marked(self):
        m = {"region": "korea", "stageKey": "stage-1", "week": 4, "day": 1}
        self.assertEqual(TI.estimate_date(m, SCHEDULE), ("2026-04-10", "estimate"))

    def test_pre_season_has_no_region(self):
        m = {"region": None, "stageKey": "pre-season", "week": 1, "day": 2}
        self.assertEqual(TI.estimate_date(m, SCHEDULE), ("2026-02-14", "estimate"))

    def test_unknown_stage_has_no_date(self):
        m = {"region": "mars", "stageKey": "stage-9", "week": 1, "day": 1}
        self.assertEqual(TI.estimate_date(m, SCHEDULE), (None, None))


class ListOrder(unittest.TestCase):
    W = {"1": [1.0], "2": [0.7, 0.3], "3": [0.6, 0.25, 0.15]}

    def test_order_weights_sum_to_one_per_player(self):
        players = [{"heroes": [{"hero": "kiriko", "n": 1}, {"hero": "juno", "n": 2}]},
                   {"heroes": [{"hero": "tracer", "n": 1}]},
                   {"heroes": [{"hero": "ana", "n": 3}, {"hero": "bap", "n": 1}, {"hero": "lucio", "n": 2}]}]
        got = dict(TI.side_shares(players, self.W))
        self.assertAlmostEqual(sum(got.values()), 3.0, places=6)
        self.assertEqual(got["kiriko"], 0.7)
        self.assertEqual(got["juno"], 0.3)
        self.assertEqual(got["bap"], 0.6)
        self.assertEqual(got["ana"], 0.15)

    def test_unresolved_heroes_are_skipped(self):
        got = TI.side_shares([{"heroes": [{"hero": None, "n": 1}]}], self.W)
        self.assertEqual(got, [])


class Export(unittest.TestCase):
    def test_disputed_winner_is_dropped(self):
        payload = {"matches": [{"id": "m1", "region": "korea", "stageKey": "stage-1", "week": 1, "day": 1,
                                "teamA": "a", "teamB": "b", "format": "Round Robin [Bo5]"}],
                   "maps": [{"id": "x1", "matchId": "m1", "map": "busan", "winnerSide": "a", "order": 1},
                            {"id": "x2", "matchId": "m1", "map": "nepal", "winnerSide": "b", "order": 2}],
                   "reconciliation": {"records": [{"externalMapId": "x1",
                                                   "fields": {"winner": {"agree": False}}}]},
                   "teams": {"a": {"name": "A"}, "b": {"name": "B"}}}
        doc = TI.build_tiers(payload, {}, SCHEDULE, {})
        w = {m["id"]: m["w"] for m in doc["maps"]}
        self.assertIsNone(w["x1"])
        self.assertEqual(w["x2"], "b")
        self.assertEqual(doc["counts"]["disputedWinners"], 1)
        self.assertEqual(doc["matches"][0]["f"], "Round Robin")
        self.assertEqual(doc["teams"]["a"], ["A", "korea"])

    def test_committed_export_is_current(self):
        from external_sheet import sync as S
        from external_sheet.store import Paths
        paths = Paths()
        fresh = S.rebuild(paths, write=False)
        expected = S.export_files(paths, fresh["payload"], fresh["details"])[paths.export_tiers]
        with open(EXPORT, encoding="utf-8") as f:
            self.assertEqual(f.read(), expected,
                             "sheet_tiers.v1.js is stale — run: python3 pipeline/sheet_sync.py rebuild")


WEIGHTS = {"eventWeight": {"stage-1": 1.0, "champions-clash": 1.4}, "bracketWeight": [
    ["grand final", 1.5], ["semifinal", 1.25], ["round robin", 1.0]], "bracketDefault": 1.0,
    "groupPrefixFactor": 0.9, "regionTier": {"korea": 1600, "na": 1500, "default": 1450},
    "elo": {"k": 32, "scale": 400}, "standings": {"blend": 0.25, "points": 300, "priorMaps": 6},
    "shrink": 6, "pick": {"weight": 0.5}, "win": {"weight": 0.5, "span": 0.1}, "minPicks": 1.5,
    "minPickShare": 0, "compMinMaps": 2,
    "tiers": [{"id": "S", "min": 72}, {"id": "A", "min": 58}, {"id": "B", "min": 44}, {"id": "C", "min": 30},
              {"id": "D", "min": -1000}]}


def synthetic() -> dict:
    """Strong (korea) beats mid five times; weak (na) then upsets strong once
    at Champions Clash; one more map after the as-of date we test."""
    matches, maps = [], []
    side = lambda heroes, bn=(): {"h": [[h, 1] for h in heroes], "c": heroes, "bn": list(bn)}  # noqa: E731
    comp_a = ["winston", "tracer", "sojourn", "kiriko", "lucio"]
    comp_b = ["dva", "cass", "sym", "ana", "bap"]
    for i in range(5):
        matches.append({"id": f"m{i}", "d": f"2026-03-{20 + i}", "r": "korea", "s": "stage-1", "ev": "stage-1",
                        "f": "Round Robin", "a": "strong", "b": "mid"})
        maps.append({"m": i, "id": f"x{i}", "map": "busan", "mode": "Control", "o": 1, "w": "a",
                     "a": side(comp_a, ["ana"]), "b": side(comp_b, ["winston"])})
    matches.append({"id": "m5", "d": "2026-05-24", "r": "international", "s": "champions-clash",
                    "ev": "champions-clash", "f": "Grand Finals", "a": "weak", "b": "strong"})
    maps.append({"m": 5, "id": "x5", "map": "busan", "mode": "Control", "o": 1, "w": "a",
                 "a": side(["mauga", "pharah", "echo", "mercy", "juno"], ["kiriko"]), "b": side(comp_a, ["sym"])})
    matches.append({"id": "m6", "d": "2026-06-10", "r": "korea", "s": "stage-2", "ev": "stage-1",
                    "f": "Round Robin", "a": "mid", "b": "strong"})
    maps.append({"m": 6, "id": "x6", "map": "busan", "mode": "Control", "o": 1, "w": "a",
                 "a": side(comp_b), "b": side(comp_a)})
    return {"weights": WEIGHTS, "dates": {"min": "2026-03-20", "max": "2026-06-10"},
            "teams": {"strong": ["Strong", "korea"], "mid": ["Mid", "korea"], "weak": ["Weak", "na"]},
            "matches": matches, "maps": maps}


ROLES = {"winston": "Tank", "dva": "Tank", "mauga": "Tank", "tracer": "Damage", "sojourn": "Damage",
         "cass": "Damage", "sym": "Damage", "pharah": "Damage", "echo": "Damage", "kiriko": "Support",
         "lucio": "Support", "ana": "Support", "bap": "Support", "mercy": "Support", "juno": "Support"}

DRIVER = r"""
const S = require(process.argv[1]);
let buf = ""; process.stdin.on("data", (d) => buf += d); process.stdin.on("end", () => {
  const { T, roles } = JSON.parse(buf);
  const out = {};
  const W = T.weights;
  out.bw = ["Grand Finals", "Group A Upper Semifinals", "Round Robin", "Something else"].map((f) => S.bracketWeight(f, W));
  const atCC = S.compute(T, roles, { asOf: "2026-05-24" });
  const rk = (r) => Object.fromEntries(r.power.map((x) => [x.team, x.power]));
  out.powerCC = rk(atCC);
  out.per = Object.fromEntries(Array.from(atCC.per.entries()).map(([k, v]) => [k, v]));
  const beforeUpset = S.compute(T, roles, { asOf: "2026-05-23" });
  out.powerBefore = rk(beforeUpset);
  out.powerKoreaFilter = rk(S.compute(T, roles, { asOf: "2026-05-24", region: "korea" }));
  const heroes = Object.fromEntries(atCC.heroTiers("busan").map((h) => [h.id, h]));
  out.heroes = Object.fromEntries(Object.entries(heroes).map(([k, h]) => [k, { adj: h.adjWin, raw: h.rawWin,
    value: h.value, tier: h.tier, low: h.lowSample, picks: h.picks }]));
  out.mapsCC = atCC.bucket("*").maps;
  out.win60 = S.compute(T, roles, { asOf: "2026-06-10", days: 10 }).bucket("*").maps;
  const bp = atCC.banProfile("*");
  out.bans = { maps: bp.maps, total: bp.total, rows: Object.fromEntries(bp.rows.map((r) => [r.id, { rate: r.rate, n: r.n,
    afterWin: r.afterWin, role: r.role }])), supportTop: bp.byRole.Support.top[0].id, pairs: bp.pairs };
  out.highlights = atCC.highlights(3).map((w) => ({ mapId: w.mapId, team: w.team, e: w.e, heroes: w.heroes }));
  const comp = atCC.compTiers("busan").find((c) => c.id === "kiriko+lucio+sojourn+tracer+winston");
  out.comp = { apps: comp.apps, wins: comp.wins, losses: comp.losses, last: comp.last };
  const rc = S.recent(T, roles, { windows: [10], minMaps: 1 });
  out.recent = { days: rc.days, maps: rc.result.bucket("*").maps, prev: rc.prev.bucket("*").maps };
  const ri = S.recent(T, roles, { windows: [10], minMaps: 1, region: "international" });
  out.recentIntl = { days: ri.days, asOf: ri.result.asOf, maps: ri.result.bucket("*").maps };
  const ids = (r) => { const seen = []; T.maps.forEach((mp) => { if (S.inScope(T.matches[mp.m], { asOf: r.asOf, region: r.region, teams: T.teams })) seen.push(mp.id); }); return seen; };
  out.regionMaps = { korea: ids({ asOf: "2026-06-10", region: "korea" }), na: ids({ asOf: "2026-06-10", region: "na" }),
    intl: ids({ asOf: "2026-06-10", region: "international" }), emea: ids({ asOf: "2026-06-10", region: "emea" }) };
  out.koreaMaps = S.compute(T, roles, { asOf: "2026-06-10", region: "korea" }).bucket("*").maps;
  out.recentNa = S.recent(T, roles, { windows: [10], minMaps: 1, region: "na" }).result.asOf;
  const na = S.compute(T, roles, { asOf: "2026-05-24", region: "na" });
  out.naSide = { heroes: na.heroTiers("busan").map((h) => h.id).sort(), teamMaps: na.bucket("*").teamMaps,
    comps: na.compTiers("busan").map((c) => c.id) };
  console.log(JSON.stringify(out));
});
"""

REAL = r"""
const S = require(process.argv[1]);
let buf = ""; process.stdin.on("data", (d) => buf += d); process.stdin.on("end", () => {
  const { exportPath, roles } = JSON.parse(buf);
  global.window = {};
  require(exportPath);
  const T = window.OWCS_SHEET_TIERS;
  const r = S.compute(T, roles, { days: 60 });
  const tiers = r.heroTiers("*");
  const roleSet = [...new Set(tiers.filter((h) => h.tier).map((h) => h.role))].sort();
  console.log(JSON.stringify({ n: r.bucket("*").maps, roles: roleSet, teams: r.power.length,
    maps: r.maps.length, comps: r.compTiers("*").filter((c) => c.tier).length,
    finite: tiers.every((h) => isFinite(h.adjWin) && isFinite(h.score)) }));
});
"""


@unittest.skipUnless(NODE, "node is not installed")
class Maths(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = run_node(DRIVER, {"T": synthetic(), "roles": ROLES})

    def test_bracket_weights(self):
        self.assertEqual(self.out["bw"][0], 1.5)
        self.assertAlmostEqual(self.out["bw"][1], 1.25 * 0.9)
        self.assertEqual(self.out["bw"][2:], [1.0, 1.0])

    def test_winner_rises(self):
        p = self.out["powerBefore"]
        self.assertGreater(p["strong"], p["mid"])

    def test_upset_is_worth_more(self):
        favourite = self.out["per"]["x0"]["ea"]           # strong vs mid, first meeting: equal seeds
        upset = self.out["per"]["x5"]                       # weak (na) vs strong (korea) at a LAN final
        self.assertAlmostEqual(favourite, 0.5, places=6)
        self.assertLess(upset["ea"], 0.3)
        self.assertAlmostEqual(upset["imp"], 1.4 * 1.5)
        before, after = self.out["powerBefore"], self.out["powerCC"]
        self.assertGreater(after["weak"] - 1500, 30)
        self.assertLess(after["strong"], before["strong"])

    def test_as_of_excludes_later_maps(self):
        self.assertEqual(self.out["mapsCC"], 6)
        self.assertNotIn("x6", self.out["per"])
        self.assertEqual(self.out["win60"], 1)

    def test_a_region_includes_the_cross_region_games_its_teams_played(self):
        r = self.out["regionMaps"]
        # Korea: its league maps plus the Champions Clash final its team played.
        self.assertEqual(r["korea"], ["x0", "x1", "x2", "x3", "x4", "x5", "x6"])
        # NA has no league maps here, only weak's Champions Clash final.
        self.assertEqual(r["na"], ["x5"])
        self.assertEqual(r["intl"], ["x5"])
        self.assertEqual(r["emea"], [])
        self.assertEqual(self.out["koreaMaps"], 7)
        # A region's "recent" counts back from its newest game, cross-region ones included.
        self.assertEqual(self.out["recentNa"], "2026-05-24")

    def test_a_region_counts_only_its_own_teams_line_ups(self):
        # NA at Champions Clash: weak (NA) played strong (Korea). Only the NA
        # side's heroes and comp count toward NA; the venue does not matter.
        na = self.out["naSide"]
        self.assertEqual(na["teamMaps"], 1)
        self.assertEqual(na["heroes"], ["echo", "juno", "mauga", "mercy", "pharah"])
        self.assertEqual(na["comps"], ["echo+juno+mauga+mercy+pharah"])

    def test_ratings_ignore_region_filter(self):
        self.assertEqual(self.out["powerCC"], self.out["powerKoreaFilter"])

    def test_upset_heroes_carry_value_and_shrink(self):
        h = self.out["heroes"]
        self.assertEqual(h["pharah"]["raw"], 1.0)
        self.assertGreater(h["pharah"]["value"], 1.0)        # one map, worth > 1 win vs expected
        self.assertLess(h["pharah"]["adj"], 0.75)            # …but one map is pulled toward 50%
        self.assertGreater(h["pharah"]["adj"], 0.5)
        self.assertLess(h["winston"]["raw"], 1.0)            # lost the final
        self.assertTrue(h["pharah"]["low"])                  # one listing < minPicks 1.5
        self.assertIsNone(h["pharah"]["tier"])
        self.assertIsNotNone(h["winston"]["tier"])

    def test_ban_profile(self):
        b = self.out["bans"]
        self.assertEqual(b["maps"], 6)
        self.assertEqual(b["total"], 12)
        self.assertAlmostEqual(b["rows"]["ana"]["rate"], 5 / 6)
        self.assertEqual(b["rows"]["ana"]["afterWin"], 1.0)        # strong banned it and won all five
        self.assertEqual(b["rows"]["sym"]["afterWin"], 0.0)        # strong banned it in the lost final
        self.assertEqual(b["supportTop"], "ana")
        self.assertEqual(b["pairs"][0], {"heroes": ["ana", "winston"], "n": 5, "rate": 5 / 6})

    def test_upset_is_the_top_highlight(self):
        top = self.out["highlights"][0]
        self.assertEqual((top["mapId"], top["team"]), ("x5", "weak"))
        self.assertLess(top["e"], 0.3)
        self.assertEqual(top["heroes"], ["mauga", "pharah", "echo", "mercy", "juno"])

    def test_comp_record(self):
        self.assertEqual(self.out["comp"], {"apps": 6, "wins": 5, "losses": 1, "last": "2026-05-24"})

    def test_recent_window(self):
        self.assertEqual(self.out["recent"], {"days": 10, "maps": 1, "prev": 1})
        self.assertEqual(self.out["recentIntl"], {"days": 10, "asOf": "2026-05-24", "maps": 1})

    def test_real_dataset(self):
        roles = {}
        with open(os.path.join(ROOT, "assets", "data", "public_data.v1.js"), encoding="utf-8") as f:
            src = f.read()
        for hero in json.loads(src[src.index("{"):src.rindex("}") + 1]).get("heroes") or []:
            roles[hero["id"]] = hero["role"]
        got = run_node(REAL, {"exportPath": EXPORT, "roles": roles})
        self.assertGreater(got["n"], 100)
        self.assertEqual(got["roles"], ["Damage", "Support", "Tank"])
        self.assertGreater(got["teams"], 20)
        self.assertTrue(got["finite"])


STANDING = r"""
const S = require(process.argv[1]);
const W = { order: { pickWeight: 0.8 } };
/* Same tier. "pop" is picked five times as often; "hot" wins far more. */
const rows = [
  { id: "hot", tier: "S", pickShare: 0.10, winPart: 1.0, score: 90 },
  { id: "pop", tier: "S", pickShare: 0.50, winPart: 0.6, score: 80 },
  { id: "mid", tier: "S", pickShare: 0.30, winPart: 0.8, score: 85 },
  { id: "lowA", tier: "A", pickShare: 0.60, winPart: 0.5, score: 60 },
  { id: "rare", tier: null, lowSample: true, pickShare: 0.01, winPart: 1.0, score: 95 },
];
S.standing(rows, W);
process.stdout.write(JSON.stringify(rows.slice().sort(S.byStanding).map((r) => r.id)));
"""

PICK_FLOOR = r"""
const S = require(process.argv[1]);
const W = { pick: { weight: 0.5, floor: 0.70 }, win: { weight: 0.5, span: 0.10 },
  tiers: [{ id: "S", min: 72 }, { id: "A", min: 58 }, { id: "B", min: 44 }, { id: "C", min: 30 }, { id: "D", min: -1000 }] };
/* "staple" is the most-picked hero but loses; "hot" is rarer and wins big. */
const rows = [
  { id: "staple", picks: 12, pickShare: 0.37, adjWin: 0.37 },
  { id: "hot", picks: 4, pickShare: 0.13, adjWin: 0.61 },
  { id: "rare", picks: 2, pickShare: 0.06, adjWin: 0.40 },
];
S.grade(rows, W, 1.5);
process.stdout.write(JSON.stringify(Object.fromEntries(rows.map((r) => [r.id, [r.tier, Math.round(r.score)]]))));
"""


@unittest.skipUnless(NODE, "node is not installed")
class PickFloor(unittest.TestCase):
    """Teams pick what is good: a big pick rate alone reaches the top of A
    (owner, 2026-12-05). Winning above that is what makes S."""

    def test_most_picked_hero_reaches_a_on_a_losing_record(self):
        g = run_node(PICK_FLOOR, {})
        self.assertEqual(g["staple"], ["A", 70])
        self.assertEqual(g["hot"][0], "S")
        self.assertIn(g["rare"][0], ("C", "D"))


TOP_PICK = r"""
const S = require(process.argv[1]);
const W = { pick: { weight: 0.5, floor: 0.70 }, win: { weight: 0.5, span: 0.10 }, order: { pickWeight: 0.8 },
  tiers: [{ id: "S", min: 72 }, { id: "A", min: 58 }, { id: "B", min: 44 }, { id: "C", min: 30 }, { id: "D", min: -1000 }] };
/* One role: "staple" is the most-picked and loses (A on its score); "hot"
   wins big on a fair pick rate (S on its score). */
const rows = [
  { id: "staple", picks: 12, pickShare: 0.37, adjWin: 0.37 },
  { id: "hot", picks: 8, pickShare: 0.30, adjWin: 0.64 },
  { id: "rare", picks: 2, pickShare: 0.06, adjWin: 0.40 },
];
S.grade(rows, W, 1.5, { topPickS: true });
S.standing(rows, W);
const plain = rows.map((r) => Object.assign({}, r, { topPick: false }));
S.grade(plain, W, 1.5);
process.stdout.write(JSON.stringify({
  tiers: Object.fromEntries(rows.map((r) => [r.id, r.tier])),
  order: rows.slice().sort(S.byStanding).map((r) => r.id),
  plain: Object.fromEntries(plain.map((r) => [r.id, r.tier])),
}));
"""


REAL_TOP_PICK = r"""
const S = require(process.argv[1]);
let buf = ""; process.stdin.on("data", (d) => buf += d); process.stdin.on("end", () => {
  const { exportPath, roles } = JSON.parse(buf);
  global.window = {};
  require(exportPath);
  const T = window.OWCS_SHEET_TIERS;
  const out = {};
  [1, 7, 30].forEach((days) => {
    const rows = S.compute(T, roles, { days: days }).heroTiers("*");
    ["Tank", "Damage", "Support"].forEach((role) => {
      const mine = rows.filter((r) => r.role === role && !r.lowSample);
      const top = mine.slice().sort((a, b) => b.pickShare - a.pickShare || b.score - a.score)[0];
      const first = mine.slice().sort(S.byStanding)[0];
      out[days + "d " + role] = [top.id, first.id, first.tier];
    });
  });
  console.log(JSON.stringify(out));
});
"""


@unittest.skipUnless(NODE, "node is not installed")
class TopPickIsS(unittest.TestCase):
    """Each role's most-picked hero is S and that role's S #1 (owner,
    2026-12-06). The rest of the formula is unchanged."""

    def test_most_picked_hero_is_s_and_first(self):
        g = run_node(TOP_PICK, {})
        self.assertEqual(g["plain"]["staple"], "A")
        self.assertEqual(g["tiers"]["staple"], "S")
        self.assertEqual(g["tiers"]["hot"], "S")
        self.assertEqual(g["order"][:2], ["staple", "hot"])
        self.assertEqual(g["tiers"]["rare"], g["plain"]["rare"])

    def test_real_data_every_role_leads_s_with_its_top_pick(self):
        roles = {}
        with open(os.path.join(ROOT, "assets", "data", "public_data.v1.js"), encoding="utf-8") as f:
            src = f.read()
        for hero in json.loads(src[src.index("{"):src.rindex("}") + 1]).get("heroes") or []:
            roles[hero["id"]] = hero["role"]
        out = run_node(REAL_TOP_PICK, {"exportPath": EXPORT, "roles": roles})
        self.assertEqual(len(out), 9)
        for key, (top, first, tier) in out.items():
            self.assertEqual(first, top, key)
            self.assertEqual(tier, "S", key)


@unittest.skipUnless(NODE, "node is not installed")
class Standing(unittest.TestCase):
    """Inside a tier, pick rate leads (owner's call, 2026-12-05)."""

    def test_pick_rate_orders_a_tier_and_tiers_stay_in_order(self):
        self.assertEqual(run_node(STANDING, {}), ["pop", "mid", "hot", "lowA", "rare"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
