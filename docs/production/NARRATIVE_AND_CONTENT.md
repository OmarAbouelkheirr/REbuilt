# REBOOT — Narrative, Missions, Progression & Balancing

> **Historical document** — current design lives in [`docs/chapter-authoring.md`](../chapter-authoring.md) and [`src/game/content/missions.ts`](../../src/game/content/missions.ts).

> **Status: PLANNING — not approved.** This expands design [Revision 5](../design/GAME_DESIGN_PLAN.md) (§2 story, §6 concepts, §7 Library, §11 missions) into production-level detail. **Where this conflicts with the design plan, the design plan wins** until both are updated together.

## 1. Story bible (summary)

| Element | Definition |
| --- | --- |
| Setting | A city and the temperate-dry valley above it. The city ran on MERIDIAN and emptied after the faulty update; the game takes place in the valley **three weeks after** the update, at MERIDIAN's regional data center (now the Central Hub). The city appears only in the opening film ([OPENING_CUTSCENE_PLAN](OPENING_CUTSCENE_PLAN.md)) |
| MERIDIAN | Regional automation network (power, water, logistics, buildings), run from regional data centers |
| The fault | An **unhandled edge case** in the update: MERIDIAN's server program had no error handling for an empty message from a machine. The update went to all six servers at once. One broken water pump sent an empty message and Server 1 crashed; its machines moved to Server 2 and resent the same message, and so on until every server was down. Without the servers the city lost power, water and logistics. Machines that lost their servers kept repeating their last program. The opening film shows all of this; the hero's sign-off and the fact that they once flagged this case stay hidden until 4.3 |
| The Cascade | The buggy MERIDIAN code still running: the antagonist. It is not a person |
| Protagonist | Fixed character, **name deferred**. A systems engineer who **signed off on the update**; later learns they once flagged the edge case and let it go |
| HUB | Uncorrupted local maintenance assistant; tutor and Library keeper; text only. It is with the hero from the first minute, running on the hero's wrist terminal, and moves back into the Central Hub when the Hub boots (Chapter 1). The in-game AI assistant speaks as HUB |
| Mara | Foreman, practical leader; gives building and logistics goals |
| Teo | Technician; repairs by hand; skeptical of machines, then won over; teaches machine internals |
| Ruth | Elder; the settlement's conscience; knows the hero's role in the update |
| Specialists | Logistics coordinator (teaches Lists), radio operator (teaches Messages); more settlers with small knowledge contributions. All of them join the settlement as it grows |
| Tone | Grounded, warm, hopeful; responsibility without melodrama; no villain, no combat |
| Theme | "The collapse was a bug." Careful, tested code with checks and error handling rebuilds what careless code broke |

**Deliverable N-01:** a 6–8 page story bible covering the timeline of the three weeks, MERIDIAN's history, character bios with voice samples, the hero's arc beats, the archive document list and the **valley geography** (core, expansion zones, river bridge, comm tower, the road to the relay).

## 2. Chapter structure (Prologue + 5 acts, 18 missions + free play)

These match design §11 (Revision 5). The early and middle game stays in the **Home Valley and its surroundings**; the only journey is in Act 5. Each mission below adds production detail: the beat, the location, objectives, the core mechanic, the learning step and the payoff. Between missions, the open settlement layer (design §3.1) always applies: the next mission is offered by a character and starts when the player accepts.

### Prologue: *Three Weeks Later*

