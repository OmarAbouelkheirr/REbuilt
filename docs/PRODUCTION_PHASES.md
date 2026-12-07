# REBOOT — Asset Work Packages (historical)

> **Superseded as a roadmap.** The single roadmap is now [production/PRODUCTION_ROADMAP.md](production/PRODUCTION_ROADMAP.md), driven by the [game design plan](design/GAME_DESIGN_PLAN.md); asset-level status lives in [production/ASSET_INVENTORY.md](production/ASSET_INVENTORY.md) and the [catalog](../assets/catalog/asset-catalog.json). Catalog phase IDs are unchanged ([pipeline/PRODUCTION_PHASES.md](pipeline/PRODUCTION_PHASES.md)).
>
> | Work package below | Catalog phase ID |
> | --- | --- |
> | 1 Terrain & Natural Environment | `phase-1` |
> | 2 Roads, Site Infrastructure & Props | `phase-1` (roadside) / planned `phase-4` |
> | Core Base buildings | `phase-2` |
> | Characters & Logistics | `phase-3` |

## Work Package 1 — Terrain & Natural Environment

| Proposed ID | Asset / kit | Required scope / useful variants |
|---|---|---|
| `terrain-ground-kit` | Base Terrain & Landforms | Flat buildable ground, gently rolling outskirts and modest elevation transitions where required; reusable mesh/profile or procedural-ready inputs, not a fixed complete map. Preserve broad clear construction areas. |
| `terrain-surface-kit` | Ground Materials & Textures | Tileable/blendable grass, exposed soil, compacted dirt and gravel. Match the locked palette, texel scale and shading. Provide color/roughness and other maps only where useful. |
| `terrain-transition-kit` | Ground Transitions & Edges | Grass-to-soil, soil-to-gravel, worn patches, path edges and slope transitions; avoid obvious seams and repetitive square borders. Reuse materials from the ground kit. |
| `terrain-detail-kit` | Low Vegetation & Ground Details | Restrained grass clumps, weeds, small shrubs and scattered stones, with reusable variants. Keep construction plots readable. |
| `tree-kit` | Sparse Trees & Larger Shrubs | Small reusable silhouettes suited to the established outskirts environment, with simple materials and scale. Keep density low; do not turn the map into a forest. |
| `natural-rock-kit` | Rocks & Earth Details | Small and medium stones, modest exposed earth/rock details and edge dressing as supported by the reference; reuse geometry and materials. |

Review: environment composition reference and an assembled terrain scene; no buildings.

## Work Package 2 — Roads, Site Infrastructure & Environmental Props

| Proposed ID | Asset / kit | Required scope / useful variants |
|---|---|---|
| `paved-surface-kit` | Concrete & Asphalt Materials | Worn asphalt, precast concrete, sidewalk paving and industrial surface variants; seamless transitions with Phase 1 surfaces. |
| `road-kit` | Road & Pavement Kit | Straight roads, corners, junctions, ends, shoulders, markings, curbs and sidewalks; compatible modular dimensions and clean joins, or equivalent procedural-ready components. |
| `site-foundation-kit` | Ground Pads & Site Foundations | Reusable concrete pads, compacted construction surfaces, modular slab edges and small access ramps. Support multiple future building footprints; do not lock the map to a predetermined layout. |
| `industrial-boundary-kit` | Fences, Gates & Barriers | Reusable fence panels, posts, corners, gates, bollards and short safety barriers, with appropriate pivots and collision geometry. |
| `utility-infrastructure-kit` | Electrical & Street Infrastructure | Utility poles, streetlights, junction boxes, utility cabinets and short pipe/cable modules as required. Include meaningful connectors and consistent scale. |
| `street-prop-kit` | Basic Street & Site Furniture | Restrained signs, bins, manhole covers and simple roadside or site safety props. Produce only the small reusable set needed for believable streets and industrial plots. |
| `environment-debris-kit` | Environmental Wear & Debris | Cracks, damaged paving, restrained rubble and discarded industrial fragments; reusable decals or meshes. Recent disruption rather than decades of destruction. Keep gameplay routes visually clear. |

Review: assembled terrain, roads and infrastructure. Finish Phases 1–2 before building production.

## Work Package 3 — Core Base & Hub

| Proposed ID | Asset | Required scope / useful variants | Proposed footprint |
|---|---|---|---|
| `central-hub` | Central Hub | Existing regional infrastructure/edge-compute building; recognizable hero silhouette, entrance, service panels and power/comms connection points; inactive and restored presentation using shared geometry where possible. | 12 × 12 m |
| `power-generator` | Power Generator | Modular power unit; service access, power connector, visible operational indicator and moving parts if required. | 8 × 8 m |
| `storage-warehouse` | Storage Warehouse | Loading entrance, pickup/drop-off anchors, space for visible storage props; avoid modeling every inventory configuration. | 8 × 8 m |
| `residential-pod` | Modular Residential Pod | Compact survivor shelter with recognizable entry and reusable modular form. | 8 × 4 m |
| `construction-site-kit` | Construction Site Kit | Reusable foundation, scaffolding/frame, material piles and safety markers; adapt footprint for different buildings instead of baking a single construction mesh. | 8 × 8 m example |
| `crate-pallet-kit` | Supply Crate & Pallet Kit | Stackable crate, pallet, container and loaded/unloaded visual variants; pickup and stacking anchors. | 1 × 1 m example |

