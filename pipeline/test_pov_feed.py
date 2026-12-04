#!/usr/bin/env python3
"""Offline tests for pipeline/pov_feed.py (no network)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pov_feed as F  # noqa: E402

FAILS = []


def check(name, ok):
    print(("ok   " if ok else "FAIL ") + name)
    if not ok:
        FAILS.append(name)


XML = """<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
 <title>ObsSojourn</title>
 <entry>
  <yt:videoId>AAAAAAAAAAA</yt:videoId>
  <title>[ Proper ] Duplication Dynamo | Zeta Division vs Team Falcons | OWCS World Finals</title>
  <published>2026-12-03T22:00:14+00:00</published>
 </entry>
 <entry>
  <yt:videoId>not-an-id</yt:videoId>
  <title>bad id is skipped</title>
  <published>2026-12-03T22:00:14+00:00</published>
 </entry>
</feed>"""

got = F.parse_feed(XML)
check("parses one valid entry", len(got) == 1 and got[0]["id"] == "AAAAAAAAAAA")
check("normalises the time to UTC Z", got[0]["published"] == "2026-12-03T22:00:14Z")

old = [{"id": "BBBBBBBBBBB", "title": "old", "published": "2026-11-01T00:00:00Z", "duration": 600},
       {"id": "AAAAAAAAAAA", "title": "x", "published": "2026-12-03T22:00:14Z", "duration": 4529}]
merged = F.merge(old, got)
check("newest first", [v["id"] for v in merged] == ["AAAAAAAAAAA", "BBBBBBBBBBB"])
check("keeps a known duration the feed lacks", merged[0]["duration"] == 4529)
check("caps the list", len(F.merge(old, got, keep=1)) == 1)

js = F.render(merged, "2026-12-04T00:00:00Z")
check("renders the window global", js.startswith("/*") and "window.OWCS_POV_VODS = {" in js)

committed = F.read_existing()
check("the committed file reads back", len(committed) > 0 and all(F.VIDEO_ID.match(v["id"]) for v in committed))

if FAILS:
    print("%d failed" % len(FAILS))
    sys.exit(1)
print("all passed")
