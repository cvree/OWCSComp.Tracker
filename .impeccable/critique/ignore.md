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
