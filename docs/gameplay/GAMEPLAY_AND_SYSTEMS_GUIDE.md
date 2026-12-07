# REbuilt (REBOOT) — Gameplay Systems & UI Architecture Guide

This document details the playable gameplay systems, UI simplification layer, deterministic world simulation rules, balance configuration, testing suite, and planned dedicated 3D asset needs for **REbuilt (`REBOOT`)**.

---

## 1. Architecture & Isolation Principles

The playable game strictly isolates pure simulation logic from React UI components and Three.js scene rendering:

| Layer | Directory / Files | Responsibility | Constraints |
| --- | --- | --- | --- |
| **Pure Simulation** | `src/sim/game/` (`gameEngine.ts`, `balanceConfig.ts`, `buildingCatalog.ts`, `worldBlueprint.ts`, `spawner.ts`, `types.ts`) | Fixed `20 Hz` game loop (`FixedTimestepRunner`), seeded PRNG, pathfinding integration, resource economy, crop & regrowth timers, spawners, power/water networks, campaign stages | **Zero** React or Three.js imports (enforced by `eslint.config.js`). Never calls `Math.random()`. |
| **World Bridge** | `src/game/worldAdapter.ts` | Converts 560×560m procedural terrain (`src/world/mapTerrain.ts`, `src/world/mapGrid.ts`) into a 4m walkability grid, spatial terrain queries, and Flood-Fill reachable `WorldNatureSeed[]` tree/rock nodes | Separates static permanent geometry (`geoLandmarks`, `roadside`, unreachable cliffs) from dynamic harvestable nature props. |
| **3D Game Renderer** | `src/game/GameScene.tsx`, `src/world/RebootWorldMap.tsx`, `src/world/partExtraction.ts` | Isometric camera rig, GPU `InstancedMesh` dynamic nature rendering (`DynamicNatureLayer`), stump/regrowth scales, shake/shrink animations, floating harvest progress bars, farm crop stages, placement ghost hints | Uses `excludePlacementKeys` to hide dynamic trees/rocks from static `BatchedWorldEnvironment` without altering the standalone Asset Previewer. |
| **HUD & Popups** | `src/game/GameHud.tsx`, `src/game/ui/` (`strings.ts`, `ShopCard.tsx`, `ResourceBar.tsx`, `GameIcons.tsx`, `audio.ts`, etc.) | Clash-inspired mobile-strategy HUD, centralized plain-language strings, Web Audio synthesized feedback (`chop`, `mine`, `harvest`, UI clicks) | Buttons capped at ≤ 2 words; technical CS terms restricted exclusively to Victory popup's optional **Engineer's Notes** section. |

### Deterministic Seeding & Single Balance Source
- **PRNG:** `RebootGameSim` uses a 32-bit **Mulberry32** generator (`nextRandom()`) initialized with `seed = 1337` (or custom test seeds), ensuring repeatable tree regrowth jitter, rock/scrap spawn locations, and bonus Electronics drops.
- **Grid Isolation:** `RebootGameSim` clones incoming `WalkableGridData.cells` in its constructor so multiple simulation instances never share or mutate one another's walkability state.
- **Single Balance Table:** `src/sim/game/balanceConfig.ts` (`BALANCE_CONFIG`) holds every tick duration, carry limit, yield, regrowth speed multiplier, spawner rate/cap, and food rule in `20 Hz` ticks (`1 tick = 0.05s`).

---

## 2. Plain-Language UI Refactoring (`src/game/ui/strings.ts`)

All player-facing copy, button labels (≤ 2 words), 1-sentence tooltips, building descriptions, map area labels, status pills, and Victory **Engineer's Notes** live centrally in `src/game/ui/strings.ts` (`UI_STRINGS` + `getBuildingCopy()`). Error messages give clear corrective instructions (for example: `"Too steep. Pick flatter ground."`, `"Inside Dry Gorge. Pick higher ground."`, `"Trees in the way. Chop them to clear land."`).

