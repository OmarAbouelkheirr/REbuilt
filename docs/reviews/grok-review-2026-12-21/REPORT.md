# REBOOT Review — 2026-12-21 (Grok)

**Branch:** feat/hackathon-final  
**Scope:** Chapters 4–9 + Free Play (each editor level), Docs/Library, UI & general. Chapters 1–3 sanity only.  
**Status:** Complete for the 2-hour box. Findings below were appended as they were confirmed.  
**Game URL:** http://localhost:5180/game.html  
**Report folder:** `docs/reviews/grok-review-2026-12-21/`

---

## Summary

Review played Ch 4–9 and Free Play on http://localhost:5180/game.html with kid / blocks / code profiles where noted. HUB offline is expected. Full report path: `docs/reviews/grok-review-2026-12-21/REPORT.md`.

| Severity | Area | Problem |
| --- | --- | --- |
| Blocker | Ch4 | Kid Water Pump lesson is a prefilled Code editor; one Run click finishes it (F1). |
| Blocker | Ch4 | Comment-only Hydro Farm code completes the farm objective (F8). |
| Blocker | Ch4 | Farm night-light request solves with a Floodlight 28.6 m from the Farm (F12). |
| Blocker | Ch6 | “Loop over a list of piles” keeps `go to scrap pile`, so the east pile is never visited (F20). |
| Blocker | Ch6 | After that helper run, the correct list program crashes: main pile empty (F21). |
| Blocker | Ch8 | Fast-forward button is hidden unless `?trace`, but the hint says to press it (F27). |
| Blocker | Ch9 | Rail-yard objective completes after exploring the depot (F28). |
| Blocker | Ch9 | Nadia request grades comments and accepts the wrong place (F31). |
| Blocker | Ch5 | Kid two-carts request is Code-only; one function call still passes (F38). |
| Major | Shop | Lock text still says Chapter 10 / 11 (F4). |
| Major | Ch4 | Food hits 0 while building the Hydro Farm (F7). |
| Major | Ch4 | Kid building lessons open Code, not Cards (F9). |
| Major | Ch4 | Farm-light request hijacks the HUD during the Warehouse step (F11). |
| Major | Ch5 | Jump auto-completes the Workshop order (F14). |
| Major | Docs | Workshop/Delegation ConceptCards show Cart-1 code; Docs miss the right page (F15, F32). |
| Major | Ch5 | One-click “Turn route into a function” writes the full answer (F17). |
| Major | Docs | Library Found lines still say Chapter 6/7/8/11 (F19, F33). |
| Major | Ch6 | Blocks dropdown lists fake site names `solar 2 site` / `shelter 3 site` (F22). |
| Major | Ch7 | Jump omits roadside scrap; wrap leaves empty `on error` (F23). |
| Major | Ch9 | Start request card is the final far-valley ticket (F29). |
| Major | Docs | Construction example hauls to the Warehouse (F34). |
| Major | Free Play | Garage is not placed despite “Full Valley” (F36). |
| Minor | UI | Goals overlap Shop/editors; water chip 13/8 L; several howTo number mismatches (F5, F10, F13, F25). |

**Coverage notes:** Ch 4 shelter/solar/workshop placement was not finished after hunger slowed building. Ch 5 parameters/return/logs were not fully played. Ch 6 `grow-list` / `list-sites` were not finished after the lists soft-lock. Ch 8 radio decode UI was not reached (night wait + hidden skip). Ch 9 later orders (bring / when / garage / truck) were not fully played. Kid Blockly drag was not completed in automation; Blocks tray for Nadia was confirmed.

---

## Ch4

### F1 — Kid profile gets a prefilled Code editor for Water Pump (one-button)

- **Severity:** Blocker
- **Confirmed in play:** yes
- **What happens:** Chapter 4 starts with the Water Pump already operational. The kid profile (`under_10` + `first_time`) opens Building Code and sees a text Code editor whose default source is already `# Water Pump control` / `pump water`. Pressing ▶ Run completes the objective. No Cards/Blocks, and the player does not write anything.
- **Steps:** Title → Chapter select → Ch 4. Set profile `under_10` / `first_time`. Click **Program Water Pump →**. Press ▶ Run.
- **Expected:** Kid sees the Cards (or equivalent) editor for this level; the task is not solved by one button; the player writes the pump command.
- **Actual:** Code editor, prefilled valid program, one Run click finishes step 1.
- **Evidence:** `04-ch4-water-run-kid.png` (Code editor, `pump water` already present, “Code active.”, goal advanced to Hydro Farm).
- **Cause:** `jumpToChapter` already places the Water Pump (`src/game/session.ts` ~151–153). `defaultBuildingCode` returns `pump water` (`src/game/sim/world.ts` 2430–2431). Building Cards only appear when a work order is active (`src/game/ui/BuildingTerminal.tsx` 487: `canUseCards = Boolean(orderTpl && orderTpl.blocks.length > 0 && difficulty !== 'coder')`). Ch 4 water has no work order, so kids get Code. Objective `done` is any non-empty `codeSource` (`src/game/content/missions.ts` 182–183, 543).
- **Suggested fix:** Give building lessons a kid/blocks composer (or snippet cards that still require choosing the command), start the editor empty or with comments only, and grade that the program actually uses a pump/craft command.

### F2 — Chapter 4 jump skips “build Water Pump”; howTo still says to build it

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** After Chapter select → Ch 4, the request card already ticks “Place Water Pump” and “Finish building Water Pump”. The goal howTo still says “Build a Water Pump from the Shop (B)…”. Progress shows 100% while the step is incomplete.
- **Steps:** Chapter select → Ch 4. Read the Ruth request card and the Goals panel.
- **Expected:** Either the pump is not pre-built, or the text says the pump is already up and only needs programming.
- **Actual:** Pump exists; copy still tells the player to build it.
- **Evidence:** Chapter 4 start snapshot (request checklist with two ✓ and “Program Water Pump →”); `03`/`04` screenshots.
- **Cause:** `src/game/session.ts` 151–153 adds an operational Water Pump for Ch 3+; `src/game/content/missions.ts` 540 howTo still starts with “Build a Water Pump…”.
- **Suggested fix:** Align jump setup with Ch 4’s first objective, or change howTo when the pump already exists.

