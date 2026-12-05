#!/usr/bin/env python3
"""
liquipedia_rosters.py — who played each event, from Liquipedia.

Every OWCS event page on Liquipedia lists its teams with a
{{TeamParticipants}} block: each team's players with their role, its
coaches and managers, and who sat on the bench. Every player page has an
{{Infobox player}} with their name, country and the channels they stream
on (Twitch, CHZZK, SOOP, Bilibili, Douyu, Huya, YouTube, Kick).

This reads both and writes:

  * data/external/liquipedia/rosters.json — what Liquipedia says, as
    Liquipedia names it (team and page names), plus the fetch notes;
  * assets/data/rosters.v1.js (window.OWCS_ROSTERS) — the same rosters
    keyed by the schedule's event ids and the site's team ids, for the
    team dialog on the Matches page.

How (config/liquipedia.json has the API terms it keeps):

  1. list the pages under the configured prefixes and map each to an
     event the way liquipedia_schedule.py does (plus `rosterEvents`, for
     events the schedule importer has no use for, like the Pre-Season);
  2. read those pages' wikitext, 50 per request;
  3. read every person's page, 50 per request, following redirects;
  4. a team Liquipedia fills from its match data (`import=true`, the
     page lists only its staff) gets its players from the rendered page,
     one action=parse per page at most every 30 s, only for those pages.

`--offline` rebuilds the site file from rosters.json without fetching,
which is how the tests and a rebuild after an alias change run.

Usage:
  python3 pipeline/liquipedia_rosters.py              # fetch + write both files
  python3 pipeline/liquipedia_rosters.py --dry-run    # fetch, print, write nothing
  python3 pipeline/liquipedia_rosters.py --offline    # rebuild the site file only
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import html as htmllib
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import liquipedia_schedule as LS  # noqa: E402

ROOT = os.path.dirname(HERE)
RAW = os.path.join(ROOT, "data", "external", "liquipedia", "rosters.json")
OUT = os.path.join(ROOT, "assets", "data", "rosters.v1.js")

#: Liquipedia's player roles, as the site names them.
ROLE = {"dps": "Damage", "damage": "Damage", "sup": "Support", "support": "Support", "tank": "Tank",
        "flex": "Flex"}

#: Infobox keys for the places a person streams or posts, in the order the
#: dialog shows them, with the URL each handle makes. A value that is
#: already a URL is kept as it is.
LINKS = [
    ("twitch", "twitch", "https://www.twitch.tv/{}"),
    ("twitch2", "twitch", "https://www.twitch.tv/{}"),
    ("chzzk", "chzzk", "https://chzzk.naver.com/{}"),
    ("soop", "soop", "https://ch.sooplive.co.kr/{}"),
    ("afreeca", "soop", "https://ch.sooplive.co.kr/{}"),
    ("bilibili live", "bilibili", "https://live.bilibili.com/{}"),
    ("douyu", "douyu", "https://www.douyu.com/{}"),
    ("huya", "huya", "https://www.huya.com/{}"),
    ("kick", "kick", "https://kick.com/{}"),
    ("youtube", "youtube", None),
    ("youtube2", "youtube", None),
    ("twitter", "x", "https://x.com/{}"),
]
#: Country names as Liquipedia writes them -> ISO 3166 codes, for flags.
COUNTRY = {
    "Afghanistan": "af", "Algeria": "dz", "Argentina": "ar", "Armenia": "am", "Australia": "au", "Austria": "at",
    "Azerbaijan": "az", "Bahrain": "bh", "Bangladesh": "bd", "Belarus": "by", "Belgium": "be", "Bolivia": "bo",
    "Bosnia and Herzegovina": "ba", "Brazil": "br", "Brunei": "bn", "Bulgaria": "bg", "Cambodia": "kh", "Canada": "ca",
    "Chile": "cl", "China": "cn", "Colombia": "co", "Costa Rica": "cr", "Croatia": "hr", "Cyprus": "cy",
    "Czech Republic": "cz", "Czechia": "cz", "Denmark": "dk", "Dominican Republic": "do", "Ecuador": "ec", "Egypt": "eg",
    "El Salvador": "sv", "England": "gb", "Estonia": "ee", "Finland": "fi", "France": "fr", "Georgia": "ge",
    "Germany": "de", "Greece": "gr", "Guatemala": "gt", "Honduras": "hn", "Hong Kong": "hk", "Hungary": "hu",
    "Iceland": "is", "India": "in", "Indonesia": "id", "Iran": "ir", "Iraq": "iq", "Ireland": "ie", "Israel": "il",
    "Italy": "it", "Jamaica": "jm", "Japan": "jp", "Jordan": "jo", "Kazakhstan": "kz", "Kenya": "ke", "Kuwait": "kw",
    "Kyrgyzstan": "kg", "Latvia": "lv", "Lebanon": "lb", "Libya": "ly", "Lithuania": "lt", "Luxembourg": "lu",
    "Macau": "mo", "Malaysia": "my", "Malta": "mt", "Mexico": "mx", "Moldova": "md", "Mongolia": "mn",
    "Montenegro": "me", "Morocco": "ma", "Netherlands": "nl", "New Zealand": "nz", "Nicaragua": "ni", "Nigeria": "ng",
    "North Macedonia": "mk", "Northern Ireland": "gb", "Norway": "no", "Oman": "om", "Pakistan": "pk",
    "Palestine": "ps", "Panama": "pa", "Paraguay": "py", "Peru": "pe", "Philippines": "ph", "Poland": "pl",
    "Portugal": "pt", "Puerto Rico": "pr", "Qatar": "qa", "Romania": "ro", "Russia": "ru", "Saudi Arabia": "sa",
    "Scotland": "gb", "Serbia": "rs", "Singapore": "sg", "Slovakia": "sk", "Slovenia": "si", "South Africa": "za",
    "South Korea": "kr", "Korea": "kr", "Spain": "es", "Sri Lanka": "lk", "Sweden": "se", "Switzerland": "ch",
    "Syria": "sy", "Taiwan": "tw", "Thailand": "th", "Tunisia": "tn", "Turkey": "tr", "Türkiye": "tr",
    "Ukraine": "ua", "United Arab Emirates": "ae", "United Kingdom": "gb", "United States": "us", "USA": "us",
    "Uruguay": "uy", "Uzbekistan": "uz", "Venezuela": "ve", "Vietnam": "vn", "Wales": "gb", "Yemen": "ye",
}
#: Liquipedia's own flag codes that are not ISO codes.
FLAG = {"uk": "gb", "en": "gb", "sc": "gb", "wa": "gb", "kor": "kr", "usa": "us"}


# ------------------------------------------------------------ parsing
def _clean(v: str | None) -> str:
    v = LS.strip_markup(v)
    v = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", v)
    return re.sub(r"\s+", " ", v).strip()


def parse_participants(text: str) -> list[dict]:
    """Every team in every {{TeamParticipants}} block of a page."""
    teams = []
    for _, _, body in LS.templates(text, "TeamParticipants"):
        _, pos, _ = LS.split_params(body)
        for p in pos:
            for _, _, ob in LS.templates(p, "Opponent"):
                _, opos, named = LS.split_params(ob)
                name = _clean(named.get("template") or named.get("name") or (opos[0] if opos else ""))
                if not name or name.lower() in ("tbd", "tba"):
                    continue
                people = []
                for _, _, pb in LS.templates(named.get("players") or "", "Person"):
                    _, ppos, pn = LS.split_params(pb)
                    handle = _clean(pn.get("name") or (ppos[0] if ppos else ""))
                    if not handle:
                        continue
                    role = (pn.get("role") or "").strip().lower()
                    staff = (pn.get("type") or "").strip().lower() == "staff"
                    people.append({
                        "handle": handle,
                        "page": _clean(pn.get("link")) or handle,
                        "role": role,
                        "staff": staff,
                        "sub": (pn.get("status") or "").strip().lower() == "sub",
                        "former": (pn.get("status") or "").strip().lower() == "former",
                        "played": (pn.get("played") or "").strip().lower() != "false",
                        "flag": (pn.get("flag") or "").strip().lower() or None,
                    })
                teams.append({"team": name, "imported": (named.get("import") or "").strip().lower() == "true",
                              "people": people})
    return teams


def parse_infobox(text: str) -> dict | None:
    """{{Infobox player ...}} (or person) -> name, country, links."""
    found = LS.templates(text, r"Infobox (?:player|person|personality|coach)")
    if not found:
        return None
    _, _, named = LS.split_params(found[0][2])
    links, seen = [], set()
    for key, kind, fmt in LINKS:
        v = _clean(named.get(key))
        if not v:
            continue
        if re.match(r"https?://", v):
            url = v
        elif kind == "youtube":
            url = ("https://www.youtube.com/" + v) if v.startswith("@") else \
                ("https://www.youtube.com/channel/" + v) if v.startswith("UC") else \
                ("https://www.youtube.com/" + v.lstrip("/"))
        else:
            url = fmt.format(urllib.parse.quote(v.lstrip("@"), safe="/"))
        if url.lower() in seen:
            continue
        seen.add(url.lower())
        links.append({"kind": kind, "url": url})
    roles = _clean(named.get("roles") or named.get("role"))
    return {
        "id": _clean(named.get("id")) or None,
        "name": _clean(named.get("romanized_name")) or _clean(named.get("name")) or None,
        "local": _clean(named.get("name")) if named.get("romanized_name") else None,
        "country": _clean(named.get("country")) or None,
        "roles": roles or None,
        "status": _clean(named.get("status")) or None,
        "links": links,
    }


def parse_imported(html: str) -> dict[str, list[dict]]:
    """Players of the teams a rendered page fills from its match data:
    {team name: [{handle, page, role}]}. Read off the team cards'
    markup, which is all the API gives for those."""
    out: dict[str, list[dict]] = {}
    # Each team card opens with the team's name in a link; its people
    # follow as links to their pages, each after a role icon or label.
    for card in re.split(r'(?=<div[^>]*class="[^"]*team-participant-card[ "])', html)[1:]:
        tm = re.search(r'class="[^"]*team-participant-card__opponent[^"]*".*?<a[^>]*title="([^"]+)"', card, re.S) or \
            re.search(r'<a[^>]*title="([^"]+)"', card)
        if not tm:
            continue
        team = htmllib.unescape(tm.group(1)).strip()
        people = []
        for m in re.finditer(r'class="[^"]*team-participant-card__member[^"]*"(.*?)(?=class="[^"]*team-participant-card__member[ "]|$)',
                             card, re.S):
            blk = m.group(1)
            a = re.search(r'<a[^>]*href="/overwatch/([^"#?]+)"[^>]*>([^<]+)</a>', blk)
            if not a:
                continue
            role = re.search(r'title="(Tank|DPS|Damage|Support|Flex|Coach|Head Coach|Assistant Coach|Manager|Analyst)"', blk, re.I)
            r = (role.group(1).lower() if role else "")
            people.append({"handle": htmllib.unescape(a.group(2)).strip(),
                           "page": urllib.parse.unquote(a.group(1)).replace("_", " "),
                           "role": "dps" if r in ("dps", "damage") else "sup" if r == "support" else r,
                           "staff": r not in ("", "tank", "dps", "damage", "support", "flex"),
                           "sub": "is-sub" in blk or "Substitute" in blk, "former": False,
                           "played": "not-played" not in blk, "flag": None})
        if people:
            out[team] = people
    return out


# -------------------------------------------------------------- fetch
class Api(LS.Api):
    def people(self, titles: list[str]) -> dict[str, tuple[str, str]]:
        """{asked title: (resolved title, wikitext)}, following redirects."""
        out = {}
        for i in range(0, len(titles), 50):
            batch = titles[i:i + 50]
            d = self.get(action="query", prop="revisions", rvprop="content", rvslots="main",
                         redirects=1, titles="|".join(batch))
            q = d.get("query") or {}
            hop = {}
            for n in (q.get("normalized") or []) + (q.get("redirects") or []):
                hop[n["from"]] = n["to"]
            got = {}
            for p in q.get("pages") or []:
                revs = p.get("revisions") or []
                if revs:
                    slot = (revs[0].get("slots") or {}).get("main") or {}
                    got[p["title"]] = slot.get("content") or revs[0].get("content") or ""
            for t in batch:
                r, n = t, 0
                while r in hop and n < 5:
                    r, n = hop[r], n + 1
                if r in got:
                    out[t] = (r, got[r])
        return out

    def rendered(self, title: str) -> str:
        """A page's HTML: action=parse, which Liquipedia allows once per
        30 s. One try: a refusal is not retried (that only lengthens the
        wait Liquipedia asks for), the caller keeps its last read."""
        wait = 31 - (time.monotonic() - getattr(self, "last_parse", -1e9))
        if wait > 0:
            time.sleep(wait)
        wait = float(self.cfg.get("minIntervalSeconds") or 2.5) - (time.monotonic() - self.last)
        if wait > 0:
            time.sleep(wait)
        url = self.cfg["api"] + "?" + urllib.parse.urlencode(
            {"action": "parse", "page": title, "prop": "text", "format": "json", "formatversion": "2"})
        req = urllib.request.Request(url, headers={"User-Agent": self.cfg["userAgent"], "Accept-Encoding": "gzip"})
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                raw = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    raw = gzip.decompress(raw)
        finally:
            self.last = self.last_parse = time.monotonic()
        return ((json.loads(raw.decode("utf-8")).get("parse") or {}).get("text")) or ""


def event_of(title: str, cfg: dict) -> str | None:
    t = title.replace("_", " ")
    for rule in cfg.get("rosterEvents") or []:
        if re.search(rule["match"], t):
            return rule["event"]
    return LS.event_for_title(title, cfg)


def fetch(cfg: dict, old: dict | None) -> dict:
    api = Api(cfg)
    titles = []
    for prefix in cfg.get("prefixes") or []:
        titles += api.titles(prefix)
    mapped = {t: event_of(t, cfg) for t in sorted(set(titles))}
    mapped = {t: e for t, e in mapped.items() if e}
    pages = api.contents(sorted(mapped))

    events: dict[str, list[dict]] = {}
    imports: list[tuple[str, str]] = []
    for title in sorted(pages):
        found = parse_participants(pages[title][0])
        if not found:
            continue
        ev = mapped[title]
        rows = events.setdefault(ev, [])
        for t in found:
            t["page"] = title
            have = next((r for r in rows if r["team"] == t["team"]), None)
            if have:   # the same team on two pages of one event: one roster
                for p in t["people"]:
                    if not any(q["page"] == p["page"] for q in have["people"]):
                        have["people"].append(p)
                continue
            rows.append(t)
            if t["imported"] and sum(not p["staff"] for p in t["people"]) < 5:
                imports.append((title, t["team"]))

    wanted = sorted({p["page"] for rows in events.values() for t in rows for p in t["people"]})
    raw_people = api.people(wanted)
    # Teams whose players come from the page's match data.
    old_imports = (old or {}).get("imports") or {}
    got_imports: dict[str, dict[str, list[dict]]] = {}
    refused = False
    for title in sorted({t for t, _ in imports}):
        if refused:
            got_imports[title] = old_imports.get(title) or {}
            continue
        try:
            html = api.rendered(title)
            if os.environ.get("ROSTERS_HTML_DIR"):   # keep the page, to debug the card reader
                with open(os.path.join(os.environ["ROSTERS_HTML_DIR"], _slug(title) + ".html"), "w", encoding="utf-8") as f:
                    f.write(html)
            got_imports[title] = parse_imported(html)
        except Exception as exc:  # keep the last good read of that page
            print(f"[rosters] parse of {title} failed ({type(exc).__name__}: {exc}); keeping the last read",
                  file=sys.stderr)
            got_imports[title] = old_imports.get(title) or {}
            refused = True   # Liquipedia asked us to wait: no more parses this run
    for ev, rows in events.items():
        for t in rows:
            extra = (got_imports.get(t["page"]) or {}).get(t["team"]) or []
            for p in extra:
                if not any(q["page"] == p["page"] or q["handle"] == p["handle"] for q in t["people"]):
                    t["people"].append(p)

    # Players a rendered page added need their pages too.
    more = sorted({p["page"] for rows in events.values() for t in rows for p in t["people"]} - set(wanted))
    if more:
        raw_people.update(api.people(more))
        wanted = sorted(set(wanted) | set(more))
    people = {}
    for asked in wanted:
        hit = raw_people.get(asked)
        if not hit:
            continue
        info = parse_infobox(hit[1])
        if info:
            info["page"] = hit[0]
            people[asked] = info
    print(f"[rosters] {sum(len(r) for r in events.values())} team rosters in {len(events)} events; "
          f"{len(people)}/{len(wanted)} people have a page")
    missing = [w for w in wanted if w not in people]
    if missing:
        print(f"[rosters] no page: {', '.join(missing)}")
    return {"events": events, "people": people, "imports": got_imports}


# -------------------------------------------------------------- build
STREAMS_FILE = os.path.join(ROOT, "config", "player_streams.json")


def load_streams() -> dict:
    try:
        with open(STREAMS_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def load_teams():
    """The schedule's team resolver, so a roster lands on the same ids."""
    import schedule_build as SB
    series_doc = SB.read_js_object(SB.SERIES_JS) or {"series": []}
    known = {}
    for s in series_doc.get("series") or []:
        for t in (s.get("teamA"), s.get("teamB")):
            if t:
                known[t] = t
    sched = SB.read_js_object(SB.OUT) or {}
    for m in sched.get("matches") or []:
        for t in (m.get("teamA"), m.get("teamB")):
            if t:
                known[t] = t
    return SB.Teams(SB.load_aliases(), known), sched


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def build(raw: dict, cfg: dict) -> dict:
    teams, sched = load_teams()
    overrides = {(k.split("|", 1)[0] + "|" + k.split("|", 1)[1].lower()) if "|" in k else k.lower(): v
                 for k, v in (cfg.get("rosterTeams") or {}).items()}
    in_event: dict[str, set] = {}
    for m in sched.get("matches") or []:
        for t in (m.get("teamA"), m.get("teamB")):
            if t:
                in_event.setdefault(m["event"], set()).add(t)

    def bare(tid: str) -> str:
        return re.sub(r"^(x-)?(r-de-)?", "", tid)

    def team_id(name: str, ev: str) -> str | None:
        for key in (ev + "|" + name.lower(), name.lower()):
            if key in overrides:
                return overrides[key]
        here = in_event.get(ev, set())
        tid, _ = teams.resolve(name)
        if tid and (tid in here or not here):
            return tid
        # Teams the tracker only knows from the spreadsheet carry an x- id,
        # sometimes with a word more ("x-solus-victorem-crush"): the one
        # team of this event whose id starts with the name.
        s = _slug(name)
        near = [t for t in here if bare(t) == s or bare(t).startswith(s + "-") or s.startswith(bare(t) + "-")]
        if len(near) == 1:
            return near[0]
        return tid

    people_raw = raw.get("people") or {}
    people: dict[str, dict] = {}
    pid_of: dict[str, str] = {}
    for page, info in sorted(people_raw.items()):
        pid = _slug(info.get("page") or page)
        pid_of[page] = pid
        rec = {"name": info.get("name")}
        if info.get("local"):
            rec["local"] = info["local"]
        if info.get("country"):
            rec["country"] = info["country"]
            c = info["country"]
            rec["cc"] = COUNTRY.get(c) or (FLAG.get(c.lower(), c.lower()) if re.fullmatch(r"[A-Za-z]{2,3}", c) else None)
        if info.get("links"):
            rec["links"] = [[ln["kind"], ln["url"]] for ln in info["links"]]
        rec["wiki"] = "https://liquipedia.net/overwatch/" + urllib.parse.quote((info.get("page") or page).replace(" ", "_"), safe="/:()")
        people[pid] = {k: v for k, v in rec.items() if v}

    # Channels found by hand for people whose Liquipedia page has none
    # (config/player_streams.json, each with the page that shows it).
    # Liquipedia's own link for a platform wins over a hand-found one.
    for pid, extra in sorted((load_streams().get("people") or {}).items()):
        rec = people.setdefault(pid, {})
        have = {ln[0] for ln in rec.get("links") or []}
        add = [[k, u] for k, u in extra.get("links") or [] if k not in have and u.startswith("https://")]
        if add:
            order = {k: i for i, (_, k, _) in enumerate(LINKS)}
            rec["links"] = sorted((rec.get("links") or []) + add, key=lambda ln: order.get(ln[0], 99))

    # A team Liquipedia fills from match data that we could not read
    # (import=true and no rendered page yet) borrows its players from the
    # nearest event of the season where its page lists them; the site
    # file says which (`near`), and only admins see that.
    start = {e["id"]: (e.get("window") or [None])[0] or "" for e in sched.get("events") or []}
    listed: dict[str, list[tuple[str, list[dict]]]] = {}
    for ev, rows in (raw.get("events") or {}).items():
        for t in rows:
            if sum(not p["staff"] for p in t["people"]) >= 5:
                listed.setdefault(t["team"], []).append((ev, t["people"]))

    def day(ev: str) -> int:
        try:
            return dt.date.fromisoformat(start.get(ev) or "").toordinal()
        except ValueError:
            return 0

    events: dict[str, dict] = {}
    unresolved = []
    for ev, rows in sorted((raw.get("events") or {}).items()):
        out = {}
        for t in rows:
            tid = team_id(t["team"], ev)
            if not tid:
                unresolved.append(f"{ev}: {t['team']}")
                continue
            people_here, near = t["people"], None
            if t.get("imported") and sum(not p["staff"] for p in people_here) < 5 and listed.get(t["team"]):
                near, borrowed = min(listed[t["team"]], key=lambda x: (abs(day(x[0]) - day(ev)), x[0]))
                people_here = [p for p in borrowed if not p["staff"]] + [p for p in people_here if p["staff"]]
            roster = []
            for p in people_here:
                r = p.get("role") or ""
                pid = pid_of.get(p["page"]) or (_slug(p["page"]) if _slug(p["page"]) in people else None)
                row = {"h": p["handle"], "p": pid}
                if p.get("staff") or (r and r not in ROLE):
                    row["staff"] = r.title() if r else "Staff"
                else:
                    row["role"] = ROLE.get(r, "")
                if p.get("sub"):
                    row["sub"] = 1
                if not p.get("played", True):
                    row["dnp"] = 1
                if p.get("former"):
                    row["former"] = 1
                if p.get("flag") and not (pid in people and people[pid].get("cc")):
                    f = FLAG.get(p["flag"], p["flag"])
                    if re.fullmatch(r"[a-z]{2}", f):
                        row["flag"] = f
                roster.append({k: v for k, v in row.items() if v not in (None, "")})
            if tid in out:   # two Liquipedia names for one team: merge
                seen = {x["h"] for x in out[tid]["roster"]}
                out[tid]["roster"] += [x for x in roster if x["h"] not in seen]
            else:
                out[tid] = {"lp": t["team"], "roster": roster,
                            "src": "https://liquipedia.net/overwatch/" + urllib.parse.quote(t["page"].replace(" ", "_"), safe="/:()")}
                if near:
                    out[tid]["near"] = near
        events[ev] = out
    if unresolved:
        print("[rosters] no site id for: " + "; ".join(unresolved))
    used = {r.get("p") for ev in events.values() for t in ev.values() for r in t["roster"]}
    return {"meta": {"schema": "rosters.v1", "source": "Liquipedia (CC BY-SA 3.0)",
                     "fetchedAt": raw.get("fetchedAt")},
            "events": events,
            "people": {k: v for k, v in people.items() if k in used}}


