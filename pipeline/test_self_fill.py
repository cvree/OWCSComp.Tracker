#!/usr/bin/env python3
"""
test_self_fill.py — the layer that makes the published site fill itself.

Everything here is offline and deterministic: `self_fill` reads committed
files and writes one artifact, so every test drives it with in-memory
fixtures and never touches the network, the DB or the real repo files.

What is covered:

  * title reading — event/stage/day/week/region/phase are taken from the
    title when it says them and are NULL when it does not (the invariant
    that keeps this layer from inventing facts);
  * calendar linking — the evidence ladder (date -> +region -> +stage), a
    real multi-event link when the title itself names both, and a REFUSAL
    with its reason when several events fit and nothing distinguishes them;
  * lifecycle state — a broadcast already published is never offered as a
    find, an in-flight intake job is reported as in flight, and a refused
    upload is ignored rather than dropped;
  * purity — identical inputs produce identical bytes, and no wall clock
    reaches the artifact (which is what makes `--check` a usable CI gate);
  * safety — the payload can never carry a hero composition, a score, or
    anything credential-shaped;
  * the match-finder date backfill that feeds it: bounded, refusal-aware,
    metadata-only, and never able to invent a date it was not given.

Run: python3 pipeline/test_self_fill.py
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from automation import match_finder as mf  # noqa: E402
from automation import self_fill as sf  # noqa: E402


# --------------------------------------------------------------- fixtures
def candidate(vid, title, *, published="2026-07-20T18:00:00+00:00",
              confidence="likely", refused=False, duration=14400,
              job=None, reasons=None):
    return {
        "videoId": vid,
        "url": f"https://www.youtube.com/watch?v={vid}",
        "title": title,
        "publishedAt": published,
        "durationSeconds": duration,
        "channelId": "UCtest",
        "channelTitle": "Overwatch Esports",
        "channelRegistryId": "ow_esports_global",
        "firstSeenAt": "2026-07-20T19:00:00+00:00",
        "lastSeenAt": "2026-07-21T19:00:00+00:00",
        "liveBroadcastStatus": "completed",
        "sources": ["streams"],
        "likeness": {"confidence": confidence, "score": 60,
                     "reasons": reasons or ["+15 tournament terminology"],
                     "refused": refused,
                     "refusalReason": "too short" if refused else None},
        "job": job,
    }


def snapshot(candidates, *, generated="2026-07-21T19:00:00+00:00",
             errors=None):
    return {
        "schema": "matchfinder.v1",
        "generatedAt": generated,
        "channels": [{"id": "ow_esports_global", "channelId": "UCtest",
                      "title": "Overwatch Esports",
                      "sourceUrl": "https://www.youtube.com/OW_Esports"}],
        "sourceErrors": list(errors or []),
        "candidates": candidates,
        "summary": {},
    }


CALENDAR = {"events": [
    {"id": "na_stage2", "name": "OWCS 2026 — North America Stage 2",
     "region": "na", "stage": "Stage 2",
     "startDate": "2026-07-01", "endDate": "2026-08-15"},
    {"id": "emea_stage2", "name": "OWCS 2026 — EMEA Stage 2",
     "region": "emea", "stage": "Stage 2",
     "startDate": "2026-07-01", "endDate": "2026-08-15"},
    {"id": "korea_stage2", "name": "OWCS 2026 — Korea Stage 2",
     "region": "korea", "stage": "Stage 2",
     "startDate": "2026-07-01", "endDate": "2026-08-15"},
    {"id": "na_stage3", "name": "OWCS 2026 — North America Stage 3",
     "region": "na", "stage": "Stage 3",
     "startDate": "2026-07-01", "endDate": "2026-08-15"},
]}

PUBLIC = {
    "matches": [{
        "id": "m-published",
        "streamUrl": "https://www.youtube.com/live/PUBLISHED01",
        "sources": [{"type": "vod",
                     "url": "https://www.youtube.com/live/PUBLISHED01"}],
        "captureRunId": "run-1",
    }],
    "captureRuns": [{"id": "run-1",
                     "url": "https://youtu.be/RUNONLY0001"}],
    "vodSources": [{"matchId": "m-published",
                    "url": "https://www.youtube.com/watch?v=VODONLY0001"}],
}


def build(candidates, **kw):
    return sf.build(snapshot=snapshot(candidates, **kw), public=PUBLIC,
                    calendar=CALENDAR, interval_hours=6)


def row_for(payload, vid):
    return {b["videoId"]: b for b in payload["broadcasts"]}[vid]


# ------------------------------------------------------------ title read
class TestTitleReading(unittest.TestCase):
    def test_a_full_title_is_read_into_its_parts(self):
        p = sf.parse_title("[DROPS] OWCS 2026 | NA/EMEA | Stage 2 Week 3 Day 2")
        self.assertEqual(p["stage"], 2)
        self.assertEqual(p["week"], 3)
        self.assertEqual(p["day"], 2)
        self.assertEqual(p["year"], 2026)
        self.assertEqual(p["regions"], ["na", "emea"])
        self.assertEqual(p["confidence"], "clear")

    def test_the_day_is_stripped_from_the_event_name_but_the_stage_is_not(self):
        """A day identifies one BROADCAST inside an event; a stage is part
        of the event's own identity. Getting this backwards would either
        split one event into five or merge two stages into one."""
        a = sf.parse_title("OWCS 2026 | Stage 2 Day 1")
        b = sf.parse_title("OWCS 2026 | Stage 2 Day 4")
        c = sf.parse_title("OWCS 2026 | Stage 3 Day 1")
        self.assertEqual(a["eventKey"], b["eventKey"])
        self.assertNotEqual(a["eventKey"], c["eventKey"])
        self.assertIn("Stage 2", a["eventName"])
        self.assertNotIn("Day", a["eventName"])

    def test_a_hyphenated_day_is_still_a_day(self):
        self.assertEqual(sf.parse_title("2026 OWCS Bootcamp Day-3")["day"], 3)

    def test_an_emptied_bracket_does_not_split_an_event_in_two(self):
        with_day = sf.parse_title("Overwatch Collegiate Homecoming 2025 [DAY 1]")
        finals = sf.parse_title("Overwatch Collegiate Homecoming 2025")
        self.assertEqual(with_day["eventKey"], finals["eventKey"])

    def test_nothing_is_invented_from_a_bare_title(self):
        p = sf.parse_title("Overwatch Esports Stream")
        for field in ("stage", "day", "week", "year", "phase", "fixture"):
            self.assertIsNone(p[field], f"{field} was invented")
        self.assertEqual(p["regions"], [])
        self.assertEqual(p["confidence"], "title-only")

    def test_a_region_word_inside_another_word_is_not_a_region(self):
        self.assertEqual(sf.parse_title("Final Analysis")["regions"], [])
        self.assertEqual(sf.parse_title("Banana Bread Cup")["regions"], [])

    def test_a_fixture_is_read_only_when_the_title_states_one(self):
        self.assertEqual(
            sf.parse_title("OWCS | Team Falcons vs Crazy Raccoon")["fixture"],
            ["Team Falcons", "Crazy Raccoon"])
        self.assertIsNone(sf.parse_title("OWCS 2026 Day 1")["fixture"])

    def test_promotional_uploads_are_marked_as_companions(self):
        self.assertTrue(sf.parse_title("Midseason Championship Recap")["companion"])
        self.assertFalse(sf.parse_title("OWCS 2026 | Stage 2 Day 1")["companion"])

    def test_emoji_and_hashtags_are_removed_not_kept_as_words(self):
        p = sf.parse_title("The Throne has a New Ruler \U0001F3C6 | 2026 OWCS "
                           "Midseason Championship #overwatch")
        self.assertNotIn("#overwatch", p["eventName"])
        self.assertNotIn("\U0001F3C6", p["eventName"])


# -------------------------------------------------------------- calendar
class TestCalendarLinking(unittest.TestCase):
    def test_a_region_and_stage_pin_one_event(self):
        p = sf.parse_title("OWCS 2026 | North America | Stage 2 Day 1")
        cal = sf.match_calendar_event(p, "2026-07-20T18:00:00+00:00",
                                      CALENDAR["events"])
        self.assertEqual(cal["eventId"], "na_stage2")
        self.assertEqual(cal["matchedBy"], "date+region+stage")

    def test_a_title_naming_two_regions_links_to_both_events(self):
        """An "NA/EMEA Stage 2" broadcast genuinely belongs to both regional
        events. Refusing that link would be less accurate, not more."""
        p = sf.parse_title("OWCS 2026 | NA/EMEA | Stage 2 Day 1")
        cal = sf.match_calendar_event(p, "2026-07-20T18:00:00+00:00",
                                      CALENDAR["events"])
        self.assertEqual(cal["eventIds"], ["emea_stage2", "na_stage2"])
        self.assertIsNone(cal["eventId"], "two events is not one event")
        self.assertEqual(cal["matchedBy"], "date+region+stage")

    def test_an_ambiguous_date_refuses_to_link_and_says_why(self):
        p = sf.parse_title("Overwatch Esports Stream")
        cal = sf.match_calendar_event(p, "2026-07-20T18:00:00+00:00",
                                      CALENDAR["events"])
        self.assertIsNone(cal["eventId"])
        self.assertEqual(cal["eventIds"], [])
        self.assertIn("does not say which", cal["why"])
        self.assertEqual(len(cal["candidates"]), 4,
                         "every candidate must be listed, not hidden")

    def test_a_date_outside_every_window_links_to_nothing(self):
        p = sf.parse_title("OWCS 2026 | North America | Stage 2 Day 1")
        cal = sf.match_calendar_event(p, "2025-01-01T00:00:00+00:00",
                                      CALENDAR["events"])
        self.assertIsNone(cal["eventId"])
        self.assertIn("no calendar event", cal["why"])

    def test_a_dateless_broadcast_is_never_placed_on_the_calendar(self):
        p = sf.parse_title("OWCS 2026 | North America | Stage 2 Day 1")
        cal = sf.match_calendar_event(p, None, CALENDAR["events"])
        self.assertIsNone(cal["eventId"])
        self.assertIn("no publish date", cal["why"])


# ----------------------------------------------------------------- state
class TestLifecycleState(unittest.TestCase):
    def test_a_published_broadcast_is_never_offered_as_a_find(self):
        for vid in ("PUBLISHED01", "RUNONLY0001", "VODONLY0001"):
            payload = build([candidate(vid, "OWCS 2026 | Stage 2 Day 1")])
            row = row_for(payload, vid)
            self.assertEqual(row["state"], "published", vid)
            self.assertEqual(row["matchId"], "m-published", vid)
            self.assertIsNone(row["nextAction"], vid)

    def test_an_intake_job_reports_where_that_job_actually_is(self):
        payload = build([
            candidate("INFLIGHT001", "OWCS 2026 | Stage 2 Day 1",
                      job={"state": "DOWNLOADING", "jobKey": "k1"}),
            candidate("REVIEWME001", "OWCS 2026 | Stage 2 Day 2",
                      job={"state": "NEEDS_REVIEW", "jobKey": "k2"}),
        ])
        self.assertEqual(row_for(payload, "INFLIGHT001")["state"], "working")
        self.assertEqual(row_for(payload, "REVIEWME001")["state"], "review")

    def test_a_refused_upload_is_ignored_but_never_dropped(self):
        payload = build([candidate("SHORT000001", "Top 10 Tips", duration=45,
                                   confidence="unlikely", refused=True)])
        row = row_for(payload, "SHORT000001")
        self.assertEqual(row["state"], "ignored")
        self.assertIsNone(row["nextAction"],
                          "an ignored upload must not be offered for processing")
        self.assertEqual(payload["summary"]["ignored"], 1)

    def test_a_found_broadcast_carries_both_a_link_and_a_command(self):
        payload = build([candidate("FINDME00001", "OWCS 2026 | Stage 2 Day 1")])
        action = row_for(payload, "FINDME00001")["nextAction"]
        self.assertIn("submit.html?url=", action["href"])
        self.assertIn("convert-link", action["command"])

    def test_a_companion_upload_is_listed_but_not_offered_for_processing(self):
        payload = build([candidate("RECAP000001",
                                   "OWCS 2026 Midseason Championship Recap")])
        row = row_for(payload, "RECAP000001")
        self.assertTrue(row["parsed"]["companion"])
        self.assertIsNone(row["nextAction"])


# --------------------------------------------------------------- rollups
class TestRollups(unittest.TestCase):
    def setUp(self):
        self.payload = build([
            candidate("DAY10000001", "OWCS 2026 | NA/EMEA | Stage 2 Day 1"),
            candidate("DAY20000001", "OWCS 2026 | NA/EMEA | Stage 2 Day 2"),
            candidate("OTHER000001", "Calling All Heroes 2026 | Day 1"),
            candidate("SHORT000001", "Top 10 Tips", duration=45,
                      confidence="unlikely", refused=True),
        ])

    def test_days_of_one_event_roll_up_into_one_row(self):
        events = {e["key"]: e for e in self.payload["events"]}
        stage2 = [e for k, e in events.items() if "stage-2" in k][0]
        self.assertEqual(stage2["broadcasts"], 2)
        self.assertEqual(stage2["days"], [1, 2])

    def test_an_ignored_upload_is_in_no_event(self):
        for ev in self.payload["events"]:
            self.assertNotIn("Top 10", ev["name"])

    def test_the_summary_adds_up(self):
        s = self.payload["summary"]
        self.assertEqual(s["broadcastsKnown"], 4)
        self.assertEqual(s["awaitingProcessing"], 3)
        self.assertEqual(s["ignored"], 1)
        self.assertEqual(s["channelsScanned"], 1)

    def test_broadcasts_are_newest_first_with_the_dateless_tail_last(self):
        payload = build([
            candidate("OLD00000001", "OWCS 2026 | Stage 2 Day 1",
                      published="2026-07-01T00:00:00+00:00"),
            candidate("NODATE00001", "OWCS 2026 | Stage 2 Day 9",
                      published=None),
            candidate("NEW00000001", "OWCS 2026 | Stage 2 Day 2",
                      published="2026-07-30T00:00:00+00:00"),
        ])
        self.assertEqual([b["videoId"] for b in payload["broadcasts"]],
                         ["NEW00000001", "OLD00000001", "NODATE00001"])


# ------------------------------------------------------- archive rollup
class TestSeasonArchive(unittest.TestCase):
    """The archive layer: what an event's own broadcasts collectively say
    about it, and how those events group into competitive years.

    This is the layer the games page renders instead of 248 identical
    rows, so every number in it has to be a fold over stated facts —
    never a lookup, never a guess at a missing year."""

    def setUp(self):
        self.payload = build([
            candidate("Y26D1000001", "OWCS 2026 | NA/EMEA | Stage 2 Day 1",
                      duration=3600),
            candidate("Y26D2000001", "OWCS 2026 | NA/EMEA | Stage 2 Day 2",
                      duration=7200),
            candidate("Y25D1000001", "OWCS 2025 | Korea | Stage 1 Day 1",
                      duration=1800),
            candidate("NOYEAR00001", "Overwatch Collegiate Homecoming",
                      duration=None),
            candidate("SHORT000001", "Top 10 Tips", duration=45,
                      confidence="unlikely", refused=True),
        ])

    def _event(self, needle):
        return [e for e in self.payload["events"] if needle in e["key"]][0]

    def test_an_event_totals_the_runtime_its_source_reported(self):
        ev = self._event("stage-2")
        self.assertEqual(ev["runtimeSeconds"], 3600 + 7200)
        self.assertEqual(ev["runtimeKnown"], 2)

    def test_runtime_known_counts_separately_from_broadcasts(self):
        """A total over 2 of 3 broadcasts is a floor, not a total, and the
        payload has to carry both numbers so the page can say so."""
        ev = self._event("collegiate-homecoming")
        self.assertEqual(ev["broadcasts"], 1)
        self.assertEqual(ev["runtimeKnown"], 0)
        self.assertEqual(ev["runtimeSeconds"], 0)

    def test_an_event_collects_what_its_titles_stated(self):
        ev = self._event("stage-2")
        self.assertEqual(ev["days"], [1, 2])
        self.assertEqual(ev["years"], [2026])
        self.assertEqual(ev["stages"], [2])
        self.assertEqual(ev["regions"], ["emea", "na"])
        self.assertEqual(ev["channels"], ["Overwatch Esports"])

    def test_a_season_is_only_set_when_the_titles_agree(self):
        self.assertEqual(self._event("stage-2")["season"], 2026)
        self.assertIsNone(self._event("collegiate-homecoming")["season"],
                          "a title that never states a year must not be "
                          "guessed into one")

    def test_seasons_group_events_newest_first_with_unknowns_last(self):
        seasons = [s["season"] for s in self.payload["seasons"]]
        self.assertEqual(seasons, [2026, 2025, None])

    def test_a_season_totals_its_events(self):
        s26 = self.payload["seasons"][0]
        self.assertEqual(s26["season"], 2026)
        self.assertEqual(s26["broadcasts"], 2)
        self.assertEqual(s26["runtimeSeconds"], 3600 + 7200)
        self.assertIn("owcs-2026-na-emea-stage-2", s26["eventKeys"])

    def test_every_event_key_belongs_to_exactly_one_season(self):
        seen = []
        for s in self.payload["seasons"]:
            seen.extend(s["eventKeys"])
        self.assertEqual(sorted(seen),
                         sorted(e["key"] for e in self.payload["events"]))
        self.assertEqual(len(seen), len(set(seen)))

    def test_an_ignored_upload_is_in_no_season(self):
        total = sum(s["broadcasts"] for s in self.payload["seasons"])
        self.assertEqual(total, self.payload["summary"]["broadcastsKnown"]
                         - self.payload["summary"]["ignored"])

    def test_the_summary_carries_the_archive_scale(self):
        s = self.payload["summary"]
        self.assertEqual(s["runtimeSeconds"], 3600 + 7200 + 1800)
        self.assertEqual(s["runtimeKnown"], 3)
        self.assertEqual(s["seasons"], 2, "the null bucket is not a season")


class TestDateCoverage(unittest.TestCase):
    """Why the archive has almost no dates. A visitor seeing 246 blank
    date cells must be told the reason, and the reason has to come from
    the scan's own errors rather than being asserted by the page."""

    def _cov(self, *, published, errors=()):
        return build([
            candidate("DATED000001", "OWCS 2026 | Stage 2 Day 1",
                      published=published),
            candidate("SHORT000001", "Top 10 Tips", duration=45,
                      confidence="unlikely", refused=True),
        ], errors=list(errors))["dateCoverage"]

    def test_a_fully_dated_archive_states_no_reason(self):
        cov = self._cov(published="2026-07-20T18:00:00+00:00")
        self.assertEqual(cov["unknown"], 0)
        self.assertIsNone(cov["reason"])
        self.assertFalse(cov["blocked"])

    def test_ignored_uploads_are_not_counted_as_missing_dates(self):
        cov = self._cov(published="2026-07-20T18:00:00+00:00")
        self.assertEqual(cov["considered"], 1)

    def test_a_missing_date_with_no_refusal_reads_as_still_filling(self):
        cov = self._cov(published=None)
        self.assertEqual(cov["unknown"], 1)
        self.assertFalse(cov["blocked"])
        self.assertIn("over time", cov["reason"])

    def test_a_refused_lookup_is_reported_as_a_blocker(self):
        cov = self._cov(published=None, errors=[
            "date-backfill abc123: yt-dlp exit 1: cookies"])
        self.assertTrue(cov["blocked"])
        self.assertEqual(cov["failedLookups"], 1)
        self.assertIn("refused", cov["reason"])

    def test_the_circuit_breaker_summary_is_not_counted_as_a_lookup(self):
        """The finder writes ONE summary line when it stops early. Counting
        it as a spent request would overstate what the scan actually did."""
        cov = self._cov(published=None, errors=[
            "date-backfill abc123: yt-dlp exit 1: cookies",
            "date-backfill: stopped after 3 consecutive refusals from the "
            "source — 246 broadcast(s) still have no air date.",
        ])
        self.assertEqual(cov["failedLookups"], 1)
        self.assertTrue(cov["blocked"])