### F3 — Chapter 4 brief teaches Cart-1 routing; objectives are building programs

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Goals header says `Learn: Building Dependencies & Logistics (routing Cart-1 to supply building sites).` The eight steps are build/program Water Pump, Farm, Warehouse, Shelter, Solar, Workshop, Floodlight, then farm night light. Cart-1 is never required.
- **Steps:** Open Ch 4 and read the Goals header vs the objective list.
- **Expected:** Learn line matches what the player actually does.
- **Actual:** Brief describes Cart-1 site supply; play is building code + placement.
- **Evidence:** Goals panel on `04-ch4-water-run-kid.png`.
- **Cause:** `src/game/content/missions.ts` 523–527 `brief.learn`. `OBJECTIVE_SPECS` also marks water/farm/warehouse/shelter/solar/workshop as Cart-1 sequence tasks (`src/game/learningPath.ts` 78–83) even though those objectives are not programmed on Cart-1.
- **Suggested fix:** Rewrite the Ch 4 brief to building dependencies and building code; stop tagging those objectives as Cart-1 pilot tasks.

### F4 — Shop still uses old chapter numbers (10 / 11)

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** Camp Shop lock text says Comm Tower “Unlocks in Chapter 10 (Radio Tower)” and Garage “Find Mechanic Jules in Chapter 11”. The campaign is 9 chapters: Radio is Chapter 8, Outer Valley / Garage is Chapter 9.
- **Steps:** Ch 4 → Shop (B). Read locked Comm Tower and Garage cards (flip with i if needed).
- **Expected:** Lock hints name Chapter 8 and Chapter 9.
- **Actual:** Chapter 10 and Chapter 11.
- **Evidence:** Shop accessibility snapshot on Ch 4; `05-ch4-shop.png`.
- **Cause:** `UNLOCK_HINT` in `src/game/ui/Panels.tsx` 90–98 (`comms: 'Unlocks in Chapter 10 (Radio Tower)'`, `garage: 'Find Mechanic Jules in Chapter 11'`). Also `water: 'Unlocks in Chapter 5'` while Water Pump unlocks in Chapter 2/4.
- **Suggested fix:** Rewrite those lock strings to the current 9-chapter numbering.

### F5 — Goals panel covers the Shop

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** With Goals expanded, opening Shop leaves the Goals card sitting on top of the left shop column. Hydro Farm howTo text is clipped.
- **Steps:** Ch 4, keep Goals open, press Shop (B).
- **Expected:** Shop is fully readable; Goals step aside or sit behind the modal.
- **Actual:** Goals overlay covers shop cards and clips objective text.
- **Evidence:** `05-ch4-shop.png`.
- **Cause:** Goals HUD (`src/game/ui/Hud.tsx`) stays mounted while `panel === 'build'`; shop modal does not hide or shift the goals card.
- **Suggested fix:** Hide or collapse Goals while Shop/Library/Report dialogs are open.

### F6 — Solar Array power number disagrees (+20 vs +25 kW)

- **Severity:** Minor
- **Confirmed in play:** yes (shop card + Ch 4 goal text)
- **What happens:** Ch 4 objective says “build a Solar Array (+20 kW)”. Shop and `BUILDING_DEFS.solar` say +25 kW.
- **Steps:** Read Ch 4 solar objective, then open Shop and inspect Solar Array.
- **Expected:** One power number everywhere.
- **Actual:** Goal +20 kW; shop/defs +25 kW.
- **Evidence:** Goals list on Ch 4; `src/game/sim/defs.ts` 215–220 `powerKw: -25`.
- **Cause:** `src/game/content/missions.ts` 608 still says +20 kW.
- **Suggested fix:** Change the Ch 4 solar objective text to +25 kW.

### F7 — Food hits ~0 while building the Hydro Farm

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** Jump to Ch 4 starts with 16 Food (~0.5d). After placing and finishing the Hydro Farm (speed 3, a few in-game hours), Food is **1** with **0.0d** left. The farm still needs programming before it grows food. Hungry settlers slow down.
- **Steps:** Chapter select → Ch 4. Build Hydro Farm from Shop. Wait until it completes. Read the Food chip.
- **Expected:** Enough starting Food (or emergency cache) to finish the farm lesson without starving.
- **Actual:** Food nearly empty before the farm is programmed.
- **Evidence:** `07-ch4-farm-built.png` (Food 1, ▲0.0d).
- **Cause:** `jumpToChapter` gives the Hub 16 supplies (`src/game/session.ts` 131–133). Ch 4 `onStart` adds two workers (`missions.ts` 664). Farm objective does not complete until programmed (`missions.ts` 560), so production stays off while food drains.
- **Suggested fix:** Raise Ch 4 jump/start food, or let an unprogrammed farm still produce a little, or pause hunger during the farm lesson.

### F8 — Comment-only Hydro Farm code completes the farm objective

- **Severity:** Blocker
- **Confirmed in play:** yes
- **What happens:** Kid opens Hydro Farm Program. Default source is only comments (`# Hydro Farm output routing` / `# TODO: grow food...`). Pressing ▶ Run sets `codeSource` to those comments, marks the farm Programmed, and advances to the Warehouse step. Food stays 0; settlers stay Hungry. The howTo asked for `"route output to hub"` or `"grow food"`.
- **Steps:** Ch 4, kid profile. Build Hydro Farm. Program Hydro Farm. Do not type anything. Press ▶ Run.
- **Expected:** Objective stays open until the program actually grows or routes food. Comment-only / empty programs rejected.
- **Actual:** Step completes. Farm label becomes Programmed. Camp still Hungry.
- **Evidence:** `08-ch4-farm-editor-kid.png` (comments only, Ready to run); `09-ch4-farm-comments-run.png` (farm step checked, Warehouse now current, Food 0 Hungry, editor still comments, “Code active.”).
- **Cause:** `programmed()` is `Boolean(b.codeSource?.trim())` (`src/game/content/missions.ts` 182–183). Farm `done` uses that (`missions.ts` 560). `runBuildingCode` stores any syntactically valid source, including comments (`src/game/sim/world.ts` 2478–2479).
- **Suggested fix:** Require a real farm command (`grow food` / `route output to …`) before the objective completes; treat comment-only programs as not programmed.

