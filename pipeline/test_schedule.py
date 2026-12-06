#!/usr/bin/env python3
"""
test_schedule.py — the season schedule behind the Matches page.

  * round names: every format the sheet writes lands in the right phase,
    bracket side and round;
  * the real export: every played series is in it once; the scheduled
    cards are there as slots (Korea's Stage 3 playoffs on Nov 6-8, China's
    on Nov 7-8); every phase id and match id resolves; brackets are drawn
    so a winner sits beside the series they advanced to; standings add up;
    nothing upcoming carries a time no source gave;
  * Liquipedia: the Match2 parser reads opponents, scores (also from map
    winners), time zones, round headers and streams from a saved page, and
    the merge fills a TBD slot with its teams and start time without
    touching a played result;
  * the committed export is exactly what the committed inputs build.

Run: python3 pipeline/test_schedule.py
"""
from __future__ import annotations

import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import schedule_build as SB          # noqa: E402
import liquipedia_schedule as LQ     # noqa: E402

FAILS = 0
WARNS: list[str] = []

# A DATA RUN is a workflow that has just imported new data (sheet-sync.yml,
# liquipedia.yml set OWCS_DATA_RUN=1). There the code is the code CI already
# passed; the only thing that changed is the season. So a check that pins
# what the live season looked like when it was written (`fact`, and the join
# tests, which use the live import as their fixture) must not be able to
# stop an import: twice it did, for days (Korea's playoffs being played on
# Nov 6, Asia Stage 3 getting its days on Nov 11). In a data run those
# print WARN, are listed for the alert, and the run stays green. The
# integrity checks (`check`: ids unique, every series present once,
# standings add up, the export reproduces) still fail everywhere. Outside a
# data run (CI, a developer) everything fails as before.
DATA_RUN = os.environ.get("OWCS_DATA_RUN") == "1"
_SOFT = False


def check(name: str, ok: bool, soft: bool = False) -> None:
    global FAILS
    if not ok and DATA_RUN and (soft or _SOFT):
        print(f"  WARN  {name}")
        WARNS.append(name)
        return
    print(f"  {'PASS' if ok else 'FAIL'}  {name}")
    if not ok:
        FAILS += 1


def fact(name: str, ok: bool) -> None:
    """A check on what a named live event looks like right now."""
    check(name, ok, soft=True)


def season_dependent(test) -> None:
    """Run a test whose fixture is the live import: soft in a data run,
    including when the live data makes it raise instead of fail."""
    global _SOFT, FAILS
    _SOFT = True
    try:
        test()
    except Exception as e:                      # noqa: BLE001
        if not DATA_RUN:
            raise
        print(f"  WARN  {test.__name__} could not run on this import: {type(e).__name__}: {e}")
        WARNS.append(f"{test.__name__} could not run on this import ({type(e).__name__})")
    finally:
        _SOFT = False


def test_classify() -> None:
    print("round names:")
    cases = {
        "Round Robin [Bo5]": ("regular", "league", None, "Round robin", 5),
        "Swiss Stage (Round 3) [Bo5]": ("swiss", "league", None, "Swiss round 3", 5),
        "Group Stage [Bo3]": ("groups", "league", None, "Group stage", 3),
        "Seeding Decider [Bo5]": ("seeding", "list", None, "Seeding decider", 5),
        "Last Chance Qualifier [Bo5]": ("lcq", "list", None, "Last Chance Qualifier", 5),
        "Quarterfinal [Bo7]": ("playoffs", "bracket", "main", "Quarterfinals", 7),
        "Playoff Semifinals [Bo5]": ("playoffs", "bracket", "main", "Semifinals", 5),
        "Upper Finals [Bo5]": ("playoffs", "bracket", "upper", "Upper Final", 5),
        "Lower Round 1 [Bo3]": ("playoffs", "bracket", "lower", "Lower Round 1", 3),
        "Group B Upper Quarterfinals [Bo3]": ("group-b", "bracket", "upper", "Upper Quarterfinals", 3),
        "Third Place Match [Bo7]": ("playoffs", "bracket", "third", "Third place", 7),
        "Grand Finals [Bo7]": ("playoffs", "bracket", "final", "Grand Final", 7),
        "Upper Bracket Semifinals": ("playoffs", "bracket", "upper", "Upper Semifinals", None),
    }
    for fmt, want in cases.items():
        c = SB.classify(fmt)
        got = (c["phase"], c["kind"], c["side"], c["round"], c["bestOf"])
        check(f"{fmt!r} -> {want[:4]}", got == want)


def load_export() -> dict:
    return SB.read_js_object(SB.OUT)


