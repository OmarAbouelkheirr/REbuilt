# REBOOT — Playable Vertical Slice Level & Systems Design Spec

> **Design Identity:** Post-collapse isometric survival strategy & city-builder led by a computer science engineer rebuilding civilization as an interconnected computational system.

---

## 1. Design Intent

Create a tightly paced, replayable 3-phase vertical slice on REBOOT's `560×560 m` (`376×376 m` playable) terrain where every tile, road, elevation contour, and building placement creates meaningful engineering decisions. The player progresses from a fragile, unpowered cold-start ruin into a fault-tolerant multi-region network—experiencing concrete emotional shifts from **vulnerability/scarcity → stabilization/relief → crossing dangerous bottlenecks → summit reconnection**.

All 10 design principles govern the slice:
1. **Clear Goal & Payoff:** Always-visible 3-phase objectives with instant lighting, hologram, and stability payoffs.
2. **Keep It Fresh:** Visual states evolve (`dormant/ruin → construction → unpowered → operational → damaged → beacon broadcast`), new mechanics unlock each phase, and mechanics compose (e.g., elevation × solar × wind surge × substation buffer).
3. **No Empty Space (Time Is Money):** Every region carries distinct salvage/yield value; roads cut travel times dramatically.
4. **Follow the Flow:** The central valley radiates naturally along 4 visible corridors (`OLD_CITY_SPUR` / Highway, `MAIN_SETTLEMENT_ROAD`, `SOUTH_GORGE_CROSSING`, `NORTH_PLATEAU_PASS`).
5. **Focused Design Language:** Zero combat/RPG bloat—strictly Salvage → Build → Wire Dependencies → Harden Fault Tolerance → Scale.
6. **Less Is More:** Compact HUD, 8 purposeful structures, crisp `4 m` RTS grid snapping.
7. **Active Nature:** Slope (`> 0.095`), Gorge (`-5.2 m`), Highland Altitude (`+11.45 m`), Roads (`+45%–80%` speed), and Gorge Moisture (`+50%` water) directly change rules.
8. **Don't Railroad:** Multiple valid expansion paths (West Old City electronics vs. East Industrial fabrication vs. South Frontier solar/water) and power mixes (Diesel vs. Solar vs. N+1 Hybrid).
9. **Responsiveness:** Live `4 m` cursor placement ghost with exact rejection reasons, instant preview of power/water links before placing, animated unit/truck responses.
10. **Representation:** Systems are legible directly in 3D space via ground conduit beams, building status indicators, construction scaffolding, resource piles, and carried crates.

---

## 2. Geographical Layout

```text
                [NORTHERN HIGHLAND PLATEAU +11.45m]
                Stepped Limestone Cliff + Wind Exposure
                Bonus: +40% Solar | Req: Comms Summit LOS
                           ▲
                           │ NORTH_PLATEAU_PASS (Chokepoint Ramp)
                           │
[OLD CITY TERRACE +2.2m]   │                 [EASTERN INDUSTRIAL BASIN +1.85m]
High-Value Electronics  ◄──┼──► [CENTRAL VALLEY +0.65m] ──► Quarry Ore & Heavy Pads
Highway Corridor (1.8×)    │    Safe Starting Hub           (+25% Fab/Quarry Yield)
                           │
                           ▼ SOUTH_GORGE_CROSSING (Ford Chokepoint)
                [SOUTHERN DRY GORGE -5.2m]
                Blocks Buildings | +50% Water Rim Bonus
                           │
                           ▼
                [SOUTH FRONTIER SHELF +4.9m]
                Clean Expansion Plateau + Timber Groves
```

---

## 3. Gameplay Relationships

| Region | Elevation | Movement | Construction | Natural Modifier | Strategic Role |
| --- | --- | --- | --- | --- | --- |
| `central-valley` | `+0.65 m` | `1.0×` (Dirt `1.45×`) | Ideal (`0.65 m` flat) | Balanced, sheltered (`0.7×` storm wear) | Cold-start Command & Life Support |
| `old-city` | `+2.20 m` | Highway `1.8×`, Spur `1.45×` | Flat asphalt shelf | Rich `Electronics` & `Scrap`, long haul without cache | High-value pre-collapse salvage |
| `industrial-basin` | `+1.85 m` | Main Road `1.45×` | Wide heavy pads | Quarry `Scrap` + `+25%` Workshop speed, high wear | Mass production & bulk warehousing |
| `dry-gorge` | `-5.20 m` | `0.65×` off-ford | Blocked (`dry-gorge`) | Rim (`<= 34 m` from gorge) grants **+50% Water** | Hazard chokepoint & water aquifer |
| `south-frontier` | `+4.90 m` | Ford `1.45×` | Flat shelf | Timber border & `+15%` Solar | Clean secondary expansion zone |
| `north-plateau` | `+11.45 m` | Narrow switchback | Flat summit pad | **+40% Solar**, **Comms LOS**, `1.35×` storm wear | Late-game power & Phase 3 Relay |

---

## 4. Resources and Infrastructure

- **Resources:**
  - `Scrap`: Primary structural material (`Central`, `Industrial Quarry`, `Old City`, `Highway Wrecks`).
  - `Timber`: Framing & shelter material (`Valley Groves`, `South Frontier`).
  - `Electronics`: Control logic, substations, workshops, and `Comms Relay` (`Old City` ruins or fabricated at `Maintenance Workshop`).
  - `Water`: Survival need for crew (`Water Supply Station`, boosted `+50%` near `Dry Gorge`).
  - `Power (kW)`: Real-time grid balance (`Power Generator`, `Solar Array Bank`, distributed by `Electrical Substation` & `Central Hub`).