### Old -> New UI Label Table

| Context | Old Label | New Label |
| --- | --- | --- |
| Header Action | `Tasks` | `Goals` |
| Header / Popup Title | `TASKS` | `GOALS` |
| Header Action | `Boot Hub` | `Start Hub` |
| Tasks Action | `Send Hero: Boot Central Hub` | `Start Hub` |
| Header / Context Action | `Repair` / `Emergency Repair` | `Fix` / `Fix All` |
| Header / Phase 3 Action | `Broadcast` / `Trigger REBOOT Broadcast` | `Send Signal` |
| Shop Button / Title | `Build Shop` / `BUILD SHOP` | `Build` / `BUILD` |
| Placement Cancel | `Cancel (Esc)` | `Cancel` |
| Selection Floating Bar | `Boot` / `Send Hero` / `Assist Build` | `Start` / `Go Here` / `Help Build` |
| Selection Details | `Info` / `INFO` | `Details` / `DETAILS` |
| Selection Node Actions | `Harvest` / `Crew` | `Gather` / `Send Crew` |
| Unit Action | `Focus` | `Find` |
| Speed & Play | `Resume` / `Need Res` | `Play` / `Need More` |
| Power Status Pill | `N+1 Safe` | `Backup ready` |
| Power Warning Pill | `SPOF Risk` | `One power source only!` |
| Unpowered Status | `No Grid` | `No power` |
| Power Shortage | `Microgrid Brownout` | `Low Power` |
| Storm Event | `Grid Surge` / `SURGE` | `Power Storm` / `Storm` |
| Logistics Metric | `L2 Cache Hit %` / `Cache` | `Storage Efficiency` |
| Colony Metric | `Modularity Score` / `Morale` | `City Score` / `Mood` |
| Hero Name | `Programmer Hero` | `Camp Hero` |
| Building Names | `Central Hub (Core)`, `Diesel Power Generator`, `Solar Array Bank`, `Water Supply Station`, `Residential Shelter`, `Electrical Substation`, `Comms Relay Tower` | `Main Hub`, `Power Plant`, `Solar Panel`, `Water Pump`, `House`, `Power Relay`, `Radio Tower` |
| Settings & Victory | `Restart Run`, `Asset Previewer`, `REBOOT COMPLETE!`, `New Run`, `Power Topology`, `Blackouts` | `Start Over`, `Model Viewer`, `TOWN SAVED!`, `Play Again`, `Power Safety`, `Power Outages` |
| Victory Optional Notes | *(inline CS metrics)* | Hidden behind optional `Engineer's Notes` button on Victory screen |

---

## 3. World Harvesting, Stone & Tile Clearing

### Resources & Capacities
- **Materials (`getStorageCapacity()`):** `Scrap`, `Timber`, `Stone`, `Electronics` share Hub storage (`90` slots) plus operational `Warehouse` expansions (`+50` slots each). Starting stockpile: `{ scrap: 34, timber: 28, stone: 18, electronics: 4 }`.
- **Food (`getFoodCapacity()`):** Uses separate pantry storage (`40` at Main Hub, `+80` per operational `Granary`). Starting ration: `18` Food.

### Tree & Rock Conversion
- `buildGameWorldContext()` filters `generateWorldPlacements()` and transfers all flood-reachable trees (`CommonTree_*`, `Pine_*`, `TwistedTree_*`, `DeadTree_*`) and boulders/rocks (`rocks`, `natureRocks`) into dynamic `WorldNatureSeed[]` managed by `RebootGameSim`, returning `excludedPlacementKeys` so `RebootWorldMap` omits them from static `BatchedWorldEnvironment`.
- `DynamicNatureLayer` renders all dynamic trees and rocks via GPU `InstancedMesh` buckets extracted with `extractPartMeshes` (`src/world/partExtraction.ts`).
- **Hero vs. Worker Speed (`BALANCE_CONFIG.harvest`):**
  - Workers are faster: `cache: 36 ticks`, `tree: 44 ticks`, `scrapPile: 46 ticks`, `rock: 52 ticks`, `farm: 34 ticks`.
  - Camp Hero harvests slower: `cache: 58 ticks`, `tree: 72 ticks`, `scrapPile: 74 ticks`, `rock: 84 ticks`, `farm: 52 ticks`.
