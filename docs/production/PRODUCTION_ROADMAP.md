# REBOOT — Production Roadmap (Current State → Release)

> **Status: PLANNING — FOR REVIEW. Nothing in this roadmap is approved or implemented.** No implementation starts until the user approves the complete plan.
> Written 2026-12-07 at commit `e0390ce`. It builds on and preserves every decision in:
> - [`docs/design/GAME_DESIGN_PLAN.md`](../design/GAME_DESIGN_PLAN.md) (Revision 5), the design authority;
> - [`docs/tech/TECH_IMPROVEMENT_PLAN.md`](../tech/TECH_IMPROVEMENT_PLAN.md) (T1–T10).
>
> **Companion documents:**
> - [`ASSET_INVENTORY.md`](ASSET_INVENTORY.md): exists, modify, missing, sourcing, concept art.
> - [`UI_UX_SPEC.md`](UI_UX_SPEC.md): screens, HUD, menus, icons, interactions, mockups.
> - [`AUDIOVISUAL_SPEC.md`](AUDIOVISUAL_SPEC.md): animation, VFX, lighting, cinematics, dialogue, music, SFX.
> - [`NARRATIVE_AND_CONTENT.md`](NARRATIVE_AND_CONTENT.md): story bible, missions, progression, balancing.

## 1. Agreed decisions (preserved)

| Area | Decision |
| --- | --- |
| Story | Recent collapse (3 weeks); MERIDIAN faulty update; the Cascade as antagonist; fixed protagonist (name deferred) who signed off on the update |
| Challenges | Bugs, faulty logic, system failures, edge cases; no natural disasters; no weapons or combat; not every mission has a threat |
| Programming | One English-like language (**REBOOT Script**) with real terminology; one editor with helpers and docs; no cards and no audience modes |
| What is programmable | **Functional** buildings and machines only (design §4.1 test); no arbitrary limits; defaults, group programs, shared functions |
| Concepts | 9 fundamentals, each core-first with depth later; advanced concepts spaced out by practice missions; finale introduces nothing new |
| Debugging | Run, Pause, Step, Rewind (execution history, no world restore), Restart, watch |
| Knowledge | Knowledge Library earned from survivors, reverse engineering, exploration and problem-solving; no decoding costs |
| Resources | Materials, Supplies, Repair Kits, Power |
| Machines | Acquired by recovery, repair and manufacturing |
| Characters | No arbitrary count limits |
| Maps | Home Valley with its surrounding expansion zones, plus one Relay Station map; **map development deferred until a mission needs it** (Revision 5) |
| Early game | Stays in the starting settlement and its surroundings; focus on building, expansion, resources, automation and local learning (Revision 5) |
| Knowledge location | Every concept and all story-critical knowledge is earned locally; no travel is needed to learn (Revision 5) |
| Open play | Missions start when the player is ready; settlement tiers, settler requests, expansion zones, local puzzles; free play after the ending (design §3.1) |
| UI direction | "Bright workshop": soft, colorful, polished; no screws, bevels or retro hardware (UI_UX_SPEC §1; decision D-17) |
| Pausing | Pause any time, including while programming |
| Travel | Only once, in Act 5, after a self-sufficiency check; the settlement keeps running while away |
| Hardware | Requirements set by prototype testing |
| Prototype | Must validate **enjoyment**, not just learning (design §12.4) |
| Production rules | 2-gate asset approvals, locked style, no history rewrite without approval, LFS limits verified first |

## 2. Roadmap at a glance

```mermaid
flowchart LR
  A[Phase A<br/>Plan approval] --> B[Phase B<br/>Pre-production<br/>M0]
  B --> C[Phase C<br/>Prototype M1]
  C -->|Go| D[Phase D<br/>Vertical slice M2]
  C -->|Iterate / Pivot| C
  D --> E[Phase E<br/>Act 2 M3]
  E --> F[Phase F<br/>Act 3 expansion M4]
  F --> G[Phase G<br/>Act 4 M5]
  G --> H[Phase H<br/>Act 5 + content complete M6]
  H --> I[Phase I<br/>Alpha → Beta polish M7]
  I --> J[Phase J<br/>Release candidate & launch]
  J --> K[Phase K<br/>Post-launch]
```

