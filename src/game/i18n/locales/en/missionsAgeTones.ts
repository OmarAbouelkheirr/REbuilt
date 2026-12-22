import { expandAgeTones } from '../../ageTone';
import type { TranslationDict } from '../../types';

/**
 * Age-adapted English phrasing for chapter briefs, story intros, objectives,
 * and side requests. Same underlying goal/mechanics; tone and phrasing match the learner's age band.
 */
export const enMissionsAgeTones: TranslationDict = expandAgeTones({
  // ── Chapter 1: Wake up the Camp ─────────────────────────────────────────────
  'mission.1.brief.problem': {
    under_10: 'The whole camp is dark and sleepy! The Hub and Generator need your help to wake up.',
    '10_13': 'The Central Hub and Generator are dark — you are the first one here to get them running.',
    '14_17': 'The Central Hub and Generator are offline with no valley power — time to bring them back up.',
    '18_plus': 'Central Hub and Generator are offline; the valley lacks power and requires cold boot.',
  },
  'mission.1.brief.goal': {
    under_10: 'Gather scrap, wake up the Hub, and turn on the Generator so the lights come back!',
    '10_13': 'Gather scrap, boot the Central Hub, and bring the Generator online (60 kW).',
    '14_17': 'Deliver materials to boot the Central Hub and restore 60 kW from the Generator.',
    '18_plus': 'Supply materials to initialize the Central Hub and restore 60 kW Generator output.',
  },
  'mission.1.intro.0': {
    under_10: 'Hey hero! Everything is still dark and quiet. Let’s gather some scrap and wake up the Hub!',
    '10_13': 'Nobody is here yet, and the Central Hub is dark. Let’s gather scrap and bring it to the Hub.',
    '14_17': 'Camp is empty and the Central Hub is offline. Grab some scrap and deliver it to start the boot.',
    '18_plus': 'Central Hub is offline and the valley is unpopulated. Collect scrap and deliver it to initialize the Hub.',
  },
  'mission.obj.gather-hub.text': {
    under_10: 'Gather scrap and bring it to the Hub to wake it up!',
    '10_13': 'Gather scrap from the pile and deliver it to the Central Hub.',
    '14_17': 'Collect materials from the scrap pile and deliver them to the Central Hub.',
    '18_plus': 'Collect scrap materials and deliver to the Central Hub.',
  },
  'mission.obj.gather-hub.howTo': {
    under_10: 'Click the scrap pile to pick some up, then click the Hub to drop it off!',
    '10_13': 'Left-click the scrap pile and press Gather (or right-click), then deliver to the Central Hub.',
    '14_17': 'Gather from the scrap pile (left-click → Gather or right-click), then deliver to the Hub.',
    '18_plus': 'Gather from scrap pile (right-click shortcut supported), then deliver to Central Hub.',
  },
  'mission.obj.boot-hub.text': {
    under_10: 'Wake up the Hub! (follow the glowing steps)',
    '10_13': 'Boot the Central Hub using the guided startup.',
    '14_17': 'Run the Central Hub guided boot sequence.',
    '18_plus': 'Execute Central Hub guided boot sequence.',
  },
  'mission.obj.boot-hub.howTo': {
    under_10: 'Click the Hub, press "Boot Hub", and tap the glowing steps!',
    '10_13': 'Click the Central Hub and press Boot Hub to follow the startup steps.',
    '14_17': 'Select the Central Hub and press Boot Hub to complete initialization.',
    '18_plus': 'Select Central Hub → Boot Hub to complete system initialization.',
  },
  'mission.obj.gather-gen.text': {
    under_10: 'Bring scrap to the Generator so we can turn it on!',
    '10_13': 'Gather scrap and carry it to the damaged Generator.',
    '14_17': 'Deliver scrap materials to the offline Generator.',
    '18_plus': 'Deliver scrap materials to the Generator unit.',
  },
  'mission.obj.gather-gen.howTo': {
    under_10: 'Grab scrap from the pile just like before, and take it to the Generator!',
    '10_13': 'Gather from the scrap pile, then deliver Materials to the damaged Generator.',
    '14_17': 'Gather from the scrap pile, then right-click the Generator to deliver.',
    '18_plus': 'Collect materials from the scrap pile and deliver to the Generator.',
  },
  'mission.obj.start-gen.text': {
    under_10: 'Turn on the Generator and bring back the lights!',
    '10_13': 'Start the Generator by solving its logic gate puzzle.',
    '14_17': 'Bring the Generator online by completing the logic gate circuit.',
    '18_plus': 'Initialize Generator by completing the logic gate circuit (AND / OR / XOR).',
  },
  'mission.obj.start-gen.howTo': {
    under_10: 'Click the Generator, press "Start Generator", and pick the right gate pieces!',
    '10_13': 'Click the Generator and press Start Generator to solve its logic gate circuit.',
    '14_17': 'Open the Generator → Start Generator and place the correct logic gates.',
    '18_plus': 'Open Generator → Start Generator; assign gates so both coils output 1.',
  },

  // ── Chapter 2: Fix the Hauler (Sequence) ────────────────────────────────────
  'mission.2.brief.problem': {
    under_10: 'A little cart is zooming in circles on the road and can’t bring us any scrap!',
    '10_13': 'A runaway Hauler is looping endlessly on the road and won’t deliver Materials.',
    '14_17': 'Cart-1 is stuck in a useless loop on the road because its instructions are scrambled.',
    '18_plus': 'Unit Cart-1 is locked in an unproductive loop due to damage and out-of-order instructions.',
  },
  'mission.2.brief.goal': {
    under_10: 'Stop the cart, fix it up, and put its steps in order so it brings scrap home!',
    '10_13': 'Stop and repair Cart-1, then fix its scrambled steps so it delivers to the Hub.',
    '14_17': 'Stop and repair Cart-1, then reorder its commands to haul materials to the Hub.',
    '18_plus': 'Halt and repair Cart-1, then correct its command sequence to deliver materials to the Hub.',
  },
  'mission.2.intro.0': {
    under_10: 'Look at that runaway cart! Stop it, fix it, and let’s teach it the right order of steps!',
    '10_13': 'Stop the runaway hauler, repair it, and we’ll teach it its first job by putting steps in order.',
    '14_17': 'Stop and repair the runaway cart so we can fix its instruction order and start hauling.',
    '18_plus': 'Halt and repair Cart-1, then correct its instruction sequence to begin material deliveries.',
  },
  'mission.obj.stop.text': {
    under_10: 'Stop the runaway cart on the road!',
    '10_13': 'Stop the runaway hauler on the road.',
    '14_17': 'Halt Cart-1 on the road.',
    '18_plus': 'Stop moving unit Cart-1.',
  },
  'mission.obj.stop.howTo': {
    under_10: 'Click the zooming cart, then press the "Stop it" button!',
    '10_13': 'Click the runaway Hauler on the road, then press Stop it in the panel.',
    '14_17': 'Select Cart-1 on the road and click Stop it in the inspector.',
    '18_plus': 'Select Cart-1 and trigger Stop it to halt execution.',
  },
  'mission.obj.repair.text': {
    under_10: 'Fix the cart so it can work again!',
    '10_13': 'Repair the stopped hauler (costs 2 Materials).',
    '14_17': 'Repair Cart-1 (requires 2 Materials).',
    '18_plus': 'Repair unit Cart-1 (cost: 2 Materials).',
  },
  'mission.obj.repair.howTo': {
    under_10: 'Click the stopped cart and press "Repair"!',
    '10_13': 'Click the stopped Hauler and press Repair (costs 2 Materials).',
    '14_17': 'Select the stopped cart and click Repair (uses 2 Materials).',
    '18_plus': 'Select halted Cart-1 → Repair (2 Materials).',
  },
  'mission.obj.order.text': {
    under_10: 'Put Cart-1’s steps in order so it brings scrap to the Hub!',
    '10_13': 'Get Cart-1 to bring Materials to the Hub by ordering its steps.',
    '14_17': 'Reorder Cart-1’s commands so it hauls Materials from scrap pile to Hub.',
    '18_plus': 'Correct Cart-1’s command sequence: scrap pile → pick up → hub → drop all.',
  },
  'mission.obj.order.howTo': {
    under_10: 'Open Cart-1 and put the cards in order: Scrap → Pick up → Hub → Drop, then press Run!',
    '10_13': 'Click Cart-1, press Program, reorder its steps (Scrap → Pick up → Hub → Drop), and press Run.',
    '14_17': 'Open Cart-1’s editor, order the haul sequence properly (scrap → pick up → hub → drop), then Run.',
    '18_plus': 'Open Cart-1 program; sequence scrap pile → pick up → hub → drop all, then Run.',
  },
  'mission.obj.request-pump-site.text': {
    under_10: 'Ruth needs your help: send scrap to the Water Pump spot!',
    '10_13': "Ruth's request: Program Cart-1 to deliver materials to the Water Pump site.",
    '14_17': "Ruth's request: Direct Cart-1 to haul materials to the Water Pump site and return to Hub.",
    '18_plus': "Ruth's request: Configure Cart-1 to supply the Water Pump build site and return to Hub.",
  },
  'mission.obj.request-pump-site.howTo': {
    under_10: 'Tell Cart-1 to grab scrap, take it to the Water Pump spot, and come back to the Hub!',
    '10_13': 'Program Cart-1 to haul materials from the scrap pile to the Water Pump site, then return to Hub.',
    '14_17': 'Update Cart-1 to haul materials from the scrap pile to the building site and return to the Hub.',
    '18_plus': 'Route: scrap pile → pick up → water pump site → drop all → return to Hub.',
  },

  // ── Chapter 3: Routes, Counters & Decisions ─────────────────────────────────
  'mission.3.brief.problem': {
    under_10: 'Cart-1 can only carry a little scrap at a time, forgets how many trips it made, and gets stuck when the Hub is full!',
    '10_13': 'Cart-1 only carries 4 Materials per trip, loses count of trips, and stops when the Hub is full.',
    '14_17': 'Cart-1 holds only 4 Materials per trip, lacks a trip counter, and crashes on a full Hub.',
    '18_plus': 'Cart-1 capacity is 4/trip with no trip counter and no guard against Hub overflow.',
  },
  'mission.3.brief.goal': {
    under_10: 'Teach Cart-1 to repeat trips on its own, count out loud, and check if the Hub is full!',
    '10_13': 'Deliver 16 Materials with a loop, count trips out loud, and guard against a full Hub.',
    '14_17': 'Deliver 16 Materials using repeat, track trips with a variable, and guard full Hub with if / else.',
    '18_plus': 'Implement a repeat loop for 16 Materials, a trip counter variable, and a full-Hub conditional guard.',
  },
  'mission.3.intro.0': {
    under_10: 'We need 16 Materials at the Hub! Instead of writing the steps over and over, let’s teach Cart-1 to repeat!',
    '10_13': 'The camp needs 16 Materials, but Cart-1 only carries 4 per trip. Let’s see how a loop makes that easy.',
    '14_17': 'We need 16 Materials at 4 per trip. Let’s use a repeat loop instead of duplicating commands.',
    '18_plus': 'Target: 16 Materials at 4/trip. Automate the trips with a repeat loop.',
  },
  'mission.obj.loop.text': {
    under_10: 'Make Cart-1 repeat its trip to bring 16 Materials to the Hub!',
    '10_13': 'Fill the Central Hub: deliver 16 Materials using a repeat loop.',
    '14_17': 'Use a repeat loop to deliver 16 Materials to the Central Hub.',
    '18_plus': 'Deliver 16 Materials to the Central Hub via a repeat loop.',
  },
  'mission.obj.loop.howTo': {
    under_10: 'Put your trip steps inside a "repeat 4 times" block so Cart-1 goes back and forth by itself!',
    '10_13': 'Wrap your Hub delivery steps in "repeat 4 times:" so Cart-1 fills the Central Hub.',
    '14_17': 'Wrap the delivery sequence in "repeat 4 times:" to complete all 16 Materials in one run.',
    '18_plus': 'Wrap the haul sequence in "repeat 4 times:" (4 × 4 = 16 Materials).',
  },
  'mission.obj.variables.text': {
    under_10: 'Teach Cart-1 to count its trips and say the number out loud!',
    '10_13': 'Count Cart-1’s deliveries to the Central Hub out loud with a variable.',
    '14_17': 'Add a counter variable to track Cart-1’s trips and output it after each delivery.',
    '18_plus': 'Implement a trip counter variable (trips) and emit its value after each drop.',
  },
  'mission.obj.variables.howTo': {
    under_10: 'Make a counter box called trips starting at 0, add 1 after each drop, and say the number!',
    '10_13': 'Use a variable (set trips to 0, add 1 after each Hub drop, say trips).',
    '14_17': 'Initialize trips to 0 before the loop, increment by 1 after dropping, then say trips.',
    '18_plus': 'Initialize set trips to 0 before the loop, update set trips to trips + 1 after drop, then say trips.',
  },
  'mission.obj.conditions.text': {
    under_10: 'Teach Cart-1 to check if the Hub is full before dropping!',
    '10_13': 'Stop Cart-1 from crashing when the Hub is full using if / else.',
    '14_17': 'Add an if / else guard so Cart-1 handles a full Hub without crashing.',
    '18_plus': 'Guard unloading with an if hub is full conditional check.',
  },
  'mission.obj.request-lamp-night.text': {
    under_10: 'Teo needs help: make the Floodlight turn ON at night and OFF in the daytime!',
    '10_13': "Teo's request: Program the Floodlight to turn ON at night and OFF by day.",
    '14_17': "Teo's request: Program the Floodlight with a night/day conditional rule.",
    '18_plus': "Teo's request: Configure Floodlight control logic (ON when is_night, OFF by day).",
  },
  'mission.obj.request-lamp-night.howTo': {
    under_10: 'Tell the Floodlight: if it’s night, turn ON; if it’s daytime, turn OFF!',
    '10_13': 'Floodlight rule: turn ON at night, OFF by day, and OFF if battery is below 20%.',
    '14_17': 'Write the Floodlight rule: ON at night, OFF by day, and OFF when battery < 20%.',
    '18_plus': 'Control spec: ON during night, OFF by day or when battery < 20%.',
  },

  // ── Chapter 4: Solve Camp Problems ──────────────────────────────────────────
  'mission.4.brief.problem': {
    under_10: 'Everyone is getting hungry, the Hub is full, and the camp needs water, food, power, and a workshop!',
    '10_13': 'Settlers are getting hungry, the Hub fills up at 80 items, and power is nearing 60 kW.',
    '14_17': 'Camp faces low food, an 80-item Hub storage cap, and power approaching the 60 kW ceiling.',
    '18_plus': 'Resource bottlenecks: food depletion, 80-unit Hub storage limit, and load nearing 60 kW.',
  },
  'mission.4.brief.goal': {
    under_10: 'Build a Water Pump, Farm, Warehouse, Shelter, Solar Panels, and Workshop to grow the camp!',
    '10_13': 'Build and program the Water Pump, Hydro Farm, Warehouse, Shelter, Solar Array, and Workshop.',
    '14_17': 'Construct and program core camp infrastructure: Water, Farm, Warehouse, Shelter, Solar, Workshop.',
    '18_plus': 'Deploy and configure camp infrastructure: Water Pump, Hydro Farm, Warehouse, Shelter, Solar Array, Workshop.',
  },
  'mission.4.intro.0': {
    under_10: 'Everyone is hungry — let’s grow some food! Check the Water Pump first, then build a Hydro Farm!',
    '10_13': 'Food is running low and hungry settlers slow way down! Make sure the Water Pump is running, then build a Hydro Farm.',
    '14_17': 'Low food slows down our settlers. Verify the Water Pump is online, then build a Hydro Farm.',
    '18_plus': 'Food shortage reduces settler speed. Confirm Water Pump operation, then deploy a Hydro Farm.',
  },
  'mission.obj.water.text': {
    under_10: 'Ruth: Crops need water! Build and turn on the Water Pump.',
    '10_13': 'Ruth: Food is low → build & program the Water Pump.',
    '14_17': 'Ruth: Build and program the Water Pump to supply the farm.',
    '18_plus': 'Ruth: Deploy and program the Water Pump for irrigation.',
  },
  'mission.obj.farm.text': {
    under_10: 'Ruth: Let’s grow food! Build and turn on a Hydro Farm.',
    '10_13': 'Ruth: Crops need to grow → build & program a Hydro Farm (Food).',
    '14_17': 'Ruth: Build and program a Hydro Farm to produce and route Food.',
    '18_plus': 'Ruth: Deploy and program a Hydro Farm for food production.',
  },
  'mission.obj.warehouse.text': {
    under_10: 'Mara: The Hub is full! Build a big Warehouse and turn it on.',
    '10_13': 'Mara: Hub is filling up → build & program a Warehouse (+240 storage).',
    '14_17': 'Mara: Expand storage capacity by building and programming a Warehouse (+240).',
    '18_plus': 'Mara: Deploy and configure a Warehouse (+240 storage capacity).',
  },
  'mission.obj.shelter.text': {
    under_10: 'Mara: New friends are coming! Build a Shelter for them to sleep in.',
    '10_13': 'Mara: Newcomers need beds → build a Shelter.',
    '14_17': 'Mara: Build a Shelter to house incoming settlers.',
    '18_plus': 'Mara: Construct a Shelter to increase settler capacity.',
  },
  'mission.obj.solar.text': {
    under_10: 'Teo: Power is almost full! Build Solar Panels to catch sunshine power.',
    '10_13': 'Teo: Power is near 60 kW → build a Solar Array (+25 kW by day).',
    '14_17': 'Teo: Add a Solar Array to expand daytime grid capacity (+25 kW).',
    '18_plus': 'Teo: Deploy a Solar Array for +25 kW daytime grid capacity.',
  },
  'mission.obj.workshop.text': {
    under_10: 'Teo: Cart-2 is broken! Build a Workshop to make Repair Kits.',
    '10_13': 'Teo: Cart-2 is broken → build a Workshop (makes Repair Kits).',
    '14_17': 'Teo: Build a Workshop to manufacture Repair Kits for Cart-2.',
    '18_plus': 'Teo: Construct a Workshop to produce Repair Kits.',
  },
  'mission.obj.night-lamp.text': {
    under_10: 'Ruth: Dark nights slow everyone down! Build a Floodlight that turns ON at night.',
    '10_13': 'Ruth: Night slows dark buildings by 50% → build a Floodlight with if is_night:',
    '14_17': 'Ruth: Unlit buildings run at 50% speed at night — build and program a Floodlight with if is_night:',
    '18_plus': 'Ruth: Darkness imposes a 50% speed penalty — deploy a Floodlight controlled by if is_night:',
  },
  'mission.obj.request-farm-night-light.text': {
    under_10: 'Ruth needs night lights for the crops: put a Floodlight next to the Farm!',
    '10_13': "Ruth's request: Light the Hydro Farm at night with a nearby Floodlight.",
    '14_17': "Ruth's request: Place a Floodlight within 24m of the Hydro Farm and program it for night.",
    '18_plus': "Ruth's request: Provide night lighting within 24m of the Hydro Farm (is_night rule).",
  },

  // ── Chapter 5: Buildings, Functions & Logs ──────────────────────────────────
  'mission.5.brief.problem': {
    under_10: 'The Workshop is waiting, Cart-2 is still broken, and Cart-1’s code is super long!',
    '10_13': "The Workshop is idle, Cart-2 is broken, Cart-1's route is copy-pasted, and you need live monitoring.",
    '14_17': 'Workshop has no orders, Cart-2 is offline, and Cart-1 needs function refactoring plus Report/Log monitoring.',
    '18_plus': 'Idle Workshop, disabled Cart-2, duplicated Cart-1 script; requires function refactoring and telemetry inspection.',
  },
  'mission.5.brief.goal': {
    under_10: 'Make a Repair Kit, fix Cart-2, tidy up your code with functions, and check Report & Logs!',
    '10_13': 'Craft a Repair Kit, fix Cart-2, clean up Cart-1 with functions, and check Report (I) & Logs (K).',
    '14_17': 'Program the Workshop to craft a kit, repair Cart-2, refactor Cart-1 with functions/params/return, and inspect Report & Logs.',
    '18_plus': 'Craft Repair Kit, repair Cart-2, refactor Cart-1 (functions, params, return), and audit Report (I) & Logs (K).',
  },
  'mission.5.intro.0': {
    under_10: 'The Workshop is ready, it just needs your order! Let’s make a Repair Kit so we can fix Cart-2!',
    '10_13': 'The Workshop is built, but it isn’t making anything yet. Cart-2 still needs a Repair Kit.',
    '14_17': 'The Workshop is idle. Program it to craft a Repair Kit so we can get Cart-2 back online.',
    '18_plus': 'Workshop is idle. Issue a crafting order to produce a Repair Kit for Cart-2.',
  },
  'mission.obj.program-workshop.text': {
    under_10: 'Tell the Workshop to make a Repair Kit!',
    '10_13': 'Give the Workshop an order: make a Repair Kit.',
    '14_17': 'Program the Workshop to craft a Repair Kit (craft repair kit).',
    '18_plus': 'Add craft repair kit to the Workshop script and run it.',
  },
  'mission.obj.fix-cart2.text': {
    under_10: 'Take the Repair Kit and fix Cart-2!',
    '10_13': 'Use the Repair Kit to fix Cart-2.',
    '14_17': 'Use the Repair Kit to repair Cart-2 east of the Hub.',
    '18_plus': 'Repair unit Cart-2 using the crafted Repair Kit.',
  },
  'mission.obj.func-define.text': {
    under_10: 'Give your haul trip a name ("bring_scrap") and call it in Cart-1!',
    '10_13': 'Functions: wrap your haul steps in "function bring_scrap():" and call it in Cart-1.',
    '14_17': 'Define "function bring_scrap():" for your haul steps and call it from Cart-1.',
    '18_plus': 'Extract haul steps into function bring_scrap(): and invoke it in Cart-1.',
  },
  'mission.obj.func-params.text': {
    under_10: 'Upgrade your function so it can visit ANY scrap pile and ANY building!',
    '10_13': 'Parameters: upgrade your function to haul(source, dest) so it serves BOTH scrap piles.',
    '14_17': 'Parameterize haul(source, dest) so one function serves both scrap piles.',
    '18_plus': 'Refactor to haul(source, dest) and call it for both scrap sources.',
  },
  'mission.obj.func-return.text': {
    under_10: 'Make a smart helper "pick_dest" that picks a free spot and hands it to haul()!',
    '10_13': 'Return: add pick_dest() returning "warehouse" or "hub", then pass it to haul().',
    '14_17': 'Implement pick_dest() returning the best destination and pass its return value to haul().',
    '18_plus': 'Implement pick_dest() returning "warehouse" or "hub" and feed its return value into haul().',
  },
  'mission.obj.open-report.text': {
    under_10: 'Food is disappearing! Open the Report (I) to see where it’s going.',
    '10_13': 'Monitor: open the Report (I) and check Goods Movement.',
    '14_17': 'Open the Report (I) to inspect camp resource flow and food consumption.',
    '18_plus': 'Inspect the Camp Report (I) to audit Goods Movement and resource balance.',
  },
  'mission.obj.log-machine.text': {
    under_10: 'Make Cart-1 write a message after each trip, then open Logs (K)!',
    '10_13': 'Make Cart-1 log each trip with `say "Haul done"`, then open Logs (K).',
    '14_17': 'Add `say "Haul done"` logging to Cart-1 and verify it in Logs (K).',
    '18_plus': 'Instrument Cart-1 with `say "Haul done"` and verify output in Logs (K).',
  },
  'mission.obj.log-building.text': {
    under_10: 'Make the Workshop write "Kit ready" when it finishes a Repair Kit!',
    '10_13': 'Log Workshop crafting with `say "Kit ready"` in the Workshop code.',
    '14_17': 'Add `say "Kit ready"` to the Workshop code and run it to view in Logs.',
    '18_plus': 'Instrument Workshop script with `say "Kit ready"` for log verification.',
  },
  'mission.obj.request-two-carts.text': {
    under_10: 'Mara needs help: make one smart function that works for BOTH carts!',
    '10_13': "Mara's request: Share one function with parameters across both carts.",
    '14_17': "Mara's request: Unify both carts behind one shared parameterized function.",
    '18_plus': "Mara's request: Define a single parameterized haul function shared by both carts.",
  },

  // ── Chapter 6: Supply Network (Lists) ───────────────────────────────────────
  'mission.6.brief.problem': {
    under_10: 'The main scrap pile is almost empty! And Cart-1 only knows how to visit one pile.',
    '10_13': 'The main scrap pile is almost gone, and Cart-1 only knows one pile.',
    '14_17': 'The primary scrap pile is depleting with no respawn, and Cart-1 is hardcoded to one source.',
    '18_plus': 'Primary scrap source is depleting; Cart-1 requires list-based multi-source iteration.',
  },
  'mission.6.brief.goal': {
    under_10: 'Make a list of scrap piles so Cart-1 visits all of them with one loop!',
    '10_13': 'Use a list + for each to gather from 2 piles, add a 3rd pile, then supply 2 building sites.',
    '14_17': 'Use Lists and for each to cover 2 then 3 scrap piles, then supply 2 building sites from a list.',
    '18_plus': 'Implement list + for each iteration across 2 then 3 scrap piles, then supply 2 build sites from a list.',
  },
  'mission.6.intro.0': {
    under_10: 'Our main scrap pile is almost empty! Put 2 piles in a list and let Cart-1 visit both!',
    '10_13': 'The main scrap pile is nearly empty! Put 2 piles in a List [...] and use "for each" so Cart-1 visits both.',
    '14_17': 'Primary scrap is running dry. Store two piles in a list and iterate over them with for each.',
    '18_plus': 'Primary scrap source is nearly exhausted. Define a pile list and iterate with for each.',
  },
  'mission.obj.use-lists.text': {
    under_10: 'Put 2 scrap piles in a list so Cart-1 visits both with one loop!',
    '10_13': 'Use a List + "for each" so Cart-1 gathers from 2 scrap piles.',
    '14_17': 'Create a list of 2 scrap piles and iterate over them with a for each loop.',
    '18_plus': 'Define a 2-pile list and iterate with for each in Cart-1.',
  },
  'mission.obj.grow-list.text': {
    under_10: 'Add the "north scrap pile" to the SAME list — no new loop needed!',
    '10_13': 'Add "north scrap pile" to the SAME list (no new loop).',
    '14_17': 'Append "north scrap pile" to your existing list without adding another loop.',
    '18_plus': 'Extend the existing list with "north scrap pile" while keeping a single for each loop.',
  },
  'mission.obj.list-sites.text': {
    under_10: 'Two new buildings need scrap! Put them in a list and visit both with one loop.',
    '10_13': 'Place 2 new buildings, put their sites in a list, and supply them with one loop.',
    '14_17': 'Store 2 building sites in a list and supply both using a single for each loop.',
    '18_plus': 'Supply 2 building sites by iterating over a site list with one for each loop.',
  },
  'mission.obj.request-site-list.text': {
    under_10: 'Mara’s new buildings need scrap: put them in a list so Cart-1 visits them!',
    '10_13': "Mara's request: Supply the new building sites using a list and for each.",
    '14_17': "Mara's request: Iterate over the new building sites in a list with for each, skipping done sites.",
    '18_plus': "Mara's request: Automate build-site supply via a site list and for each, skipping completed sites.",
  },

  // ── Chapter 7: Never Stop (Error Handling) ──────────────────────────────────
  'mission.7.brief.problem': {
    under_10: 'The "roadside scrap" pile is totally empty! Without a safety net, Cart-1 will stop when it hits it.',
    '10_13': 'Roadside scrap just ran dry! If a pile is empty, an unprotected hauler stops working.',
    '14_17': '"roadside scrap" is depleted; without error handling, any empty pile or full store halts Cart-1.',
    '18_plus': '"roadside scrap" is exhausted; unhandled runtime errors halt autonomous hauling.',
  },
  'mission.7.brief.goal': {
    under_10: 'Protect Cart-1 with try / on error so it skips empty piles and keeps going by itself!',
    '10_13': 'Include "roadside scrap" in your list and wrap haul() in try / on error so Cart-1 recovers.',
    '14_17': 'Add "roadside scrap" to piles and wrap haul() in try / on error for automatic recovery.',
    '18_plus': 'Include "roadside scrap" and wrap haul() in try / on error for fault-tolerant autonomous hauling.',
  },
  'mission.7.intro.0': {
    under_10: 'Watch out — "roadside scrap" is empty! Let’s add a "try / on error" shield so Cart-1 skips it and keeps going!',
    '10_13': 'Heads up — "roadside scrap" ran empty! Add it to your piles list and wrap haul in "try: / on error:" so Cart-1 keeps going.',
    '14_17': '"roadside scrap" is now empty. Add it to piles and wrap haul in try / on error so Cart-1 recovers automatically.',
    '18_plus': '"roadside scrap" is depleted. Include it in piles and wrap haul in try / on error for fault recovery.',
  },
  'mission.obj.catch-error.text': {
    under_10: 'Protect Cart-1 with "try / on error" so it skips empty "roadside scrap" and keeps delivering!',
    '10_13': 'Wrap haul in "try / on error" (with empty "roadside scrap") so Cart-1 recovers and keeps delivering.',
    '14_17': 'Wrap haul in try / on error and test against empty "roadside scrap" to ensure continuous delivery.',
    '18_plus': 'Implement try / on error around haul and verify recovery on empty "roadside scrap".',
  },
  'mission.obj.request-warehouse-full.text': {
    under_10: 'Teo: The Warehouse is full! Make Cart-1 go to the Hub instead.',
    '10_13': "Teo's request: Recover when the Warehouse is full (try / on error → hub).",
    '14_17': "Teo's request: Handle a full Warehouse with try / on error and reroute to the Hub.",
    '18_plus': "Teo's request: Catch Warehouse-full errors via try / on error, reroute to Hub, and log the failure.",
  },

  // ── Chapter 8: Radio Tower (Encoding) ───────────────────────────────────────
  'mission.8.brief.problem': {
    under_10: 'Secret radio signals are coming in at night from over the hill! We need a Radio Tower to hear them.',
    '10_13': 'We need a Scout to map the outer valley, and incoming radio signals are only clear at night.',
    '14_17': 'We need a Scout for the outer valley; incoming night radio signals must be received and decoded.',
    '18_plus': 'Outer valley mapping requires recruiting a Scout by receiving and decoding a night transmission.',
  },
  'mission.8.brief.goal': {
    under_10: 'Build a Radio Tower, wait for night, and crack the secret code so Nadia can find us!',
    '10_13': 'Build a powered Comm Tower and decode the night signal (Numbers → Letters & Caesar Shift).',
    '14_17': 'Construct a powered Comm Tower and decode the night broadcast (number mapping & Caesar shift).',
    '18_plus': 'Deploy a powered Comm Tower and decode the night transmission (A1Z26 + Caesar shift).',
  },
  'mission.8.intro.0': {
    under_10: 'A secret radio message is coming from beyond the hills at night! Build a Radio Tower so we can crack it!',
    '10_13': 'Weak signals are bouncing off the ridge after sunset! Build a Comm Tower, wait for night, and decode the signal.',
    '14_17': 'Weak transmissions arrive after dusk. Build a Comm Tower and decode the night signal to guide a Scout in.',
    '18_plus': 'Nighttime signals detected beyond the ridge. Deploy a Comm Tower and decode the broadcast.',
  },
  'mission.obj.build-comms.text': {
    under_10: 'Build the Radio Tower and give it power!',
    '10_13': 'Step 1: Build and power a Comm Tower.',
    '14_17': 'Construct a Comm Tower and ensure sufficient grid power.',
    '18_plus': 'Deploy and power a Comm Tower (24 Materials, 12 kW).',
  },
  'mission.obj.decode-radio.text': {
    under_10: 'Wait for nighttime and crack the secret radio message at the tower!',
    '10_13': 'Step 2: Wait for dusk, then decode the incoming signal at the Comm Tower.',
    '14_17': 'Wait for dusk and decode the incoming radio transmission at the Comm Tower.',
    '18_plus': 'Receive and decode the dusk transmission at the Comm Tower.',
  },
  'mission.obj.nadia-dawn.text': {
    under_10: 'Yay! Nadia heard your signal and is walking into camp!',
    '10_13': 'Step 3: Nadia hears your signal and walks into camp.',
    '14_17': 'Scout Nadia received the decoded signal and is arriving at camp.',
    '18_plus': 'Await Scout Nadia’s arrival at camp following signal lock.',
  },
  'mission.obj.request-lamp-battery.text': {
    under_10: 'Teo: The battery is running low! Turn the Floodlight off when battery gets low.',
    '10_13': "Teo's request: Protect the battery by turning off the Floodlight when battery is low.",
    '14_17': "Teo's request: Add a low-battery guard to turn off the Floodlight before power drains.",
    '18_plus': "Teo's request: Add a battery threshold guard to the Floodlight night rule.",
  },

  // ── Chapter 9: Outer Valley (Delegation) ────────────────────────────────────
  'mission.9.brief.problem': {
    under_10: 'Five secret places are hiding outside camp! Nadia can explore them if you give her orders.',
    '10_13': 'Five places beyond camp are unknown. Nadia can search them using the orders you write.',
    '14_17': 'Five outer-valley sites are unexplored; Nadia executes exploration asynchronously from your orders.',
    '18_plus': 'Five external locations remain unmapped; delegate asynchronous scout tasks to Nadia and handle callbacks.',
  },
  'mission.9.brief.goal': {
    under_10: 'Send Nadia out to explore, listen when she gets back, and reach the far valley!',
    '10_13': 'Write orders for Nadia, get her report when she returns, and reach the far valley.',
    '14_17': 'Write Nadia’s exploration orders, handle her return with when nadia returns, and reach the far valley.',
    '18_plus': 'Delegate scouting via nadia.explore, handle completion via when nadia returns, and map the far valley.',
  },
  'mission.9.intro.0': {
    under_10: 'Nadia knows how to explore! Click her and press "Give orders" to send her on an adventure!',
    '10_13': 'Nadia knows the land out there. Click her and press "Give orders" so she goes where your code tells her.',
    '14_17': 'Nadia is ready to scout beyond the valley. Select her and open "Give orders" to dispatch her.',
    '18_plus': 'Nadia is ready for dispatch. Open "Give orders" to delegate her first scouting target.',
  },
  'mission.obj.order-explore.text': {
    under_10: 'Send Nadia to explore the rail yard!',
    '10_13': 'Nobody knows what is out there — send Nadia to the rail yard.',
    '14_17': 'Dispatch Nadia to explore the "rail yard" site.',
    '18_plus': 'Delegate exploration of "rail yard" to Nadia.',
  },
  'mission.obj.order-bring.text': {
    under_10: 'Nadia saw scrap but forgot to bring it! Tell her to pack it home.',
    '10_13': 'Nadia saw scrap but came back empty — make her bring it.',
    '14_17': 'Update Nadia’s orders with nadia.bring("scrap") so she returns with materials.',
    '18_plus': 'Add nadia.bring("scrap") prior to exploration to retrieve scrap.',
  },
  'mission.obj.order-when.text': {
    under_10: 'Wait until Nadia gets back, then listen to what she found!',
    '10_13': 'Hear Nadia’s report when she gets back using "when nadia returns:".',
    '14_17': 'Move Nadia’s report inside "when nadia returns:" so it runs after she gets back.',
    '18_plus': 'Handle Nadia’s result asynchronously inside the "when nadia returns:" callback.',
  },
  'mission.obj.find-mechanic.text': {
    under_10: 'Someone needs help at the old garage! Send Nadia to find them.',
    '10_13': 'Someone is stuck at the old garage — send Nadia there.',
    '14_17': 'Dispatch Nadia to explore "garage" and locate the stranded mechanic.',
    '18_plus': 'Delegate exploration of "garage" to locate the mechanic.',
  },
  'mission.obj.build-truck.text': {
    under_10: 'The far valley is too far to walk! Build a Garage and a Scout Truck for Nadia.',
    '10_13': 'The far valley is too far to walk — build a Garage and the Scout Truck.',
    '14_17': 'Build a Garage and construct the Scout Truck to extend Nadia’s range.',
    '18_plus': 'Construct Garage and fabricate Scout Truck for long-range scouting.',
  },
  'mission.obj.far-valley.text': {
    under_10: 'Nadia has a truck now! Send her all the way to the far valley!',
    '10_13': 'Same code, new place: send Nadia to the far valley.',
    '14_17': 'Reuse your delegation pattern to send Nadia to "far valley".',
    '18_plus': 'Reuse your exploration & callback logic for destination "far valley".',
  },
  'mission.obj.request-nadia-explore.text': {
    under_10: "Nadia's request: Send her to the far valley and decide what to do when she’s back!",
    '10_13': "Nadia's request: Send Nadia to explore the far valley and handle when nadia returns.",
    '14_17': "Nadia's request: Dispatch Nadia to explore \"far valley\" and handle her return callback.",
    '18_plus': "Nadia's request: Delegate \"far valley\" exploration with a when nadia returns handler.",
  },

  // ── Side Requests ───────────────────────────────────────────────────────────
  'request.cart2.text': {
    under_10: 'Fix Cart-2 east of the Hub — it just needs 1 Repair Kit!',
    '10_13': 'Repair Cart-2, east of the Hub. It needs 1 Repair Kit.',
    '14_17': 'Repair Cart-2 east of the Hub (requires 1 Repair Kit).',
    '18_plus': 'Repair unit Cart-2 east of Hub (cost: 1 Repair Kit).',
  },
  'request.workshop.text': {
    under_10: 'Build a Workshop so we can make Repair Kits!',
    '10_13': 'Build a Workshop — it turns Materials into Repair Kits.',
    '14_17': 'Construct a Workshop to convert Materials into Repair Kits.',
    '18_plus': 'Deploy a Workshop for Repair Kit fabrication.',
  },
  'request.shelters.text': {
    under_10: 'Finish building 2 Shelters so new friends have a place to stay!',
    '10_13': 'Finish building 2 Shelters for the newcomers.',
    '14_17': 'Complete construction of 2 Shelters to expand housing.',
    '18_plus': 'Complete 2 Shelters to increase settlement housing capacity.',
  },
  'request.efficient.text': {
    under_10: 'Have your awesome carts deliver 30 resources in one day!',
    '10_13': 'Haulers deliver 30 resources in one in-game day.',
    '14_17': 'Reach 30 resources delivered by haulers within a single in-game day.',
    '18_plus': 'Achieve 30-unit hauler delivery throughput within one game day.',
  },
});
