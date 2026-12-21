# REBOOT — Project Review & Game Design / Development Plan

> **Historical document** — current design lives in [`docs/chapter-authoring.md`](../chapter-authoring.md) and [`src/game/content/missions.ts`](../../src/game/content/missions.ts).

> **Status: DRAFT FOR REVIEW (Revision 5) — nothing in this document is approved or implemented.** Revisions 3–5 apply the user's feedback and decisions of 2026-12-07 (see Part B, "Revision history").
> Written 2026-12-07 against commit `e0390ce`. Once approved, this becomes the game vision authority. The visual style authority stays `docs/style/VISUAL_STYLE_LOCK.md`, and asset approvals stay in the catalog.

---

## Part A — Project Review

### A.1 What exists today

| Area | State |
| --- | --- |
| Visual style | Locked, hash-verified, well documented (`tokens.json`, 3 master screenshots) |
| Asset pipeline | Mature: Kiln authoring, 2-gate approvals, Meshopt ingest, validator — all checks pass |
| Assets | Phase 2 (13 buildings) Game Ready; Phase 1 (11) and Phase 3 (22) awaiting review |
| World | Procedural 560 m map, 7 regions, highway, trails, build-validation rules |
| Simulation | Fixed 20 Hz runner, A* pathfinding, deterministic `LivingWorldSim` ambient sandbox |
| Gameplay | **None yet**: no player goals, resources loop, missions, programming, UI flow, save/load |

The project has a strong production foundation, but the game itself has not started. All of the risk now lies in gameplay and design.

### A.2 Major issues and risks (ordered by severity)

#### Critical — resolve before further production

1. **No written game vision or design.** The game's identity (a programmer rebuilding civilization through programming) is implied only by a few traces: the `programmer-hero` brief, CodeMirror/Chevrotain in `TECH_STACK.md`, and the "reverse-engineering machine" and "comms restoration" lines in the roadmap. Story, mechanics, the programming model and win conditions are undefined. Assets are being produced ahead of the design: Phase 3 grew from 11 to 22 assets, including 17 characters, with no gameplay need defined for them.
2. **The core differentiator is unproven.** Nothing about programming has been prototyped. Visual and performance work (GPU optimization, VFX, a 16-character living world) has gone ahead of answering whether programming in REBOOT is fun and understandable for a non-programmer. That is the biggest risk to the whole project.
3. **It is undefined what the player programs.** Every animated unit is a human. Writing programs for people is awkward, both narratively and ethically. Resolved in Part B §4: every building and machine is programmable; people never are.
4. **The previewer is turning into the game.** `App.tsx` (~1,000 lines, ~35 `useState` hooks, URL flags) now hosts the world, the simulation HUD and asset review together. `LivingWorldSim` (1,583 lines) is a scripted ambient demo with hard-coded entities and routines, not a gameplay model. `SimEventBus` and `SimCommandQueue` are unused, and Zustand is installed but unused. Building gameplay on top of this will entangle the asset-review tool with the game.

#### High

5. **Production order is inverted, and there is an approval backlog of 33 assets.** The roadmap says "finish Phases 1–2 before building production", yet Phase 1 terrain (the visual foundation) is unapproved while the Phase 2 buildings are Game Ready. If terrain style shifts, the approved buildings may need re-review.
6. **Documentation drift:**
   - `README.md` and `docs/pipeline/PRODUCTION_PHASES.md` say Phase 3 has 11 assets; the catalog has 22.
   - `.cursor/rules/project-core.mdc` says "Phase 1 and Phase 2 assets are in review" (stale).
   - `.cursor/rules/visual-style.mdc` says "4 master reference images (01–04)", but `04` was removed and the style guide says 3.
   - `assets/briefs/p2-central-hub.md` says Gate 1 is "Awaiting Reference Approval" while the catalog shows it approved.
   - There are two roadmap files with different numbering: `docs/PRODUCTION_PHASES.md` uses Work Packages 1–7, and `docs/pipeline/PRODUCTION_PHASES.md` uses Phases 1–4. For example, roads are WP2 in one file and Phase 4 in the other.
   - `TECH_STACK.md` lists EasyStar.js as planned, but a custom A* pathfinder already exists and works.
7. **Repository growth.** Git holds 545 GLBs (136 MiB pack) and 584 `.kiln/` files, including review lock files, plus 21 `wip-*.glb` files at the root of `public/models/`. At this rate clones get slow and history gets heavy. Consider Git LFS for `*.glb`/`*.png` binaries, and ignoring `.kiln/review/.locks/`.

#### Medium

8. **Style-token violations in code:** 27 hard-coded hex colors in `src/`, mostly in `LivingWorldVfx.tsx` and `LivingWorldScene.tsx`. `#FFBA49` is not in the palette at all. This breaks core rule 1 (tokens are the single source of truth).
9. **Five assets exceed their triangle budget** (validator warnings), including `p2-industrial-props-kit` at 8,000 against a budget of 1,200.
10. **No performance target for the audience.** Beginners often have laptops with integrated GPUs. There is no defined minimum spec or frame budget, and 16+ skinned characters plus a 560 m world is heavy.
11. **Thin tests for behavior:** 12 unit tests, mostly pipeline tests; one simulation behavior test; one e2e spec.
12. **Duplicated scene code:** building-template caching and shared materials are duplicated between `Phase2WorldPreviewOverlay.tsx` and `LivingWorldScene.tsx`.
13. **Genre tension.** "RTS" suggests speed, APM and micro-management, which fights "beginner-friendly". This plan keeps the RTS *presentation* (isometric camera, settlement, units), and makes pressure come from bugs and system failures playing out in in-game time rather than from reflexes, with pause always available (Part B §5).

### A.3 Recommended fixes before continuing (Milestone 0, ~1 week)

1. Approve this plan (or a revision of it) and adopt it as `docs/design/` authority.
2. **Freeze new asset production** until the gameplay prototype (M1) proves the core loop. Review only the assets the vertical slice needs (§12.2).
3. Fix the documentation drift in item 6 above, and merge the two roadmaps into one that is driven by this plan.
4. Close the remaining open items in §13.
5. Move hard-coded colors into tokens (or add a VFX token group with your approval).
6. Decide on binary storage (Git LFS) before more GLBs land.

