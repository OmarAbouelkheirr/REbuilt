# REBOOT — Asset & Design Inventory

> **Status: PLANNING — not approved, nothing produced.** Part of the production roadmap ([`PRODUCTION_ROADMAP.md`](PRODUCTION_ROADMAP.md)).
> Based on design [Revision 5](../design/GAME_DESIGN_PLAN.md). Inventory taken 2026-12-07 at commit `e0390ce`, plus the local collection at `D:\Downloads\Game assets`.
> All production follows the 2-gate workflow (`docs/pipeline/ASSET_PIPELINE.md`) and the locked style (`docs/style/VISUAL_STYLE_LOCK.md`). Nothing has been downloaded or imported for this plan.

## 0. How to read this inventory

**Status codes:**

| Code | Meaning |
| --- | --- |
| **READY** | Exists and approved (`Game Ready`); usable as is |
| **REVIEW** | Exists, waiting on Gate 2 (or Gate 1) review |
| **MODIFY** | Exists, but needs changes for the game design (new states, sockets, animations, restyle) |
| **SOURCE** | Missing; adapt from a licensed pack (local or online), then restyle to REBOOT |
| **CREATE** | Missing; author in Kiln, code or 2D tools |
| **CUT** | Exists but not needed by the design; keep in the catalog, don't spend time on it |

**Priority:**

| Priority | Needed for |
| --- | --- |
| **P0** | Pre-production approval or M1 prototype |
| **P1** | M2 vertical slice |
| **P2** | Mid campaign (M3–M5) |
| **P3** | Endgame or polish (M6–M7) |

**Milestones (M0–M7):** see [`PRODUCTION_ROADMAP.md`](PRODUCTION_ROADMAP.md) §3.

**Spec baseline** (from `src/style/tokens.json`; applies to every 3D asset):

| Category | Triangle budget (LOD0) | Scale reference |
| --- | --- | --- |
| small-prop | 150–1,200 | Crate 1 m |
| medium-prop | 800–4,000 | — |
| vehicle | 2,500–8,000 | Vehicle length ~4.2 m |
| building | 3,500–14,000 | Footprint 8 m (2×2 tiles of 4 m) |
| hero-building | 6,000–20,000 | Footprint 12 m (3×3 tiles) |
| character | 2,000–6,000 | Height 1.8 m; doors 2.4 m |
| ruin | 1,000–8,000 | — |
| environment | 100–2,000 | Roads 6 m wide |

**Material roles:**

- `painted-concrete`, `industrial-steel`, `dark-machinery`, `safety-paint`, `painted-wood`
- `weathered-ruin`, `matte-terrain`, `tinted-glass`, `solar-cell`
- `emissive-tech`, `emissive-amber`, `ink-outline`

**Every asset must have:**

- Y-up orientation, origin at ground center, forward `+X`;
- named sockets for interaction;
- GLB output optimized with Meshopt;
- palette-only colors;
- outline-friendly silhouettes.

---

## 1. Existing project assets

### 1.1 Buildings (Phase 2, all `Game Ready`)

**Shared needs.** Every building used in the game needs **game states**. The previewer already supports 4 visual states (operational, inactive, damaged, construction). The game adds two more:

- **malfunctioning:** running buggy code;
- **tripped / offline:** a system failure.

Programmable buildings also need a **control-panel socket** (`socket_control_panel`), where the hero opens the building's code.

