# REBOOT — UI / UX Specification

> **Status: PLANNING — not approved, nothing implemented.** Part of [`PRODUCTION_ROADMAP.md`](PRODUCTION_ROADMAP.md). Based on design [Revision 5](../design/GAME_DESIGN_PLAN.md).
> Colors come from the locked palette (`src/style/tokens.json`) and from lifted UI variants of its hues (§3), plus one UI-only hue (violet, knowledge). The tech plan T8 exception (`tech-cyan` in 2D UI) still applies, now limited to HUB, rewind and build previews.

## 1. Design language: "bright workshop" (Revision 3 of the UI direction)

> **Superseded (2026-12-07, after the first playtest):** the screen UI now follows the **"field kit"** direction in [`docs/style/UI_STYLE_GUIDE.md`](../style/UI_STYLE_GUIDE.md): cream ink-outlined cards, steel frames and recoloured Kenney UI Pack 2.0 buttons, modelled on the reference branch `feat/playable-gameplay-systems` but using the 3D palette. Where this section and §8 disagree with the style guide, the style guide wins. The history below is kept for context.
>
> **Revision note (2026-12-07):** two earlier directions were rejected. The dark steel style (plates, chamfers, stencils) was too harsh. The light "field equipment" style (beige panels, screws, bevels) was still too rigid and retro, and had too much beige and grey. The UI is now **softer, more colorful and more polished**: deep blue-teal glass panels, large soft corners, color-coded icons and tactile, satisfying controls. It matches the 3D art through shared palette hues (teal trim, amber equipment, rust, slate blue), not by imitating equipment hardware. Direction test: [`mockups/ui-direction-test-02.png`](mockups/ui-direction-test-02.png).

The UI should feel **inviting, lively and well made**, like a modern, polished builder game: clear at a glance and pleasant to touch. It must not look childish or cartoonish (no thick black outlines, no bouncy candy buttons, no comic fonts), and it must not look like a website (no flat cards on white, no hairline grey dividers, no text-link actions).

| Principle | What it means | What to avoid |
| --- | --- | --- |
| **Soft shapes** | Panels with large radii (14–16 px at 1080p), pill-shaped chips and resource counters, rounded square tool buttons. No screws, rivets, bevels or hardware details | Chamfers, screws, plates, heavy bevels; sharp web cards |
| **Colored, not grey** | Panels are a **deep blue-teal glass** (about 90% opaque) that reads well over the sunny terrain. Color does the work: every resource, tool and Library category has its own color and icon | Large beige or grey surfaces; monochrome UI |
| **Expressive color system** | UI colors are brighter "lifted" versions of the palette hues (§3), so the UI matches the world's colors while staying lively on screen | Off-palette saturated primaries; neon |
| **Attractive icons** | Simple filled white pictograms on **colored round or rounded-square badges** with a subtle inner highlight and depth (§8). Icons carry meaning before text | Line icons from web libraries; engraved fantasy icons; emoji |
| **Satisfying interactions** | Buttons have a soft depth edge and press down 2 px with a click; hover lifts and brightens; counters roll up; progress bars fill smoothly; knowledge unlocks get a glowing banner and a chime; a completed objective ticks with a small check animation | Bounce, squash and stretch, confetti, screen shake |
| **Code on a dark screen** | The editor is a darker inset screen inside the panel, with friendly syntax colors (teal keywords, amber commands, coral numbers) and an amber current-line bar | Retro CRT, scanlines, green-on-black terminal |
| **Diegetic anchoring** | World-space UI (name pills, status dots, "?" markers, ghosts) is attached to the object; the screen UI uses the same IDs and colors (CART-1) | Floating generic tooltips with no link to the world |
| **Calm density** | Few, large, clear elements; progressive disclosure; panels collapse | Dashboards full of numbers |

**Asset packs serve the identity, not the other way round.** The Kenney UI packs (CC0, local) are used only where a part fits after recoloring: cursors, target brackets, toggles, sliders and placeholder click sounds. Their panels and buttons are **not** used; panels, buttons, chips, header styles and icons are our own, built in CSS/SVG to this spec.