def test_export() -> None:
    print("the committed export:")
    doc = load_export()
    check("the export exists and parses", bool(doc and doc.get("events") and doc.get("matches")))
    if not doc:
        return
    series = SB.read_js_object(SB.SERIES_JS)["series"]
    ids = [m["id"] for m in doc["matches"]]
    check("match ids are unique", len(ids) == len(set(ids)))
    played = {s["id"] for s in series}
    check(f"every played series is in the schedule once ({len(played)})",
          played <= set(ids) and sum(1 for i in ids if i in played) == len(played))
    byid = {m["id"]: m for m in doc["matches"]}
    ev = {e["id"]: e for e in doc["events"]}
    check("every match belongs to a listed event", all(m["event"] in ev for m in doc["matches"]))
    refs = [mid for e in doc["events"] for p in e["phases"] for mid in p["matches"]]
    check("every phase lists only real matches, each once", all(r in byid for r in refs) and len(refs) == len(set(refs)))

    kr = [m for m in doc["matches"] if m["event"] == "korea/stage-3" and m["phase"] == "playoffs"]
    fact("Korea Stage 3 playoffs: six slots (2 QF, 2 SF, third place, final)", len(kr) == 6)
    fact("…on Nov 6, 7 and 8, from the published playoff days",
          sorted({m["date"] for m in kr}) == ["2026-11-06", "2026-11-07", "2026-11-08"]
          and all(m["dateFrom"] in ("published-day", "liquipedia", "liquipedia-day", "official") for m in kr))
    fact("…every one Bo7", all(m["bestOf"] == 7 for m in kr))
    cn = [m for m in doc["matches"] if m["event"] == "china/stage-3" and m["phase"] == "playoffs"]
    fact("China Stage 3 playoffs: a double-elimination bracket on Nov 7-8",
          len(cn) == 6 and {m["date"] for m in cn} == {"2026-11-07", "2026-11-08"}
          and next(p for p in ev["china/stage-3"]["phases"] if p["id"] == "playoffs")["bracket"]["type"] == "double")
    # Asia Stage 3's days are not in the config (window [null, null]). Its
    # slots may still be dated, but only by a source that gave the day
    # (Liquipedia, an official override), never by an estimate. This used
    # to demand date=None outright, which failed every import once the
    # stage began and Liquipedia published its days (Nov 11).
    fact("a stage with unpublished days gives its slots no guessed date",
          all(m["date"] is None or m["dateFrom"] in ("liquipedia", "liquipedia-day", "official")
              for m in doc["matches"] if m["event"] == "asia/stage-3" and m["state"] != "done"))
    fact("the World Finals are on the schedule with their window",
          ev.get("international/world-finals", {}).get("window") == ["2026-12-02", "2026-12-06"])
    check("nothing still to play carries a start time no source gave",
          all(not m.get("startsAt") or m.get("dateFrom") in ("liquipedia", "official")
              for m in doc["matches"]))
    check("an estimated date says it is one",
          all(m["dateFrom"] in (None, "estimate", "published-day", "liquipedia", "liquipedia-day", "official")
              for m in doc["matches"]))

    # An editor's "Copy of <tab>" working copy is not an event, and reading it
    # counted its series (and their maps) a second time.
    check("no event comes from a copied tab",
          not [e["name"] for e in doc["events"] if "copy of" in (e["name"] + " " + (e.get("tab") or "")).lower()])
    check("every event outside the pre-season has a region",
          all(e.get("region") for e in doc["events"] if e.get("stage") != "pre-season"))
    series_keys = [(s.get("stageRaw"), s.get("label"), s.get("teamA"), s.get("teamB")) for s in series]
    check("no played series was imported from a copied tab",
          not [k for k in series_keys if "copy of" in (k[0] or "").lower()])
    # A score the stated best-of cannot produce: the label is the typo.
    done = [m for m in doc["matches"] if m["state"] == "done" and m.get("bestOf") and m.get("scoreA") is not None]
    check("no side has more wins than its best-of allows (three China finals are labelled Bo5 and scored 4-x)",
          all(max(m["scoreA"], m["scoreB"]) <= m["bestOf"] // 2 + 1 for m in done))
    check("…and those finals keep the label as written beside the corrected best-of",
          all(m["bestOf"] == 7 and "Bo5" in (m.get("format") or "")
              for m in done if m["event"].startswith("china/") and m.get("round") == "Grand Final"))

    cc = ev["international/champions-clash"]
    b = cc["phases"][-1]["bracket"]
    fact("Champions Clash: double elimination with a final", b["type"] == "double" and len(b["final"]) == 1)
    fact("…its champion is the final's winner (Crazy Raccoon)", cc["champion"] == "cr")
    # The drawing order: each semifinal's winner is in the final, each
    # quarterfinal pair feeds the semifinal beside it.
    up = b["upper"]
    qf, sf = up[0]["matches"], up[1]["matches"]
    feeds = [byid[q]["winner"] for q in qf]
    sf_teams = [{byid[s]["teamA"], byid[s]["teamB"]} for s in sf]
    fact("…the bracket is drawn so quarterfinal winners sit beside their semifinal",
          feeds[0] in sf_teams[0] and feeds[1] in sf_teams[0] and feeds[2] in sf_teams[1] and feeds[3] in sf_teams[1])

    na = next(p for p in ev["na/stage-3"]["phases"] if p["id"] == "regular")
    st = na["standings"]
    games = [byid[i] for i in na["matches"]]
    check("standings: wins add up to series played", sum(r["w"] for r in st) == sum(1 for g in games if g["winner"]))
    check("standings: map difference sums to zero", sum(r["diff"] for r in st) == 0)
    check("standings: ordered by wins", all(st[i]["w"] >= st[i + 1]["w"] for i in range(len(st) - 1)))


SAMPLE = os.path.join(HERE, "fixtures", "liquipedia", "korea_stage3_playoffs.wiki")


def test_liquipedia_parser() -> None:
    print("Liquipedia's Match2 markup:")
    cfg = LQ.load_config()
    title = "Overwatch Champions Series/2026/Korea/Stage 3/Playoffs"
    check("a regional stage title maps to its event", LQ.event_for_title(title, cfg) == "korea/stage-3")
    check("Asia nests the same way", LQ.event_for_title("Overwatch Champions Series/2026/Asia/Stage 3", cfg)
          == "asia/stage-3")
    check("a qualifier is skipped", LQ.event_for_title(
        "Overwatch Champions Series/2026/NA/Stage 3/Open Qualifier", cfg) is None)
    check("the World Finals map by rule",
          LQ.event_for_title("Overwatch Champions Series/2026/World Finals", cfg) == "international/world-finals")
    with open(SAMPLE, encoding="utf-8") as f:
        found = LQ.parse_page(f.read(), title, "korea/stage-3", cfg["wiki"])
    check("every {{Match}} on the page is read (6)", len(found) == 6)
    a = found[0]
    check("opponents by position", (a["teamA"], a["teamB"]) == ("t1", "team falcons"))
    check("a KST time becomes +09:00", a["startsAt"] == "2026-11-06T18:00:00+09:00")
    check("the round header comes from the bracket", a["round"] == "Quarterfinals")
    check("streams become links", [s["url"] for s in a["streams"]] ==
          ["https://www.twitch.tv/ow_esports_kr", "https://www.youtube.com/@OverwatchEsportsKR"])
    b = found[1]
    check("template= names a team", b["teamA"] == "cheeseburger")
    check("a missing score is counted from the map winners", (b["scoreA"], b["scoreB"]) == (4, 1))
    check("finished=true is read", b["finished"] is True)
    check("an ISO date with a time parses", b["startsAt"] == "2026-11-06T21:30:00+09:00")
    check("the header carries to the rest of its round", found[1]["round"] == "Quarterfinals"
          and found[3]["round"] == "Semifinals")
    check("TBD opponents read as unknown", found[2]["teamB"] is None and found[4]["teamA"] is None
          and found[4]["teamB"] is None)
    check("a date with no time keeps the day and no time", found[3]["startsAt"] is None and found[3]["date"] == "2026-11-07")
    check("the third-place slot is named", found[5]["round"] == "Third Place Match")
    check("CST on a China page is China time", LQ.parse_date("2026-11-07 - 19:00 {{Abbr/CST}}", "china/stage-3")[0]
          == "2026-11-07T19:00:00+08:00")
    check("…and US Central elsewhere", LQ.parse_date("2026-11-07 - 19:00 {{Abbr/CST}}", "na/stage-3")[0]
          == "2026-11-07T19:00:00-06:00")
    check("CST at an international event held in China (the World Finals, Guangzhou) is China time",
          LQ.parse_date("December 2, 2026 - 13:30 {{Abbr/CST}}", "international/world-finals")[0]
          == "2026-12-02T13:30:00+08:00")
    check("…but not at one held elsewhere", LQ.parse_date(
          "2026-05-24 - 14:15 {{Abbr/CST}}", "international/champions-clash")[0] == "2026-05-24T14:15:00-06:00")
    check("a score that decides the best-of ends the series before Liquipedia ticks finished",
          SB.lp_decided({"scoreA": 2, "scoreB": 0, "finished": False}, 3)
          and not SB.lp_decided({"scoreA": 1, "scoreB": 1, "finished": False}, 3)
          and not SB.lp_decided({"scoreA": 2, "scoreB": 1, "finished": False}, 5)
          and not SB.lp_decided({"scoreA": 2, "scoreB": 0, "finished": False}, None)
          and SB.lp_decided({"scoreA": 1, "scoreB": 0, "finished": True}, None)
          and not SB.lp_decided({"scoreA": None, "scoreB": None, "finished": False}, 3))
    check("an unknown zone keeps the day only", LQ.parse_date("2026-11-07 - 19:00 {{Abbr/XYZ}}", None)
          == (None, "2026-11-07"))


KR_PLAYOFFS = "korea/stage-3"


class korea_playoffs_unplayed:
    """The join tests below feed Liquipedia's Korea Stage 3 playoff page
    (fixtures/liquipedia/) onto the sheet and expect the sheet's playoff
    slots to be empty TBD cards, as they were when the fixture was taken.
    Once the editors record those results, the real import no longer has
    empty slots and the tests would fail on every new import, blocking it.
    So, while a test runs, the sheet's Korea Stage 3 playoff cards read as
    unplayed and unnamed and their played series are dropped; everything
    else is the real committed import."""

    @staticmethod
    def _is_kr_playoff(tab, fmt) -> bool:
        return (SB.tab_event(tab or "")["key"] == KR_PLAYOFFS
                and SB.classify(fmt)["phase"] == "playoffs")

    def __enter__(self):
        self._read, self._cards = SB.read_js_object, SB.scheduled_cards
        read, cards, is_kr = self._read, self._cards, self._is_kr_playoff

        def read_js_object(path):
            doc = read(path)
            if path == SB.SERIES_JS and doc:
                doc = dict(doc, series=[s for s in doc.get("series") or []
                                        if not is_kr(s.get("stageRaw"), s.get("format"))])
            return doc

        def scheduled_cards(aliases):
            out = cards(aliases)
            for tab, rows in out.items():
                out[tab] = [dict(c, fullA=None, fullB=None, codeA=None, codeB=None, scoreA=None,
                                 scoreB=None, maps=0, forfeit=False, played=False)
                            if is_kr(tab, c.get("format")) else c for c in rows]
            return out

        SB.read_js_object, SB.scheduled_cards = read_js_object, scheduled_cards
        return self

    def __exit__(self, *exc):
        SB.read_js_object, SB.scheduled_cards = self._read, self._cards
        return False


class world_finals_grand_final_unset:
    """test_merge feeds a Liquipedia World Finals Grand Final and expects
    the sheet to have no card for that round yet, as when the test was
    written. Once the editors add the card, the rule under test (a round
    the sheet has no card for is kept from Liquipedia) has nothing to
    show. So, while the test runs, the sheet's World Finals Grand Final
    card is left out; everything else is the real committed import."""

    def __enter__(self):
        self._cards = SB.scheduled_cards
        cards = self._cards

        def scheduled_cards(aliases):
            out = cards(aliases)
            for tab, rows in out.items():
                if SB.tab_event(tab or "")["key"] == "international/world-finals":
                    out[tab] = [c for c in rows if SB.classify(c.get("format"))["round"] != "Grand Final"]
            return out

        SB.scheduled_cards = scheduled_cards
        return self

    def __exit__(self, *exc):
        SB.scheduled_cards = self._cards
        return False


def test_merge() -> None:
    print("joining Liquipedia onto the sheet:")
    cfg = LQ.load_config()
    with open(SAMPLE, encoding="utf-8") as f:
        found = LQ.parse_page(f.read(), "Overwatch Champions Series/2026/Korea/Stage 3/Playoffs",
                              "korea/stage-3", cfg["wiki"])
    real = SB.LIQUIPEDIA
    tmp = os.path.join(tempfile.gettempdir(), "owcs-test-liquipedia.json")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"fetchedAt": "2026-11-04T00:00:00+00:00", "pages": [{"title": "x"}],
                   "matches": found + [{"event": "international/world-finals", "round": "Grand Final",
                                        "teamA": "Crazy Raccoon", "teamB": "Twisted Minds",
                                        "startsAt": "2026-12-07T18:00:00+08:00", "date": "2026-12-07",
                                        "finished": False, "order": 1}]}, f)
    # The day after the sheet's last World Finals cards: a day with no empty
    # slot, so the series is not read as one of that day's TBD cards.
    SB.LIQUIPEDIA = tmp
    try:
        with korea_playoffs_unplayed(), world_finals_grand_final_unset():
            doc = SB.build()
    finally:
        SB.LIQUIPEDIA = real
        os.remove(tmp)
    kr = sorted([m for m in doc["matches"] if m["event"] == "korea/stage-3" and m["phase"] == "playoffs"],
                key=SB.order_key)
    qf = [m for m in kr if m["round"] == "Quarterfinals"]
    check("a TBD quarterfinal slot takes Liquipedia's teams",
          {qf[0]["teamA"], qf[0]["teamB"]} == {"t1", "falcons"})
    check("…and its start time, marked as Liquipedia's",
          qf[0]["startsAt"] == "2026-11-06T18:00:00+09:00" and qf[0]["dateFrom"] == "liquipedia")
    check("…and its streams", bool(qf[0].get("streams")))
    check("a finished Liquipedia series fills its slot's result",
          qf[1]["state"] == "done" and (qf[1]["scoreA"], qf[1]["scoreB"]) == (4, 1)
          and qf[1]["winner"] == qf[1]["teamA"])
    sf = [m for m in kr if m["round"] == "Semifinals"]
    check("a half-known semifinal gets its one known team", sf[0]["teamA"] == "zeta" and sf[0]["teamB"] is None)
    check("a day-only date is kept as a day", sf[1]["date"] == "2026-11-07" and not sf[1].get("startsAt"))
    wf = [m for m in doc["matches"] if m["event"] == "international/world-finals"]
    lp_wf = [m for m in wf if m["source"] == "liquipedia"]
    sheet_rounds = {m["round"] for m in wf if m["source"] == "sheet"}
    check("the World Finals takes Liquipedia's series for rounds the sheet has no card for yet",
          len(lp_wf) == 1 and lp_wf[0]["teamA"] == "cr" and lp_wf[0]["round"] == "Grand Final"
          and "Grand Final" not in sheet_rounds)
    check("…and keeps every card the sheet has for it, adding nothing else",
          len(wf) == len([m for m in wf if m["source"] == "sheet"]) + 1)
    played = {m["id"]: m for m in doc["matches"] if m["series"]}
    base = {m["id"]: m for m in load_export()["matches"] if m["series"]}
    check("no played sheet result changes", all((played[i]["scoreA"], played[i]["scoreB"], played[i]["winner"]) ==
                                               (base[i]["scoreA"], base[i]["scoreB"], base[i]["winner"])
                                               for i in base if i in played))
    check("the sources credit Liquipedia when it is used", any(s["id"] == "liquipedia" for s in doc["sources"]))