| Phase | Milestone | Duration (est.)* | Key output | Exit gate |
| --- | --- | --- | --- | --- |
| A | — | now | Approved complete plan | User approval |
| B | M0 | 2–3 wks | Clean foundation + approved pre-production deliverables | Pre-production review |
| C | M1 | 5–6 wks | Playable fun-validation prototype | Prototype go/pivot (design §12.4) |
| D | M2 | 6 wks | ~60-min polished vertical slice | Slice review + 2nd playtest round |
| E | M3 | 5 wks | Act 2 | Act review |
| F | M4 | 6 wks | Act 3: expansion zones on the home map (first map trigger), settlement tiers and requests | Act review |
| G | M5 | 5 wks | Act 4 | Act review |
| H | M6 | 6–7 wks | Act 5: comm tower, Messages, travel + Relay Station map (second trigger), ending, free play: **content complete** | Content-complete review |
| I | M7 | 6–8 wks | Alpha → Beta: polish, performance, accessibility, localization (if approved) | Beta sign-off |
| J | RC | 2–3 wks | Release candidate, store assets, launch | Release sign-off |
| K | — | ongoing | Patches, feedback | — |

*Estimates assume a small team (1–2 developers with AI assistance, plus contracted art/audio as needed). They are re-estimated at every phase gate.

## 3. Phases in detail

Each phase lists its **dependencies**, **workstreams**, **deliverables**, **priority** and **acceptance criteria**. Asset batches B0–B6 are defined in [`ASSET_INVENTORY.md`](ASSET_INVENTORY.md) §6.

### Phase A: Plan approval (now)

| | |
| --- | --- |
| Depends on | — |
| Deliverables | This roadmap + the 4 companion docs + design Rev 4 + tech plan |
| Acceptance | User approves the complete plan, or requests revisions |

### Phase B: Pre-production (M0)

**Goal:** stable technical ground, and **every design and visual decision needed for the prototype made and approved before any game code is written.**

| Workstream | Work | Depends on |
| --- | --- | --- |
| Tech cleanup | T1 pin Kiln; T2 doc drift + rule consolidation; T3 colors; T4 Zustand; T5 game/previewer entries + game build; T6 step 1 LFS limit check → report → user go/no-go; T7 prototype tier docs; T8 UI style guide; T9 library list; T9b map deferral | Plan approval |
| Design specs | N-01 story bible; **N-02 REBOOT Script language spec v0.1**; N-03 economy spreadsheet v0; **prototype scenario script** (M1 content: map area, objects, bugs, objectives) | Plan approval |
| Visual direction | UI-00 mood board; UI-01 type/color; UI-02 components; UI-02b interaction and feedback; UI-03 HUD; UI-04 terminal (3 states); UI-05 Library; UI-06 inspector + world labels; UI-07 icon style sheet; CA-01 machine livery; CA-02 building states; CA-03 hero sheet; CA-05 HUB identity; CA-12 VFX style sheet | UI style guide (T8) |
| Asset review | Gate 2 decisions on the hero + Mara/Teo/Ruth (D-07 character style), Hauler, resource kit | — |
| Test planning | Recruit 8 playtesters (3 non-programmers, 3 learners, 2 experienced); prepare the survey and observation sheet | Design §12.4 |
| Process | Asset batch B0 Gate 1 references; KILN progress file practice; definition of done (§6) | — |

**Pre-implementation approval set:** everything marked ★ in §4 must be approved before Phase C starts.

**Acceptance criteria:**

- All checks green (typecheck, lint, test, pipeline:validate, build); the previewer behaves identically to before.
- The game build entry exists and contains only Game Ready runtime assets.
- Every ★ deliverable is approved by the user.
- The LFS decision is recorded.

### Phase C: Prototype (M1), fun validation

**Goal:** answer "Is REBOOT fun to play?" (design §12.3–12.4).

