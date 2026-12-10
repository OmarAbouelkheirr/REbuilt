# REBOOT — Gameplay Trailer Shot List (~50 s)

Goal: open the 5-minute submission video with a fast, hype trailer that shows **the game itself**
(code, docs, buildings, economy, vehicles, AI), not only the cutscene. Pace: one shot every
2.5–3.5 s, with 3 "beat drops" where cuts speed up to ~1.5 s.

Style reference: big bold amber title per shot (kinetic type: slam-in / blur-in / shake), dark
vignette, everything captured from the real game. End card discloses how assets were made.

### What the reference trailer really does (game + trailer compared)

Played *Mars Life Line* and checked its build: none of the trailer titles (`PICK ONE FIX`, `OR`,
`TIME-LAPSE`, `5/5 READY` vs `POWER PROBLEM`) exist in the game. They were all added in the edit.
The game itself only supplies clean footage (it even has a `?demo=landing` URL to jump straight to
a scene for recording). What makes it work:

1. **It walks the player's real journey in order**, compressed: choose site → land → meet the robot
   → ask the AI → fix power → recycle water → grow food → radiation storm → shelter → report.
   The viewer has effectively "played" the game in 30 s.
2. **Every title is the verb the player does at that moment** (`CHOOSE`, `LAND`, `ASK`, `PICK`,
   `RECYCLE`, `TAKE SHELTER`), not a feature name.
3. **Choice → consequence.** They recorded the same mission twice with a different choice and put
   both end screens side by side: `5/5 READY` vs `POWER PROBLEM` — *"same mission, only the power
   choice changed."* That one shot sells the whole idea of the game.
4. **A credibility beat** (`REAL NASA DATA`) and a one-line promise at the end
   (*"Learn the trade-offs. Try again."*).

For REBOOT that means: follow the player from the dark valley to the rebuilt city, title every shot
with what the player *does*, and make the hero shot **"same hauler, only the code changed"**
(shot 10, split screen).

---

## Recording setup (do once)

- **Recorder:** OBS (1920×1080, 60 fps, CQP 18) or Xbox Game Bar (`Win+Alt+R`).
- **Browser:** full screen (`F11`), zoom 100 %. Hide the mouse when it is not part of the shot.
- **Dev server:** `npm run dev:game` → <http://localhost:5173/game.html>.
- **AI server (for HUB shots):** `cd ai-server` → `uv run uvicorn app.main:app --port 8787`
  with a real `ASSISTANT_MODEL` + key in `.env` (the `fake` model will not look impressive).
- **Jump to any chapter:** Title screen → **Chapter select** → pick the preset. Each preset loads a ready
  camp with machines and concepts unlocked. **Free Play** has everything.
- **Film shortcuts (DevTools console):** `__rebootFilmSeek(t)` jumps the opening film to `t`
  seconds; `__rebootFilmHold(t)` freezes it there; `__rebootFilmHold(null)` releases it.
- **Game speed:** `1` / `2` / `3` — use `3` for economy and hauler shots, it reads as "alive".
- Record **4–6 s per shot** (the edit uses 2–3 s); start the camera move *before* the action.

---

## The cut

| # | Time | Shot (what we see) | How to get it | Title on screen |
|---|------|--------------------|---------------|-----------------|
| **ACT 1 — The fall** ||||
| 1 | 0:00–0:03 | City at night, camera gliding down the avenue | Title screen reel (city clip) | **ONE CITY.** |
| 2 | 0:03–0:05 | Wide panorama, all lights on | Title reel panorama clip | **ONE SERVER.** |
| 3 | 0:05–0:07 | Lights dying block by block / glitch | New Game → opening film, server-failure part | **MERIDIAN: OFFLINE** |
| 4 | 0:07–0:09 | Black → the valley, 3 weeks later | Opening film, valley reveal | **REBUILD FROM ZERO** |
| **ACT 2 — You code it back** (beat drop) ||||
| 5 | 0:09–0:12 | Hub binary puzzle being solved | Ch 1 → click the Central Hub | **CRACK THE SYSTEM** |
| 6 | 0:12–0:14 | Logic-gates puzzle, generator powering on | Ch 2 → Generator mini-game | **POWER THE CAMP** |
| 7 | 0:14–0:17 | Card editor: drag cards, Repeat wraps them → real code appears | Ch 3 → Hauler → card program | **CARDS…** |
| 8 | 0:17–0:19 | Same program as text; typing a line, press Run | Ch 4 → Cart-1 code (`C`) | **…TO REAL CODE** |
| 9 | 0:19–0:21 | Hauler drives the route the code describes | Ch 4, after Run, speed `3` | **WATCH IT RUN** |
| 10 | 0:21–0:25 | **Split screen (E6), the hero shot.** Left: Cart-1 with the "problem program" (loop with no way out, hub overflowing, red error). Right: same cart, one line changed (`until` / `if storage is full: stop`), camp running. Badge `VS`. Then both end states side by side | Ch 4: record the same start twice, once with each program, speed `3` | **SAME CART.** · small: *only the code changed* |
| **ACT 3 — Build a living valley** (beat drop) ||||
| 11 | 0:23–0:25 | Shop (`B`) → place Hydro Farm / Solar, it builds | Ch 5 or Free Play | **BUILD** |
| 12 | 0:25–0:27 | Building terminal: Workshop code with a function | Ch 6 → Workshop terminal | **PROGRAM BUILDINGS** |
| 13 | 0:27–0:29 | Camp Report (`I`): economy numbers + Advisor | Ch 6B Logs preset → `I` | **RUN THE ECONOMY** |
| 14 | 0:29–0:31 | Log Console (`K`) scrolling live output | Ch 6B → `K` | **MONITOR EVERYTHING** |
| 15 | 0:31–0:33 | Several haulers on a supply network at speed `3` | Ch 7 Supply Network | **SCALE IT** |
| 16 | 0:33–0:35 | Scout Buggy (`V`): boost (`Shift`), lights (`N`), scan (`G`) | Ch 10 Radio / Free Play | **DRIVE OUT** |
| 17 | 0:35–0:37 | Nadia's orders, `when nadia returns:` firing | Ch 11 Outer Valley | **DELEGATE** |
| **ACT 4 — The AI** (slow down, let it read) ||||
| 18 | 0:37–0:41 | Ask HUB (`?`) a real question about the camp; it answers using game state | Any mid chapter + AI server | **ASK THE AI** · small: *it reads your city* |
| 19 | 0:41–0:44 | HUB answering **in Arabic** (RTL text, LTR code block) | Same, ask in Arabic | **IT SPEAKS YOUR LANGUAGE** |
| 20 | 0:44–0:46 | Library (`L`) page + Replay of a program on the mini map | Any chapter → `L` | **LEARN BY DOING** |
| **END** ||||
| 21 | 0:46–0:50 | Wide shot of the full rebuilt valley at speed `3` → logo | Free Play, zoomed out | **REBOOT** · *Code the city back to life.* |

