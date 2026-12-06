# Asset Brief: Ground Transitions & Edges Pack

- **Asset ID:** `p1-ground-transitions-edges`
- **Name:** Ground Transitions & Edges Pack
- **Deliverable Type:** **Tileable Blend Masks, Road/Path Ribbons & Ground Edge Decals (2D/Shader — No Heavy 3D Mesh)**
- **Category:** `environment`
- **Production Phase:** `phase-1` (Terrain & Natural Environment)
- **Resolution & Scale:** `1024 × 1024 px` alpha-masked painterly edge decals / splat masks aligned to `4.0 m` RTS tiles
- **Collider Type:** `none` (visual ground overlay)
- **Visual Style Lock:** `docs/style/VISUAL_STYLE_LOCK.md` (v1 — locked; individual reference supplements master references)
- **Primary Style Reference:** `docs/style/references/01-base-overview.webp`, `docs/style/references/03-industrial-yard.webp`, `docs/style/references/04-reboot-hub-hero.jpg`
- **Source / Licensing:** `Original (Hand-Painted Decals & Splat Masks)`

## Purpose & Gameplay Role

Eliminates harsh geometric seams between ground materials (meadow grass, sandy dirt roads, cleared construction yards, and rock embankments) so the world reads like the cohesive hand-painted RTS environments in the locked master screenshots.

## Transition & Edge Variants (4 Types)

| Variant | Deliverable Type | Use Case | Visual Character |
| --- | --- | --- | --- |
| `edge_grass_to_dirt` | Splat / Alpha Blend Strip | Meadow grass meeting dirt roads & base yards | Soft feathered painterly edge with wispy dry grass tufts overlapping sandy dirt |
| `decal_dirt_road_tracks` | Tileable Path Ribbon | Vehicle & foot traffic routes between buildings | Subtle compacted wheel ruts (`#B89A6A`) with lighter dusty center (`#C9AE7E`) and soft edges |
| `edge_build_pad_border` | Ground Edge Decal | Around `8×8 m` and `12×12 m` building concrete pads | Grounded dust-and-gravel apron blending concrete foundations into grass/dirt |
| `edge_slope_erosion` | Splat / Decal Overlay | Base and crest of rocky embankments & cliffs | Scattered fine grit, subtle wash lines, and softened shadow transition |

## Material Standards

- **Material role:** `matte-terrain` (`roughness: 0.95`, `metalness: 0.0`, alpha-blended).
- Keep contrast gentle so unit selection rings (`#5CC25C`) and building silhouettes remain dominant.

---

## Gate 1 — Reference Image Approval (MANDATORY BEFORE TEXTURE PRODUCTION)

- **Active Reference Image:** `assets/references/p1-ground-transitions-edges/ref-v1.png`
- **Rejected Attempts (Preserved):** None
- **Gate 1 Status:** `Awaiting Reference Approval`
- **Approved Revision / Hash:** Pending
- **User Approval Notes:** Pending