### F9 — Kid building lessons open the Code editor

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** On the kid profile, Water Pump and Hydro Farm terminals show a text Code editor (line numbers, comments, ▶ Run). No Cards or Blocks. Warehouse default is also comment/TODO text aimed at `send "low"`, a later messages concept.
- **Steps:** Kid profile, Ch 4, Program Water Pump / Hydro Farm.
- **Expected:** Learner sees the editor for their ladder rung; kid tasks are not a text IDE.
- **Actual:** Full Code editor.
- **Evidence:** `04-ch4-water-run-kid.png`, `08-ch4-farm-editor-kid.png`.
- **Cause:** `BuildingTerminal` Cards require an active work order (`BuildingTerminal.tsx` 487). Lesson objectives have no work order. Warehouse lesson `docsPage` is `'messages'` (`BuildingTerminal.tsx` 97) and default code mentions `send "low"` (`world.ts` 2433–2434) during Ch 4.
- **Suggested fix:** Give Ch 4 building lessons a Cards/Blocks composer with the commands those lessons need; point Warehouse docs at building-code, not messages.

### F10 — Water chip shows demand/produced as “used / capacity”

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** After the farm is built, the water chip reads **13/8 L** with 62% pressure. 13 is demand, 8 is produced. The accessible name says “Water used / capacity”.
- **Steps:** Ch 4, finish Hydro Farm, read the water chip.
- **Expected:** Used vs capacity, or demand vs supply, labeled correctly.
- **Actual:** 13/8 L looks like overflow; label says capacity.
- **Evidence:** `08-ch4-farm-editor-kid.png`, `09-ch4-farm-comments-run.png`. Evaluate: `{ produced: 8, demand: 13, pressure: 0.615 }`.
- **Cause:** Top bar water stat in `src/game/ui/Hud.tsx` (water chip around the TopBar water title “Water used / capacity”).
- **Suggested fix:** Show produced vs demand (e.g. `8/13 L`) or actual stored litres, and match the tooltip.

### F11 — Farm night-light request appears during the Warehouse step and steals the HUD

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** After the Warehouse finishes building (still unprogrammed), night falls and Ruth’s card switches to the Ch 4 mandatory request “crops crawl at night… Program Floodlight”. Goals still say Step 3 of 8, program the Warehouse. Two different jobs are on screen.
- **Steps:** Ch 4 kid. Build Warehouse, wait until it is operational and night. Do not program the Warehouse.
- **Expected:** Request card stays on the current objective until Warehouse is programmed; farm-light request waits for the night-lamp / request steps.
- **Actual:** `workOrders.active.id === 'farm-night-light'` while `objective === 'warehouse'`.
- **Evidence:** `13-ch4-request-hijack.png`.
- **Cause:** `farm-night-light.eligible` only needs lamp-night solved + a farm + no lit lamp within 24m (`src/game/content/workOrders.ts` 464–477). Voice/tick offers it as soon as the farm exists (`world.ts` ~3587). HUD prefers any active work order over the current build objective (`Hud.tsx` 701–710).
- **Suggested fix:** Do not offer `farm-night-light` until the night-lamp objective is current or done; keep the request card on the active chapter step.

### F12 — Farm night-light request solves with a Floodlight 28.6 m from the Farm

- **Severity:** Blocker
- **Confirmed in play:** yes
- **What happens:** Chapter select already places a Floodlight at (-4, 8) with the night rule. The new Farm was at (13, 31), distance **28.6 m** (> 24 m). Request CTA opens that distant lamp. Cards already show `if is_night: turn on else: turn off`. One ▶ Run marks `farm-night-light` **solved-preview**. The contract pill still says “Floodlight near Farm (≤ 24m)”.
- **Steps:** Ch 4. Build Farm away from the starting Floodlight. When Ruth’s farm-light card appears, Program Floodlight, press Run.
- **Expected:** Grade fails unless a night-rule lamp is within 24 m of the Farm. Player must place/move a lamp.
- **Actual:** Order status `solved-preview`. Distance 28.6 m.
- **Evidence:** `14-ch4-floodlight-kid.png`; evaluate `{ solved: true, dist: 28.60, status: 'solved-preview' }`.
- **Cause:** `grade: (source) => gradeLampProgram(source)` (`workOrders.ts` 479) checks only the lamp script. Distance is used in `eligible` and live payoff (`workOrders.ts` 960–973) but `isSolved` is true after preview (`workOrders.ts` 735–740), and the chapter objective is `w.workOrders.isSolved(tpl.id)` (`missions.ts` 248). Jump pre-programs the Ch 3 lamp (`session.ts` 176–178).
- **Suggested fix:** Include the 24 m farm-distance check in `grade` / `isSolved` for this order; point the CTA at a lamp that actually lights the farm, or require placing one.

### F13 — Goals panel covers the Floodlight editor

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Expanded Goals sit on top of the left side of the Floodlight terminal (composer and farm overview).
- **Steps:** Open Program Floodlight with Goals expanded.
- **Expected:** Terminal is fully visible.
- **Actual:** Goals overlay the editor.
- **Evidence:** `14-ch4-floodlight-kid.png`.
- **Cause:** Goals HUD stays visible while `terminalBuildingId` is set; BuildingTerminal does not hide Goals (`Hud.tsx` request card hides when `terminal` is set, Goals do not).
- **Suggested fix:** Collapse or hide Goals while a building/Cart terminal is open.

---

## Ch5

