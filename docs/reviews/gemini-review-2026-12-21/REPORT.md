# REBOOT — Independent Verification & Comprehensive Review (2026-12-21)

- **Reviewer:** Gemini (review sub-agent)
- **Branch:** `feat/hackathon-final` (HEAD `5b7c6d6`)
- **Target URL:** `http://localhost:5180/game.html`
- **Screenshots:** Stored in `docs/reviews/gemini-review-2026-12-21/` (`01-ch1-onboarding.png`, `02-ch1-goals-action-missing.png`, `03-ch8-radio-decoder.png`).
- **Scope:**
  - **Task 1:** Independent verification of `docs/reviews/review-2026-12-21.md` (F1–F43, S4, S5, design claims in Sections 1 & 2, and all untested items in Section 7).
  - **Task 2:** Comprehensive review of Ch 1–Ch 9 and Free Play across `under_10`/`first_time` (Cards/Blocks), `10_13`/`blocks` (Blocks), and `18_plus`/`programmer` (Code) profiles.

---

## 1. Summary Table (Top Problems by Severity)

| ID | Severity | Area | Summary | Confirmed in Play |
|---|---|---|---|---|
| **G3** *(+F31, F38)* | **Blocker** | Grading (`workOrderCatalog`) | Every `gradeScriptOrder` mandatory request (`pump-site` Ch 2, `two-carts` Ch 5, `site-list` Ch 6, `warehouse-full` Ch 7, `nadia-explore` Ch 9) passes comment-only scripts (`# ...` + `wait 1 seconds`). | Yes |
| **F1 / F8** | **Blocker** | Ch 4 Buildings | Kid Water Pump opens prefilled Code (`pump water`, one-click Run); comment-only code passes Hydro Farm and Warehouse. | Yes |
| **F12** | **Blocker** | Ch 4 Request | `farm-night-light` solves using a Floodlight 28.43 m from the Farm (contract says ≤ 24 m). | Yes |
| **F20 / F21** | **Blocker** | Ch 6 Lists | `Loop over a list of piles` keeps `go to scrap pile`; emptying the 8-unit main pile then crashes the fixed `go to pile` program before Ch 7 teaches `try`. | Yes |
| **F27** | **Blocker** | Ch 8 Radio | `decode-radio` and `nadia-dawn` instruct the player to press `⏭ 🌙` / `⏭ ☀️`, but `SkipTimeButton` is hidden without `?trace`. | Yes |
| **F28** | **Blocker** | Ch 9 Delegation | Rail-yard objective completes after exploring `depot` (destination never checked). | Yes |
| **F38 / S4** | **Blocker** | Ch 5–7 Requests | Kids (`under_10`/`first_time`) get CodeMirror text Code on `request-two-carts`, `request-site-list`, and `request-warehouse-full`; `two-carts` passes with 1 call. | Yes |
| **G2** | **Major** | HUD / All Chapters | Goals card never renders non-request `o.action` CTA buttons (`Gather / Deliver`, `Boot Hub`, `Edit Code`, `Open Report`), contradicting hints across Ch 1–Ch 9. | Yes |
| **G4** | **Major** | Ch 4 `night-lamp` | Ch 4 step 7 (`night-lamp`) auto-completes on the same tick as `workshop` because Ch 3's Floodlight already satisfies `lampHasNightRule`. | Yes |
| **G5 / G7 / G8** | **Major** | Adaptive Ladder | Kids drop out of Cards/Blocks into text Code on Ch 2 `request-pump-site` (`Edit as text`), Ch 5 `log-machine`/`log-building`, Cart-2 (`Terminal.tsx:325`), Ch 9 `request-nadia-explore`, and Free Play. | Yes |
| **F14 / F15 / F32 / S5** | **Major** | Ch 5 & Ch 9 Cards/Docs | Ch 5 jump skips Workshop lesson; Workshop/Delegation/Event ConceptCards show Cart-1 haul code; `order-when` opens `messages` Docs instead of `delegation`. | Yes |
| **F4 / F19 / F33 / F34 / G9** | **Major** | Shop / Library / Copy | Stale 11-chapter numbers (Ch 6/7/8/10/11) in Shop, People tab (`Panels.tsx:201`), and Library; Construction example hauls to `warehouse`; power numbers disagree across Shop vs `BuildingTerminal`. | Yes |
| **F7 / F11 / F17 / F22 / F23 / F29 / F36** | **Major** | Pacing / Helpers / Jumps | Ch 4 food drains to ~0; Ch 4/9 requests hijack HUD early; Blocks helpers write full/broken code; hardcoded fake site names; Free Play omits Garage and starts at 4/3 Beds & -24/d Food. | Yes |
| **G1 / G6 / G10 / F5 / F10 / F35 / F40–F42** | **Minor** | UI / Copy / Console | Broken quotes `?Skipping empty pile?` in Guided dropdown; offline `Ask HUB` says "inside the IDE"; Goals overlaps Shop; water chip `demand/produced`; offline WebSocket retry spam and `THREE.Clock` warning. | Yes (G1 code) |

---

## 2. Verification of Existing Review (`docs/reviews/review-2026-12-21.md`)

