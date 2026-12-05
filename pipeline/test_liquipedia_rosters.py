#!/usr/bin/env python3
"""
test_liquipedia_rosters.py — the event rosters behind the team dialog.

  * the {{TeamParticipants}} reader: players and their roles, staff, a
    bench player, a sub, a person linked under another page name;
  * the {{Infobox player}} reader: name, country and every stream channel
    turned into a working https link (CHZZK, SOOP, Bilibili live, ...);
  * the committed site file: every team of every event in the schedule
    has a roster, each with players, and every person it names exists;
  * the committed site file is what the committed Liquipedia read builds.

Run: python3 pipeline/test_liquipedia_rosters.py
"""
from __future__ import annotations

import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import liquipedia_rosters as R       # noqa: E402
import liquipedia_schedule as LS     # noqa: E402

FAILS = 0
DATA_RUN = os.environ.get("OWCS_DATA_RUN") == "1"


def check(ok: bool, what: str, soft: bool = False) -> None:
    global FAILS
    if ok:
        print("  ok   " + what)
    elif soft and DATA_RUN:
        print("  WARN " + what)
    else:
        FAILS += 1
        print("  FAIL " + what)


PAGE = """
==Participants==
{{TeamParticipants|showplayerinfo=true
|{{Opponent|Team Liquid
	|players={{Persons
		|{{Person|TR33|role=dps}}
		|{{Person|Attack|role=tank}}
		|{{Person|Vega|role=sup|played=false}}
		|{{Person|KIVIS|role=sup}}

		|{{Person|Casores|role=head coach|type=staff}}
		|{{Person|Danny|link=Danny (Canadian coach)|role=assistant coach|type=staff}}
		|{{Person|scissors|role=dps|status=sub|played=false}}
	}}
	|qualification={{Qualification|method=qual|page=X|placement=2}}
}}
}}
"""

INFOBOX = """{{Infobox player
|id=Stalk3r
|name=정학용
|romanized_name=Jeong Hak-yong
|country=South Korea
|twitch=ow_stalk3r
|soop=stalk3row
|chzzk=4fa8d17010a569f7739b611da4a6edd2
|bilibili live=4792266
|youtube=@Guxue8
|twitter=Stalk3r_OW
|history={{THA}}
}}"""


def test_parsers() -> None:
    print("parsers")
    teams = R.parse_participants(PAGE)
    check(len(teams) == 1 and teams[0]["team"] == "Team Liquid", "one team, named")
    ppl = {p["handle"]: p for p in teams[0]["people"]}
    check(len(ppl) == 7, "every person is read")
    check(ppl["TR33"]["role"] == "dps" and not ppl["TR33"]["staff"], "a player keeps their role")
    check(not ppl["Vega"]["played"], "a bench player is marked as not having played")
    check(ppl["Casores"]["staff"] and ppl["Casores"]["role"] == "head coach", "a coach is staff")
    check(ppl["Danny"]["page"] == "Danny (Canadian coach)", "a person linked under another page name")
    check(ppl["scissors"]["sub"], "a sub is marked")

    info = R.parse_infobox(INFOBOX)
    check(info["name"] == "Jeong Hak-yong" and info["local"] == "정학용", "romanized and local name")
    links = dict((ln["kind"], ln["url"]) for ln in info["links"])
    check(links.get("twitch") == "https://www.twitch.tv/ow_stalk3r", "Twitch link")
    check(links.get("chzzk") == "https://chzzk.naver.com/4fa8d17010a569f7739b611da4a6edd2", "CHZZK link")
    check(links.get("soop") == "https://ch.sooplive.co.kr/stalk3row", "SOOP link")
    check(links.get("bilibili") == "https://live.bilibili.com/4792266", "Bilibili live link")
    check(links.get("youtube") == "https://www.youtube.com/@Guxue8", "YouTube handle link")
    check(links.get("x") == "https://x.com/Stalk3r_OW", "X link")
    check(all(u.startswith("https://") for u in links.values()), "every link is https")


def read_site() -> dict | None:
    try:
        with open(R.OUT, encoding="utf-8") as f:
            src = f.read()
    except OSError:
        return None
    return json.loads(src[src.index("{"):src.rindex("}") + 1])


def test_committed() -> None:
    print("committed rosters")
    site = read_site()
    check(site is not None, "assets/data/rosters.v1.js exists")
    if not site:
        return
    import schedule_build as SB
    sched = SB.read_js_object(SB.OUT) or {}
    by_event: dict[str, set] = {}
    for m in sched.get("matches") or []:
        for t in (m.get("teamA"), m.get("teamB")):
            if t:
                by_event.setdefault(m["event"], set()).add(t)
    missing = [f"{ev}: {t}" for ev, ts in sorted(by_event.items()) for t in sorted(ts)
               if t not in (site["events"].get(ev) or {})]
    check(not missing, "every team of every event has a roster" + (" (missing " + ", ".join(missing) + ")" if missing else ""),
          soft=True)
    thin = [f"{ev}: {tid}" for ev, ts in site["events"].items() for tid, t in ts.items()
            if sum(1 for r in t["roster"] if not r.get("staff")) < 5]
    check(not thin, "every roster has at least five players" + (" (" + ", ".join(thin) + ")" if thin else ""), soft=True)
    ghosts = [r["p"] for ts in site["events"].values() for t in ts.values() for r in t["roster"]
              if r.get("p") and r["p"] not in site["people"]]
    check(not ghosts, "every person a roster names has an entry")
    urls = [ln[1] for p in site["people"].values() for ln in p.get("links") or []]
    check(all(u.startswith("https://") for u in urls), "every channel link is https")
    try:
        with open(R.RAW, encoding="utf-8") as f:
            raw = json.load(f)
    except (OSError, ValueError):
        check(False, "data/external/liquipedia/rosters.json exists")
        return
    built = R.build(raw, LS.load_config())
    check(json.dumps(built, sort_keys=True) == json.dumps(site, sort_keys=True),
          "the committed rosters.v1.js is what rosters.json builds (python3 pipeline/liquipedia_rosters.py --offline)",
          soft=True)


if __name__ == "__main__":
    test_parsers()
    test_committed()
    print(("FAILED: %d" % FAILS) if FAILS else "all passed")
    sys.exit(1 if FAILS else 0)