### F14 — Chapter 5 jump auto-completes the Workshop order

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** Chapter select → Ch 5 starts on **Step 2 of 9** “Use the kit: repair Cart-2”. The Workshop is already running `craft repair kit` and the camp already has 1 Repair Kit. The first lesson (“Give the Workshop an order”) never happens.
- **Steps:** Menu → Chapter select → Ch 5. Read Goals.
- **Expected:** Player programs the Workshop, then repairs Cart-2.
- **Actual:** Workshop already crafted; first objective skipped.
- **Evidence:** Ch 5 start snapshot; evaluate `{ objective: 'fix-cart2', workshop.codeSource: 'craft repair kit', kits: 1 }`.
- **Cause:** `jumpToChapter` for Ch 5+ runs `w.runBuildingCode(wsB.id, 'craft repair kit')` (`src/game/session.ts` 199–200). Objective `program-workshop` is done when the workshop has an order and a kit exists (`missions.ts` 704–712).
- **Suggested fix:** Leave the Workshop unprogrammed (comments only) on the Ch 5 jump so the lesson can be played.

### F15 — Workshop ConceptCard shows Cart-1 haul code, and Docs opens the wrong page

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** After the auto-completed workshop step, ConceptCard “Input → Output” shows the Workshop diagram, then **Cart-1 · Your program** (`go to scrap pile` …). Tapping line 1 marks it correct. **Open the Docs** opens Library on Dependency / Central Hub, not “Programming Buildings”. Functions and building-code pages are still locked (“10 more to find”).
- **Steps:** Jump to Ch 5 (kid). Wait for the concept card. Tap a line. Press Open the Docs. Open the Code tab.
- **Expected:** Card shows the Workshop program (`craft repair kit`). Docs opens the building-code page, which is unlocked with the lesson.
- **Actual:** Cart-1 sequence listed as “your program”; Docs lands on an unrelated unlocked page.
- **Evidence:** `15-ch5-concept-card.png`, `16-ch5-docs-wrong-page.png`. Library set at that moment had no `building-code` or `functions`.
- **Cause:** `getPlayerSource` always reads Cart-1 (`ConceptCard.tsx` 460–467). `CONCEPT_PAGE['program-workshop'] = 'building-code'` (`ConceptCard.tsx` 27). Library falls back when the page is locked (`Panels.tsx` 774). `building-code` unlocks only after Cart-2 repair (`missions.ts` 727), after this card.
- **Suggested fix:** Feed the Workshop source into this card; unlock `building-code` when the workshop lesson completes; if a Docs target is locked, unlock it or hide the button.

### F16 — Optional Workshop materials request appears at Ch 5 start

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Ch 5 start request card is Mara/Teo “workshop eats all materials… Pick a materials threshold”, with CTA Program Workshop, while the current goal is Repair Cart-2.
- **Steps:** Jump to Ch 5 and read the request card vs Goals.
- **Expected:** Current objective’s guidance, or no optional request until the chapter asks for it.
- **Actual:** Optional `workshop-materials` style request covers the HUD immediately.
- **Evidence:** Ch 5 start accessibility snapshot (Mara request + Program Workshop).
- **Cause:** Jump pre-runs workshop craft, which makes the optional order eligible; HUD prefers the active work order (`Hud.tsx` 701–710).
- **Suggested fix:** Hold optional requests until the chapter’s mandatory request step, or until the player opens Requests.

### F17 — Functions lesson is solvable in Blocks, but one button writes the whole answer

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** Kid profile on `func-define` gets the Blocks editor with define / do / repeat / drive / pick / drop. Running the old haul without a function does **not** complete the step (good). Pressing **Turn route into a function** writes the full solution (`function bring_scrap():` + call). Then Run completes the objective.
- **Steps:** Ch 5 kid. Repair Cart-2. Open Cart-1 Code. Run once (no function). Click Turn route into a function. Run.
- **Expected:** Kid builds the function; no one-button solution. Wrong code rejected.
- **Actual:** Wrong run rejected. One helper button inserts the complete program.
- **Evidence:** `20-ch5-func-kid-editor.png`, `21-ch5-func-wrong-run.png`, `22-ch5-one-click-function.png`, `23-ch5-function-after-run.png`. Evaluate after wrap+run: `{ objective: 'func-params', funcFlag: true }`.
- **Cause:** `BlockWorkspace` helper `wrapInFunction` (`BlockWorkspace.tsx` 159) plus the toolbar button. Design rule: kid tasks must never be one-button.
- **Suggested fix:** Remove the auto-wrap button, or make it only add an empty define hat the player must fill.

### F38 — Kid on the two-carts request gets Code, and one function call still passes

- **Severity:** Blocker
- **Confirmed in play:** yes (request step inspected after jumping the director to that objective)
- **What happens:** Kid profile, Ch 5 last step `request-two-carts`. Cart-1 opens a **Code** editor, not Blocks. Learned snippets are `go to`, `pick up`, `drop all`, `repeat`, `set var`, `if` — no `function`. Grade: a plain haul fails (good). `function haul(): ... haul()` with **one** call marks `two-carts` **solved-preview**. The ticket asks to share one function across both carts.
- **Steps:** Ch 5 kid. Set current objective to the Mara request. Program Cart-1. Run a function that is called once.
- **Expected:** Kid/Blocks editor with function blocks. Grade requires the function to be used for both carts (two calls, or Cart-2 actually running it).
- **Actual:** Code IDE. One call passes.
- **Evidence:** `51-ch5-request-kid-editor.png`. Evaluate: `{ none: { solved: false }, once: { solved: true }, twice: { solved: true } }`.
- **Cause:** `pilotTask` ignores `request-*` ids (`learningPath.ts` 129–133), so Terminal has `task === null` and falls through to Code (`Terminal.tsx` 324–337, 561–568). Cards tab hidden for missionIdx ≥ 4 (`Terminal.tsx` 286). `two-carts` grade counts `\bhaul\s*\(` matches (`workOrderCatalog.ts` 442–447); the `function haul(` header already counts as one, so a single call makes `calls.length >= 2`.
- **Suggested fix:** Treat cart work-order objectives as adaptive Cart-1 tasks with function blocks; count only call sites, not the `function name(` header; require Cart-2 to use the shared function.

