# REBOOT — Technical Improvement Plan

> **Status: APPROVED FOR PLANNING ONLY — NOT IMPLEMENTED.**
> Approved as plan content on 2026-12-07. **No work may start until the user explicitly approves the complete plan**: this document plus [`docs/design/GAME_DESIGN_PLAN.md`](../design/GAME_DESIGN_PLAN.md).
> Written against commit `e0390ce`. Until implementation, [`TECH_STACK.md`](TECH_STACK.md) and [`ARCHITECTURE.md`](ARCHITECTURE.md) describe the *current* state; they are updated as each item below ships.

These items are scheduled in Phase B (M0) and Phase C (M1) of [`docs/production/PRODUCTION_ROADMAP.md`](../production/PRODUCTION_ROADMAP.md).

## Constraints for implementation

- Preserve existing functionality, assets and the locked visual identity. No visual output may change unless the user says so.
- Never rewrite Git history without explicit user approval.
- Verify Git LFS storage and bandwidth limits *before* any migration (item T6).
- After each item run `typecheck`, `lint`, `test`, `pipeline:validate` and `build`, and check the result visually in the previewer.

## Summary

| # | Item | Type | Milestone | Risk |
| --- | --- | --- | --- | --- |
| T1 | Pin the Kiln version | Dependency | M0 | Low |
| T2 | Fix documentation drift and consolidate rule files | Docs / workflow | M0 | Low |
| T3 | Move hard-coded colors into style constants | Code | M0 | Low |
| T4 | Move previewer UI state to Zustand | Code | M0 | Medium |
| T5 | Separate game and previewer entries; game build ships runtime assets only | Build | M0–M1 | Medium |
| T6 | Git LFS for binaries (forward-only) and untrack Kiln lock files | Repo | M0 | Medium |
| T7 | Add a prototype tier to the approval workflow | Workflow | M0 | Low |
| T8 | Write a UI style guide | Docs | M0 | Low |
| T9 | Adjust the planned-library list | Stack | M0 (docs) | Low |
| T9b | Defer map development until a mission needs it (trigger-based) | Scope | M0 (docs) | Low |
| T9c | Execution history for Step / Rewind; serializable state for saves | Architecture | M1 | Low |
| T10 | Code health: shared building loader, lazy loading, outline performance check | Code | M1 | Medium |

---

## T1 — Pin the Kiln version

- **Finding:** `package.json` declares `"@instruktlabs/kiln": "latest"`. The installed and locked version is `1.10.1`. A fresh install could pull a newer engine and break the workspace, its skills or the MCP server.
- **Change:** set `"@instruktlabs/kiln": "1.10.1"` (exact) and regenerate the lock entry without changing anything else. Future upgrades follow Kiln's `kiln-init --check` / `--upgrade` procedure.
- **Done when:** `npm ci` reproduces `1.10.1`, and `npm run kiln:status` and `kiln:check` pass.

## T2 — Fix documentation drift and consolidate rule files

Fix the drift:

| File | Fix |
| --- | --- |
| `README.md`, `docs/pipeline/PRODUCTION_PHASES.md` | Phase 3 has **22** catalog assets, not 11 |
| `.cursor/rules/project-core.mdc` | Replace the stale "Phase 1 and Phase 2 assets are in review" with a short **Project State** section, updated each milestone |
| `.cursor/rules/visual-style.mdc` | "4 master reference images (01–04)" → **3** (01–03), matching `style-lock.json` |
| `assets/briefs/p2-central-hub.md` | Gate 1 status line → approved, matching the catalog |
| `docs/PRODUCTION_PHASES.md` vs `docs/pipeline/PRODUCTION_PHASES.md` | Merge into one roadmap driven by the game design plan; keep catalog phase IDs; add a mapping from old work packages to phase IDs |

Consolidate the rules:

- `.cursor/rules/*.mdc` stays the single source of truth. Every `.agents/rules/*.md` becomes a pointer only. Today `docs-protocol.md` duplicates its content and is the one that drifted.
- Kiln-managed files (`AGENTS.md`, `CLAUDE.md`, `START.md`, `skills/kiln-*`) are not touched.

## T3 — Move hard-coded colors into style constants

- **Finding:** about 35 color literals in `src/` bypass the tokens. Most equal palette values; seven do not:

| Value | Used for | File |
| --- | --- | --- |
| `#B5BFC7`, `#8A6A58`, `#A83A1E` | Inactive and damaged visual-state tints | `previewer/SceneCanvas.tsx` |
| `#4B4E4B` | Outline ink blend | `render/outlines.ts` |
| `#9E9789` | Building pad skirt | `world/LivingWorldScene.tsx`, `world/Phase2WorldPreviewOverlay.tsx` |
| `#FFBA49` | Spark particles | `world/LivingWorldVfx.tsx` |
| `#6E6A58` | Grid cell lines | `previewer/SceneCanvas.tsx` |

