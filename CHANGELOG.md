# Changelog

All notable changes for Phases 1–4 in `REbuilt-main2` (`REbuilt-main`).

## Phase 1: Controls and IDE
- **Removed 3D click-to-insert:** Removed the `editorInsert` intercept in `src/game/scene/GameCanvas.tsx` `select()` so clicking 3D entities always selects them instead of injecting text. In-IDE insert buttons (Snippets, Toolbox, Library) remain intact.
- **Unified `closeTerminal()`:** Added `closeTerminal(nextSelection?)` in `src/game/ui/actions.ts` and wired it to entity selection changes and empty-ground left-clicks in `GameCanvas.tsx`, as well as terminal close buttons.
- **Stable CodePane key:** Changed `<CodePane key={...} />` in `src/game/ui/Terminal.tsx` from `${program.id}-${program.source.length === 0 ? 'empty' : 'doc'}` to `program.id` so clearing the editor no longer unmounts or loses focus.
- **Camera controls (`src/game/scene/RtsCamera.tsx` & `src/game/ui/Panels.tsx`):**
  - Added left-button drag pan with `DRAG_THRESHOLD = 6` px (`leftDragPan: true` by default in `src/game/store.ts`), cancelling entity/ground selection clicks when `e.delta > 6`, and setting `cursor: grabbing` during drag.
  - Ignored drag during placement mode (`!st.placing`).
  - Kept middle-button drag pan (`button === 1`).
  - Added `Shift+drag` camera rotation.
  - Updated scroll wheel to zoom toward the cursor's screen position.
  - Added smooth damping on pan (`14`), zoom (`10`), and azimuth (`8`).
  - Added **Left-drag to pan camera** toggle in `SettingsPanel` alongside **Move the camera at screen edges** (`edgeScroll: false` by default).

## Phase 2: Code Repository and Saving
- **Extended `Program` (`src/game/sim/types.ts` & `src/game/sim/world.ts`):** Added `scope`, `updatedAt`, `description`, `pinned`, and `isTemplate`.
- **Global Script Vault (`src/game/content/scriptVault.ts`):** Added `localStorage`-backed Script Vault (`reboot-script-vault-v1`), shared across chapters and Free Play, with 500ms debounced auto-save (`scheduleVaultAutoSave`).
- **Rebuilt `P` Panel (`src/game/ui/Panels.tsx`):** Converted `ProgramsPanel` into a two-tab **Code Repository**:
  - **Saved Scripts:** Filter (`All`, `Machines`, `Buildings`), search, `+ New`, Pin, Rename, Duplicate, Delete, quick preview, and `Assign to` selector.
  - **Active Devices:** Lists every programmable machine and operational programmable building with its active script and `Find` / `Code` actions.
- **Terminal Save Controls (`Terminal.tsx` & `BuildingTerminal.tsx`):** Added `Saved / Unsaved` status pill, `Save`, and `Save As` buttons backed by `scriptVault.ts`.
- **Safe `applyLesson()` (`src/game/content/missions.ts`):** Saves non-template player code to the Script Vault and displays a toast notice before loading a lesson template.

## Phase 3: UI Layout and Responsiveness
- **CSS Layout & Tokens (`src/game/ui/game.css` & `src/game/GameApp.tsx`):**
  - Added `--topbar-h: 4.3rem` CSS variable and replaced hardcoded `5.2rem` top offsets.
  - Combined `MissionTracker` and `Inspector` into `.hud-left` with `max-height` and internal scrolling.
  - Removed duplicate `.speech`, `.terminal`, and `.bcard-head` rules; fixed corrupted UTF-8 comment markers; aligned new rule colors to `var(--ui-*)` tokens.
  - Added `@media (max-width: 1366px)` and `@media (max-width: 1024px)` breakpoints.
- **Compact `TopBar` (`src/game/ui/Hud.tsx`):** Streamlined resource pills and moved secondary stats (`Tier`, `Workers/Beds`, `Mood`) into a tooltip and expandable details popover.
- **Collapsible `LessonCoach` (`Terminal.tsx` & `BuildingTerminal.tsx`):** Added `Show tip / Hide tip` toggle and ensured `.code-pane` / `.cm-editor` receives `flex: 1 1 60%; min-height: 60%`.

## Phase 4: Systems Depth & Balance (`src/game/sim/defs.ts`, `src/game/sim/world.ts`, `src/game/ui/Hud.tsx`)
All tuning constants live in `BALANCE` in `src/game/sim/defs.ts`:
- **Food yield:** `waterSuppliesPerWorkerPerDay`: `30` → `13` (with `supplyPerSettlerPerDay: 6`, 1 Farm = 26/day for 3–4 settlers, 2 Farms = 52/day for 8–10, 3–4 Farms = 78–104/day for 15+).
- **Water capacity network:** Added `waterPumpBaseCapacity: 8` (unmanned), `waterPumpWorkerBonus: 12` (`20` with a worker), `waterDemandPerFarm: 8`, `waterDemandPerSettler: 1`. Farms scale by `water.pressure = min(1, produced / demand)`. Added Water meter (`L`) to `TopBar` next to Power.
- **Solar day/night cycle:** Added `solarDayStartHour: 6`, `solarDayEndHour: 18`, `solarNightFactor: 0.25` (20 kW by day, 5 kW at night).
- **Logistics input/output buffers:** Added `bufferCapacity: 14`, `logisticsFromChapter: 5`. From Chapter 5+, Farms buffer output (`supplies`) and Workshops buffer input (`materials`) and output (`repairKits`) up to `14`, pausing production when output is full until hauled.