**Mood reference board** (deliverable UI-00): polished modern builder and management game interfaces with colored icon badges and soft glass panels, friendly wayfinding and signage color systems, and well-designed product UIs with tactile controls. It must be checked against the 3 master screenshots.

## 2. Typography

All fonts below are under the SIL Open Font License or CC0; OFL fonts ship with their license text. Exact families are confirmed in deliverable UI-01.

| Role | Proposed font | Notes |
| --- | --- | --- |
| Small headings and category labels | A rounded geometric display face. Candidates to compare in UI-01: **Kenney Future** (CC0, local), Exo 2 (OFL), Nunito Black (OFL) | ALL CAPS, tracked +6%; short labels only. Mixed-case bold body font is used for titles |
| UI body and titles | A friendly humanist sans: **Nunito Sans** or **IBM Plex Sans** (OFL), compared in UI-01 | 15 px minimum at 1080p; scalable to 200%. Titles bold, mixed case |
| Code editor, terminal, IDs | IBM Plex Mono or JetBrains Mono (OFL) | Ligatures off; 16 px default |
| Accessibility option | A dyslexia-friendly font toggle (e.g. Atkinson Hyperlegible, OFL) | Applies to body and code |

## 3. Color roles (screen UI)

UI colors are **lifted variants of palette hues**: the same hue as the world token, raised in lightness and saturation for screen use. The hex values are the direction-test values and are confirmed (with contrast checks) in UI-01.

| Role | Based on token | UI value (test) | Use |
| --- | --- | --- | --- |
| Panel glass | `steel-dark` + `solar-blue` + `accent-teal` hues | `#1E3442` at ~90% | All panels |
| Inset / code screen | same, darker | `#14232D` | Editor, inset lists, HUB messages |
| Text / secondary text | `concrete-light` | `#F5F2EA` / `#AFC3C8` | Body / labels (contrast ≥ 7:1 on panel glass, to verify) |
| Running / OK / Supplies | `accent-teal` | `#5DB3A6` | Status OK, running programs, Supplies |
| Attention / selected / Power | `safety-amber` | `#F2B544` | Warnings, primary buttons, focus ring, current line, Power |
| Error / Repair Kits | `accent-rust` | `#E0754E` | Errors, failed statements, Repair Kits |
| Materials / build tools | `wood-crate` | `#C08A5A` | Materials, construction |
| People / roster | `solar-blue` | `#5A8FD0` | Settlers, roster |
| Run / success | `selection-green` | `#6CCB6A` | Run button, mission complete |
| Knowledge / Library | new UI hue (violet), no world token | `#9C8CE0` | Library, new-knowledge banners, concept icons |
| HUB / rewind / hologram | `tech-cyan` | `#4FD1E5` | HUB identity, rewind "viewing history" frame, build previews |

**Where these live:** the lifted UI colors are not world tokens. They live in a UI theme file next to the T3 `feedbackColors.ts`; the locked `tokens.json` is unchanged. **Violet is the one new hue** (for knowledge); it appears only in 2D UI, never on 3D assets, and needs your approval as part of D-17.

**Colorblind safety:** every status also has a **shape** cue: running = ▶ triangle, paused = ‖ bars, error = ◆ diamond with "!", warning = ▲ triangle, offline = ○ empty circle. There are colorblind palette options for deuteranopia, protanopia and tritanopia.

## 4. Screen map

```text
Boot/Splash → Title ─┬─ New Game → (Intro cinematic) → In-Game
                     ├─ Continue / Load → In-Game
                     ├─ Settings
                     ├─ Knowledge Library (read-only, unlocked entries)
                     └─ Credits / Quit
In-Game ─┬─ HUD (always)
         ├─ Terminal (code editor + debugger)       [object control panels]
         ├─ Knowledge Library (full screen)          [hotkey L]
         ├─ Programs panel / Roster panel            [P / R]
         ├─ Build menu + placement                   [B]
         ├─ Dialogue                                 [talk to survivors]
         ├─ Mission briefing / debrief / checkpoint
         ├─ Travel screen (map trigger, Act 3+)
         └─ Pause menu → Settings / Save / Load / Library / Quit
```

