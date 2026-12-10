# REBOOT — Opening Cutscene Plan ("The City, the Cascade, the Valley")

> **Status: story approved (2026-12-10). All four parts are built (71 s)** (`src/game/cinematic/`, `FilmCamera.tsx`, `CitySet.tsx`, `FilmOverlay.tsx`): the city set with six districts, traffic, people, the power station and the broken pump; the network map with the travelling `{ }` message; the update panel and code inserts; the valley part and the handover to onboarding. The city and car kits are imported and approved at Gate 2 on 2026-12-10 (`pc-city-downtown-kit`, `pc-city-cars-kit`, Model Approved, built by `scripts/build-city-kits.mjs`). Also built: a sky dome (clouds, sun, stars), a far city and hills around the set, and the dead city on the horizon behind the hero in shot 10 (`FilmSky.tsx`, `CityBackdrop.tsx`, `FilmValley.tsx`; code-made, not Kiln assets). The title screen reuses the valley surround for its dawn shot (`TitleCamera.tsx`). Not built yet: traffic lights, city ambience and music, replay from the pause menu. It replaces the "Opening (60 s)" row of [AUDIOVISUAL_SPEC §4](AUDIOVISUAL_SPEC.md) and opens the Prologue in [NARRATIVE_AND_CONTENT §2](NARRATIVE_AND_CONTENT.md). Those documents now point here.

## 1. Goal

When the player presses **New game**, a short in-engine film makes sure they understand the whole setup before they touch anything. By the last shot they should be able to answer these questions:

1. **What was MERIDIAN?** One network ran a whole city: power, water, trucks and buildings.
2. **What went wrong, and why?** MERIDIAN ran on a row of servers. An update went out to all of them at once, and it had a case nobody tested: *what if a machine sends an empty message?* One broken machine did exactly that. The server program had no error handling, so Server 1 crashed. Its machines moved to Server 2 and sent the same empty message, so Server 2 crashed too, then 3, then all of them (the Cascade). It was a bug, not a war.
3. **Why are machines still acting strangely?** They lost their servers, so nobody gives them new orders. They keep repeating their last program forever.
4. **Where did everyone go?** Without the servers nothing worked: no power, no water, no deliveries. People left the city.
5. **Who am I, and why the valley?** You are a MERIDIAN engineer. MERIDIAN's servers are in its data center up in the valley (the building that is now the Central Hub). If it can be fixed, it can only be fixed there.
6. **What do I do now?** The Hub is dark. HUB, on your wrist terminal, is the only thing still talking. The last shot hands over to Chapter 1 from the exact gameplay camera.

Every one of these is **shown and said in plain words**. A 10-year-old who has never coded should follow it. Captions are short, and each one stays on screen long enough to read.

**What the film does not say:** that the hero's sign-off approved the update, and that they had once flagged this exact case and let it go. The approver's name stays redacted. That reveal stays in mission 4.3 with Ruth.

Target length is **75 seconds**. It is skippable at any time and can be replayed.

## 2. Rules (from the locked specs)

| Rule | Consequence for this cutscene |
| --- | --- |
| In-engine only; no pre-rendered video, no new illustration style | Every shot uses the game's renderer, models, lighting rig and UI kit. The city is a cutscene-only 3D set (§6) |
| Locked style (`src/style/tokens.json`, `docs/style/style-lock.json`) | No new colors; city pieces are restyled to the palette; light changes only through the day/night rig and per-shot fill |
| Text-only dialogue for v1 | Captions and subtitles with speaker names; MERIDIAN, HUB and code text in the terminal style |
| No villain, no combat | The Cascade is shown as systems failing, never as an attack. No fire, no explosions beyond sparks |
| New assets need the 2-gate Kiln approval | The city set and any new props go through it (§6) |
| Accessibility (UI_UX_SPEC) | Captions always on, hold-to-skip, reduced-motion variant |

## 3. What we can use today (verified in the repo)

