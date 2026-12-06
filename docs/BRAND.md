# StatSparrow · Nerd Visor

![StatSparrow Nerd Visor](../assets/img/brand/mark.svg)

StatSparrow is the name of the independent OWCS composition tracker. **Nerd Visor**
is its chosen mark: a forward-facing sparrow silhouette with a squared mint
analysis visor. The angled beak gives it speed, the square visor suggests reading
the match, and the three wing dots suggest data without needing to survive in a
browser tab.

## Palette and use

| Role | Value | Use |
| --- | --- | --- |
| Electric blue | `#218FFE` | Bird body and the site's focal blue |
| Midnight navy | `#071A2D` | Background, negative-space wing, text on blue |
| Electric mint | `#2EE8BD` | Bird's visor and three data points; UI selection and S tier |
| Warm amber | `#FFC47A` | Sparing live or featured accents |
| Ice white | `#F5F9FC` | Text, visor glint, light-ground contrast |

The full-colour bird uses blue, navy and mint. It has no silhouette borrowed from a
game publisher or platform. Descriptive page titles keep “OWCS Comp Tracker”
so returning readers can identify the product.

## Small-size rule

The favicon keeps the pointed crown, triangular beak and mint square visor.
Its three wing dots disappear at 32 px and below; there is no fine line, text
or extra badge to decode at 16 × 16. The default mark has a transparent
background; the 180 px touch icon has a navy tile for a predictable home-screen
appearance. The browser links both SVG and ICO icons, in that order of
progressive capability. Render the icon at 16 px on light and navy tabs before
changing its geometry.

## Files and maintenance

`python3 desktop/build_icon.py` generates every icon from one geometry.
`python3 desktop/build_icon.py --check` verifies the committed outputs.

| File | Purpose |
| --- | --- |
| `assets/img/favicon.svg` | Small-size browser tab |
| `assets/img/favicon.ico` | ICO fallback |
| `assets/img/brand/mark.svg` | Full-colour standalone icon |
| `assets/img/brand/mark-blue.svg` | Blue monochrome stamp |
| `assets/img/brand/mark-ice.svg` | Ice-white monochrome stamp |
| `assets/img/brand/apple-touch-icon.png` | 180 px navy touch tile |
| `desktop/assets/owcs.ico` | Windows installer and executable |
| `desktop/assets/owcs.png` | Tray and desktop controls |

The shared header and footer use the identical full-colour paths in
`assets/js/app/shell.js`; `pipeline/test_brand.py` checks their equality with
the generator. Keep the brand as a single word in the lockup: blue **Stat**,
ice-white **Sparrow**, with “OWCS stats · every comp” below on wide screens.

## Rollout and review

1. Review the header and favicon on both desktop and mobile, including a 16 px
   browser tab on a light and a navy background.
2. Run icon verification, the site design checks and JavaScript syntax checks.
3. Publish the branch after the review, then inspect GitHub Pages on a phone and
   a desktop browser. Keep the old URL and existing analytics/data paths.
4. Replace social previews and documentation screenshots when new assets are
   prepared; use the same mark and palette rather than redrawing the bird.