End card small print: team name · "3D assets authored with Kiln; sky, terrain and far city are
procedural code" · hackathon name.

---

## Edit notes

- **Music:** an energetic track with a clear drop at ~0:09 and ~0:23 (shots 5 and 11 hit on the drop).
- **Beat drops:** on Acts 2 and 3 cut on the beat; Act 4 slows to ~3.5 s so the AI text is readable.
- **Titles:** amber (same family as the game UI) with a dark shadow; 1–3 words; slam in, hold, blur out.
- **Sound design:** keep the game's own SFX under the music on shots 6 (power on), 9 (hauler),
  16 (horn/boost).
- **Do not** speed up UI shots (code, HUB, report) in the edit — speed up the game with `3` instead,
  so text stays sharp.
- After the trailer, the video continues into the real walkthrough (gameplay → HUB deep dive →
  architecture → impact).

---

## Effects & transitions (from the reference trailer, frame by frame)

The reference never just cuts. It uses a small toolkit of effects, repeated so it feels designed:

| Effect | What it looks like | Where we use it |
|--------|--------------------|-----------------|
| **E1 Word type-on + blur-in** | Small white line appears word by word, each word blurs in from motion | Shots 1, 2 (`ONE CITY.` / `ONE SERVER.`), every small subtitle line |
| **E2 Key-word slam** | Big amber bevel word scales 130 % → 100 % with overshoot, a faded larger "echo" copy trails behind it, tiny shake on impact | Every big word: `OFFLINE`, `CODE`, `BUILD`, `ECONOMY`, `AI`, `REBOOT` |
| **E3 Speed lines on black** | Radial streaks burst from centre behind the title | Shot 4 `REBUILD FROM ZERO`, shot 21 logo |
| **E4 Outline text zoom-through** | Title in outline only, scales up past the camera; the next shot is seen *through* the letters (text mask) | 4 → 5 (into the first puzzle), 10 → 11 (into building) |
| **E5 Amber flash / bloom** | Frame blows out to warm orange, next shot fades in from it | 3 → 4 (server dies → valley), 17 → 18 (into the AI act) |
| **E6 Split screen with glowing divider + badge** | Two shots side by side, diagonal glowing line, round badge in the middle | Shot 7/8: **CARDS → CODE** (badge `→`); shot 10: broken vs fixed (badge `VS`) |
| **E7 Push-in on UI** | Slow 100 % → 112 % zoom on a panel so static UI feels alive | Shots 12, 13, 14, 18, 19, 20 |
| **E8 Icon pill label** | Round icon + short label above the title (`⚡ POWER`, `⏱ TIME-LAPSE`) | Shot 6 (⚡), 13 (📊), 15 (`TIME-LAPSE ×3`), 16 (🚙) |
| **E9 Blur dissolve** | Outgoing shot blurs + fades while the next sharpens | Inside an act between calm shots |
| **E10 Glitch / RGB split** | Horizontal slices offset, red/blue channel split, 4–6 frames | Shot 3 `MERIDIAN: OFFLINE`, shot 10 error moment |
| **E11 Counter roll-up** | Numbers count up over the shot | Shot 13 economy (stock, power, settlers) |

Rules that make it feel "pro":
- **Two-line titles:** small white line first (E1), big amber line 0.3 s later (E2).
- **Same 3–4 effects repeated** beat the clutter of 20 different ones.
- **Cut on the beat**; effects land on the kick/snare, not between.
- Keep the game's UI readable: never blur or shake a shot that has code on screen for > 0.3 s.
