# Asset Brief: Low Vegetation & Ground Details Kit

- **Asset ID:** `p1-low-vegetation-details`
- **Name:** Low Vegetation & Ground Details Kit
- **Deliverable Type:** **3D Models (Low-Poly Stylized Instanced Prop Kit — GLB)**
- **Category:** `environment`
- **Production Phase:** `phase-1` (Terrain & Natural Environment)
- **Triangle Budget (LOD0):** `40–220` triangles per individual variant (kit designed for `InstancedMesh` scattering)
- **Overall Dimensions (m):** `0.3–1.1 m` footprint, `0.15–0.65 m` height; rests on `Y = 0`
- **Collider Type:** `none` (walkable ground dressing)
- **Visual Style Lock:** `docs/style/VISUAL_STYLE_LOCK.md` (v1 — locked; individual reference supplements master references)
- **Primary Style Reference:** `docs/style/references/01-base-overview.webp`, `docs/style/references/02-outpost-ruins.jpg`, `docs/style/references/04-reboot-hub-hero.jpg`
- **Source / Licensing:** `Original (Kiln)`

## Purpose & Gameplay Role

Breaks up large flat plains and softens rock/building bases with subtle, grounded temperate-dry foliage. Must stay low and restrained so units (`1.8 m` tall) and vehicles are never visually obscured.

## Variants (6 3D Models)

| Variant | Dimensions (W × H × D m) | Color & Silhouette |
| --- | --- | --- |
| `veg_grass_tuft_short` | `0.5 × 0.25 × 0.5` | Muted olive-sage blade cluster (`#7F8C54` / `#95A068`) with subtle dark base grounding |
| `veg_dry_sedge_clump` | `0.6 × 0.45 × 0.6` | Sun-dried golden-tan & olive wild grass blades (`#B9A36B` / `#8C955C`) |
| `veg_low_scrub_weed` | `0.7 × 0.35 × 0.7` | Broad dusty-olive hardy weed rosette for dirt road edges and ruin borders |
| `veg_moss_clover_patch` | `0.9 × 0.12 × 0.8` | Very low mottled olive ground-cover cluster |
| `veg_dry_reed_tuft` | `0.5 × 0.65 × 0.5` | Slightly taller sparse dry meadow stalks for rocky fringes |
| `veg_twig_leaf_scatter` | `0.8 × 0.10 × 0.7` | Small weathered brown twigs (`#7A6348`) and dry leaf clutter |

## Material Standards

- Hand-painted matte finish (`roughness: 0.92`, `metalness: 0.0`), subtle charcoal edge readability where clustered.
- Pivot centered at ground base `Y = 0` for clean instanced placement.

---

## Gate 1 — Reference Image Approval (MANDATORY BEFORE MODELING)

- **Active Reference Image:** `assets/references/p1-low-vegetation-details/ref-v1.png`
- **Rejected Attempts (Preserved):** None
- **Gate 1 Status:** `Awaiting Reference Approval`
- **Approved Revision / Hash:** Pending
- **User Approval Notes:** Pending
