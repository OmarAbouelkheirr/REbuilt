# REBOOT — Player-Side Review: Settlers & Programmable Buildings

**Reviewer:** Gemini · **Date:** 20 Dec 2026 · **Target:** `docs/plans/settlers-buildings-plan.md` (Draft 1)  
**Verdict:** **Strong core loop.** "The chapter teaches, settlers ask you to apply" + dumb-by-default thermostat buildings + neuro-symbolic Living Work Orders is the cleanest, most buildable design REBOOT has had. Below are the exact friction points, fixes, and cuts needed before Cairo (28–29 Dec).

---

## 1. Three-Player Walkthrough

### A. 8-Year-Old First-Timer
- **Bored:**
  - **Ch1–2 dead zone** (manual gathering, zero coding) still delays the "magic" too long.
  - **Mandatory work order between *every* chapter** risks feeling like homework ("I just finished the level, why is there another quiz before I can move on?").
- **Confused:**
  - **Cart vs. Building mental model split:** Cart needs `repeat`, while Buildings secretly loop every second ("thermostat"). Without a clear visual cue on the building editor, kids will either put `repeat` inside a building or forget `repeat` on the cart.
  - **English sensors vs. Egyptian Arabic settlers:** If Ruth says *"لو الأرض ناشفة"* while the block says `soil is dry`, an 8-year-old hits a reading wall. Building blocks need Arabic labels (with small icons) when the UI language is Arabic.
  - **Ch7 "Variables" on the Generator:** `load` and `battery` are *read-only sensors*, not variables the kid creates or changes. An 8-year-old won't see how `if load > 90` is a variable rather than another condition.
- **Delighted:**
  - **Dumb-by-default buildings** remove failure anxiety — nothing breaks until you upgrade it, and you immediately feel smart when the pump stops overflowing.
  - Watching the water level stabilize, the floodlight snap on at dark, and the farmer celebrate in 3D.

### B. 12-Year-Old Who Used Scratch
- **Bored:**
  - Ch1–3 (manual hauling + simple sequence) will feel babyish if they can't breeze through.
  - Buildings capped at 2 sensors / 2 actions with only single-condition `if` will feel too simple after 2 missions unless they can combine conditions (`and` / `or`).
- **Confused:**
  - **Ch5 (Conditions) vs. Ch6 (Events) overlap:** In Scratch, **Events** are hat blocks (`when backdrop switches to night`, `when I receive message`). If the Floodlight runs `if is_night:` every second (polling), a Scratch kid will ask: *"How is this an Event? It's the exact same `if` I just did on the Water Pump!"*
