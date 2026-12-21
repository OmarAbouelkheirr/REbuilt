# Review Fixes Progress

Branch: `feat/hackathon-final`
Plan: [docs/plans/review-fixes-plan.md](review-fixes-plan.md)
Scope implemented: Phase 1, Phase 2, Phase 3 (Part 1 only), Phase 4, Phase 6.

## Status Summary

| Phase | Status | Findings Fixed | Key Files |
|---|---|---|---|
| Phase 1: Grading (AST + sim outcome) | Done | F1, F8, F12, F28, F31, F38, G3, G4 | `src/game/sim/buildingEval.ts`, `src/game/content/workOrderCatalog.ts`, `src/game/content/workOrders.ts`, `src/game/content/missions.ts`, `src/game/sim/world.ts` |
| Phase 2: Editor per learner on every step | Done | F1, F3, F9, F38, S4, G5, G7, G8, F39 | `src/game/learningPath.ts`, `src/game/ui/terminals/Terminal.tsx`, `src/game/ui/terminals/BuildingTerminal.tsx`, `src/game/ui/editors/pilot.ts`, `src/game/sim/world.ts`, `tests/unit/chapter-contract.test.ts` |
| Phase 3 Part 1: Blocking helper bugs | Done | F20, F21, F23, F29 (hint), G1 | `src/game/ui/editors/BlockWorkspace.tsx`, `src/game/ui/editors/PilotEditor.tsx`, `src/game/content/missions.ts` |
| Phase 4: Ch8 night without fast-forward | Done | F27, F25 | `src/game/content/missions.ts`, `src/game/sim/world.ts` |
| Phase 6: Chapter Select jumps & request timing | Done | F2, F7, F11, F14, F16, F23 (jump), F24, F26, F29, F36, F37, G10 | `src/game/session.ts`, `src/game/content/workOrders.ts`, `src/game/content/workOrderCatalog.ts`, `src/game/content/missions.ts` |

## Tests Added / Updated
- `tests/unit/part3-work-orders.test.ts`: Added Phase 1 anti-cheat AST & spatial grading tests (comments-only cheats across all 10 script orders, single-call `two-carts` cheat vs alt name/params, `nadia-explore` wrong destination & missing `when`, `farm-night-light` > 24m distance check, alternative valid solutions).
- `tests/unit/chapter-contract.test.ts`: Now requires every mandatory `request-*` objective and `log-machine` / `log-building` to be registered in `OBJECTIVE_SPECS`.
- `tests/unit/chapter-jump.test.ts` (new): Tests every chapter jump (`1..9`) starts on its first objective with nothing auto-completing, Ch4 food, Ch5 unprogrammed workshop, Ch7 `roadside scrap` first, Free Play Garage/2nd Shelter/food/closed optional orders, and `farm-night-light` / `nadia-explore` eligibility gates.
- Updated `tests/unit/pilot.test.ts` (Ch4 building objectives no longer `cart1: true`, `log-machine` & `request-*` now on ladder), `tests/unit/game-campaign.test.ts` (lamp within 24m of farm, workshop `kitsAtWsStart`, Ch6 main pile `regenPerDay === 0 && amount >= 20`, `done_far-valley` flag in wrong-solution fixture), `tests/unit/work-orders-and-voices.test.ts` (`done_night-lamp` flag).

## Verification
- `npm run typecheck`: PASS (0 errors).
- `npx vitest run`: 360/361 passed (all 35 affected test files green; `tests/unit/asset-publication.test.ts` had a transient Windows `EPERM` rename flake).
- `npm test -- tests/unit/chapter-contract.test.ts`: 12/12 PASS.

## Second pass (Claude, after in-browser playtest)

Playtest found that some of the earlier fixes did not take effect in the real game. Fixed:

| Area | What changed | Findings | Key Files |
|---|---|---|---|
| Blocks for requests | Settler requests and `log-machine` get the blocks their answer needs (they used to get only `repeat`) | S4 | `blockProgram.ts` (`toolTask`), `PilotEditor.tsx` |
| Phase 3 Part 2 (Blocks) | "Add a function block" adds an empty `define` and a loose call; the player moves the route in. List and try buttons wrap, but the player picks `(pile)` and the `on error` step | F20, F23, 2.1 | `BlockWorkspace.tsx`, `pilot.ts` |
| Fake site names | Site list comes from real construction sites | F22 | `blockProgram.ts`, `BlockWorkspace.tsx`, `PilotEditor.tsx` |
| Goals button | A goal that opens a screen (code, Shop, puzzle, report, Library) shows that as its main button. Goals that do the task stay without a button | G2 | `actions.ts`, `Hud.tsx` |
| Panels | Opening any panel or editor closes Nadia's orders | F5, F13, F35 | `actions.ts`, `Hud.tsx`, `Panels.tsx` |
| Texts | Solar from `BUILDING_DEFS`, Ch4 brief, Ch1 generator hint (logic-gate chips), Click instead of Right-click, HUB offline text, water chip label | F3, F6, G6, G10, F10 | `missions.ts`, `ReportPanel.tsx`, `AssistantPanel.tsx`, `Hud.tsx` |
| Comment-only building | Status says "only comments" instead of "Code active." | — | `world.ts` |
| Offline console | After 3 failures, HUB retries every 2 minutes | F40 | `assistantBridge.ts` |
| three.js | Building animation tracks for missing nodes are dropped (the THREE.Clock warning comes from @react-three/fiber) | F41 | `Buildings.tsx` |
| Phase 5 | Concept card shows Nadia's orders / the Workshop code instead of Cart-1; `order-*` → Delegation page with its own diagram; new Encoding page; Ch8 numbering A=1; Ch4 card → building code + dependencies; Ch8/Ch9 cards; warehouse lesson uses `say`, page `building-code` | F9, F15, F32, S5, 2.4 | `ConceptCard.tsx`, `ConceptDiagram.tsx`, `library.ts`, `MiniGame.tsx`, `BuildingTerminal.tsx`, `missions.ts`, `session.ts` |
| Text tab for kids | Outside a cart lesson, "Edit as text" only shows when the learner's rung reaches Code | 2 | `Terminal.tsx` |
| Ch2–3 jump | Food back to 16 for Ch2–3 (Hub was full during the variables lesson); +20 from Ch4 on | F2 | `session.ts` |