### F18 — Functions howTo is a “why” paragraph; Goals text is clipped; no Edit Code CTA

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Current howTo is “Why a function instead of a loop?…” rather than the command to write. Goals card clips later steps. Action is `open-code` but the visible CTA is only Show on Map.
- **Steps:** Reach func-define, read Goals.
- **Expected:** Short how-to and an Edit Code button.
- **Actual:** Why-text, clipped lines, map button only.
- **Evidence:** `20-ch5-func-kid-editor.png`; `missions.ts` 737–738 `howTo` equals the first hint.
- **Cause:** `missions.ts` 737 howTo; Goals layout overflow; objective action not rendered as Edit Code on the current card.
- **Suggested fix:** Set howTo to the second hint; show Edit Code; stop clipping goal text.

---

## Ch6

### F20 — “Loop over a list of piles” leaves `drive to scrap pile`, so the loop never visits the second pile

- **Severity:** Blocker
- **Confirmed in play:** yes
- **What happens:** Blocks profile, Ch 6 `use-lists`. Toolbox has list + for each (good). Clicking **Loop over a list of piles** wraps the old route but keeps `go to scrap pile` inside the loop. Running it sets `used_lists` and `list_delivery` but only `picked_scrap_pile`. East pile is never visited. Objective stays on Problem 1. howTo already prints the full answer, including `haul from pile`.
- **Steps:** Chapter select → Ch 6, profile 10_13 / blocks. Open Cart-1. Click Loop over a list of piles. Run. Wait until Cart-1 is idle.
- **Expected:** Helper (or starter) uses `go to pile` so both list items are visited. Objective completes after both deliveries.
- **Actual:** Source is `for each pile in piles: go to scrap pile ...`. Only scrap pile picked. Step does not complete.
- **Evidence:** `27-ch6-lists-blocks.png` (toolbox), `28-ch6-one-click-list.png` (drive to scrap pile inside for each), `29-ch6-lists-after-run.png`. Evaluate: `{ objective: 'use-lists', picked: ['picked_scrap_pile'] }`. Source after wrap: `set piles to ["scrap pile", "east scrap pile"]\nfor each pile in piles:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all`.
- **Cause:** `wrapInList` (`src/game/ui/BlockWorkspace.tsx` 180–198) wraps existing blocks and does not rewrite the drive target to the loop variable. `use-lists` done requires two piles picked (`missions.ts` 886–891). howTo dumps the solution (`missions.ts` 894 / snapshot paragraph).
- **Suggested fix:** When wrapping, change the first `drive to` inside the loop to the loop variable `pile`; stop putting the full program in howTo.

### F21 — After the bad helper run, the correct list program crashes on the empty main pile

- **Severity:** Blocker
- **Confirmed in play:** yes
- **What happens:** Drive-to dropdown does include `(pile)`, plus stale names `solar 2 site` / `shelter 3 site`. After switching to `(pile)` and running, Cart-1 stops: **The scrap pile is empty.** East pile still has 90. Ch 6 start sets the main pile to 8 with no regen (`missions.ts` 871–875). The earlier helper run already emptied it. Error handling is not taught until Ch 7, so the loop never reaches the east pile and the objective stays open.
- **Steps:** After F20, change drive to `(pile)`, Run.
- **Expected:** Either the main pile still has scrap for one visit, or an empty pile is skipped so the east pile can still be visited. A correct first program should be able to finish.
- **Actual:** Cart-1 error state; only scrap pile ever picked.
- **Evidence:** Snapshot text “The scrap pile is empty.” Evaluate `{ error: { line: 4, message: 'The scrap pile is empty.' }, east: 90, picked: ['picked_scrap_pile'] }`. Dropdown options included `(pile)`, `solar 2 site`, `shelter 3 site`.
- **Cause:** `onStart` clamps main pile to 8 (`missions.ts` 871–875). Empty pickup is a hard error. `wrapInList` causes extra visits to the main pile first.
- **Suggested fix:** Leave enough scrap for the lesson, or skip empty piles in Ch 6; fix the wrap helper so the first run is not a double visit to the main pile.

### F22 — Blocks place list uses fake site names

- **Severity:** Major
- **Confirmed in play:** yes (dropdown); list-sites not fully played
- **What happens:** Drive-to menu offers `solar 2 site` and `shelter 3 site`. Live sites are named from `scriptName` (`solar array`, `shelter`, then `solar array 2`) plus ` site`.
- **Steps:** Ch 6 Cart-1 Blocks, open drive-to dropdown.
- **Expected:** Current construction site names, or free typing.
- **Actual:** Hardcoded fake names.
- **Evidence:** Dropdown snapshot options `solar 2 site`, `shelter 3 site`. `blockProgram.ts` 46–47; `world.ts` 380, 539.
- **Cause:** `places` constant is not filled from `world.placeNames()`.
- **Suggested fix:** Populate the dropdown from live place names, including current construction sites.

---

## Ch7

### F23 — Error-handling Blocks exist; wrap helper leaves an empty `on error`; jump omits roadside scrap

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** Blocks profile on Ch 7 gets try / on error / say / list / for each. Running the jump program (list of scrap + east, no try) does not complete the objective (good). **Wrap in try / on error** produces `on error:` with no body. Analyze error: `"on error" needs at least one indented line under it.` UI: “Fill the empty slots before running.” Jump source does **not** include `roadside scrap`, even though the lesson is about that empty pile. howTo prints the full list line.
- **Steps:** Chapter select → Ch 7, Blocks profile. Open Cart-1. Run. Stop. Wrap in try / on error.
- **Expected:** Starter or jump program includes empty roadside scrap so the first run fails; wrap leaves a usable backup or a clear empty slot. howTo does not paste the solution.
- **Actual:** Jump list has no roadside scrap, so a no-try run can keep hauling. Wrap creates invalid empty on-error. howTo gives the list.
- **Evidence:** `31-ch7-error-blocks.png`, `32-ch7-run-without-try.png`, `33-ch7-wrap-try.png`. Wrapped source ended with `on error:` and diagnostic on line 8.
- **Cause:** `jumpToChapter` Ch 7 source (`session.ts` 234–238) omits roadside scrap. `wrapInTry` (`BlockWorkspace.tsx` 201–218) does not insert a backup statement. howTo at `missions.ts` 974.
- **Suggested fix:** Put roadside scrap first in the Ch 7 jump/start program; insert a default `say` under on error or keep Run disabled until filled; shorten howTo.