## 5. Screens and components

Each screen lists its contents, interactions and priority. The mockups (§10) cover the P0 and P1 screens.

### 5.1 Front end

| Screen | Contents | Interactions | Priority |
| --- | --- | --- | --- |
| **Boot / splash** | REBOOT logo with a soft glow over a slow pan of the dark valley; "MERIDIAN systems offline" line; loading progress as a terminal boot log | Any key skips after the first run | P1 |
| **Title** | Live in-engine background (the dark valley; lit if a save exists). Menu as a vertical **plate stack**: Continue, New Game, Load, Library, Settings, Credits, Quit | Keyboard, mouse; Continue focused by default | P1 |
| **Save slots** | 3 manual slots + autosave; each shows a **settlement thumbnail**, act and mission, playtime, date | Load, overwrite confirm, delete confirm | P1 |
| **Settings** | Tabs: Gameplay, Graphics, Audio, Controls, Accessibility, Language | Apply/revert; defaults per tab | P1 |
| **Credits** | Scrolling over the living settlement; includes **third-party license attributions** | Skip | P3 |

### 5.2 In-game HUD (always visible, minimal)

| Element | Position | Contents | Priority |
| --- | --- | --- | --- |
| **Resource bar** | Top center | Materials, Supplies, Repair Kits (count + trend arrow); **Power** as a supply/demand bar (kW used / kW available, amber when > 90%, rust when over) | P0 |
| **Clock and speed** | Top right | Day, time; Pause, 1×, 2×, 3× buttons; paused state shows a full-width thin amber border | P0 |
| **Mission tracker** | Top left | Current mission title, 1–3 objectives with check states, optional objective (efficiency) dimmed | P0 |
| **Alerts feed** | Right edge | Stacked alert plates (error/warning/info) with icon, object ID and a short message; click = jump camera; auto-collapse after a few seconds unless an error | P0 |
| **Selection inspector** | Bottom left | Selected object: name and ID, portrait or icon, status, **current program + current line**, contents (cargo, storage fill), buttons: *Open code*, *Follow*, *Repair* (if applicable) | P0 |
| **Command bar** | Bottom center | Hero actions in context: Interact, Repair, Shut down, Build (B), Library (L), Programs (P), Roster (R) | P0 |
| **Region/compass mini-map** | Bottom right (optional) | Simplified top-down view of the current map with alert pins; can be toggled | P2 |
| **Hint line (HUB)** | Above command bar | One short HUB line during onboarding or hints; dismissible | P0 |

### 5.3 Terminal: code editor and debugger (the core screen)

It opens at an object's control panel, from the inspector *Open code* button, or from the Programs panel. It takes about 40% of the screen on the right, and the world stays visible on the left. It can be maximized.

| Region | Contents | Priority |
| --- | --- | --- |
| **Header band** | Object/group name and ID (e.g. `CART-1` or `ALL HAULERS`), program name, status lamp, close | P0 |
| **Editor** (CodeMirror 6) | Line numbers; syntax colors per concept family (from the UI style guide); **current-line highlight** as an amber bar; error lines with a rust gutter marker; inline diagnostics as small rounded notes under the line with *Quick fix* | P0 |
| **Autocomplete popup** | Only learned keywords, this object's commands and reachable world names; each item has a one-line description; "not yet known" items show a lock and a hint about where to learn them | P0 |
| **Debug toolbar** | **Run ▶, Pause ‖, Step ⤓, Rewind ⤒, Restart ↺**, history position "statement 37 / 200" with a small history scrubber line (step-by-step, not timeline scrubbing) | P0 |
| **Watch panel** | Variables (name, value, changed-this-step highlight) and the object state (position, cargo, target, last result) | P0 |
| **Problem panel** | Current problem in plain words + *Show me* (camera) + *Explain* (HUB) + Library link | P0 |
| **HUB strip** | Opt-in hint button (nudge → stronger hint → solution only on explicit request) | P1 |
| **Templates / examples** | Insert menu: learned templates and Library examples | P1 |
| **Explain statement** | Hover a line → one-sentence explanation | P1 |
| **Group assignment** | Assign this program to: this object / all of type / tag / selection; list of members | P1 |
| **Shared functions** | Sidebar list of shared functions; click to open in a tab | P2 |