The full production roadmap (phases, dependencies, deliverables, asset inventory, UI/UX, audio-visual and narrative specs) is in [`docs/production/PRODUCTION_ROADMAP.md`](../production/PRODUCTION_ROADMAP.md).

The approved technical improvements, workflow changes and stack adjustments (items T1–T10) are detailed in [`docs/tech/TECH_IMPROVEMENT_PLAN.md`](../tech/TECH_IMPROVEMENT_PLAN.md). They are **planned only**; implementation waits for explicit approval of the complete plan.

---

## Part B — Game Design (Revision 5)

### Revision history

- **Revision 1:** initial proposal.
- **Revision 2:** recent collapse; fixed protagonist; pressure; one English-like language with helpers; Knowledge Library; 4 resources; separate maps.
- **Revision 3:** functional programmability without caps; challenges from code; earned knowledge; Step and Rewind; real terminology; decisions recorded.
- **Revision 4:** functional-only programmability, execution-history Rewind, gradual advanced concepts, trigger-based maps, fun-first prototype.
- **Revision 5 (2026-12-07):** the user's feedback below.

| # | Feedback | How Revision 5 responds | Section |
| --- | --- | --- | --- |
| 1 | Keep the player in the starting settlement and its surroundings during the early game | Acts 1–4 and most of Act 5 take place in the **Home Valley and its surrounding area**. The surrounding area opens as **expansion zones** in Act 3 (salvage yard, fields, river pump station, old depot) | §2, §9, §11 |
| 2 | Focus on building, expansion, resources, automation and learning, not drama | Each act is framed by a settlement goal (power, services, expansion, production, self-sufficiency). The update story stays, but low-key: it is learned locally from the Hub's own damaged archive, restored step by step | §2, §11 |
| 3 | No travel just to unlock concepts or knowledge | **Every concept and all story-critical knowledge is earned locally**: HUB, survivors who join the settlement, local MERIDIAN machines and terminals, and solving local problems. The Old City is no longer needed | §7, §11 |
| 4 | Travel only when the settlement is developed and there is a real reason | Travel happens **once, near the end (mission 5.3)**: the fix must be uploaded at the regional relay, which the valley's tower cannot reach. It is gated by a **self-sufficiency check** (the settlement must run unattended) | §9, §11 |
| 5 | Keep gameplay engaging beyond scripted missions | A new **open settlement layer**: missions start when the player is ready, settlement tiers, settler requests, expansion zones with optional local puzzles, local faults, and efficiency goals. Free play continues after the ending | §3.1 |

**Revision 4 feedback (still applies):**

