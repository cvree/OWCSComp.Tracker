"""
icons.py — the spreadsheet's own pictures, as the site's icons.

The community sheet shows every team logo, hero, map, mode and role as an
embedded picture. The committed raw layer keeps only each picture's content
hash and the cell it sits in (workbook.image_anchors), which is enough to
know WHICH picture is which:

  * heroes — the Hero Index tab: a picture, its name in the cell below;
  * teams  — every match card: the logo beside each team code in the left
             panel, and the big logo on every map panel, next to the team
             the card names there;
  * maps   — every map panel: the picture under the map name;
  * modes  — the small icon beside each row of a card's map list;
  * roles  — the role icons the card layout already lists.

`build_index` turns the raw layer into {kind: {id: hash}} by majority vote
(a picture shared by several teams, e.g. a placeholder, is dropped), and
`write_icons` pulls exactly those pictures out of the xlsx bytes, scales
them down and writes assets/img/sheet/<kind>/<id>.webp plus the index the
site reads (assets/data/sheet_icons.v1.js). The bytes only exist in the
downloaded workbook, so `write_icons` runs where the download happens (the
sheet-sync workflow); `build_index` is offline and testable.
"""
from __future__ import annotations

import collections
import io
import json
import os
import posixpath
import zipfile
import hashlib
from typing import Any

from .aliases import AliasBook, norm
from .cards import CardLayout, find_blocks, hero_pictures, images_by_cell, _strip_team, _text, _val
from .workbook import grid

KINDS = ("teams", "heroes", "maps", "modes", "roles")
# Longest side, px, per kind: crisp at 2x for how big each is drawn.
MAX_PX = {"teams": 160, "heroes": 160, "maps": 640, "modes": 64, "roles": 64}
MIN_SHARE = 0.6          # a picture must name one thing at least this often


def _vote(votes: dict[str, collections.Counter]) -> dict[str, str]:
    """{hash: Counter(id)} -> {id: hash}. A hash goes to its majority id
    (dropped when no id has MIN_SHARE of its uses); each id keeps the
    hash it was seen with most."""
    best: dict[str, tuple[int, str]] = {}
    for h, c in votes.items():
        total = sum(c.values())
        cid, n = c.most_common(1)[0]
        if n / total < MIN_SHARE:
            continue
        if cid not in best or n > best[cid][0] or (n == best[cid][0] and h < best[cid][1]):
            best[cid] = (n, h)
    return {cid: h for cid, (_, h) in sorted(best.items())}


def build_index(raw: dict, aliases: AliasBook, layout_cfg: dict) -> dict[str, dict[str, str]]:
    """{kind: {id: picture hash}} from the committed raw workbook."""
    L = CardLayout(layout_cfg.get("matchCards") or {})
    team_v: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    map_v: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    mode_v: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    hero_v: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)

    pics = hero_pictures(raw, L)
    for h, name in pics["heroes"].items():
        res = aliases.hero(name)
        if res.resolved:
            hero_v[h][res.id] += 1
    if not L.enabled:
        return {"teams": {}, "heroes": _vote(hero_v), "maps": {}, "modes": {}, "roles": {}}

    def team_id(text: Any) -> str | None:
        t = _strip_team(L, text)
        if not t:
            return None
        return aliases.team(t).id

    code_cols = {"a": L.left.get("teamACode"), "b": L.left.get("teamBCode")}
    for sheet in raw.get("sheets") or []:
        g, _ = grid(sheet)
        blocks = find_blocks(g, L)
        if not blocks:
            continue
        imgs = images_by_cell(sheet)
        for b, _m in blocks:
            full = {"a": None, "b": None}
            for k in range(L.panel_count):
                p = L.panel0 + k * L.panel_step
                for side, ro in (("a", L.side["a"].get("team")), ("b", L.side["b"].get("team"))):
                    if ro:
                        full[side] = full[side] or _text(_val(g, b + ro[0], p + ro[1]))
            for side in ("a", "b"):
                tid = team_id(full[side])
                if not tid and code_cols[side]:
                    tid = team_id(_val(g, b + code_cols[side][0], code_cols[side][1]))
                if not tid:
                    continue
                # left panel: the logo two columns right of team A's code,
                # and two left of team B's (C..E, J..I in the real sheet)
                cc = code_cols[side]
                if cc:
                    c = cc[1] + 2 if side == "a" else cc[1] - 1
                    for h in imgs.get((b + cc[0], c)) or []:
                        team_v[h][tid] += 1
            for k in range(L.panel_count):
                p = L.panel0 + k * L.panel_step
                ta = team_id(_val(g, b + L.side["a"]["team"][0], p)) if L.side["a"].get("team") else None
                tb = team_id(_val(g, b + L.side["b"]["team"][0], p)) if L.side["b"].get("team") else None
                # the two big logos between the team names
                for ro, tid in ((L.side["a"]["team"][0] + 3, ta), (L.side["b"]["team"][0] - 4, tb)):
                    if tid:
                        for h in imgs.get((b + ro, p)) or []:
                            team_v[h][tid] += 1
                mro, mco = L.panel_cells.get("map", (None, None))
                if mro is not None:
                    name = _text(_val(g, b + mro, p + mco))
                    res = aliases.map(name) if name else None
                    if res and res.resolved:
                        for h in imgs.get((b + mro + 2, p + mco)) or []:
                            map_v[h][res.id] += 1
            mc = L.list_cols.get("map")
            lo, hi = L.list_rows
            if mc is not None:
                for r in range(b + lo, b + hi + 1):
                    name = _text(_val(g, r, mc))
                    res = aliases.map(name) if name else None
                    mode = aliases.map_modes.get(res.id) if res and res.resolved else None
                    if mode:
                        for h in imgs.get((r, mc - 1)) or []:
                            mode_v[h][mode] += 1

    roles: dict[str, str] = {}
    for h, role in sorted(pics["roles"].items()):
        roles.setdefault(role, h)
    return {"teams": _vote(team_v), "heroes": _vote(hero_v), "maps": _vote(map_v),
            "modes": _vote(mode_v), "roles": roles}