| Asset | Tris | Anim | Sockets | Game role (Rev 4) | Programmable? | Status → needed | Priority |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `p2-central-hub` | 6,440 | `idle_active` | power, water, data, status | HQ, HUB, Knowledge Library, network | Yes (network) | READY → **MODIFY**: boot-up sequence (dark → powered), control panel socket, Library terminal socket | P0 |
| `p2-power-generator` | 2,444 | `generator_idle` | power, exhaust ×2 | Main power; Act 2 overload bug | Yes | READY → **MODIFY**: tripped state, overload VFX sockets | P0 |
| `p2-storage-warehouse` | 2,880 | `bay_door_cycle` | loading point | Resource storage; full-warehouse edge case | Yes | READY → **MODIFY**: fill-level indicator (0/50/100%), control panel | P0 |
| `p2-maintenance-workshop` | 2,848 | `arm_sweep` | loading point, exhaust | Repair Kits; manufacturing (Act 4) | Yes | READY → **MODIFY**: production cycle animation states, output bay socket | P2 |
| `p2-water-supply-station` | 3,492 | `pump_valve_idle` | water | Supplies; events mission (Act 2) | Yes | READY → **MODIFY**: tank-level indicator, control panel | P1 |
| `p2-residential-shelter` | 892 | `hvac_fan_idle` | power, water | Housing; population growth | **No** (not functional per the design §4.1 test) | READY | P1 |
| `p2-communication-tower` | 2,976 | `radar_sweep` | power, data | Messages and network (Act 5) | Yes | READY → **MODIFY**: message pulse emitter socket | P3 |
| `p2-electrical-substation` | 1,564 | — | power | Power distribution, load shedding | Yes | READY → **MODIFY**: breaker states | P2 |
| `p2-solar-array-bank` | 404 | — | power | Secondary power | Yes | READY (low tris; fine) | P2 |
| `p2-construction-site-kit` | 864 | `crane_operate` | — | Construction of any footprint (1×1 to 3×3 variants exist as WIP GLBs) | Yes (build order) | READY | P1 |
| `p2-utility-connections-kit` | 1,828 | — | — | Pipes and cables between buildings | No (decorative connection) | READY → **MODIFY**: animated "data/power flow" material for message VFX | P2 |
| `p2-industrial-props-kit` | 8,000 (**over budget 1,200**) | — | — | Dressing (crates, barrels) | No | READY → **MODIFY**: split into individual props under budget | P1 |
| `p2-modular-building-kit` | 11,206 (**over budget 4,000**) | — | — | Shells for extra structures | No | READY → **MODIFY**: split and decimate | P2 |
| `p2-combined-settlement` | 28,328 | — | — | Composition check (disposable) | — | **CUT** (keep as reference) | — |

**Missing buildings (CREATE):**

| Asset | Category | Footprint | Purpose | Priority |
| --- | --- | --- | --- | --- |
| `gate-barrier` (functional gate) | medium-prop | 1×1 | Access control, conditionals (Act 2), legacy inverted-check bug | P1 |
| `water-tank` (part of the water station) | — | — | Visible tank level for Events mission; could be a station variant | P1 |
| `meridian-relay-node` | building | 2×2 | Relay network for Act 5 (unreliable relays) | P3 |
| `meridian-data-terminal` | small-prop | — | Exploration and knowledge pick-ups (archive logs, manuals) in the salvage yard office, old depot and the Hub archive room | P1 |

### 1.2 Machines and vehicles (Phase 3, waiting on Gate 2)

| Asset | Tris | Anim | Sockets | Game role | Status → needed | Priority |
| --- | --- | --- | --- | --- | --- | --- |
| `p3-utility-cart` (**Hauler**, Cart-1) | 348 (**under vehicle budget**) | `wheel_roll` | cargo ×2, push, tow | First programmable machine | REVIEW → **MODIFY**: raise detail toward the 2,500 minimum (or recategorize as medium-prop); add status light node; malfunction variant; cargo states (empty, materials, supplies, repair kits) | **P0** |
| `p3-logistics-forklift` (**Lifter**) | 1,094 | `drive_roll`, `fork_lift_cycle` | pallet, driver | Stacking and loading | REVIEW → **MODIFY**: status light, malfunction variant, remove driver seat need (autonomous) or keep empty | P1 |
| `p3-utility-truck` (**Truck**) | 1,293 | `drive_roll`, `steer_turn` | driver, cargo ×2 | Travel, convoys | REVIEW → **MODIFY**: status light, malfunction variant, larger cargo bed states | P2 |
| `p3-portable-terminal` | 909 | — | interact_front | Hero's terminal (held/placed); world terminals | REVIEW → **MODIFY**: screen-on/off states using the `emissive-tech` role | P1 |

**Missing machines (CREATE / SOURCE):**

| Asset | Purpose | Approach | Priority |
| --- | --- | --- | --- |
| **MERIDIAN machine family look** | All machines share one manufacturer identity: MERIDIAN teal/slate livery, logo decal, status light bar, "corrupted" variant (amber/red fault strobe, flickering screen) | CREATE (material and decal variant; no new meshes) | **P0** |
| `meridian-unit-captured` | Act 4 reverse-engineering subject; distinctive larger machine with an open service hatch | CREATE in Kiln (vehicle budget) | P2 |
| `abandoned-civilian-vehicles` (3–4 shells) | Roadside dressing along the valley roads and the road to the relay; recent abandonment, not wrecks | SOURCE: Kenney Car Kit (CC0, online) → restyle to palette, dust/abandoned material | P2 |
| Machine **status light bar** module | Shared attachable node showing idle, running, error and paused | CREATE (small-prop) | **P0** |

### 1.3 Characters (Phase 3, waiting on Gate 2; Gate 1 waived)

All are Quaternius Ultimate Modular Men/Women + Survival Pack, retargeted to UAL1+2. Each has about 5,500 tris, 5 sockets (`hand_r`, `hand_l`, `carry`, `backpack`, `head`) and these 12 clips:

