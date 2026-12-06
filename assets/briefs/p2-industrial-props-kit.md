# Asset Brief: Industrial Props Kit

- **Asset ID:** `p2-industrial-props-kit`
- **Name:** Industrial Props Kit
- **Category:** `small-prop`
- **Production Phase:** `phase-2` (Core Buildings & Industrial Assets)
- **RTS Tile Footprint:** Modular yard props (0.6 m – 4.0 m)
- **Target Dimensions (m):** `3.6 × 2.6 × 1.8 m` (rests on `Y = 0`, forward `+X`)
- **Triangle Budget (LOD0):** `150–1,200`
- **Collider Type:** `cuboid`
- **Production Strategy:** `reuse`
- **Source Pack(s) & License:** Kenney City Kit (Industrial) 2.0 (CC0 1.0) + Kenney Factory Kit 3.0 (CC0 1.0) + Quaternius Modular SciFi MegaKit (CC0 1.0)
- **Visual Style Lock:** `docs/style/VISUAL_STYLE_LOCK.md` (v1 — locked; individual reference supplements master references)
- **Primary Master Style References:** `docs/style/references/crops/vehicles-yard-and-containers.png`, `docs/style/references/crops/props-solar-and-storage.png`

## Purpose & Gameplay Role

Reusable yard dressing, cargo staging, rooftop HVAC greebles, and storage clutter giving every industrial plot authentic RTS life.

## Appearance & Color Blocking (Locked REBOOT Tokens)

- **Primary structure (50–65%):** Matte off-white industrial hull (`concrete-light` `#E2E0DA`) and weathered poured concrete foundation (`concrete-mid` `#B8B4AC`).
- **Structural steel & framing (20–30%):** Neutral slate steel (`steel-mid` `#69747E`) and dark gunmetal framing (`steel-dark` `#3B4148`), roughness `0.72–0.82`, metalness `0.08–0.22`.
- **Functional accents (5–15%):** Safety amber (`safety-amber` `#E09F2D`), subtle warm rust (`accent-rust` `#9B5633`), utility teal (`accent-teal` `#4F949C`), and sparing muted tech cyan (`tech-cyan` `#48B9C7`) status indicators.
- **Silhouette & edges:** Crisp chamfered industrial bevels framed by REBOOT dark ink outlines (`ink-charcoal` `#24272B`).

## Planned Modifications & Production Plan

Bake normalized transforms (fixing Kenney 0.27 container node scale), fix Quaternius metallicFactor=1.0 to matte 0.14, remap shipping containers to REBOOT teal/amber/slate, and export individual instancing-ready GLBs with Meshopt compression.

---

## Gate 1 — Reference Image Approval (MANDATORY BEFORE 3D PRODUCTION)

- **Active Reference Image:** `assets/references/p2-industrial-props-kit/ref-v1.png`
- **Rejected Attempts (Preserved):** None
- **Gate 1 Status:** `Awaiting Reference Approval`
- **Approved Revision / Hash:** assets/references/p2-industrial-props-kit/ref-v1.png (sha256:05b618337743470b2f583515122b4aa82adca17f36ee369964807ab4e2c0dc09)
- **User Approval Notes:** Approved via Phase 2 Gate 1 Collective Visual Approval Board.