### F24 — Ch 7 jump still offers the optional Workshop materials request

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** After jumping to Ch 7, `workOrders.active.id` was `workshop-materials` (Ch 4 optional). Settler bubbles about the workshop eating materials appear during the error lesson.
- **Steps:** Jump to Ch 7, watch request/bubbles.
- **Expected:** Chapter 7 focuses on try/on error; old optional tickets stay quiet unless opened.
- **Actual:** Optional workshop order active at start.
- **Evidence:** Evaluate after Ch 7 jump: `maras: { id: 'workshop-materials', status: 'active' }`.
- **Cause:** Jump restore only marks mandatory orders solved (`session.ts` 282–287). Optional `workshop-materials` stays eligible.
- **Suggested fix:** Mark skipped optional orders completed on chapter jump, or do not auto-offer them.

---

## Ch8

### F25 — Comm Tower howTo says 26 Materials / 15 kW; Shop and defs say 24 / 12 kW

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Ch 8 howTo: “Comm Tower (26 Materials, 15 kW)”. Shop card: 24 Materials, 12 kW. `BUILDING_DEFS.comms` cost 24, powerKw 12.
- **Steps:** Jump to Ch 8, read Goals howTo, open Shop, read Comm Tower card.
- **Expected:** One cost and power number.
- **Actual:** Goal text disagrees with Shop/defs.
- **Evidence:** `34-ch8-start.png`, `35-ch8-shop-comms.png`. Shop card text `24` and `12 kW`.
- **Cause:** `missions.ts` 1020 vs `defs.ts` 273–275.
- **Suggested fix:** Change the Ch 8 hint/howTo to 24 Materials and 12 kW.

### F26 — Optional Workshop request still occupies the Ch 8 request card

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Ch 8 start request card is still “Ticket #4 · Workshop guard…” with Program Workshop, while the goal is Build Comm Tower.
- **Steps:** Jump to Ch 8, read the request card.
- **Expected:** Radio chapter guidance, or no leftover Ch 4 optional ticket.
- **Actual:** Workshop guard ticket.
- **Evidence:** `34-ch8-start.png`.
- **Cause:** Same as F24; jump does not clear optional orders.
- **Suggested fix:** Clear optional work orders on chapter jump.

### F27 — Fast-forward button is hidden, but Ch 8 tells the player to press it

- **Severity:** Blocker
- **Confirmed in play:** yes
- **What happens:** After the Comm Tower is built, the current step is “Signals only come at night. Fast-forward…”. Hints say “Press ⏭ 🌙 at the top”. No skip button is on the HUD. `SkipTimeButton` returns null unless the URL has `?trace`.
- **Steps:** Jump to Ch 8 (normal URL, no `?trace`). Build Comm Tower. Look at the top bar. Read Step 2 hints.
- **Expected:** A visible skip-to-night control, matching the hint.
- **Actual:** No ⏭ button. Player must wait for real night (or already know `?trace`).
- **Evidence:** Ch 8 HUD snapshot after tower (no skip control). `Hud.tsx` 83–86. Hint `missions.ts` 1030.
- **Cause:** Skip button gated on `?trace`; chapter copy still describes the button.
- **Suggested fix:** Show the skip button whenever the current objective has `waitFor`, or rewrite the hint to “wait until night”.

---

## Ch9

### F28 — Rail-yard objective completes after exploring the depot

- **Severity:** Blocker
- **Confirmed in play:** yes
- **What happens:** Code profile, Ch 9 step 1 asks to order Nadia to the **rail yard**. Running `nadia.explore("depot")` sends her to the depot. When she returns, `nadia_trip_done` is set and the objective advances to Problem 2. Destination is not checked.
- **Steps:** Jump to Ch 9. Open Orders. Enter `nadia.explore("depot")`. Run orders. Wait until Nadia is back.
- **Expected:** Step stays open until she explores the rail yard.
- **Actual:** Objective became `order-bring`. Evaluate `{ trip: true, found: 'scrap', objective: 'order-bring' }`.
- **Evidence:** `40-ch9-wrong-depot.png`.
- **Cause:** `order-explore.done` is only `w.flags.has('nadia_trip_done')` (`missions.ts` 1084). `nadia_trip_done` is set on any return (`world.ts` 3918).
- **Suggested fix:** Require the discovered site / trip destination to be `rail yard` (or `poi-scrap-nw`).

### F31 — Mandatory Nadia request grades comments and accepts the wrong place

- **Severity:** Blocker
- **Confirmed in play:** yes (ran orders through the live world)
- **What happens:** `nadia-explore` grading is regex on source (`gradeScriptOrder`). These results:
  - empty / comments only → not solved (good)
  - `nadia.explore("far valley")` without `when nadia returns` → not solved (good)
  - `# nadia.explore("x")` and `# when nadia returns:` plus `wait 1 seconds` → **solved-preview**
  - `nadia.explore("depot")` + when returns → **solved-preview** (request text says far valley)
- **Steps:** Ch 9, with `nadia-explore` active. `setOrders` + `runOrders` for each sample.
- **Expected:** Only a real explore of the far valley plus a real `when nadia returns:` handler passes. Comments do not count. Simulation runs the orders.
- **Actual:** Comment-only mentions pass. Wrong destination passes.
- **Evidence:** Evaluate results `{ commentCheat: { solved: true }, wrongPlace: { solved: true }, exploreOnly: { failed: ['has-when-ret'] } }`.
- **Cause:** `workOrderCatalog.ts` 752–760 tests `/nadia\.explore\s*\(/` and `/when\s+nadia\s+returns\s*:/` on the raw source. `gradeScriptOrder` (`buildingEval.ts` 477–509) does not execute the program or strip comments.
- **Suggested fix:** Parse the AST, ignore comments, require a real `nadia.explore("far valley")` call and a `when nadia returns:` handler; run the orders in the sim.

