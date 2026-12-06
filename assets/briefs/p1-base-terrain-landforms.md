# Asset Brief: Base Terrain & Landforms Kit

- **Asset ID:** `p1-base-terrain-landforms`
- **Name:** Base Terrain & Landforms Kit
- **Deliverable Type:** **Procedural Terrain Heightfield Rules + 3D Modular Cliff/Embankment Ledges (GLB)**
- **Category:** `environment`
- **Production Phase:** `phase-1` (Terrain & Natural Environment)
- **Triangle Budget (LOD0):** `400–2,000` per modular cliff/embankment piece
- **Overall Dimensions (m):** Aligned to `4.0 × 4.0 m` RTS tiles; embankment height `1.5–3.0 m`; rests on `Y = 0`, faces `+X`
- **Collider Type:** `trimesh` (for impassable cliff ledges) / heightfield (for walkable terrain)
- **Visual Style Lock:** `docs/style/VISUAL_STYLE_LOCK.md` (v1 — locked; individual reference supplements master references)
- **Primary Style Reference:** `docs/style/references/02-outpost-ruins.jpg`, `docs/style/references/01-base-overview.webp`, `docs/style/references/crops/terrain-and-roads.png`
- **Source / Licensing:** `Original (Kiln + Procedural Terrain)`

## Purpose & Gameplay Role

Establishes the navigable RTS playfield: broad flat buildable plains (`4 m` tile grid) framed by gentle natural elevation changes, stepped rocky embankments, and impassable low cliff ridges that define tactical choke points without obstructing isometric camera visibility.

## Appearance & Color Blocking

- **Primary massing (55–65%):** Dry olive-sage grass (`ground-grass` `#95A068`) on flat tops and warm sandy earth (`ground-dirt` `#C9AE7E`) on worn paths and slope transitions.
- **Exposed rock faces (25–35%):** Weathered stone/earth (`ruin-concrete` `#8E8477` and `concrete-mid` `#B5AEA0`) with stepped horizontal strata and crisp matte planes.
- **Line & crevice readability (5–10%):** Subtle charcoal sketch-like crevice shading (`ink-charcoal` `#24272B`) along rock ledges for isometric clarity.
- **Material role:** `matte-terrain` (roughness `0.95`, metalness `0.0`). Zero glossy sheen.

## Variants & Components

| Component | Deliverable Type | Dimensions (m) | Notes |
| --- | --- | --- | --- |
| Buildable Plain & Gentle Hillock | Procedural Terrain Heightfield | Continuous (`4 m` grid) | Smooth, low-noise elevation keeping buildings grounded cleanly |
| `cliff_ledge_straight` | 3D Model (Kiln GLB) | `4.0 × 2.0 × 2.5` | Stepped stratified rock/earth embankment, flat grass cap |
| `cliff_ledge_corner_outer` | 3D Model (Kiln GLB) | `4.0 × 2.0 × 4.0` | 90° outer corner embankment |
| `cliff_ledge_corner_inner` | 3D Model (Kiln GLB) | `4.0 × 2.0 × 4.0` | 90° inner corner embankment |
| `terrain_ramp_slope` | 3D Model / Heightfield | `4.0 × 2.0 × 4.0` | Walkable sandy-dirt ramp connecting elevation tiers |

## Functional Requirements

- Steep embankments (`> 40°`) clearly read as impassable RTS obstacles; ramps clearly read as walkable vehicle/unit paths.
- Flat top edges meet `Y = 2.0 m` cleanly and base edges seat at `Y = 0` with slight skirt overhang (`-0.2 m`) to prevent terrain seams.

---

## Gate 1 — Reference Image Approval (MANDATORY BEFORE MODELING)

- **Active Reference Image:** `assets/references/p1-base-terrain-landforms/ref-v1.png`
- **Rejected Attempts (Preserved):** None
- **Gate 1 Status:** `Awaiting Reference Approval`
- **Approved Revision / Hash:** Pending
- **User Approval Notes:** Pending