### 2.1 Findings F1–F43, S4, S5

| ID | Status | Evidence (Play / Code) | File:Line |
|---|---|---|---|
| **F1** | **CONFIRMED** | In Ch 4 (`under_10`/`first_time`), Water Pump opens a text Code editor prefilled with `# Water Pump control\npump water`; one Run click advances objective to `farm`. | `BuildingTerminal.tsx:487`, `world.ts:2430`, `missions.ts:182,543` |
| **F2** | **CONFIRMED** | Ch 4 jump starts with Water Pump `operational` (`progress: [100, 100]`), while `howTo` still says "Build a Water Pump from the Shop (B)...". | `session.ts:151-153`, `missions.ts:540` |
| **F3** | **CONFIRMED** | Ch 4 `brief.learn` says "Building Dependencies & Logistics (routing Cart-1 to supply building sites)" and `OBJECTIVE_SPECS` sets `cart1: true` on `water..workshop`. | `missions.ts:523-527`, `learningPath.ts:78-83` |
| **F4** | **CONFIRMED** | Camp Shop in Ch 4 shows Comm Tower "Unlocks in Chapter 10 (Radio Tower)", Garage "Find Mechanic Jules in Chapter 11", and `water` says "Chapter 5". | `Panels.tsx:90-98` |
| **F5** | **CONFIRMED** | Opening Shop (`sheet-wide`, `x=173..1107`) leaves Goals (`x=20..302`) overlapping the left 129 px of Shop. | `Hud.tsx` (Goals stays mounted when `panel === 'build'`) |
| **F6** | **CONFIRMED** | Ch 4 `solar` goal and hint say `+20 kW` (also `BuildingTerminal.tsx:107` says `+20 kW`), while Shop and `BUILDING_DEFS.solar` say `+25 kW`. | `missions.ts:608,614`, `BuildingTerminal.tsx:107`, `defs.ts:215-220` |
| **F7** | **CONFIRMED** | Ch 4 jump gives Hub 16 Food (`supplies`) while `onStart` adds 2 workers (5 settlers total), causing Food to drain toward 0 before Farm is built and programmed. | `session.ts:131-133`, `missions.ts:664` |
| **F8** | **CONFIRMED** | In Ch 4, pressing Run on Hydro Farm's comment-only default (`# Hydro Farm output routing...`) marks `farm` done and advances to `warehouse`. Confirmed same cheat passes `warehouse` with `# just a comment`. | `missions.ts:182-183,560,575`, `world.ts:2478` |
| **F9** | **CONFIRMED** | Kid (`under_10`/`first_time`) gets Code editor (`hasCards: false`) on Water Pump and Hydro Farm; Warehouse `docsPage` is `'messages'` and hints teach `send "low"`. | `BuildingTerminal.tsx:97,487` |
| **F10** | **CONFIRMED** | Water chip displays `Math.round(water.demand)/Math.round(water.produced) L` (e.g. `13/8 L` when short) with tooltip `"Water used / capacity"`. | `Hud.tsx:276-283` |
| **F11** | **CONFIRMED** | Code verified: `farm-night-light.eligible` only requires `lamp-night` solved + a Farm + no lit lamp ≤ 24 m, and `Hud.tsx` prefers active work order over current objective. | `workOrders.ts:464-477`, `Hud.tsx:701-710` |
| **F12** | **CONFIRMED** | In Ch 4 with Farm at (14, 30) and starting Floodlight at (-4, 8) (distance **28.43 m** > 24 m), grading the lamp rule returns `ok: true` and `isSolved('farm-night-light') === true` (`solved-preview`). | `workOrders.ts:479,735-740`, `session.ts:176-178` |
| **F13** | **PARTIAL** | Goals stays mounted when `terminalBuildingId` is open. At 1281×801, the right-docked Code terminal (`x=843..1267`) does not overlap Goals (`x=20..302`), but wide split-view/Cards terminals or narrower viewports do overlap Goals. | `Hud.tsx` (Goals not hidden on `terminalBuildingId`) |
| **F14** | **CONFIRMED** | Ch 5 jump starts on `fix-cart2` (Step 2 of 9) with Workshop already running `craft repair kit`, `kits: 1`, and `done_program-workshop` already set. | `session.ts:199-200`, `missions.ts:704-712` |
| **F15** | **CONFIRMED** | Workshop ConceptCard ("Input → Output") displays `Cart-1 · Your program` (`go to scrap pile...`); `building-code` only unlocks after `fix-cart2`, after the card appears. | `ConceptCard.tsx:27,460-467`, `missions.ts:727` |
| **F16** | **CONFIRMED** | Ch 5 jump immediately activates optional `workshop-materials` (`activeWO.id === 'workshop-materials'`). | `session.ts:199-200,282-287`, `Hud.tsx:701-710` |
| **F17** | **CONFIRMED** | On `func-define`, kid (`under_10`/`first_time`) gets Blocks with `Turn route into a function`, which generates the complete solution (`function bring_scrap(): ... bring_scrap()`). | `BlockWorkspace.tsx:159-177` |
| **F18** | **CONFIRMED** | `func-define` `howTo` is the "Why a function instead of a loop?..." paragraph; Goals card renders `Show on Map` instead of `Edit Code`. | `missions.ts:737`, `Hud.tsx:921-962` |
| **F19** | **CONFIRMED** | Library Functions entry footer says `Chapter 6 · Reusable Machines` (Parameters and Return also say Chapter 6). | `library.ts:319,336,354` |
| **F20** | **CONFIRMED** | Ch 6 `use-lists` (`10_13`/`blocks`): `Loop over a list of piles` wraps route into `for each pile in piles:` but keeps `go to scrap pile`; `howTo` prints full solution. | `BlockWorkspace.tsx:180-198`, `missions.ts:886-894` |
| **F21** | **CONFIRMED** | Ch 6 `onStart` clamps `scrap pile` to `amount: 8, regenPerDay: 0`; once emptied by the bad helper run, fixing to `go to pile` errors on the empty main pile. | `missions.ts:871-875` |
| **F22** | **CONFIRMED** | Hardcoded fake site names `solar 2 site` and `shelter 3 site` appear in Blocks (`blockProgram.ts:46-47`), Guided (`PilotEditor.tsx:161`), and Ch 6 `list-sites` hints (`missions.ts:919-920`). | `blockProgram.ts:46-47`, `PilotEditor.tsx:161`, `missions.ts:919-920` |
| **F23** | **CONFIRMED** | Ch 7 jump omits `roadside scrap` from Cart-1's list (`hasRoadside: false`); `Wrap in try / on error` produces empty `on error:` with syntax error; `howTo` pastes the full list line. | `session.ts:234-238`, `BlockWorkspace.tsx:201-218`, `missions.ts:974` |
| **F24** | **CONFIRMED** | Ch 7 jump only marks mandatory `priorOrders` solved, leaving optional `workshop-materials` eligible. | `session.ts:282-287` |
| **F25** | **CONFIRMED** | Ch 8 `build-comms` `howTo` says `26 Materials, 15 kW`, while Shop and `BUILDING_DEFS.comms` say `24` / `12 kW`. | `missions.ts:1020`, `defs.ts:273-275` |
| **F26** | **CONFIRMED** | Ch 8 jump starts with `activeWO === 'workshop-materials'`. | `session.ts:282-287` |
| **F27** | **CONFIRMED** | After building Comm Tower in Ch 8 (normal URL, no `?trace`), `hasSkipBtn: false`, while `decode-radio` says `"Press ⏭ 🌙 at the top"` and `nadia-dawn` says `"Press ⏭ ☀️ at the top"`. | `Hud.tsx:83-86`, `missions.ts:1030,1039` |
| **F28** | **CONFIRMED** | In Ch 9 (`18_plus`/`programmer`), running `nadia.explore("depot")` completes `order-explore` (which asked for `rail yard`) and advances to `order-bring`. | `missions.ts:1084`, `world.ts:3918` |
| **F29** | **CONFIRMED** | `nadia-explore.eligible` is only `scout_unlocked && !isSolved('nadia-explore')` so it can trigger at Ch 9 start; `order-explore` hint pastes `nadia.explore("rail yard")`. | `workOrderCatalog.ts:751`, `missions.ts:1086` |
| **F30** | **CONFIRMED** | Kid (`under_10`/`first_time`) opens Ch 9 Orders in Blocks mode during `order-explore`..`far-valley`; coder gets CodeMirror. | `learningPath.ts:122-126` |
| **F31** | **CONFIRMED** | On `nadia-explore`, `# nadia.explore("x")\n# when nadia returns:\nwait 1 seconds` returns `ok: true`, and `nadia.explore("depot")\nwhen nadia returns:\n    say nadia.found` returns `ok: true`. | `workOrderCatalog.ts:752-760`, `buildingEval.ts:477-509` |
| **F32** | **CONFIRMED** | `CONCEPT_PAGE` omits `order-explore`, so no Docs button or delegation diagram renders; `getPlayerSource` always reads Cart-1. | `ConceptCard.tsx:16-28,460-467` |
| **F33** | **CONFIRMED** | Library `source` strings still use 11-chapter numbering: Functions Ch 6, Lists Ch 7, Errors Ch 8, Messages Free Play, Delegation Ch 11. | `library.ts:319,336,354,372,389,407,425` |
| **F34** | **CONFIRMED** | Library `construction` example "Supply a construction site directly" uses `go to warehouse` / `drop all`. | `library.ts:230-234` |
| **F35** | **CONFIRMED** | Calling `openLibrary` leaves `ordersOpen: true`, so Library and Orders render simultaneously (`f35OrdersStillOpen: true`). | `actions.ts:74-81` |
| **F36** | **CONFIRMED** | Free Play jump (`Full Valley`) places 11 building types (`hub..comms`) but `hasGarage: false` (`bp-garage` unlocked only). | `session.ts:36,272-278` |
| **F37** | **CONFIRMED** | Free Play jump leaves optional work orders (`workshop-materials`) uncompleted and eligible to auto-offer. | `session.ts:282-287` |
| **F38** | **CONFIRMED** | On Ch 5 `request-two-carts`, kid (`under_10`/`first_time`) gets CodeMirror (`hasBlockly: false`); single call (`function haul(): ... haul()`) returns `ok: true`; comment-only also returns `ok: true`. | `learningPath.ts:129-133`, `Terminal.tsx:324-337`, `workOrderCatalog.ts:442-447` |
| **F39** | **CONFIRMED** | Adaptive ladder works on core Cart-1 lessons (`order`, `loop`, `variables`, `conditions`, `func-*`, `use-lists`, `catch-error`) and Ch 9 orders, but drops to Code on Ch 4 building lessons, Ch 5–7/9 requests, Ch 5 `log-machine`, Cart-2, and Free Play. | `learningPath.ts:68-133`, `Terminal.tsx:324-337`, `BuildingTerminal.tsx:487` |
| **F40** | **CONFIRMED** | Live console logged 5 `WebSocket connection to 'ws://127.0.0.1:8787/ws' failed:` errors within 32 s while offline. Game stayed playable. | `assistantBridge.ts` |
| **F41** | **CONFIRMED** | Live console logged `THREE.Clock: This module has been deprecated. Please use THREE.Timer instead.` on load. | Three.js render loop |
| **F42** | **CONFIRMED** | Long `howTo` paragraphs in Ch 4/5/6/7 Goals overflow/clip in the narrow 282 px Goals card. | `Hud.tsx` / HUD CSS |
| **F43** | **CONFIRMED** | Ch 2 jump starts cleanly on `stop` with `Hauler` in `malfunction` state; Ch 2 `order` gives kid Cards editor. | `session.ts:118-137`, `missions.ts:370` |
| **S4** | **CONFIRMED** | Verified in play on `under_10`/`first_time`: both Ch 6 `request-site-list` and Ch 7 `request-warehouse-full` open CodeMirror text editor (`hasBlockly: false, hasCodeMirror: true`), and both pass comment-only cheats (`ok: true`). | `learningPath.ts:129-133`, `Terminal.tsx:324-337`, `buildingEval.ts:477-509` |
| **S5** | **CONFIRMED** | Verified in play in Ch 9: `order-when` ConceptCard displays the **Messages** diagram (`send "full"` / `Comm Tower` / `when message`), shows `Cart-1 · Your program`, and `Open the Docs` opens `libraryEntry: "messages"`. | `ConceptCard.tsx:26,460-467` |