- **Change:**
  1. Literals that equal palette values are replaced by `getPaletteHex(...)` lookups. The output is identical.
  2. The seven non-palette values move unchanged into a new, separate module, `src/style/feedbackColors.ts`, for state, VFX and UI feedback colors.
- **Why a separate module:** `src/style/tokens.json` is hash-locked by `docs/style/style-lock.json` and drives the generated Kiln style header. Leaving it untouched means no lock update, no style re-sync and no effect on existing asset approvals.
- **Guard:** add an ESLint rule (`no-restricted-syntax` on hex string literals in `src/`, with the token modules as the only exception), so drift cannot return.
- **Done when:** the grep for color literals in `src/` returns only the token modules, and screenshots of world, combined and single modes match before and after.

## T4 — Move previewer UI state to Zustand

- **Finding:** `src/previewer/App.tsx` holds 32 `useState` hooks, many initialized from URL flags. Zustand is installed but unused.
- **Change:** create one `src/previewer/previewerStore.ts` covering:
  - mode, location, filters, camera preset and its trigger
  - display toggles, quality preset, visual state and clip
  - turntable, side-by-side, and the selected asset and entity
  - URL-flag parsing, moved into the store's initializer

  The `liveSim` reference and HUD pulse stay local or in refs, since per-frame and simulation state never goes into Zustand.
- **Preserve:** every URL flag (`mode`, `loc`, `asset`, `previewGlb`, `previewName`, `state`, `clip`, `graybox`, `clean`, `p2preview`, `p3preview`), the `reboot-quality-preset` localStorage key and the Space-to-pause shortcut.
- **Done when:** behavior is unchanged in all three modes, and existing e2e tests pass plus a new e2e covering URL flags.

## T5 — Separate the game and previewer entries and builds

- **Finding:** there is a single app, and `dist/` ships **157 MB of models**, including every `wip-*` and review GLB, plus 27 MB of catalog media. The JavaScript is a single 1.58 MB chunk.
- **Change:**
  - **Vite multi-page:** `index.html` stays the previewer; add `game.html` with `src/game/main.tsx`. Both share `src/render`, `src/world`, `src/sim` and `src/style`. `src/game/` is created only when M1 starts, to avoid an empty placeholder.
  - **Two builds:**
    - `build:previewer`, unchanged: everything, for asset review.
    - `build:game`: copies only `public/models/runtime/**`, the required textures and the runtime manifest. A build check fails if any `wip-*` or `review/` URL is referenced.
  - The dev server serves both pages.
- **Done when:** the previewer build is identical to today's; the game build contains only Game Ready runtime models.

## T6 — Git LFS (forward-only) and Kiln lock files

**Findings:**

- 545 GLB files tracked in Git, with a 136.7 MiB pack.
- 584 tracked `.kiln/` files, including `.kiln/review/.locks/*`.
- The remote is GitHub (`origin`); `git-lfs 3.7.1` is installed locally.
- The working tree holds roughly 157 MB in `public/models`, 282 MB in `assets` and 89 MB in `.kiln`.

**Step 1 — verify limits (mandatory, before anything else):**

- Confirm the current GitHub LFS storage and monthly bandwidth quota for this account from GitHub's official documentation and the account's billing page.
- Estimate needs: current binary size, expected growth per milestone, and bandwidth per clone or CI fetch.
- Report the result to the user and **wait for a go/no-go decision**.

**Step 2 — forward-only migration, only after go:**

- Add `.gitattributes` tracking `*.glb`, `*.png`, `*.webp`, `*.jpg` and `*.ktx2` through LFS.
- Convert the current files with `git add --renormalize` in a **new commit**. Past commits are left untouched.
- Note: this caps future growth but does **not** shrink existing history. Shrinking history requires `git lfs migrate import`, which rewrites history and needs separate explicit approval.

**Step 3 — lock files:**

- Add `.kiln/review/.locks/` to `.gitignore` and run `git rm --cached` on them. This removes them from the index only, not from history and not from disk.
- First confirm with Kiln's documentation that these are transient runtime files.

**Hash safety:** catalog approvals hash file *contents*. LFS stores the same bytes in the working tree, so run `pipeline:validate` after the change to confirm every approval still verifies.

## T7 — Prototype tier in the approval workflow

- **Problem:** the two human gates are correct for shipping, but they block fast gameplay prototyping with gray boxes or not-yet-approved assets.
- **Change:**
  - **Dev builds** (`dev`, prototype missions) may load gray boxes and `Awaiting Model Approval` assets. They are marked with a visible "UNAPPROVED" badge in debug views.
  - **The game release build** (T5) accepts only `Game Ready` runtime assets, and this is enforced by the build check.
  - Gate 1 and Gate 2 rules for *producing* and *publishing* assets are unchanged.
- **Docs:** update `docs/pipeline/ASSET_PIPELINE.md`, `.cursor/rules/asset-creation.mdc` and `.agents/skills/reboot-asset-workflow/SKILL.md`.