### F29 — Ch 9 start request card is the final far-valley ticket, not the rail-yard lesson

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** At Ch 9 step 1, Nadia’s request card says “Send me to explore the Outer Valley, and handle my report with when nadia returns!” with Open Orders. Goals still say rail yard. Hint for step 1 also pastes `nadia.explore("rail yard")`.
- **Steps:** Jump to Ch 9, read request card vs Goals.
- **Expected:** Request card matches the current lesson; final request waits until the end.
- **Actual:** Mandatory far-valley request is already active.
- **Evidence:** `37-ch9-start-kid.png`, `38-ch9-orders-kid.png`.
- **Cause:** `nadia-explore.eligible` is just scout unlocked (`workOrderCatalog.ts` 751). HUD prefers the active work order. Hint at `missions.ts` 1086 dumps the solution.
- **Suggested fix:** Offer `nadia-explore` only at the chapter’s last step; keep hints from pasting the full command.

### F30 — Kid Ch 9 orders editor is Blocks and includes rail yard

- **Severity:** (pass, recorded for coverage)
- **Confirmed in play:** yes
- **What happens:** Kid profile opens Orders in Blocks with `send nadia to explore rail yard`. Cards are correctly skipped for delegation. Blockly drag was not completed in automation; a human can snap the block. Code profile gets the text editor.
- **Evidence:** `38-ch9-orders-kid.png`, `39-ch9-orders-code.png`.

---

## Free Play

### F36 — Free Play jump does not place the Garage, despite “Full Valley”

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** Chapter select “Free Play · Full Valley / All buildings, machines & concepts unlocked”. After jump, buildings include comms, battery, workshop, etc., but **no Garage**. Jump sets `bp-garage` and `mechanic_unlocked` and does not `addBuilding('garage', ...)`. Comment in `session.ts` 272 says “Garage & Cart-2 operational”.
- **Steps:** Menu → Chapter select → Free Play. Inspect world buildings.
- **Expected:** Garage present, or the preset text says the Garage blueprint is unlocked but not built.
- **Actual:** No garage in `world.buildings`. Scout and Cart-2 are present.
- **Evidence:** `49-freeplay.png`; evaluate `{ garage: false, buildings: [...,'comms'] }`.
- **Cause:** `session.ts` 272–278 unlocks the blueprint only. Preset desc `session.ts` 36.
- **Suggested fix:** Place an operational Garage on the Free Play jump, or change the preset text.

### F37 — Free Play still shows the Workshop materials request

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Free Play request card is still Ticket #4 Workshop guard.
- **Steps:** Jump to Free Play, read the request card.
- **Expected:** Free play is not stuck on an old optional ticket, or requests are optional and quiet.
- **Actual:** Workshop guard card is up immediately.
- **Evidence:** `49-freeplay.png`.
- **Cause:** Optional orders remain eligible after jump restore (`session.ts` 282–287).
- **Suggested fix:** Do not auto-offer leftover optional orders in Free Play.

---

## Editors (Cards/Blocks/Code)

### F39 — Adaptive ladder works on Cart-1 lessons, then drops on request steps

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:**
  - Kid Ch 5 `func-define`: Blocks, with define/do (F17).
  - Blocks Ch 6 `use-lists`: Blocks, with list/for each (F20).
  - Blocks Ch 7 `catch-error`: Blocks, with try/on error (F23).
  - Kid Ch 9 orders: Blocks (F30). Code profile Ch 9: Code.
  - Kid Ch 4 building lessons: Code (F1, F9). Lamp work order: Cards composer (F12).
  - Kid Ch 5 `request-two-carts`: Code only (F38).
- **Expected:** Each learner sees the editor for their rung on every programming step, including settler requests. Needed commands exist in that editor.
- **Actual:** Lesson objectives mostly match the ladder. Request objectives and Ch 4 building lessons fall back to Code for kids. Blocks helpers write incomplete programs.
- **Cause:** See F1, F9, F17, F20, F23, F38. `supportsCards` is only sequence/loop (`learningPath.ts` 45). Request ids are not in `OBJECTIVE_SPECS`.
- **Suggested fix:** Register request objectives on the adaptive ladder; give building lessons a kid composer; fix wrap helpers.

See also F1, F9, F17, F20, F22, F23, F30, F38.

---

## Docs & Library

### F32 — Delegation ConceptCard shows Cart-1 haul code, no diagram, no Docs button

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** After the (wrong-place) first Nadia trip, ConceptCard “Delegation” shows **Cart-1 · Your program** (`go to scrap pile` …). Line 1 is marked correct. There is no delegation diagram and no **Open the Docs** button.
- **Steps:** Ch 9, complete order-explore (any trip). Read the concept card.
- **Expected:** Card shows Nadia’s orders, the delegation diagram, and Docs → delegation page.
- **Actual:** Cart-1 sequence; no diagram; no Docs.
- **Evidence:** `41-ch9-delegation-card.png`.
- **Cause:** `getPlayerSource` always reads Cart-1 (`ConceptCard.tsx` 460–467). `CONCEPT_PAGE` has no `order-explore` entry (`ConceptCard.tsx` 16–28), so `docsPage` is missing and the Docs button is not rendered (`ConceptCard.tsx` 547–554, 727). `order-when` maps to `'messages'` instead of `'delegation'`.
- **Suggested fix:** Show `world.ordersSource` on Nadia cards; map order-explore/bring/when to the delegation page and diagram.

### F19 — Library still labels Functions as Chapter 6

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** After the Ch 5 functions lesson, Open the Docs opens “Functions (Define & Call)” with footer **Found: Chapter 6 · Reusable Machines**. Parameters/Return/Lists/Errors/Delegation sources in `library.ts` still say Chapter 6, 6, 7, 8, and 11.
- **Steps:** Complete func-define. On the Function concept card, Open the Docs. Read the Found line.
- **Expected:** Chapter 5 for Functions.
- **Actual:** Chapter 6.
- **Evidence:** `25-library-functions-ch6.png`; `src/game/content/library.ts` 319, 336, 354, 372, 389, 425.
- **Cause:** Library `source` strings were not updated when the campaign was merged to 9 chapters.
- **Suggested fix:** Rewrite those `source` lines to the current chapter numbers (Functions Ch 5, Lists Ch 6, Errors Ch 7, Radio Ch 8, Delegation Ch 9).

