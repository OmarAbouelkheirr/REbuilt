# REBOOT — Visual Style Guide

**Style v1:** Mature Semi-Realistic Stylized 3D — **Post-Collapse Industrial Rebuilding RTS**.

## 0. Authority & Precedence (Style Locked)

**The three locked REBOOT gameplay screenshots in `docs/style/references/` are the permanent primary visual authority** (hash-verified via [`VISUAL_STYLE_LOCK.md`](VISUAL_STYLE_LOCK.md) and [`style-lock.json`](style-lock.json)).

1. **Locked master REBOOT screenshots** (`docs/style/references/01–03`) permanently govern overall visual language, material finish, lighting, outlines, proportions, and isometric RTS readability.
2. **Per-asset approved reference images** (stored in `assets/references/<id>/` after Gate 1 approval) **supplement** the master references by defining object-specific silhouette and functional parts — they never replace or override the locked master style.
3. **Locked numeric tokens** live in [`src/style/tokens.json`](../../src/style/tokens.json) and win over numbers guessed by eye. Never modify them without explicit user approval.
4. **Never inherit Mars, dirty Borderlands grunge, or neon sci-fi conventions.** REBOOT is clean, crisp, grounded, utilitarian Earth industrial rebuilding.

## 1. Reference Library

### Primary Screenshots (Style Authority)

| File | Primary Authority For |
| --- | --- |
| [`references/01-base-overview.webp`](references/01-base-overview.webp) | **Primary architectural benchmark:** Clean modular base readability, Central Hub (Regional Edge Data Center), power generator + solar array, storage warehouse, clean maintenance workshops, olive-sage meadow grass, sandy dirt roads, paved asphalt road, subtle dark ink outlines |
| [`references/03-industrial-yard.webp`](references/03-industrial-yard.webp) | **Clean industrial benchmark:** Crisp sketch-like edge definition, clean data center & mechanical workshops, muted sage-teal utility vehicles, shipping containers, steel construction framing, clean orthographic isometric readability |
| [`references/02-outpost-ruins.jpg`](references/02-outpost-ruins.jpg) | Contrast between newly rebuilt amber/steel structures and rusted brick/corrugated ruins, tower cranes, scaffolding, rocky terrain outcrops |

### Category Crops (`docs/style/references/crops/`, generated via `npm run style:crops`)

| Category | Crops |
| --- | --- |
| Hero Buildings | `hero-central-hub.png`, `hero-central-hub-alt.png`, `buildings-clean-industrial.png` |
| Standard Buildings | `architecture-residential.png`, `architecture-power-gen.png`, `architecture-workshop.png`, `architecture-workshop-alt.png`, `architecture-construction.png` |
| Vehicles & Units | `vehicles-and-units.png`, `vehicles-yard-and-containers.png` |
| Props & Industrial Gear | `props-solar-and-storage.png`, `vehicles-yard-and-containers.png` |
| Post-Collapse Ruins | `ruins-post-collapse.png`, `ruins-and-cranes.png` |
| Terrain & Roads | `terrain-and-roads.png` |

## 2. The Look

REBOOT depicts humanity systematically rebuilding civilization from industrial collapse. The visual contrast between **newly erected utilitarian structures** and **aged, weathered surroundings** drives immediate RTS readability:

- **Rebuilt Structures:** Clean precast off-white concrete (`concrete-light`), slate steel corrugated roofs and HVAC housings (`steel-slate`), heavy gunmetal structural framing (`steel-dark`), and bold industrial safety amber (`safety-amber`) bands and equipment accents.
- **Hand-Painted Semi-Realistic Materials:** Matte-to-satin painterly finishes (never glossy plastic, never noisy photoreal PBR scans). Subtle tonal breaks and bevel framing catch warm sunlight cleanly.
- **Subtle Sketch-Like Outlines:** Crisp dark charcoal (`ink-charcoal` `#24272B`) structural seams, recessed frames, and subtle edge-line definition keep buildings and units razor-sharp at isometric RTS distance.
- **Believable Industrial Function:** Every building reads as a real working facility — roof HVAC fans, duct pipes, corrugated roofing ribs, loading bays, cable conduits, antenna masts, cranes, and stacked supply crates.
- **Controlled Tech Accents:** Cyan emissive (`tech-cyan`) is reserved strictly for hero hub emblems, holographic construction previews, and small diagnostic displays.

