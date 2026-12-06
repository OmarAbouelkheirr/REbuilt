# Asset Brief: Rocks & Earth Details Kit

- **Asset ID:** `p1-rocks-earth-details`
- **Name:** Rocks & Earth Details Kit
- **Deliverable Type:** **3D Models (Instanced Prop Kit — GLB)**
- **Category:** `environment`
- **Production Phase:** `phase-1` (Terrain & Natural Environment)
- **Triangle Budget (LOD0):** `80–600` triangles per rock/cluster variant
- **Overall Dimensions (m):** `0.5–3.8 m` footprint, `0.2–2.2 m` height; flat buried bases resting on `Y = 0`
- **Collider Type:** `hull` (large/medium boulders) / `none` (small pebbles & low earth mounds)
- **Visual Style Lock:** `docs/style/VISUAL_STYLE_LOCK.md` (v1 — locked; individual reference supplements master references)
- **Primary Style Reference:** `docs/style/references/02-outpost-ruins.jpg`, `docs/style/references/04-reboot-hub-hero.jpg`
- **Source / Licensing:** `Original (Kiln)`

## Purpose & Gameplay Role

Adds believable geological grounding, natural cover, and mineral/stone visual interest across the plains and rocky ridges. Matches the warm grey-brown stratified outcrops seen in `02-outpost-ruins.jpg` and `04-reboot-hub-hero.jpg` (never terracotta Mars rocks!).

## Variants (6 3D Models)

| Variant | Dimensions (W × H × D m) | Silhouette & Color Blocking |
| --- | --- | --- |
| `rock_outcrop_large` | `3.6 × 2.1 × 2.8` | Broad stratified angular outcrop, weathered grey-ochre stone (`#8E8477` / `#A79C8A`) with sandy dust base (`#C9AE7E`) and crisp charcoal crevice accents |
| `rock_boulder_medium` | `1.9 × 1.1 × 1.6` | Squat, irregular flat-bottomed boulder with broad chiseled planes |
| `rock_cluster_small` | `1.5 × 0.65 × 1.3` | 3–4 grouped angular field stones nestled together |
| `rock_slate_slab` | `2.2 × 0.35 × 1.8` | Low half-buried flat stone slab breaking up grassy plains |
| `earth_pebble_scatter` | `1.2 × 0.18 × 1.1` | Small scattered gravel stones and chips for path edges |
| `earth_eroded_mound` | `2.0 × 0.55 × 1.7` | Low compacted sandy-earth hummock with embedded small stones |

## Material Standards

- `matte-terrain` / `weathered-ruin` (`roughness: 0.92–0.95`, `metalness: 0.0`).
- All rocks have broad readable planes with subtle charcoal edge/crevice definition, flat buried undersides at `Y = 0`, and zero regular spherical geometry.

---

## Gate 1 — Reference Image Approval (MANDATORY BEFORE MODELING)

- **Active Reference Image:** `assets/references/p1-rocks-earth-details/ref-v1.png`
- **Rejected Attempts (Preserved):** None
- **Gate 1 Status:** `Awaiting Reference Approval`
- **Approved Revision / Hash:** Pending
- **User Approval Notes:** Pending
