# Recent Updates & Playtest Summary (`feat/chapter-clarity`)

This document summarizes the gameplay review, smart-target automation features, and playtest overhaul currently on branch `feat/chapter-clarity`.

---

## 1. Full Campaign Playthrough & Non-Tech Player Review (Chapters 1–9)

A full end-to-end browser playthrough (`http://localhost:5173/game.html`) was completed from Chapter 1 through Chapter 8 and into Chapter 9 (`Free Play · Full Valley`), finishing all settlement requests, building the **Comm Tower**, and unlocking all **31/31** Toolbox commands.

### Key UX & Pacing Findings
- **Early-game repetition:** Having to manually rewrite `go to <specific pile>` and `go to <specific building>` every time a pile emptied or a new building was placed slowed down early-game momentum.
- **Partial construction drop crash:** Because buildings with costs like `6`, `10`, `14`, or `18` Materials are not multiples of Cart-1's `4`-unit cargo capacity, the final `drop all` on a construction site previously failed once the site reached `100%` of its required Materials.
- **UI/IDE friction surfaced for non-programmers:**
  - Runtime error banners overlapping `Run / Pause / Step / Stop` controls in text mode.
  - Code editor height collapsing when multiple alerts stacked vertically.
  - Tight building placement causing `"Nothing here can take the cargo"` delivery blocks.
  - Top-right HUD and bottom dock occluding controls on narrower viewports.

---

## 2. Smart Navigation Targets (`scraps` & `building site`)

Implemented in `src/game/sim/world.ts`, `src/game/ui/Terminal.tsx`, `src/game/content/toolbox.ts`, `src/game/content/library.ts`, `src/game/content/missions.ts`, and tested in `tests/unit/game-campaign.test.ts`:

- **Automatic nearest scrap (`scraps`):**
  - `resolvePlace('scraps', from)` (with aliases `'scrap'` and `'nearest scrap'`) dynamically selects the **nearest non-empty `materials` resource node** relative to the machine's current position, skipping depleted piles while any materials pile still has stock.
- **Automatic construction delivery (`building site`):**
  - `resolvePlace('building site', from)` (with alias `'construction site'`) dynamically selects the **nearest active construction site that still needs Materials** (`state === 'construction' && delivered < required`).
  - **Seamless store fallback:** When no construction site currently needs Materials (e.g., inside a `repeat forever:` loop right after a building finishes), `go to building site` falls back to `nearestAccepting(m, 'materials', 'store')` (such as the Hub or Warehouse) instead of crashing. If all stores are also full, it fails cleanly with `'No building site needs Materials right now, and storage is full.'`
  - **Safe partial construction/repair drops:** In `tickMachineAction` (`case 'drop'`), dropping into a `construct` or `repair` target when `put < amount` (leaving leftover cargo on the machine) now completes as `'done'` rather than raising a full-storage error. Store deliveries (`mode === 'store'`) preserve the full-storage error behavior.
  - **Smart sensing:** Checking `building site is empty` / `building site is full` or `materials in building site` no longer throws when no construction site is currently placed.
- **Editor, Cards, Toolbox & Campaign Integration:**
  - `placeNames()` exposes `'scraps'` and `'building site'` for Card Editor dropdowns, Toolbox place chips, and CodeMirror autocomplete (`learnedCompletions` in `src/game/ui/Terminal.tsx`).
  - `scriptPlaces()` validates smart-target aliases in static analysis (`analyze` and `runProgram`).
  - Updated Toolbox (`go` item), Library (`commands` page), and Chapter 5 hints/tips (`missions.ts`) to surface `scraps` and `building site`.
  - Added 3 unit tests under `Smart targets (scraps & building site)` in `tests/unit/game-campaign.test.ts`.

---

## 3. Controls, Code Repository, UI Layout & Balance Overhaul (Phases 1–4)

Detailed in [`CHANGELOG.md`](../CHANGELOG.md) and [`KNOWN_ISSUES.md`](./KNOWN_ISSUES.md):

- **Phase 1 — Controls & IDE (`GameCanvas.tsx`, `RtsCamera.tsx`, `Terminal.tsx`, `Panels.tsx`, `actions.ts`, `store.ts`):**
  - Removed 3D click-to-insert intercept so clicking 3D entities always selects them.
  - Unified `closeTerminal()` across selection changes and ground clicks.
  - Stabilized `<CodePane key={program.id} />` so clearing code no longer unmounts/blurs the editor.
  - Added left-button drag panning (`DRAG_THRESHOLD = 6` px, configurable in Settings), `Shift+drag` rotation, cursor-centered wheel zoom, and smooth camera damping.
- **Phase 2 — Global Script Vault & `P` Repository (`src/game/content/scriptVault.ts`, `Panels.tsx`, `Terminal.tsx`, `BuildingTerminal.tsx`, `missions.ts`):**
  - Added `localStorage`-backed Script Vault (`reboot-script-vault-v1`) shared across chapters and Free Play with 500ms debounced auto-save.
  - Rebuilt the `P` panel into a two-tab **Code Repository** (**Saved Scripts** + **Active Devices**).
  - Added `Saved / Unsaved`, `Save`, and `Save As` controls in machine and building terminals, and preserved player code in the vault before `applyLesson()` loads lesson templates.
- **Phase 3 — UI Layout & Responsiveness (`game.css`, `Hud.tsx`, `GameApp.tsx`, `Terminal.tsx`, `BuildingTerminal.tsx`):**
  - Added `--topbar-h`, unified `.hud-left` scrollable container, cleaned duplicate CSS rules, and added `1366px` / `1024px` responsive breakpoints.
  - Compacted `TopBar` with secondary stats moved to tooltip/popover, and made `LessonCoach` collapsible (`Show tip / Hide tip`) while guaranteeing `.code-pane` minimum height.
- **Phase 4 — Systems Depth & Balance (`defs.ts`, `world.ts`, `Hud.tsx`, `tests/unit/game-balance.test.ts`):**
  - Tuned Farm food yield (`waterSuppliesPerWorkerPerDay: 13`, `supplyPerSettlerPerDay: 6`).
  - Added a Water capacity & pressure network (`water.produced`, `water.demand`, `water.pressure`) with a Water (`L`) HUD meter.
  - Added a Solar day/night output cycle (`solarDayStartHour: 6`, `solarDayEndHour: 18`, `solarNightFactor: 0.25`).
  - Added Chapter 5+ input/output buffers (`bufferCapacity: 14`, `logisticsFromChapter: 5`) for Hydro Farms and Workshops.

---

## Verification

Verified on `C:\Users\pc\OneDrive\Desktop\REbuilt-main2\REbuilt-main`:
- `npm run typecheck` — passed
- `npm run lint` — passed
- `npm run test` — **12** test files, **92/92** tests passed
- `npm run build` — passed