def test_merge_real_pages() -> None:
    """The shapes the first live fetch (2026-11-04) brought, which the join
    used to turn into ~500 phantom series: a stage page that also lists the
    regular season under date headers with no finished flag, and playoff
    matches whose header is {{Stage|Regional Playoffs}}."""
    print("joining a whole live stage page:")
    def lpm(ev, rnd, a, b, starts, order):
        return {"event": ev, "round": rnd, "teamA": a, "teamB": b, "startsAt": starts,
                "date": starts[:10], "finished": False, "order": order}
    rows = [
        lpm("korea/stage-3", "October 3rd", "Crazy Raccoon", "O2 Blast", "2026-10-03T18:35:00+09:00", 1),
        lpm("korea/stage-3", "October 2nd", "Team Falcons", "ZETA DIVISION", "2026-10-02T18:45:00+09:00", 2),
        lpm("korea/stage-3", "October 17th", "T1", None, "2026-11-06T15:00:00+09:00", 3),
        lpm("korea/stage-3", "Regional Playoffs", "Cheeseburger", "Team Falcons", "2026-11-06T17:00:00+09:00", 4),
        lpm("korea/stage-3", "Regional Playoffs", "ZETA DIVISION", None, "2026-11-07T15:00:00+09:00", 5),
        lpm("korea/stage-3", "Regional Playoffs", "Crazy Raccoon", None, "2026-11-07T17:00:00+09:00", 6),
        lpm("korea/stage-3", "Third Place Match", None, None, "2026-11-08T15:00:00+09:00", 7),
        lpm("korea/stage-3", "Regional Playoffs", None, None, "2026-11-08T17:00:00+09:00", 8),
        lpm("asia/stage-3", "Day 1", None, "VARREL", "2026-11-11T17:00:00+09:00", 9),
    ]
    real = SB.LIQUIPEDIA
    tmp = os.path.join(tempfile.gettempdir(), "owcs-test-liquipedia-live.json")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"fetchedAt": "2026-11-04T18:00:00+00:00", "pages": [{"title": "x"}], "matches": rows}, f)
    SB.LIQUIPEDIA = tmp
    try:
        with korea_playoffs_unplayed():
            doc = SB.build()
    finally:
        SB.LIQUIPEDIA = real
        os.remove(tmp)
    kr = sorted([m for m in doc["matches"] if m["event"] == "korea/stage-3" and m["phase"] == "playoffs"],
                key=SB.order_key)
    check("a date header is not a round, so October's series add nothing",
          len(kr) == 6 and all(m["id"].startswith("xs-") for m in kr))
    third = [m for m in kr if m["side"] == "third"]
    check("…and 'October 3rd' does not take the third-place slot",
          len(third) == 1 and third[0]["date"] == "2026-11-08")
    qf = [m for m in kr if m["round"] == "Quarterfinals"]
    check("a playoff match with no usable round fills the empty slot on its day",
          [m["startsAt"] for m in qf] == ["2026-11-06T15:00:00+09:00", "2026-11-06T17:00:00+09:00"])
    check("…in start order, with the teams Liquipedia knows",
          qf[0]["teamA"] == "t1" and qf[1]["teamA"] is not None)
    gf = [m for m in kr if m["side"] == "final"]
    check("the last match of the final day is the final", gf and gf[0]["startsAt"] == "2026-11-08T17:00:00+09:00")
    asia = [m for m in doc["matches"] if m["event"] == "asia/stage-3"]
    check("a stage the sheet covers gains no Liquipedia-only series",
          not any(m["id"].startswith("xl-") for m in asia + kr))
    lpm_meta = doc["meta"]["generatedFrom"]["liquipedia"]
    check("…and the run says how many it could not place", lpm_meta["unjoined"] >= 2 and lpm_meta["added"] == 0)