### 2.2 Design Claims (Sections 1 & 2)

- **Section 1 (Who sees what):** **CONFIRMED.** Verified `LADDER`, `CARDS_CONCEPTS`, `PROFILE_RULES`, `OBJECTIVE_SPECS`, `pilotTask`, and `ordersTask` in `learningPath.ts:17-133`, plus live playtesting across `under_10`/`first_time`, `10_13`/`blocks`, and `18_plus`/`programmer`. (We also found additional drops to Code not in Section 1: Ch 5 `log-machine`, Cart-2, Ch 9 `request-nadia-explore`, and Free Play — see G5, G7, G8.)
- **2.1 (Guided & Blocks one-button helpers):** **CONFIRMED.** `PilotEditor.tsx:139-196` and `BlockWorkspace.tsx:159-218` provide single-click solution buttons (`+ Turn route into a function`, `+ Give the function inputs`, `+ Add pick_dest()`, `+ Add piles list`, `Wrap in try / on error...`).
- **2.2 (Ch 5–7 requests outside ladder & regex-graded):** **CONFIRMED** and broadened to **Ch 2 `pump-site`** and **Ch 9 `nadia-explore`** (see G3).
- **2.3 (Night waits & hidden fast-forward):** **CONFIRMED.** `SkipTimeButton` is gated on `?trace` (`Hud.tsx:83-86`), while Ch 8 (`decode-radio`, `nadia-dawn`) and Ch 9 (`order-explore`) hints tell the player to fast-forward.
- **2.4 (Ch 8 breaks the coding arc):** **CONFIRMED in play.** Radio Decoder (`03-ch8-radio-decoder.png`) is identical for kids and programmers, uses reversed `1=Z..26=A` buttons that print both number and letter (`21=F`), has zero coding, and `CHAPTER_VISUALS['8']` links to `messages` (`ConceptCard.tsx:79-84`).
- **2.5 (Ch 5 overloaded & motivation inverted):** **CONFIRMED.** Ch 5 has 9 objectives spanning Workshop crafting, Cart-2 repair, functions, parameters, return values, Report, machine logs, building logs, and two-carts request; `brief.problem` claims Cart-1's route is copy-pasted even when it is not.
- **2.6 (Code rung forced step-by-step):** **CONFIRMED.** Programmers must satisfy each sequential sub-objective (`func-define` → `func-params` → `func-return`, `use-lists` → `grow-list` → `list-sites`) individually.
- **2.7 (Code continuity across chapters):** **CONFIRMED.** `applyLesson` (`missions.ts:127`) respects the player's own code (good!), but Chapter Select jumps leave mismatched starter scripts (e.g. Ch 7 omits `roadside scrap`).
- **2.8 (ConceptCards & Docs out of sync):** **CONFIRMED.** `CHAPTER_VISUALS['4']` uses `conditionals`, `CHAPTER_VISUALS['8']` uses `messages`, `CHAPTER_VISUALS['9']` uses `messages` diagram + `delegation` docs, `CONCEPT_PAGE['order-when'] = 'messages'`, and `getPlayerSource` always reads Cart-1.

