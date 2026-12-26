import type { TranslationDict } from '../../types';

export const enMissions: TranslationDict = {
  // ── Director & Session Notices ──────────────────────────────────────────────
  'mission.newSettler': 'A new settler heard about the valley and is on the way.',
  'mission.tierCamp': 'Settlement tier: Camp',
  'session.toast.jumpedTo': 'Jumped to {label}',
  'session.toast.saved': 'Game saved.',
  'session.toast.saveFailed': 'Could not save: browser storage is unavailable.',
  'session.toast.loaded': 'Game loaded. Running machines restart their programs from line 1.',
  'session.toast.loadFailed': 'That save could not be loaded.',
  'scriptVault.untitled': 'Untitled script',
  'scriptVault.copySuffix': '{name} (copy)',

  // ── Chapter 1: Wake up the Camp ─────────────────────────────────────────────
  'mission.1.act': 'Chapter 1',
  'mission.1.title': 'Wake up the Camp',
  'mission.1.pitch': '',
  'mission.1.brief.problem': 'The Central Hub and Generator are dark — you are alone in the valley.',
  'mission.1.brief.goal': 'Gather scrap to boot the Central Hub and bring the Generator online (60 kW).',
  'mission.1.brief.learn': 'Controls, Hand-Gathering, Binary & Logic Gates.',
  'mission.1.intro.0': 'Nobody is here yet, and the Central Hub is dark. Let’s gather scrap and bring it to the Hub.',
  'mission.1.intro.1': 'I’m still here on your wrist terminal. Bring 3 Materials to the Central Hub and I can move back in.',
  'mission.1.outro.0': 'We saw the lights come on from the ridge! Glad someone got the Hub running.',
  'mission.1.outro.1': 'Wait — that hauler on the road is still looping! Let’s fix it so it can haul for us.',

  'mission.obj.gather-hub.text': 'Gather scrap and carry it to the Central Hub',
  'mission.obj.gather-hub.howTo':
    'Left-click the scrap pile and press Gather (or right-click it), then deliver Materials to the Central Hub.',
  'mission.obj.gather-hub.actionLabel': 'Gather / Deliver',
  'mission.obj.gather-hub.hint.0':
    'Left-click the scrap pile and press Gather (or right-click it), then left-click the Central Hub and press Deliver (or right-click it).',
  'mission.obj.gather-hub.hint.1': 'Or press Show on Map to see where the scrap pile is.',

  'mission.obj.boot-hub.text': 'Boot the Central Hub (guided startup)',
  'mission.obj.boot-hub.howTo': 'Click the Central Hub in the world and press Boot Hub to run the guided startup.',
  'mission.obj.boot-hub.actionLabel': 'Boot Hub',
  'mission.obj.boot-hub.hint.0': 'Press "Boot Hub" to open the guided startup sequence. Follow the glowing steps — no coding needed yet!',

  'mission.obj.gather-gen.text': 'Carry scrap to the Generator',
  'mission.obj.gather-gen.howTo':
    'Left-click the scrap pile and press Gather (or right-click it), then deliver Materials to the Generator.',
  'mission.obj.gather-gen.actionLabel': 'Gather / Deliver',
  'mission.obj.gather-gen.hint.0':
    'Left-click the scrap pile and press Gather (or right-click it), then left-click the damaged Generator and press Deliver (or right-click it).',

  'mission.obj.start-gen.text': 'Start the Generator (guided startup)',
  'mission.obj.start-gen.howTo': 'Click the Generator and press Start Generator to solve its logic gate circuit.',
  'mission.obj.start-gen.actionLabel': 'Start Generator',
  'mission.obj.start-gen.hint.0': 'Press "Start Generator", then pick the right Logic Gate chip (AND / OR / XOR) for each broken slot so both coils get 1.',

  // ── Chapter 2: Fix the Hauler (Sequence) ────────────────────────────────────
  'mission.2.act': 'Chapter 2',
  'mission.2.title': 'Fix the Hauler (Sequence)',
  'mission.2.pitch': '',
  'mission.2.brief.problem': 'A runaway Hauler is stuck in an endless loop on the road and will not bring Materials.',
  'mission.2.brief.goal': 'Stop and repair Cart-1, then fix its scrambled instructions so it delivers to the Hub.',
  'mission.2.brief.learn': 'Sequence (putting commands in the exact order a machine needs).',
  'mission.2.intro.0': 'Stop the runaway hauler, repair it, and we’ll teach it its first job by putting steps in order.',
  'mission.2.outro.0': 'Cart-1 delivered! Getting the steps in the right order is called a Sequence.',

  'mission.obj.stop.text': 'Stop the runaway hauler',
  'mission.obj.stop.howTo': 'Click the runaway Hauler on the road, then press Stop it in the inspector.',
  'mission.obj.stop.actionLabel': 'Stop it',
  'mission.obj.stop.hint.0': 'Click the hauler on the road, then press Stop it.',

  'mission.obj.repair.text': 'Repair the hauler',
  'mission.obj.repair.howTo': 'Click the stopped Hauler and press Repair (costs 2 Materials).',
  'mission.obj.repair.actionLabel': 'Repair',
  'mission.obj.repair.hint.0': 'Click the hauler and press Repair. It takes 2 Materials.',

  'mission.obj.order.text': 'Get Cart-1 to bring Materials to the Hub',
  'mission.obj.order.howTo': 'Click Cart-1, press Program, reorder its steps (Scrap → Pick up → Hub → Drop), and press Run.',
  'mission.obj.order.actionLabel': 'Open program',
  'mission.obj.order.hint.0': 'Press Run and watch which step Cart-1 gets stuck on.',
  'mission.obj.order.hint.1': 'Cart-1 has to be at the scrap pile and pick up before it can drop anything at the hub.',

  'mission.obj.request-pump-site.text': "Ruth's request: Deliver materials to the Water Pump site",
  'mission.obj.request-pump-site.howTo': 'Water Pump site: haul materials from the scrap pile to the building site, and return to the Hub at the end.',
  'mission.obj.request-pump-site.actionLabel': 'Program Cart-1',
  'mission.obj.request-pump-site.hint.0': 'Soon we will grow crops and they need water! Deliver materials to the Water Pump site.',
  'mission.obj.request-pump-site.hint.1': 'Water Pump site: haul materials from the scrap pile to the building site, and return to the Hub at the end.',

  // ── Chapter 3: Routes, Counters & Decisions ─────────────────────────────────
  'mission.3.act': 'Chapter 3',
  'mission.3.title': 'Routes, Counters & Decisions',
  'mission.3.pitch': '',
  'mission.3.brief.problem': 'Cart-1 only carries 4 Materials per trip, loses count of trips, and crashes when the Hub is full.',
  'mission.3.brief.goal': 'Deliver 16 Materials, count trips out loud, and guard against a full Hub.',
  'mission.3.brief.learn': 'Loops, Variables & Conditionals (repeat, set, and if / else in your program).',
  'mission.3.intro.0': 'The camp needs 16 Materials, but Cart-1 only carries 4 per trip. Let’s see how to make that easy.',
  'mission.3.outro.0': 'Sequence, Loops, Variables, and Conditions — you are programming with real code!',

  'mission.obj.loop.text': 'Fill the Central Hub: deliver 16 Materials to the Hub using a loop',
  'mission.obj.loop.howTo': 'Wrap your Hub delivery steps in "repeat 4 times:" so Cart-1 fills the Central Hub.',
  'mission.obj.loop.actionLabel': 'Open program',
  'mission.obj.loop.hint.0': 'Press Run once and count how many Materials one trip brings to the Hub.',
  'mission.obj.loop.hint.1': 'Repeat the whole Hub route four times, then press Run.',

  'mission.obj.variables.text': 'Count Cart-1’s deliveries to the Central Hub out loud',
  'mission.obj.variables.howTo': 'Use a variable (set trips to 0, add 1 after each Hub drop, say trips).',
  'mission.obj.variables.actionLabel': 'Open program',
  'mission.obj.variables.hint.0': 'Press Run and listen: Cart-1 says "Trip done!" but never which trip.',
  'mission.obj.variables.hint.1': 'Start a variable at 0 before the loop, add 1 after each drop ("set trips to trips + 1"), then "say trips".',

  'mission.obj.conditions.text': 'Stop Cart-1 crashing into a full Hub',
  'mission.obj.conditions.actionLabel': 'Open program',
  'mission.obj.conditions.hint.0': 'Press Run and watch what happens when the Hub has no room.',
  'mission.obj.conditions.hint.1': 'Check before dropping: "if hub is full:" then wait or stop, "else:" drop all.',

  'mission.obj.request-lamp-night.text': "Teo's request: Program the Floodlight: ON at night, OFF by day",
  'mission.obj.request-lamp-night.howTo': 'Floodlight control: turn ON at night, OFF by day, and OFF if battery is below 20%.',
  'mission.obj.request-lamp-night.actionLabel': 'Open Building Code',
  'mission.obj.request-lamp-night.hint.0': 'Chief! The floodlight stays ON at noon and leaves us in the dark at night — work is stuck.',
  'mission.obj.request-lamp-night.hint.1': 'Floodlight control: turn ON at night, OFF by day, and OFF if battery is below 20%.',

  // ── Chapter 4: Solve Camp Problems ──────────────────────────────────────────
  'mission.4.act': 'Chapter 4',
  'mission.4.title': 'Solve Camp Problems',
  'mission.4.pitch': 'Food is running low, storage is filling up, and the camp needs power and repair kits.',
  'mission.4.brief.problem': 'Settlers are getting hungry, the Hub fills up at 80 items, and power is nearing its 60 kW limit.',
  'mission.4.brief.goal': 'Build Water Pump, Hydro Farm, Warehouse, Shelter, Solar Array, and Workshop.',
  'mission.4.brief.learn': 'Building Dependencies & Logistics (programming each building so the camp runs itself).',
  'mission.4.intro.0': 'Our Food is running low — hungry settlers slow way down! Make sure the Water Pump is running, then build a Hydro Farm to grow Food.',
  'mission.4.outro.0': 'Water, Food, Storage, Shelters, Solar power, and a Workshop. Home Valley is thriving!',
  'mission.4.outro.1': 'Now let’s learn how buildings and code share the same superpower: Functions (Inputs → Outputs)!',

  'mission.obj.water.text': 'Ruth: Food is low → build & program the Water Pump',
  'mission.obj.water.howTo': 'Click your Water Pump (or build one from the Shop, B), then open Program and run its code.',
  'mission.obj.water.actionLabel': 'Build',
  'mission.obj.water.hint.0': 'Open the Shop (B) and place a Water Pump (18 Materials), or click your existing Water Pump.',
  'mission.obj.water.hint.1': 'Once built, click the Water Pump → Program, write "pump water" (or a status rule), and press ▶ Run.',

  'mission.obj.farm.text': 'Ruth: Crops need to grow → build & program a Hydro Farm (Food)',
  'mission.obj.farm.howTo': 'Build a Hydro Farm from the Shop (B), then click it → Program (e.g. "route output to hub" or "grow food") and press Run.',
  'mission.obj.farm.actionLabel': 'Build',
  'mission.obj.farm.hint.0': 'Open the Shop (B) and place a Hydro Farm (16 Materials). It depends on your powered Water Pump to grow Food.',
  'mission.obj.farm.hint.1': 'Once built, click the Hydro Farm → Program, write "grow food" or "route output to hub", and press ▶ Run.',

  'mission.obj.warehouse.text': 'Mara: Hub is filling up → build & program a Warehouse (+240 storage)',
  'mission.obj.warehouse.howTo': 'Build a Warehouse from the Shop (B), then click it → Program (e.g. say "Warehouse ready") and press Run.',
  'mission.obj.warehouse.actionLabel': 'Build',
  'mission.obj.warehouse.hint.0': 'A Warehouse takes 24 Materials. With "go to building site" + "drop all", Cart-1 automatically delivers to whichever site needs Materials next!',
  'mission.obj.warehouse.hint.1': 'Once built, click the Warehouse → Program, add a status/alert line like say "Warehouse ready", and press ▶ Run.',

  'mission.obj.shelter.text': 'Mara: Newcomers need beds → build a Shelter',
  'mission.obj.shelter.actionLabel': 'Build',
  'mission.obj.shelter.hint.0': 'Open the Shop (B) and place a Shelter (14 Materials, 8 kW). More beds bring more newcomers — each arrives with a fixed job (👷 Worker, 🌾 Farmer or 🔧 Engineer).',

  'mission.obj.solar.text': 'Teo: Power is near 60 kW → build a Solar Array (+25 kW by day)',
  'mission.obj.solar.actionLabel': 'Build',
  'mission.obj.solar.hint.0': 'Generator = 1 heavy main plant (60 kW). Solar Array = +25 kW daytime power (20 Materials).',

  'mission.obj.workshop.text': 'Teo: Cart-2 is broken → build a Workshop (makes Repair Kits)',
  'mission.obj.workshop.actionLabel': 'Build',
  'mission.obj.workshop.hint.0': 'Shop (B) → Workshop.',

  'mission.obj.night-lamp.text': 'Ruth: Night slows dark buildings by 50% → build a Floodlight and program it with if is_night:',
  'mission.obj.night-lamp.actionLabel': 'Build Floodlight',
  'mission.obj.night-lamp.hint.0': 'Shop (B) → Floodlight (6 Materials, 6 kW) near your Farm or Workshop.',
  'mission.obj.night-lamp.hint.1': 'Click the Floodlight → Program. Use the + buttons: "if is_night", "turn on", "else", "turn off", then ▶ Run.',

  'mission.obj.request-farm-night-light.text': "Ruth's request: Light the Hydro Farm at night (≤ 24m Floodlight rule)",
  'mission.obj.request-farm-night-light.howTo': 'Farm lighting: place and program a floodlight within 24m of the Hydro Farm so it turns ON at night and OFF by day.',
  'mission.obj.request-farm-night-light.actionLabel': 'Open Building Code',
  'mission.obj.request-farm-night-light.hint.0': 'Chief, crops crawl at night in the dark! Put a floodlight near the farm with a night rule.',
  'mission.obj.request-farm-night-light.hint.1': 'Farm lighting: place and program a floodlight within 24m of the Hydro Farm so it turns ON at night and OFF by day.',

  // ── Chapter 5: Buildings, Functions & Logs ──────────────────────────────────
  'mission.5.act': 'Chapter 5',
  'mission.5.title': 'Buildings, Functions & Logs',
  'mission.5.pitch': 'Program your Workshop’s Input/Output, master Functions/Parameters/Return, and monitor your camp with Report & Logs.',
  'mission.5.brief.problem': "The Workshop is idle, Cart-2 is broken, Cart-1's route is copy-pasted, and you need live monitoring.",
  'mission.5.brief.goal': 'Craft a Repair Kit, fix Cart-2, refactor Cart-1 with functions, and inspect Report (I) & Logs (K).',
  'mission.5.brief.learn': 'Building Orders, Functions, Parameters, Return Values & Live Monitoring.',
  'mission.5.intro.0': 'The Workshop is built, but it isn’t making anything. Cart-2 still needs a Repair Kit.',
  'mission.5.outro.0': 'Building Code, Functions, Parameters, and Return Outputs — you actually ran all of them in the valley!',
  'mission.5.outro.1': 'Now you can monitor your entire camp in Report (I) and watch live script logs anytime in Logs (K)!',
  'mission.5.outro.2': 'Next up: Lists — visiting multiple scrap piles cleanly with one loop.',

  'mission.obj.program-workshop.text': 'Give the Workshop an order: make a Repair Kit',
  'mission.obj.program-workshop.actionLabel': 'Give order',
  'mission.obj.program-workshop.hint.0': 'Open the Workshop code, add "craft repair kit", press Run.',

  'mission.obj.fix-cart2.text': 'Use the kit: repair Cart-2',
  'mission.obj.fix-cart2.actionLabel': 'Repair',
  'mission.obj.fix-cart2.hint.0': 'Click Cart-2 (east of the Hub) → Repair.',

  'mission.obj.func-define.text': 'Step 2 (Functions): Wrap your haul steps in "function bring_scrap():" and call it in Cart-1',
  'mission.obj.func-define.actionLabel': 'Edit Code',
  'mission.obj.func-define.hint.0': 'Why a function instead of a loop? A function gives a name to a job so you can call it before & after other tasks (like say "Checking camp") and upgrade it in one place.',
  'mission.obj.func-define.hint.1': 'Define "function bring_scrap():" with your 4 haul steps indented inside, then call bring_scrap() below it.',

  'mission.obj.func-params.text': 'Step 3 (Parameters): Upgrade your function to haul(source, dest) so it serves BOTH scrap piles',
  'mission.obj.func-params.actionLabel': 'Edit Code',
  'mission.obj.func-params.hint.0': 'Problem: bring_scrap() is hardcoded to one pile & one store. Adding (source, dest) lets ONE function haul from any pile to any destination!',
  'mission.obj.func-params.hint.1': 'Update your function to "function haul(source, dest):" with "go to source" and "go to dest", then call haul("scrap pile", "warehouse") AND haul("east scrap pile", "warehouse").',

  'mission.obj.func-return.text': 'Step 4 (Return): Add pick_dest() returning "warehouse" or "hub", then pass its result into haul()',
  'mission.obj.func-return.actionLabel': 'Edit Code',
  'mission.obj.func-return.hint.0': 'Problem: Typing "warehouse" or "hub" by hand breaks when storage fills up. A helper function with "return" picks the right place automatically!',
  'mission.obj.func-return.hint.1': 'Keep your haul(source, dest) function! Add "function pick_dest():" (if hub is full -> return "warehouse", else -> return "hub"), then write "set dest to pick_dest()" and "haul(\\"scrap pile\\", dest)".',

  'mission.obj.open-report.text': 'Monitor: Food keeps disappearing → open the Report (I) and inspect Goods Movement',
  'mission.obj.open-report.actionLabel': 'Open Report',
  'mission.obj.open-report.hint.0': 'Click Report in the bottom bar (or press I) to see every building’s IN → OUT and economy status.',

  'mission.obj.log-machine.text': 'Monitor: Make Cart-1 log each trip with `say "Haul done"`, then open Logs (K)',
  'mission.obj.log-machine.actionLabel': 'Edit Cart-1',
  'mission.obj.log-machine.hint.0': 'Open Cart-1, add a line like `say "Haul done"` (or `print "Haul done"`), press Run, then click Logs (K) in the bottom bar.',

  'mission.obj.log-building.text': 'Monitor: Log Workshop crafting with `say "Kit ready"` in the Workshop code',
  'mission.obj.log-building.actionLabel': 'Edit Workshop',
  'mission.obj.log-building.hint.0': 'Open Workshop Code, add `say "Kit ready"` (or `print "Kit ready"`), and press Run Building Code to see it appear in the Log Console!',

  'mission.obj.request-two-carts.text': "Mara's request: Share one function across both carts",
  'mission.obj.request-two-carts.howTo': 'Two carts: define one shared function with parameters so both carts can use it.',
  'mission.obj.request-two-carts.actionLabel': 'Program Cart-1',
  'mission.obj.request-two-carts.hint.0': 'Each cart has separate code and one keeps messing up! Make one shared function for both.',
  'mission.obj.request-two-carts.hint.1': 'Two carts: define one shared function with parameters so both carts can use it.',

  // ── Chapter 6: Supply Network (Lists) ───────────────────────────────────────
  'mission.6.act': 'Chapter 6',
  'mission.6.title': 'Supply Network (Lists)',
  'mission.6.pitch': 'Visit multiple scrap piles in one clean loop using Lists and "for each".',
  'mission.6.brief.problem': 'The main scrap pile is almost gone and it does not grow back. Cart-1 only knows one pile.',
  'mission.6.brief.goal': 'Make Cart-1 gather from 2 piles in one loop, add a 3rd pile to the same list, then feed 2 building sites from a list.',
  'mission.6.brief.learn': 'Lists & "for each" Loops (handling multiple places with one clean loop).',
  'mission.6.intro.0': 'The main scrap pile is nearly empty, and scrap no longer grows back! Put 2 piles in a List [...] and use "for each" so Cart-1 visits both.',
  'mission.6.outro.0': 'One list, one loop, multiple piles! Next: what happens when a pile runs completely empty?',

  'mission.obj.use-lists.text': 'Problem 1: The main pile is running out → use a List + "for each" so Cart-1 gathers from 2 piles',
  'mission.obj.use-lists.howTo': 'Put two scrap piles in a list, then use a "for each" loop so Cart-1 visits both.',
  'mission.obj.use-lists.actionLabel': 'Edit Code',
  'mission.obj.use-lists.hint.0': 'Use a list of scrap piles and a "for each" loop so the same haul steps visit every pile in the list.',
  'mission.obj.use-lists.hint.1': 'Wait for Cart-1 to actually visit both piles and deliver.',

  'mission.obj.grow-list.text': 'Problem 2: One pile is not enough → add "north scrap pile" to the SAME list (no new loop)',
  'mission.obj.grow-list.howTo': 'Add a third pile to your existing list without writing a second loop.',
  'mission.obj.grow-list.actionLabel': 'Edit Code',
  'mission.obj.grow-list.hint.0': 'Only update the list so it includes the new north scrap pile; keep your loop unchanged.',

  'mission.obj.list-sites.text': 'Problem 3: Two new buildings wait for Materials → a list of building sites, one loop',
  'mission.obj.list-sites.howTo': 'Place two buildings, put their site names in a list, and loop over them.',
  'mission.obj.list-sites.actionLabel': 'Edit Code',
  'mission.obj.list-sites.hint.0': 'Place 2 buildings (B). Each new site has a code name on its card.',
  'mission.obj.list-sites.hint.1': 'Store those site names in a list and use one "for each" loop to haul materials to each site.',

  'mission.obj.request-site-list.text': "Mara's request: Supply the new building sites using a list and for each",
  'mission.obj.request-site-list.howTo': 'Site list: store the building sites in a list, loop through them with for each, and skip finished sites.',
  'mission.obj.request-site-list.actionLabel': 'Program Cart-1',
  'mission.obj.request-site-list.hint.0': 'Placed a Shelter and a Battery Bank site! Put them in a list with for each.',
  'mission.obj.request-site-list.hint.1': 'Site list: store the building sites in a list, loop through them with for each, and skip finished sites.',

  // ── Chapter 7: Never Stop (Error Handling) ──────────────────────────────────
  'mission.7.act': 'Chapter 7',
  'mission.7.title': 'Never Stop (Error Handling)',
  'mission.7.pitch': 'Upgrade your evolving Cart-1 script with "try / on error" so it skips empty piles and serves every building automatically forever.',
  'mission.7.brief.problem': 'Roadside scrap just ran dry! If any pile in your list runs empty or a store fills up, an unprotected hauler crashes and stops serving the camp.',
  'mission.7.brief.goal': 'Keep your haul() + pick_dest() + piles list, include "roadside scrap", and wrap haul() in "try / on error" so Cart-1 recovers and keeps delivering.',
  'mission.7.brief.learn': 'Error Handling (try / on error) — finishing your self-sufficient Autonomous Camp Hauler!',
  'mission.7.intro.0': 'Heads up — "roadside scrap" just ran empty! Keep your own Cart-1 script, add "roadside scrap" to your piles list, and wrap your haul call in "try: / on error:" so Cart-1 skips empty piles and serves the whole camp automatically!',
  'mission.7.outro.0': 'It caught the failure and recovered all on its own! Now we are ready to reach survivors beyond the valley.',

  'mission.obj.catch-error.text': 'Wrap your haul in "try / on error" (testing empty "roadside scrap") so Cart-1 recovers & delivers automatically',
  'mission.obj.catch-error.howTo': 'Include the empty "roadside scrap" pile in your list and protect your haul with try / on error.',
  'mission.obj.catch-error.actionLabel': 'Edit Cart-1',
  'mission.obj.catch-error.hint.0': 'Put "roadside scrap" in your piles list so Cart-1 hits the empty pile first.',
  'mission.obj.catch-error.hint.1': 'Wrap the haul step in "try:", and put a recovery step (like say or wait) under "on error:".',
  'mission.obj.catch-error.hint.2': 'Think about how Cart-1 can recover and keep serving the camp instead of stopping on the first error.',

  'mission.obj.request-warehouse-full.text': "Teo's request: Recover when the Warehouse is full (try / on error → hub)",
  'mission.obj.request-warehouse-full.howTo': 'Warehouse full: wrap unloading in try / on error, fall back to the Hub, and log where it failed.',
  'mission.obj.request-warehouse-full.actionLabel': 'Program Cart-1',
  'mission.obj.request-warehouse-full.hint.0': 'The Warehouse is full and Cart-1 crashed! Wrap delivery in try / on error and go to hub.',
  'mission.obj.request-warehouse-full.hint.1': 'Warehouse full: wrap unloading in try / on error, fall back to the Hub, and log where it failed.',

  // ── Chapter 8: Radio Tower (Encoding) ───────────────────────────────────────
  'mission.8.act': 'Chapter 8',
  'mission.8.title': 'Radio Tower (Encoding)',
  'mission.8.pitch': 'Build a Comm Tower and decode a night radio signal to summon a Scout from beyond the ridge.',
  'mission.8.brief.problem': 'We need a Scout to map the outer valley, and incoming radio signals are only clear at night.',
  'mission.8.brief.goal': 'Build a powered Comm Tower and decode the night transmission (Numbers → Letters & Caesar Shift).',
  'mission.8.brief.learn': 'Data Encoding (how computers turn numbers into letters and decode shifted ciphers).',
  'mission.8.intro.0': 'Weak transmissions are bouncing off the ridge after sunset! Build a Comm Tower, wait for night, and decode the signal to guide a Scout home.',
  'mission.8.outro.0': 'Scout Nadia is here, and she knows the land beyond the ridge. Each night the radio may bring someone new.',

  'mission.obj.build-comms.text': 'Step 1: Build and power a Comm Tower',
  'mission.obj.build-comms.howTo': 'Open the Shop (B) and build a powered Comm Tower (24 Materials, 12 kW).',
  'mission.obj.build-comms.actionLabel': 'Build Comm Tower',
  'mission.obj.build-comms.hint.0': 'Open the Shop (B) → Comm Tower (24 Materials, 12 kW). Make sure your power grid can supply it.',

  'mission.obj.decode-radio.text': 'Step 2: Wait for dusk, then decode the incoming signal at the Comm Tower',
  'mission.obj.decode-radio.hint.0': 'Sunset arrives shortly after Chapter 8 begins. When "A radio signal is coming in" shows, click the Comm Tower → "📻 Decode signal".',
  'mission.obj.decode-radio.hint.1': 'Stage 1: each number is one letter, counted from A (1=A, 2=B, 3=C…). The Library page "Encoding" has the table. Stage 2: every letter moved by the same amount: turn the wheel until it reads as a job.',

  'mission.obj.nadia-dawn.text': 'Step 3: Nadia hears your signal and walks into camp',
  'mission.obj.nadia-dawn.hint.0': 'Scout Nadia is on her way to the Hub. Watch for her arrival and welcome her to camp!',

  'mission.obj.request-lamp-battery.text': "Teo's request: Protect the battery: turn off the Floodlight when battery is low",
  'mission.obj.request-lamp-battery.howTo': 'Floodlight battery guard: turn ON at night when battery >= 10..40%, OFF at 5%, and OFF by day.',
  'mission.obj.request-lamp-battery.actionLabel': 'Open Building Code',
  'mission.obj.request-lamp-battery.hint.0': 'The floodlight stayed ON and drained our battery! At what % should we turn it off even at night?',
  'mission.obj.request-lamp-battery.hint.1': 'Floodlight battery guard: turn ON at night when battery >= 10..40%, OFF at 5%, and OFF by day.',

  // ── Chapter 9: Outer Valley (Delegation) ────────────────────────────────────
  'mission.9.act': 'Chapter 9',
  'mission.9.title': 'Outer Valley (Delegation)',
  'mission.9.pitch': 'Give Nadia orders in code. She works on her own while your code goes on.',
  'mission.9.brief.problem': 'Five places beyond camp are unknown. Nadia can search them, but she only does what her orders say.',
  'mission.9.brief.goal': 'Write orders for Nadia, get the results back when she returns, and reach the far valley.',
  'mission.9.brief.learn': 'Delegation: give an order, keep going, and handle the answer later ("when nadia returns:").',
  'mission.9.intro.0': 'Nadia knows the land out there. Click her and press "Give orders". She goes where your code tells her.',
  'mission.9.outro.0': 'The whole valley is on the map, and you never walked a step of it. That is delegation. The valley is yours!',

  'mission.obj.order-explore.text': 'Problem 1: Nobody knows what is out there. Order Nadia to the rail yard',
  'mission.obj.order-explore.howTo': 'Select Nadia and open Give orders. Where should she scout first?',
  'mission.obj.order-explore.hint.0': 'Click Nadia and press "Give orders". Drag a "send nadia to explore" block under When Run, pick "rail yard", and press Run orders.',
  'mission.obj.order-explore.hint.1': 'She walks slowly (slower at night with her torch).',

  'mission.obj.order-bring.text': 'Problem 2: She saw scrap but came back empty. Make her bring it',
  'mission.obj.order-bring.howTo': 'Nadia found scrap but returned empty-handed. What should she pack for the trip home?',
  'mission.obj.order-bring.hint.0': 'Snap a "tell nadia to bring" block set to "scrap" above your explore block.',

  'mission.obj.order-when.text': 'Problem 3: "say nadia.found" says "nothing". Hear her report when she is back',
  'mission.obj.order-when.howTo': 'Watch when Nadia leaves and when her finding changes. When should she report it?',
  'mission.obj.order-when.hint.0': 'Your orders do not wait for Nadia, so what she found is still "nothing" right after explore.',
  'mission.obj.order-when.hint.1': 'Drag out a "when nadia returns" block and snap "say what nadia found" inside it.',

  'mission.obj.find-mechanic.text': 'Someone is stuck at the old garage. Send Nadia there',
  'mission.obj.find-mechanic.howTo': 'Check the places in Give orders. Which one might have a mechanic?',
  'mission.obj.find-mechanic.hint.0': 'Pick "garage" in your explore block and press Run orders.',

  'mission.obj.build-truck.text': 'The far valley is too far to walk. Build a Garage and the Scout Truck',
  'mission.obj.build-truck.actionLabel': 'Build Garage',
  'mission.obj.build-truck.hint.0': 'Build a Garage (Mechanic Jules works there), then click it and press "Build Scout Truck" (30 Materials + 4 Repair Kits).',

  'mission.obj.far-valley.text': 'Same code, new place: send Nadia to the far valley',
  'mission.obj.far-valley.howTo': 'Nadia has a truck now. Can you reuse your orders for the new destination?',
  'mission.obj.far-valley.hint.0': 'Pick "far valley" in your explore block with your "when nadia returns" block in place.',

  'mission.obj.request-nadia-explore.text': "Nadia's request: Send Nadia to explore the far valley and handle when nadia returns",
  'mission.obj.request-nadia-explore.howTo': 'Send Nadia to explore the far valley and handle her report when she returns.',
  'mission.obj.request-nadia-explore.hint.0': 'Send me to explore the far valley, and decide what to do when I return!',
  'mission.obj.request-nadia-explore.hint.1': 'Send Nadia to explore the far valley and handle her report when she returns.',

  // ── Side Requests ───────────────────────────────────────────────────────────
  'request.cart2.title': 'The hauler by the scrap',
  'request.cart2.text': 'Repair Cart-2, east of the Hub. It needs 1 Repair Kit.',
  'request.cart2.reward': 'Library: Group programs',
  'request.workshop.title': 'Tools for the camp',
  'request.workshop.text': 'Build a Workshop. It turns Materials into Repair Kits.',
  'request.workshop.reward': '2 new settlers',
  'request.shelters.title': 'Room for the newcomers',
  'request.shelters.text': 'Have 2 Shelters finished.',
  'request.shelters.reward': '2 new settlers',
  'request.efficient.title': 'Efficiency goal',
  'request.efficient.text': 'Haulers deliver 30 resources in one in-game day.',
  'request.efficient.reward': '2 Repair Kits',
};