- `Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`, `PickUp_Table`, `Walk_Carry_Loop`, `Fixing_Kneeling`
- `Interact`, `Driving_Loop`, `Sitting_Idle_Loop`, `TreeChopping_Loop`, `Idle_Talking_Loop`, `Idle_FoldArms_Loop`

| Asset | Proposed role (Rev 4) | Status → needed | Priority |
| --- | --- | --- | --- |
| `p3-programmer-hero` | **Protagonist** (fixed; name deferred) | REVIEW → **MODIFY**: hero-quality pass (distinct silhouette at RTS zoom; signature item = wrist terminal); extra clips (§4.1); expression-free face is fine at zoom; **portrait** for dialogue | **P0** |
| `p3-worker-builder-female` | **Mara**, foreman | REVIEW → portrait, unique color accent | P1 |
| `p3-worker-technician` | **Teo**, technician | REVIEW → portrait | P1 |
| `p3-survivor-elder` | **Ruth**, elder | REVIEW → portrait | P1 |
| `p3-logistics-driver` | Former logistics coordinator (teaches **Lists**) | REVIEW → portrait | P2 |
| `p3-operator-female` | Radio operator (teaches **Messages**) | REVIEW → portrait | P3 |
| `p3-engineer-chief`, `p3-engineer-female`, `p3-mechanic-punk`, `p3-medic-female`, `p3-scout-female`, `p3-security-warden`, `p3-survivor-female`, `p3-survivor-male`, `p3-survivor-punk-female`, `p3-worker-builder` | Settlers (no cap; population grows) | REVIEW → normal Gate 2 review | P1–P2 |

**Risk: style fit.** These are adapted low-poly CC0 characters. Gate 2 must confirm they meet "mature, semi-realistic stylized" at RTS zoom next to the Phase 2 buildings. If they read as toy-like, the fallback is a **shared custom base character**: one Kiln- or Blender-authored base mesh, restyled outfits and the same UAL rig. Decision point: D-07 (§7).

**Note on "security-warden":** the role must not imply combat; in-game it is a settler with a gate-keeper job.

### 1.4 Props and resources

| Asset | Status | Game role | Needed | Priority |
| --- | --- | --- | --- | --- |
| `p3-resource-props-kit` (7 modules) | REVIEW | Resources | **MODIFY**: map to the 4 resources. Materials = `res_scrap_metal` / `res_steel_ingots` / `res_timber_bundle` / `res_electronics_pcb` (visual variants); Supplies = `res_supply_crate` (+ water/food variant); Repair Kits = `res_repair_kit`; `res_fuel_canister` → dressing only. Add **carried** and **stockpile** (small/medium/large) versions | **P0** |
| `p3-tools-equipment-kit` (6 modules) | REVIEW | Hero and settler held items | Keep: wrench, tablet scanner, welder (repair VFX), floodlight (dressing only, not programmable), field pack | P1 |
| `test-validation-crate` | Game Ready (disposable) | — | CUT | — |

### 1.5 Environment (Phase 1, waiting on review)

The map is **deferred until needed** (design §9). Environment assets are reviewed only as far as the prototype and slice need them, on the existing prototype map.

| Asset | Status | Needed for | Action | Priority |
| --- | --- | --- | --- | --- |
| `p1-base-terrain-landforms` | REVIEW (G1 OK) | Home Valley prototype terrain | Gate 2 review for slice use | P1 |
| `p1-ground-materials-textures` | REVIEW (G1 OK) | Terrain surfaces | Gate 2 | P1 |
| `p1-ground-transitions-edges` | REVIEW (G1 OK) | Terrain blends | Gate 2 | P1 |
| `p1-low-vegetation-details` | REVIEW (G1 OK) | Dressing | Gate 2 | P1 |
| `p1-sparse-trees-shrubs` | REVIEW (G1 OK; 4,432 tris, over budget) | Dressing | Gate 2 + reduce | P1 |
| `p1-rocks-earth-details` | REVIEW (2,452 tris, over budget) | Dressing | Gate 2 + reduce | P1 |
| `p1-nature-trees-kit`, `p1-nature-rocks-kit` (Quaternius CC0) | REVIEW | Dressing alternative | Choose **one** tree/rock family (custom Kiln vs Quaternius) for consistency; cut the other | P1 |
| `p1-geological-landmarks`, `p1-roadside-infrastructure` | Awaiting reference | — | Defer until a mission needs them | P3 |
| `p1-combined-environment` | Disposable | — | CUT (reference only) | — |

**Missing environment (only when the map trigger fires):**