## 3. Color Palette & Color Blocking

All hex values are defined in [`src/style/tokens.json`](../../src/style/tokens.json).

| Token | Hex | Role |
| --- | --- | --- |
| `concrete-light` | `#DDD6C7` | Primary precast walls, modular pods, clean hulls |
| `concrete-mid` | `#B5AEA0` | Concrete foundation pads, steps, secondary panels |
| `steel-slate` | `#69747E` | Corrugated roofs, HVAC boxes, server towers, framing |
| `steel-dark` | `#3B4148` | Heavy steel I-beams, grilles, vents, tires, chassis |
| `ink-charcoal` | `#24272B` | Subtle edge outlines, panel seams, deep recesses |
| `safety-amber` | `#E09F2D` | Industrial safety stripes, cranes, workshop fascia, worker gear |
| `accent-rust` | `#B85D3B` | Weathered shipping containers, brick ruins, rusted metal |
| `accent-teal` | `#4C827D` | Muted utility vehicles, control room trim, modular fascia |
| `tech-cyan` | `#4FD1E5` | Rare holographic emblems, build previews, tech screens |
| `glass-tint` | `#8FB2B8` | Tinted architectural windows and control rooms |
| `solar-blue` | `#355D8C` | Photovoltaic solar panels |
| `wood-crate` | `#B68952` | Supply crates, pallets, construction timber framing |
| `ground-grass` | `#95A068` | Dry olive-sage meadow terrain |
| `ground-dirt` | `#C9AE7E` | Sandy dirt roads and cleared construction pads |
| `ground-asphalt` | `#565A61` | Weathered paved highway/road slabs |
| `ruin-concrete` | `#8E8477` | Aged ruined concrete and rubble |

### Color Blocking Targets

| Category | Primary (45–60%) | Secondary Frame (20–30%) | Accent Paint (10–20%) | Emissive / Glass (<5%) |
| --- | --- | --- | --- | --- |
| Hero / Standard Building | `concrete-light` & `concrete-mid` | `steel-slate` & `steel-dark` | `safety-amber` or `accent-teal` fascia/stripes | Tinted windows; rare `tech-cyan` hub emblem or `emissive-amber` bay lamp |
| Utility Vehicle | `safety-amber` or `accent-teal` cab | `steel-dark` chassis & tires | `concrete-light` or `wood-crate` cargo | `glass-tint` windshield, tiny amber headlights |
| Props & Storage | `wood-crate` / `steel-slate` | `steel-dark` straps/frames | `safety-amber` or `accent-rust` panels | None (except dedicated beacons/lamps) |
| Post-Collapse Ruin | `ruin-concrete` | `steel-dark` exposed rebar/frames | `accent-rust` corrugated roofs & wrecks | None |

## 4. Material Roles

| Role | Roughness | Metalness | Usage |
| --- | --- | --- | --- |
| `painted-concrete` | 0.82 | 0.00 | Precast walls, foundation pads, modular shells |
| `industrial-steel` | 0.58 | 0.18 | Corrugated roofs, HVAC boxes, silos, ducts |
| `dark-machinery` | 0.72 | 0.22 | Steel I-beams, grilles, tires, mechanical frames |
| `safety-paint` | 0.62 | 0.05 | Safety amber stripes, cranes, utility vehicles, containers |
| `painted-wood` | 0.86 | 0.00 | Timber crates, pallets, wooden framing |
| `weathered-ruin` | 0.92 | 0.05 | Ruined walls, rusted roofs, rubble |
| `matte-terrain` | 0.95 | 0.00 | Ground grass, dirt roads, asphalt |
| `tinted-glass` | 0.20 | 0.08 | Semi-transparent (`opacity: 0.48`) windows |
| `solar-cell` | 0.32 | 0.12 | Deep blue solar cells |
| `emissive-tech` | 0.40 | 0.00 | Cyan hologram / screen glow (`intensity: 1.5`) |
| `emissive-amber` | 0.45 | 0.00 | Warm work lamp / bay glow (`intensity: 1.35`) |
| `ink-outline` | 0.90 | 0.00 | Structural seam strips & edge accents |