# ---------------------------------------------------------------- purity
class TestArtifactIsPure(unittest.TestCase):
    def test_the_same_inputs_produce_the_same_bytes(self):
        rows = [candidate("SAME0000001", "OWCS 2026 | Stage 2 Day 1")]
        self.assertEqual(sf.render_js(build(rows)), sf.render_js(build(rows)))

    def test_no_wall_clock_reaches_the_artifact(self):
        """`generatedAt` is copied from the SCAN. If it were `now`, the
        artifact would differ on every rebuild, every scheduled run would
        commit a no-op diff, and `--check` could never be a CI gate."""
        payload = build([candidate("SAME0000001", "OWCS 2026 | Stage 2 Day 1")],
                        generated="2026-07-21T19:00:00+00:00")
        self.assertEqual(payload["generatedAt"], "2026-07-21T19:00:00+00:00")
        self.assertEqual(payload["scan"]["nextExpectedAt"],
                         "2026-07-22T01:00:00+00:00")

    def test_the_written_file_assigns_the_global_the_pages_read(self):
        payload = build([candidate("SAME0000001", "OWCS 2026 | Stage 2 Day 1")])
        with tempfile.TemporaryDirectory() as tmp:
            path = sf.write(payload, os.path.join(tmp, "discovered.v1.js"))
            text = open(path, encoding="utf-8").read()
        self.assertIn("window.OWCS_DISCOVERED = {", text)
        self.assertTrue(text.rstrip().endswith(";"))
        body = json.loads(text[text.index("{"):text.rstrip().rstrip(";").rindex("}") + 1])
        self.assertEqual(body["schema"], "discovered.v1")

    def test_a_missing_input_degrades_the_build_instead_of_killing_it(self):
        with tempfile.TemporaryDirectory() as tmp:
            payload = sf.build(root=tmp)
        self.assertEqual(payload["broadcasts"], [])
        self.assertTrue(any(not i["loaded"] for i in payload["inputs"]),
                        "a missing input must be reported, not hidden")
        self.assertIn("MISSING INPUT", sf.format_report(payload))


