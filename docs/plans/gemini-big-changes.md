# REBOOT — Big Changes & New Features Proposal (Design Debate)

> **Context:** AI Summit 2026 Hackathon Final (Cairo, 28–29 Dec 2026) · Branch: `feat/hackathon-final`  
> **Scope:** Ambitious, buildable gameplay, learning, and AI features beyond the P0 correctness/adaptivity fixes already tracked in `docs/plans/hackathon-final-plan.md`.  
> **North Star:** A post-collapse rebuilding game where a 9-year-old learns real applied programming in Egyptian Arabic or English without feeling like they're in school, and a 28-year-old software engineer gets genuine Factorio/Zachtronics satisfaction building an autonomous camp — never bored, never patronized.

---

## A. Verdict on Claude's 9 Big-Change Ideas

| # | Claude's Idea | Verdict | Opinionated Reasoning & How to Sharpen It |
|---|---|---|---|
| **1** | **Pain → do it by hand once → automate → lasting visible payoff** (programs persist & compound) | **KEEP (with speed cap for adults)** | This is the golden rule of automation games. Killing `loadLesson` (`src/game/content/missions.ts:112–137`), which currently hijacks Cart-1 and swaps in a planted script, immediately makes the camp feel like *the player's machine* instead of a quiz runner. **Sharpen:** Never make experienced programmers do tedious manual gathering — "by hand once" must take ≤15 seconds. When a lesson needs broken legacy code (MERIDIAN bugs), put it on a *newly repaired* machine, never overwrite one the player already automated. |
| **2** | **Real events from the simulation test the player's code** (storms, dry piles, breakdowns, full stores) | **CHANGE** | Right instinct, dangerous execution if left to random drift. As `docs/reviews/round2/astra-round2.md` proved, background Hub space drifted from 4 to 7 over 1,800 idle ticks and broke a valid test. Also `docs/design/GAME_DESIGN_PLAN.md` (Rev 3) explicitly rejected random weather/disasters in favor of *legible code/system edge cases*. **Sharpen:** Replace random "storms" with **deterministic, visible world transitions** (sunset at 18:00 drops Solar Arrays to 0 kW; finite side scrap piles in `src/game/content/scenario.ts:60–65` run dry from the player's own hauling; the Hub fills up from the player's own cart). Keep isolated deterministic fixtures for practice/demo grading. |
| **3** | **Debugging as gameplay: machines show executing line; player predicts before running** | **CHANGE** | Showing the live executing action/line *floating above the 3D machine* (`src/game/ui/WorldLabels.tsx`) is a huge win — it fuses the 3D scene and the code. And Predict-before-Run (PRIMM pedagogy) is gold for kids. **Sharpen:** **Kill mandatory prediction gates for adults and on every normal Run** — that feels like homework. Trigger a 1-click visual prediction ("What will Cart-1 do?") *only* for novices on a concept's first broken machine; give adults a **break-on-error / live 3D execution callout** instead. |
| **4** | **Variety beyond the cart** (water pump, irrigation, lighting, gate/security, one-lane traffic collisions, warehouse sorting, radio messages) | **CHANGE (Keep 3, Kill 3)** | Escaping "one cart hauls scrap for 8 chapters" is essential. Look at `src/game/sim/defs.ts:156–309`: `water`, `farm`, `workshop`, `lamp` are **already marked `programmable: true`**, `solar` + `substation` (Battery Bank) already model day/night power, and `comms` already documents `"send"` / `"when message"`. **Keep:** (1) Night/Power-grid automation (`lamp`, `water`, `workshop`), (2) Radio messaging (`comms` coordinating Cart-1/Cart-2/Workshop), (3) Utility dependencies (`water` → `farm`). **Kill for now:** One-lane traffic collisions (high deadlock risk in `GridPathfinder`), warehouse sorting (no conveyor/slot sim), security gates (no gate asset or threat loop). |
| **5** | **Finale "night shift / storm night"** (hands off, camera pulls back, camp survives on player's code, ledger names programs) | **KEEP & UPGRADE** | Pure spectacle and the exact emotional climax REBOOT lacks (dropping into free play is a wet blanket). Uses existing day/night + floodlight + camera. **Sharpen:** Don't make it a passive cutscene — make it a **45-second playable "Blackout Certification"** with 3 live pillars (Power, Logistics, Comms). If a machine fails at 02:00 AM, pause and zoom straight to the culprit with a "Patch & Retry Night" button. |
| **6** | **Real-life bridge after each concept** (traffic light = `if`, elevator = `list`, printer tray = full-store check) | **CHANGE** | Static "Real life: traffic lights" text already exists in `README.md` and `src/game/content/library.ts` — players skim past it, and a multiple-choice quiz popup feels like school. **Sharpen:** Upgrade it into an **interactive 15-second "Real-World Twin" micro-sim** (see Idea #3 below) where the player's actual logic controls a rooftop water tank, Cairo traffic light, or elevator live. |
| **7** | **"Dispatch Test"** (same program runs on Open/Full states; judges pick live; experts get 8-space / 3-load contracts) | **KEEP** | The single strongest hackathon demo mechanic on the table. It proves generality live, turns judges into active testers, and teaches **unit/contract testing** without boring jargon. **Sharpen:** Frame it in-lore as MERIDIAN's missing **Edge-Case Simulator** (since an untested edge case caused the collapse) and make the harness reusable across chapters, not a one-off hack for Ch4. |
| **8** | **Adaptivity of the challenge itself** (constraints, optimization contracts, fast-track for experts; smaller steps for kids) | **KEEP & EXPAND** | Currently `src/game/learningPath.ts` adapts the *editor*, not the *problem*, so adults get bored solving a 9-year-old's division problem. **Sharpen:** Formalize two independent axes — **Scaffolding Axis** (editor rung + HUB hint depth + simplified kid HUD) and **Challenge Axis** (Core Goal vs. optional **Mastery Spec** + a 60-second **Fast-Track Diagnostic** at onboarding so programmers skip Ch1–3). |
| **9** | **AI ideas: HUB sees latest attempt + small validated scenario table for procedural practice** | **KEEP, BUT GO BOLDER** | Both are rock-solid, hallucination-proof engineering and must ship. However, at an **AI Summit** where AI Methodology is 20% and Best Arabic AI / Best Generative AI are special prizes, "chatbot reads last error + static table" is table stakes. Pair these safe foundations with **Voice-first Egyptian Arabic Socratic tool-calling** (camera + line highlight) and **AI-personalized Living Settler Work Orders** (Ideas #5 & #6 below). |

---

## B. Seven New Big Ideas

### Idea 1: MERIDIAN Forensic Rewind ("The Bug That Broke the City")
*Fixes the Ch1–2 programming dead zone and turns debugging into a detective game.*

- **What the player experiences:** Instead of spending Chapters 1–2 on manual gathering and disconnected binary/logic-gate minigames, the player encounters **frozen MERIDIAN "Crime Scenes"** in the first two minutes — a hauler stuck looping on the road, a generator tripping its own breaker, a pump running dry. Clicking a broken machine plays a 10-second **"Ghost Replay"** in the 3D world while a floating callout above the machine highlights each instruction as it executes. Before ever facing a blank editor, the player scrubs the replay, spots the exact step that went wrong, and patches it.
- **Programming concept & real-world link:** **Code reading, state tracing, and root-cause analysis.** In the real world, ~80% of engineering (and everyday troubleshooting, from a stalled washing machine to a broken spreadsheet) is diagnosing *why* existing instructions failed, not writing from scratch.
- **Why it is fun and not cliché:** Almost every coding game opens with a blank box and says "move forward 3 times." Opening as a **forensic systems detective** reconstructing the exact software bugs that caused the apocalypse ties `docs/design/GAME_DESIGN_PLAN.md`'s core narrative ("The collapse was not a disaster; it was a bug") directly into minute one.
- **Child vs. Adult programmer adaptation:**
  - *Child (under 10):* Scrubs 3–4 big visual action cards hovering over the 3D cart, taps the obviously wrong card ("It dropped the scrap on the road!"), and drags it into place.
  - *Adult programmer:* Inspects a real multi-line legacy MERIDIAN script with a subtle condition-order bug, off-by-one loop, or missing state reset; uses Step/Replay + variable watch to diagnose and patch it cleanly.
- **What AI does:** HUB runs in `debugger` mode (`ai-server/app/agent/router.py`), calling `focus_camera` and `highlight_code_line` to point at the *symptom* ("Look at cargo at step 3 — why did it hit 0 before reaching the Hub?") without giving away the fix.
- **Judging criteria / prizes:** Innovation (20), UX (10), Real-world Impact (15).
- **Build size & touched files:** **M** — `src/game/ui/Replay.tsx`, `src/game/ui/replayTrace.ts`, `src/game/ui/WorldLabels.tsx`, `src/game/content/missions.ts` (Ch1–3), `src/game/content/scenario.ts`.

---

### Idea 2: Dual-Track "Boot Calibration" & Zachtronics-Style Mastery Specs
*Makes REBOOT genuinely addictive for adults and programmers without intimidating kids.*

- **What the player experiences:** Two features that turn REBOOT into a true all-ages game:
  1. **60-Second Boot Calibration (Fast-Track):** Players who pick "Programmer" in Onboarding can opt into a single broken-camp diagnostic (fix a multi-trip loop + full-store edge case). Passing it **fast-tracks** them past Ch1–3 straight into a live mid-game camp with early concepts marked mastered.
  2. **Engineer's Mastery Specs:** Every chapter has a **Core Goal** (advances the story) AND an optional **Mastery Spec** displayed like a clean engineering ticket: e.g., *"≤ 6 lines"*, *"0 wasted trips (0 empty pickups, 0 failed drops)"*, *"Pass all 3 edge-case fixtures (Open / Full / Partial-8)"*, or *"Drive Cart-1 & Cart-2 from one shared function"*. Beating a Mastery Spec awards a visible **Camp Upgrade** (faster cart motor, custom industrial decal, higher battery efficiency) — intrinsic engineering pride, never a childish leaderboard.
- **Programming concept & real-world link:** **Constraints, algorithmic efficiency, DRY (Don't Repeat Yourself), and contract testing.** Real software isn't "done" when it works once on the happy path; it's done when it's clean, efficient, and edge-case safe.
- **Why it is fun and not cliché:** Delivers the addictive "I can shave 2 lines and 10 ticks off this!" loop of *TIS-100* / *Shenzhen I/O* / *Factorio* for adults, while keeping the Core Goal 100% cozy and stress-free for kids.
- **Child vs. Adult programmer adaptation:**
  - *Child:* Mastery Specs stay tucked away (or appear as a gentle optional "Bonus Challenge" only after 2 clean wins). Zero overwhelm.
  - *Adult programmer:* Mastery Specs and live telemetry (line count, tick count, wasted actions, fixture pass badges) are front-and-center in `Terminal.tsx` from mission one.
- **What AI does:** HUB switches to **Code Review mode** for experts: when a programmer passes the Core Goal with copy-pasted or fragile code, HUB skips generic praise and challenges them ("Passes Core, but you duplicated the haul block 3 times — want to try the 1-function Mastery Spec?").
- **Judging criteria / prizes:** Technical Excellence (20), UX (10), Scalability (10), Real-world Impact (15).
- **Build size & touched files:** **M** — `src/game/learningPath.ts`, `src/game/sim/world.ts` (per-attempt metrics & contract runner), `src/game/ui/Terminal.tsx`, `src/game/ui/Onboarding.tsx`, `ai-server/app/agent/prompt.py`.

---

### Idea 3: "Real-World Twin" — Same Code, Everyday Machine
*Turns passive real-life trivia into an interactive 15-second "aha!" transfer toy.*

- **What the player experiences:** Right after a player solves a camp concept (e.g., guarding a full Hub with `if`, turning on a Floodlight with `if is_night`, iterating piles with `for each`), a sleek **"Real-World Twin"** drawer opens. Instead of a wall of text or a school quiz, it shows an animated 2D schematic of an **everyday machine** — a **rooftop water tank** (instantly recognizable to every Egyptian family), a **Cairo traffic light**, an **apartment elevator**, or a **printer paper tray** — powered by the **exact same REBOOT Script logic** the player just wrote. The player flips one live switch (*"Tank Full"*, *"Nighttime"*, *"Floor Queue"*) and watches *their* logic prevent a rooftop flood or switch the streetlights.
- **Programming concept & real-world link:** **Direct cognitive transfer** across `if/else`, loops, variables, lists, and error handling — proving that the code in the game is the exact invisible logic running elevators, water pumps, traffic lights, and appliances.
- **Why it is fun and not cliché:** Zero "multiple choice quiz" energy. It's a tactile 15-second toy that gives kids an immediate "WAIT, THAT'S how our building's motor stops?!" moment — and gives adults a 1-click **"Peek in Python / JavaScript"** toggle showing their REBOOT Script translated side-by-side into real production syntax.
- **Child vs. Adult programmer adaptation:**
  - *Child:* Interactive Egyptian-Arabic/English visual twin (rooftop water tank / streetlight) with 1 toggle + 1 mini-tweak using the same Blocks/Cards vocabulary.
  - *Adult programmer:* Optional 1-click **REBOOT Script ↔ Python/JS** side-by-side view + systems-engineering analogy (e.g., "pre-condition guard / backpressure").
- **What AI does:** HUB writes a 1-sentence personalized bridge tying the player's actual run to the Twin, and logs transfer mastery directly into the Arabic Parent Report (`src/game/report/parentReport.ts`).
- **Judging criteria / prizes:** **Best Social Impact**, **Real-world Impact (15)**, **Innovation (20)**, **Best Arabic AI Solution**.
- **Build size & touched files:** **S–M** (ship 2–3 Twins first: Rooftop Water Tank for `if`, Streetlight for `is_night`, Elevator for `list`) — `src/game/ui/RealWorldTwin.tsx` (new), `src/game/content/library.ts`, `src/game/report/parentReport.ts`.

---

### Idea 4: Power-Grid & Radio-Orchestra Systems (Beyond the Cart)
*Turns the mid-game from "hauling scrap again" into real multi-machine systems engineering — using existing 3D assets.*

- **What the player experiences:** Restructures Chapters 5–6 around two interconnected camp systems that **already have buildings and hooks in `src/game/sim/defs.ts`**:
  1. **Sunset Load-Shedding (Ch5):** Solar Arrays give +25 kW by day and **0 kW at night** (`defs.ts:219`); the Battery Bank discharges up to 30 kW (`defs.ts:237`). At 18:00, demand exceeds supply and the camp browns out. The player programs the **Floodlight** (`if is_night: turn on`), **Water Pump** (`if water_low and power_ok: turn on`), and **Workshop** (`if not is_night: craft repair kit`) so the camp self-balances across day and night.
  2. **The Radio Orchestra (Ch6):** Using the existing **Comm Tower** (`send` / `when message`, `defs.ts:279`), the **Workshop** broadcasts `"need_materials"` when its buffer drops; **Cart-1** wakes up on `when message "need_materials":` to restock it; **Cart-2** listens for `"hub_full"` to divert overflow to the Warehouse. Visible **3D radio pulse rings** travel from tower to cart when messages fire.
- **Programming concept & real-world link:** **Event-driven programming, pub/sub messaging, scheduling, and cascading dependencies** — how smart power grids, factory floors, and microservices coordinate without a human micromanaging them.
- **Why it is fun and not cliché:** Watching your Floodlights snap on at dusk, your Workshop pause to save battery, and Cart-1 automatically roll out when the Workshop radios for scrap is pure *Factorio* magic — with zero new 3D models required.
- **Child vs. Adult programmer adaptation:**
  - *Child:* Programs one building at a time using Blockly/Guided blocks ("When night → Turn on Floodlight"; "When Workshop calls → Bring scrap"), with glowing 3D radio rings showing cause and effect.
  - *Adult programmer:* Orchestrates the whole fleet + grid with custom message names and a **Zero-Brownout Night** Mastery Spec.
- **What AI does:** HUB inspects cross-building state (`get_world_summary`) to diagnose **cascading failures** ("The Farm stopped not because of its own code, but because the Water Pump lost power at 18:05 — let's trace the grid").
- **Judging criteria / prizes:** Technical Excellence (20), Innovation (20), UX (10).
- **Build size & touched files:** **M–L** — `src/game/sim/world.ts` (wire `send`/`when message` + building sensors `power_ok`, `stock_low`), `src/game/content/missions.ts` (Ch5–6), `src/game/ui/BuildingTerminal.tsx`, radio pulse VFX in `src/game/scene/`.

---

### Idea 5: AI "Living Settlers" & Neuro-Symbolic Work Orders
*Procedural, personalized missions that feel alive — and can NEVER hallucinate an unsolvable bug.*

- **What the player experiences:** Instead of static quest text, the camp's settlers (**Mara**, **Teo**, **Ruth**, **Nadia**) post live **Camp Work Orders** tailored to *this exact player*. When a player finishes a chapter or clicks the Work Order Board, an AI Director reads their skill gaps in `learningPath.ts` (e.g., shaky on `condition`, hasn't reused `function`), their age/language, and the camp's current state. It picks a **pre-verified parametric scenario** from a deterministic table (`src/game/content/scenario.ts`) and generates an in-character Egyptian-Arabic or English request with a fresh twist (e.g., *"يا مهندس، المخزن اتملى! خلّي Cart-1 يودّي الخردة للورشة بس لو المخزن مليان"*). The simulation grades the code deterministically against the template's exact Open/Full/Edge-Case fixtures.
- **Programming concept & real-world link:** **Interleaved practice & requirements translation** — real developers don't receive neat textbook specs; they translate a teammate's natural-language need into precise, testable logic.
- **Why it is fun and not cliché:** Settlers stop feeling like cardboard NPCs and start feeling like a living community that reacts to your camp and speaks natural Egyptian Arabic. For AI Summit judges, it showcases **safe neuro-symbolic procedural content generation**: LLM for personalization and narrative, deterministic engine for solvability and verification.
- **Child vs. Adult programmer adaptation:**
  - *Child:* Warm, short Egyptian Arabic/English request from Mara/Teo with a single clear goal and visual icon.
  - *Adult programmer:* Crisp multi-constraint engineering ticket (throughput target + edge-case contract + line/error budget).
- **What AI does:** LangGraph director node + SQLite learner memory (`ai-server/app/agent/memory.py`) selects the pedagogical template, generates culturally authentic Arabic/English settler dialogue, and feeds the active contract to HUB's tutor/debugger modes.
- **Judging criteria / prizes:** **AI Methodology (20)**, **Best Generative AI Solution**, **Best Arabic AI Solution**, **Scalability (10)**, **Innovation (20)**.
- **Build size & touched files:** **M** — `src/game/content/scenario.ts` (validated parametric contract table), `ai-server/app/agent/` (new `contract_director.py`), `src/game/assistant/assistantBridge.ts`, `src/game/ui/Panels.tsx` (Work Order card).

---

### Idea 6: Voice-First Egyptian-Arabic HUB + Live 3D Tool-Calling & Judge AI Inspector
*Turns HUB from a sidebar chatbot into a jaw-dropping, accessible AI co-pilot.*

- **What the player experiences:** Typing into a chat box is a huge barrier for a 7–10-year-old Egyptian child. Add a **Push-to-Talk Mic** (browser Web Speech API in `ar-EG` / `en-US` + optional TTS) right on HUB. A child presses the mic and asks in Egyptian Arabic: *"يا هاب، العربية وقفت ليه؟"* ("HUB, why did the cart stop?"). HUB doesn't just dump text — it uses its **existing game tools** (`ai-server/app/agent/router.py:81–99`) to **pan the 3D camera** (`focus_camera`) onto the stuck Cart-1, **highlight the exact buggy line** (`highlight_code_line`) in the editor, and answer in 2 warm Egyptian-Arabic sentences that pass `hint_ladder.py` + `code_guard.py` (never leaking the answer). Alongside this, a collapsible **"AI Trace" pill** (for judges/teachers) reveals HUB's live internals: `Router: debugger (bge-m3, 0.91)` → `Hint Rung: 2/4 (concept)` → `CodeGuard: PASS (0 leaks)` → `Grounded: cart1.cargo=4, hub.free=0`.
- **Programming concept & real-world link:** **Rubber-duck / Socratic debugging.** Explaining a bug out loud and isolating the failing line is one of the highest-leverage habits in software engineering.
- **Why it is fun and not cliché:** Watching a child speak Egyptian Arabic to a camp AI, and watching the AI physically move the 3D camera, highlight the buggy line, and gently guide without spoiling is an *unforgettable* live stage moment in Cairo.
- **Child vs. Adult programmer adaptation:**
  - *Child:* Voice-first Egyptian Arabic/English, 2-sentence replies, big visual highlights, zero jargon, offline fallback clue if Wi-Fi drops.
  - *Adult programmer:* Keyboard-first, terse technical diagnostics, Code Review suggestions, zero hand-holding.
- **What AI does:** Showcases the entire AI stack end-to-end: multilingual semantic routing (`@cf/baai/bge-m3`), 12 live 3D/editor tool calls, deterministic `hint_ladder.py` + `code_guard.py`, grounded in the latest attempt telemetry, with real-time observability.
- **Judging criteria / prizes:** **Best Arabic AI Solution** (flagship!), **AI Methodology (20)**, **UX (10)**, **Presentation (5)**, **Best Social Impact**.
- **Build size & touched files:** **S–M** (backend tools `focus_camera`, `highlight_code_line`, `router.py`, `hint_ladder.py`, `code_guard.py` already exist!) — `src/game/ui/AssistantPanel.tsx` (Web Speech mic + TTS + collapsible AI Trace drawer), `src/game/assistant/summarize.ts` (latest-attempt payload), `ai-server/app/agent/prompt.py` (pinned language + RTL-safe code).

---

### Idea 7: "The Blackout Night" — 45-Second Hands-Off Finale & Living Camp Ledger
*Gives REBOOT a goosebump-inducing climax and a verifiable proof of mastery.*

- **What the player experiences:** Instead of ending by quietly dropping into free play, the campaign culminates in **"The Blackout Night"** (18:00 → 06:00 compressed into 45 real seconds). The editor locks (*"Hands Off — Your Code Is In Charge"*), the sun sets, solar power drops to 0 kW, and the camera glides into a wide isometric orbit. **Three Live Pillars** tick across the HUD: **Power** (Floodlights + Batteries), **Logistics** (Cart-1/Cart-2 surviving a Full Hub & Empty Pile), and **Recon** (Nadia's return). Floating tags in the 3D scene name the player's actual programs (*"Running: night_lights"*, *"Running: smart_hauler"*). If a pillar fails at 02:00 AM, the night freezes, the camera zooms to the failing machine, HUB explains why in 1 line, and the player hits **"Patch & Retry Night"**. Reaching 06:00 AM Sunrise unlocks the **Living Camp Ledger** and an evidence-backed **Arabic/English Parent & Engineer Certificate**.
- **Programming concept & real-world link:** **Integration testing & production deployment ("going live").** Seeing multiple independent programs operate reliably together without human intervention.
- **Why it is fun and not cliché:** Every great engineering game (*Factorio* rocket launch, *Poly Bridge* stress test) has a hands-off moment of truth where you sit back and watch *your* creation survive. It also makes the final 60 seconds of the hackathon pitch pure cinema.
- **Child vs. Adult programmer adaptation:**
  - *Child:* 2 forgiving pillars (Lights + Deliveries), generous battery margin, celebratory sunrise badge + Arabic parent report.
  - *Adult programmer:* All 3 pillars under tight power margin + mid-night edge cases (Full Hub + Empty Pile), graded on zero errors and kWh saved.
- **What AI does:** HUB delivers 2–3 brief, telemetry-grounded live shift callouts (or root-cause failure diagnosis if a pillar drops) and composes the evidence-backed Arabic/English Parent/Engineer Report from real simulation events.
- **Judging criteria / prizes:** **Presentation (5)**, **UX (10)**, **Innovation (20)**, **Real-world Impact (15)**, **Committee Choice**.
- **Build size & touched files:** **M** — `src/game/sim/world.ts` (45s compressed night-shift state + 3-pillar tracker), `src/game/scene/` (orbit camera + floating program labels), `src/game/ui/Hud.tsx` (Night Shift overlay + Ledger modal), `src/game/report/parentReport.ts`.

---

## C. Recommended Shortlist for the Final (and What to Leave for After)

Assuming the P0 correctness & adaptivity fixes in `docs/plans/hackathon-final-plan.md` (attempt-based grading, fixing the 1-slot Hub bug, help-class penalty fix, misleading Blocks offer fix) land first, these **5 big changes** deliver the highest possible hackathon score and demo impact in ~7 days with **zero new 3D assets**:

### Build for the Final (Top 5)
1. **Dispatch Test / Multi-State Contract Harness + Expert Mastery Spec** *(Claude #7 + Idea #2)* — **Size: S–M**
   - *Why:* Live judge interaction ("Pick Open, Full, or Partial-8!"), proves code generality, and immediately solves the "adults are bored" weakness via the 8-space/3-load Mastery Spec + optional Fast-Track toggle on Onboarding.
2. **Voice-First Egyptian-Arabic HUB + Live 3D Tool-Calling + Collapsible AI Trace Inspector** *(Idea #6 + Claude #9a)* — **Size: S–M**
   - *Why:* Leverages existing backend tools (`router.py`, `focus_camera`, `highlight_code_line`, `hint_ladder.py`, `code_guard.py`). Highest ROI for **AI Methodology (20)** and **Best Arabic AI Solution**.
3. **Interactive "Real-World Twin" (2–3 Twins: Rooftop Water Tank, Smart Streetlight, + Python/JS Peek)** *(Idea #3)* — **Size: S–M**
   - *Why:* Turns "real-world impact" from a slide bullet into a 15-second live demo moment everyone in Cairo instantly relates to. Targets **Real-world Impact (15)** and **Best Social Impact**.
4. **AI Living Settler Work Orders (Validated Parametric Scenario Table + LLM Personalization)** *(Idea #5 + Claude #9b)* — **Size: M**
   - *Why:* Safe, deterministic neuro-symbolic procedural content that adapts to learner skill gaps. Targets **Best Generative AI Solution**, **Scalability (10)**, and **AI Methodology (20)**.
5. **The Blackout Night Finale (45-Second Hands-Off Shift + Living Camp Ledger)** *(Idea #7)* — **Size: M**
   - *Why:* Unforgettable closing 60 seconds of the live demo using existing day/night, floodlight, carts, and camera — directly linked to the evidence-backed Arabic Parent Report. Targets **Presentation (5)**, **UX (10)**, and **Committee Choice**.

*(Plus one tiny, essential hygiene win from Claude #1: stop `loadLesson` from overwriting a player's already-working machine code in the demoed chapters.)*

### Leave for After the Final
- **Full Ch1–2 Forensic Rewind rewrite** *(Idea #1)* — Amazing for the post-hackathon release, too risky to overhaul early-campaign dialogue and e2e tests 7 days before Cairo.
- **Full Ch5–6 Power-Grid & Radio-Orchestra campaign rebuild** *(Idea #4)* — Wait until Personalization Roadmap Phase 6 (`BuildingTerminal` Blockly/Guided parity) is complete across all buildings. Showcase a pre-wired Floodlight + Carts interaction in the Blackout Night save instead.
- **One-lane cart traffic collisions, warehouse sorting, security gates** *(from Claude #4)* — High pathfinding/asset risk, low hackathon ROI.
- **Full 11-chapter Mastery Spec economy & Blueprint decals** — Ship Mastery Spec on the Dispatch Test + Blackout Night for the final; roll out to all 11 chapters after.

---

## D. Risks & Concrete Mitigations

1. **Scope Explosion Eroding P0 Trust (Highest Risk):** If a judge triggers the 1-slot Hub crash or a dead-branch pass (`docs/reviews/round2/astra-round2.md`), no flashy AI feature will save Technical Excellence (20).
   - *Mitigation:* Hard gate — zero new big-feature merges until `hackathon-final-plan.md` Sections 1–2 (attempt identity, Hub slot fix, help classification) pass unit + Playwright regressions.
2. **Live Venue Noise & Flaky Wi-Fi Breaking Voice/LLM:** Hackathon halls in Cairo are loud and conference Wi-Fi drops constantly.
   - *Mitigation:* Voice input (Web Speech API) is always paired with 1-click sample Arabic/English prompt chips and a keyboard box; HUB falls back gracefully to local offline clues without hiding the editor (`hackathon-final-plan.md` §4.2); run a local `ai-server` fallback on the demo laptop.
3. **LLM Hallucination or Solution Leaks in Arabic:** Arabic prompts frequently trigger code-switching or cause weaker models to bypass English-tuned regex guards.
   - *Mitigation:* Pin language explicitly in `prompt.py`, keep 100% of mission/contract grading deterministic in `src/game/sim/world.ts`, and run the 48-case Arabic/English evaluation suite (`hackathon-final-plan.md` §4.5) before freeze — showing honest failure counts in the AI Trace / evidence slide.
4. **Dual-Audience UI Clutter ("Too Busy for Kids" vs. "Too Simple for Adults"):** Showing Mastery Specs, Python/JS Peeks, and AI Trace panels to an under-10 child will break UX (10).
   - *Mitigation:* Gate Mastery Specs and Python/JS Peeks behind the `programmer` / `18_plus` profile (or an explicit toggle), and hide the AI Trace Inspector behind a small developer/judge pill so the child's screen stays clean and calm.
5. **Demo Checkpoint Drift:** Updating simulation rules (`world.ts`) or `learningPath.ts` late in the week can silently invalidate pre-saved demo states (Kid-Blocks, Adult-Dispatch, Blackout Night).
   - *Mitigation:* Generate demo saves programmatically via a Playwright/unit seed script so they stay in lockstep with schema changes, and label them honestly as demo checkpoints during the pitch.