### 2.3 Section 7 Untested Items (All Tested in Play)

- **Ch 4 Shelter, Solar, Workshop:** All 3 complete cleanly when built (`afterShelter: "solar"`, `afterSolar: "workshop"`, `afterWorkshop: "request-farm-night-light"`). However, completing `workshop` **instantly auto-completes `night-lamp`** (new finding **G4**).
- **Ch 5 `func-params`, `func-return`, `open-report`, `log-machine`, `log-building`:**
  - `func-params` and `func-return` **are solvable in Blocks** for `under_10`/`first_time` (`define` accepts `source, dest`, and `set dest to answer of pick_dest` + `return` blocks exist in the tray).
  - `log-machine` and `log-building` **drop kids into CodeMirror** (new finding **G7**).
- **Ch 6 `grow-list` & `list-sites`:** Both advance cleanly when their flags/conditions are met, but `grow-list` `howTo` dumps the literal answer (`set piles to ["scrap pile", "east scrap pile", "north scrap pile"]`), `grow-list` uses raw regex on source (`missions.ts:901-904`), and `list-sites` hints still cite fake `"solar 2 site"` / `"shelter 3 site"`.
- **Ch 6/7 request editors for kids (S4):** **CONFIRMED in play** — both `request-site-list` and `request-warehouse-full` open CodeMirror for `under_10`/`first_time`.
- **Ch 8 Radio Decode UI:** **Tested all 3 stages in play** (`03-ch8-radio-decoder.png`). Stage 1 (`21 · 12 · 12 · 23` → `FOOD` with `1=Z..26=A` buttons), Stage 2 (`VFRXW` shift 3 → `SCOUT`), and Stage 3 (`FOOD · SCOUT` → `Guide Survivor to Camp`) work without errors, but are identical for all profiles and involve no programming.
- **Ch 9 `order-bring`, `order-when`, `find-mechanic`, `build-truck` (Garage + Scout Truck), `far-valley`:** All work in simulation (`afterBringObj: "order-when"`, `afterWhenObj: "find-mechanic"`, `afterMechObj: "build-truck"`, `truckBuilt: { ok: true }`, `afterTruckObj: "far-valley"`).
- **Ch 9 `order-when` ConceptCard (S5):** **CONFIRMED in play** — shows Messages diagram + Cart-1 code and opens `messages` Docs.