## 5. Geometry, Proportions & Scale Standards

- **Coordinate system:** Metres, `+Y` up, ground contact at `Y = 0`, forward facing `+X`.
- **RTS Grid:** `1 tile = 4.0 m × 4.0 m`. Buildings sit on clean concrete foundation pads aligned to tile footprints (`2×2 = 8 m`, `3×3 = 12 m`) with ~0.2–0.3 m ground plinth elevation.
- **Chamfers & Bevels:** Crisp industrial chamfers at **2%–6%** of the smallest dimension (`bevelRatio: [0.02, 0.06]`). Avoid exaggerated toy-like 12% octagonal bubbles.
- **Silhouette Hierarchy (Isometric Readability):**
  1. Strong primary massing (multi-tiered industrial blocks, gabled or flat parapet roofs).
  2. Readable rooftop storytelling (circular HVAC fan housings, smokestacks, radar dishes, comms masts, solar banks) — remember players view rooftops ~70% of the time in an RTS!
  3. Ground-level functional cues (open garage/repair bays, stacked crates, entry stairs, loading ramps, pipes).
- **Radial Segments:** `8` (small bolts/pipes), `12` (default tanks/wheels/columns), `20` (large HVAC housings/silos/dishes).

### Reference Scales

| Anchor | Size (m) |
| --- | --- |
| RTS Grid Tile | `4.0 × 4.0` |
| Human / Programmer Unit | `1.8` tall |
| Standard Doorway | `2.4` tall |
| Supply Crate | `1.0 × 1.0 × 1.0` |
| Utility Truck / Rover | `4.2` long |
| Standard Building (2×2 tiles) | `8.0 × 8.0` footprint |
| Central Hub (3×3 tiles) | `12.0 × 12.0` footprint |

### Triangle Budgets (LOD0)

| Category | Min | Max |
| --- | --- | --- |
| `small-prop` | 150 | 1,200 |
| `medium-prop` | 800 | 4,000 |
| `vehicle` | 2,500 | 8,000 |
| `building` | 3,500 | 14,000 |
| `hero-building` | 6,000 | 20,000 |
| `character` | 2,000 | 6,000 |
| `ruin` | 1,000 | 8,000 |
| `environment` | 100 | 2,000 |

## 6. Lighting & Isometric Camera Standard

- **Projection:** Orthographic isometric camera at `azimuth = 45°`, `elevation = 35.264°` (true isometric).
- **Key Light:** Warm golden-afternoon sun `#FFF1D6`, intensity `2.4`, direction `[-0.65, 0.85, 0.55]` (upper-left-front, casting clean grounded shadows to lower-right).
- **Hemisphere Fill:** Cool overcast sky `#DCE6EC` over warm earth bounce `#7A725E`, intensity `1.05`.
- **Ambient Fill:** Neutral cool slate `#7F868C`, intensity `0.35` so shadows stay readable and never crush to black.
- **Outline Accent:** Subtle charcoal edge lines (`#24272B`, `thresholdAngleDeg: 28`, `opacity: 0.55`) in the Asset Previewer and target shader.

## 7. Review Checklist (Gate 2 — Model Approval)

Before presenting any 3D model to the user for Gate 2 approval:
1. Render multi-angle GPU views (`materialFaithful: true`), including an isometric 3/4 view matching the RTS camera angle.
2. Compare side-by-side with the **Gate 1 approved reference image** (and primary REBOOT screenshots).
3. Verify silhouette readability from RTS distance, rooftop detail density, and believable industrial construction.
4. Verify exact real-world dimensions, `Y = 0` ground contact, triangle budget compliance, and named node / anchor preservation.
5. Verify no off-palette colors, no mirror-like metalness, and no unapproved emissives.
