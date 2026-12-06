# StatSparrOW: the brand

The site is **StatSparrOW**, served at <https://cvree.github.io/StatSparrOW/>
from the `cvree/StatSparrOW` repository. The wordmark in the header and footer
reads **STATSPARROW**, one word, tracked tight; STAT is a shade lighter. OWCS is what the statistics are about and still appears in
descriptions ("StatSparrOW — OWCS meta"), never as the product's name.

One mark, everywhere: the browser tab, the header, the footer, the home-screen
icon, the Windows installer, the tray and the control room.

![The mark](../assets/img/brand/statsparrow.svg)

## What it is

A mint sparrow in profile, facing right: a two-point crown, a navy beak, an
angular electric-blue visor with one mint square glint, a navy wing drawn as a
rising arrow, and a blue tail. The rising arrow is the stats; the visor is the
OWCS player; the sparrow is the name.

The authority is the owner's transparent artwork (2026-12-06). The SVG is a
redraw of it, traced point by point and tidied, not a reinterpretation. The
character sheet of emotions shows the same mascot posed; it is not the logo.
The older five-slot mark and the blue-bodied bird from PR #124 are retired.

## Colour and contrast

Four colours, all site tokens (`assets/css/owcs.css`), nothing else:

| Part | Colour | Token |
| --- | --- | --- |
| body, crown, glint | mint `#2EE8BD` | `--mint` |
| lens, tail | electric blue `#218FFE` | `--blue`, `--accent` |
| wing, beak, visor frame, strap | navy `#071A2D` | `--navy`, `--accent-ink` |
| keyline on dark grounds | ice white `#F5F9FC` | `--ice` |

The artwork's own colours (`#26E2B6`, `#0B81FB`, `#081E32`) were snapped to
these tokens. Flat, the bird has two contrast problems: mint fades into a
light ground (1.5:1 on ice), and the navy beak and visor edge vanish into the
site's navy chrome. So the mark carries a **keyline** round its whole
silhouette, a round-joined stroke grown from the union of every outer shape:

- **navy** on light and lead-blue grounds (`statsparrow.svg`): 17:1 on ice,
  5.4:1 on blue;
- **ice** on navy and black grounds (`statsparrow-on-dark.svg`, the header and
  footer): 17:1 on `--bg-deep`.

Inside the bird, navy wing on mint body is 11:1. The keyline only grows the
silhouette; the shape is the artwork's.

## Two drawings

| | Detail | Small |
| --- | --- | --- |
| Used at | 48 px and up, every SVG but the favicon | 32 px and down, the favicon, the header and footer |
| Bird height | 54 of 64 units | 52 of 64 units |
| Keyline | 3 units | 5 units |
| Visor | lens with a mint glint | bigger lens, no glint |
| Beak, strap | as traced | a touch heavier |

At 16 px the crown, beak, blue visor, rising wing and blue tail all still read;
`pipeline/test_brand.py` checks that each colour is still there. Raster icons
(the `.ico` files and the tray PNG) add a hairline navy rim outside the ice
keyline, so they hold an edge on a light Explorer window and a dark taskbar
alike. The SVG favicon instead swaps its keyline: navy on light browser
chrome, ice under `prefers-color-scheme: dark`.

## The lockup

The sparrow, then the name in Saira Condensed caps, tracked +0.045em:
**STAT** a shade back (`--tx-2`), **SPARROW** in full white. The sparrow is
34 px in the header and 26 px in the footer, on no tile. The control room and
setup page use the same lockup with `owcs.png`.

## Files

`python3 desktop/build_icon.py` writes every one of these. `--check` (run by
the tests and the Windows build) fails if any of them drifts from it.

| File | Used for |
| --- | --- |
| `assets/img/brand/statsparrow.svg` | primary mark, navy keyline, for light and blue grounds |
| `assets/img/brand/statsparrow-on-dark.svg` | ice keyline, for navy and black grounds |
| `assets/img/brand/statsparrow-flat.svg` | the artwork's flat colours, no keyline (print, large sizes on mid grounds) |
| `assets/img/favicon.svg` | the browser tab, every page (small drawing, keyline follows the colour scheme) |
| `assets/img/favicon.ico` | 16, 32, 48 px, for browsers without SVG icons |
| `assets/img/brand/apple-touch-icon.png` | iOS / Android home screen, 180 px, full bleed on navy with a blue glow |
| `desktop/assets/owcs.ico` | installer and executable, 16 to 256 px |
| `desktop/assets/owcs.png` | tray, control room, setup |

The header and footer draw the small drawing inline (`BRAND_MARK` in
`app/shell.js`); `pipeline/test_brand.py` holds that copy to the generator.

Every page's head carries `application-name`, `apple-mobile-web-app-title` and
`og:site_name` set to StatSparrOW, and a title ending "— StatSparrOW".

## Not renamed

The repository, the GitHub Pages URL, data identifiers, `localStorage` keys,
the visit-counter namespace and the Windows application's install folder,
credential vault and installer name (`OWCS Comp Tracker`) keep their names, so
nothing already installed or stored breaks. Code comments that open each file
still say OWCS Comp Tracker.

## Previews

`docs/screenshots/statsparrow-brand-sheet.png` (the mark on ice, blue, navy and
white, favicon sizes at real pixels and zoomed, the home-screen icon) and
`statsparrow-site.jpg` / `statsparrow-site-phone.jpg` (the Meta page header).