def write_raw(doc: dict) -> bool:
    old = None
    try:
        with open(RAW, encoding="utf-8") as f:
            old = json.load(f)
    except (OSError, ValueError):
        pass
    body = {k: doc[k] for k in ("events", "people", "imports")}
    if old and {k: old.get(k) for k in body} == body:
        print("[rosters] Liquipedia unchanged")
        return False
    os.makedirs(os.path.dirname(RAW), exist_ok=True)
    out = {"_readme": "Written by pipeline/liquipedia_rosters.py from Liquipedia (CC BY-SA 3.0). "
                      "Do not hand-edit; team-name fixes go in config/liquipedia.json `rosterTeams`.",
           "fetchedAt": dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat(), **body}
    with open(RAW, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1, sort_keys=True)
        f.write("\n")
    return True


def write_site(doc: dict) -> bool:
    body = json.dumps(doc, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    text = ("/* =====================================================================\n"
            "   OWCS Comp Tracker — rosters.v1.js  (GENERATED by pipeline/liquipedia_rosters.py)\n"
            "   Who played each event: players, coaches and their stream channels,\n"
            "   from Liquipedia (CC BY-SA 3.0). Do not hand-edit.\n"
            "   ===================================================================== */\n"
            "window.OWCS_ROSTERS = " + body + ";\n")
    try:
        with open(OUT, encoding="utf-8") as f:
            if f.read() == text:
                print("[rosters] site file unchanged")
                return False
    except OSError:
        pass
    with open(OUT, "w", encoding="utf-8") as f:
        f.write(text)
    n = sum(len(v) for v in doc["events"].values())
    print(f"[rosters] wrote {OUT} ({n} team rosters, {len(doc['people'])} people)")
    return True


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Event rosters and stream links from Liquipedia")
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--offline", action="store_true", help="rebuild the site file from rosters.json")
    ap.add_argument("--interval", type=float, help="seconds between requests (default: config, 2.5)")
    args = ap.parse_args(argv)
    cfg = LS.load_config()
    if args.interval:
        cfg["minIntervalSeconds"] = max(args.interval, float(cfg.get("minIntervalSeconds") or 2.5))
    old = None
    try:
        with open(RAW, encoding="utf-8") as f:
            old = json.load(f)
    except (OSError, ValueError):
        pass
    if not args.offline:
        try:
            raw = fetch(cfg, old)
        except Exception as exc:
            print(f"[rosters] fetch FAILED: {type(exc).__name__}: {exc} — the last good file stays", file=sys.stderr)
            return 2
        if args.dry_run:
            for ev, rows in sorted(raw["events"].items()):
                for t in rows:
                    print(f"{ev:<34} {t['team']:<24} " + ", ".join(p["handle"] for p in t["people"]))
            return 0
        write_raw(raw)
    try:
        with open(RAW, encoding="utf-8") as f:
            raw = json.load(f)
    except (OSError, ValueError):
        print(f"[rosters] no {RAW} yet: run without --offline first", file=sys.stderr)
        return 2
    write_site(build(raw, cfg))
    return 0


if __name__ == "__main__":
    sys.exit(main())
