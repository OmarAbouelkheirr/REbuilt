# REBOOT — Opening Cutscene Plan ("Three Weeks Later")

> **Status: PLAN — not approved, not built.** It refines the "Opening (60 s)" row of [AUDIOVISUAL_SPEC §4](AUDIOVISUAL_SPEC.md) and the Prologue in [NARRATIVE_AND_CONTENT §2](NARRATIVE_AND_CONTENT.md). Where they disagree, those documents win until all three are updated together.

## 1. Goal

When the player presses **New game**, a short in-engine film tells them, without a wall of text:

1. **What MERIDIAN was**: one network ran the valley's power, water, hauling and buildings.
2. **What broke**: a routine update shipped with an untested edge case, and the machines failed one after another (the Cascade). It was a bug, not a war.
3. **What is left**: people left the valley; machines still run the broken code in loops.
4. **Who you are**: an engineer who worked on MERIDIAN and has come back three weeks later. The cutscene **hints** at the sign-off but never says it; the reveal stays in mission 4.3 with Ruth.
5. **What to do now**: the Central Hub is dark. The last shot hands over to Chapter 1 ("Alone in the Dark") from the exact gameplay camera.

Target length is **40 seconds**. It is skippable at any time and can be replayed.

## 2. Rules (from the locked specs)

| Rule | Consequence for this cutscene |
| --- | --- |
| In-engine only; no pre-rendered video, no new illustration style | Every shot uses the game's scene, models, lighting rig and UI kit |
| Locked style (`src/style/tokens.json`, `docs/style/style-lock.json`) | No new colors; light changes only through the existing day/night rig and per-shot fill |
| Text-only dialogue for v1 | Subtitles with speaker names; HUB and MERIDIAN text in the terminal style |
| No villain, no combat | The Cascade is shown as systems failing, never as an attack |
| New assets need the 2-gate Kiln approval | §6 lists optional new assets; the cutscene is designed to work without them |
| Accessibility (UI_UX_SPEC) | Subtitles always on, hold-to-skip, reduced-motion variant |

## 3. What we can use today (verified in the repo)

**Buildings** (`gameAssets.json → buildings`): hub, generator, warehouse, shelter, water, workshop, solar, substation, comms, plus the procedural garage, hydro farm and floodlight meshes. All have offline and operational looks, because the game already shows power as lights on or off.

**Props**:
- `construction` site kit
- `industrial` kit (shipping containers, tanks, crates, barrels, vents, fans, cables, cones)
- `cart`: the p3 utility truck, used as the looping MERIDIAN hauler
- `resources` (scrap, ingots, PCB case, wood logs, gas can, propane, first-aid kit, loot box)
- `tools` (shovel, wrench, welder, floodlight stand, phone, backpack)
- the procedural Scout Buggy

**Characters**: 12 rigged p3 characters, among them the hero, Mara, Teo, Ruth, the operator (radio) and the scout (Nadia). **Every one has the same 12 clips**:
- `Idle_Loop`, `Walk_Loop`, `Jog_Fwd_Loop`
- `PickUp_Table`, `Walk_Carry_Loop`
- `Fixing_Kneeling`, `Interact`
- `Driving_Loop`
- `Sitting_Idle_Loop`
- `TreeChopping_Loop`
- `Idle_Talking_Loop`, `Idle_FoldArms_Loop`

**Environment**: the full terrain map, roads, nature trees, rocks and vegetation kits.

**VFX**:
- the Kenney particle pack (smoke, sparks, flares)
- `public/assets/vfx/pop_burst.png` and `star_glint.png`
- the existing VFX queue and camera shake

**Audio**:
- `ambience_day.ogg`, `ambience_night.mp3`, `generator_loop.wav`
- `boot`, `error`, `scan`, `step`, `run`, `complete`, `dialogue`

**Systems already in the game**:
- the `cinematic` store state with the `Letterbox` component
- the `opening` and `hub-boot` camera moves in `RtsCamera`
- a clock-driven light rig (dawn, day, golden sunset, moonlit night)
- the title-to-game fade

## 4. Shot list (40 seconds, 7 shots)

The film has 3 short acts. Times are cumulative. "Cam" is a **perspective** cutscene camera (see §5), not the isometric RTS camera, except in shot 7. Each act says one thing only; anything that does not serve one of the 5 goals above was cut.

### Act A — "Everything ran on MERIDIAN" (day, warm, busy) · 0:00–0:10