---

## 3. New Findings (G1…)

### G1 — Broken Unicode quotes (`?Skipping empty pile?`) in Guided error-handling dropdown
- **Severity:** Minor
- **Confirmed in play:** code-only (verified in `PilotEditor.tsx`)
- **What happens:** In Guided mode for Chapter 7 (`catch-error`), the `Wrap in try / on error...` dropdown option renders `On error, say ?Skipping empty pile?` with literal question marks instead of quotes.
- **Steps:** Reach Ch 7 `catch-error` on a Guided-rung profile and open the `Wrap in try / on error...` select.
- **Expected:** `On error, say "Skipping empty pile"`.
- **Actual:** `On error, say ?Skipping empty pile?`.
- **Evidence:** `src/game/ui/PilotEditor.tsx:183`.
- **Cause:** Corrupted smart-quote characters in JSX text (`PilotEditor.tsx:183`).
- **Suggested fix:** Replace `?Skipping empty pile?` with `&quot;Skipping empty pile&quot;`.

### G2 — Goals card never renders non-request objective action buttons (breaks hints across Ch 1–Ch 9)
- **Severity:** Major
- **Confirmed in play:** yes (Ch 1, Ch 2, Ch 4, Ch 5; screenshot `02-ch1-goals-action-missing.png`)
- **What happens:** Every non-request objective defines an `action` (`Gather / Deliver`, `Boot Hub`, `Start Generator`, `Open program`, `Edit Code`, `Open Report`, `Build`, etc.), and hints explicitly tell the player to click that button (e.g. Ch 1 `gather-hub` hint 2: *"Or press the button on this card to walk there automatically."*; `boot-hub`: *"Press 'Boot Hub'..."*). However, the Goals card only renders `Show on Map` (or nothing when `o.target` is omitted, such as Ch 5 `open-report`).
- **Steps:** Start New Game (Ch 1) and inspect the Goals card for `gather-hub` and its hints.
- **Expected:** Goals card renders the objective's `action.label` CTA button alongside Show on Map, matching the hints.
- **Actual:** Only `Show on Map` is rendered for all non-request objectives.
- **Evidence:** `02-ch1-goals-action-missing.png`; `src/game/ui/Hud.tsx:921-962` ignores `o.action` for non-`request-*` objectives.
- **Cause:** `Hud.tsx:921-962` branches on `isRequest` and falls back to `Show on Map` without wiring `o.action`.
- **Suggested fix:** Render `o.action` as the primary CTA button on the current objective card (or remove hint references to missing buttons).