**Rewind presentation:** while rewound, the editor is tinted with a thin cyan frame and the label "VIEWING HISTORY". The watch shows past values. In the world, a translucent **ghost** of the object appears at its past position with past cargo, and the real object stays dimmed in place. Leaving history (Step forward to the present, Run, or Esc) returns to the live view.

### 5.4 Knowledge Library (full screen)

| Region | Contents | Priority |
| --- | --- | --- |
| **Index** | Sections: Concepts (9), Commands (per machine/building), Blueprints, Insights, Archive. Each entry shows state: unknown (silhouette + "where to find" hint), new (dot), read | P0 (concepts) / P1 |
| **Entry page** | Title band; short explanation; **diagram** (simple illustration); syntax block; examples (Insert into editor); common mistakes; "More" (depth forms, unlocked after core use); related insights | P0 |
| **Search** | Full-text search across unlocked entries | P1 |
| **Archive reader** | MERIDIAN memos, emails and logs with distinct document templates (memo, email, system log) | P2 |
| **Unlock moment** | When knowledge is earned: a short banner animation in the HUD ("NEW KNOWLEDGE: Loops"), sound, and a button to open | P0 |

### 5.5 Panels

| Panel | Contents | Priority |
| --- | --- | --- |
| **Programs panel** | Every program: name, assigned objects (count + icons), status (running/paused/error), last error; hover = highlight objects in the world; click = open the terminal | P1 |
| **Roster panel** | Tabs: People, Machines, Buildings. Each row: icon/portrait, name, role, status, current task or program line; click = focus; double-click = follow; filters (errors only, idle) | P1 |
| **Build menu** | Categories (Power, Storage, Production, Utilities, Housing, Network); each building card shows a cost, a footprint, requirements (blueprint, power) and locked state | P1 |
| **Placement mode** | Footprint grid overlay, valid (teal) / invalid (rust) hologram, rotate (R), cost preview, cancel (right click / Esc) | P1 |

### 5.6 Dialogue and story

| Screen | Contents | Priority |
| --- | --- | --- |
| **Dialogue box** | Bottom-center plate; speaker portrait (left) and name plate; text with typewriter reveal (instant with setting); *Continue*; occasional 2–3 response choices (tone only, no branching consequences in v1); log button | P1 |
| **HUB messages** | Distinct style: no portrait, the cyan HUB badge, a cyan-edged message bubble on the inset screen color, a soft chime | P0 |
| **Dialogue log** | Scrollable history of the session's dialogue | P2 |
| **Cinematic overlay** | Letterbox bars, subtitles, skip hold-to-confirm | P1 |

### 5.7 Mission flow

| Screen | Contents | Priority |
| --- | --- | --- |
| **Briefing** | Mission plate, who asked (portrait), goal in one sentence, optional efficiency goal; *Start* | P1 |
| **Debrief** | What changed in the settlement (before/after counters), knowledge earned, optional goals achieved (efficiency stars), *Continue* | P1 |
| **Checkpoint / failure** | Calm, non-punishing: what went wrong in one line, *Retry from checkpoint*, *Keep playing* (if soft failure), *Library* | P1 |
| **Act title card** | Act number and name over an in-engine establishing shot | P2 |

### 5.8 Travel (Act 5 only, after the self-sufficiency check)

| Screen | Contents | Priority |
| --- | --- | --- |
| **Travel map** | Stylized region map (hand-painted, palette); Home Valley and Relay Station; route with travel time and Supplies needed; **self-sufficiency checklist** (each item ticks green as the settlement meets it) and truck readiness check | P2 |
| **Travel transition** | Truck on the road (in-engine or illustrated); "home status" summary during transit | P2 |
| **Away status** | While away: compact home-status plate in the HUD (resources, alerts from home) | P2 |

### 5.9 Pause menu

Resume, Save, Load, Library, Settings, Controls reference, Quit to title, Quit. Opening it pauses the simulation; the background is a dimmed world. **P1.**