# ---------------------------------------------------------------- safety
class TestSafety(unittest.TestCase):
    """These assert on the payload's KEYS, not on its text. A broadcast
    title legitimately contains words like "Heroes" (Calling All Heroes is
    a real OWCS event), so a substring scan over the whole document would
    be both false-positive on real data and no proof of anything."""

    @staticmethod
    def all_keys(node, out=None):
        out = out if out is not None else set()
        if isinstance(node, dict):
            for k, v in node.items():
                out.add(str(k).lower())
                TestSafety.all_keys(v, out)
        elif isinstance(node, list):
            for v in node:
                TestSafety.all_keys(v, out)
        return out

    def test_the_payload_can_never_carry_a_composition_or_a_result(self):
        keys = self.all_keys(build([
            candidate("SAFE0000001", "OWCS 2026 | Stage 2 Day 1"),
            candidate("SAFE0000002", "OWCS 2026 | Team A vs Team B"),
        ]))
        for forbidden in ("heroes", "compsnapshots", "scorea", "scoreb",
                          "winner", "reviewstatus", "maps", "mapresults"):
            self.assertNotIn(forbidden, keys,
                             f"the discovery layer leaked `{forbidden}` — it "
                             "must never carry published match data")

    def test_no_credential_shaped_key_can_appear(self):
        keys = self.all_keys(build([
            candidate("SAFE0000001", "OWCS 2026 | Stage 2 Day 1")]))
        for forbidden in ("api_key", "apikey", "token", "secret", "password",
                          "cookie", "authorization"):
            self.assertNotIn(forbidden, keys)

    def test_the_real_committed_artifact_carries_no_match_data_either(self):
        keys = self.all_keys(sf.build())
        for forbidden in ("heroes", "compsnapshots", "scorea", "winner",
                          "reviewstatus"):
            self.assertNotIn(forbidden, keys)

    def test_the_committed_artifact_is_in_step_with_the_committed_scan(self):
        """The CI gate, asserted here so the suite fails locally too: the
        checked-in discovery layer must be exactly what a fresh build of the
        checked-in scan produces."""
        path = sf.path_for(sf.OUTPUT_REL)
        self.assertTrue(os.path.exists(path),
                        "assets/data/discovered.v1.js is missing — run "
                        "`python3 pipeline/automation/cli.py self-fill`")
        with open(path, encoding="utf-8") as f:
            committed = f.read()
        self.assertEqual(
            committed, sf.render_js(sf.build()),
            "assets/data/discovered.v1.js is out of date — run "
            "`python3 pipeline/automation/cli.py self-fill`")
        with open(sf.path_for(sf.LITE_REL), encoding="utf-8") as f:
            lite = f.read()
        self.assertEqual(
            lite, sf.render_lite_js(sf.build()),
            "assets/data/discovered.lite.v1.js is out of date — run "
            "`python3 pipeline/automation/cli.py self-fill`")

    def test_the_lite_layer_keeps_what_the_fan_pages_read(self):
        payload = sf.build()
        lite = sf.slim(payload)
        self.assertEqual(len(lite["broadcasts"]), len(payload["broadcasts"]))
        for k in ("scan", "summary", "events", "seasons", "dateCoverage",
                  "generatedAt", "schema"):
            self.assertIn(k, lite)
        for b in lite["broadcasts"]:
            self.assertNotIn("likeness", b)
            self.assertNotIn("nextAction", b)
            self.assertIn("videoId", b)