- **Feedback & Land Unblocking:**
  - Active harvesting displays a floating 3D `HarvestProgressBillboard`, wobbles/shrinks the node (`hitPulse`), and plays Web Audio `'chop'` or `'mine'` cues every `14` ticks.
  - When chopped/mined to `0`, `reconcileNodeFootprintWalkability()` recomputes overlapping 4m grid cells cleanly against terrain/buildings/neighbors, unlocking the tile for walking and construction.
  - `PlacementGhost` highlights obstructing harvestable trees/rocks with amber rings (`validation.blockingHarvestIds`) and prompts `"Trees/Rocks in the way. Chop/Mine them to clear land."`.

---

## 4. Tree Regrowth Cycle

- Mature trees chopped to `0` transition to `growthStage = 'stump'` (`amount = 0`, non-blocking) instead of disappearing permanently.
- Cut stumps advance through four stages via `treeRegrowState`:
  1. `stump` -> `sapling` (base `26s` / `520` ticks) — visual sprout (`0.36x`), unharvestable (`amount = 0`), does not block buildings.
  2. `sapling` -> `young` (base `32s` / `640` ticks) — visual young tree (`0.68x`), yields ~40% Timber, blocks buildings.
  3. `young` -> `mature` (base `36s` / `720` ticks) — full visual scale (`1.0x`), full Timber (`12` or `18`).
- **Modifiers & Guards (`BALANCE_CONFIG.regrowth`):**
  - Seeded jitter: `±20%`.
  - Region speed multipliers: `south-frontier` `1.45×` (faster), `central-valley` `1.0×`, `dry-gorge` `0.60×` and `north-plateau` `0.65×` (slower).
  - Regrowth pauses if a unit stands within `2.1m` or a building is within `10m` (`buildingClearanceRadius`), and clears permanently (`growthStage = 'cleared'`) if overlapped by a road or building footprint.

---

## 5. Seeded Spawner: Random Rocks & Ruins Scrap Piles

`src/sim/game/spawner.ts` (`findDeterministicSpawnLocation`) provides a reusable region-weighted deterministic placer verifying: slope bounds, non-gorge, highway/camp-road clearance, static prop clearance, Hub & building clearance, spacing from nearby nodes, walkable grid status, and A\* path reachability from Main Hub.

- **Random Rock Spawning:** Checked every `440` ticks (`22s`) with `65%` chance up to `rockCap` (`Math.max(210, initialRocks + 24)`), biased heavily toward `industrial-basin` (`4.0`) and `old-city` (`2.6`). New rocks pop in smoothly (`spawnPopProgress`) and emit toast `"New rock spotted"`.
- **Scrap Piles (`scrap-pile`):** Spawned initially in ruins (`8` in `old-city`, `8` in `industrial-basin`) and replenished every `560` ticks (`28s`, cap `22`). Three sizes exist:
  - `small`: `14` Scrap, `12%` chance of `+1` bonus `Electronics`
  - `medium`: `26` Scrap, `28%` chance of `+2` bonus `Electronics`
  - `large`: `42` Scrap, `45%` chance of `+3` bonus `Electronics`
  When depleted to `0`, scrap piles are removed from the simulation (`removeDepletedScrapPile`) and their tiles become walkable/buildable.

---

## 6. Food, Farms, Granary & Campaign Integration