### G3 — Comment-only cheating passes `pump-site` (Ch 2) and all `gradeScriptOrder` work orders
- **Severity:** Blocker
- **Confirmed in play:** yes (Ch 2 `pump-site`, Ch 5 `two-carts`, Ch 6 `site-list`, Ch 7 `warehouse-full`, Ch 9 `nadia-explore`)
- **What happens:** Submitting comment-only lines plus `wait 1 seconds` passes every `gradeScriptOrder` mandatory request:
  - Ch 2 `pump-site`: `# pick up materials\n# go to water pump site\n# drop all\nwait 1 seconds` → `ok: true`
  - Ch 5 `two-carts`: `# function haul():\n# haul()\n# haul()\nwait 1 seconds` → `ok: true`
  - Ch 6 `site-list`: `# set sites to ["a", "b"]\n# for each site in sites:\nwait 1 seconds` → `ok: true`
  - Ch 7 `warehouse-full`: `# try:\n# on error:\n# go to hub\nwait 1 seconds` → `ok: true`
  - Ch 9 `nadia-explore`: `# nadia.explore("x")\n# when nadia returns:\nwait 1 seconds` → `ok: true`
- **Steps:** Grade any `gradeScriptOrder` template with commented-out keywords plus `wait 1 seconds`.
- **Expected:** Comments are ignored; grading verifies parsed AST statements and actual simulation execution.
- **Actual:** All five mandatory requests return `ok: true, failedIds: []`.
- **Evidence:** Live `preview_evaluate` grade checks across Ch 2, 5, 6, 7, and 9.
- **Cause:** `gradeScriptOrder` (`src/game/sim/buildingEval.ts:477-509`) runs regex checks on raw `source` without stripping `#` comments or inspecting `parsed.program`.
- **Suggested fix:** Strip comments and inspect the parsed AST in `gradeScriptOrder`, and require simulation outcomes for mandatory requests.

### G4 — Ch 4 `night-lamp` objective instantly auto-completes from Ch 3's Floodlight
- **Severity:** Major
- **Confirmed in play:** yes (Ch 4)
- **What happens:** As soon as Ch 4 `workshop` finishes, step 7 (`night-lamp`: *"build a Floodlight and program it with if is_night:"*) immediately marks `done: true` and skips straight to `request-farm-night-light`. Because Ch 3's `lamp-night` (and `jumpToChapter('4')`) already leaves an operational Floodlight with `if is_night:` in camp, the player never builds or programs a Floodlight for `night-lamp`.
- **Steps:** In Ch 4, complete `workshop` (having completed Ch 3 or jumped to Ch 4). Check `objectives`.
- **Expected:** Either `night-lamp` requires a Floodlight within 24 m of the Hydro Farm (or a second lamp), or this redundant step is removed.
- **Actual:** `night-lamp` completes on the same tick as `workshop` (`afterWorkshop: "request-farm-night-light"`, `nightLampDone: true`).
- **Evidence:** Live Ch 4 playtest; `src/game/content/missions.ts:629-630`.
- **Cause:** `missions.ts:629-630` checks `w.buildings.some((b) => b.type === 'lamp' && b.state === 'operational' && w.lampHasNightRule(b))` without checking proximity to the Farm or lamp count ≥ 2.
- **Suggested fix:** Require a night-rule Floodlight within 24 m of the Hydro Farm, or merge `night-lamp` into `request-farm-night-light`.

### G5 — Ch 2 `request-pump-site` exposes `Edit as text` tab to young kids before text code is unlocked
- **Severity:** Major
- **Confirmed in play:** yes (Ch 2, `under_10`/`first_time`)
- **What happens:** On Ch 2 `order`, `under_10`/`first_time` sees only `Cards`. When `request-pump-site` starts, Cart-1's terminal shows both `Cards` and `Edit as text` tabs — even though `under_10`/`first_time` has a Blocks soft ceiling and `text_editing` is not unlocked until Ch 3.
- **Steps:** Ch 2 on `under_10`/`first_time`. Complete `order`. Open Cart-1 during `request-pump-site`.
- **Expected:** Only `Cards` is shown on Ch 2's sequence request.
- **Actual:** Both `Cards` and `Edit as text` tabs appear.
- **Evidence:** Live Ch 2 playtest terminal text: `Cards\nEdit as text\nAsk HUB`.
- **Cause:** `pilotTask` returns `null` for `request-pump-site` (`learningPath.ts:129-133`), dropping into legacy `showCardsTab` mode in `Terminal.tsx`.
- **Suggested fix:** Register `request-pump-site` in `OBJECTIVE_SPECS` so it stays on the adaptive ladder.

