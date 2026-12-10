# REBOOT — Audio-Visual Specification

> **Status: PLANNING — not approved, nothing produced.** Part of [`PRODUCTION_ROADMAP.md`](PRODUCTION_ROADMAP.md). Asset counts and sources are in [`ASSET_INVENTORY.md`](ASSET_INVENTORY.md).
> Visual rules follow the locked style: mature semi-realistic stylized, matte or satin, charcoal outlines, palette-only, controlled cyan.

## 1. Animation

### 1.1 Principles

- **Readable at RTS zoom:** strong poses and clear silhouettes; carry and repair actions read from the default camera.
- **Shared rig:** all characters use the UAL rig. New clips come from Universal Animation Library 1 and 2 (local, CC0) and are retargeted with the existing pipeline.
- **Machines move like machines:** mechanical easing, small settle overshoots and servo pauses. No squash and stretch.
- **State changes are animated:** a building never just swaps between on and off; it transitions in 0.5–1.5 s.

### 1.2 Clip list

| Owner | Existing | Needed | Priority |
| --- | --- | --- | --- |
| Hero | 12 UAL clips | Type on terminal, Inspect/scan, Repair standing, Shut down machine, Think, Point, Celebrate (small) | P0–P1 |
| Settlers | 12 UAL clips | Work hammer, Carry idle, Sit on ground, Wave, Worried idle, Cheer | P1 |
| Hauler / Lifter / Truck | Wheel roll, steer, fork cycle | Boot-up, shutdown, error shake, malfunction loop, cargo load and unload | P0 (Hauler) / P1–P2 |
| Generator | `generator_idle` | Power on/off, overload (shake + vent), trip | P0 |
| Central Hub | `idle_active` | Boot sequence (lights cascade, fans spin up), standby | P0 |
| Warehouse | `bay_door_cycle` | Fill-level prop changes (not animation) | P1 |
| Water station | `pump_valve_idle` | Tank level (shader or morph), pump start/stop | P1 |
| Workshop | `arm_sweep` | Production cycle, output | P2 |
| Gate | — | Open/close, jam (error) | P1 |
| Comm tower / relay | `radar_sweep` | Transmit pulse, failure flicker | P3 |

### 1.3 Animation acceptance

Clips loop without visible pops; foot sliding is under 2 cm at walk speed; machine clips match their movement speed.

## 2. VFX

### 2.1 VFX language

- **Palette-tinted, soft-edged and short-lived.** Particles use the greyscale Kenney textures, tinted with tokens.
- **Meaning by color:** amber for heat, sparks and warnings; rust for failure; cyan for data, code and holograms; concrete tones for dust and smoke.
- **No bloom-heavy glow or neon.** Emissives stay within `emissive-tech` and `emissive-amber`.
- **Budget:** at most 240 particles on screen (current system cap), shared instanced pools, and a quality preset scaling.

### 2.2 Effect list

| Effect | Trigger | Look | Priority |
| --- | --- | --- | --- |
| Program trail | Running program, selected | Dashed cyan line to the target, gentle pulse | P0 |
| Error "?" | Statement fails | Rust diamond plate + one small spark puff | P0 |
| Rewind ghost | History view | 35% translucent cyan copy with outline | P0 |
| Malfunction | Corrupted object | Amber fault strobe on the status light, intermittent stutter, small smoke wisps | P0 |
| Boot-up | Object starts | Status light sweep teal, short dust shake | P0 |
| Repair | Hero or settler repairs | Welding sparks (amber), small smoke | P1 |
| Overload / trip | Generator bug | Amber arc flickers, breaker pop, lights go out | P1 |
| Placement hologram | Build mode | Cyan wireframe-ish translucent building; rust when invalid | P1 |
| Construction | Building in progress | Existing hologram build + dust | P1 |
| Knowledge unlock | Earned knowledge | Small cyan glyph burst above the source (person, terminal, machine) | P1 |
| Data pulse | Messages, network | Cyan pulse travelling along cables | P3 |
| Patch propagation | Finale | Ring wave and lights cascading across the map | P3 |
| Ambient | Weather-free life | Dust motes near roads, steam from vents | P2 |

## 3. Lighting

| Item | Spec | Priority |
| --- | --- | --- |
| Base rig | Locked token rig: ACES tone mapping, warm key light, hemisphere fill, light fog | READY |
| **Time of day** (decision D-12) | 4 keys (dawn, day, dusk, night) interpolated by the clock. At night the key light drops to a moonlit cool tone (from palette neutrals), and **functional powered buildings light up** (`emissive-amber` bay lamps, `emissive-tech` screens) while offline ones stay dark. This makes power visible as a gameplay signal | P1 |
| Shadows | Existing directional shadows; quality presets | READY |
| Act color script (CA-07) | Prologue: dusty, desaturated, dark buildings. Act 1: first warm lights. Act 2: busy daylight. Act 3: wider, open daylight over the expansion zones. Act 4: industrial warmth. Act 5: clear sky, then the finale glow | P1 |
| Relay Station | Same sun, clearer hilltop air, stronger wind in foliage | P2 |
| Cinematic lighting | Per-shot fill adjustments only (no new light rigs) | P2 |

## 4. Cinematics and story presentation

