"""
team_regions.py — where each team is FROM, as the sheet's own team index
tabs say.

The Partner / Non-Partner / Old Team Index tabs group every team under a
region heading in column C ('North America', 'EMEA', 'Asia - Korea',
'China', 'South America', ...). A region filter on the site is about the
team, not the venue: a Korean team's maps at an international LAN are
Korean maps. Match regions alone cannot say that for a team that has only
played LANs, so the index is read here.

A heading that is not one home region ('Asia' on the partner tab, which
mixes Korea, Japan and Pacific; 'South America') assigns nothing.
"""
from __future__ import annotations

import re
from typing import Any

from .aliases import AliasBook
from .workbook import grid

HOME = ("na", "emea", "korea", "japan", "china", "pacific")
TAB = re.compile(r"team index", re.I)
HEADING_COL = 2                       # column C
SUFFIX = re.compile(r"\s*(?:\[[^\]]*\]+|\[?\s*\d+\s*-\s*\d+\s*\]+)\s*$")
NOT_A_TEAM = re.compile(r"(\bban\b|\bwins!?$|^map\b|^series\b|logos$)", re.I)


def _heading(aliases: AliasBook, text: str) -> str | None:
    part = text.split(" - ")[-1]
    res = aliases.region(part)
    return res.id if res.resolved and res.id in HOME else None


def team_regions(raw: dict, aliases: AliasBook) -> dict[str, str]:
    """{team id: home region} from every team index tab. The first tab
    that places a team wins (Partner, then Non-Partner, then Old)."""
    out: dict[str, str] = {}
    for sheet in raw.get("sheets") or []:
        if not TAB.search(sheet["name"]):
            continue
        g, _ = grid(sheet)
        region: str | None = None
        headed = False
        for row in g:
            h = row[HEADING_COL] if len(row) > HEADING_COL else None
            if isinstance(h, str) and h.strip() and "logo" not in h.lower():
                region = _heading(aliases, h.strip())
                headed = True
                continue
            if not headed or region is None:
                continue
            for c, v in enumerate(row):
                if c <= HEADING_COL or not isinstance(v, str):
                    continue
                if not SUFFIX.search(v) or NOT_A_TEAM.search(v):
                    continue
                name = SUFFIX.sub("", v).strip()
                if not name:
                    continue
                tid = aliases.team(name).id
                if tid and tid not in out:
                    out[tid] = region
    return dict(sorted(out.items()))