### G6 — Ch 1 stale copy (Chapter Select & Generator hint)
- **Severity:** Minor
- **Confirmed in play:** yes (Ch 1)
- **What happens:** (a) Chapter Select (`session.ts:21`) describes Ch 1 as `"Hub Binary + Generator Logic Gates + Mara intro request"`, but Ch 1 has no Mara intro request (`missions.ts:282-343`). (b) Ch 1 `start-gen` hint (`missions.ts:325`) says *"follow the 2 glowing switches"*, even though the Generator minigame is a 2-stage Logic Gates chip-slot puzzle (`AND`/`OR`), not switches. (c) `gather-hub` `howTo` says `Right-click` while Hint 1 says `Click`.
- **Steps:** Read Chapter Select Ch 1 description, Ch 1 `gather-hub` / `start-gen` hints, and open Generator minigame.
- **Expected:** Descriptions and hints match actual Ch 1 gameplay.
- **Actual:** Stale preset and hint text.
- **Evidence:** `src/game/session.ts:21`, `src/game/content/missions.ts:290,295,325`.
- **Cause:** Copy was not updated after Ch 1 revisions.
- **Suggested fix:** Remove "Mara intro request" from `session.ts:21`, rewrite `start-gen` hint to mention installing logic gate chips, and align left/right-click wording.

### G7 — Ch 5 `log-machine` (and `log-building`) drop young kids into CodeMirror Code mode
- **Severity:** Major
- **Confirmed in play:** yes (Ch 5, `under_10`/`first_time`)
- **What happens:** After completing `func-define`, `func-params`, and `func-return` in Blocks, reaching Ch 5 step 7 (`log-machine`) drops an `under_10`/`first_time` kid into a text CodeMirror editor (`hasBlockly: false, hasCodeMirror: true`), even though Blocks already has a `say` block. `log-building` (Workshop) also opens text Code mode.
- **Steps:** Ch 5 on `under_10`/`first_time`. Advance to `log-machine`. Open Cart-1.
- **Expected:** Kid stays in Blocks to add a `say` block.
- **Actual:** Full CodeMirror text editor.
- **Evidence:** Live Ch 5 playtest: `{ objLogMachine: "log-machine", hasBlockly: false, hasCodeMirror: true }`.
- **Cause:** `log-machine` is missing from `OBJECTIVE_SPECS` (`learningPath.ts:86-88`), so `pilotTask` returns `null`.
- **Suggested fix:** Add `log-machine` to `OBJECTIVE_SPECS` (`concept: 'function', cart1: true`) and provide a kid composer for building log lessons.

### G8 — Cart-2, Ch 9 `request-nadia-explore`, and Free Play always drop young kids into CodeMirror
- **Severity:** Major
- **Confirmed in play:** yes (Ch 9 `request-nadia-explore` & Free Play on `under_10`/`first_time`; Cart-2 code-verified)
- **What happens:** (a) In Ch 9 after `far-valley` completes (during `request-nadia-explore` / post-campaign), Orders for Nadia switches an `under_10`/`first_time` kid from Blocks to CodeMirror (`kidReqNadiaHasBlockly: false, kidReqNadiaHasCodeMirror: true`). (b) In Free Play, Cart-1 opens CodeMirror (`freePlayKidCartHasBlockly: false, freePlayKidCartHasCodeMirror: true`) for `under_10`/`first_time`. (c) `Terminal.tsx:325` hardcodes `machine?.name === 'Cart-1'`, so **Cart-2** never uses the adaptive ladder for kids in any chapter.
- **Steps:** Switch to `under_10`/`first_time`, open Orders after `far-valley` or open Cart-1 in Free Play (or Cart-2 in Ch 5).
- **Expected:** Learner keeps their rung's editor (Blocks) on Cart-2, Ch 9's final request, and Free Play.
- **Actual:** Full CodeMirror text editor.
- **Evidence:** Live Ch 9 & Free Play checks; `src/game/ui/Terminal.tsx:325`, `src/game/learningPath.ts:122-133`.
- **Cause:** Adaptive editor lookup is restricted to `Cart-1` and active campaign IDs in `OBJECTIVE_SPECS`.
- **Suggested fix:** Allow any player-programmable cart (`Cart-1`, `Cart-2`) and Free Play / `request-nadia-explore` to use the learner's current ladder rung.

### G9 — Additional stale chapter number (`Chapter 10` in Shop People tab) & BuildingTerminal power mismatches
- **Severity:** Major
- **Confirmed in play:** yes (Shop & code audit)
- **What happens:** Beyond F4 and F6, four more stale references remain:
  - `Panels.tsx:201` (Shop → People → Scout): `'Unlock: Decode Night Radio in Chapter 10'` (should be Chapter 8).
  - `BuildingTerminal.tsx:60` (Hydro Farm): `Input: Powered Water Pump + 15 kW + Farmer` (Shop/`defs.ts` = `8 kW`).
  - `BuildingTerminal.tsx:85` (Water Pump): `Input: 10 kW Power` (Shop/`defs.ts` = `8 kW`).
  - `BuildingTerminal.tsx:107` (Solar Array): `Produces +20 kW` (Shop/`defs.ts` = `+25 kW`).
- **Steps:** Open Shop → People tab (Scout) and open BuildingTerminal for Farm, Water Pump, and Solar Array.
- **Expected:** All chapter numbers match the 9-chapter campaign; all kW values read from `BUILDING_DEFS`.
- **Actual:** Outdated hardcoded chapter/power numbers.
- **Evidence:** `src/game/ui/Panels.tsx:201`, `src/game/ui/BuildingTerminal.tsx:60,85,107`.
- **Cause:** Hardcoded strings instead of reading from `BUILDING_DEFS` and a single chapter registry.
- **Suggested fix:** Derive kW numbers from `BUILDING_DEFS` and update `Panels.tsx:201` to Chapter 8.