- **Buildings:** hub, generator, warehouse, shelter, water, workshop, solar, substation, comms, garage, hydro farm, floodlight. All have offline and operational looks.
- **Props:** construction kit, industrial kit (containers, tanks, crates, barrels, cables, cones), the `cart` utility truck, resources, tools (including a phone/terminal and backpack), the Scout Buggy.
- **Characters:** 12 rigged characters (hero, Mara, Teo, Ruth, operator, scout and settlers), each with the same 12 clips: idle, walk, jog, pick up, carry, kneel-fix, interact, drive, sit, chop, talk, fold arms.
- **Environment:** the valley terrain, roads, trees, rocks, vegetation.
- **VFX and audio:** Kenney particles (smoke, sparks), `pop_burst`, camera shake; day and night ambience, generator loop, `boot`, `error`, `scan`, `step`, `run`, `complete`.
- **Systems:** the `cinematic` store state and `Letterbox`, the `opening` and `hub-boot` camera moves, the clock-driven light rig, the title-to-game fade.

**Not in the game yet:** a city. See §6.

## 4. Shot list (75 seconds, 12 shots, 4 parts)

Times are cumulative. "Cam" is a perspective cutscene camera (§5.1), except in shot 12. Captions without a speaker are neutral narration in the subtitle style; lines with a speaker show the name.

### Part 1 — "The city ran on MERIDIAN" (day, warm, busy) · 0:00–0:18

| # | Time | Cam | What we see | Animation | Text / sound |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:07 | Slow aerial push over the city | Towers, streets, a power station at the edge, a water tower. Every window lit | Trucks drive their routes; people on the sidewalks | Fade up from black · city ambience + generator hum · **"This city ran on MERIDIAN."** |
| 2 | 0:07–0:13 | Street level, slow tracking | A truck delivers crates with nobody driving, traffic lights change, a pump station runs | Truck `cart` path; settlers `Walk_Loop`, `Walk_Carry_Loop` | **"One network drove the trucks, made the power and pumped the water."** |
| 3 | 0:13–0:18 | UI insert over a slow pull-back | A network map in terminal style: the city in the middle, lines from every building up to **DATA CENTER · VALLEY**, where six server icons sit in a row (`SERVER 1` … `SERVER 6`), all green | Lines pulse with data | **"Its brain was a row of servers in a data center up in the valley."** · `scan` |

### Part 2 — "The update" (night, calm) · 0:18–0:30

| # | Time | Cam | What we see | Animation | Text / sound |
| --- | --- | --- | --- | --- | --- |
| 4 | 0:18–0:24 | Close on the hero's hands and terminal; the face stays in shadow | Update screen: `MERIDIAN 7.4 · tests passed: 2,140 · approved by ████ · rollout: all servers` | Hero `Interact` | **"One night, an update went out to every server at once."** · `run` |
| 5 | 0:24–0:30 | Full-screen code insert | The update's server program, in REBOOT Script (§5.4). The line `run job` glows red; under it, an empty line where `on error:` should be | Red marker blinks once | **"It passed every test. But nobody asked: what if a machine sends an empty message?"** |

### Part 3 — "The Cascade" (morning into night) · 0:30–0:52

| # | Time | Cam | What we see | Animation | Text / sound |
| --- | --- | --- | --- | --- | --- |
| 6 | 0:30–0:37 | Street level at the edge of the city, morning | A water pump with a broken, sparking antenna. Insert: a message `{ }` travels up the line to `SERVER 1`, which turns red: `CRASHED` | Sparks on the antenna; a settler looks at it | **"One broken machine sent an empty message. Server 1 crashed."** · `error` |
| 7 | 0:37–0:45 | Same wide frame as shot 1, slow pull-back; the clock runs to dusk | A server panel insert in the corner: the machines jump to `SERVER 2` and resend `{ }`, it turns red, then 3, 4, 5, 6. Each time a server falls, one district of the city goes dark: power → water → streets → towers | Trucks stop mid-street; settlers look up | **"Its machines moved to Server 2 and sent the same message. Server 2 crashed. Then all of them."** · one `error` per server; the city hum dies |
| 8 | 0:45–0:52 | Night, street level | A truck drives between two points forever, blocking the road. Abandoned cars. People walk out of the city with bags. Insert: `forever: go to depot / go to yard` | Truck ping-pongs; settlers `Walk_Carry_Loop` away | **"People called it the Cascade. Machines lost their servers and repeated their last orders forever. People left the city."** · night ambience |

### Part 4 — "The valley" (pre-dawn, dusty, desaturated per CA-07) · 0:52–1:15