- **Survivors Eating (`updateFoodAndHunger`):** Once Main Hub is active, crew consume `1` Food per survivor every `200` ticks (`10s`). Fed crews raise `morale` (`+1.5`); high mood (`>= 85%`) boosts walk speed by `1.12×`.
- **Hunger & Graceful Departure:** Running out of food sets `isHungry = true`, cuts `morale` (`-6` per meal tick), slows workers (`0.68×`), and warns `"Hungry! Build farms."`. After a `600`-tick (`30s`) grace period at zero food, one non-hero worker departs (capped so Camp Hero is never killed or removed).
- **Farm Building (`farm`):**
  - Cost: `10` Timber + `8` Stone (`0` Scrap, `0` Electricity required). Requires Water Pump supply (`-4` Water).
  - Fertility: `+35%` in `central-valley` (`14` Food), `+15%` in `south-frontier` (`12` Food), `-30%` on `north-plateau` / `highlands` (`7` Food), base `10` Food elsewhere.
  - Grows through `planted` (`16s`) -> `growing` (`18s`) -> `ready` with visual crop rows inside `GameScene.tsx`, harvested automatically by idle workers or directly via right-click/Hero.
- **Granary Building (`granary`):** Cost `8` Scrap + `12` Timber + `10` Stone; adds `+80` Food storage capacity and serves as a local drop-off cache (`Storage Efficiency`). Surplus harvested above `foodCapacity` increments `foodWasted` and warns `"Food Spoiled"`.
- **Campaign Stage Integration:**
  - **Stage 1:** Requires `1` watered operational `Farm` before `Houses` count toward completing Stage 1.
  - **Stage 2:** Includes storing food (`Granary` built or `>= 20` Food stored).
  - **Stage 3:** Requires keeping camp fed (`!isHungry`) alongside power and `Radio Tower` on North Hilltop.

---

## 7. Verification & Test Commands

Run the complete test and build suite from the workspace root:

```sh
npm run typecheck          # TypeScript check across app, sim, and tests
npm run lint               # ESLint including src/sim pure isolation boundary
npm run test               # Vitest unit suite (8 files, 21 tests)
npm run build              # Production Vite bundle build (dist/)
npm run test:e2e           # Playwright E2E checks (previewer.spec.ts + game.spec.ts)
                           # Set REBOOT_PLAYWRIGHT_CHANNEL=msedge (or chrome) if needed
npm run pipeline:validate  # Catalog / token / approval check for 3D pipeline assets
```

---

## 8. Future Dedicated 3D Assets & Icon Names Needed

While `farm` and `granary` currently use verified stand-ins (`wip-p2-construction-2x2.glb` terrain-seated procedural crop rows and `r_p2-storage-warehouse_v2.glb` with gold trim) to avoid modifying locked manifests without Gate 1/Gate 2 human approvals, the following dedicated assets are recommended for full production polish:

- **Buildings (`public/models/runtime/`):**
  - `p2-hydroponic-farm` / `r_p2-farm-plot.glb` (plus crop meshes `crop_row_planted`, `crop_row_growing`, `crop_row_ready`)
  - `p2-grain-silo-granary` / `r_p2-granary.glb`
- **Harvestable Props & Stumps (`public/models/`):**
  - `tree_stump_cut` (dedicated sculpted wood stump mesh replacing the procedural cylinder)
  - `tree_sapling_young` (dedicated sapling mesh for regrowth stage visual clarity)
  - `scrap_pile_small`, `scrap_pile_medium`, `scrap_pile_large` (distinct scrap ruin heaps instead of reused ingot/metal bundles)
- **HUD Icons (`src/game/ui/GameIcons.tsx` or 9-slice sprite sheet):**
  - `icon_stone_chunk`, `icon_food_ration`, `icon_farm_sprout`, `icon_granary_silo`, `icon_hunger_alert`, `icon_chop_action`, `icon_mine_action`
- **Audio SFX (replacing Web Audio synthesis in `src/game/ui/audio.ts`):**
  - `sfx_wood_chop_01..03.ogg`, `sfx_rock_mine_01..03.ogg`, `sfx_crop_harvest.ogg`, `sfx_tree_fall.ogg`, `sfx_hunger_bell.ogg`