## 6. World-space UI

| Element | Description | Priority |
| --- | --- | --- |
| Selection ring | Existing `selection-green` ring, scaled per footprint | P0 |
| Hover outline | Brighter ink outline on the hovered object | P0 |
| **Name labels** | Plate label above the object (`CART-1`, `GENERATOR`, `MARA`): on hover/selection; toggle "always show machines" | P1 |
| **Status light** | Physical light bar on machines and building status indicator nodes (`state_status_indicator` exists): teal running, amber waiting, rust error, off when offline | P0 |
| **Problem marker** | "?" plate above a stopped object, pulsing; click opens the problem | P0 |
| **Program target line** | Thin dashed line from the machine to its current target while selected or debugging | P0 |
| **Rewind ghost** | Translucent cyan copy at the historical position (see §5.3) | P0 |
| **Storage / tank level** | Small segmented gauge on the warehouse and water tank (also physical fill props) | P1 |
| **Placement grid and hologram** | See build mode | P1 |
| **Interaction prompt** | Small key hint near the hero when near an interactable ("E: Open control panel") | P0 |

## 7. Interaction design

### 7.1 Input mapping (keyboard + mouse; remappable)

| Action | Default |
| --- | --- |
| Move hero / interact | Left click (ground / object) |
| Select object | Left click; Shift = add; drag box = select machines |
| Camera pan | WASD / arrow keys / edge pan (toggle) / middle-drag |
| Camera rotate | Q / E (45° snaps, matching the isometric presets) |
| Zoom | Mouse wheel |
| Pause | Space |
| Speed | 1 / 2 / 3 |
| Open code of selection | Enter or C |
| Library | L |
| Programs / Roster / Build | P / R / B |
| Run / Step / Rewind / Restart (in terminal) | F5 / F10 / Shift+F10 / Ctrl+F5 (alternatives shown in the toolbar tooltip) |
| Focus hero | H (double = follow) |
| Next alert | Tab |
| Cancel / back | Esc / right click |

Controller support is **not planned for v1**: the core activity is typing code.

### 7.2 Interaction rules

- **Every action is reachable by mouse**, and every frequent action also has a key.
- **Feedback within 100 ms:** sound + visual for every click, run, step and error.
- **No modal dead-ends:** Esc always backs out; the world stays visible behind the terminal.
- **Programs are editable while paused** (decision); the editor auto-pauses on open (setting: off by default for experienced players).
- **Camera never moves without consent,** except *Show me* and *Follow*, which the player triggers.
- **Undo/redo** in the editor (standard); destructive actions (delete save, delete program) confirm.

## 8. Icon set

Style spec (revised for the "bright workshop" direction): a 24 px grid, also drawn at 48 px. **Simple, rounded, filled white pictograms on colored badges** (circle for resources and status, rounded square for tools and categories). Each badge has a subtle top highlight and a soft bottom depth edge, matching the buttons. Each family has its own badge color from §3 (resources by resource, tools by function, Library concepts violet). Standalone small icons (inside text or buttons) are the white or colored glyph without a badge. Friendly and readable, never cartoonish (no faces, no thick black outlines) and never thin web line icons. Candidate bases to evaluate in UI-07: Kenney Game Icons and Board Game Icons (CC0, online, not yet downloaded), redrawn to this one style; game-icons.net (CC BY 3.0, with credits) only for shapes those lack.

| Family | Icons (approx.) | Count |
| --- | --- | --- |
| Resources | Materials, Supplies, Repair Kits, Power (+ low/over states) | 6 |
| Status | Running, paused, error, warning, offline, waiting, done | 7 |
| Debug | Run, pause, step, rewind, restart, watch, history, show me, explain, quick fix | 10 |
| Concepts | Sequence, Loops, Conditionals, Events, Variables, Functions, Lists, Error handling, Messages | 9 |
| Entry types | Concept, Command, Blueprint, Insight, Archive, unknown/locked | 6 |
| Roles | Hero, foreman, technician, elder, specialist, settler | 6 |
| Machines | Hauler, Lifter, Truck, MERIDIAN unit | 4 |
| Buildings | Hub, generator, solar, substation, warehouse, workshop, water station, shelter, gate, comm tower, relay, construction | 12 |
| Commands | Go to, pick up, drop, wait, pause/resume building, open/close, send, produce, repair, charge, etc. | ~25 |
| Alerts | Shortage, overload, stuck, blocked path, full storage, error, knowledge unlocked, mission update | 8 |
| Menu / system | Save, load, settings, audio, graphics, controls, accessibility, language, quit, close, back, search, filter, follow, focus | ~16 |
| Map / expansion / travel | Home, expansion zone, claim zone, Relay, route, truck | 6 |