### F33 — Library Found lines still use the old 11-chapter numbers

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** Live Library footers:
  - Functions: Chapter 6
  - Lists: Chapter 7
  - Errors: Chapter 8
  - Messages: Free Play · Connected Valley (Ch 8 teaches encoding; messages are optional)
  - Delegation: Chapter 11
- **Steps:** Ch 9, Library → Code, open each page, read Found.
- **Expected:** Current campaign numbers.
- **Actual:** Old numbers / Free Play.
- **Evidence:** `43-lib-delegation.png`, `44-lib-lists.png`, `45-lib-errors.png`, `46-lib-messages.png`, `47-lib-functions.png`.
- **Cause:** `library.ts` 319, 336, 354, 372, 389, 407, 425.
- **Suggested fix:** Update every Found/source string to the 9-chapter campaign.

### F34 — Construction Library example hauls to the Warehouse, not a site

- **Severity:** Major
- **Confirmed in play:** yes
- **What happens:** Page “Blueprints: construction”, example title “Supply a construction site directly”, code is `go to warehouse` / `drop all`.
- **Steps:** Library → Finds → Blueprints: construction.
- **Expected:** Example uses `building site` or a real site name.
- **Actual:** Warehouse delivery loop.
- **Evidence:** `48-lib-construction.png`. Article text includes that example.
- **Cause:** `library.ts` 230–234.
- **Suggested fix:** Change the example to `go to building site` (or a named site) and `drop all`.

### F35 — Library and Orders panels overlap

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Opening Library while Nadia’s orders are open leaves both panels on screen. Goals peek out on the left.
- **Steps:** Ch 9, Orders open, press Library (L).
- **Expected:** One modal at a time, or Library replaces Orders.
- **Actual:** Both visible.
- **Evidence:** `43-lib-delegation.png`.
- **Cause:** `openLibrary` does not close `ordersOpen` (`actions.ts` 74–81).
- **Suggested fix:** Close Orders/terminals when Library opens, or dock Library so it does not cover the editor.

---

## UI & General

### F40 — Console errors while HUB is offline

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Repeated `WebSocket connection to 'ws://127.0.0.1:8787/ws' failed` and `Failed to load resource: .../api/settler-line`. HUD correctly shows **HUB Offline**. Game stays playable.
- **Steps:** Load the game with the AI server down. Open the console.
- **Expected:** Offline mode without a flood of connection errors, or a single quiet failure.
- **Actual:** Errors repeat on chapter jumps and settler lines.
- **Evidence:** Playwright console during the session. `assistantBridge.ts` ~84.
- **Cause:** Client keeps retrying the local AI websocket / settler-line endpoint.
- **Suggested fix:** Detect offline once, stop retry spam, keep fallback settler text.

### F41 — Three.js animation warnings

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** `THREE.Clock` deprecated; `No target node found for track: radar_main.quaternion` and `CC0_Quaternius_RoofFan.quaternion`.
- **Steps:** Play any chapter with the 3D camp visible.
- **Expected:** Clean console, or silent missing optional tracks.
- **Actual:** Warnings on load and chapter jump.
- **Evidence:** Playwright console warnings.
- **Cause:** Model clips reference nodes that are not in the loaded GLB.
- **Suggested fix:** Retarget or drop those tracks; migrate Clock to Timer when convenient.

### F42 — Goals card clips objective text

- **Severity:** Minor
- **Confirmed in play:** yes
- **What happens:** Expanded Goals cut off howTo lines (Ch 4 farm, Ch 5 functions, Ch 6 lists). Later steps are truncated.
- **Steps:** Open any chapter with Goals expanded.
- **Expected:** Full current howTo is readable.
- **Actual:** Text clips at the card edge.
- **Evidence:** `04-ch4-water-run-kid.png`, `20-ch5-func-kid-editor.png`, `27-ch6-lists-blocks.png`.
- **Cause:** Goals list overflow / max-height in HUD CSS.
- **Suggested fix:** Let the current howTo wrap fully; scroll the list.

Also see F5, F10, F13, F35. No Arabic UI strings were seen in play; work-order copy used English. Offline play worked.

---

## Chapters 1–3 (sanity)

### F43 — Ch 2 jump starts on the runaway Hauler as expected

- **Severity:** (sanity pass)
- **Confirmed in play:** yes
- **What happens:** Chapter select → Ch 2. Current objective `stop`. Hauler is `malfunction`. Goals: Stop hauler → Repair → Cart-1 bring materials → Ruth pump-site request. Command bar shows Shop/Library (Machines/Report not yet).
- **Evidence:** `50-ch2-sanity.png`.
- **Note:** Ch 1 and Ch 3 were not fully played in this pass. Chapter select lists Ch 1–9 and Free Play with current titles.

Ch 2 howTo “Click the runaway Hauler on the road, then press Stop it” matched the start state.

---

## Suspected (code-reading only)

S1–S3 were confirmed in play and written up as F22, F38, and F31.

### S4 — Ch 6/7 cart requests likely also open Code for kids

- **Suspected.** Same `pilotTask` / `request-*` gap as F38. `request-site-list` and `request-warehouse-full` were not opened in the Blocks editor during this pass. If confirmed, kids would type list/`try` code instead of using Blocks.
- **Cause if true:** `Terminal.tsx` 324–337; `learningPath.ts` 129–133.

### S5 — `order-when` ConceptCard Docs may open Messages

- **Suspected.** `CONCEPT_PAGE['order-when'] = 'messages'` (`ConceptCard.tsx` 26) while Ch 9 teaches `when nadia returns`. The order-when card was not reached in play.
- **Suggested fix:** Point that card at the delegation page.