| Workstream | Work | Depends on |
| --- | --- | --- |
| Simulation core | New serializable game state (resources, buildings, machines, settlers, time); replaces the `LivingWorldSim` demo entities (T9c); keep A* | B |
| REBOOT Script v0.1 | Parser (Sequence, Loops core + `while`, Conditionals); interpreter (statement-level, tick-driven, deterministic, step cap); diagnostics with quick fixes | N-02 |
| Debugger | Run/Pause/Step/Rewind (execution history)/Restart; watch | Interpreter |
| Editor | CodeMirror 6: autocomplete (learned only), diagnostics, current line, debug gutter | UI-04 |
| Gameplay | Hero control; interact; shut down/repair; place 2–3 buildings; power; settlers arrive and react; Cart-1 + generator with buggy default programs; 1 legacy bug, 1 edge case, 1 system failure | Scenario script |
| UI | HUD (resources, clock, mission tracker, alerts, inspector, command bar), terminal, Library v0 (3 concept entries), world labels and "?" markers, ghost | UI-02…UI-06 |
| Assets | B0 batch (gray boxes allowed where missing, marked "UNAPPROVED" per T7) | B0 Gate 1 |
| Audio | Placeholder UI and machine sounds (Kenney CC0) | — |
| Measurement | Performance capture on test machines; instrumented metrics (time to first program, stuck time, hint and debug usage, voluntary play, quit points) | — |
| Playtest | 8 players, 30–40 min each, observed; survey | Recruitment |

**Acceptance criteria (go):** the design §12.4 criteria:

- median fun ≥ 4/5 in every group;
- ≥ 6 of 8 want the next mission;
- most keep playing voluntarily;
- non-programmers complete the bug fix + supply loop unaided.

UX criteria UI-UX §11 must also be met: ≥ 7 of 8 find Open code, Run and Step unaided.

If the criteria are missed: **iterate** (up to 2 extra rounds, about 2 weeks each) or **pivot** the affected area, then retest.

### Phase D: Vertical slice (M2)

**Goal:** Prologue + Act 1 (missions P, 1.1–1.3) at **release quality**, about 60 minutes.

| Workstream | Work | Depends on |
| --- | --- | --- |
| Content | Missions P–1.3 with dialogue; HUB onboarding; Library entries (Sequence, Loops, construction) | C go |
| Systems | Mission system + checkpoints; save/load (localStorage); group programs; programs panel; roster; build menu + placement; settler autonomy v1; morale | C |
| Presentation | Opening and Hub-boot cinematics (sequencer); dialogue UI with portraits; title, pause and settings menus; time of day (if D-12 approved) | UI-08…UI-10 |
| Assets | Batch B1 (cast portraits, settlers, salvage node, gate, water tank, repair VFX, ~80 icons, UI kit v1); B2 Gate 1 starts | B1 approvals |
| Audio | Main theme + Home Valley sparse/growing + stingers (commission or fallback); ambience; final UI SFX | D-13 |
| Accessibility | Text scaling, colorblind modes, remapping, reduced motion, subtitles | UI §9 |
| Quality | Minimum hardware spec set from measurements; performance budget per quality preset | C measurements |
| Playtest | Round 2 with 8 **new** players | — |

**Acceptance criteria:**

- The slice is playable start to finish with no blockers.
- The M1 fun results are repeated with new players.
- Average mission length is 15–25 minutes.
- No P0/P1 accessibility gaps.
- The art review passes against the master screenshots.
- A minimum spec is documented.

### Phase E: Act 2 (M3), legacy code and failures

| Workstream | Work |
| --- | --- |
| Content | Missions 2.1–2.4; Teo arc; insights (polling vs events, off-by-one) |
| Systems | Faults system (data-driven legacy bugs, failures, edge cases); default programs for all functional buildings; Events; Variables (core); repair of machines; group programs v2 |
| Assets | B2: lifter, substation breaker states, overload VFX, gate animations |
| Audio | Tension layer; building SFX set |
| Parallel | B3 Gate 1 starts (expansion-zone kit; **CA-08 expansion-zones concept once the map trigger is confirmed**) |

**Acceptance:**

- Act 2 is playtested (≥ 5 players).
- Concepts are introduced per the gradual rules (design §6.3); comprehension checks pass.
- Fault scenarios are reproducible headlessly.