| # | Time | Cam | What we see | Animation | Text / sound |
| --- | --- | --- | --- | --- | --- |
| 9 | 0:52–0:55 | Black | — | — | Title card: **THREE WEEKS LATER** · wind |
| 10 | 0:55–1:03 | Low tracking shot from behind the hero on a road climbing into the valley | The dark city skyline far behind, down on the plain | Hero `Walk_Loop` | Hero: **"MERIDIAN's servers are in the valley data center. If it can be fixed, it's there."** · `step` |
| 11 | 1:03–1:11 | Ground level, then a short crane up | The empty camp: the dark Hub, scattered scrap, a cold floodlight. The hero stops at the Hub panel: `HUB · backup battery: 0% · servers online: 0/6` | Hero `Walk_Loop` → `Interact` | Hero: **"Nobody's here. And the Hub is dark."** · HUB (wrist terminal style): **"Signal locked. I'm still here."** · `boot` |
| 12 | 1:11–1:15 | **Match cut** to the RTS isometric camera at the hero's gameplay framing (the existing `opening` move) | The playable scene | Hero `Idle_Loop` | Letterbox opens, HUD fades in, and HUB's onboarding questions appear (name, age, experience), then the Chapter 1 brief |

**Reading time.** The longest caption (shot 8, 19 words) has 7 seconds. Every other caption has at least 1 second for every 3 words. Shot 8 can be split into two captions if playtests show it is too much.

## 5. Technical plan

### 5.1 A small data-driven sequencer

A new `src/game/cinematic/` folder:

```ts
interface CineKey<T> { t: number; v: T; ease?: 'linear' | 'inOut' | 'out' }
interface Cutscene {
  id: 'opening';
  duration: number;
  sets: { from: number; set: 'city' | 'valley' }[]; // which 3D set is loaded
  stage: StagePreset;                    // buildings/props/actors in each set, and their states
  camera: CineKey<{ pos: Vec3; look: Vec3; fov: number }>[];
  clock: CineKey<number>[];              // drives the existing light rig through getHour()
  actors: ActorTrack[];                  // model id, path keys, clip per segment
  power: { t: number; target: string; on: boolean }[]; // building or city district
  servers: { t: number; server: number; state: 'ok' | 'crashed' }[]; // the server panel insert
  events: CineEvent[];                   // sfx, vfx, shake, caption, ui-insert, code-insert, message, title-card, fade, cut
}
```

- **Pure evaluator** `sampleCutscene(cs, t)` → camera pose, hour, actor transforms and clips, active caption. Plain TypeScript, unit-tested like the sim.
- **Two sets.** The **city set** (§6) is a static scene used only in shots 1–8. It is loaded while the title screen is up, so the first frame does not stall. The **valley set** is a throwaway `GameWorld` with the real terrain and buildings, built for shots 10–11. The player's real world is created at shot 12.
- **Districts.** City buildings are grouped into 4–5 districts, so "lights out" switches a whole group with the same offline look the game already uses. Each district goes dark at the moment its server turns red in the panel insert, so the player sees that the servers are the cause.
- **Perspective camera** (`PerspectiveCamera` from drei, already a dependency) for shots 1–11. Shot 12 swaps back to the orthographic RTS camera and runs the existing `opening` move.
- Actors reuse `CharacterAgent` (skinned models with clip crossfades), driven by the timeline instead of the sim.

### 5.2 Presentation layer

- `Letterbox` (exists) plus new `CinematicCaption`, `TitleCard`, `UiInsert` (terminal panel), `CodeInsert` (REBOOT Script with the red "missing error handling" marker), `ServerPanel` (six servers, green or red) and `MessageTrail` (the `{ }` message moving along a network line) components.
- **Hold to skip:** hold `Space`, `Esc` or the on-screen button for 0.8 s; a radial fill shows progress. A skip jumps to shot 12's end state.
- The "seen" flag goes in localStorage. On later new games the skip prompt shows at once. Pause → **Story → Replay opening**.
- **Reduced motion:** hard cuts instead of dollies and cranes, no shake, the lights-out chain becomes a cross-fade.

### 5.3 Light and color

| Part | Clock | Notes |
| --- | --- | --- |
| 1 | 10:30 | Warm day |
| 2 | 23:00 | Interior close-up, mostly screen light |
| 3 | 09:00 → 21:30 | Morning in shot 6; dusk to night across shot 7 |
| 4 | 05:20 | Pre-dawn, desaturated, dust tint (per-shot fill only) |

### 5.4 Code inserts teach the language