| # | Time | Cam | What we see (assets) | Animation | Text / sound |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:06 | Slow push-in from high over the valley to the camp | Full camp, every building operational (hub, generator, solar, water, warehouse, shelter, substation, comms); two utility trucks (`cart`) on their routes; settlers | Trucks drive; settlers `Walk_Carry_Loop`; Teo `Fixing_Kneeling` at the generator | Black fade up · `ambience_day` + `generator_loop` · caption: **MERIDIAN ran the valley. Power, water, hauling.** |
| 2 | 0:06–0:10 | Close two-shot at the hub door | The hero with the `tools` phone/terminal | Hero `Interact` at the hub panel | UI insert (§5.4): `MERIDIAN 7.4 · rollout 100% · approved by ████` (the name is redacted) · `scan` sfx |

### Act B — "The Cascade" (golden hour into night, colder) · 0:10–0:24

| # | Time | Cam | What we see | Animation | Text / sound |
| --- | --- | --- | --- | --- | --- |
| 3 | 0:10–0:17 | Same wide frame as shot 1, slow pull-back | The clock runs to dusk in one take. Sparks and a `pop_burst` on the substation, then the lights go out building by building: water → warehouse → shelter → hub screens | Light camera shake on the first spark; settlers stop and look up (`Idle_FoldArms_Loop`) | Subtitle: **One untested case. Then everything failed.** · one `error` click per building; the generator hum pitches down and stops |
| 4 | 0:17–0:24 | Top-down on the road at night | A truck drives **between two points forever**, blocking the road; behind it, settlers walk out of the valley carrying bags | Truck path ping-pongs; settlers `Walk_Carry_Loop` away | UI insert: `forever:` / `go to depot` / `go to yard` · `ambience_night` · subtitle: **People left. The machines kept running.** |

### Act C — "Three weeks later" (pre-dawn, dusty, desaturated per CA-07) · 0:24–0:40

| # | Time | Cam | What we see | Animation | Text / sound |
| --- | --- | --- | --- | --- | --- |
| 5 | 0:24–0:27 | Black | — | — | Title card: **THREE WEEKS LATER** · wind |
| 6 | 0:27–0:36 | Ground-level tracking shot, then a short crane up | Empty camp: dark hub, scattered scrap, a cold floodlight stand. The hero walks in alone and stops at the hub panel | Hero `Walk_Loop` → `Interact` | `step` sfx · hero: **"Nobody's here. And the Hub is dark."** · panel, terminal style: `HUB · backup battery: 0%` |
| 7 | 0:36–0:40 | **Match cut** to the RTS isometric camera at the hero's gameplay framing (the existing `opening` move) | The playable scene | Hero `Idle_Loop` | Letterbox opens, the HUD fades in, the Chapter 1 brief card appears. Control is handed to the player |

The sign-off hint lives only in shot 2 (redacted name) and the hero's look at the hub in shot 6. Players who reach 4.3 will remember it.

**What was cut from the earlier 85 s draft:** the road dolly, the comms-tower orbit with Ruth and Mara, the separate "lights out" montage (now inside shot 3), and the long evacuation shot (now the background of shot 4). Characters other than the hero and Teo appear only as settlers in the background, so nobody is introduced before their chapter.

## 5. Technical plan

### 5.1 A small data-driven sequencer

A new `src/game/cinematic/` folder:

```ts
interface CineKey<T> { t: number; v: T; ease?: 'linear' | 'inOut' | 'out' }
interface Cutscene {
  id: 'opening';
  duration: number;
  stage: StagePreset;                    // which buildings/props/actors exist, and their states
  camera: CineKey<{ pos: Vec3; look: Vec3; fov: number }>[];
  clock: CineKey<number>[];              // drives the existing light rig through getHour()
  actors: ActorTrack[];                  // model id, path keys, clip per segment
  power: { t: number; building: BuildingType; on: boolean }[];
  events: CineEvent[];                   // sfx, vfx, shake, subtitle, ui-insert, title-card, fade, cut
}
```

