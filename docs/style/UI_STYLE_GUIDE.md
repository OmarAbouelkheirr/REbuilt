# REBOOT — UI Style Guide (T8)

Screen-space UI only. The 3D style lock ([`VISUAL_STYLE_LOCK.md`](VISUAL_STYLE_LOCK.md), `tokens.json`) is unchanged and still governs everything in the world. Status: **working draft, "field kit" direction** (UI direction revision 4, after the 2026-12-07 playtest). The colors below are in use in the vertical slice and still need your review before any lock (decision D-17).

**Direction in one line:** soft, friendly and tactile, like the reference branch (`feat/playable-gameplay-systems`), but with every hue taken from the 3D palette: warm concrete-cream cards with ink outlines, steel-dark frames, and glossy buttons from a ready-made pack.

## 1. Sources of truth

| What | Where |
| --- | --- |
| UI colors | [`src/style/uiTheme.ts`](../../src/style/uiTheme.ts) (`UI_THEME`), published as CSS variables `--ui-<name>` |
| Buttons, checkboxes, font | [`src/game/ui/kit/`](../../src/game/ui/kit/): Kenney UI Pack 2.0 (CC0, licence in `KENNEY_LICENSE.txt`), recoloured by [`scripts/build-ui-kit.mjs`](../../scripts/build-ui-kit.mjs) |
| Icons | [`src/game/ui/Icons.tsx`](../../src/game/ui/Icons.tsx): one hand-drawn SVG set, theme colours only |
| Game stylesheet | [`src/game/ui/game.css`](../../src/game/ui/game.css): uses `var(--ui-*)` only |
| 3D feedback colors | [`src/style/feedbackColors.ts`](../../src/style/feedbackColors.ts) |

ESLint blocks raw `#RRGGBB` literals in `src/**` outside `src/style/**`: new colors go into a theme file first. To change a button colour, edit the ramp in `build-ui-kit.mjs` and rerun it with the path to the extracted Kenney pack.

## 2. Surfaces and shape

| Element | Rule |
| --- | --- |
| Card (goal card, inspector, sheets, speech, toasts) | `--ui-card` cream, 2.5 px ink outline, radius 14 px, 4 px `--ui-card-shade` depth edge underneath |
| Frame (command bar, code device) | `--ui-frame` steel, ink outline, inner top highlight, dark depth edge |
| Code screen | `--ui-inset` near-black with an inset shadow, mono font, light code text |
| Header ribbon | Solid role colour (amber goals, blue offers, teal free play) with outlined display text |
| Buttons | Kenney glossy 9-slice: `.kit` (rectangle) and `.kit-sq` (square) in amber, cream, teal, rust, blue, green, steel |
| Never | Glass blur, hairline grey dividers, screws or rivets, raw web-blue focus rings |

## 3. Color roles

| Role | Variable | Used for |
| --- | --- | --- |
| Primary action, attention, power | `--ui-amber` | Main buttons, goal ribbon, coach arrows, power meter |
| Run, OK, Food | `--ui-teal` | Run button, Repeat block, Food |
| Close, errors, Repair Kits | `--ui-rust` | Close buttons, errors, "?" markers |
| Materials, construction | `--ui-wood` | Materials, costs, construction bars |
| People, info, offers | `--ui-blue` | Settlers, new-chapter offers, info toasts |
| Done | `--ui-green` | Ticks, completed goals |
| Knowledge | `--ui-violet` | Library and its unlock banner (UI-only hue, D-17) |
| HUB | `--ui-cyan` | HUB's badge, rewind |

Each role has `-light` and `-dark` partners for fills and text. **Shape cues (colorblind safety):** running = round teal dot, idle = amber dot, error = rust diamond, broken = empty ring. Status is never color alone.

## 4. Typography

| Role | Font |
| --- | --- |
| Titles, buttons, numbers, labels | **Fredoka** (SemiBold 600 / Bold 700, OFL, bundled in `src/game/ui/fonts/`) |
| Body | **Nunito** (600–800, OFL, bundled in `src/game/ui/fonts/`), fallback Segoe UI / system sans |
| Code | JetBrains Mono / Cascadia Mono / Consolas |
| Easy-read option | Verdana with wider letter and word spacing |

Light text on coloured surfaces gets an ink outline (`--ink-text`). Base size 15 px at 1080p, scaled by the Text size setting (85–140%).

## 5. Icons

32 px grid, two-tone fills from the theme with a 2.2 px ink outline and one light highlight stroke. Resources, buildings, tools, program verbs (go to, pick up, drop, wait, say), media controls and story items share the one style. Building cards use the building's icon on a sky-to-ground tile.

## 6. Teaching UI

| Element | Behaviour |
| --- | --- |
| Goal card | The current goal is large with its icon and a one-click button; finished goals shrink to ticks; hint and "show me" are square buttons |
| Coach mark | A bouncing amber arrow and pulse on the HUD button the goal needs; it disappears once that step is done |
| Speech card | One short line with portrait; a thin timer shows when it advances; click to skip; never blocks play |
| Program cards | One card per line of code, coloured stripe by kind (place rust, cargo wood, other blue), the running card lights up and shifts; Repeat wraps the list with a teal bracket |
| Library replay | Code on the left with the running line, a small map with the machine moving, a caption naming the concept |

## 7. Editor syntax colors

| Token | Variable | Example |
| --- | --- | --- |
| Keyword | `--ui-syn-keyword` (bold) | `repeat`, `while`, `if` |
| Command | `--ui-syn-command` | `go to`, `pick up`, `drop all` |
| Number | `--ui-syn-number` | `3` |
| Text | `--ui-syn-string` | `"Hello"` |
| Comment | `--ui-syn-comment` (italic) | `# MERIDIAN…` |

Line states: current line = amber bar + ▶; rewind line = cyan bar + ▶; error line = rust bar + "?" badge.

## 8. Motion

Hover lifts 1 px; press moves down 2 px. Panels pop in 8 px over 0.2 s; toasts drop in over 0.25 s; bars ease over 0.4 s. Coach marks and new-feature tabs pulse. "Reduce motion" turns all animation and transitions off.

## 9. Open items (need your review)

1. Approve or adjust the UI colours (D-17).
2. Fonts (UI-01): keep Kenney Future for display; choose whether to add an OFL body font (download needs your OK).
3. Optional: real 3D thumbnails of each building on the build cards (the reference branch renders them), instead of icons.
