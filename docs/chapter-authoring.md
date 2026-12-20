# Adding or changing a REBOOT chapter

Use this checklist for every campaign objective. The [personalization roadmap](personalization-roadmap.md)
tracks planned work. The implementation and tests define what exists today.

## 1. Define the learning goal before coding

Copy this brief into the task or PR for each objective. Include it when delegating to an agent without conversation history.

| Decision | What to record |
| --- | --- |
| Identity | Stable, globally unique mission and objective IDs. Keep existing save keys stable. |
| Goal | What the player should demonstrate and what success looks like in the world. |
| Route | Concept, prerequisite, actual actor/editor, supported modes, minimum tools. For a non-programming goal explain why no programming evidence is collected. |
| Solutions | Two different valid approaches where possible, one tempting invalid approach, and why. |
| Help | Default objective text, then clarification, concept, one command name, and placement of that one command. |
| Evidence | Which action counts as a run, error, reuse and completion. Which unrelated actions must be ignored? |
| Verification | Beginner and expert playthroughs, save/reload, alternate solution and failure tests. |

## 2. Wire the chapter into the existing systems

- [ ] In `src/game/content/missions.ts`, set explicit `howTo` text. It otherwise falls back to the first hint. Keep answers out of titles, dialogue, starter scripts, default tips and map instructions. Show a goal, not a solved sequence.
- [ ] Register programming objectives in `OBJECTIVE_SPECS` and enable the chapter in `ADAPTIVE_CHAPTERS` in `src/game/learningPath.ts`. Use the correct route (`pilotTask` for Cart-1 or `ordersTask` for Nadia). For a new actor implement and test its own route, evidence hook and HUB context. Explicitly classify world-only objectives in the contract test with a reason.
- [ ] Use `editorPath`, `supportsCards` and `respond`. Let the shared rules decide age, experience, preview, promotion and deferral. A new chapter must not unlock every tab. Expose only tools needed for valid solutions. Preserve unsupported scripts in Code and keep compatible drafts through save/reload.
- [ ] Test outcomes in the simulation. Accept equivalent programs regardless of spelling choices, variable names or block order where order is immaterial. If the lesson requires a construct, verify its actual use as well as the result. Never grade by exact source equality. Keep editor round-trip tests separate from grading.
- [ ] Wire runs through `src/game/sim/world.ts` and `CampaignDirector`. Count only the active objective and correct actor. Run is not completion. Wait for the relevant delivery, event or other observable outcome. Reuse must reflect demonstrated skill. Do not award programming mastery for a world-only action.
- [ ] Use shared `recordHelp`, `readiness` and `recordCompletion` in `learningPath.ts`. Do not introduce chapter-specific scores or duplicate thresholds. Verify retries and reloads do not double count progress.

## 3. Keep HUB aligned with what the player sees

- [ ] Check `src/game/assistant/summarize.ts`, `proactiveHooks.ts`, `assistantBridge.ts` and the relevant editor. The current objective, actor, visible mode, diagnostics and available tools must match. Clear stale context on close or switch.
- [ ] Reuse `ai-server/app/agent/hint_ladder.py` and the server guard. Give one step of help at a time. Clarify the goal, explain the idea, name one tool, then describe its placement. Never dump the complete program. Concept questions should not escalate assistance or reduce independence. Debugging points to the actual error.
- [ ] Check both Arabic and English requests, including “اعمل إيه؟”, “اشرح الفكرة” and “give me the full solution”. Check manual hints separately from HUB replies.

Example for a delivery goal: ask “What is the cart carrying when it reaches camp?” A valid alternate route can use another eligible pile. Pressing Run with an empty cart must not complete a delivery. If the goal specifically teaches repetition, repeated manual runs alone do not demonstrate a loop.

## 4. Chapters 1–9 and Settler Work Orders

The campaign is organized into **9 chapters** (`'1'`..`'9'`), where Chapter 1 is the merged intro ("Wake up the Camp": Hub + Generator) and Chapter 5 includes the merged Report/Logs objectives. Save migration (`version: 2`, `migrateDirectorState` in `src/game/content/missions.ts`) maps legacy v1 saves without shifting existing objective indices.