**Total: about 120.**

## 9. Accessibility (UI-specific)

- Text scaling from 100% to 200%, with layouts tested at each step.
- **Contrast:** body text ≥ 7:1 and large text ≥ 4.5:1 on the panel base, verified per color pair.
- Colorblind modes (3) + shape cues for every status.
- Reduced motion: no scanlines, no shake, no typewriter, minimal pulsing.
- Full keyboard navigation of menus and panels, with a visible focus ring (amber rounded outline).
- Remappable keys.
- Dyslexia-friendly font option; adjustable code font size and line spacing.
- **Editor screen-reader basics:** ARIA labels on toolbar and panels; diagnostics readable as text. Full screen-reader play is out of scope for v1 and is listed as a known limitation.
- Subtitles for every cinematic line, with speaker names.
- No information carried only by sound.

## 10. UI mockups to produce (deliverables)

| ID | Mockup | Fidelity | Needed before |
| --- | --- | --- | --- |
| UI-00 | Mood board | Collage | M0 (pre-production) |
| UI-01 | Type and color sheet (fonts, sizes, color roles, contrast checks) | Final spec | M0 |
| UI-02 | **Component sheet**: panel, tactile button (states: idle, hover, pressed, disabled), icon badge, resource pill, chip, tab, toggle, slider, list row, alert banner, tooltip, dialogue box, scrollbar | High | M0 |
| UI-02b | **Interaction and feedback sheet**: timings and easing for hover, press, open/close, counter roll-up, bar fill, objective tick, knowledge-unlock banner; paired UI sounds; reduced-motion variants. Delivered as a short clickable prototype or video | High | M0 |
| UI-03 | **In-game HUD** over a real game screenshot (prototype map) | High | M0 |
| UI-04 | **Terminal: editor + debugger** in 3 states: editing with autocomplete, running with current line, rewound with ghost and watch | High | M0 |
| UI-05 | **Knowledge Library**: index + one concept entry page | High | M0 |
| UI-06 | Selection inspector + problem report + world-space labels and "?" | High | M0 |
| UI-07 | Icon style sheet: 20 icons across families | High | M0 |
| UI-08 | Title screen + pause menu + settings (one tab) | Medium | M1 |
| UI-09 | Dialogue box with portrait + HUB message variant | High | M1 |
| UI-10 | Build menu + placement | Medium | M1 |
| UI-11 | Programs panel + roster panel | Medium | M2 |
| UI-12 | Briefing, debrief, checkpoint | Medium | M2 |
| UI-13 | Travel map + away status | Medium | M3 (only if the map trigger fires) |
| UI-14 | Save slots + credits | Low → final | M6 |

Mockups are made at 1920×1080 and checked at 1280×720 and 2560×1440. They're reviewed side by side with the master screenshots so the UI and world read as one game.

## 11. UX acceptance criteria

- First-time players find **Open code**, **Run** and **Step** without help in the prototype tests (≥ 7 of 8 players).
- No player opens the Library more than twice without finding what they need (observed).
- HUD occupies **≤ 15%** of the screen area at 1080p when no panel is open.
- Every P0 and P1 screen passes the accessibility checks in §9.
- The UI style review passes: reviewers shown in-game screenshots describe the UI as part of the same world as the 3D art; no "website", "retro" or "childish" impression in prototype feedback.
- Prototype testers rate the look and feel of the UI as inviting (median ≥ 4/5), and describe interactions as responsive.