def test_played_dates() -> None:
    """The day a PLAYED sheet series was played comes from Liquipedia when
    the pair and the score agree (external_sheet/lp_dates.py)."""
    print("played series take Liquipedia's day:")
    from external_sheet.lp_dates import lp_played, series_dates
    check("a Bo5 at 2-1 is not played yet; 3-1 is", not lp_played({"scoreA": 2, "scoreB": 1, "bestOf": 5})
          and lp_played({"scoreA": 3, "scoreB": 1, "bestOf": 5}))
    check("no format: a winner with two maps counts, 0-0 and 1-0 do not",
          lp_played({"scoreA": 0, "scoreB": 3}) and not lp_played({"scoreA": 0, "scoreB": 0})
          and not lp_played({"scoreA": 1, "scoreB": 0}))
    lp = {"matches": [
        {"event": "china/stage-3", "teamA": "All Gamers", "teamB": "Solus Victorem", "scoreA": 3, "scoreB": 0,
         "startsAt": "2026-11-01T17:00:00+08:00"},
        {"event": "china/stage-3", "teamA": "Weibo Gaming", "teamB": "jdg", "scoreA": 3, "scoreB": 0,
         "startsAt": "2026-10-25T18:30:00+08:00"},
        {"event": "china/stage-3", "teamA": "Weibo Gaming", "teamB": "jdg", "scoreA": 3, "scoreB": 0,
         "startsAt": "2026-11-01T18:30:00+08:00"},
        {"event": "na/stage-3", "teamA": "Dallas Fuel", "teamB": "Team Liquid", "scoreA": 4, "scoreB": 0,
         "startsAt": "2026-11-01T18:00:00-05:00"},
        {"event": "na/stage-3", "teamA": "Team Liquid", "teamB": "SSG", "scoreA": 3, "scoreB": 1,
         "startsAt": "2026-10-31T18:00:00-05:00"},
    ]}
    codes = {"JDG": "jd-gaming", "SSG": "ssg"}
    series = [
        # the editors' copied label: 'Week 4 | Day 2' for a Nov 1 series
        {"id": "s1", "event": "china/stage-3", "teamA": "x-all-gamers", "teamB": "x-solus-victorem-crush",
         "scoreA": 3, "scoreB": 0, "order": (4, 2, 1)},
        {"id": "s2", "event": "china/stage-3", "teamA": "weibo-gaming", "teamB": "jd-gaming",
         "scoreA": 3, "scoreB": 0, "order": (4, 2, 2)},
        {"id": "s3", "event": "china/stage-3", "teamA": "jd-gaming", "teamB": "weibo-gaming",
         "scoreA": 0, "scoreB": 3, "order": (5, 2, 2)},
        {"id": "s4", "event": "na/stage-3", "teamA": "team-liquid", "teamB": "dallas-fuel",
         "scoreA": 0, "scoreB": 4, "order": (4, 3, 2)},
        # same pair, different score: not this series
        {"id": "s5", "event": "na/stage-3", "teamA": "team-liquid", "teamB": "ssg",
         "scoreA": 3, "scoreB": 0, "order": (4, 3, 1)},
    ]
    resolve = {"Dallas Fuel": "dallas-fuel", "Team Liquid": "team-liquid",
               "Weibo Gaming": "weibo-gaming", "All Gamers": "x-all-gamers"}
    got, used = series_dates(series, lp, lambda n: codes.get(n.upper()) or resolve.get(n))
    check("a name Liquipedia shortens ('Solus Victorem') still finds the event's team",
          got.get("s1", {}).get("date") == "2026-11-01")
    check("two series of one pair and score pair up in order, sides swapped or not",
          got.get("s2", {}).get("date") == "2026-10-25" and got.get("s3", {}).get("date") == "2026-11-01")
    check("the day is the local day of the start time", got.get("s4", {}).get("date") == "2026-11-01")
    check("a different score never lends its date", "s5" not in got and 4 not in used)
    open_lp = {"matches": [
        {"event": "pacific/stage-3", "teamA": "Gatos", "teamB": "Benxxn", "scoreA": None, "scoreB": None,
         "startsAt": "2026-11-05T18:00:00+07:00"},
        {"event": "pacific/stage-3", "teamA": "Gatos", "teamB": "Benxxn", "scoreA": None, "scoreB": None,
         "startsAt": "2026-11-12T18:00:00+07:00"}]}
    open_lp["matches"].append({"event": "pacific/stage-3", "teamA": "Seiji", "teamB": "Benxxn", "scoreA": 3,
                               "scoreB": 0, "startsAt": "2026-11-04T21:00:00+07:00"})
    pac = [{"id": "p0", "event": "pacific/stage-3", "teamA": "s", "teamB": "b", "scoreA": 3, "scoreB": 0,
            "order": (1, 1, 3)},
           {"id": "p1", "event": "pacific/stage-3", "teamA": "g", "teamB": "b", "scoreA": 3, "scoreB": 0,
            "order": (1, 2, 1)}]
    res = {"Gatos": "g", "Benxxn": "b", "Seiji": "s"}.get
    check("a result the sheet has before Liquipedia does takes the pair's first open slot",
          series_dates(pac, open_lp, res, "2026-11-05T18:55:00+00:00")[0].get("p1", {}).get("date") == "2026-11-05")
    check("…never one after the import, and none without an import time",
          "p1" not in series_dates(pac, open_lp, res, "2026-11-01T00:00:00+00:00")[0]
          and "p1" not in series_dates(pac, open_lp, res)[0])
    check("…nor without an earlier series of the stage already dated",
          series_dates(pac[1:], open_lp, res, "2026-11-05T18:55:00+00:00")[0] == {})
    check("another event's series is never used", series_dates(
        [dict(series[3], event="emea/stage-3")], lp, lambda n: resolve.get(n))[0] == {})

    doc = load_export()
    cn = {m["id"]: m for m in doc["matches"] if m["event"] == "china/stage-3" and m["state"] == "done"}
    if any(m.get("dateFrom") == "liquipedia" for m in cn.values()):
        late = [m for m in cn.values() if m.get("label") == "Week 4 | Day 2 | Game 1"
                and {m["teamA"], m["teamB"]} == {"x-all-gamers", "x-solus-victorem-crush"}]
        fact("the real export: China's copied-label series sits on Nov 1, not Oct 25",
              late and late[0]["date"] == "2026-11-01")