Review: core buildings together on approved terrain and infrastructure. Footprints are provisional.

## Work Package 4 — Characters, Workers & Logistics

| Proposed ID | Asset | Required scope / useful variants |
|---|---|---|
| `programmer-hero` | Programmer protagonist | Readable at RTS zoom, ordinary technical workwear, consistent human proportions; rig/animation strategy agreed in brief. Idle, walk and interact clips or equivalent approved animation plan. |
| `survivor-worker-kit` | Worker / survivor | Shared base character with small outfit/color variations; idle, walk, carry, pickup/drop-off, work and interaction motions as required. Avoid separate full rigs for every worker. |
| `resource-prop-kit` | Resource Props | Distinguishable scrap metal, electronics/components, repair kits and basic supplies; carryable and stockpile representations using shared containers where possible. Add other resource types only if confirmed in design. |
| `portable-terminal` | Portable Terminal / Control Console | Interaction surface, screen/status states, accessible placement; reusable for diagnosis and programming interactions. |
| `utility-cart` | Utility Cart / Small Transport Vehicle | Conditional asset: simple logistics vehicle/cart, visible cargo bed, wheel pivots and cargo attachment points. Produce only if required or explicitly authorized. |

Review: character scale, movement and resource handling at RTS zoom.

## Work Package 5 — Old City & Exploration

| Proposed ID | Asset / kit | Required scope / useful variants |
|---|---|---|
| `city-building-shell-kit` | Urban Building Shell Kit | Modular ordinary residential/commercial facade pieces or simple background shells; use for city dressing and skyline, not unique interactive interiors. |
| `software-company` | Software Company Building | Distinct modern office/industrial technology building, signage and identifiable entrance. Exterior/low-detail representation sufficient unless gameplay explicitly requires more. |
| `mechanical-workshop` | Mechanical Workshop | Recognizable salvage/workshop destination, loading entrance and interaction anchors. |
| `supply-store` | Grocery / Supply Store | Readable supply location with storefront and salvage pickup points. |
| `urban-warehouse` | Urban Warehouse | Reuse settlement warehouse modules/materials where appropriate, with existing-city visual treatment and salvage anchors. |
| `abandoned-vehicle-kit` | Abandoned Civilian Vehicles | Small set of reusable ordinary vehicle shells and restrained damaged variants; no detailed interiors unless needed. |
| `salvage-node-kit` | Salvage Site Props | Searchable scrap pile, electronics container and supply pile; active/depleted states via shared components. |
| `reverse-engineering-machine` | Recoverable Industrial Machine | Distinct machine with visible service/control panels, inspection anchors and inactive/restored presentation; no full interior unless required. |

Review: assembled city street with readable salvage locations.

## Work Package 6 — Factories & Production Chain

| Proposed ID | Asset / kit | Required scope / useful variants |
|---|---|---|
| `component-workshop` | Component Workshop | Processes scrap into components; distinct input/output areas, control panel and operational parts, with meaningful physical anchors. |
| `repair-kit-factory` | Repair Kit Factory | Converts components into repair kits; distinct silhouette but consistent modular industrial design, input/output and service anchors. |
| `factory-io-kit` | Factory Input / Output Modules | Reusable loading bays, hoppers, output bins and attachment points shared between factories. |
| `industrial-machine-kit` | Industrial Machine Modules | Reusable machine bodies, motors, rollers, processing heads and moving assemblies required by approved factory designs; prefer reusable pieces over standalone machines without a gameplay role. |
| `factory-connection-kit` | Factory Connection Props | Short/straight/corner connection modules, pipes/cables or conveyors only where the approved logistics design requires them. Do not assume conveyor simulation is part of the MVP. |
| `factory-service-kit` | Factory Service Props | Control panels, access boxes, warning lights and repair points; reuse portable terminal and utility infrastructure components where possible. |

Review: factories, storage and visible input/output flow.

## Work Package 7 — Restoration States & Final Asset Coverage

| Proposed ID | Asset / deliverable | Required scope / useful variants |
|---|---|---|
| `hub-comms-module` | Hub Communications Module | Antenna/relay/equipment for the communications-restoration objective if confirmed; prefer attachment to the existing Central Hub rather than an unnecessary standalone building. |
| `building-state-variants` | Building State Variants | Missing inactive, active, unpowered, faulted and repaired visual states required by the actual gameplay; use existing models, shared indicators and material variants. |
| `construction-state-variants` | Construction State Variants | Reuse Phase 3 construction kit for missing stages/footprints; do not generate duplicate complete buildings. |
| `world-interaction-markers` | World Interaction & Selection Visuals | Reference designs for placement footprint, selection/target indicators and relevant interaction/status cues; implement as lightweight 2D/3D overlays when appropriate. |
| `vfx-reference-kit` | Industrial VFX Reference Kit | Reviewable style references for machine startup, sparks, smoke, repair/build feedback and malfunction indicators as required; no unnecessary baked 3D models. Actual effect implementation occurs during gameplay development. |

Review: combined settlement and city, building states and remaining visual requirements.

## Deferred

Advanced buildings, extra vehicles and professions, detailed interiors and cutscene assets, combat assets, additional biomes, and polish-only props. Produce only if explicitly required.