| Kit | For | Source plan | Priority |
| --- | --- | --- | --- |
| **Expansion-zone kit** (home map surroundings): salvage yard with a small MERIDIAN office, scrap piles and salvage nodes; fields and irrigation; river pump station; old depot; outer gate; power-line pylons; one-lane river bridge; comm tower | Acts 3–5 | **ADAPT + CREATE**: Kenney Industrial/Factory and Quaternius kits already in use, plus a few Downtown City MegaKit pieces (CC0, now local) for the depot and office shells, restyled to palette; MERIDIAN office, bridge and comm tower authored in Kiln | P1 (Act 3) |
| **Relay Station kit** (small map) | Act 5 (5.3–5.4) | **CREATE**: relay mast, equipment huts, hillside terrain, access road; reuse valley kits for the rest | P2 |
| ~~Old City kit~~ (playable) | **Out of v1** (Revision 5, D-18) | — | — |
| **City set (opening film only)**: 12–20 restyled buildings, streets, traffic lights, cars, a low-detail skyline; districts with on/off looks | Opening cutscene shots 1–8 and 10 | **ADAPT**: Downtown City MegaKit + `kenney_car-kit` (CC0, local), restyled to palette; power station and water tower from existing kits. **Imported 2026-12-10** as `pc-city-downtown-kit` (14 parts) and `pc-city-cars-kit` (8 cars), **Model Approved (Gate 2, 2026-12-10)**. See [OPENING_CUTSCENE_PLAN §6](OPENING_CUTSCENE_PLAN.md) | P1 |
| **Relay Station kit**: relay nodes, cable runs, hillside site | Act 5 | CREATE (reuses utility-connections and comm-tower language) | P3 |
| **Road kit** (asphalt, dirt road, junctions) | Home Valley (existing procedural roads may suffice) | Existing procedural ribbon; add only if needed | P2 |
| **Salvage node** (active/depleted) | Materials gathering | CREATE (medium-prop, 2 states) | P1 |

### 1.6 Textures and materials

| Item | Status | Action |
| --- | --- | --- |
| Phase 1 ground textures (`public/textures/phase-1`, generated by script) | REVIEW | Keep; Gate 2 with terrain |
| Phase 2 industrial textures (generated by script) | READY | Keep |
| Kenney/Quaternius pack atlases (`assets/textures/*`) | In use | Keep |
| **New material variants** | Missing | CREATE as variants of the existing roles, **no new palette colors**: `malfunction-fault` (emissive amber/rust strobe), `offline-dim` (desaturated, emissive off), `abandoned-dust` (overlay for Old City), `ghost-history` (translucent cyan for Rewind ghosts), `holo-placement` (valid/invalid placement) |
| **Decals** | Missing | CREATE: MERIDIAN logo, machine IDs (`CART-1`), hazard stripes, stencil labels |

---

## 2. Local collection triage (`D:\Downloads\Game assets`)

The licenses below were read from each archive's own license file.