- **Network Radius & Links:**
  - `Central Hub`: `36 m` local grid + `65`-unit L1 Storage Cache (`+15` emergency backpack = `80` total).
  - `Electrical Substation`: `38 m` power distribution radius; relays grid power across regions and buffers local surges.
  - `Water Supply Station`: `42 m` water network radius.
  - `Storage Warehouse`: `+45` storage capacity and acts as a **local haulage drop-off cache** (eliminating long trips back to Central Hub).

---

## 5. City-Building Implications

- **Early Game (Phase 1):** Repair/boot the dormant `Central Hub` (`Hero` terminal interaction or repair), clear nearby `Scrap`/`Timber`, establish `Power` + `Water` + `2× Residential Shelters` inside the sheltered `Central Valley`.
- **Mid Game (Phase 2):** Expand into at least **2 frontier regions**, deploy a `Storage Warehouse` + `Maintenance Workshop` to unlock local Electronics fabrication, and eliminate **Single Points of Failure** before the **Grid Surge** hits.
- **Late Game (Phase 3):** Route power and logistics up `NORTH_PLATEAU_PASS`, construct and sustain the `Communication Tower` on the `+11.45 m` plateau through the **Peak Storm Surge**, and fire the **Reboot Broadcast**.

---

## 6. Computer Science Integration

1. **Modularity (Districts):** Clustering complementary structures within `28 m` forms recognizable functional districts (`Power Grid`, `Logistics Cache`, `Habitat Sector`, `Relay Summit`), improving efficiency.
2. **Networking (Graph Connectivity):** Power and Water propagate along topological proximity links (`Hub/Generator/Solar ↔ Substation ↔ Consumers`). Isolated buildings cannot run (`unpowered` state).
3. **Data Structures (Cache Locality):** Placing a `Storage Warehouse` next to an extraction region acts as an `L2` cache—haulers deposit locally (`O(1)` short trip) rather than traversing the entire map (`O(n)`).
4. **Dependency Management (DAG):** `Workshop` depends on `Power + Scrap`; `Residential` depends on `Power + Water`; `Comms Tower` depends on `Elevation >= 9 m + Power + Substation Relay`.
5. **Fault Tolerance (`N+1` Redundancy):** If total power comes from a single generator (`SPOF`), a Grid Surge faults it and triggers a settlement-wide blackout. Maintaining `>= 2` active power sources (or Substation-buffered hybrid Solar + Diesel) guarantees automatic failover.
6. **Scalability:** Reserving highway/pass corridors allows multi-region growth without gridlocking pathfinding.

---

## 7. Procedural / Structured Generation Rules

- Deterministic seed + `WorldQueryAdapter` decoupled from Three.js:
  - Uses `mapTerrain.ts` height/slope/region/road splines and `mapGrid.ts` validation rules.
  - Salvage nodes and starter ruins are deterministically validated for **walkable access** via `GridPathfinder` (`findNearestWalkableCell` + reachability from `Central Hub` spawn) so no essential node is ever stranded.

---

## 8. Technical Implementation

- **`src/sim/game/` (Pure TypeScript — Zero React/Three imports):**
  - `types.ts`, `buildingCatalog.ts`, `worldBlueprint.ts`, `gameEngine.ts` (`RebootGameSim` at fixed `20 Hz` via `FixedTimestepRunner` + `GridPathfinder`).
- **`src/game/` (Playable 3D Client & HUD):**
  - `worldAdapter.ts`: Bridges `mapTerrain.ts` + `mapGrid.ts` into `WalkableGridData` (road speed tile weights) and `WorldQueryAdapter`.
  - `GameScene.tsx`: Reuses `RebootWorldMap`, `RebootLightingRig`, `Outlines`, Phase 2 GLBs (including `wip-p2-construction-*` during assembly), Phase 3 rigged characters/vehicles/props, 3D power/water conduit lines, and live `4 m` cursor placement ghost.
  - `GameHud.tsx` & `GameApp.tsx`: Responsive RTS controls (`Left-click` select/place, `Right-click` move/salvage/repair, `WASD` pan, `Space` pause, `1/2/3` sim speed, `Q/E` or region buttons).

---

## 9. Validation

- **Automated Unit Tests (`tests/unit/game-sim.test.ts`):**
  1. Walkable reachability of starting hub and all regional resource nodes.
  2. Terrain build rules (rejects steep slopes & dry gorge; applies Plateau Solar `+40%` & Gorge Water `+50%`).
  3. Dependency & network propagation (`unpowered` when disconnected, `operational` when Substation/Power links).
  4. Fault-tolerance surge test (single source blacks out; `N+1` redundant network survives).
  5. Full Phase `1 → 2 → 3 → Victory` progression simulation.
- **Static & Build Checks:** `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`.

---

## 10. Potential Problems & Trade-offs

- **Isometric occlusion on North Plateau cliff edge:** Keep tall buildings slightly set back from the southern escarpment rim (`z <= -76`) and keep placement clearance strict (`2 m` pad gap).
- **Mid-game stall if Old City is too far:** Solved by `1.8×` Asphalt Highway speed for haulers + optional `Maintenance Workshop` recipe (`Scrap + Timber → Electronics`) so players are never soft-locked.
- **Performance during dynamic building placement:** Reuse `applyRebootSurfaceStyle` + memoized GLTF clones (`SkeletonUtils.clone`) and pooled instanced VFX so frame times stay smooth.