Tests: new `tests/unit/concept-registry.test.ts`; `block-program.test.ts` (request blocks); e2e `pilot.spec.ts` updated for the new helpers (6/6 pass).

## Still open
- Phase 8 (Ch5 Report/Logs optional — reordering objectives affects save migration indices).
- F42 checked in the browser: no clipped text now.

## Third pass (Guided choices, pre-Run prediction, Free Play water, Logs e2e)

| Area | What changed | Key Files |
|---|---|---|
| Phase 3 Part 2 (Guided) | Replaced all 9 one-click Guided helpers (`func-define`, `func-params`, `func-return`, `piles-list`, `piles-loop`, `grow-list`, `sites-list`, `sites-loop`, `try-error`) with inline choice strips inside `.pilot-tools` mixing 1–2 wrong options with the right transform; wrong picks show a short reason and leave code unchanged. `sites-list` uses `constructionSites(world)` dynamically. | `src/game/ui/editors/pilot.ts`, `src/game/ui/editors/PilotEditor.tsx`, `src/game/ui/styles/pilot.css` |
| Pre-Run cart prediction | Added a one-question "Before you run — what will the cart do?" step before Run for Ch5–Ch7 Cart lessons on Blocks and Guided (skipped on Code and for programmer profiles), with 2–3 program-derived options. Wrong answers reveal the right answer and immediately proceed to Run. | `src/game/ui/editors/pilot.ts`, `src/game/ui/terminals/Terminal.tsx`, `src/game/ui/styles/pilot.css` |
| Free Play water | Added a second operational Water Pump in `jumpToChapter('free')` and programmed all Free Play pumps with `pump water` via `world.runBuildingCode` so starting water production (16 L) covers demand (14 L). | `src/game/session.ts` |
| Logs & Monitoring e2e + CSS bug | Fixed real layout overlap in `game.css` where `.hud.has-terminal .log-console` overlapped `.terminal`'s Run button and intercepted clicks; updated `tests/e2e/game-full.spec.ts` to Ch 5, set programmer profile for text mode, and added bounded timeouts. | `src/game/ui/styles/game.css`, `tests/e2e/game-full.spec.ts` |

Tests:
- `npx tsc --noEmit -p .`: PASS (0 errors).
- `npx eslint src tests --quiet`: PASS (0 errors).
- `npx vitest run`: 39/39 files, 387/387 tests PASS (including new Guided choice + prediction unit tests in `tests/unit/pilot.test.ts` and Free Play water assertion in `tests/unit/chapter-jump.test.ts`).
- `npm test -- tests/unit/chapter-contract.test.ts`: 12/12 PASS.
- `npx playwright test tests/e2e/pilot.spec.ts tests/e2e/phase5.spec.ts --workers=1`: 8/8 PASS (updated Ch5–Ch7 Blocks tests in `tests/e2e/pilot.spec.ts` to exercise `.pilot-predict`).
- `npx playwright test tests/e2e/game-full.spec.ts -g "Logs & Monitoring" --workers=1`: 1/1 PASS (44.9s).

## Review of the Gemini Neon pass (Claude)
- The pre-Run question now follows the learner's program (`src/game/ui/editors/cartPrediction.ts`). The first version could show a wrong "right answer" (calls inside `repeat` counted as 0, list names counted even when the loop ignored them, `try` around the whole loop) and could show two identical options. When the answer is not certain, there is no question and Run just runs. The right option no longer sits in a fixed position.
- Water chip tooltip no longer says programming the pump adds water (only a farmer at the pump or another pump does).
- Tests: `tests/unit/cart-prediction.test.ts`. tsc and eslint clean, vitest 393/393, e2e 21/23. The 2 failures are `assistant.spec.ts`, because `ai-server/.venv` is broken on this machine.
- Open: Phase 8 only.