### Structure: Lesson, Then Mandatory Settler Request

Every chapter follows a two-part pattern (except **Chapter 1**, which is the guided intro with no programming request so **Cart-1 in Chapter 2** is the first programming mission):
1. **Core lesson objectives** — teach the concept through gameplay and programming in the world.
2. **Final mandatory settler request (`request-<orderId>`)** — appended as the **last objective** of Chapters 2–9, tied to a specific building and speaker. The chapter cannot finish until the mandatory request passes simulation grading.

Each mandatory request counts as solved when its isolated preview passes (`solved-preview`) **or** when it finishes live (`completed`), so a chapter never blocks waiting for real in-game night. Live payoffs and celebrations still run when real night or the next cycle arrives (no fast-forward in normal play).

### Work-Order Template Fields

Work-order templates live in `src/game/content/workOrders.ts` (core orders + registry) and `src/game/content/workOrderCatalog.ts` (extended Ch 1–9 orders). Each `WorkOrderTemplate` requires:

| Field | Meaning |
| --- | --- |
| `chapter` | Campaign chapter number (`'1'`..`'9'`). |
| `mandatory` | `true` for the single required request gating that chapter's completion; `false` for optional bonus requests. |
| `building` | Canonical `BuildingType` introduced or explained by this request (also used as the objective's map `target`). |
| `kind` | `'intro'` (introduces a building/site before it becomes critical) or `'explain'` (reveals a building rule once built). |

Additional required fields include `speaker`, `buildingType`, `concept`, `observationId`, `patterns`, `blocks`, `contractPills`, `reward`, `realWorld`, `fallback` (`kid` and `adult`, both `ar` and `en`), `celebration`, `waitingForNight`, `cooldownSeconds`, `eligible(world)`, and `grade(source, difficulty)`.

### Adding a New Settler Request

1. Add a `WorkOrderTemplate` in `src/game/content/workOrderCatalog.ts` (or `workOrders.ts`) with `chapter`, `mandatory`, `building`, `kind`, `eligible`, and simulation-based `grade`.
2. Register the template in `WORK_ORDER_TEMPLATES` in `src/game/content/workOrders.ts`. Use `getMandatoryOrderForChapter(chapter)` and `getOrdersForChapter(chapter)` to query it.
3. Add a matching proactive observation in `CAMP_VOICE_OBSERVATIONS` (`src/game/content/campVoices.ts`) so the settler speaks on their own in a **world bubble** (never duplicated into `SpeechCard` or toasts) and `world.tick()` offers the work order automatically. Keep questions routed to HUB.
4. If the request is mandatory (`mandatory: true`), append `mandatoryRequestObjective(chapter)` as the **last** entry in that chapter's `objectives` array in `src/game/content/missions.ts`. Never insert before existing objectives, because save migration depends on stable objective indices.
5. Make sure grading runs through `world.gradeWorkOrder(source)` (already wired into `runBuildingCode`, `runProgram`, and `runOrders`), never by UI bypass or exact string equality.
6. Verify with `tests/unit/part3-work-orders.test.ts`, `tests/unit/chapter-contract.test.ts`, `tests/unit/save-migration.test.ts`, and `tests/unit/game-campaign.test.ts` (including a wrong-solution test proving the chapter stays open).

## 5. Before handoff

Run from the repository root. Add tests for the new behavior, not just registry entries.

```sh
npm test -- tests/unit/chapter-contract.test.ts tests/unit/pilot.test.ts tests/unit/game-campaign.test.ts
npm run typecheck
npx playwright test tests/e2e/pilot.spec.ts tests/e2e/phase5.spec.ts
```

Run the new chapter's browser scenario too. For HUB changes run `python -m pytest tests/test_hint_ladder.py` from `ai-server` plus the affected assistant tests.

- [ ] Exercise an under-10 beginner, a returning learner and an expert. Check a failed attempt, a hint, a valid alternate solution, an unrelated actor, and save/reload.
- [ ] Report the brief, tests actually run, failures and remaining gaps. The contract test checks registration and routing. It cannot judge teaching quality or prove that a solution works.