# ------------------------------------------------------- workflow cadence
class TestScanCadence(unittest.TestCase):
    def test_the_interval_is_read_from_the_real_workflow(self):
        hours = sf.scan_interval_hours(sf.path_for(sf.WORKFLOW_REL))
        self.assertIsNotNone(hours, "the match-finder cron stopped parsing")
        self.assertTrue(0 < hours <= 24)

    def test_an_unparseable_cron_makes_no_claim(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "wf.yml")
            with open(path, "w", encoding="utf-8") as f:
                f.write("on:\n  schedule:\n    - cron: \"17 3,9,15 * * *\"\n")
            self.assertIsNone(sf.scan_interval_hours(path))


# --------------------------------------------------------- date backfill
class TestApiDateBackfill(unittest.TestCase):
    """The PRIMARY date path. yt-dlp's per-video lookup is refused outright
    on GitHub-hosted runners — YouTube bot-checks datacentre IPs — so the
    archive's dates come from videos.list, which is both allowed and about
    fifty times cheaper per video."""

    def _client(self, items, *, calls=None):
        """A real YouTubeClient over a stub transport, so the batching and
        quota accounting under test are the SHIPPING ones rather than a fake
        that agrees with me."""
        from automation import youtube_api as yt

        def transport(url, headers):
            import urllib.parse as up
            q = up.parse_qs(up.urlparse(url).query)
            ids = q["id"][0].split(",")
            if calls is not None:
                calls.append(ids)
            self.assertLessEqual(len(ids), 50,
                                 "videos.list rejects more than 50 ids")
            return 200, json.dumps(
                {"items": [items[v] for v in ids if v in items]}), None

        return yt.YouTubeClient(api_key="test-key", transport=transport,
                                cache_ttl_seconds=None)

    def _video(self, vid, *, start=None, published="2026-07-01T00:00:00Z",
               duration="PT5H43M12S"):
        live = {}
        if start:
            live = {"actualStartTime": start,
                    "actualEndTime": "2026-07-04T23:45:00+00:00"}
        return {"id": vid, "snippet": {"publishedAt": published},
                "liveStreamingDetails": live,
                "contentDetails": {"duration": duration}}

    def _ledger(self, n):
        return {"candidates": [
            dict(candidate(f"NODATE{i:05d}", f"OWCS 2026 | Stage 2 Day {i}",
                           published=None), job=None)
            for i in range(n)]}

    def test_the_whole_archive_costs_a_handful_of_quota_units(self):
        """The entire argument for this path: 246 dateless broadcasts cost
        5 calls — 5 units of a 10,000/day allowance — not 246."""
        led = self._ledger(246)
        items = {c["videoId"]: self._video(c["videoId"],
                                           start="2026-07-04T18:00:00+00:00")
                 for c in led["candidates"]}
        calls = []
        client = self._client(items, calls=calls)
        led, errors, filled = mf.fill_missing_dates_via_api(led, client=client)
        self.assertEqual(filled, 246)
        self.assertEqual(len(calls), 5)
        self.assertEqual(client.quota_used, 5)
        self.assertEqual(errors, [])

    def test_a_broadcast_is_dated_by_when_it_actually_went_live(self):
        """`publishedAt` on an archived stream can sit days before it aired —
        it is when the stream was CREATED. actualStartTime is the air date,
        the same precedence the yt-dlp path applies to release_timestamp."""
        led = self._ledger(1)
        vid = led["candidates"][0]["videoId"]
        client = self._client({vid: self._video(
            vid, published="2026-06-28T09:00:00Z",
            start="2026-07-04T18:02:11+00:00")})
        led, _errors, filled = mf.fill_missing_dates_via_api(led, client=client)
        self.assertEqual(filled, 1)
        self.assertEqual(led["candidates"][0]["publishedAt"],
                         "2026-07-04T18:02:11+00:00")

    def test_a_plain_upload_falls_back_to_its_publish_time(self):
        led = self._ledger(1)
        vid = led["candidates"][0]["videoId"]
        client = self._client({vid: self._video(
            vid, published="2026-07-09T10:00:00Z", start=None)})
        led, _errors, filled = mf.fill_missing_dates_via_api(led, client=client)
        self.assertEqual(filled, 1)
        self.assertEqual(led["candidates"][0]["publishedAt"],
                         "2026-07-09T10:00:00Z")

    def test_it_also_fills_the_duration_the_flat_playlist_omitted(self):
        led = self._ledger(1)
        row = led["candidates"][0]
        row["durationSeconds"] = None
        client = self._client({row["videoId"]: self._video(
            row["videoId"], start="2026-07-04T18:00:00+00:00")})
        led, _e, _f = mf.fill_missing_dates_via_api(led, client=client)
        self.assertEqual(led["candidates"][0]["durationSeconds"], 20592)
        self.assertEqual(led["candidates"][0]["liveBroadcastStatus"],
                         "completed")

    def test_the_row_records_where_its_date_came_from(self):
        led = self._ledger(1)
        vid = led["candidates"][0]["videoId"]
        client = self._client({vid: self._video(
            vid, start="2026-07-04T18:00:00+00:00")})
        led, _e, _f = mf.fill_missing_dates_via_api(led, client=client)
        self.assertIn("youtube-api", led["candidates"][0]["sources"])

    def test_a_deleted_video_is_reported_not_invented(self):
        """videos.list simply omits ids it will not serve. Those rows keep no
        date, and the scan says how many went unanswered."""
        led = self._ledger(3)
        ids = [c["videoId"] for c in led["candidates"]]
        client = self._client({ids[0]: self._video(
            ids[0], start="2026-07-04T18:00:00+00:00")})
        led, errors, filled = mf.fill_missing_dates_via_api(led, client=client)
        self.assertEqual(filled, 1)
        self.assertEqual(
            len([c for c in led["candidates"] if not c.get("publishedAt")]), 2)
        self.assertEqual(len(errors), 1)
        self.assertIn("2 of 3", errors[0])

    def test_a_refused_upload_is_never_sent_to_the_api(self):
        led = self._ledger(1)
        vid = led["candidates"][0]["videoId"]
        led["candidates"].append(
            dict(candidate("SHORT000001", "Top 10 Tips", published=None,
                           refused=True, confidence="unlikely"), job=None))
        calls = []
        client = self._client(
            {vid: self._video(vid, start="2026-07-04T18:00:00+00:00")},
            calls=calls)
        mf.fill_missing_dates_via_api(led, client=client)
        self.assertEqual(calls, [[vid]],
                         "a refused Short is not worth a lookup")

    def test_an_already_dated_row_is_never_re_fetched(self):
        led = {"candidates": [
            dict(candidate("HASDATE0001", "OWCS 2026 | Stage 2 Day 3"),
                 job=None)]}
        calls = []
        _led, _e, filled = mf.fill_missing_dates_via_api(
            led, client=self._client({}, calls=calls))
        self.assertEqual(filled, 0)
        self.assertEqual(calls, [])

    def test_an_api_failure_degrades_instead_of_killing_the_scan(self):
        """A scan that dies on a source loses the whole run's discovery, so a
        broken backfill has to come back as an error string."""
        class Boom:
            def list_videos(self, ids):
                raise RuntimeError("quota exceeded")

        led, errors, filled = mf.fill_missing_dates_via_api(
            self._ledger(2), client=Boom())
        self.assertEqual(filled, 0)
        self.assertEqual(len(errors), 1)
        self.assertIn("quota exceeded", errors[0])
        self.assertTrue(all(not c.get("publishedAt")
                            for c in led["candidates"]))

    def test_newly_dated_rows_are_resorted_newest_first(self):
        led = self._ledger(3)
        ids = [c["videoId"] for c in led["candidates"]]
        client = self._client({
            ids[0]: self._video(ids[0], start="2026-07-01T00:00:00+00:00"),
            ids[1]: self._video(ids[1], start="2026-07-30T00:00:00+00:00"),
            ids[2]: self._video(ids[2], start="2026-07-15T00:00:00+00:00"),
        })
        led, _e, _f = mf.fill_missing_dates_via_api(led, client=client)
        self.assertEqual([c["videoId"] for c in led["candidates"]],
                         [ids[1], ids[2], ids[0]])

    def test_no_credential_can_reach_the_ledger(self):
        led = self._ledger(1)
        vid = led["candidates"][0]["videoId"]
        client = self._client({vid: self._video(
            vid, start="2026-07-04T18:00:00+00:00")})
        led, _e, _f = mf.fill_missing_dates_via_api(led, client=client)
        blob = json.dumps(led).lower()
        for secret in ("test-key", "api_key", "cookie"):
            self.assertNotIn(secret, blob)

    def test_a_twitch_id_is_never_sent_to_the_youtube_api(self):
        """The API cannot know a Twitch VOD. Sending one used to leave every
        Twitch row dateless forever and report all of them, on every scan,
        as 'deleted, private or region-blocked'."""
        led = self._ledger(2)
        led["candidates"].append(dict(
            led["candidates"][0], videoId="2854348714", platform="twitch",
            url="https://www.twitch.tv/videos/2854348714"))
        calls = []
        client = self._client(
            {c["videoId"]: self._video(c["videoId"],
                                       start="2026-07-04T18:00:00+00:00")
             for c in led["candidates"][:2]}, calls=calls)
        led, errors, filled = mf.fill_missing_dates_via_api(led, client=client)
        self.assertEqual(filled, 2)
        self.assertEqual(errors, [])
        self.assertNotIn("2854348714", [v for call in calls for v in call])
        twitch = [c for c in led["candidates"] if c["videoId"] == "2854348714"]
        self.assertIsNone(twitch[0]["publishedAt"])


