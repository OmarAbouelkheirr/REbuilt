# Vertical slice scenario: Home Valley, Chapters 1–4

What the M2 vertical slice plays, how long it should take and what each part teaches. Content lives in [`src/game/content/`](../../src/game/content/) (`scenario.ts` layout and programs, `missions.ts` chapters and requests, `library.ts` Library entries, `cast.ts` characters). The full playthrough is covered by [`tests/unit/game-campaign.test.ts`](../../tests/unit/game-campaign.test.ts).

**Rule of the opening (playtest feedback, 2026-12-07):** the player reaches a stable camp before any code, sees a program run before writing one, and writes text only after arranging cards. Teaching is done with one-line goals, one-click actions, coach marks and short speech that advances by itself. No dialogue box ever blocks play.

## Map

The east half of the existing Home Valley map (no new terrain). The Central Hub stands at (8, 0) and the generator at (26, -18). There are four scrap piles (roadside, main, east, north) and a supply cache in the west. Old MERIDIAN route markers ("road east", "road west") exist only in legacy code.

**Start:** you and three survivors (Mara, Teo, Ruth) by the dark Hub, with a stockpile of 30 Materials and 18 Food. The generator and the Hub are damaged.

## Flow (about 15–25 minutes; about 6 minutes of game time with instant decisions)

| Chapter | Player does | Teaches | Systems shown |
| --- | --- | --- | --- |
| **1 · Wake Up** | Fixes the generator, starts the Hub, builds a Water Pump and a Shelter (settlers build) | The camp: power, food, homes, building. **No code** | Goal card with one-click actions, coach marks, Build menu, construction, settler jobs, power meter, Food days left, Camp tier, Library guides (Power, Food and water, Homes and mood, Construction) |
| **2 · The Runaway Hauler** (Teo) | Stops the looping MERIDIAN hauler (the hero runs after it), watches its program replay in the Library, repairs it: it becomes **Cart-1** | **Sequence** and the **infinite loop**, by watching: the line runs, the hauler moves, back to the top, nothing says stop | Library introduction, program replay, inspector actions |
| **3 · Teach Cart-1** (HUB) | Puts Cart-1's shuffled step cards in order and runs them; turns on Repeat (4 times); then switches to **Edit as text** and changes one place name to send Cart-1 to the east scrap pile | Ordering steps, Run, **Loops**, cards = code | Card builder, execution highlight, "See it as code", the text editor with checks |
| **4 · Room to Grow** (offer from Mara; goals in any order) | Builds a Warehouse, keeps haulers delivering 20 Materials, grows to 5 settlers | Automation feeding construction; storage; housing and mood | Growth, requests, storage-full insight (leads into `if`) |

**Requests** (optional, from Chapter 4): repair Cart-2 by the east scrap (Teo), build a Workshop (Ruth), two Shelters (Mara), an "efficient day" of deliveries (HUB). They unlock group programs ("All haulers") and give rewards.

**After Chapter 4:** free play. Settlers keep arriving while housing, food and mood allow.

## Pacing guards

- Each goal has a one-click button (Fix it, Start Hub, Build, Stop it, Watch, Repair, Open). A coach arrow points at the HUD button the goal needs, and stops once that step is done.
- Hints come in 1–2 levels on request (**H**, bulb button); a gentle nudge appears after 75 s without progress.
- Speech lines are short (2.4–5 s each) and advance by themselves; click to skip. Goals keep progressing while someone talks.
- The campaign test checks that Chapter 1's building phase takes under 4 minutes of game time.
- Autosave runs after every goal and chapter. Saves from the old Prologue opening are not loaded (new save slot).