### Phase F: Act 3, expansion (M4)

| Workstream | Work |
| --- | --- |
| **Map trigger check** | Confirm Act 3 needs more space than the existing map's central area, then extend the **home map** with expansion zones (design §9). If the zones fit on the existing terrain, use it and defer again |
| Systems | Expansion zones (claiming, power lines, zone depots); settlement tiers and settler requests at full scope; optional zone puzzles; Functions (core) |
| Content | Missions 3.1–3.3; first archive fragments; 2–3 zone puzzles; 6–10 settler requests |
| Assets | B3: salvage yard and its MERIDIAN office, fields, river pump station, old depot, outer gate, pylons, Hub archive room |
| Audio | Expansion music layer; zone ambiences |

**Acceptance:**

- The valley plays as one larger settlement at Act 3 scale within the performance budget.
- In playtests, players spend time between missions building and improving on their own (≥ 25% of play time self-directed) and describe the open play as enjoyable.
- Expansion-zone art passes the style review.

### Phase G: Act 4 (M5)

| Workstream | Work |
| --- | --- |
| Systems | Lists (core); manufacturing; Error handling (core) |
| Content | Missions 4.1–4.3; reverse-engineering mission; the archive reveal (understood by ≥ 80% of testers) |
| Assets | B4: workshop production states, the MERIDIAN unit, manufacturing VFX |

**Acceptance:** Act 4 is playtested; advanced concepts are spaced as designed; the reverse-engineering mission is solvable with Step/Rewind alone (no hints) by experienced testers.

### Phase H: Act 5 + content complete (M6)

| Workstream | Work |
| --- | --- |
| **Map trigger check** | The Relay Station is the only new map; build it small, for missions 5.3–5.4 only |
| Systems | Messages (core); self-sufficiency check; travel and background simulation of home while away; depth puzzles (deadlocks, race conditions) as optional content; free play mode |
| Content | Missions 5.1–5.4; finale; credits |
| Assets | B5: comm tower states, one-lane river bridge, truck, travel screen, Relay Station map kit, message pulse, propagation finale VFX, finale music |

**Acceptance (content complete):**

- The whole campaign is completable.
- The journey works while home keeps running (the home result is the same whether simulated in the background or fully).
- All missions pass headless solvability tests.
- No placeholder assets remain in the release build.

### Phase I: Alpha → Beta (M7), polish

| Workstream | Work |
| --- | --- |
| Polish | Juice pass (feedback timing, transitions), animation and VFX polish, audio mix |
| Balance | Economy tuning with telemetry and headless runs; difficulty curve |
| Performance | Hit the budget on the minimum spec (draw calls, frame time, memory); LOD/instancing only where measured (T10) |
| Accessibility | Full checklist (UI §9) audit |
| Localization | If approved: string freeze, i18next, translation, layout checks |
| QA | Full regression; save compatibility; edge-case and bug bash |
| Writing | Copy-edit of all dialogue and Library text |

**Acceptance (Beta):**

- 0 known blockers; ≤ 10 known minor bugs.
- Performance budget met on the minimum spec.
- Accessibility audit passed.
- External beta playtest (≥ 15 players): completion rate ≥ 70% for Act 1, fun ≥ 4/5.

### Phase J: Release candidate and launch

| Workstream | Work |
| --- | --- |
| Build | Release build (game entry only, Game Ready assets only); versioning; checksums |
| Platform | Web release (e.g. itch.io); optional desktop wrapper (decision D-15) |
| Legal | **Third-party notices** (all CC BY credits, OFL font licenses, music credits); privacy note (no data leaves the device unless the player exports a report) |
| Store / marketing | Key art (CA-11), logo, 6–8 screenshots, 60–90 s trailer (in-engine capture), store text, press kit |
| Support | Bug report export (local log file), FAQ, known issues |

**Acceptance:**

- RC passes the full regression twice.
- Store assets are approved.
- License attributions are complete and verified against `assets/catalog`.

### Phase K: Post-launch

Patches from feedback, free play improvements, optional extra puzzles, localization additions. New content is planned only after launch data.

## 4. Pre-implementation deliverables (approve before Phase C)