class TestIsoDurations(unittest.TestCase):
    def test_common_broadcast_shapes(self):
        for iso, seconds in (("PT5H43M12S", 20592), ("PT48M", 2880),
                             ("PT31S", 31), ("P1DT2H", 93600),
                             ("PT1H", 3600)):
            self.assertEqual(mf._duration_seconds(iso), seconds, iso)

    def test_nothing_unparsable_becomes_a_number(self):
        for bad in (None, "", "garbage", "5h43m"):
            self.assertIsNone(mf._duration_seconds(bad), repr(bad))


class TestDateBackfill(unittest.TestCase):
    """The finder-side half: a broadcast with no air date can never be
    placed on the calendar, so the scan fills a bounded number per run."""

    def ledger(self):
        return {"candidates": [
            dict(candidate("NODATE00001", "OWCS 2026 | Stage 2 Day 1",
                           published=None), job=None),
            dict(candidate("NODATE00002", "OWCS 2026 | Stage 2 Day 2",
                           published=None), job=None),
            dict(candidate("SHORT000001", "Top 10 Tips", published=None,
                           refused=True, confidence="unlikely"), job=None),
            dict(candidate("HASDATE0001", "OWCS 2026 | Stage 2 Day 3"),
                 job=None),
        ]}

    def test_the_budget_is_respected(self):
        calls = []

        def meta(vid):
            calls.append(vid)
            return {"publishedAt": "2026-07-15T00:00:00+00:00",
                    "durationSeconds": None, "liveBroadcastStatus": None}, None

        _led, errors, filled = mf.fill_missing_dates(
            self.ledger(), limit=1, fetch_meta=meta)
        self.assertEqual(filled, 1)
        self.assertEqual(calls, ["NODATE00001"])
        self.assertEqual(errors, [])

    def test_a_failing_source_cannot_outspend_the_budget(self):
        """The budget counts REQUESTS, not successes. Counting successes
        meant a run where every lookup failed walked the whole dateless
        archive: --fill-dates 40 spent 245 requests and wrote 245 errors
        into the public snapshot, hammering a source that was already
        refusing us."""
        calls = []

        def meta(vid):
            calls.append(vid)
            return None, f"yt-dlp exit 1: bot check on {vid}"

        # More dateless rows than the budget, so an unbounded loop is
        # visibly different from a bounded one.
        led = {"candidates": [
            dict(candidate(f"NODATE0000{i}", f"OWCS 2026 | Stage 2 Day {i}",
                           published=None), job=None)
            for i in range(1, 7)]}

        _led, errors, filled = mf.fill_missing_dates(
            led, limit=2, fetch_meta=meta)
        self.assertEqual(filled, 0)
        self.assertEqual(len(calls), 2,
                         "a failing lookup must still cost its budget")
        self.assertEqual(len(errors), 2)

    def test_a_partly_failing_source_still_stops_at_the_budget(self):
        calls = []

        def meta(vid):
            calls.append(vid)
            if len(calls) == 1:
                return None, "transient"
            return {"publishedAt": "2026-07-15T00:00:00+00:00",
                    "durationSeconds": None, "liveBroadcastStatus": None}, None

        _led, errors, filled = mf.fill_missing_dates(
            self.ledger(), limit=2, fetch_meta=meta)
        self.assertEqual(len(calls), 2)
        self.assertEqual(filled, 1)
        self.assertEqual(len(errors), 1)

    def test_a_systemic_refusal_stops_before_the_budget_is_spent(self):
        """When the source is refusing this lookup as a CLASS — YouTube
        bot-checking the runner and asking for cookies — every remaining
        request fails identically. Spending the rest of the budget buys
        nothing and buries the scan's real errors under fifteen copies of
        one message. The scan stops after SYSTEMIC_REFUSALS and reports
        the class once."""
        calls = []

        def meta(vid):
            calls.append(vid)
            return None, (f"date-backfill {vid}: yt-dlp exit 1: "
                          "sign in to confirm you are not a bot")

        led = {"candidates": [
            dict(candidate(f"NODATE{i:05d}", f"OWCS 2026 | Stage 2 Day {i}",
                           published=None), job=None)
            for i in range(1, 21)]}

        _led, errors, filled = mf.fill_missing_dates(
            led, limit=15, fetch_meta=meta)
        self.assertEqual(filled, 0)
        self.assertEqual(len(calls), mf.SYSTEMIC_REFUSALS,
                         "a source refusing every lookup must cost three "
                         "requests, not the whole budget")
        stop = [e for e in errors if e.startswith("date-backfill: stopped")]
        self.assertEqual(len(stop), 1, "the class is reported exactly once")
        self.assertIn("20 broadcast(s) still have no air date", stop[0],
                      "the summary has to say how much is still waiting, "
                      "so the site can state the real blocker")

    def test_an_intermittent_failure_does_not_trip_the_breaker(self):
        """Two bad videos either side of a good one is not a bot check. The
        breaker must only fire on CONSECUTIVE refusals, or one odd VOD
        would stop the archive filling in."""
        calls = []

        def meta(vid):
            calls.append(vid)
            if len(calls) % 2:
                return None, f"date-backfill {vid}: unparseable yt-dlp JSON"
            return {"publishedAt": "2026-07-15T00:00:00+00:00",
                    "durationSeconds": None, "liveBroadcastStatus": None}, None

        led = {"candidates": [
            dict(candidate(f"NODATE{i:05d}", f"OWCS 2026 | Stage 2 Day {i}",
                           published=None), job=None)
            for i in range(1, 11)]}

        _led, errors, filled = mf.fill_missing_dates(
            led, limit=8, fetch_meta=meta)
        self.assertEqual(len(calls), 8, "the full budget is still spent")
        self.assertEqual(filled, 4)
        self.assertEqual([e for e in errors
                          if e.startswith("date-backfill: stopped")], [])

    def test_a_refused_upload_never_costs_a_request(self):
        calls = []

        def meta(vid):
            calls.append(vid)
            return {"publishedAt": "2026-07-15T00:00:00+00:00"}, None

        mf.fill_missing_dates(self.ledger(), limit=10, fetch_meta=meta)
        self.assertNotIn("SHORT000001", calls)
        self.assertNotIn("HASDATE0001", calls,
                         "a row that already has a date must not be re-fetched")

    def test_zero_disables_it_entirely(self):
        def meta(vid):  # pragma: no cover - must never run
            raise AssertionError("fill_missing_dates called with limit=0")

        _led, errors, filled = mf.fill_missing_dates(
            self.ledger(), limit=0, fetch_meta=meta)
        self.assertEqual((errors, filled), ([], 0))

    def test_a_failed_lookup_is_recorded_and_the_scan_continues(self):
        def meta(vid):
            if vid == "NODATE00001":
                return None, "date-backfill NODATE00001: yt-dlp exit 1"
            return {"publishedAt": "2026-07-15T00:00:00+00:00"}, None

        _led, errors, filled = mf.fill_missing_dates(
            self.ledger(), limit=5, fetch_meta=meta)
        self.assertEqual(len(errors), 1)
        self.assertEqual(filled, 1, "the second row must still be filled")

    def test_a_lookup_that_returns_no_date_invents_nothing(self):
        def meta(vid):
            return {"publishedAt": None, "durationSeconds": 100}, None

        led, _errors, filled = mf.fill_missing_dates(
            self.ledger(), limit=5, fetch_meta=meta)
        self.assertEqual(filled, 0)
        self.assertIsNone(led["candidates"][0]["publishedAt"])

    def test_a_filled_row_records_where_the_date_came_from(self):
        def meta(vid):
            return {"publishedAt": "2026-07-15T00:00:00+00:00",
                    "durationSeconds": 9000,
                    "liveBroadcastStatus": "completed"}, None

        led, _errors, _filled = mf.fill_missing_dates(
            self.ledger(), limit=1, fetch_meta=meta)
        row = {c["videoId"]: c for c in led["candidates"]}["NODATE00001"]
        self.assertEqual(row["publishedAt"], "2026-07-15T00:00:00+00:00")
        self.assertIn("video-metadata", row["sources"])

    def test_a_platform_walk_spends_its_budget_on_that_platform_only(self):
        """How Twitch is dated when YouTube already went through the API:
        the budget must not leak onto rows another source owns."""
        led = self.ledger()
        led["candidates"].append(dict(
            candidate("2854348714", "OWCS 2026 | Stage 2 Day 4",
                      published=None), job=None, platform="twitch",
            url="https://www.twitch.tv/videos/2854348714"))
        calls = []

        def meta(vid, platform):
            calls.append((vid, platform))
            return {"publishedAt": "2026-08-20T00:00:00+00:00"}, None

        led, errors, filled = mf.fill_missing_dates(
            led, limit=5, fetch_meta=meta, platform="twitch")
        self.assertEqual(calls, [("2854348714", "twitch")])
        self.assertEqual((errors, filled), ([], 1))
        rows = {c["videoId"]: c for c in led["candidates"]}
        self.assertIsNone(rows["NODATE00001"]["publishedAt"])

    def test_a_release_timestamp_is_read_from_the_streams_tab(self):
        """A finished livestream carries release_timestamp far more often
        than timestamp, and for a broadcast that IS the air date."""
        class Runner:
            @staticmethod
            def run(cmd, **kw):
                class R:
                    returncode = 0
                    stdout = json.dumps({"entries": [
                        {"id": "REL00000001", "title": "OWCS 2026 Day 1",
                         "duration": 14400, "live_status": "was_live",
                         "release_timestamp": 1784480400}]})
                    stderr = ""
                return R()

        entries, err = mf.fetch_streams_tab("https://y/c", runner=Runner)
        self.assertIsNone(err)
        self.assertTrue(entries[0]["publishedAt"],
                        "release_timestamp must produce a publish date")