Shots 3–8 use the existing code-editor style. The code in shots 5 and 8 is real REBOOT Script. Shot 5 shows the update's server program:

```
on message from machine:
  job = read message      # the broken pump sends { }
  run job                 # crash: an empty message is not a job
  # missing:
  # on error: skip this message
```

The player learns exactly this in mission 4.3 (★ **error handling**, `try` / `on error`), and the finale is about error handling too. HUB can point back to the film there ("This is what the update was missing"). The empty message also returns in 5.2 (*Messages*).

### 5.5 Audio

Only existing CC0 sound plus one **city ambience** loop (traffic and people, CC0) for Part 1. **Gap:** there is no music. One soft CC0 piano or pad cue (about 75 s, or a 40 s cue with a loop) would lift the film a lot. Both downloads wait for your approval of the exact files.

## 6. The city set (new, cutscene only)

The city appears **only in this film**. It is not a playable area, so it does not bring back the Old City map (D-18 stays: no Old City gameplay in v1).

| Piece | Source | Notes |
| --- | --- | --- |
| Towers, shops, apartment blocks (about 12–20 buildings, a few kept close to the camera, the rest as a skyline) | Quaternius **Downtown City MegaKit** (CC0, already in the local collection, import waits for approval) | Restyled to the palette; each needs an offline (dark-window) material, using the planned `offline-dim` variant |
| Streets, sidewalks, traffic lights | Same kit | Only what the 3 street-level frames see |
| Cars (driving, then abandoned) | `kenney_car-kit` (CC0, local, import waits for approval) | Restyled |
| Power station | Existing substation + generator + industrial kit, scaled up | No new model needed; it goes dark with its district, it is not the cause |
| Broken water pump with antenna (shot 6) | Existing water building + a small antenna from the industrial kit, plus sparks | No new model needed |
| Water tower, pump station | Existing water building + industrial tanks | No new model needed |
| MERIDIAN control-room terminal | Kiln (already listed as P1) | Shot 4 works without it: a close-up on the `tools` phone/terminal and a UI insert |
| Valley road with the city behind (shot 10) | The existing valley terrain with a low-detail city skyline placed far away | Skyline uses the same city pieces, unlit |

**Approval path:** importing the two kits needs your OK on the asset plan; every restyled or new piece then goes through the 2-gate Kiln approval. Budget: the city set must hold 60 fps on "high" and 30 fps on "low", so distant buildings are low-detail and share materials.

## 7. Build steps

| Step | Work | Size |
| --- | --- | --- |
| 1 | Sequencer types and `sampleCutscene`, with unit tests (keys, easing, clip segments, set switches, events fire once) | S |
| 2 | Caption, title card, UI insert, code insert, power meter, hold-to-skip, reduced motion | S |
| 3 | Valley part first (shots 9–12) with today's assets, plus the handover to onboarding and Chapter 1. This can ship before the city exists | M |
| 4 | City set: import and restyle the kits (after approval and Kiln gates), districts with on/off looks, the skyline for shot 10 | L |
| 5 | Author shots 1–8 as data | M |
| 6 | Polish: timing to sound, composition at 16:9 and 21:9, performance on "low", reading-time check at 100% text scale | M |
| 7 | Tests: evaluator unit tests; e2e New game → skip → onboarding, and New game → watch to the end → control handed over | S |

## 8. Done when

- A first-time playtester can explain in their own words: what MERIDIAN was, what the bug was (an empty message crashed the servers, one after another), why machines loop, why people left and why the hero went to the valley.
- New game plays the film once from black. Every caption is readable at 100% text scale and at 1366×768.
- Holding Space or Esc for 0.8 s skips to the same end state as watching it all.
- The last frame matches the first gameplay frame (no camera jump or light pop).
- 60 fps on "high" and at least 30 fps on "low", including the city shots.
- Reduced motion removes all camera motion faster than a slow push.
- The hero's sign-off is never stated; nothing contradicts NARRATIVE_AND_CONTENT §1.

## 9. Decisions still open

1. **Music:** approve finding one CC0 music cue and one CC0 city ambience loop (you approve each exact file before it is downloaded)?
2. **City kits:** approve importing Downtown City MegaKit and `kenney_car-kit` for the city set (then each piece goes through Kiln gates)?
3. **City name:** keep it unnamed ("the city"), or give it a name for captions and the archive?