- **Delighted:**
  - **Cross-building orchestration** (Warehouse sending a radio message to wake Cart-1 = Scratch's `broadcast` / `when I receive`) and seeing radio pulse rings fly across the camp.
  - Optional "twist" settler requests that combine two rules (night + people nearby).

### C. 25-Year-Old Programmer
- **Bored:**
  - Ch1–4 without a **Fast-Track / Skip** option.
  - Single-goal tickets ("turn on lamp at night") feel trivial unless the Programmer tier immediately adds **real systems constraints** (power budget, hysteresis/deadband, battery floor, multi-fixture edge cases).
- **Confused / Annoyed:**
  - **Hidden grading rules:** If an LLM-written settler ticket says *"save power on the farm"* in prose, while the sim secretly checks `battery < 20`, programmers will hate guessing the spec. **Fix:** Always render the deterministic contract pills (`[✓] soil is dry → water`, `[✓] battery < 20 → rest`) right below the settler's dialogue.
  - Same Ch6 (polling called Events) and Ch7 (read-only sensors called Variables) pedagogical mismatches.
- **Delighted:**
  - Turning a dumb, brownout-prone camp into a self-balancing microgrid (genuine *Factorio* / *Shenzhen I/O* energy).
  - Real code execution (killing the `lampHasNightRule` regex hack) + deterministic fixture grading + HUB switching to terse **Code Review** mode.

---

## 2. Making Settlers Feel Alive (Not a Quest Board) — Cheaply

Don't build a complex NPC AI. Four cheap tricks (~1 day total) make `cast.ts` feel like a real community:

1. **Give the 4 Leads Distinct Egyptian/English Voices (and name the Farmer):**
   - **Ruth** (former teacher, Water/Farm): Warm, protective, Egyptian auntie energy (*"يا بطل" / "يا حبيبي"*). Worries about crops and people.
   - **Teo** (technician, Generator/Lights/Workshop): Dramatic, fast-talking Cairo electrician (*"يا هندسة الكهربا هتولّع!"*). Obsessed with kW and breakers.
   - **Mara** (leader, Warehouse/Logistics): Blunt, dry humor, zero patience for wasted trips.
   - **Nadia** (scout, Comms): Cool, uses short radio slang (*"حوّل" / "Copy that"*).
   - *(Tip: Use a named farmer from `SETTLER_NAMES` like **Amira** or **Sami** alongside Ruth instead of generic "الفلاح".)*
2. **Tiny Player Memory (5 lines of JSON passed to the LLM):**
   - Store the last 3 completed work orders (`{ id, settler, building, retries }`) + last camp incident (`blackout` / `tank_overflow`).
   - Pass this 100-token snippet to the LLM so settlers remember you: *"إنت اللي أنقذت الموتور امبارح، تعالى الحق المزرعة بقى!"* / *"You fixed the pump overflow yesterday — Teo says the farm is next."*
3. **3-Beat Micro-Stories (Relationships & Escalation via `prevOrderId`):**
   - Chain 3 existing templates into a tiny camp drama using one optional `storyArc` tag in the template table:
     - **Beat 1 (Ruth):** *"الموتور شغال على طول وبيفضي الخزان!"* → Player programs Water Pump.
     - **Beat 2 (Teo, teasing Ruth):** *"إنت وروث فرحانين بالمية، بس الموتور والكشاف سحبوا الكهربا كلها بالليل!"* → Player programs Floodlight / night power rule.
     - **Beat 3 (Mara, stepping in):** *"خلاص بطّلوا خناق — المخزن فاضي والعربية نايمة!"* → Player wires Warehouse restock.
   - Zero extra simulation code; just a 1-sentence callback hint in the LLM prompt.
4. **In-World Reactions (Zero New Models):**
   - When a work order is available, that settler walks near the target building with a pulsing `!` bubble.
   - When solved, they do a quick celebratory hop/wave + floating emoji (`💧🎉⚡`) and later emit occasional 3-second **ambient barks** when your code triggers (e.g., Floodlight snaps on at 18:00 → Teo says *"أخيراً شايف المفك!"*).

---

## 3. Six Concrete Work Orders (4+ Buildings)

### 1. `pump-smart-fill` — **Water Pump** (`Conditions`)
- **Template:** `building: water` · `sensors: tank is low, tank is full` · `actions: pump on, pump off` · `settler: Ruth` · `fixtures: [tank_low, tank_mid, tank_full]` · `sim_grade: pump ON when low, OFF when full` · `expert_extra: keep pump state unchanged at tank_mid (hysteresis — no oscillation)`.
- **Kid (Egyptian Arabic):** *"يا بطل، الموتور شغّال على طول والخزان بيطفح! 💧 خلّيه يشتغل بس لو الخزان فاضي، ويقفل لما يتملي."*
- **Programmer (English):** *"Pump is drawing 8 kW nonstop. Switch ON when `tank is low`, OFF when `tank is full`, and hold state in the mid-band to prevent relay chatter."*
- **Real-World Link:** عوّامة خزان السطح (Rooftop water tank float switch).
- **In-World Reward:** Saves 8 kW intermittently + Ruth celebrates & brings +10 Food.

### 2. `farm-dry-only` — **Hydro Farm** (`Conditions` — Transfer)
- **Template:** `building: farm` · `sensors: soil is dry, battery` · `actions: water crops, rest` · `settler: Ruth (with Farmer Amira)` · `fixtures: [dry_ok_power, wet_ok_power, dry_low_battery]` · `sim_grade: water only on dry` · `expert_extra: do NOT water if battery < 20`.
- **Kid (Egyptian Arabic):** *"الزرع بيغرق مية يا شاطر! 🌱 اسقي المزرعة بس لو الأرض ناشفة، ولو مبلولة خليها ترتاح."*
- **Programmer (English):** *"Hydro Farm is 40% over water budget. Run `water crops` only when `soil is dry` AND `battery >= 20`; otherwise `rest`."*
- **Real-World Link:** حساسات الري بالتنقيط الذكي (Smart soil-moisture drip irrigation).
- **In-World Reward:** Crops shift from pale yellow to lush green + Farmer speeds up (+20% food output).

### 3. `lamp-night-motion` — **Floodlight** (`Events`)
- **Template:** `building: lamp` · `sensors/events: is_night (when night), people nearby` · `actions: turn on, turn off` · `settler: Teo` · `fixtures: [day_busy, night_empty, night_busy]` · `sim_grade: ON at night, OFF by day` · `expert_extra: ON only when is_night AND people nearby (0 wasted night kW)`.
- **Kid (Egyptian Arabic):** *"الكشاف منوّر في عز الضهر وبيسحب كهربا! ☀️ خلّيه يولّع بالليل بس عشان نشوف شغلنا."*
- **Programmer (English):** *"Floodlight wastes 6 kW during daylight and empty hours. Power ON only when `is_night` and `people nearby`; OFF otherwise."*
- **Real-World Link:** لمبة السلم وعمود النور بحساس الحركة والضوء (Photocell / motion-sensor streetlight).
- **In-World Reward:** Settlers work at 100% speed at night in the light cone + Teo hands you 2 Repair Kits.

### 4. `gen-load-shed` — **Generator** (`Compound Conditions / Power Threshold`)
- **Template:** `building: generator` · `sensors: load, battery` · `actions: turn off <building>, turn on <building>` · `settler: Teo` · `fixtures: [load_70, load_105_peak, load_60_recovered]` · `sim_grade: shed non-essential building (workshop) when load > 95, restore when load < 75` · `expert_extra: never shed water pump; restore only if battery > 30`.
- **Kid (Egyptian Arabic):** *"الحقني يا مهندس، القاطع هينزل لما كله يشتغل سوا! ⚡ لو الحِمل عالي، افصل الورشة شوية وشغّلها تاني لما الحِمل يهدى."*
- **Programmer (English):** *"Peak load exceeds 100% at dusk, tripping the breaker. Shed `workshop` when `load > 95`; re-enable when `load < 75` and `battery > 30`. Keep `water` online."*
- **Real-World Link:** القاطع الأوتوماتيك وتخفيف الأحمال في الشبكة (Home breaker & smart-grid load shedding).
- **In-World Reward:** Camp survives sunset with zero brownouts + Teo tunes the Generator (+5 kW headroom).

### 5. `workshop-order-queue` — **Workshop** (`Lists`)
- **Template:** `building: workshop` · `sensors: orders (list), materials` · `actions: craft <item>` · `settler: Mara` · `fixtures: [orders_3_enough_mat, orders_3_low_mat]` · `sim_grade: iterate orders in FIFO order, craft each when materials >= 2` · `expert_extra: skip uncraftable items without crashing or stalling the queue`.
- **Kid (Egyptian Arabic):** *"الناس طالبة حاجات كتير والورشة تايهة! 🧰 امشي على قائمة الطلبات واحد واحد، واعمل كل طلب لو فيه خامات."*
- **Programmer (English):** *"Workshop is hardcoding repair kits and ignoring the queue. Iterate `orders` in FIFO order, crafting each item if `materials >= 2`; guard against empty stock without halting."*
- **Real-World Link:** طابور الطباعة وطلبات المطبخ (Printer spooler / kitchen order queue).
- **In-World Reward:** +2 Repair Kits + Workshop gets a visible speed boost badge.

### 6. `warehouse-auto-restock` — **Warehouse** (`Messages`)
- **Template:** `building: warehouse` · `sensors: stock of materials` · `actions: send "<msg>"` · `settler: Mara & Nadia` · `fixtures: [stock_20, stock_4]` · `sim_grade: broadcast "restock" only when stock of materials < 10` · `expert_extra: rate-limit / send only on threshold crossing (not spamming every tick)`.
- **Kid (Egyptian Arabic):** *"المخزن بيفضى ومحدش بيكلّم العربية! 📡 لو الخامات قلت عن 10، ابعت رسالة للعربية عشان تيجي تملّيه."*
- **Programmer (English):** *"Warehouse runs dry silently. Broadcast `send "restock"` when `stock of materials < 10`, without flooding the radio channel on subsequent ticks."*
- **Real-World Link:** إعادة الطلب الأوتوماتيك في السوبرماركت (Automated inventory reorder / pub-sub webhook).
- **In-World Reward:** Cart-1 wakes up automatically on radio pulse + a new Settler arrives at the camp.

---

## 4. Making Buildings Satisfying to Watch (Minimal Assets)

Zero new 3D models needed. Spend ~1 day on **state-transition juice** using existing meshes, Three.js primitives, `WorldLabels.tsx`, and 50 lines of Web Audio synth:

1. **Live Rule Pill (`WorldLabels.tsx`):** Every programmed building shows a tiny floating status pill with the **last fired rule** (e.g., `✓ tank low → pump ON`, `⏸ soil wet → rest`) plus a pulsing `↻ 1s` badge so players immediately see the thermostat loop working. Flash the pill border green for 0.6s on state change.
2. **Cheap 3D Visual Cues (Primitives & Tints):**
   - **Water Pump:** Translucent cyan vertical fill bar attached to the tank + 3 rising blue droplet sprites while pumping.
   - **Hydro Farm:** Lerp crop tint from dry ochre → vibrant green (or dark flooded blue if overwatered).
   - **Floodlight:** Additive translucent light cone + warm point light snapping on at 18:00.
   - **Generator:** 3-segment LED bar (green / amber / flashing red) + brief camp-light dim warning before a trip.
   - **Warehouse / Comms:** Expanding cyan `RingGeometry` wave pulsing outward toward Cart-1 on `send`.
3. **Procedural Web Audio (No Audio Files Needed):**
   - **Floodlight ON:** Heavy industrial relay *CLUNK + soft hum* (instantly gratifying at sunset).
   - **Water Pump ON/OFF:** Soft mechanical thrum + water glug.
   - **Radio Message:** Crisp 2-tone walkie-talkie chirp (*beep-boop*).
   - **Work Order Solved:** Warm 3-note chord + settler cheer emoji.

---

## 5. What to Simplify / Cut & The 60-Second Judge Demo

### Simplify or Cut (Decisive — 8 Days Left)
1. **Fix the Ch5/Ch6/Ch7 concept mismatch before coding:**
   - Make **Floodlight (Ch6)** use real event triggers (`when night:` / `when day:` or `when people nearby:`) so Events are genuinely distinct from Ch5 Conditions.
   - **Cut "Variables on Generator" from Ch7:** `load` and `battery` are sensors, not variables. Keep Generator load-shedding as a **Compound Conditions work order**, and keep Variables on a real counter (`trips` / `water_used`).
2. **Don't force a mandatory work order after *every* chapter:**
   - Make **1** transfer work order mandatory after Ch5 (Pump → Farm) so every player learns the loop. Make all subsequent settler requests **opt-in `!` markers** in the camp so kids never feel nagged and adults can pull them at will.
3. **Cut simultaneous multi-work-orders for the hackathon:**
   - Strictly **1 active work order card** for all ages. Give programmers depth via *multi-constraint tickets* (like `battery >= 20` + hysteresis), not UI multitasking.
4. **Scope lock for 28–29 Dec (matches your Phase 1–3 MVP):**
   - Ship **Water Pump + Hydro Farm + Floodlight + Generator** with real execution, 4–6 validated work orders, and live AI adaptation. **Defer Workshop Lists and Warehouse Messages** until after the hackathon unless Phase 1–3 finishes early with green tests.
5. **Enforce Fast-Track for adults:**
   - Skip the "do it by hand" step and offer a 1-click "Skip Ch1–2" on the Programmer profile so adult testers hit real building code in under 30 seconds.

### The Single Most Impressive 60-Second Demo Moment for Judges
**"One Template, Two Minds, Zero Hallucinations" (Live Neuro-Symbolic Loop):**
- **0:00–0:15 (3D Camp at Dusk):** Show the unprogrammed Hydro Farm flooding/draining while the floating pill reads `Farm: ALWAYS ON`.
- **0:15–0:30 (8yo Egyptian Kid Profile):** Ruth walks to the Farm. The AI Director sees a `conditions` gap, picks template `farm-dry-only`, and generates live Egyptian Arabic: *"يا بطل، الزرع بيغرق! اسقيه بس لو الأرض ناشفة 🌱"*. Snap 2 Arabic/icon blocks → Run → crops turn green, water stabilizes, Ruth cheers, and *"زي الري بالتنقيط الذكي"* pops up.
- **0:30–0:50 (25yo Programmer Profile — Same Template):** Switch profile on the **exact same `farm-dry-only` template**. The AI rewrites it into an English engineering ticket adding `battery >= 20`. Submit code *without* the battery guard → **Deterministic Sim fails the `dry_low_battery` fixture** (proving the LLM never grades code). HUB gives a 1-line Code Review nudge without leaking the answer. Add `and battery >= 20` → all 3 fixtures turn green → Floodlight *CLUNKS* on at sunset with zero brownout.
- **0:50–0:60 (The Proof):** Flash the compact **AI Trace** pill (`Rule Filter → learningPath Rank → LLM Persona → Sim Verifier → Offline Fallback Ready`). Directly nails **AI Methodology (20%)**, **Best Generative AI**, **Best Arabic AI**, and **Best Social Impact** in one unbroken minute.