# ------------------------------------------------------------- the bytes
def media_by_hash(data: bytes) -> dict[str, tuple[str, bytes]]:
    """{hash: (extension, bytes)} for every picture in the xlsx — the same
    10-character sha1 prefix workbook.image_anchors records."""
    out: dict[str, tuple[str, bytes]] = {}
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        for name in z.namelist():
            if name.startswith("xl/media/"):
                b = z.read(name)
                out[hashlib.sha1(b).hexdigest()[:10]] = (posixpath.splitext(name)[1].lower(), b)
    return out


def _webp(blob: bytes, max_px: int) -> bytes | None:
    """Scale the picture so its longest side is at most max_px; WebP,
    alpha kept. None when it cannot be decoded."""
    import cv2
    import numpy as np
    img = cv2.imdecode(np.frombuffer(blob, np.uint8), cv2.IMREAD_UNCHANGED)
    if img is None:
        return None
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    h, w = img.shape[:2]
    s = max_px / max(h, w)
    if s < 1:
        img = cv2.resize(img, (max(1, round(w * s)), max(1, round(h * s))), interpolation=cv2.INTER_AREA)
    ok, enc = cv2.imencode(".webp", img, [cv2.IMWRITE_WEBP_QUALITY, 90])
    return enc.tobytes() if ok else None


def write_icons(data: bytes, index: dict, img_dir: str, js_path: str, *, rel_root: str) -> dict:
    """Write every indexed picture and the site's index. Returns counts."""
    media = media_by_hash(data)
    out: dict[str, dict[str, str]] = {k: {} for k in KINDS}
    missing = 0
    for kind in KINDS:
        d = os.path.join(img_dir, kind)
        os.makedirs(d, exist_ok=True)
        keep = set()
        for cid, h in sorted((index.get(kind) or {}).items()):
            if h not in media:
                missing += 1
                continue
            webp = _webp(media[h][1], MAX_PX[kind])
            if webp is None:
                missing += 1
                continue
            fn = cid.replace("/", "-") + ".webp"
            path = os.path.join(d, fn)
            old = open(path, "rb").read() if os.path.exists(path) else None
            if old != webp:
                with open(path, "wb") as f:
                    f.write(webp)
            keep.add(fn)
            out[kind][cid] = os.path.relpath(path, rel_root).replace(os.sep, "/")
        for fn in os.listdir(d):                 # a picture the sheet no longer has
            if fn.endswith(".webp") and fn not in keep:
                os.remove(os.path.join(d, fn))
    write_index_js(js_path, out)
    return {k: len(v) for k, v in out.items()} | {"missing": missing}


def write_index_js(js_path: str, out: dict) -> None:
    body = json.dumps(out, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    text = ("/* =====================================================================\n"
            "   OWCS Comp Tracker — sheet_icons.v1.js\n"
            "   GENERATED by pipeline/sheet_sync.py icons — do not hand-edit.\n"
            "   The community spreadsheet's own pictures (team logos, heroes, maps,\n"
            "   modes, roles), keyed by the ids the site uses.\n"
            "   ===================================================================== */\n"
            f"window.OWCS_SHEET_ICONS = {body};\n")
    os.makedirs(os.path.dirname(js_path), exist_ok=True)
    with open(js_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
