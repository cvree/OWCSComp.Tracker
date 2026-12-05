# Deliberate choices, not findings

Impeccable's detector and critique flag these. They stay, for the reasons
given. Everything else it flags is a real finding.

- **side-tab on `.hero__face::after`, `.mr-hero__face::after`,
  `.tc-hero__face::after`**: the strip under a hero portrait is the hero's
  role colour (Tank, Damage, Support). It is data, read at a glance across
  a comp, not decoration. Marked inline in assets/css/owcs.css.
- **side-tab on `.slab`**: the on-air slab is the section marker of the
  broadcast package (docs/DESIGN.md, direction A).
- **side-tab on `.ms-seg`**: on the map timeline the edge marks where a
  hero's segment starts on the time axis.
- **dark-glow on the S-tier hero cards (`.hm-hero`)**: docs/DESIGN.md keeps
  their role-coloured glow on purpose: "that glow is the heroes'
  personality".
- **hero-eyebrow-chip**: the small tracked-caps line above each page title
  is the broadcast-package label with its lime slab, part of the brand
  (docs/DESIGN.md). One per page, never a second chip.
- **low-contrast "#f5f9fc on #218ffe" on index.html and the page heads**:
  the white text on lead blue is the large section titles (1.6rem and up,
  800 weight) and the h1, which pass WCAG's 3:1 large-text floor at 3.1:1;
  the linter applies 4.5:1 because it cannot resolve the `clamp()` size.
  One instance is the visually hidden h1, which is never drawn. Small
  text on blue is navy (5.4:1). Measured in `test_design_rules`.
- **cramped-padding on the zone sections (`section.band.zone`)**: a zone
  paints the full window width with a pseudo-element; its own background
  colour is the same blue, ice or navy, set so static tools read the
  right background. The content's inset is the page shell's gutter, not
  the section's padding.
- **dark-glow (#2ee8bd) on the S-tier badge**: the mint glow is the S
  tier's mark (docs/DESIGN.md rule 0), the same deliberate glow the
  emerald badge had before.