- **Pure evaluator** `sampleCutscene(cs, t)` → camera pose, hour, actor transforms and clips, active subtitle. It is plain TypeScript and unit-tested like the sim.
- The **stage** is a throwaway `GameWorld` built from a preset (reusing `jumpToChapter`'s setup code for the full camp in Act A), so buildings, the terrain and lights are the real game ones. The player's new world is created only at shot 7.
- **Perspective camera** (`PerspectiveCamera` from drei, already a dependency) is used for shots 1–6. Shot 7 swaps back to the orthographic RTS camera and runs the existing `opening` move, so the handover is seamless.
- Actors reuse `CharacterAgent` (skinned models with clip crossfades). They are driven by the timeline instead of the sim.

### 5.2 Presentation layer

- `Letterbox` (exists) plus a new `CinematicSubtitles` component (speaker name, terminal style for MERIDIAN and HUB lines) and a `TitleCard` component.
- **Hold to skip**: hold `Space`, `Esc` or the on-screen button for 0.8 s; a radial fill shows progress. A skip jumps to shot 7's end state.
- The "seen" flag goes in localStorage. On later new games the cutscene still plays, but the skip prompt shows at once. Pause → **Story → Replay opening**.
- **Reduced motion**: hard cuts instead of dollies and orbits, no shake, the lights-out run in shot 3 becomes a cross-fade.

### 5.3 Light and color

- **Act A**: clock at 10:30 (day).
- **Act B**: clock keyed from 17:00 to 21:30 across shots 3–4, using the same rig as gameplay.
- **Act C**: pre-dawn at 05:20, plus a per-shot desaturation and dust tint (a CSS filter on the canvas wrap, or a fill-light tweak). This is allowed by "Cinematic lighting: per-shot fill adjustments only".
- Building power states switch with the existing offline/operational looks, so the "lights going out" beat costs no new art.

### 5.4 UI inserts

Shots 2 and 4 overlay a small terminal panel in the existing code-editor style (CodeMirror theme colors, mono font). The update log and the looping program are real REBOOT Script text, so the film already teaches the game's language.

### 5.5 Audio

The cutscene uses only existing CC0 sound: day and night ambience, the generator loop (fade and pitch-down), `error`, `scan`, `step` and `boot`. **Gap:** there is no music track. One soft CC0 piano or pad cue (about 40 s) would lift it a lot. It needs a download, so it waits for your approval of the exact file.

## 6. Gaps and optional new assets

The plan works with today's assets. These would raise quality. Each **needs the 2-gate Kiln approval** before it is made, and none blocks the first build.

| Asset | Used in | Priority | Without it |
| --- | --- | --- | --- |
| MERIDIAN wall terminal / control panel prop | Shots 2, 6 | P1 | The hub panel plus a UI insert |
| Abandoned civilian vehicles (already in ASSET_INVENTORY, P2) | Shots 4, 6 | P2 | The utility truck and buggy only |
| Evacuation bundles (bags, tarp, bedroll) | Shot 4 | P2 | Backpack and crates from existing kits |
| Hero portrait for subtitles | All hero lines | P1 (already listed as P0 in ASSET_INVENTORY) | Name only, no portrait |
| Music cue (CC0, ~40 s) | Whole film | P1 | Ambience and sfx only |

## 7. Build steps

| Step | Work | Size |
| --- | --- | --- |
| 1 | Sequencer types and `sampleCutscene` evaluator, with unit tests (keys, easing, clip segments, event firing once) | S |
| 2 | `CutsceneStage`: stage world from a preset, perspective camera, actors via `CharacterAgent`, power switches | M |
| 3 | Subtitles, title card, UI insert, hold-to-skip, reduced-motion variant | S |
| 4 | Author the 7 shots as data (camera keys, actor paths, clock keys, events) | M |
| 5 | Shot 7 handover to the RTS camera and Chapter 1; seen flag; Pause → Story replay | S |
| 6 | Polish pass: timing to sound, composition check at 16:9 and 21:9, a performance check on the "low" preset | M |
| 7 | Tests: evaluator unit tests; an e2e of New game → skip → Chapter 1 brief, and New game → watch to the end → control handed over | S |

## 8. Done when

- New game plays the film once from black. Every subtitle is readable at 100% text scale and at 1366×768.
- Holding Space or Esc for 0.8 s skips to the same end state as watching it all.
- The last frame matches the first gameplay frame (no camera jump or light pop).
- 60 fps on the "high" preset and at least 30 fps on "low".
- The reduced-motion setting removes all camera motion faster than a slow push.
- The sign-off is never stated outright, and nothing contradicts NARRATIVE_AND_CONTENT §1.

## 9. Decisions needed from you

1. **Length**: 40 s as written. A 25 s cut is possible (drop shot 2 and the code insert in shot 4), but it loses the sign-off hint and the first look at code.
2. **The sign-off hint** in shot 2 (redacted approver name): keep it, or leave the hero's past fully hidden until 4.3?
3. **Music**: approve finding one CC0 music cue (you approve the exact file before it is downloaded)?
4. **Optional assets**: start the Kiln flow (gate 1) for the MERIDIAN terminal prop and the hero portrait?
