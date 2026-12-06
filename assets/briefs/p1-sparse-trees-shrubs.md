# Asset Brief: Sparse Trees & Larger Shrubs Kit

- **Asset ID:** `p1-sparse-trees-shrubs`
- **Name:** Sparse Trees & Larger Shrubs Kit
- **Deliverable Type:** **3D Models (Instanced Prop Kit — GLB)**
- **Category:** `environment`
- **Production Phase:** `phase-1` (Terrain & Natural Environment)
- **Triangle Budget (LOD0):** `400–1,600` triangles per tree; `150–500` triangles per shrub
- **Overall Dimensions (m):** Trees `3.8–6.2 m` tall (relative to `1.8 m` human unit); shrubs `0.9–1.5 m` tall; rests on `Y = 0`
- **Collider Type:** `hull` (trees are obstacles / harvestable wood sources; small shrubs `none` or light `hull`)
- **Visual Style Lock:** `docs/style/VISUAL_STYLE_LOCK.md` (v1 — locked; individual reference supplements master references)
- **Primary Style Reference:** `docs/style/references/04-reboot-hub-hero.jpg`, `docs/style/references/01-base-overview.webp`, `docs/style/references/02-outpost-ruins.jpg`
- **Source / Licensing:** `Original (Kiln)`

## Purpose & Gameplay Role

Provides sparse, resilient post-collapse trees and hardy shrubs that frame map borders, road edges, and ruined districts without turning the RTS map into a dense forest that hides units. Trees also serve as readable wood/timber landmarks.

## Variants (5 3D Models)

| Variant | Dimensions (W × H × D m) | Silhouette & Color Blocking |
| --- | --- | --- |
| `tree_broadleaf_medium` | `3.8 × 5.8 × 3.8` | Weathered grey-brown trunk (`#6F6254`), layered stylized matte olive-green foliage clusters (`#6F7F4D` / `#8A985E`) with subtle dark underside shading |
| `tree_scrub_windbent` | `3.0 × 4.2 × 2.8` | Slightly gnarled resilient plains tree with sparser, irregular olive-ochre canopy |
| `tree_dry_sapling` | `1.8 × 3.4 × 1.8` | Slender young tree with sparse muted sage-olive leaf tufts and visible branches |
| `shrub_dense_bush` | `1.6 × 1.2 × 1.5` | Rounded, chunky layered matte olive-sage bush (`#74824F`) with dusty lower edges |
| `shrub_low_sprawling` | `1.9 × 0.85 × 1.4` | Wide, low dry-plains scrub bush (`#858E5B` / `#A39A68`) for rocky slopes |

## Functional Requirements

- Clean canopy massing (painterly sculpted clusters, NOT noisy photoreal alpha-card leaf spam and NOT primitive spheres).
- Named trunk anchor (`anchor_trunk_base`) at `Y = 0` for clean placement and future harvesting interaction.

---

## Gate 1 — Reference Image Approval (MANDATORY BEFORE MODELING)

- **Active Reference Image:** `assets/references/p1-sparse-trees-shrubs/ref-v1.png`
- **Rejected Attempts (Preserved):** None
- **Gate 1 Status:** `Awaiting Reference Approval`
- **Approved Revision / Hash:** Pending
- **User Approval Notes:** Pending