| | P: *Three Weeks Later* |
| --- | --- |
| Beat | Opening film (75 s): the city running on MERIDIAN → the update with no error handling → an empty message crashes the servers one after another → the Cascade empties the city → three weeks later the hero climbs to the valley data center. Then the hero is in the dark valley; a hauler drives back and forth endlessly, blocking the road |
| Objectives | Reach the road → observe the hauler (a hint that it repeats the same two moves) → shut it down at its panel → repair it with salvaged parts |
| Mechanics | Hero movement, camera, interact, shut down, repair by hand |
| Learning | Seeing a program run (the hauler's code is shown read-only: an infinite loop). No editing yet |
| Payoff | The hauler becomes **Cart-1**; the road opens |

### Act 1: *First Light* (Home Valley core; goal: power and a supply line)

| # | Mission | Beat | Objectives | Concept step | Payoff |
| --- | --- | --- | --- | --- | --- |
| 1.1 | *First Light* | Restore the Central Hub with Cart-1's help | Salvage materials by hand → write Cart-1's first program (4–6 statements) to deliver materials to the Hub → power on | **Sequence**: introduce + guided use | Hub boot cinematic; HUB wakes; Library opens |
| 1.2 | *Supply Line* | Survivors arrive hungry; Supplies must keep flowing | Read Cart-1's old MERIDIAN code (it hard-codes 3 trips) → change it to `repeat 10 times` → handle "warehouse full" by hand (insight) | **Loops** (core: `repeat N`) | Supplies stabilized; first settlers stay |
| 1.3 | *Room to Grow* | Mara wants housing and storage | Build 2 buildings (construction mechanic) using a supply program the player now writes **independently** | Practice (sequence + loops) | First visible settlement growth; **Camp** tier |

### Act 2: *Legacy Code* (Home Valley core; goal: reliable services)

| # | Mission | Beat | Objectives | Concept step | Payoff |
| --- | --- | --- | --- | --- | --- |
| 2.1 | *Overload* | The generator's legacy code trips under spikes | Step through the generator's code, find the missing check, add `if demand > capacity:` to pause the workshop | **Conditionals** | Stable power; Teo's trust grows |
| 2.2 | *Polling* | The water station checks constantly and misses changes | Read the polling loop; replace it with `when tank level < 30:` | **Events** | Water reliable; Insight: polling vs events |
| 2.3 | *New Hands* | Two abandoned machines nearby | Repair a lifter and a second hauler; assign one program to "all haulers" (group programs) | Practice + mechanic: repair, groups | Machine fleet grows |
| 2.4 | *Off by One* | The warehouse keeps overfilling | Watch the counter in the watch panel; fix the off-by-one in the legacy counter | **Variables** (core: counter) | Insight: off-by-one; **Outpost** tier |

### Act 3: *Beyond the Fence* (Home Valley + surroundings; goal: expansion; first map trigger)

| # | Mission | Beat | Objectives | Concept step | Payoff |
| --- | --- | --- | --- | --- | --- |
| 3.1 | *Beyond the Fence* | The settlement needs more land and salvage than the core can give | Fix the outer gate's access check (variables in conditions, depth) → claim the first expansion zones → extend power lines | Practice + mechanic: expansion zones | The valley opens: salvage yard, fields, river pump station, old depot |
| 3.2 | *The Salvage Yard* | Many MERIDIAN machines in the yard, each with a copy of the same routine | Find the operator handbook in the yard's MERIDIAN office → write a `function salvage():` (no parameters) used by 3 machines | ★ **Functions** (core) | Salvage flowing home |
| 3.3 | *Night Shift* | The Hub's basement archive has no power or cooling | Keep the whole valley running through one night unattended while the hero restores the archive room | Practice (all concepts so far) | **First archive fragments:** the update had a known edge case |

### Act 4: *The Works* (Home Valley + surroundings; goal: production)

| # | Mission | Beat | Objectives | Concept step | Payoff |
| --- | --- | --- | --- | --- | --- |
| 4.1 | *The Works* | Repairs pile up across a larger settlement | The logistics coordinator (who joins at Settlement tier) teaches lists → `for each building in repair queue:` | ★ **Lists** (core) | Self-running repair rounds |
| 4.2 | *Assembly Line* | The settlement needs more machines | Manufacture 2 machines at the workshop; feed it with existing functions (parameters as depth) | Practice + mechanic: manufacturing | Fleet manufactured |
| 4.3 | *Reverse Engineering* | A MERIDIAN unit found in the salvage yard runs corrupted code | Read, step and rewind its code; write the fix; make it survive a failing sensor with `try` / `on error` | ★ **Error handling** (core) | The fix works on one machine. **Reveal:** the restored archive shows the edge case and the hero's sign-off (a quiet scene with Ruth) |

### Act 5: *The Signal* (self-sufficiency, then the only journey)

| # | Mission | Beat | Objectives | Concept step | Payoff |
| --- | --- | --- | --- | --- | --- |
| 5.1 | *Signal Tower* | The fix must reach the region; the valley's comm tower is dead | Restore the tower: a repair round over its relay boards (lists) that survives flaky boards (error handling). A radio operator answers and joins | Practice (combines lists + error handling) | The tower reaches the valley edge, but not the region; the regional relay is the only way |
| 5.2 | *One-Lane Bridge* | Supply haulers block each other on the valley's one-lane river bridge | The radio operator teaches messages → `send "clear" to hauler 2` / `on message "clear":` | ★ **Messages** (core) | Traffic flows both ways |
| 5.3 | *The Long Road* | The hero must leave for days | Pass the **self-sufficiency check** (design §9) → load the truck → travel while home runs on its programs | Practice + mechanic: travel, background simulation | Arrive at the relay |
| 5.4 | *The Signal* | Relays fail mid-deployment | Combine messages + error handling + lists to deploy the patch through unreliable relays | Finale: no new concept | Patch propagation cinematic; ending; free play unlocked |

### Free play

The Home Valley continues with all knowledge unlocked: settler requests, lower-intensity faults, optional puzzles (depth forms: deadlocks, race conditions, return values) and efficiency challenges. The Relay Station stays reachable as a destination for optional relay-maintenance puzzles.

## 3. Progression model

| Track | What advances it | What it unlocks |
| --- | --- | --- |
| **Knowledge** (Library) | Survivors, reverse engineering, exploration, problem-solving (design §7), all within the valley | Keywords, commands, blueprints, insights, archive |
| **Settlement** | Buildings built, population, services, machines → tiers Camp → Outpost → Settlement → Town | Buildings, skilled settlers (who bring knowledge), soft gates for acts |
| **Territory** | Claimed expansion zones (Act 3+) | Resources, local puzzles, salvage, the MERIDIAN unit, the bridge and tower |
| **Story** | Mission completion | Acts, archive fragments, cinematics, the journey (after the self-sufficiency check) |
| **Mastery** (optional) | Settler requests, efficiency goals, depth objectives, zone puzzles | Insight entries, cosmetic plates or decals for machines (optional, P3) |

There is no XP, no currency for knowledge and no tech-tree purchases.

**Soft gates** (a mission is offered only when both hold):

| Act starts | Previous mission done | Settlement state |
| --- | --- | --- |
| 2 | 1.3 | Camp tier (≈4 settlers, Hub powered) |
| 3 | 2.4 | Outpost tier (≈8 settlers, power and water automated) |
| 4 | 3.3 | Settlement tier (≈15 settlers, 2 expansion zones claimed) |
| 5 | 4.3 | — (Town tier is optional; the self-sufficiency check gates 5.3 only) |

**Knowledge unlock table** (core path; every source is in the Home Valley or its surroundings; additional entries are optional):

| Entry | Source | Mission |
| --- | --- | --- |
| Sequence | HUB | 1.1 |
| Loops | Reverse engineering (Cart-1 code) | 1.2 |
| Construction blueprints | Mara | 1.3 |
| Conditionals | Teo | 2.1 |
| Events | Reverse engineering (water station) | 2.2 |
| Lifter commands, group programs | Teo / repair | 2.3 |
| Variables | Problem-solving | 2.4 |
| Expansion-zone blueprints (pylons, zone depots) | Exploration (outer gate office) | 3.1 |
| Functions | Operator handbook in the salvage yard office (exploration) | 3.2 |
| Archive: fragments | Problem-solving (restoring the archive room) | 3.3 |
| Lists | Logistics coordinator (survivor) | 4.1 |
| Manufacturing blueprints | Teo | 4.2 |
| Error handling | Reverse engineering (MERIDIAN unit) | 4.3 |
| Archive: the update | Restored archive | 4.3 |
| Messages | Radio operator (survivor) | 5.2 |
| Travel / truck commands | Exploration (old depot) | 5.3 |

## 4. REBOOT Script content scope

| Item | Count (v1) | Notes |
| --- | --- | --- |
| Structural keywords | ~16 | `repeat`, `times`, `while`, `forever`, `if`, `else`, `when`, `set`, `to`, `function`, `return`, `for each`, `in`, `try`, `on error`, `send`, `on message`, `wait`, `and`/`or`/`not` |
| Machine commands | ~15 | `go to`, `pick up`, `drop`, `drop all`, `wait`, `charge`, `lift`, `lower`, `follow`, `stop`, … |
| Building commands | ~15 | `pause`, `resume`, `produce`, `open`, `close`, `set limit`, `alert`, … |
| Sensors / queries | ~20 | `is full`, `level`, `power demand`, `capacity`, `cargo`, `path to X is blocked`, `buildings that need repair`, … |
| Diagnostics messages | ~60 | Plain-English, with quick fixes |
| Legacy MERIDIAN programs | ~15 | Authored per buggy object, each with one intended bug |

**Deliverable N-02:** the **language specification v0.1** (grammar for M1 concepts, vocabulary, synonyms, the diagnostic message style guide, 20 example programs). It is required before M1.

## 5. Balancing

### 5.1 Principles

- Pressure comes from **systems over in-game time**, not reflexes. The player can always pause.
- Nothing requires perfect play; soft failures recover in under 2 in-game days when fixed.
- Programs should **feel worth it**: a correct program is about 2–4× more efficient than hand labor by the hero.

### 5.2 Starting values (to tune in M1–M3 with a headless simulation)

| Parameter | Starting value |
| --- | --- |
| In-game day | 10 real minutes at 1× |
| Supplies per settler per day | 1 |
| Settlers at end of Act 1 / 2 / 3 / 4 | ~6 / ~10 / ~16 / ~22 (no cap; growth via housing + Supplies; tier thresholds in §3) |
| Hauler capacity / speed | 2 units / 3 m/s |
| Hero carry | 1 unit, 2.5 m/s |
| Generator output / Hub draw / building draw | 60 kW / 10 kW / 5–15 kW |
| Construction cost (small/medium/large) | 6 / 12 / 20 Materials |
| Repair cost | 1 Repair Kit (+ 2 Materials for machines) |
| Shelter capacity | 4 settlers |
| Soft-failure threshold | Supplies at 0 for 1 day → morale drop; 2 days → settlers leave (1 per day) |

### 5.3 Method

1. **Spreadsheet model** of the economy per act (deliverable N-03).
2. **Headless simulation runs** of each mission's reference solution and of a "hand-labor only" run. This confirms that programs pay off and that missions are solvable.
3. **Playtest telemetry** (local, opt-in export): time per mission, stuck points, retries.
4. **Tuning targets:**
   - mission length 20–40 minutes;
   - fewer than 2 checkpoint retries on average per mission;
   - optional efficiency goals reached by about 30% of players.

## 6. Narrative and content acceptance criteria

- Every mission has: a goal stated in one sentence, a single new concept or mechanic at most, a reference solution, a visible payoff, and a passing headless solvability test.
- The story is understandable without reading any optional archive text.
- Playtest comprehension: ≥ 80% of players can explain in their own words why the collapse happened by the end of Act 4.
- No concept or story-critical knowledge requires travel; a test run that never leaves the valley can reach mission 5.3.
- Players spend meaningful time in the open settlement: in playtests, ≥ 25% of play time between missions is self-directed (building, expanding, improving programs).
