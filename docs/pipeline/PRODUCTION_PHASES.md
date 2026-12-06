# REBOOT — Asset Production Phases

Production assets are organized into phases. **Do not generate any production reference images or 3D models until the user explicitly approves a phase to begin.**

## Phase 1 — Terrain & Natural Environment (`Status: Active — Gate 1 In Progress`)

Foundational terrain, ground materials, transitions, vegetation, and natural rock/earth details establishing REBOOT's post-collapse temperate-dry plains under the locked visual style (`docs/style/VISUAL_STYLE_LOCK.md`):

| Asset ID | Name | Deliverable Type | Category | Variants / Scope |
| --- | --- | --- | --- | --- |
| `p1-base-terrain-landforms` | Base Terrain & Landforms Kit | Procedural Terrain + 3D Cliff/Embankment Ledges | `environment` | Buildable plains (`4m` grid), gentle hillocks, stepped rocky embankments & ledge modules |
| `p1-ground-materials-textures` | Ground Materials & Textures Pack | Tileable Textures / Materials (2D/Shader) | `environment` | Dry olive-sage grass, compacted sandy dirt, scrub earth, weathered gravel soil |
| `p1-ground-transitions-edges` | Ground Transitions & Edges Pack | Tileable Blend Masks / Edge Decals (2D/Shader) | `environment` | Grass-to-dirt painterly edge, dirt road tracks, cleared build-pad border, eroded slope edge |
| `p1-low-vegetation-details` | Low Vegetation & Ground Details Kit | 3D Models (Instanced Prop Kit) | `environment` | 6 variants: grass tuft, dry sedge, low scrub weed, moss/clover patch, dry reeds, twig scatter |
| `p1-sparse-trees-shrubs` | Sparse Trees & Larger Shrubs Kit | 3D Models (Instanced Prop Kit) | `environment` | 5 variants: medium olive broadleaf tree, wind-bent scrub tree, dry sapling, dense bush, low shrub |
| `p1-rocks-earth-details` | Rocks & Earth Details Kit | 3D Models (Instanced Prop Kit) | `environment` | 6 variants: large stratified outcrop, medium boulder, small rock cluster, embedded slab, pebble scatter, earth mound |

## Phase 2 — Core Base & Hub (`Status: Planned — Awaiting User Approval`)

| Planned Asset | Category | Target Footprint | Notes |
| --- | --- | --- | --- |
| Central Hub | `hero-building` | `12 × 12 m` (3×3 tiles) | Rooftop radar/comms, circular HVAC fans, cyan hologram emblem (`hologram_emblem`, `radar_dish`, `fan_*`) |
| Power Generator | `building` | `8 × 8 m` (2×2 tiles) | Twin smokestacks, safety amber stripes, steel piping, exhaust anchor (`fx_smoke_*`) |
| Storage Warehouse | `building` | `8 × 8 m` (2×2 tiles) | Gabled corrugated steel roof, open loading bay, stacked crate exterior |
| Modular Residential Pod | `building` | `8 × 4 m` (2×1 tiles) | Precast concrete shell, amber fascia trim, awning, rooftop vent |
| Construction Site | `building` | `8 × 8 m` (2×2 tiles) | Concrete pad, scaffolding, safety barriers, cyan hologram anchor (`hologram_build`) |
| Supply Crate & Pallet Kit | `small-prop` | `1 × 1 m` | Wood crates, oil drums, steel strapped cargo |

## Phase 3 — Industry, Vehicles & Units (`Status: Planned — Awaiting User Approval`)

| Planned Asset | Category | Target Footprint | Notes |
| --- | --- | --- | --- |
| Repair Factory / Workshop | `building` | `8 × 8 m` (2×2 tiles) | Open garage bay, robotic repair arms (`arm_*`), warm interior bay light |
| Comms Relay Tower | `medium-prop` | `4 × 4 m` (1×1 tile) | Lattice mast, rotating dish (`dish_main`), amber warning beacon |
| Solar Array Bank | `medium-prop` | `4 × 4 m` (1×1 tile) | Deep blue photovoltaic panels on steel plinth |
| Utility Truck | `vehicle` | `4.2 m` long | Muted teal or amber cab, wooden cargo bed, rotating wheels (`wheel_*`) |
| Forklift | `vehicle` | `2.6 m` long | Safety amber chassis, movable fork mast (`arm_fork`) |
| Tower Crane | `medium-prop` | `4 × 4 m` base | Yellow steel lattice tower, rotating jib (`crane_jib`) |
| Programmer Hero Unit | `character` | `1.8 m` tall | Distinct silhouette, utility jacket, tablet/pack |
| Worker Unit | `character` | `1.8 m` tall | Safety amber utility vest/helmet, crate-carry socket (`socket_carry`) |

## Phase 4 — Post-Collapse Ruins & Roads (`Status: Planned — Awaiting User Approval`)

| Planned Asset | Category | Target Footprint | Notes |
| --- | --- | --- | --- |
| Ruined Concrete Building Kit | `ruin` | `8 × 8 m` | Crumbled masonry, exposed dark steel rebar, rusted roof sheets |
| Weathered Industrial Shed Ruin | `ruin` | `8 × 6 m` | Corrugated rust roof with missing sections |
| Rusted Vehicle Wreck | `small-prop` | `4.0 m` long | Salvageable roadside car/truck frame |
| Road & Highway Slab Kit | `environment` | `6 m` wide | Cracked asphalt, white lane dashes, dirt shoulders |

## Technical Validation (`Status: Active — Disposable Only`)

Used strictly during pipeline setup to verify Kiln authoring, GPU rendering, glTF Transform + Meshopt export, catalog tracking, and Asset Previewer rendering with a disposable test asset.