- **In-engine only.** Scripted camera paths on the gameplay scene, with letterboxing, subtitles and the existing assets. There is no pre-rendered video and no separate illustration style.
- **The tool:** a small data-driven cinematic sequencer covering camera keys, object animations, dialogue lines, fades and sounds. It is also used for act cards and tutorials.
- **Skip:** hold to skip. Seen cinematics can be replayed from the pause menu → Story.

| Cinematic | Beats | Priority |
| --- | --- | --- |
| Opening (75 s) | The city running on MERIDIAN → the update reaches every server → an empty message crashes them one after another and the city goes dark → three weeks later, the hero walks into the dark valley; HUB speaks from the wrist terminal. Full shot list: [OPENING_CUTSCENE_PLAN](OPENING_CUTSCENE_PLAN.md) | P1 |
| Hub boot (15 s) | Hero at the panel → lights cascade → HUB glyph: "...Hello?" | P1 |
| Act cards (×4) | Establishing shot + act title | P2 |
| Travel departure/arrival | Truck leaving and arriving | P2 |
| Update logs reveal (40 s) | Archive reader UI, the hero's sign-off name highlighted, silence, Ruth's line | P2 |
| Finale (60 s) | The patch is sent → relays light up in sequence → lights return across the region → answering signals | P3 |
| Credits | Slow camera over the settlement running the player's own programs | P3 |

## 5. Dialogue and writing

| Item | Spec |
| --- | --- |
| Format | Text only for v1; speaker portrait + name; HUB in terminal style |
| Volume (estimate) | ~12,000–16,000 words: missions about 600–900 each; HUB tutorial lines; Library entries (9 concepts + ~40 commands + ~25 insights + ~20 archive docs) |
| Voice | Plain, warm and grounded. HUB is curious and practical. No jokes at the player's expense; HUB never calls code "easy" |
| Terminology | Real programming terms with a plain explanation on first use (design §6) |
| Tooling | Dialogue and Library text in data files (JSON/Markdown) with string IDs, ready for localization |
| Localization | English first; strings externalized from the first milestone; i18next only once localization is approved |

## 6. Music

**Direction:** "industrial hope". The music is sparse and warm, mixing felt piano and soft synth pads with subtle mechanical percussion (servo clicks, metallic taps, resonant pipes) that grows as the settlement comes alive. It is never aggressive. Moments of tension use texture and pulse, not drums.

| Cue | Use | Layers | Priority |
| --- | --- | --- | --- |
| Main theme | Title, credits, finale | Full | P1 |
| Home Valley: sparse | Prologue, early Act 1 | Pad + piano | P1 |
| Home Valley: growing | Settlement mid-size | + light percussion | P1 |
| Home Valley: thriving | Late game | + rhythmic machine layer | P2 |
| Investigation / debug | Terminal open (optional ducking layer) | Low pulse, minimal melody | P1 |
| Tension | Active failure (overload, deadlock) | Pulse + texture | P2 |
| Expansion | Act 3 (zones opening) | Home Valley theme with a wider, travelling feel | P2 |
| The journey | 5.3 travel | Road theme, sparse and hopeful | P2 |
| Relay / finale | Act 5 | Builds to the main theme | P3 |
| Stingers | Knowledge unlock, mission complete, failure, act card | Short | P1 |

**Adaptive system:** horizontal layers per area (crossfaded by settlement state) plus stingers. Howler.js is planned for M7; a simple WebAudio layer works earlier.

**Source:** commission is recommended (decision D-13). A composer brief must include this table, reference tracks and a loop spec: 48 kHz, OGG + fallback, seamless loops, stems per layer.

## 7. Sound effects

| Category | Examples | Notes |
| --- | --- | --- |
| UI | Click, hover, panel open/close, tab, typing (soft mechanical), autocomplete, diagnostic, quick fix, **run / pause / step / rewind / restart** (distinct, learnable), knowledge unlock, save | Kenney CC0 base, processed to one family |
| Machines | Motor loops per type (pitch by speed), servo, cargo clunk, boot, shutdown, error buzz, malfunction stutter | Sonniss / Kenney Sci-Fi |
| Buildings | Generator hum (load-dependent), overload whine, breaker trip, Hub boot, pump, bay door, workshop cycle, gate | Sonniss |
| Characters | Footsteps (dirt, concrete), carry, effort, non-verbal reactions (settler murmur, "hm") | Sonniss |
| Ambience | Wind, distant birds (sparse), settlement bed (density by population), salvage yard metal creaks, river, relay hillside wind, night insects | Sonniss / Freesound CC0 |
| HUB | A short, soft "terminal voice" tone sequence per message | Created |

**Mix:** buses for Music, Ambience, World SFX, UI and HUB, each with its own volume setting. Ducking music under HUB lines, positional 3D audio for world sounds, and a voice limit of about 24 concurrent world sounds.

**Format:** OGG Vorbis (plus an M4A/AAC fallback if needed by browsers); loudness target about −16 LUFS integrated for music.

## 8. Audio-visual acceptance criteria

- Every gameplay state change has **both** a visual and an audio cue (and no information is carried only by sound).
- Every run, step, rewind and error has a distinct sound that playtesters can identify after the prototype session.
- VFX and lighting screenshots pass the style review against the master screenshots.
- Audio passes the mix review: no clipping; the music never masks UI feedback.
