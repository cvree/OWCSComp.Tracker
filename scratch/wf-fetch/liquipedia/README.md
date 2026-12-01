# Liquipedia raw fetch: World Finals bracket

User-Agent and limits follow `config/liquipedia.json` (gzip, action=raw, never action=parse, ≥2.5 s between requests).

| When (UTC) | URL | Result | File |
|---|---|---|---|
| 2026-12-01T23:10:36Z | https://liquipedia.net/overwatch/index.php?title=Overwatch_Champions_Series/2026/World_Finals&action=raw | 200, 23,863 bytes | `world_finals.wiki` |
| 2026-12-01T23:10:45Z | https://liquipedia.net/overwatch/index.php?title=Overwatch_Champions_Series/2025/World_Finals&action=raw | **429 Rate Limited** (HTML block page, not saved) | none |

## Incomplete: Liquipedia rate-limited this IP

The second request, about 9 s after the first and within the terms, got Liquipedia's
"Rate Limited" page. The IP is probably shared and was already flagged. The block page
says an automated agent must not solve its CAPTCHA and must stop and tell the user, so
**no further Liquipedia requests were made**. These were not fetched:

- `world_finals_2025.wiki` (2025 World Finals page)
- `Template:Bracket/8L4DSSU8L2DSL1D` and the `Module:Brkts/...` data module behind it,
  which holds the per-match winner/loser routing

To finish, someone fetches these from an unblocked IP, one request every few seconds:
- https://liquipedia.net/overwatch/index.php?title=Template:Bracket/8L4DSSU8L2DSL1D&action=raw
- https://liquipedia.net/overwatch/index.php?title=Overwatch_Champions_Series/2025/World_Finals&action=raw
- then any module the template `#invoke`s (for example `Module:Brkts/Data/...`)

## What the 2026 page shows

The bracket call is `{{Bracket|Bracket/8L4DSSU8L2DSL1D|id=26WORLDFIN ...}}`. The page's own
HTML comments label each round. The template, which was not fetched, holds the authoritative routing:

| Match ids | Page comment |
|---|---|
| R1M1–R1M4 | Upper Bracket Round 1 (Bo3) |
| R2M1–R2M4 | Upper Bracket Quarterfinals |
| R4M1–R4M2 | Upper Bracket Semifinals |
| R6M1 | Upper Bracket Final |
| R2M5–R2M8 | Lower Bracket Round 1 (Bo3) |
| R3M1–R3M2 | Lower Bracket Round 2 |
| R4M3–R4M4 | Lower Bracket Quarterfinals |
| R5M1 | Lower Bracket Semifinals |
| R6M2 | Lower Bracket Final |
| R7M1 | Grand Final (Bo7) |

The format section says: "Top seed of each region starts in Round 2". There are 12 teams,
and Upper and Lower Round 1 are Bo3.
