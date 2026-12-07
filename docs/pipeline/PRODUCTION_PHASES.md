# REBOOT — Asset Production Phases

Use these phase IDs for the catalog and production approvals. [The proposed roadmap](../PRODUCTION_PHASES.md) uses work packages for future planning. The [catalog](../../assets/catalog/asset-catalog.json) records current phase authorization and individual approvals. **Do not generate any production reference images or 3D models until the user explicitly approves a phase to begin.**

## Phase 1 — Terrain & Natural Environment (`Status: Active — 9 Awaiting Model Approval, 2 Awaiting Reference Approval`)

Foundational terrain, ground materials, transitions, vegetation, and natural rock/earth details establishing REBOOT's post-collapse temperate-dry plains under the locked visual style (`docs/style/VISUAL_STYLE_LOCK.md`):

| Asset ID | Name | Deliverable Type | Category | Current Catalog Status / Scope |
| --- | --- | --- | --- | --- |
| `p1-base-terrain-landforms` | Base Terrain & Landforms Kit | Procedural Terrain + 3D Cliff/Embankment Ledges | `environment` | `Awaiting Model Approval` (`G1:OK`) — buildable plains (`4m` grid), gentle hillocks, stepped embankments |
| `p1-ground-materials-textures` | Ground Materials & Textures Pack | Tileable Textures / Materials (2D/Shader) | `environment` | `Awaiting Model Approval` (`G1:OK`) — dry olive-sage grass, compacted sandy dirt, scrub earth, gravel |
| `p1-ground-transitions-edges` | Ground Transitions & Edges Pack | Tileable Blend Masks / Edge Decals (2D/Shader) | `environment` | `Awaiting Model Approval` (`G1:OK`) — grass-to-dirt painterly edge, dirt road tracks, eroded slope edge |
| `p1-low-vegetation-details` | Low Vegetation & Ground Details Kit | 3D Models (Instanced Prop Kit) | `environment` | `Awaiting Model Approval` (`G1:OK`) — 6 variants: grass tuft, dry sedge, low scrub weed, clover, reeds, twigs |
| `p1-sparse-trees-shrubs` | Sparse Trees & Larger Shrubs Kit | 3D Models (Instanced Prop Kit) | `environment` | `Awaiting Model Approval` (`G1:OK`) — 5 variants: broadleaf tree, scrub tree, dry sapling, bush, low shrub |
| `p1-rocks-earth-details` | Rocks & Earth Details Kit | 3D Models (Instanced Prop Kit) | `environment` | `Awaiting Model Approval` (`G1:OK`) — 6 variants: outcrop, boulder, rock cluster, slab, pebble scatter, mound |
| `p1-nature-trees-kit` | Stylized Nature Trees & Foliage Kit | 3D Models (CC0 1.0 Adapted Instanced Kit) | `environment` | `Awaiting Model Approval` (`[3RD-PARTY]`) — normalized Quaternius Nature MegaKit trees, bushes & ferns |
| `p1-nature-rocks-kit` | Stylized Nature Rocks & Outcrops Kit | 3D Models (CC0 1.0 Adapted Instanced Kit) | `environment` | `Awaiting Model Approval` (`[3RD-PARTY]`) — normalized Quaternius Nature MegaKit boulders & outcrops |
| `p1-geological-landmarks` | Geological Landmarks & Woodland Kit | 3D Models (Candidate) | `environment` | `Awaiting Reference Approval` — cliff landmarks & woodland focal rocks |
| `p1-roadside-infrastructure` | Roadside Infrastructure Kit | 3D Models (Candidate) | `environment` | `Awaiting Reference Approval` — highway junction signage & roadside markers |
| `p1-combined-environment` | Phase 1 Combined Environment Proving Scene | Composition Check | `environment` | `Awaiting Model Approval` (`[DISPOSABLE]`) — assembled proving environment |

## Phase 2 — Core Buildings & Industrial Assets (`Status: Complete — Gate 2 Approved & Game Ready`)

All 13 Phase 2 core buildings, utility installations, and modular kits passed Gate 2 review, were Meshopt-optimized while preserving gameplay sockets and animation clips, and are published as `Game Ready` in `assets/catalog/asset-catalog.json` and `src/assets/assetManifest.json`. Settlement placements in `src/world/phase2Placements.ts` remain isolated behind the non-default preview toggle so the starting 560 m world stays clean.