★ = must be approved before any game implementation (Phase C) begins.

| ID | Deliverable | Owner area | ★ |
| --- | --- | --- | --- |
| PLAN | This complete plan (roadmap + 4 specs + design Rev 4 + tech plan) | All | ★ |
| N-01 | Story bible (6–8 pages) | Narrative | ★ |
| N-02 | REBOOT Script language spec v0.1 (M1 concepts, vocabulary, diagnostics style, 20 examples) | Design | ★ |
| N-03 | Economy model v0 (spreadsheet) | Design | |
| N-04 | **Prototype scenario script** (area of the existing map, objects, buggy programs, objectives, success metrics) | Design | ★ |
| UI-00 | Mood board | UI | ★ |
| UI-01 | Type and color sheet with contrast checks | UI | ★ |
| UI-02 | Component sheet | UI | ★ |
| UI-02b | Interaction and feedback sheet (motion + UI sounds) | UI | ★ |
| UI-03 | HUD mockup | UI | ★ |
| UI-04 | Terminal mockups (edit / run / rewind) | UI | ★ |
| UI-05 | Library mockup | UI | ★ |
| UI-06 | Inspector + world-space UI mockup | UI | ★ |
| UI-07 | Icon style sheet (20 icons) | UI | ★ |
| T8 | UI style guide (incl. tech-cyan screen exception) | UI | ★ |
| CA-01 | MERIDIAN machine livery and fault states | Art | ★ |
| CA-02 | Building state sheet | Art | ★ |
| CA-03 | Hero character sheet + portrait | Art | ★ |
| CA-05 | HUB identity | Art | ★ |
| CA-12 | VFX style sheet (debug VFX at minimum) | Art | ★ |
| D-07 | Character style decision (keep Quaternius-based vs custom base) | Art | ★ |
| TEST | Prototype test plan + recruited testers | Production | ★ |
| LFS | LFS limits report + user decision | Tech | (needed before migrating, not before Phase C) |

Later deliverables (CA-04, CA-07…CA-11, UI-08…UI-14, music brief) are approved **one phase before they are needed** (see ASSET_INVENTORY §5 and UI_UX_SPEC §10).

## 5. Dependency map (critical path)

```mermaid
flowchart TD
  PLAN[Plan approved] --> T[Tech cleanup T1–T9]
  PLAN --> N02[Language spec N-02]
  PLAN --> T8[UI style guide T8]
  T8 --> UIM[UI mockups UI-00..07]
  PLAN --> CA[Concept art CA-01/02/03/05/12]
  N02 --> PARSER[Parser + interpreter]
  T --> GAMEENTRY[Game entry T5]
  GAMEENTRY --> STATE[Game state T9c]
  STATE --> PARSER
  PARSER --> DEBUG[Debugger]
  UIM --> EDITOR[Editor + HUD]
  DEBUG --> PROTO[M1 prototype]
  EDITOR --> PROTO
  CA --> B0[Asset batch B0]
  B0 --> PROTO
  PROTO --> GATE{Fun validation}
  GATE -->|go| SLICE[M2 vertical slice]
  SLICE --> ACTS[M3–M6 acts]
  ACTS --> POLISH[M7 polish]
  POLISH --> RELEASE[Release]
```

**Critical path:** plan approval → language spec → game state → interpreter → debugger → prototype → fun validation → slice.

Art and UI run in parallel and must land before prototype playtesting.

## 6. Definition of done

These apply to every feature, at every phase.

- Code: typecheck, lint, unit tests, `pipeline:validate` and build pass; `src/sim` stays React/Three-free; no hard-coded colors.
- Gameplay: a headless test covers the feature or mission; it is deterministic.
- UI: matches the approved mockup and style guide; passes the accessibility checks; has keyboard access.
- Assets: Gate 1 + Gate 2 approved; within budget; in the catalog with provenance and license; optimized GLB.
- Audio: on the correct mix bus; loudness checked.
- Text: string IDs, no hard-coded copy; copy-edited before Beta.
- Docs: README, pipeline docs and the design plan updated when behavior or workflow changes.

## 7. Testing and QA strategy