def test_reproducible() -> None:
    print("reproducibility:")
    with open(SB.OUT, encoding="utf-8") as f:
        committed = f.read()
    check("the committed schedule.v1.js is what the committed inputs build", committed == SB.render(SB.build()))


def test_best_of_carries() -> None:
    print("a Liquipedia format printed once covers the matches after it:")
    lp = {"fetchedAt": "2026-11-04T00:00:00+00:00", "pages": [{"title": "x"}], "matches": [
        {"event": "international/world-finals", "page": "WF", "order": 1, "bestOf": 3, "teamA": "Team Liquid",
         "startsAt": "2026-12-02T14:30:00-06:00", "date": "2026-12-02", "finished": False},
        {"event": "international/world-finals", "page": "WF", "order": 2, "bestOf": None, "teamA": "Team Peps",
         "startsAt": "2026-12-02T12:00:00-06:00", "date": "2026-12-02", "finished": False},
        {"event": "international/world-finals", "page": "WF", "order": 3, "bestOf": 5, "teamA": "T1",
         "startsAt": "2026-12-03T12:00:00-06:00", "date": "2026-12-03", "finished": False},
        {"event": "international/world-finals", "page": "WF", "order": 4, "bestOf": None,
         "startsAt": "2026-12-03T14:00:00-06:00", "date": "2026-12-03", "finished": False},
    ]}
    events = {"international/world-finals": {"id": "international/world-finals", "phases": []}}
    out: list[dict] = []
    SB.merge_liquipedia(lp, out, events, SB.Teams(None, {}))
    bo = {m["game"]: m["bestOf"] for m in out}
    check("the second match of a Bo3 run is a Bo3", bo.get(2) == 3)
    check("a printed format starts a new run", bo.get(3) == 5 and bo.get(4) == 5)
    check("a printed format is kept as printed", bo.get(1) == 3)


