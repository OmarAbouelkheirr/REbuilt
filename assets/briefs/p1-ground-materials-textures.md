# Asset Brief: Ground Materials & Textures Pack

- **Asset ID:** `p1-ground-materials-textures`
- **Name:** Ground Materials & Textures Pack
- **Deliverable Type:** **Tileable 2D Textures & Terrain Shader Materials (No 3D Mesh)**
- **Category:** `environment`
- **Production Phase:** `phase-1` (Terrain & Natural Environment)
- **Resolution & Tiling:** `1024 × 1024 px` seamless tileable albedo + subtle roughness/height maps, mapped at `1 tile = 4.0 × 4.0 m` (or `8.0 × 8.0 m` macro tile to prevent repetition)
- **Collider Type:** `none` (surface material)
- **Visual Style Lock:** `docs/style/VISUAL_STYLE_LOCK.md` (v1 — locked; individual reference supplements master references)
- **Primary Style Reference:** `docs/style/references/01-base-overview.webp`, `docs/style/references/02-outpost-ruins.jpg`, `docs/style/references/04-reboot-hub-hero.jpg`
- **Source / Licensing:** `Original (Hand-Painted Seamless Textures)`

## Purpose & Gameplay Role

Provides the low-contrast, hand-painted matte ground surfaces that keep REBOOT's buildings, vehicles, and units immediately readable from the orthographic isometric RTS camera. Ground textures must never compete visually with gameplay silhouettes.

## Material Variants (4 Seamless Tileable Surfaces)

| Variant | Base Token | Hex Anchor | Surface Character |
| --- | --- | --- | --- |
| `mat_ground_meadow_grass` | `ground-grass` | `#95A068` | Dry olive-sage temperate grass with soft painterly tonal patches and tiny understated blade strokes |
| `mat_ground_sandy_dirt` | `ground-dirt` | `#C9AE7E` | Warm compacted sandy earth for paths, yards, and base clearings; subtle dust variation |
| `mat_ground_dry_scrub` | `ground-grass` / `ground-dirt` | `#A69E70` | Transitional sparse grass over dry ochre earth for outskirts and ruin zones |
| `mat_ground_weathered_gravel` | `ruin-concrete` / `concrete-mid` | `#8E8477` | Compacted stony earth and fine grit near cliffs, embankments, and industrial pads |

## Material Standards

- **Material role:** `matte-terrain` (`roughness: 0.95`, `metalness: 0.0`).
- **Visual discipline:** Hand-painted semi-realistic stylized finish, low spatial frequency, zero photorealistic noise, zero visible grid seams when tiled `4×4` across the map.

---

## Gate 1 — Reference Image Approval (MANDATORY BEFORE TEXTURE PRODUCTION)

- **Active Reference Image:** `assets/references/p1-ground-materials-textures/ref-v1.png`
- **Rejected Attempts (Preserved):** None
- **Gate 1 Status:** `Awaiting Reference Approval`
- **Approved Revision / Hash:** Pending
- **User Approval Notes:** Pending