## T8 — UI style guide

- **Gap:** the style lock covers 3D only. The game needs a terminal panel with the program editor, the Knowledge Library reader, HUD, roster, alerts, dialogs and icons.
- **Change:** add `docs/style/UI_STYLE_GUIDE.md`, derived from the locked palette. It covers:
  - Typography, panel surfaces (the "bright workshop" direction: deep blue-teal glass panels, lifted palette hues, see [UI_UX_SPEC §1–3](../production/UI_UX_SPEC.md)) and the editor's syntax-highlight colors per concept.
  - Focus and hover states, icon style, spacing and motion.
  - **Explicit exceptions for 2D screen-space UI only:** lifted (brighter) variants of palette hues; `tech-cyan` for HUB, rewind and build previews; and one UI-only hue, violet, for knowledge (decision D-17). None of these appear on 3D assets.
- Proposed UI colors are reviewed by the user before any lock or code change.

## T9 — Planned-library list

To be applied to `TECH_STACK.md` when implementation starts:

| Library | Decision | Reason |
| --- | --- | --- |
| EasyStar.js | **Remove from plan** | The custom A* in `src/sim/pathfinding.ts` already works and is tested |
| Chevrotain | **Remove** | REBOOT Script's English-like grammar is small; a hand-written forgiving parser gives better plain-English errors and suggestions. Built in **M1** |
| CodeMirror 6 | **Adopt in M1** (design Revisions 2–3) | The single text editor for all players: autocomplete, inline plain-English diagnostics, current-line highlight and a debug gutter for Step/Rewind. The card editor and audience modes were removed from the design |
| React Flow | **Remove** | Programs are English text, not node graphs |
| Dexie.js | **Defer** | Saves start as localStorage JSON; adopt only if size requires |
| Three.quarks, React Three Postprocessing | **Defer** | Current custom VFX and outlines fit the style; adopt only on measured need |
| Howler.js, i18next | **Keep (M7)** | As already planned |
| Zustand | **Start using (T4)** | Already installed, unused |

No new dependencies are introduced by this plan.

## T9b — Map development deferred (design Revisions 3–5)

- The campaign uses the Home Valley (with expansion zones in its surroundings from Act 3) and one separate Relay Station map reached by travel in Act 5 (design §9, Revision 5). The Old City is out of v1.
- The current procedural 560 m map in `src/world/` is a **prototype** of the Home Valley.
- **Map development stays deferred until actually needed** (user decision, 2026-12-07).
  - It is **trigger-based**: map work starts only when the next mission going into production cannot be built on an existing map. It is not scheduled to a milestone.
  - Until then, no new regions, size-specific performance tuning or art passes. M1–M3 use the existing map as it is.
- Multi-map support (map definitions, travel, background simulation) in `src/world/maps/` is built together with the Relay Station map (expected in M6). The first trigger (expected in M4) only extends the home map with expansion zones, which needs no multi-map support.

## T9c — Execution history and save state (design Revision 4)

- **Rewind uses an execution-history log, not world snapshots** (design §6.4).
  - Each program being debugged appends one small record per statement to a bounded log (default 200): the line, variable values, its object's own state and the statement's result.
  - Rewind only moves a cursor through this log for display: the editor line, watch values and a ghost marker in the world.
  - **No world state is ever restored**, so there is no snapshot system, no cross-object consistency problem and no measurable memory risk.
- **Step** runs the world until the program's next statement boundary, then pauses. **Restart** reruns the program from line 1 without touching the world.
- **Saves and checkpoints** use normal serialization at mission milestones. New simulation state should be serializable (no hidden state in closures or Three.js objects); this is needed for saving, not for Rewind.
- The existing `LivingWorldSim` is replaced by the new game-state model in M1 rather than retrofitted.

## T10 — Code health (M1)

- **Shared building loader:** template caching, the shared skirt material and the unit-box geometry are duplicated between `world/LivingWorldScene.tsx` (1,286 lines) and `world/Phase2WorldPreviewOverlay.tsx`. Extract them into one shared module and split `LivingWorldScene` into character, vehicle, building and prop files.
- **Lazy loading:** lazy-load previewer-only panels and, later, the program editor, to break up the 1.58 MB chunk.
- **Outline performance check:** silhouette outlines duplicate geometry per mesh. Measure draw calls, triangles and frame time across the test machines used in prototype testing. Hardware requirements are **determined by M1–M2 prototype testing** (user decision), not fixed in advance. Change the technique only if the measurements require it, and only with screenshots proving the look is identical.
- **Tests:** add a living-world rendering smoke e2e test before refactoring, so regressions are caught.

## Order of work (after full-plan approval)

1. T1 and T2: no runtime risk.
2. T6 step 1: verify LFS limits and report.
3. T8, T9 and T7 (docs).
4. T3, then T4, each verified with before/after screenshots.
5. T5.
6. T6 steps 2–3, after the user's go.
7. T10 and T9c, at the start of M1.