def test_bracket_routes() -> None:
    print("a bracket's round labels and where each winner and loser go:")
    m = lambda key, extra="": (f"|{key}={{{{Match|opponent1={{{{TeamOpponent|a}}}}|opponent2={{{{TeamOpponent|b}}}}"
                               f"|date=December 2, 2026 - 12:00 {{{{Abbr/CST}}}}{extra}}}}}\n")
    page = ("{{Bracket|Bracket/8L4DSSU8L2DSL1D|id=TEST\n"
            "<!-- Upper Bracket Round 1 -->\n" + "".join(m(f"R1M{i}") for i in range(1, 5)) +
            "<!-- Upper Bracket Quarterfinals -->\n" + "".join(m(f"R2M{i}") for i in range(1, 5)) +
            "<!-- Upper Bracket Semifinals -->\n" + m("R4M1") + m("R4M2") +
            "<!-- Upper Bracket Final -->\n" + m("R6M1") +
            "<!-- Lower Bracket Round 1 -->\n" + "".join(m(f"R2M{i}") for i in range(5, 9)) +
            "<!-- Lower Bracket Round 2 -->\n" + m("R3M1") + m("R3M2") +
            "<!-- Lower Bracket Quarterfinals -->\n" + m("R4M3") + m("R4M4") +
            "<!-- Lower Bracket Semifinals -->\n" + m("R5M1") +
            "<!-- Lower Bracket Final -->\n" + m("R6M2") +
            "<!-- Grand Final -->\n" + m("R7M1") + "}}\n")
    rows = {r["key"]: r for r in LQ.parse_page(page, "Overwatch Champions Series/2026/World Finals",
                                               "international/world-finals", "https://liquipedia.net/overwatch")}
    check("the skeleton's comment names the round", rows["R1M1"]["round"] == "Upper Round 1"
          and rows["R2M5"]["round"] == "Lower Round 1" and rows["R7M1"]["round"] == "Grand Final")
    check("an upper winner moves up a round", rows["R1M1"]["winTo"] == "Upper Quarterfinals")
    check("upper round 1 and quarterfinal losers both drop to lower round 1",
          rows["R1M2"]["loseTo"] == "Lower Round 1" and rows["R2M3"]["loseTo"] == "Lower Round 1")
    check("semifinal losers drop to the first lower round with room",
          rows["R4M1"]["loseTo"] == "Lower Quarterfinals")
    check("the upper final's loser drops to the lower final", rows["R6M1"]["loseTo"] == "Lower Final")
    check("a lower loser is out; the last rounds meet in the Grand Final",
          rows["R3M1"]["loseTo"] == "Eliminated" and rows["R6M2"]["winTo"] == "Grand Final"
          and rows["R6M1"]["winTo"] == "Grand Final")
    check("the Grand Final crowns a champion", rows["R7M1"]["winTo"] == "Champion" and rows["R7M1"]["loseTo"] == "Runner-up")
    single = LQ.parse_page("{{Bracket|Bracket/4|id=X\n<!-- Semifinals -->\n" + m("R1M1") + m("R1M2") +
                           "<!-- Grand Final -->\n" + m("R2M1") + "}}", "x", None, "https://liquipedia.net/overwatch")
    check("single elimination: a semifinal loser is out",
          single[0]["loseTo"] == "Eliminated" and single[0]["winTo"] == "Grand Final")
    # The sheet's own cards take their round's route (carry_routes).
    lp = {"matches": [
        {"event": "e", "round": "Upper Semifinals", "winTo": "Upper Final", "loseTo": "Lower Semifinal"},
        {"event": "e", "round": "Upper Semifinals", "winTo": "Upper Final", "loseTo": "Lower Semifinal"},
        {"event": "e", "round": "Seeding Match", "winTo": "Champion", "loseTo": "Eliminated"},
        {"event": "e", "round": "Lower Round 1", "winTo": "Lower Round 2", "loseTo": "Eliminated"},
        {"event": "e", "round": "Lower Round 1", "winTo": "Lower Quarterfinals", "loseTo": "Eliminated"}]}
    cards = [{"event": "e", "round": "Upper Semifinals"}, {"event": "e", "round": "Seeding decider"},
             {"event": "e", "round": "Lower Round 1"}, {"event": "f", "round": "Upper Semifinals"},
             {"event": "e", "round": "Upper Semifinals", "winTo": "Kept"}]
    SB.carry_routes(lp, cards)
    check("a sheet card takes its round's route, round names as the sheet spells them",
          cards[0].get("winTo") == "Upper Final" and cards[0].get("loseTo") == "Lower Semifinals")
    check("…never a seeding match's (its wiki bracket would crown the winner)", "winTo" not in cards[1])
    check("…nor a round whose matches disagree, nor another event's", "winTo" not in cards[2] and "winTo" not in cards[3])
    check("…and a route already set is kept", cards[4]["winTo"] == "Kept")
    wf = [m for m in load_export()["matches"] if m["event"] == "international/world-finals" and m.get("round")]
    fact("every World Finals series says where its winner goes",
         bool(wf) and all(m.get("winTo") for m in wf))