| Archive | Contents | License | Fit with REBOOT style | Verdict |
| --- | --- | --- | --- | --- |
| `kenney_city-kit-industrial_2.0` | Industrial 3D kit | CC0 | Already adapted into Phase 2 | **In use** |
| `kenney_factory-kit_3.0` | Factory 3D kit | CC0 | Already adapted | **In use**; source for workshop and production details |
| `Modular SciFi MegaKit[Standard]` (Quaternius) | Modular sci-fi walls, platforms, props | CC0 | Already used for Phase 2 trims | **In use**; source for MERIDIAN interior and terminal details |
| `Survival Pack - Sept 2020` (Quaternius) | Survival props | CC0 | Already used for characters and props | **In use** |
| `Universal Animation Library` 1 & 2 (Quaternius) | Large animation library (with/without root motion) | CC0 | Already the character rig | **In use; source for all extra clips** (§4.1) |
| `Stylized Nature MegaKit[Standard]` (Quaternius) | 68 nature models | CC0 | Adapted into `p1-nature-*` | In use (pending the one-family decision) |
| `Textured Stylized Trees - May 2020`, `Ultimate Stylized Nature - May 2022` (Quaternius) | Trees, nature | CC0 | Brighter, more cartoon than the locked look | **Reserve** (only if the nature family needs variants; restyle required) |
| `kenney_particle-pack` | 80 greyscale particle textures (smoke, sparks, flares, rings, lightning, magic) | CC0 | Greyscale and tintable to palette, which suits the style | **Adopt** for VFX textures (§5) |
| `kenney_smoke-particles` | Smoke sprite sheets | CC0 | Tintable | **Adopt** for exhaust and dust |
| `Textured Models` / `Models with Materials` | Modular low-poly town buildings (1–6 stories), FBX/OBJ/Blend | **No license file in archive** (appears to be Quaternius' textured building pack) | Generic town; usable as **Old City shell bases** after restyle | **Verify license at source before any use**; candidate for P2 |
| `free city pack` | Small city kit (roads, bench, hydrant, car, buildings) | **No license file** | Generic | **Do not use** unless the source and license are confirmed |
| `KayKit_City_Builder_Bits_1.0_FREE` | Toy-style colorful city | CC0 | Bright, toy-like: violates the style lock ("zero toy-like") | **Reject** (maybe road layout reference only) |
| `KayKit_Space_Base_Bits_1.0_FREE` | Toy-style Mars base | CC0 | Explicitly off-style (Mars, toy-like) | **Reject** |
| `KayKit_Adventurers_2.0_FREE` | Fantasy adventurer characters and animations | CC0 | Fantasy | **Reject** |
| `kenney_ui-pack` (UI Pack 2.0) | Glossy depth buttons (rectangle, square, round) in 5 colours, checkboxes, inputs, sliders; SVG with 4 flat fills per button; Kenney Future fonts; UI sounds | CC0 | Chosen 2026-12-07 after the playtest: soft and approachable like the reference branch, and the flat fills recolour cleanly to palette ramps | **Adopted**: recoloured copies and the font in `src/game/ui/kit/` via `scripts/build-ui-kit.mjs`; licence included |
| `kenney_ui-pack-space-expansion` | Rounded panels with corner screws, notched and tabbed panels, depth buttons, progress bars, cursors, target brackets; PNG + **SVG** in 6 color sets; Kenney Future fonts | CC0 | Re-evaluated twice (2026-12-07). The panels and buttons (screws, bevels) are **too rigid and retro** for the "bright workshop" direction and would let the pack dictate our look. Small parts recolor easily (SVGs use ~10 flat fills) | **ADAPT small parts only**: cursors, target/selection brackets, bar end caps. **Do not use** its panels or buttons; ours are custom (UI_UX_SPEC §1) |
| `kenney_ui-pack` (2.0) | Basic buttons, checkboxes, radio, sliders, arrows, stars; 6 `.ogg` clicks; Kenney Future fonts | CC0 | Gloss buttons and stars look casual; checkbox, toggle, slider and arrow shapes are neutral | **ADAPT selectively**: checkbox, toggle, slider and arrow shapes (recolored); clicks as placeholder SFX. Skip gloss buttons and stars |
| Kenney Future / Future Narrow fonts (in both UI packs) | Rounded geometric display font | CC0 | Works for short caps labels | **Candidate** small-heading font (UI-01 compares it with OFL alternatives) |
| `UIBundleFree` | Pixel UI sheets (horror, medieval, pastel, cozy) | **No license file** | Pixel art: off-style | **Reject** |
| `kenney_isometric-city` | 2D isometric city sprites | CC0 | 2D: not applicable | **Reject** |
| `Tiny Swords` (both) | 2D pixel fantasy RTS | No license file in archive | 2D fantasy | **Reject** |
| `Pixel Crawler - Free Pack` | 2D pixel exterior | Custom terms | 2D pixel | **Reject** |
| `Modern_Interiors_Free_v2.2` | 2D pixel interiors | **Non-commercial only** | 2D pixel; license forbids commercial use | **Reject** |
| `pvfx-foundry-thirteen-spritesheets` | 353 pixel-art VFX | CC0 for sprite sheets (scoped) | Pixel art clashes with 3D painterly | **Reject** for world VFX (possible UI emote reference only) |
| `stylized-vfx-flipbooks-lite` | Comic combat flipbooks | Per-buyer commercial license | Comic combat look; no combat in REBOOT | **Reject** |
| `Enjoyable Quicksilver 2083 ...zip` | A mod for another game (AMUMSS metadata) | — | Unrelated | **Ignore** |

**Summary.** The local collection covers the 3D base kits already in use, the full animation library and good particle textures. It has **useful UI parts but no UI kit that defines our look**: cursors, brackets, toggles and sliders from the Kenney packs (recolored), a candidate heading font; **no audio (beyond 6 clicks), no body or code fonts and no Old City kit with a confirmed license.** The pixel UI packs (`UIBundleFree`, `Tiny Swords`) stay rejected: off-style, and no license file. *Note:* `Downtown City MegaKit[Standard].zip` and `kenney_car-kit.zip` are now in the local collection (§3 lists them as online sources); their import still waits for plan approval.

---

## 3. Online sources (researched, not downloaded)

These were checked for licensing compatible with a commercial release. **Nothing is downloaded until the plan is approved and each item passes the import gate** (`npm run asset:import-pack` records source and license; Gate 2 applies).

| Need | Source | License | Use |
| --- | --- | --- | --- |
| Depot and office shells (expansion zones; Old City only if D-18 keeps it post-launch) | [Quaternius Downtown City MegaKit](https://quaternius.com/packs/downtowncitymegakit.html) | CC0 (60–70% of the pack free) | Shell bases for a few expansion-zone buildings, restyled (P1–P2) |
| Abandoned civilian cars | [Kenney Car Kit](https://kenney.nl/assets/car-kit) | CC0 | Vehicle shells (P2), restyled to dusty palette |
| UI and interface sounds | [Kenney Interface Sounds](https://kenney.nl/assets/interface-sounds), [Kenney UI Audio](https://kenney.nl/assets/ui-audio), [Kenney Digital Audio](https://kenney.nl/assets/digital-audio), [Kenney Sci-Fi Sounds](https://kenney.nl/assets/sci-fi-sounds) | CC0 | Placeholder-to-final UI clicks, terminal beeps, machine hums |
| High-quality SFX library | Sonniss GDC Game Audio Bundles ([coverage of the 2026 bundle](https://rekkerd.org/sonniss-releases-gdc-2026-game-audio-bundle/)) | Royalty-free, no attribution; no unmodified redistribution; recent bundles forbid AI training | Industrial machinery, motors, ambience, foley. **Read the current license at sonniss.com before use** |
| UI icon bases | [Kenney Game Icons](https://kenney.nl/assets/game-icons), [Kenney Board Game Icons](https://kenney.nl/assets/board-game-icons) | CC0 | Candidate bases for the soft, filled pictogram icon style (UI-07); recolored and redrawn to one style. To evaluate, not yet checked in detail |
| PBR texture references / detail | [Poly Haven](https://polyhaven.com/license) | CC0 | Reference or source for concrete/rust detail maps (must be repainted toward the matte painterly style, not used photoreal) |
| Icons (base shapes) | [game-icons.net](https://game-icons.net/about.html) | **CC BY 3.0** (attribution per author) | Optional base for some icons. Prefer custom icons; any used icon is credited by author |
| UI and code fonts | [IBM Plex Sans / Plex Mono](https://en.wikipedia.org/wiki/IBM_Plex) | SIL OFL (ship the license text with the font) | Body UI text and the code editor |
| Music (fallback only) | [Scott Buckley library](https://scottbuckley.com.au/library/using-this-music) | CC BY 4.0, attribution required; some tracks need a paid license | Fallback ambient tracks if no commission; check each track |

**Recommendation:** a **commissioned soundtrack** (or a single composer working from the audio brief) is the best route to a cohesive identity. The CC BY library is a fallback for the prototype and slice.

---

## 4. Missing assets by discipline

### 4.1 Animation

| Item | Source | Priority |
| --- | --- | --- |
| Hero: `Type_Terminal` (typing on wrist or portable terminal), `Inspect` (lean/scan), `Repair_Standing`, `Shutdown_Machine` (reach-in), `Celebrate_Small`, `Think` (hand to chin), `Point` | UAL 1/2 (local, CC0): pick the closest clips, retarget with the existing pipeline | **P0** (Type, Inspect, Repair) / P1 |
| Settlers: `Work_Hammer`, `Carry_Idle`, `Sit_Ground`, `Wave`, `Worried_Idle`, `Cheer` | UAL 1/2 | P1 |
| Machines: `boot_up`, `shutdown`, `error_shake` (short jitter), `malfunction_loop` (stutter/loop), `cargo_load` / `cargo_unload` | Authored per GLB (Kiln or Blender); node-transform clips | **P0** (Hauler) / P1 |
| Buildings: `power_on` / `power_off` transitions, `tripped` (breaker drop, lights off), `production_cycle` (workshop), gate `open` / `close` | Kiln animation clips on existing named nodes | P0 (generator, Hub) / P1 |
| Hero dialogue portraits idle (subtle) | 2D (no animation) for v1 | — |

### 4.2 VFX

The style rule applies: matte painterly, palette-tinted and restrained; cyan only for tech.

| Effect | Used for | Texture source | Priority |
| --- | --- | --- | --- |
| Selection ring and hover outline | All selectable objects | Code (existing selection-green token) | P0 |
| Placement hologram (valid/invalid) | Building placement | Code + `holo-placement` material | P1 |
| Program execution trail (current target line and path) | Running programs | Code (line + pulse) | **P0** |
| Error marker "?" and stop pulse | Problem reports | Sprite (custom) + Kenney ring | **P0** |
| Rewind **ghost** (translucent machine at the past position, cargo shown) | Debugging | `ghost-history` material | **P0** |
| Repair sparks / welding | Repair, recovery | Kenney particle pack (spark, flare) | P1 |
| Exhaust smoke | Generator, truck | Kenney smoke particles | P1 (exists as code VFX) |
| Malfunction flicker and fault strobe | Corrupted machines and buildings | Material animation | **P0** |
| Overload arc / tripped breaker burst | Generator bug (Act 2) | Kenney lightning + spark (amber-tinted, not blue-white) | P1 |
| Data / message pulse along cables | Messages concept (Act 5), Hub network | Code shader on `utility-connections` | P3 |
| Patch propagation wave (finale) | Ending | Code shader ring + light-up sequence | P3 |
| Construction dust and hologram build | Construction | Existing (`hologram_build`) | P1 |
| Knowledge unlock flourish (UI) | Library unlocks | 2D UI animation | P1 |

### 4.3 Lighting

| Item | Description | Priority |
| --- | --- | --- |
| **Day lighting** | Existing token rig (locked) | READY |
| **Time-of-day keys:** dawn, day, dusk, night | Needed if the day/clock is visual. Night shows the value of power: functional buildings light up, offline ones stay dark. **Requires approval to extend tokens** (locked file) or a separate lighting-presets file | P1 (decision D-12) |
| Interior / emissive accents | Hub screens, terminals (`emissive-tech`), bay lamps (`emissive-amber`) | P1 |
| Relay Station lighting mood | Same sun, clearer and windier hilltop air | P2 |
| Finale lighting sequence | Lights returning across the horizon | P3 |

### 4.4 Cinematics

All cinematics are **in-engine** (no pre-rendered video), using scripted camera paths, letterboxing, subtitles and existing assets. This keeps visual consistency and cost low.

| Cinematic | Length | Content | Priority |
| --- | --- | --- | --- |
| Opening | ~60 s | Title over the dark valley; the looping hauler; the hero arrives by foot | P1 |
| Hub boot | ~15 s | Hub powers on; HUB's first message | P1 |
| Act transitions (×4) | 15–30 s each | Establishing shots, travel departure and arrival | P2 |
| The update logs reveal | ~40 s | Terminal-based reveal (UI-driven, archive text), the hero's reaction | P2 |
| Finale: patch propagation | ~60 s | Wave of lights; other settlements answering | P3 |
| Credits | — | Over the living settlement | P3 |

### 4.5 Audio

See [`AUDIOVISUAL_SPEC.md`](AUDIOVISUAL_SPEC.md) §4–§6 for the full cue lists.

| Category | Count (est.) | Source | Priority |
| --- | --- | --- | --- |
| Music: main theme, 5 act themes, investigation/tension layer, finale, menu | ~10 tracks + stingers | Commission (recommended) or CC BY fallback | P1 (theme + Act 1) |
| Ambience: valley wind, settlement bed, salvage yard, river, relay hillside, night | ~6 loops | Sonniss / Freesound CC0 / recorded | P1 |
| Machines: hauler, lifter, truck motors; servo, error, boot, shutdown | ~25 | Kenney Sci-Fi (CC0) + Sonniss | P0 (placeholders) / P1 |
| Buildings: generator hum, overload, trip, pump, warehouse door, workshop cycle, Hub boot | ~20 | Sonniss + Kenney | P1 |
| UI: clicks, hover, panel open/close, typing, autocomplete, diagnostics, run/stop/step/rewind, unlock | ~30 | Kenney Interface/UI Audio (CC0), tuned | P0 |
| Characters: footsteps (2 surfaces), carry, effort, settler murmur (non-verbal) | ~15 | Sonniss | P1 |
| Voice-over | **None for v1** (text dialogue; HUB uses a soft "terminal voice" UI sound) | — | — |

### 4.6 2D art

| Item | Count | Priority |
| --- | --- | --- |
| **Character portraits** (hero, Mara, Teo, Ruth, HUB emblem, 2 specialist survivors) | 7 (+2 expressions each: neutral, concerned) | P1 (hero, HUB: P0 for mockups) |
| **Icon set** (resources, statuses, alerts, roles, commands, concepts, debug controls, menu) | ~120 (§[UI_UX_SPEC](UI_UX_SPEC.md) §8) | P0 (style sheet + 20) / P1 |
| **MERIDIAN brand mark** and **REBOOT logo** | 2 | P0 (logo P1) |
| **Key art** (store and title) | 1 hero image + 2 crops | P3 |
| **Knowledge Library illustrations** (one simple diagram per concept, 9) | 9 | P1–P3 |
| **Archive documents** (memo, email, log styles) | 3 templates | P2 |
| **Loading / travel screen art** | 2 (Home Valley, Relay Station) | P2–P3 |

---

## 5. Required concept art and reference images

These are produced as Gate 1 references (image generation or illustration) **before** their 3D or UI production. They always supplement the 3 locked master screenshots.

| ID | Deliverable | Purpose | Needed before |
| --- | --- | --- | --- |
| CA-01 | **MERIDIAN machine livery sheet**: hauler, lifter, truck in healthy, malfunctioning and offline states | Defines the machine family look and fault language | M1 (P0) |
| CA-02 | **Building state sheet**: one building in operational, malfunctioning, tripped/offline, damaged and construction states | Defines state readability at RTS zoom | M1 (P0) |
| CA-03 | **Hero character sheet**: front, side, back, RTS-zoom silhouette, wrist terminal detail, portrait | Locks the protagonist | M1 (P0) |
| CA-04 | **Cast lineup**: Mara, Teo, Ruth, 2 specialists at RTS zoom + portraits | Character readability and role cues | M2 (P1) |
| CA-05 | **HUB identity**: emblem, terminal voice visual (waveform/glyph) | Companion identity in UI | M1 (P0) |
| CA-06 | **UI key mockups** (see UI spec §10) | UI direction | M1 (P0) |
| CA-07 | **Color script per act**: lighting/mood strip for Prologue → Act 5 | Emotional arc, lighting consistency | M2 (P1) |
| CA-08 | **Expansion zones concept**: the valley surroundings at RTS zoom (salvage yard and MERIDIAN office, fields, pump station, old depot, river bridge, comm tower) | Home-map extension direction (when the first map trigger fires) | M3 (P1) |
| CA-09 | **Captured MERIDIAN unit** concept | Act 4 subject | M5 (P2) |
| CA-10 | **Relay Station concept** | Map 3 direction | M6 (P3) |
| CA-11 | **Key art** | Store, title | M7 (P3) |
| CA-12 | **VFX style sheet**: sparks, smoke, fault, ghost, placement, propagation | Consistent VFX language | M1 (P0) for the debug VFX |

---

## 6. Asset production batches

These batches are mapped to the roadmap. Each batch passes Gate 1 and Gate 2 **during the milestone before** it is needed.

| Batch | Contents | Produced during | Used in |
| --- | --- | --- | --- |
| **B0: Prototype essentials** | Hauler upgrade + MERIDIAN livery + status light; generator and Hub states; warehouse fill states; resource props mapping; hero review + 3 clips; debug VFX (trail, "?", ghost); 20 icons; UI kit v0 (custom "bright workshop" components + recolored Kenney cursors and controls) | Pre-production → M1 | M1 (gray boxes allowed where missing) |
| **B1: Vertical slice** | Cast portraits; settler review; construction states; salvage node; gate-barrier; water tank level; repair VFX; opening and Hub-boot cinematics; Act 1 music + ambience; full UI kit v1 (custom components; Kenney parts only where they fit); ~80 icons | M1 → M2 | M2 |
| **B2: Act 2** | Lifter; substation breaker states; overload VFX; time-of-day lighting (if approved) | M2 → M3 | M3 |
| **B3: Act 3** | Expansion-zone kit (CA-08 → kit); data terminals; abandoned cars; Hub archive room; archive templates; zone puzzle machines; expansion music layer and zone ambiences | M3 → M4 | M4 |
| **B4: Act 4** | Workshop production states; the MERIDIAN unit; manufacturing VFX; comm tower and river bridge (Gate 1 for Act 5) | M4 → M5 | M5 |
| **B5: Act 5** | Truck; travel screen; Relay Station kit; relay nodes; message pulse; propagation finale; finale music | M5 → M6 | M6 |
| **B6: Release** | Key art, logo final, store assets, trailer captures, credits | M6 → M7 | M7 |

---

## 7. Decisions affecting the inventory

| ID | Decision | Recommendation |
| --- | --- | --- |
| D-07 | Keep the Quaternius-based characters, or build a shared custom base character | Decide at the Gate 2 review of the hero + 3 cast, against master screenshots |
| D-11 | One nature family: custom Kiln (`p1-*`) or Quaternius (`p1-nature-*`) | Choose by Gate 2 side-by-side; cut the other |
| D-12 | Time-of-day lighting (requires extending locked lighting tokens) | Yes, as a separate presets file, approved like tokens |
| D-13 | Soundtrack: commission vs licensed library | Commission (composer brief in the A/V spec) |
| D-14 | Verify the license of `Textured Models` / `Models with Materials` before use | Confirm at the original source page; otherwise use Downtown City MegaKit |