| Level | What | When |
| --- | --- | --- |
| Unit | Parser (phrasing, synonyms, diagnostics), interpreter (determinism, stepping, step cap), execution history, economy formulas, save serialization | Every change |
| Headless scenario | Every mission's reference solution + "hand only" run; fault scenarios; background simulation equivalence | Every change to sim/content |
| E2E (Playwright) | Boot → title → new game; open code → run → step → rewind; save/load; per-act smoke | Daily / per milestone |
| Visual regression | Screenshot comparisons of key views (HUD, terminal, Library, world states) | Per milestone |
| Performance | Scripted camera fly-throughs; frame time, draw calls, memory per preset | Per milestone; budgets from M2 |
| Accessibility | Checklist audit (UI §9), contrast tooling, keyboard-only run | M2, M7 |
| Playtests | M1 (8), M2 (8 new), per act (≥ 5), Beta (≥ 15) | Phase gates |
| Bug bash | Focused sessions on saves, travel, edge-case code | M4, M7 |

**Bug severity:**

- **Blocker:** progression or save loss.
- **Major:** wrong behavior with a workaround.
- **Minor:** cosmetic.
- **Polish:** a nice-to-have.

## 8. Optimization plan

- **Measure first** (architecture principle). Budgets are set at M2 from M1 data (decision: hardware by testing).
- **Likely levers, applied only if measured:**
  - instancing of repeated props (already used);
  - LOD for distant buildings;
  - merging static geometry per map chunk;
  - an outline technique check (T10);
  - particle caps per preset;
  - texture atlasing and KTX2 (deferred technology).
- **Simulation:** the interpreter step cap; background simulation at a reduced tick rate for away maps.
- **Load:** lazy-load the editor and Library; stream map assets per map; release build excludes review assets (T5).

## 9. Risk register

| Risk | Impact | Likelihood | Mitigation |
| --- | --- | --- | --- |
| Programming feels like homework | High | Medium | Fun-first M1 validation; iterate/pivot gate; strong world payoff |
| English-like parser ambiguity frustrates players | High | Medium | Small vocabulary; strict-where-it-matters diagnostics; parser test corpus from playtest transcripts |
| Character art does not meet the style bar | Medium | Medium | D-07 decision in pre-production; custom base character fallback |
| Asset licensing problems | High | Low | Import gate records license; reject unverified packs (ASSET_INVENTORY §2); notices file |
| Scope growth (maps, content) | High | Medium | Map trigger rule; guardrails (design §12.5); phase-gate re-estimation |
| Performance on low-end machines | Medium | Medium | Budgets from measurement; quality presets |
| Repo size growth | Medium | High | LFS (after limit verification); release build excludes review assets |
| Solo/small-team bandwidth | High | Medium | Batch art production one phase ahead; commission audio; cut optional content first |

## 10. Open decisions

| ID | Decision | Needed by |
| --- | --- | --- |
| D-07 | Character style: keep Quaternius-based characters or custom base | Phase B |
| D-11 | One nature family (custom Kiln vs Quaternius) | Phase D |
| D-12 | Time-of-day lighting (extends locked lighting tokens via a separate presets file) | Phase D |
| D-13 | Soundtrack: commission vs licensed library | Phase D |
| D-14 | Verify the license of the local `Textured Models` building pack | Only if the pack is used (Old City is out of v1; possible expansion-zone ruins) |
| D-15 | Release platforms: web only, or web + desktop wrapper | Phase I |
| D-16 | Localization languages (if any) for v1 | Phase H |
| D-17 | UI direction: confirm the "bright workshop" look (soft, colorful glass panels, icon badges) and the new UI-only violet hue for knowledge (see UI_UX_SPEC §1–3, `mockups/ui-direction-test-02.png`) | Phase B (before UI-01…UI-07) |
| D-18 | Old City: drop from v1 (recommended; the campaign no longer needs it) or keep as optional post-launch expedition content. *Note (2026-12-10):* a cutscene-only city set is approved for the opening film; it is not a playable area and does not change this decision | Phase K |
| — | Protagonist name (deferred) | Before Phase D dialogue lock |