# ------------------------------------------- the writer matches the gate
class TestFindMatchesWritesWhatTheGateChecks(unittest.TestCase):
    """The regression that silently stopped the site updating itself.

    `find-matches` writes assets/data/discovered.v1.js and the validate step
    immediately after it recomputes that file and byte-compares. Those two
    must be the SAME build, or every scheduled scan finds real broadcasts and
    then fails the gate before it can commit them — which is exactly what
    happened for ten days: the scan worked perfectly, and the result was
    thrown away four lines later.
    """

    def test_the_provenance_records_every_input_it_loaded(self):
        payload = sf.build()
        names = [i["name"] for i in payload["inputs"]]
        self.assertEqual(names, ["scan", "published dataset",
                                 "official calendar"],
                         "a from-disk build must record all three inputs")

    def test_passing_the_snapshot_in_drops_the_scan_record(self):
        """Documents WHY the caller must not pass it: provenance is honest
        about what it actually loaded, so a handed-in snapshot is correctly
        not recorded as a load. That is a feature — it just means the writer
        has to build from disk, like the gate does."""
        snap = sf.load_json(sf.path_for(sf.SNAPSHOT_REL))
        handed_in = [i["name"] for i in sf.build(snapshot=snap)["inputs"]]
        self.assertNotIn("scan", handed_in)
        self.assertNotEqual(sf.render_js(sf.build(snapshot=snap)),
                            sf.render_js(sf.build()),
                            "if these ever agree this guard is moot")

    def test_find_matches_builds_the_artifact_from_disk(self):
        """The actual guard, asserted against the real cli.py: the self-fill
        call inside `find-matches` must take no snapshot argument."""
        import ast
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)),
                            "automation", "cli.py")
        with open(path, encoding="utf-8") as f:
            tree = ast.parse(f.read(), filename=path)
        fn = next((n for n in ast.walk(tree)
                   if isinstance(n, ast.FunctionDef)
                   and n.name == "cmd_find_matches"), None)
        self.assertIsNotNone(fn, "cmd_find_matches disappeared from cli.py")
        calls = [n for n in ast.walk(fn)
                 if isinstance(n, ast.Call)
                 and isinstance(n.func, ast.Attribute)
                 and n.func.attr == "build"]
        self.assertTrue(calls, "find-matches no longer builds the site's "
                               "discovery layer at all")
        for call in calls:
            passed = {kw.arg for kw in call.keywords}
            self.assertNotIn(
                "snapshot", passed,
                "find-matches must call self_fill.build() with NO snapshot "
                "argument, so the artifact it writes is byte-identical to "
                "the one the validate step recomputes from disk")