| Asset ID | Category | Target Footprint | Runtime Notes |
| --- | --- | --- | --- |
| `p2-central-hub` | `hero-building` | `12 × 12 m` (3×3 tiles) | Rebuilt command core, rooftop comms tower, HVAC array, `idle_active`, sockets |
| `p2-power-generator` | `building` | `8 × 8 m` (2×2 tiles) | Twin stacks, diesel turbine housing, `generator_idle`, `fx_smoke_*`, `socket_power` |
| `p2-storage-warehouse` | `building` | `8 × 8 m` (2×2 tiles) | Rebuilt logistics hub, gabled bays, `bay_door_cycle`, loading apron |
| `p2-residential-shelter` | `building` | `8 × 4 m` (2×1 tiles) | Modular habitat pods, awning, `hvac_fan_idle`, worker access doors |
| `p2-maintenance-workshop` | `building` | `8 × 8 m` (2×2 tiles) | Rebuilt open repair hangar + fab wing, `arm_sweep`, dual tool gantry |
| `p2-water-supply-station` | `building` | `8 × 8 m` (2×2 tiles) | Silo tanks, filtration manifolds, `pump_valve_idle`, `socket_pipe_*` |
| `p2-communication-tower` | `medium-prop` | `4 × 4 m` (1×1 tile) | Lattice mast, rotating dish (`radar_sweep`), amber warning beacon |
| `p2-electrical-substation` | `building` | `8 × 8 m` (2×2 tiles) | Transformer yard, ceramic insulators, busbars, fenced perimeter |
| `p2-solar-array-bank` | `medium-prop` | `4 × 4 m` (1×1 tile) | Angled photovoltaic banks on steel rack, `socket_power` |
| `p2-construction-site-kit` | `building` | `8 × 8 m` (2×2 tiles) | Footprint-scalable pad, barriers, crane (`crane_operate`), `hologram_build` |
| `p2-utility-connections-kit` | `small-prop` | Modular runs | Pipes, pylons, cable trays (`p2-utility-connections-kit`) |
| `p2-industrial-props-kit` | `small-prop` | Modular props | Kenney Industrial CC0 crates, barrels, pallets, industrial details |
| `p2-modular-building-kit` | `building` | Modular kit | CC0 architectural shells & industrial bay modules |

## Phase 3 — Characters & Logistics (`Status: Active — 22 Assets in Awaiting Model Approval / Gate 2 Review`)

Authorized directly for 3D assembly, rigged CC0 character adaptation, and retargeted animation integration (with image-generation quota temporarily unavailable; source-pack audit used instead). All 22 Phase 3 deliverables are staged under `public/models/review/` awaiting collective Gate 2 human approval before runtime ingest.

| Asset ID | Category | Target Footprint | Notes |
| --- | --- | --- | --- |
| `p3-programmer-hero` | `character` | `1.8 m` tall | Rigged Quaternius CC0 protagonist (`5,522` tris), slate/teal field jacket, wrist tablet, AR visor & pack, 5 sockets, 12 UAL1+UAL2 clips |
| `p3-worker-builder` | `character` | `1.8 m` tall | Rigged CC0 hard-hat builder (`5,240` tris), amber safety vest & steel-toe boots, 5 sockets, 12 UAL1+UAL2 clips |
| `p3-worker-technician` | `character` | `1.8 m` tall | Rigged CC0 field technician (`5,452` tris), slate utility jacket & work trousers, 5 sockets, 12 UAL1+UAL2 clips |
| `p3-survivor-male` | `character` | `1.8 m` tall | Rigged CC0 male survivor (`5,776` tris), field flannel & cargo pants, 5 sockets, 12 UAL1+UAL2 clips |
| `p3-survivor-female` | `character` | `1.8 m` tall | Rigged CC0 female survivor (`5,498` tris), sage-slate work top & utility trousers, 5 sockets, 12 UAL1+UAL2 clips |
| `p3-utility-truck` | `vehicle` | `4.5 m` long | Kenney CC0 truck chassis + REBOOT slate/teal/amber body (`1,293` tris), 4 wheels, front steering, `socket_driver` & `socket_cargo_1/2` |
| `p3-logistics-forklift` | `vehicle` | `3.0 m` long | Safety-amber counterbalance forklift (`1,094` tris), rotating wheels, lifting `arm_fork` mast & `socket_pallet` |
| `p3-utility-cart` | `medium-prop` | `2.2 m` long | Industrial cargo utility cart (`348` tris), rotating wheels, `socket_push`, `socket_tow` & `socket_cargo_1/2` |
| `p3-resource-props-kit` | `medium-prop` | `0.5–1.5 m` | 7 named modules (`res_scrap_metal`, `res_steel_ingots`, `res_electronics_pcb`, `res_timber_bundle`, `res_fuel_canister`, `res_repair_kit`, `res_supply_crate`) |
| `p3-tools-equipment-kit` | `medium-prop` | `0.3–1.6 m` | 6 named modules (`tool_shovel`, `tool_welder_torch`, `tool_heavy_wrench`, `tool_tablet_scanner`, `tool_floodlight`, `tool_field_pack`) |
| `p3-portable-terminal` | `small-prop` | `0.76 × 0.74 m` | Armored field programming terminal (`909` tris, `#4FD1E5` screen, `interact_front` operator socket) |

## Phase 4 — Post-Collapse Ruins & Roads (`Status: Planned — Awaiting User Approval`)

| Planned Asset | Category | Target Footprint | Notes |
| --- | --- | --- | --- |
| Ruined Concrete Building Kit | `ruin` | `8 × 8 m` | Crumbled masonry, exposed dark steel rebar, rusted roof sheets |
| Weathered Industrial Shed Ruin | `ruin` | `8 × 6 m` | Corrugated rust roof with missing sections |
| Rusted Vehicle Wreck | `small-prop` | `4.0 m` long | Salvageable roadside car/truck frame |
| Road & Highway Slab Kit | `environment` | `6 m` wide | Cracked asphalt, white lane dashes, dirt shoulders |

## Technical Validation (`Status: Active — Disposable Only`)

Used strictly during pipeline setup to verify Kiln authoring, GPU rendering, glTF Transform + Meshopt export, catalog tracking, and Asset Previewer rendering with a disposable test asset.