### G10 — Free Play starts overcrowded (4/3 Beds, -24/d Food) & offline `Ask HUB` uses developer wording ("inside the IDE")
- **Severity:** Minor
- **Confirmed in play:** yes (Free Play Report & Terminal Ask HUB)
- **What happens:** (a) Jumping to Free Play (`Full Valley`) starts with **4 settlers and only 3 Beds (`4/3 Beds`)** and **Food `-24/d`** in Camp Report (`Day 1`), immediately showing 5 buildings needing attention. (b) Clicking `Ask HUB` inside the code terminal while the AI server is offline displays: *"Start the local AI server to chat with HUB directly inside the IDE."* — developer-facing phrasing that breaks immersion during an offline hackathon demo.
- **Steps:** Jump to Free Play → open Report (I). Open Cart-1 → click `Ask HUB` with AI server offline.
- **Expected:** Free Play starts with a balanced camp (enough beds and positive food); offline HUB copy is in-world and player-friendly.
- **Actual:** `4/3 Beds · Food -24/d`; message says `"inside the IDE"`.
- **Evidence:** Live Free Play Report snippet (`3/5 Jobs · 4/3 Beds · Food -24/d`) and Ask HUB panel text.
- **Cause:** `session.ts` Free Play preset places only 1 Shelter for 4 settlers; offline fallback copy in assistant panel.
- **Suggested fix:** Add a second Shelter (or enough farm output) to the Free Play preset, and change `"inside the IDE"` to `"in camp"` or `"in the terminal"`.

---

## 4. What Works Well

- **Ch 1 Minigames (Binary Signal Encoder & Logic Gates Circuit):** Both minigames are interactive, clear, visual, and genuinely teach 4-bit binary addition and AND/OR logic gates without text syntax barriers.
- **Ch 2–Ch 3 Adaptive Core Progression (Cards → Blocks):** On `under_10`/`first_time`, Ch 2 `order` cleanly opens Cards with live world-populated place dropdowns, Ch 3 `loop` uses Repeat Times without a one-button giveaway, and Ch 3 `variables` smoothly transitions to Blocks.
- **Ch 5 `func-params` & `func-return` in Blockly:** Parameters (`define haul(source, dest)`) and return values (`set dest to answer of pick_dest`, `return`) are genuinely implemented as real Blockly blocks rather than forcing kids into text.
- **Never Overwriting Player Code:** `applyLesson` (`missions.ts:127`) checks `!prev.isTemplate && prev.source.trim().length > 0` before inserting template code, honoring the team rule.
- **Ch 9 Delegation Concept & Simulation:** `nadia.explore`, `nadia.bring`, `when nadia returns:`, `find-mechanic`, Garage, and Scout Truck all work cleanly in the simulation and teach async delegation in a memorable way.
- **Offline Resilience & English UI:** With the AI server offline, the game stays 100% playable, HUD cleanly displays `HUB Offline`, and zero Arabic strings leaked into the live UI across all tested chapters.
- **Camp Report (I) & Logs (K):** Clean overview of buildings, IN→OUT economy, people, and fleet.

---

## 5. Coverage

- **Tested in live play (`http://localhost:5180/game.html`):**
  - **Profiles:** `under_10`/`first_time` (Cards/Blocks), `10_13`/`blocks` (Blocks), `14_17`/`blocks`, `18_plus`/`programmer` (Code).
  - **Chapters:** Ch 1 (onboarding, Hub Binary, Generator Logic Gates), Ch 2 (`stop`, `repair`, `order`, `request-pump-site`), Ch 3 (`loop`, `variables`, `conditions`), Ch 4 (`water`, `farm`, `warehouse`, `shelter`, `solar`, `workshop`, `night-lamp`, `request-farm-night-light`, Shop), Ch 5 (`program-workshop`, ConceptCard, `fix-cart2`, `func-define`, `func-params`, `func-return`, `open-report`, `log-machine`, `request-two-carts`), Ch 6 (`use-lists`, `grow-list`, `list-sites`, `request-site-list`), Ch 7 (`catch-error`, `request-warehouse-full`), Ch 8 (`build-comms`, `decode-radio` all 3 stages), Ch 9 (`order-explore`, `order-bring`, `order-when` + ConceptCard + Docs, `find-mechanic`, `build-truck`, `far-valley`, `request-nadia-explore`, Library + Orders overlap), Free Play (buildings, Report, Cart-1 editor, offline Ask HUB).
- **Verified code-only / not manually dragged:**
  - Blockly drag-and-drop ergonomics (manual pointer dragging of blocks in SVG canvas) was not tested by a human hand; Blocks toolbox contents, helper buttons, and generated source were verified in play.
  - `PilotEditor.tsx` Guided dropdown (`G1`) was verified from source (`PilotEditor.tsx:183`) because the `14_17`/`blocks` profile steps down one rung to Preview on the first uncompleted `error` objective.
  - Long real-time day/night waits (15 real minutes) were bypassed via `world.setClockTo(22)` to test Ch 8's Radio Decoder UI.