class TestPlatform(unittest.TestCase):
    """Twitch broadcasts reach the site through the same layer YouTube ones
    do. The platform rides along only where it is informative."""

    @staticmethod
    def _twitch_candidate():
        row = candidate("2854348714",
                        "OWCS 2026 | Stage 2 Playoffs | Day 2 | NA vs EMEA")
        row["platform"] = "twitch"
        row["url"] = "https://www.twitch.tv/videos/2854348714"
        row["sources"] = ["twitch-videos"]
        row["channelRegistryId"] = "ow_esports_twitch"
        return row

    def test_a_twitch_broadcast_carries_its_platform_and_its_own_url(self):
        b = row_for(build([self._twitch_candidate()]), "2854348714")
        self.assertEqual(b["platform"], "twitch")
        self.assertEqual(b["url"], "https://www.twitch.tv/videos/2854348714")

    def test_a_youtube_broadcast_does_not_restate_the_default(self):
        """288 committed rows saying "youtube" is one constant repeated, not
        information — and it would make every YouTube-only scan rewrite the
        committed artifact."""
        b = row_for(build([candidate("YTONLY00001", "OWCS 2026 Day 1")]),
                    "YTONLY00001")
        self.assertNotIn("platform", b)

    def test_a_published_twitch_broadcast_joins_its_own_record(self):
        """Without a Twitch spelling in video_id_from_url the site would
        keep offering to process a match it had already published."""
        public = {
            "matches": [{
                "id": "m-tw",
                "streamUrl": "https://www.twitch.tv/videos/2854348714",
                "sources": [{"type": "vod",
                             "url": "https://www.twitch.tv/videos/2854348714"}],
            }],
            "captureRuns": [], "vodSources": [],
        }
        payload = sf.build(snapshot=snapshot([self._twitch_candidate()]),
                           public=public, calendar=CALENDAR, interval_hours=6)
        b = row_for(payload, "2854348714")
        self.assertEqual(b["state"], sf.STATE_PUBLISHED)
        self.assertEqual(b["matchId"], "m-tw")

    def test_the_twitch_vod_url_is_recognised_on_its_own(self):
        self.assertEqual(
            sf.video_id_from_url("https://www.twitch.tv/videos/2854348714"),
            "2854348714")
        # A channel page carries no VOD id, and must not yield one.
        self.assertIsNone(
            sf.video_id_from_url("https://www.twitch.tv/ow_esports"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