| # | Feedback | How Revision 4 responds | Section |
| --- | --- | --- | --- |
| 1 | No programmable decorative or non-functional entities | Only **functional** objects are programmable, with an explicit test for what counts. Decorative props, signs, fences, lights and scenery are not | §4.1 |
| 2 | Reconsider full-world snapshots for Rewind | Rewind becomes **execution history**: a small per-statement log for the debugged program (line, variables, the object's own state). Rewinding moves back through that history and shows it in the editor and as a "ghost" in the world. **World state is never restored**; no snapshots | §6.4 |
| 3 | Introduce advanced concepts gradually | Each concept has a **core** form (required) and **depth** forms (optional or later). Advanced concepts are spread one per act from Act 3, with practice missions in between. The finale *combines* known concepts instead of introducing new ones | §6.3, §11 |
| 4 | Keep map development deferred until actually needed | Map work is **trigger-based**, not milestone-based: it starts only when the next mission in production cannot be built without a new map. M1–M3 use the existing map as is | §9, §12.3 |
| 5 | The prototype must validate enjoyment, not just learning | M1 includes a small build-and-grow loop and visible world payoff. A **prototype validation plan** has fun-focused questions, observations and go/pivot criteria, tested with non-programmers, learners and experienced programmers | §12.3, §12.4 |

**Revision 3 feedback (still applies):**

| # | Feedback | How Revision 3 responds | Section |
| --- | --- | --- | --- |
| 1 | Buildings and machines programmable, no arbitrary limits | Every **functional** building and machine is programmable (narrowed in Revision 4). No caps on machine types, counts or programs. Micromanagement is avoided through defaults, group programs and shared functions | §4 |
| 2 | Challenges from bugs, faulty logic, system failures and edge cases | Weather and unrelated disasters removed. Every challenge comes from **code**: legacy MERIDIAN bugs, the player's own bugs, system failures and edge cases | §5 |
| 3 | Knowledge without decoding costs | Knowledge comes from **survivors, reverse engineering, exploration and problem-solving**. No decoding, no Power cost | §7 |
| 4 | Keep Step and Rewind, implemented simply | **Run / Pause / Step / Rewind / Restart**, plus a variable watch. Revision 4 replaced world snapshots with execution history | §6.4 |
| 5 | Real programming terminology; not every mission needs a threat | Concepts and keywords use real terms (loops, conditionals, variables, functions, events, lists, messages, error handling). Missions include build, exploration, story and puzzle missions with no threat | §6, §11 |

**Decisions recorded:**

| Decision | Result |
| --- | --- |
| Protagonist name | **Deferred** |
| Protagonist involved in the faulty update | **Approved** (§2) |
| Weapons / direct combat | **None** |
| Pause while programming | **Allowed** |
| Settlement during travel | **Keeps running** (background simulation) |
| How machines are acquired | **Recovery, manufacturing and repair** (§4.2) |
| Character counts | **No arbitrary limits.** Population grows with housing and Supplies; all Phase 3 characters stay in normal Gate 2 review |
| Map development | **Deferred until actually needed** (trigger-based, §9) |
| Hardware requirements | **Determined by prototype testing** (M1–M2) |

### 1. Vision statement

> **REBOOT is a story-driven settlement-rebuilding game. A recent software failure broke the machines that kept the world running, and you fix it by reading, writing and debugging their code.**
> You play the engineer who signed off on the update that caused the collapse. Every building and machine runs code. Some of it is broken, and some of the bugs will be your own. Each fix makes the settlement safer and teaches you how real programs work.

**Design pillars**

1. **Real bugs, real stakes.** Challenges come from faulty logic, edge cases and failing systems, the problems real programmers face, shown in a world where you can see them happen.
2. **One concept at a time, core before depth.** Each concept starts with its simplest useful form. Harder forms come later or stay optional. Advanced concepts arrive one per act, with practice in between.
3. **Plain, real programming.** Programs read like English, but use the real vocabulary of programming, so what the player learns carries over to real languages.
4. **See, step, rewind.** Programs run visibly in the world. The player can pause, step through statements, look back through what happened, fix and run again.
5. **Automate without micromanaging.** Every functional building and machine is programmable, but nothing *requires* programming to function: defaults keep things running, and one program can drive a whole group.
6. **Fun first.** Building, growing and seeing the settlement come alive must be enjoyable on its own; programming is the most powerful way to play, not a quiz.

**One experience for everyone.** There are no audience modes. Beginners lean on the editor's helpers and the Knowledge Library; experienced programmers type fast and pursue optional efficiency goals.

### 2. Story

**Premise: three weeks after the collapse.** The region ran on **MERIDIAN**, an automation network that coordinated power, water, logistics and buildings through regional data centers. Three weeks ago a software update rolled out, and it contained an **unhandled edge case**. Under conditions nobody tested, MERIDIAN's programs began failing:

- haulers stuck in loops that never end;
- controllers acting on wrong sensor values;
- gates locking because a check always returns "unsafe";
- failures in one system cascading into the next.

Supply chains collapsed within days and people left the cities. The damage is fresh: abandoned cars, half-finished deliveries, buildings mostly intact but dark. This matches the roadmap's art direction of "recent disruption rather than decades of destruction".

**Opening film (approved 2026-12-10).** The game opens in the city the hero lived in: it runs on MERIDIAN, MERIDIAN runs on six servers in the valley data center; the update ships to all of them with no error handling for an empty message; one broken machine sends one, and the servers crash one after another as its machines move from server to server. The city goes dark and people leave. Three weeks later the hero climbs to the valley, because MERIDIAN's servers are in the data center there. The city is a cutscene-only set; there is no city gameplay. Details: [OPENING_CUTSCENE_PLAN](../production/OPENING_CUTSCENE_PLAN.md).

**The protagonist (fixed; name deferred).**

- A systems engineer from MERIDIAN's regional data center, the building that is now the Central Hub. Uses the existing `p3-programmer-hero` asset.
- **They reviewed and signed off on the update.** They know it was their sign-off, but not what exactly went wrong. That drives them to return.
- The truth comes out **locally and gradually**: the Hub was MERIDIAN's regional data center, and its damaged archive (in the basement server room) is restored step by step as the settlement grows (Acts 3–4). It reveals the exact bug: an edge case they had once flagged and then let go under deadline pressure. This gives the game a personal redemption arc without a villain and without needing an expedition.

**Companion / tutor: HUB.** HUB is the data center's local maintenance assistant, isolated from the update and therefore uncorrupted. It is with the hero from the first minute, running on the hero's wrist terminal, and moves back into the Central Hub when the Programmer restores power. It speaks only through text and the terminal UI. It explains, hints and keeps the Knowledge Library, but never solves the problem for the player.

**Supporting cast** (existing character assets):

- **Mara, the foreman** (`worker-builder-female`): leads the survivors and asks for buildings and logistics.
- **Teo, the technician** (`worker-technician`): repairs machines by hand and teaches how they work inside. He is a key knowledge source.
- **Ruth, the elder** (`survivor-elder`): the settlement's conscience, and the person who knows about the Programmer's role.
- **Settlers:** autonomous survivors. Some had skilled jobs (a logistics coordinator, a mechanic, a radio operator) and teach related knowledge when they join.

**Antagonist: the Cascade.** This is the buggy MERIDIAN code still running in the region's buildings and machines, not a person.

**Theme.** The collapse was not a disaster; it was a bug. Untested edge cases, missing checks and no error handling. The Programmer rebuilds by writing careful, tested code. The finale is literally about error handling.

**Story arc (Prologue + 5 acts):** the early and middle game stays in the Home Valley. Each act is framed by a **settlement goal**; story beats are short and support it.

| Act | Title | Where | Settlement goal | Story beat (low-key) | Ends with |
| --- | --- | --- | --- | --- | --- |
| Prologue | *Three Weeks Later* | Home Valley (core) | Reach the valley | A hauler stuck in an endless loop blocks the road; shut it down and repair it | It becomes **Cart-1**, your first machine |
| 1 | *First Light* | Home Valley (core) | Power and a supply line | Restore the Hub, wake HUB, write your first programs | Lights on; the first settlers stay |
| 2 | *Legacy Code* | Home Valley (core) | Reliable services (power, water, storage) | The settlement's own buildings run buggy MERIDIAN programs; read and fix them | Core systems stable; the settlement is an **Outpost** |
| 3 | *Beyond the Fence* | Home Valley + surrounding area | **Expansion**: claim the salvage yard, fields and river pump station | Restoring the Hub's archive power brings back the first fragments of the update logs | The valley works as one system; first clue about the update |
| 4 | *The Works* | Home Valley + surrounding area | **Production**: repair rounds, manufacturing, a growing fleet | A MERIDIAN unit found in the salvage yard is reverse-engineered; the fully restored archive shows the edge case and your sign-off | The fix works on one machine |
| 5 | *The Signal* | Home Valley → **Relay Station** (the only travel) | **Self-sufficiency**, then one journey | The valley's restored comm tower can't reach the region; the fix must be uploaded at the regional relay. You leave only once home can run without you | The fix spreads; the region answers |

**Ending.** The patch propagates. Across the region, stuck machines stop looping, gates open and lights return. Other settlements answer the broadcast. Ruth: "It wasn't the machines that failed. It was the instructions nobody checked." The Programmer adds one line to the patch notes, taking responsibility, and the credits play over the living settlement. After that the game continues in **free play**.

### 3. Core gameplay loop

```
 A problem appears (bug, failure, edge case, or a need) ──► Investigate (observe, read code, step)
          ▲                                                                   │
          │                                                                   ▼
 New knowledge / map / story ◄── Settlement grows ◄── Fix or automate it (write & debug code)
```

- **The hero is directly controlled** (click to move or interact). The hero can do any job by hand, open any building's or machine's code at its control panel, and repair things.
- **Settlers work on their own.** The player assigns them to buildings, not to tasks. People are never programmed.
- **Programs are the player's leverage.** They handle the work while the hero investigates, explores or travels.
- **Pacing:** pause any time; programs can be read, edited and stepped while paused. Pressure comes from systems failing over in-game time, never from reflexes.

#### 3.1 The open settlement (gameplay beyond scripted missions)

Missions give direction, but the settlement is always a sandbox. The player can build, expand, experiment and improve their systems at any time.

| Element | How it works |
| --- | --- |
| **Missions start when you're ready** | After the Prologue and mission 1.1, the next mission is *offered* by a character and starts when the player accepts. There is no timer between missions; the player can keep building first |
| **Settlement tiers** | Camp → Outpost → Settlement → Town, reached through population, services and power. Tiers unlock buildings and attract skilled settlers, and **softly gate acts** (e.g. Act 3 needs an Outpost) so story and settlement grow together |
| **Settler requests** | Short optional goals from settlers ("a second water tank", "keep the workshop running at night", "faster deliveries to the east houses"). Rewards: new settlers, blueprints, insights, cosmetic machine decals |
| **Expansion zones** (Act 3+) | The surrounding area opens in zones (salvage yard, fields, river pump station, old depot). Each has resources to automate and an **optional local puzzle**: a legacy MERIDIAN machine with a self-contained bug, which rewards an insight or blueprint |
| **Local faults** | Unrepaired MERIDIAN systems produce occasional, readable faults; the player's own programs meet real edge cases as the settlement scales (full storage, empty source, blocked path, power dips). Frequency scales with size and the difficulty setting, never punishing |
| **Improve your systems** | Per-program stats (trips per day, idle time, statements run) and optional efficiency goals; reusable shared functions and group programs let a growing settlement stay tidy |
| **Free play** | After the ending, the valley continues with all knowledge unlocked, depth-form puzzles and efficiency challenges |

### 4. Programmable world

#### 4.1 Every functional building and machine is programmable

**The test:** an object is programmable only if its program can change at least one of these:

- **resources** (moves, stores, produces or consumes them);
- **power** (produces, distributes or consumes it);
- **movement or access** (moves itself, opens or closes a route);
- **another programmable object** (sends messages, controls it);
- **mission state**.

If a program could only change how an object looks, the object is not programmable.

| Kind | Programmable (functional) | Typical programs |
| --- | --- | --- |
| **Machines** | Hauler (`p3-utility-cart`), lifter (`p3-logistics-forklift`), truck (`p3-utility-truck`), recovered MERIDIAN units | Move, load, deliver, convoy |
| **Production and storage** | Workshop, warehouse, construction site | Production queues, storage rules, build order |
| **Power** | Generator, solar array, substation | Power balancing, load shedding |
| **Utilities and access** | Water station, gates | Supply levels, access control |
| **Network** | Central Hub, comm tower | Messages, alerts, coordination |

**Not programmable:** decorative and scenery objects such as crates and barrels placed as dressing, signs, fences, benches, ambient lights, vegetation, rocks and ruins. Shelters and other buildings with no controllable function also run no code; they still have states (powered, damaged) driven by the simulation.

No arbitrary limits are placed on how many functional machines, buildings or programs the player has.

**How micromanagement is avoided without limits:**

1. **Every object ships with a default program**, its legacy MERIDIAN code, which keeps it working. Programming is optional unless a mission or a bug calls for it. Some of these defaults contain bugs: that is Act 2.
2. **Group programs:** assign one program to a type ("all haulers"), a tag ("north depot") or a selection. New members automatically run it.
3. **Shared functions:** a function written once (`deliver(item, destination)`) can be used by any program.
4. **A Programs panel** lists every program, the objects running it and its status (running, paused, error).

#### 4.2 Getting machines

| Method | How | When |
| --- | --- | --- |
| **Recovery** | Shut down a malfunctioning MERIDIAN machine, inspect its code, fix or replace it | From the Prologue |
| **Repair** | Fix broken or abandoned machines found in the world with Repair Kits and Materials | From Act 1 |
| **Manufacturing** | Build new machines at the workshop from Materials and Repair Kits (blueprints come from the Library) | From Act 4 |

#### 4.3 Resources (4)

| Resource | What it is | Main sources | Main uses |
| --- | --- | --- | --- |
| **Materials** | Scrap, steel, timber, parts | Salvage in the valley and its expansion zones (salvage yard, old depot); dismantling | Construction, repairs, manufacturing |
| **Supplies** | Food, water, medicine | Water station, fields, salvage, the old depot | Consumed by settlers; expeditions |
| **Repair Kits** | Made at the workshop (Act 4); found before that | Workshop production, salvage | Repair and recover machines and buildings; manufacturing |
| **Power** | Live meter (kW) | Generator, solar, substation | Runs buildings and machines |

All four map onto existing `p3-resource-props-kit` modules. `res_electronics_pcb` becomes a visual variant of Materials.

### 5. Challenges: bugs, failures and edge cases

There are no natural disasters and no combat. **Every challenge is a software or systems problem with a visible effect in the world.**

| Category | Examples in the world | What the player does |
| --- | --- | --- |
| **Legacy bugs** (MERIDIAN code) | A hauler loops forever between two points (infinite loop); a gate's check is inverted (wrong condition); a counter is off by one, so the warehouse overfills | Read the code, step through it, find and fix the bug |
| **The player's own bugs** | A supply program drains Supplies needed elsewhere; a loop never ends; a function uses the wrong argument | Debug with Step, Rewind and watch |
| **Edge cases** | Warehouse full; item missing; path blocked; empty list; zero stock; two machines want the same dock | Add checks: conditionals, loop conditions, error handling |
| **System failures** | Power demand exceeds supply and the generator trips; a sensor reports a stale value; a relay drops messages; a worn machine fails an action | Handle the failure: fallbacks, retries, error handling |
| **Concurrency problems** | Two trucks block each other on a one-lane bridge (deadlock); two programs take the same Materials (race condition) | Messages, waiting, coordination |

**Consequences:**

- **Soft consequences:** buildings go offline, Supplies run short, settlers' morale drops, machines stop with an error.
- **Mission failure:** some missions can fail, for example if the deployment fails without error handling. Retry from an automatic checkpoint.
- **No permanent loss:** no lost saves.

**Not every mission has a threat.** Build, exploration, story and puzzle missions are part of the mix (§11).

### 6. Programming: REBOOT Script

#### 6.1 Real programming, readable as English

There is one language and one text editor, used by every player. Keywords are **real programming terms**; actions are plain English verbs.

```text
# Loop
repeat 5 times:
    go to scrap pile
    pick up materials
    go to warehouse
    drop all
```

```text
# Loop with a condition, and a conditional
while warehouse is not full:
    go to scrap pile
    pick up materials
    if path to warehouse is blocked:
        wait 5 seconds
    else:
        go to warehouse
        drop all
```

```text
# Event handler on a building (generator)
when power demand changes:
    if power demand > capacity:
        pause workshop
    else:
        resume workshop
```

```text
# Variables and functions
set deliveries to 0

function deliver(item, destination):
    go to warehouse
    pick up item
    go to destination
    drop all
    set deliveries to deliveries + 1

deliver(supplies, shelter)
```

```text
# Lists
for each building in buildings that need repair:
    deliver(repair kit, building)
```

```text
# Messages and error handling
try:
    send "patch" to relay 2
on error:
    send "patch" to relay 3
```

**Language principles:**

- **Real terminology for structure:** `if` / `else`, `repeat`, `while`, `for each`, `function`, `return`, `set`, `when` (event handler), `send` / `on message`, `try` / `on error`, plus comparison and logical operators (`>`, `<`, `=`, `and`, `or`, `not`).
- **English for actions and objects:** `go to warehouse`, `pick up materials`, `pause workshop`. Object names come from the world.
- **Forgiving where it doesn't matter:**
  - case-insensitive;
  - optional articles ("the", "a");
  - common verb synonyms (`move to` = `go to`);
  - plurals accepted;
  - indentation maintained by the editor.
- **Strict where it matters.** Every statement has one meaning. Ambiguities are flagged with a suggested fix, never guessed.

#### 6.2 Editor helpers and documentation

| Helper | What it does |
| --- | --- |
| **Autocomplete** | Offers the commands this object supports and the names it can reach. Clicking an object in the world inserts its name |
| **Inline checks** | Plain-English diagnostics with a quick fix ("`pickup` is not a command. Did you mean `pick up`?"). They still use real terms ("this loop never ends because…") |
| **Explain statement** | Hover a line to get a one-sentence description of what it will do |
| **Documentation** | Each Library entry is a reference page: explanation, syntax, examples to insert and common mistakes |
| **HUB hints** | Opt-in, gradual: a nudge first, then a stronger hint. Never a full solution unless explicitly asked |
| **Templates** | Starting programs for common jobs, unlocked through the Library |

#### 6.3 Concepts: 9 fundamentals

Each concept is one Library entry and one learning milestone. Each has a **core** form, which is the only thing the campaign requires, and **depth** forms that come later or stay optional (side objectives, free play, Library exercises).

| # | Concept | Core (required, introduced first) | Depth (later or optional) | Introduced through | Act |
| --- | --- | --- | --- | --- | --- |
| 1 | **Sequence** | Commands in order, with arguments | — | Cart-1's first delivery | 1 |
| 2 | **Loops** | `repeat N times` | `while`, `repeat forever`, recognizing infinite loops | A steady supply line | 1 |
| 3 | **Conditionals** | `if` / `else` with one comparison | `and` / `or` / `not`, nested conditions | The generator's legacy code trips under load | 2 |
| 4 | **Events** | One `when` handler | Several handlers; handler running while an event fires again | The water station reacts to its tank level | 2 |
| 5 | **Variables** | `set` and update a counter | Expressions, using variables in conditions and loops | A legacy counter overfills the warehouse | 2 |
| 6 | **Functions** | Define and call with no parameters | Parameters, return values, shared functions | A salvage routine reused by several machines | 3 |
| 7 | **Lists** | `for each` over a list the game provides | Filtering, building lists, empty lists | Repair queue at the workshop | 4 |
| 8 | **Error handling** | `try` / `on error` with one fallback | Retries, choosing between fallbacks | The fix must survive a failing sensor | 4 |
| 9 | **Messages** | `send` and `on message` between two machines | Waiting, shared resources, deadlocks and race conditions (as Library insights and optional puzzles) | Two trucks crossing a one-lane bridge | 5 |

**Gradual-introduction rules:**

1. **Introduce → guided use → independent use → depth.** A concept is introduced in a focused situation with HUB's help, used again with less help in the next mission, and only then combined with others.
2. **One new concept per mission, and advanced concepts never back to back.** The advanced concepts (Functions, Lists, Error handling, Messages) appear only from Act 3, and there is always at least one practice mission between two of them.
3. **Practice missions** introduce no new concept (but often a new *mechanic*, such as expansion, manufacturing or travel). They follow each pair of basic concepts and separate every advanced concept (§11).
4. **Progressive disclosure in the editor:** autocomplete and the Library show only what has been learned. Depth forms appear in a concept's Library page under "More" once the core has been used successfully.
5. **The finale introduces nothing new;** it combines what the player already knows.
6. **Experienced players aren't held back:** depth forms are always available once their concept is learned, and optional efficiency goals reward using them.

**Debugging is a skill used from the Prologue onward,** with Step, Rewind and the watch panel. **Reading code** (legacy MERIDIAN programs) is central throughout Act 2 and reverse engineering in Act 4.

**Deliberately excluded:** classes and objects, recursion, typed declarations, and syntax variations as goals in themselves.

#### 6.4 Running and debugging

| Control | Behavior |
| --- | --- |
| **Run / Pause** | Runs the program on its objects in the live world. Pause freezes the world |
| **Step** | While paused: advance the selected program by **one statement**. The world runs just long enough for that statement's action to finish, then pauses |
| **Rewind** | While paused: move back through the program's **execution history**, one statement at a time. The editor highlights the past line, the watch shows the past values, and a translucent "ghost" shows where the object was and what it carried. The real world does not change |
| **Restart** | Stop the program and start it again from line 1 with fresh variables. The world stays as it is |
| **Watch** | Shows the program's variables and the object's own state (carrying, position, target) at the current or rewound point |
| **Current line + problem reports** | The executing line is highlighted. When an object can't do something it stops, shows a "?" icon, marks the line and explains why in plain words. **Show me** moves the camera to it |

**Simple implementation for Step and Rewind:**

- **Statement-level granularity only.** The interpreter already executes one statement at a time per program, so Step means "run until this program's next statement boundary".
- **Rewind is a history, not a time machine.** At each statement boundary, the program appends one small record to a bounded log (for example, the last 200 statements):
  - the line number;
  - its variable values;
  - its object's own state (position, carried item, target);
  - the result ("done", or "failed: warehouse full").

  Rewinding only moves a cursor through this log and displays it. **Nothing in the world is restored**, so there are no snapshots, no consistency problems between objects, and no effect on other programs.
- **The fix loop:** rewind to see what went wrong → edit the code → Restart (or Run). Programs that ran into a bad state can be fixed by hand or by the corrected program; mission checkpoints cover bigger mistakes.
- **Saves and checkpoints are separate.** They use normal save serialization at mission milestones, not per-statement state.

**Safety:** actions take in-game time, so `repeat forever` never freezes the game. Pure-logic statements are capped per tick, and the editor warns about loops that never yield.

### 7. Knowledge Library (progression)

The Library is the **progression system** and the **in-game documentation**. HUB maintains it, and it opens anywhere. **Knowledge is never bought or decoded: it is earned.**

| Source | How it works | Examples |
| --- | --- | --- |
| **Survivors** | Talking to people and helping them; new settlers bring their former professions' knowledge | Teo explains how lifters work (lifter commands); a former logistics coordinator teaches **lists** |
| **Reverse engineering** | Inspecting the code of MERIDIAN machines and buildings; reading legacy programs reveals commands and concepts | Reading the water station's code teaches **events** |
| **Exploration** | Finding documentation, manuals, terminals and notes in the world | The operator handbook in the salvage yard's MERIDIAN office teaches **functions** |
| **Problem-solving** | Fixing a bug or completing a challenge produces an insight entry | Fixing the off-by-one counter adds "Off-by-one errors" to the Library |

**What entries contain and unlock:**

| Entry type | Contents | Unlocks |
| --- | --- | --- |
| **Concept** (the 9) | Explanation, syntax, examples, common mistakes, an optional exercise | The concept's keywords in the editor |
| **Command** | What an object's command does, with an example | New commands for buildings and machines |
| **Blueprint** | Building and machine plans | Construction and manufacturing options |
| **Insight** | A named bug pattern or technique learned by solving a problem | Reference and hints (e.g. "Infinite loops", "Race conditions") |
| **Archive** | MERIDIAN logs, emails and memos | Story; clues for the investigation |

Keywords not yet learned are shown as "not yet known", with a hint about where knowledge can be found. Story-critical knowledge always has a guaranteed source, so progression never soft-locks. **All concepts and story-critical knowledge are found in the Home Valley and its surroundings; no travel is ever required to learn.**

### 8. Readability as the settlement grows

There are no arbitrary population or machine caps. Population grows naturally with housing and Supplies. Readability comes from tools:

| Problem | Solution |
| --- | --- |
| Moving many units | The player directly moves only the **hero**. Settlers are autonomous; machines follow programs |
| Who is who | **Name labels** on hover or selection (toggle to always show for machines), **role cues** (helmet and vest colors already in the assets) and **role icons** |
| Finding someone or something | **Roster panel** of people, machines and buildings with status and current task or program line. Click to focus; double-click to follow |
| Which program runs where | **Programs panel**. Hovering a program highlights its objects in the world, and the reverse. IDs match in code and world (Cart-1) |
| Problems getting lost | **Alerts feed** for errors, stopped programs, offline buildings and shortages, each with jump-to |
| Crowding | Roads, simple avoidance and dedicated building access points (already in the simulation). Performance is validated in prototype testing |

### 9. Maps and travel

The campaign is not tied to the current prototype map. **Map development stays deferred until it is actually needed.**

- **Trigger, not schedule:** map work starts only when the next mission going into production cannot be built on an existing map. It is never started early "to be ready".
- **Scope to the need:** a map contains only what its missions use.
- **Until then:** the prototype, the vertical slice and Act 2 use the existing procedural map as it is, in its central area.
- **Expected first trigger:** the Home Valley's **surrounding area** (Act 3 expansion zones). This extends the home map; it is not a new map.
- **Expected second trigger:** the **Relay Station** (Act 5), a small map built only for missions 5.3–5.4.

| Map | Role | Acts |
| --- | --- | --- |
| **Home Valley** (core) | Permanent settlement | Prologue, 1, 2, then always |
| **Home Valley surroundings** (expansion zones of the same map) | Expansion, salvage, local puzzles, the MERIDIAN unit, the comm tower and the river bridge | 3, 4, 5, free play |
| **Relay Station** | The only journey; finale | 5 (missions 5.3–5.4) |
| ~~Old City~~ | **Removed from the campaign.** Candidate for optional post-launch content (decision D-18) | — |

**Travel (once, in Act 5):** a simple travel screen. The journey needs a truck and Supplies and takes in-game time. **It unlocks only when the settlement passes a self-sufficiency check**: every core need is automated, Power has a surplus, Supplies have a reserve, and the settlement has run for 2 in-game days with no critical alert while the hero did nothing. **The settlement keeps running on its programs while you are away** (background simulation); the alerts feed reports problems there.

### 10. User experience

- **Screen:** isometric world (existing camera and lighting). The top bar shows the 4 resources and the day/clock, with a mission card at the top left, the alerts feed at the right edge and roster and programs panels that collapse.
- **Terminal panel:** the code editor with helpers, the debug controls (Run, Pause, Step, Rewind, Restart), the watch panel and HUB messages. It opens from any object's control panel.
- **Knowledge Library:** a full-screen reference with search, opened with a hotkey.
- **Onboarding:** short HUB lines, one idea at a time, highlighting the exact UI element.
- **Accessibility:** pause any time (including while programming), colorblind-safe status cues, keyboard-first editor, scalable text, reduced-motion option.
- **Saving:** autosave at mission checkpoints plus a manual save (standard save serialization, separate from Rewind's execution history).

### 11. Mission plan (18 missions including the Prologue, plus free play)

**Mission types:**

- **Build:** construct or expand.
- **Fix:** debug a bug or failure.
- **Explore:** find knowledge, salvage or story.
- **Automate:** keep something running.
- **Story:** narrative and puzzle.

Each mission introduces at most one new concept *or* one new mechanic, and ends with a visible change in the world. Missions can include an optional efficiency goal (fewer statements, less time) and optional depth objectives. ★ marks an advanced concept.

| # | Act | Where | Mission | Type | Challenge | New concept / mechanic | Knowledge source (all local) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| P | Prologue | Home | *Three Weeks Later* | Fix / Story | A hauler loops forever, blocking the road | Mechanic: hero control, shutdown and repair | — |
| 1.1 | 1 | Home | *First Light* | Build | Restore the Hub; first program | **Sequence** | HUB |
| 1.2 | 1 | Home | *Supply Line* | Automate | Keep Supplies moving | **Loops** (`repeat N`) | Reverse engineering Cart-1's old code |
| 1.3 | 1 | Home | *Room to Grow* | Build | Place the first new buildings; settlers arrive | Practice · mechanic: construction | Mara (blueprints) |
| 2.1 | 2 | Home | *Overload* | Fix | The generator's legacy code trips when demand spikes | **Conditionals** | Teo |
| 2.2 | 2 | Home | *Polling* | Fix | The water station checks constantly and misses changes | **Events** | Reading the station's code |
| 2.3 | 2 | Home | *New Hands* | Build | Repair two abandoned machines; one program for all haulers | Practice · mechanic: machine repair, group programs | Teo, survivors |
| 2.4 | 2 | Home | *Off by One* | Fix | A legacy counter overfills the warehouse | **Variables** | Problem-solving (insight: off-by-one) |
| 3.1 | 3 | Home → surroundings | *Beyond the Fence* | Build / Explore | Reopen the valley's outer gate (its access check is wrong) and claim the first expansion zones; extend power lines | Practice · mechanic: expansion zones | Exploration (zone blueprints) |
| 3.2 | 3 | Salvage yard | *The Salvage Yard* | Automate | Many machines, the same salvage routine copied everywhere | ★ **Functions** | Operator handbook in the yard's MERIDIAN office |
| 3.3 | 3 | Home + surroundings | *Night Shift* | Automate / Story | The valley must run through the night while the hero restores power and cooling to the Hub's archive | Practice (all concepts so far) | Archive fragments (problem-solving) |
| 4.1 | 4 | Home + surroundings | *The Works* | Build / Automate | Repairs pile up across a larger settlement | ★ **Lists** | Logistics coordinator (joins at Settlement tier) |
| 4.2 | 4 | Home | *Assembly Line* | Build | First manufactured machines | Practice · mechanic: manufacturing | Teo (blueprints) |
| 4.3 | 4 | Salvage yard → Home | *Reverse Engineering* | Fix / Story | A MERIDIAN unit from the yard runs corrupted code; the fix must survive a failing sensor | ★ **Error handling** | Reverse engineering; the restored archive (the reveal) |
| 5.1 | 5 | Home + surroundings | *Signal Tower* | Build / Fix | Restore the valley's comm tower; a radio operator answers and joins | Practice (combines lists and error handling) | Radio operator (survivor) |
| 5.2 | 5 | River crossing | *One-Lane Bridge* | Fix | Two haulers block each other on the valley's one-lane bridge | ★ **Messages** | Radio operator |
| 5.3 | 5 | Home → Relay | *The Long Road* | Automate | Pass the self-sufficiency check, then travel while home runs alone | Practice · mechanic: travel | — |
| 5.4 | 5 | Relay | *The Signal* | Fix / Story | Relays fail mid-deployment | Finale: combines known concepts | Ending |
| ∞ | — | Home | *Free Play* | — | Ongoing systems, requests and bugs | Depth forms and optional puzzles | All |

Between missions the open settlement layer (§3.1) always applies. Advanced concepts (★) stay separated by at least one practice mission: Functions 3.2 → (3.3) → Lists 4.1 → (4.2) → Error handling 4.3 → (5.1) → Messages 5.2.

The estimated length is 7–10 hours, to be confirmed by playtesting.

### 12. Systems, assets and implementation

#### 12.1 Systems architecture

These follow the existing rules: `src/sim/` stays pure TypeScript, there is no ECS, and folders are created only when implemented. They build on [`TECH_IMPROVEMENT_PLAN.md`](../tech/TECH_IMPROVEMENT_PLAN.md).

| System | Location | Notes |
| --- | --- | --- |
| **Game state** | `src/sim/game/` | Serializable data (for saves): resources, buildings, machines, settlers, morale, time. Replaces the hard-coded demo entities in `LivingWorldSim` |
| **REBOOT Script** | `src/sim/program/` | Hand-written forgiving parser → syntax tree → statement-level, tick-driven, deterministic interpreter; diagnostics with fixes |
| **Programs and groups** | `src/sim/program/` | Default (legacy) programs for functional objects only, group assignment, shared functions |
| **Debugging** | `src/sim/program/` | Step (run to next statement boundary), bounded execution-history log per debugged program, Restart, watch data. No world-state restoration |
| **Faults** | `src/sim/faults/` | Data-driven legacy bugs, system failures and edge-case scenarios |
| **Knowledge** | `src/sim/knowledge/` + Library UI | Entries as data (Markdown plus metadata); unlock triggers (dialog, inspect, discover, solve) |
| **Missions and checkpoints** | `src/sim/missions/` | Goals, triggers, dialog keys, checkpoints |
| **Maps and travel** | `src/world/maps/` (only when triggered, §9) | Map definitions, travel, background simulation |
| **Editor** | `src/game/ui/editor/` | CodeMirror 6: autocomplete, diagnostics, current-line highlight, debug gutter |
| **Commands and events** | Existing `SimCommandQueue` / `SimEventBus` | UI → commands; sim → events → UI, VFX and alerts |
| **UI state** | Zustand | Panels, selection, roster and alerts; never per-frame state |
| **Saving** | `src/persistence/` | localStorage JSON first |

#### 12.2 Asset needs

- **Already available:** all Phase 2 buildings; the hauler, lifter, truck and portable terminal; the resource and tools kits; the hero and the cast. All Phase 3 characters stay in normal Gate 2 review; there is no count limit.
- **New, by act:**
  - **Prologue / 1:** a "malfunctioning" look for machines and buildings (material variant plus fault light; no new meshes); status, error and selection icons; name labels.
  - **2:** offline and tripped building states (the previewer already has "inactive" and "damaged"); control-panel interaction points on buildings.
  - **3:** **expansion-zone** kit for the home map (salvage yard with a small MERIDIAN office, fields, river pump station, old depot, outer gate, power line pylons); the Hub archive room.
  - **4:** workshop manufacturing details; the MERIDIAN unit.
  - **5:** comm tower states; the one-lane river bridge; **Relay Station map** kit (small); travel screen; patch-deployment VFX.
  - **UI:** editor theme, debug controls, Library layout, role and alert icons (see `UI_STYLE_GUIDE.md`, T8).

#### 12.3 Milestones

Each milestone ends with a playtest that includes at least one person who has never programmed. Hardware requirements are measured during M1–M2.

| Milestone | Goal | Scope | Exit criteria |
| --- | --- | --- | --- |
| **M0 Cleanup** (~1 wk) | Stable ground | Part A fixes; tech plan T1–T9 | Docs consistent; plan approved |
| **M1 Core prototype** (~5–6 wks) | **Is REBOOT fun to play?** Not only "can people learn from it" | See §12.4. A small, complete play loop on the existing map: hero control; restore power; place 2–3 buildings; settlers arrive and react; Cart-1 and the generator with default (buggy) programs; parser for Sequence, Loops and Conditionals; editor with autocomplete and diagnostics; Run/Pause/Step/Rewind/Restart with watch; Library v0; one legacy bug, one edge case, one system failure; visible world payoff; gray boxes OK; performance measurements | The §12.4 go criteria are met |
| **M2 Vertical slice** (~5–6 wks) | Prologue + Act 1 polished | Missions P–1.3; roster, labels, alerts, programs panel; group programs; checkpoints and saving; real assets; minimum hardware spec set | ~60-minute polished slice that repeats the M1 fun results with new players |
| **M3 Act 2** (~5 wks) | Legacy code and failures | Default programs for all functional buildings; faults system; Events; Variables; machine repair | Act 2 playtested |
| **M4 Act 3** (~6 wks) | Expansion | Expansion zones on the home map (first map trigger, §9); settlement tiers and requests at full scope; Functions; archive fragments | The valley plays as one bigger settlement; optional zone puzzles work |
| **M5 Act 4** (~5 wks) | Production and reverse engineering | Lists; manufacturing; Error handling; reverse-engineering mission | Act 4 playable |
| **M6 Act 5 + ending** (~6 wks) | Finish the story | Comm tower; Messages; self-sufficiency check; travel and background simulation; Relay Station map (second trigger); finale; free play | Campaign completable; home runs alone during the journey |
| **M7 Polish** (~4 wks) | Ship quality | Audio, accessibility, performance, balance, localization if approved | Release candidate |

**Asset production stays just in time:** each act's assets go through Gate 1 and Gate 2 during the milestone *before* that act.

**Testing:**

- Parser tests (phrasing, synonyms, diagnostics).
- Interpreter tests (determinism, statement stepping, step cap).
- Execution-history tests (the log matches what ran; Rewind never changes world state).
- Save/load round-trip tests.
- Mission-solvability tests: a reference program for each mission passes headlessly.
- E2E smoke tests per act.

#### 12.4 Prototype validation plan (M1)

The prototype must prove that **REBOOT is enjoyable as a game**, not only that it teaches programming. Programming, building and seeing the world respond are all tested together.

**Questions the prototype must answer:**

| # | Question | How it is observed |
| --- | --- | --- |
| 1 | Is the core loop satisfying: problem → investigate → fix → see the world improve? | Reactions at the moment a fix works; whether players describe it as rewarding |
| 2 | Is the settlement fun to grow and watch, even before any code? | Time spent building and watching; unprompted exploring |
| 3 | Do bugs feel like interesting puzzles rather than tests or chores? | Frustration vs. curiosity while stuck; whether players try ideas or give up |
| 4 | Do non-programmers enjoy it, not just finish it? | Self-rated fun; "would you keep playing?" |
| 5 | Do experienced programmers stay engaged instead of bored? | Use of depth forms and optional goals; self-rated fun |
| 6 | Is the pace right: is pressure motivating but never stressful? | Pauses, retries, quit points |
| 7 | Are the editor helpers and the Library enough without outside help? | Number of times a player is stuck for more than 3 minutes, and where |

**Method:**

- At least **8 players**: about 3 non-programmers, 3 learners and 2 experienced programmers.
- Each player plays unguided sessions of 30–40 minutes, thinking aloud, while an observer notes where they get stuck and where they enjoy themselves. The session ends with a short survey.
- **Instrumented metrics:**
  - time to first working program;
  - time stuck;
  - Step/Rewind/Restart and hint usage;
  - voluntary play time after the main objective;
  - quit points.
- **Survey:** fun (1–5), clarity (1–5), "Would you play the next mission?", and the best and worst moment.

**Go / pivot criteria:**

- **Go** if all of these hold:
  - the median fun rating is **≥ 4/5** in every player group;
  - **≥ 6 of 8** players want to play the next mission;
  - most players keep playing voluntarily after the objective;
  - non-programmers complete the bug fix and the supply loop without outside help.
- **Iterate** (repeat M1 testing after changes) if learning works but fun ratings are low. Usually this points to pacing, world feedback or the build loop, not the language.
- **Pivot** the affected design areas (language style, mission structure or loop) if players consistently describe the programming as homework, or stay stuck despite the helpers.

#### 12.5 Scope guardrails

These won't be built for v1:

- weapons or direct combat;
- natural disasters or unrelated threats;
- programming people, or decorative and non-functional objects;
- audience modes or visual card editors;
- breakpoints, timeline scrubbing or world-state rewinding (Step and history Rewind cover debugging);
- classes, recursion or typed declarations in REBOOT Script;
- procedural campaigns;
- multiplayer;
- detailed interiors;
- more than 2 maps in v1 (Home Valley with its surroundings, Relay Station), or any map before its trigger (§9).

### 13. Open items

1. **Protagonist name:** deferred.
2. **Minimum hardware spec:** set after M1–M2 prototype testing.
3. **Execution-history length** (default 200 statements): tune in M1 based on how far back players actually rewind.