def test_world_finals_times() -> None:
    """The World Finals on the committed data: every series Liquipedia
    gives a start time keeps one, whether it is Liquipedia's own row or a
    sheet card it timed (the sheet's day-2 cards pre-fill teams Liquipedia
    pairs differently; their times still come through)."""
    with open(SB.LIQUIPEDIA, encoding="utf-8") as f:
        lp = json.load(f)
    timed_lp = [x for x in lp.get("matches") or [] if x.get("event") == "international/world-finals" and x.get("startsAt")]
    wf = [m for m in load_export()["matches"] if m["event"] == "international/world-finals"]
    timed = [m for m in wf if m.get("startsAt")]
    print(f"  World Finals: {len(wf)} series, {len(timed)} timed, Liquipedia times {len(timed_lp)}")
    check("every World Finals series Liquipedia times has a start time on the page", len(timed) >= len(timed_lp))
    check("…and no World Finals series is listed twice", len({m["id"] for m in wf}) == len(wf))


def main() -> int:
    test_classify()
    test_export()
    test_liquipedia_parser()
    season_dependent(test_merge)
    season_dependent(test_merge_real_pages)
    season_dependent(test_world_finals_times)
    test_played_dates()
    test_best_of_carries()
    test_bracket_routes()
    test_reproducible()
    if WARNS:
        print(f"\n{len(WARNS)} WARNING(S): no longer true of the live season — update or retire these checks:")
        for w in WARNS:
            print(f"  - {w}")
        out = os.environ.get("OWCS_GATE_WARNINGS")
        if out:
            with open(out, "a", encoding="utf-8") as f:
                f.writelines(f"- test_schedule.py: {w}\n" for w in WARNS)
    print(f"\n{'OK' if not FAILS else str(FAILS) + ' FAILED'}")
    return 1 if FAILS else 0


if __name__ == "__main__":
    sys.exit(main())
