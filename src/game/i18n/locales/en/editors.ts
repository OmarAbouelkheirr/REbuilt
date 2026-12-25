import type { TranslationDict } from '../../types';

/** Block, card, guided and code editors, terminals, concept cards and settler requests. */
export const enEditors: TranslationDict = {
  // ── Script / parser / runtime errors ──────────────────────────────────────
  'scriptErr.missingQuote': 'This text is missing its closing quote mark (").',
  'scriptErr.missingValue': 'A value is missing here.',
  'scriptErr.missingRparen': 'A closing ")" is missing.',
  'scriptErr.missingRbracket': 'A closing "]" is missing for this list.',
  'scriptErr.whichPlace': 'Which place? For example "materials in storage".',
  'scriptErr.unexpectedIndent':
    'This line is indented, but nothing above it opens a block. Remove the spaces at the start.',
  'scriptErr.elseWithoutIf': '"else" must come right after an "if" block, at the same indent.',
  'scriptErr.afterElse': 'Nothing goes after "else" except ":". For another check, write "else if ...:".',
  'scriptErr.missingColon': 'Add a ":" at the end of this line to open its block.',
  'scriptErr.ifWhat': 'If what? Add a check, for example "if storage is full:".',
  'scriptErr.bareColon': 'A ":" on its own does nothing.',
  'scriptErr.extraColon': 'Only block lines (repeat, while, if, else) end with ":". Remove it.',
  'scriptErr.indentUnderNonBlock':
    'This line is indented under a line that does not open a block. Remove the extra spaces.',
  'scriptErr.repeatWhile': 'Write "while ...:" on its own, without "repeat".',
  'scriptErr.repeatHowMany': 'Repeat how many times? For example "repeat 5 times:" or "repeat forever:".',
  'scriptErr.repeatMissingTimes': 'Add "times" after the number, for example "repeat 5 times:".',
  'scriptErr.afterTimes': 'Nothing should come after "times" except ":".',
  'scriptErr.whileWhat': 'While what? Add a check, for example "while storage is not full:".',
  'scriptErr.loopNoActions': 'This loop has no actions, so nothing will change while it checks. It may never end.',
  'scriptErr.setSyntax': 'Write it as "set name to value", for example "set trips to 0".',
  'scriptErr.badVarName': 'A variable name is one word, like "trips" or "trip_count".',
  'scriptErr.setWhat': 'Set it to what? Add a value after "to".',
  'scriptErr.stopAlone': '"stop" works on its own.',
  'scriptErr.nameFunction': 'Name your function, for example: "function haul(source, dest):".',
  'scriptErr.missingParamRparen': 'Missing closing ")" in function parameters.',
  'scriptErr.badParamName': 'Parameter names must be simple words like "source" or "dest".',
  'scriptErr.forEachSyntax': 'Write "for each <name> in <list>:", e.g. "for each pile in piles:".',
  'scriptErr.whenNadiaSyntax': 'Write: when nadia returns:',
  'scriptErr.negativeWait': 'A wait time can’t be negative.',
  'scriptErr.divZero': 'You can’t divide by zero.',
  'scriptErr.pickUpWhat': 'Pick up what? For example "pick up materials".',
  'scriptErr.nothingToDropInto': 'There is nothing here to drop into.',
  'scriptErr.workshopNeedsMats': 'Workshop needs at least 2 Materials to craft a Repair Kit.',
  'scriptErr.farmNeedsWater': 'Hydro Farm depends on a powered Water Pump!',
  'scriptErr.nadiaNotInCamp': 'Nadia has not joined the camp yet.',
  'scriptErr.nadiaAlreadyOut': 'Nadia is already out. Give her the next trip inside "when nadia returns:".',
  'scriptErr.nadiaOrderHere':
    '"{name}" is an order for Nadia. Write it in her orders: click Nadia, then "Give orders".',
  'scriptErr.noPlaceGuess': 'There\'s no place called "{place}". Did you mean "{guess}"?',
  'scriptErr.noPlaceClick':
    'There\'s no place called "{place}". Click a building or pile in the world to insert its name.',
  'scriptErr.noPlaceNadia': 'There\'s no place called "{place}" on Nadia\'s map. Try: {names}.',
  'scriptErr.noPlace': 'There\'s no place called "{place}".',
  'scriptErr.badChar': 'The character "{ch}" isn\'t part of REBOOT Script.',
  'scriptErr.notNumber': '"{text}" isn\'t a number.',
  'scriptErr.missingCallRparen': 'Missing ")" after "{name}(..."',
  'scriptErr.cantStartValue': '"{text}" can\'t start a value here.',
  'scriptErr.needsIndentedBody': '"{what}" needs at least one indented line under it.',
  'scriptErr.tooManyRepeats': '{count} times is a lot. "repeat forever:" might say what you mean.',
  'scriptErr.reservedWord': '"{name}" is already a word the game uses. Pick another name, like "{alt}".',
  'scriptErr.didntUnderstand': 'I didn\'t understand "{text}".',
  'scriptErr.addParens': 'Add "()" after "{name}", for example: "function {name}():".',
  'scriptErr.wholeNumberAmount': 'The amount must be a whole number, not {n}.',
  'scriptErr.repeatWholeNumber': '"repeat" needs a whole number of times, not {n}.',
  'scriptErr.unknownFunction': 'Unknown function "{name}()". Define it with "function {name}():" first.',
  'scriptErr.tooMuchRecursion': '"{name}()" called itself too many times.',
  'scriptErr.forEachNeedsList': '"for each" needs a list like ["a", "b"], not {val}.',
  'scriptErr.noValueYet': '"{name}" has no value yet. Set it before using it.',
  'scriptErr.mustBeNumber': '{what} must be a number, but it is {val}.',
  'scriptErr.cantFindWay': '{name} can\'t find a way to {target}.',
  'scriptErr.placeHasOther': 'The {place} has {has}, not {want}.',
  'scriptErr.placeEmpty': 'The {place} is empty.',
  'scriptErr.storeHasNo': 'The {place} has no {kind}.',
  'scriptErr.cantPickUpFrom': 'You can\'t pick up from the {place}.',
  'scriptErr.nothingToDrop': '{name} has nothing to drop.',
  'scriptErr.notCarrying': '{name} isn\'t carrying {kind}.',
  'scriptErr.buildingCmdOnHauler': '"{cmd}" is a building command, not a hauler command.',
  'scriptErr.alreadyFull': '{name} is already full of {kind}. Drop it first.',
  'scriptErr.buildingFull': 'The {place} is full. {name} still carries {cargo}.',
  'scriptErr.placeFull': 'The {place} is full.',
  'scriptErr.notStorageBuilding': '"{dest}" is not a storage building (try "hub" or "warehouse").',
  'scriptErr.nadiaNeedsQuotes': '"{name}" needs one text in quotes, like {example}.',
  'scriptErr.nadiaBringInvalid': 'Nadia can bring "scrap" or "food", not "{arg}".',
  'scriptErr.linePrefix': 'Line {line}: {msg}',
  'scriptErr.buildingNotProgrammable': 'Building is not programmable.',
  'scriptErr.workshopNoOrders': 'No orders: the Workshop makes nothing. Add "craft repair kit".',
  'scriptErr.onlyComments': 'Nothing to run yet: only comments. Add a command.',
  'scriptErr.codeActive': 'Code active.',
  'scriptErr.runningPrefix': 'Running: {parts}.',
  'scriptErr.madeBatch': 'made 1 batch (workers keep producing over time)',
  'scriptErr.nextBatch': 'next batch in {s} s',
  'scriptErr.routedTo': 'routed output → {target}',
  'scriptErr.fix.changeTo': 'Change to "{value}"',
  'scriptErr.fix.addColon': 'Add ":"',
  'scriptErr.fix.removeColon': 'Remove ":"',
  'scriptErr.fix.removeSpaces': 'Remove extra spaces',

  // ── CodeMirror editor (rebootEditor.ts) ───────────────────────────────────
  'editor.ariaLabel': 'Program editor',
  'editor.comp.place': 'place',
  'editor.comp.yourVariable': 'your variable',
  'editor.comp.resource': 'resource',
  'editor.comp.condition': 'condition',
  'editor.comp.command': 'command',
  'editor.comp.keyword': 'keyword',
  'editor.comp.yourFunction': 'your function',

  // ── Blockly & BlockWorkspace (Cart-1) ─────────────────────────────────────
  'blocks.whenRun': 'When Run',
  'blocks.define': 'define %1 ( %2 )',
  'blocks.drive': 'drive to %1',
  'blocks.drivePrefix': 'drive to',
  'blocks.collect': 'pick up materials',
  'blocks.drop': 'drop all',
  'blocks.repeat': 'repeat %1 times',
  'blocks.forever': 'repeat forever',
  'blocks.check': 'if Hub is full',
  'blocks.else': 'else',
  'blocks.stop': 'stop',
  'blocks.wait': 'wait 2 seconds',
  'blocks.set': 'set trips to %1',
  'blocks.count': 'change trips by 1',
  'blocks.say': 'say %1',
  'blocks.call': 'do %1 ( %2 )',
  'blocks.let': 'set %1 to answer of %2',
  'blocks.ret': 'return %1',
  'blocks.list': 'set %1 to list [ %2 ]',
  'blocks.each': 'for each %1 in %2',
  'blocks.try': 'try',
  'blocks.onError': 'on error',
  'blocks.howToBuild': 'How to build',
  'blocks.wrap.conditions': 'Wrap drop in If / Else',
  'blocks.wrap.function': 'Add a function block',
  'blocks.wrap.list': 'Loop over a list of piles',
  'blocks.wrap.error': 'Wrap in try / on error',
  'blocks.wrap.repeat': 'Wrap route in Repeat',
  'blocks.undo': 'Undo',
  'blocks.redo': 'Redo',
  'blocks.zoomOut': 'Zoom out',
  'blocks.zoomIn': 'Zoom in',
  'blocks.fit': 'Fit',
  'blocks.boardAria': 'Cart block workspace',
  'blocks.introAria': 'Meet your blocks',
  'blocks.introHeading': 'HUB \u00a0 / \u00a0 Meet your blocks',
  'blocks.intro.variables': 'Cards taught Cart-1 the route. Blocks let it count each trip.',
  'blocks.intro.function':
    'A define block gives a job a name. Put the steps inside it, then use a "do" block under When Run to call it.',
  'blocks.intro.list':
    'A list is a shopping list of places. Use "for each" to visit every place on the list with one loop.',
  'blocks.intro.error':
    'Put risky steps inside "try". If a pile is empty, Cart-1 jumps to "on error" instead of stopping.',
  'blocks.intro.default': 'Build a program by snapping the pieces together.',
  'blocks.intro.step1': 'Drag a block from the left.',
  'blocks.intro.step2Pre': 'Snap it under ',
  'blocks.intro.step2Mid': ' or inside a loop. Look for the matching outline.',
  'blocks.intro.step3': 'Drag it back to the tray to remove it. Use Undo to bring it back.',
  'blocks.invalid':
    'This script cannot be shown as blocks. Choose another program or use the text editor if available. Your script is unchanged.',
  'blocks.status.missing': 'Fill the empty slots before running.',
  'blocks.status.loose': 'Loose blocks stay here. Only the stack under When Run will run.',
  'blocks.liveCode': 'Live code',

  // ── OrdersBlockWorkspace & OrdersGuidedEditor (Nadia) ─────────────────────
  'ordersBlocks.explore': 'send nadia to explore %1',
  'ordersBlocks.bring': 'tell nadia to bring %1',
  'ordersBlocks.bringPrefix': 'tell nadia to bring',
  'ordersBlocks.sayFound': 'say what nadia found',
  'ordersBlocks.say': 'say %1',
  'ordersBlocks.wait': 'wait %1 seconds',
  'ordersBlocks.whenReturns': 'when nadia returns',
  'ordersBlocks.boardAria': 'Nadia orders block workspace',
  'ordersBlocks.introAria': "Meet Nadia's orders",
  'ordersBlocks.introHeading': 'HUB \u00a0 / \u00a0 Nadia’s Orders',
  'ordersBlocks.intro.bring': 'Tell Nadia what to carry BEFORE you send her out to explore.',
  'ordersBlocks.intro.when':
    'Nadia walks while your code keeps going. Snap a "when nadia returns" block and place a report block inside it.',
  'ordersBlocks.intro.farValley': 'Build the Garage and Scout Truck first, then send Nadia with your orders.',
  'ordersBlocks.intro.default': 'Build orders for Nadia by snapping blocks under When Run.',
  'ordersBlocks.intro.step1': 'Drag an order block from the left tray.',
  'ordersBlocks.intro.step2Pre': 'Snap it under ',
  'ordersBlocks.intro.step2Mid': ' (or inside ',
  'ordersBlocks.intro.step2Post': ').',
  'ordersBlocks.intro.step3':
    'Click a block’s dropdown to pick a place or item. Use Undo to step back.',
  'ordersBlocks.invalid':
    'This script cannot be shown as blocks. Switch to Code mode to keep editing. Your script is unchanged.',
  'ordersBlocks.status.missing':
    'Snap an order under When Run and fill any empty event or text slots before running.',
  'ordersBlocks.status.loose':
    'Loose blocks stay here. Only blocks under When Run or when nadia returns will run.',

  'ordersGuided.aria': 'Nadia orders guided editor',
  'ordersGuided.addWhen': '+ Add when nadia returns:',
  'ordersGuided.undo': '↺ Undo',
  'ordersGuided.stepAria': 'Order step {n}',
  'ordersGuided.moveUpAria': 'Move order step {n} up',
  'ordersGuided.moveDownAria': 'Move order step {n} down',
  'ordersGuided.removeAria': 'Remove order step {n}',
  'ordersGuided.addStepAria': 'Add order step',
  'ordersGuided.addStepOpt': '+ Add order step',
  'ordersGuided.addReturnAria': 'Add return step',
  'ordersGuided.addReturnOpt': '+ Add inside when returns',

  // ── ordersProgram.ts instructions, goals, hints ───────────────────────────
  'ordersProg.inst.Cards': 'Move cards with the arrows.',
  'ordersProg.inst.Blocks': 'Drag order blocks from the left tray and snap them under When Run.',
  'ordersProg.inst.Guided': 'Pick options in each step or add a step to build Nadia’s orders.',
  'ordersProg.inst.Code': 'Edit Nadia’s script directly, then press Run orders.',
  'ordersProg.goal.order-explore.Cards': 'Pick a place for Nadia to scout first.',
  'ordersProg.goal.order-explore.Blocks': 'Send Nadia out to explore the rail yard, then run your orders.',
  'ordersProg.goal.order-explore.Guided': 'Choose a destination for Nadia to explore and run your orders.',
  'ordersProg.goal.order-explore.Code':
    'Give Nadia an explore order to scout the rail yard. Orders return immediately while she walks.',
  'ordersProg.goal.order-bring.Cards': 'Tell Nadia what to carry before she leaves.',
  'ordersProg.goal.order-bring.Blocks': 'Nadia came back empty-handed. How could she bring scrap home?',
  'ordersProg.goal.order-bring.Guided': 'What does Nadia need to know before she leaves camp?',
  'ordersProg.goal.order-bring.Code':
    'Configure what Nadia should bring back before dispatching her explore order.',
  'ordersProg.goal.order-when.Cards': 'Listen for Nadia’s return.',
  'ordersProg.goal.order-when.Blocks':
    'Nadia is still walking when the script ends. When will she know what she found?',
  'ordersProg.goal.order-when.Guided': 'How can the report wait until Nadia gets home?',
  'ordersProg.goal.order-when.Code':
    'Handle Nadia’s asynchronous return by reporting her finding inside a return handler.',
  'ordersProg.goal.find-mechanic.Cards': 'Send Nadia to check the old garage.',
  'ordersProg.goal.find-mechanic.Blocks':
    'Order Nadia to explore the old garage to see who is stuck there.',
  'ordersProg.goal.find-mechanic.Guided':
    'Direct Nadia to explore the old garage and watch for her return.',
  'ordersProg.goal.find-mechanic.Code':
    'Dispatch Nadia to the old garage site to locate the stranded mechanic.',
  'ordersProg.goal.far-valley.Cards': 'Send Nadia to the far valley.',
  'ordersProg.goal.far-valley.Blocks':
    'Use your scout orders to send Nadia to the far valley once the truck is ready.',
  'ordersProg.goal.far-valley.Guided':
    'Send Nadia to the far valley and hear her report when she returns.',
  'ordersProg.goal.far-valley.Code':
    'Reuse your delegation pattern to explore the far valley with the Scout Truck.',
  'ordersProg.hint.order-explore.0': 'Start with an explore order pointing at a site from the Places list.',
  'ordersProg.hint.order-explore.1':
    'Notice that pressing Run orders returns right away — Nadia walks on her own while your script finishes.',
  'ordersProg.hint.order-explore.2': 'Choose "rail yard" as the destination and press Run orders.',
  'ordersProg.hint.order-bring.0':
    'Nadia only packs supplies if you tell her what to bring BEFORE she sets off.',
  'ordersProg.hint.order-bring.1': 'Place a bring order above your explore order so it runs first.',
  'ordersProg.hint.order-bring.2': 'Set bring to "scrap" before explore("rail yard").',
  'ordersProg.hint.order-when.0':
    'Right after explore runs, Nadia is still walking — so her finding is still "nothing".',
  'ordersProg.hint.order-when.1':
    'Put the report block inside "when nadia returns:" so it waits until she walks back.',
  'ordersProg.hint.order-when.2':
    'Inside "when nadia returns:", add a say-found block, then run your orders and wait for her return.',
  'ordersProg.hint.find-mechanic.0': 'Check the Places list for the old garage site name.',
  'ordersProg.hint.find-mechanic.1':
    'Send Nadia to "garage" and listen for her report when she returns.',
  'ordersProg.hint.far-valley.0':
    'Far valley is too far on foot — make sure the Garage and Scout Truck are built first.',
  'ordersProg.hint.far-valley.1':
    'Once the Scout Truck is ready, send Nadia to "far valley" with your usual orders.',
  'ordersProg.hintBlocks.order-explore.0':
    'Drag a "send nadia to explore" block from the left tray and snap it under When Run.',
  'ordersProg.hintBlocks.order-explore.1':
    'Notice that pressing Run orders returns right away — Nadia walks on her own while your script finishes.',
  'ordersProg.hintBlocks.order-explore.2':
    'Pick "rail yard" inside the explore block and press Run orders.',
  'ordersProg.hintBlocks.order-bring.0':
    'Nadia only packs supplies if you tell her what to bring BEFORE she sets off.',
  'ordersProg.hintBlocks.order-bring.1':
    'Snap a "tell nadia to bring" block above your explore block so it runs first.',
  'ordersProg.hintBlocks.order-bring.2':
    'Set the bring block to "scrap" above the "rail yard" explore block.',
  'ordersProg.hintBlocks.order-when.0':
    'Right after explore runs, Nadia is still walking — so her finding is still "nothing".',
  'ordersProg.hintBlocks.order-when.1':
    'Drag out a "when nadia returns" block from the left tray so the report waits until she gets back.',
  'ordersProg.hintBlocks.order-when.2':
    'Snap a "say what nadia found" block inside "when nadia returns", then press Run orders and wait for her return.',
  'ordersProg.hintBlocks.find-mechanic.0':
    'Check the Places list for the old garage site name.',
  'ordersProg.hintBlocks.find-mechanic.1':
    'Pick "garage" in your explore block and watch for her report when she returns.',
  'ordersProg.hintBlocks.far-valley.0':
    'Far valley is too far on foot — make sure the Garage and Scout Truck are built first.',
  'ordersProg.hintBlocks.far-valley.1':
    'Once the Scout Truck is ready, pick "far valley" in your explore block with your return block in place.',

  // ── pilot.ts & PilotEditor.tsx ────────────────────────────────────────────
  'pilot.inst.Cards': 'Move cards with the arrows.',
  'pilot.inst.Blocks': 'Drag from the left tray. Snap blocks together under When Run.',
  'pilot.inst.Guided': 'Complete the program using the highlighted choices.',
  'pilot.inst.Code': 'Edit the script directly. Run or step through it.',
  'pilot.mode.Cards': 'Cards',
  'pilot.mode.Blocks': 'Blocks',
  'pilot.mode.Guided': 'Guided',
  'pilot.mode.Code': 'Code',
  'pilot.goal.order': 'Put the four steps in delivery order. Where should Cart-1 go first?',
  'pilot.goal.loop': 'One trip carries 4. How many trips deliver 16?',
  'pilot.goal.variables': 'Start a counter before the loop. Add one after each drop and say the count.',
  'pilot.goal.conditions': 'Check the Hub before dropping. What should happen when it is full?',
  'pilot.goal.water': 'Send Cart-1 from scraps to the building site to build the Water Pump.',
  'pilot.goal.farm': 'Supply the Hydro Farm building site so settlers can grow food.',
  'pilot.goal.warehouse': 'Deliver materials to the Warehouse building site for extra storage.',
  'pilot.goal.shelter': 'Haul materials to the Shelter building site to add beds for newcomers.',
  'pilot.goal.solar': 'Supply the Solar Array building site to expand camp power.',
  'pilot.goal.workshop': 'Deliver materials to the Workshop building site so we can craft Repair Kits.',
  'pilot.goal.func-define':
    'Give the haul trip a name. Put its steps in a function, then call it to run the trip.',
  'pilot.goal.func-params':
    'Make one function that hauls from ANY pile to ANY place. Give it two inputs.',
  'pilot.goal.func-return':
    'Let a helper function choose where to deliver, then pass its answer into haul().',
  'pilot.goal.use-lists':
    'Put two scrap piles in a list, like a shopping list of places. Use one loop to visit both.',
  'pilot.goal.grow-list': 'Add "north scrap pile" to the same list. Keep the loop as it is.',
  'pilot.goal.list-sites':
    'Put two building sites in a list. Use one loop to deliver materials to both.',
  'pilot.goal.catch-error':
    'Include empty "roadside scrap" and wrap the haul in try / on error so Cart-1 skips it and still delivers.',
  'pilot.goal.request-pump-site': 'Deliver materials from a scrap pile to the Water Pump building site.',
  'pilot.goal.request-two-carts':
    'Share one haul function and call it twice so both carts reuse the same steps.',
  'pilot.goal.request-site-list':
    'Put the waiting building sites in a list and supply them with for each.',
  'pilot.goal.request-warehouse-full':
    'Wrap the warehouse drop in try / on error and fall back to the Hub.',
  'pilot.goal.log-machine': 'Add a say message so Cart-1 reports what it is doing in the Logs.',
  'pilot.goal.free-play': 'Program your carts however you like across the whole valley.',

  'pilot.techGoal.order': 'Sequence the route so Cart-1 delivers materials to the Hub.',
  'pilot.techGoal.loop': 'Deliver 16 materials using a counted loop. Capacity is 4 per trip.',
  'pilot.techGoal.variables':
    'Initialise a trip counter, increment it on delivery and report its value.',
  'pilot.techGoal.conditions': 'Guard the drop operation against a full Hub.',
  'pilot.techGoal.water':
    'Route Cart-1 from scraps to building site in a loop to construct the Water Pump.',
  'pilot.techGoal.farm': 'Automate material delivery from scraps to building site for the Hydro Farm.',
  'pilot.techGoal.warehouse':
    'Supply the Warehouse construction site with repeated hauls from scraps.',
  'pilot.techGoal.shelter': 'Automate construction deliveries to the Shelter building site.',
  'pilot.techGoal.solar':
    'Route materials from scraps to building site to complete the Solar Array.',
  'pilot.techGoal.workshop':
    'Deliver construction materials to the Workshop building site via a haul loop.',
  'pilot.techGoal.func-define': 'Extract the haul route into a named function and invoke it.',
  'pilot.techGoal.func-params':
    'Parameterise the haul function with (source, dest) and call it for both scrap piles.',
  'pilot.techGoal.func-return':
    'Add a pick_dest() helper that returns the destination, and pass its result into haul().',
  'pilot.techGoal.use-lists':
    'Store two scrap piles in a list and iterate over them with a for each loop.',
  'pilot.techGoal.grow-list':
    'Add "north scrap pile" to the existing list without duplicating the loop.',
  'pilot.techGoal.list-sites':
    'Store two construction site names in a list and supply both in one for each loop.',
  'pilot.techGoal.catch-error':
    'Wrap the haul in try: / on error: and include empty "roadside scrap" so Cart-1 catches the failure and still delivers.',

  'pilot.blockGoal.variables':
    'Set trips above Repeat. Change trips after drop all, then choose trips in the say block.',
  'pilot.blockGoal.conditions': 'The Hub can fill up. Make Cart-1 check it first and drop only when there is room.',
  'pilot.blockGoal.func-define':
    'Add a function block (or drag define). Move the trip inside it, then snap the do block under When Run.',
  'pilot.blockGoal.func-params':
    'Type source, dest in the define block. Drive to (source) and (dest) inside it, then do it for each pile.',
  'pilot.blockGoal.func-return':
    'Make pick_dest return a place. Set dest to its answer, then haul to dest.',
  'pilot.blockGoal.use-lists':
    'Use "Loop over a list of piles", or snap a list block above "for each". Then click scrap pile in drive to and choose (pile).',
  'pilot.blockGoal.grow-list':
    'Click the list block and add , north scrap pile at the end. Leave the loop alone.',
  'pilot.blockGoal.list-sites':
    'Make a list named sites with your two building site names. Loop for each site in sites.',
  'pilot.blockGoal.catch-error':
    'Use "Wrap in try / on error", then snap a backup step (like say) into "on error".',
  'pilot.blockGoal.loop':
    'Wrap the route in Repeat. Each trip brings 4 materials. How many trips bring 16?',

  'pilot.tip.order': 'Pick up at the scrap pile, then travel to the Hub before dropping.',
  'pilot.tip.loop': 'Repeat the whole trip, including the return to the Hub.',
  'pilot.tip.variables':
    'Initialise trips once, outside Repeat. Replace the fixed message with the variable.',
  'pilot.tip.conditions': 'Look at the drop step. What does Cart-1 need to know just before it?',
  'pilot.tip.water':
    'Go to scraps, pick up materials, go to building site, and drop all. Repeat it to finish faster.',
  'pilot.tip.farm': 'Use a repeat loop from scraps to building site so Cart-1 finishes the Hydro Farm.',
  'pilot.tip.warehouse':
    'Repeat the scraps-to-building-site route so Cart-1 brings all 24 materials.',
  'pilot.tip.shelter': 'Send Cart-1 from scraps to building site in a loop to supply the Shelter.',
  'pilot.tip.solar': 'Loop scraps → pick up materials → building site → drop all for the Solar Array.',
  'pilot.tip.workshop': 'Repeat the scraps-to-building-site route to finish the Workshop.',
  'pilot.tip.func-define':
    'Define bring_scrap() with the four haul steps inside, then call bring_scrap() under When Run.',
  'pilot.tip.func-params':
    'Inside the function, go to source and go to dest. Call it once for each scrap pile.',
  'pilot.tip.func-return':
    'pick_dest() returns "warehouse" when the Hub is full, else "hub". Set dest to its answer and haul to dest.',
  'pilot.tip.use-lists':
    'Make a piles list with scrap pile and east scrap pile. Loop for each pile in piles and haul from pile.',
  'pilot.tip.grow-list': 'Only edit the list so it includes north scrap pile. Do not add a second loop.',
  'pilot.tip.list-sites':
    'Place two buildings first, then list their site names and loop for each site in sites.',
  'pilot.tip.catch-error':
    'Put risky haul steps under try: and a backup step under on error: so Cart-1 recovers from empty roadside scrap.',
  'pilot.tip.request-pump-site':
    'Go to scrap pile, pick up materials, go to building site, then drop all.',
  'pilot.tip.request-two-carts':
    'Define a function for the haul steps, then call it twice (with parameters for coders).',
  'pilot.tip.request-site-list':
    'Create a list with the site names and loop for each site in the list.',
  'pilot.tip.request-warehouse-full': 'Inside on error:, send the cart to hub and drop all.',
  'pilot.tip.log-machine': 'Use say "..." inside your cart program, run it, and check the Logs (K).',
  'pilot.tip.free-play': 'Combine loops, functions, lists, and try / on error to automate the camp.',

  // Guided choices
  'pilot.choice.pickOne': 'Pick one of the options above.',
  'pilot.choice.notQuite': 'Not quite — try another option.',
  'pilot.choice.func-define.btn': '+ Turn route into a function',
  'pilot.choice.func-define.prompt': 'Which lines belong inside function bring_scrap()?',
  'pilot.choice.func-define.opt.half': 'Only the first 2 steps (go to scrap pile, pick up)',
  'pilot.choice.func-define.reason.half':
    'Without driving back and dropping off, calling the function leaves Cart-1 holding scrap.',
  'pilot.choice.func-define.opt.route': 'All 4 route steps (go, pick up, go, drop)',
  'pilot.choice.func-define.opt.say-only': 'Only "say trips"',
  'pilot.choice.func-define.reason.say-only':
    'A function should wrap the hauling steps you want to reuse, not just a message.',

  'pilot.choice.func-params.btn': '+ Give the function inputs',
  'pilot.choice.func-params.prompt':
    'Which words change between trips and should become inputs (source, dest)?',
  'pilot.choice.func-params.opt.actions': 'The action words ("pick up" and "drop")',
  'pilot.choice.func-params.reason.actions':
    'Every trip picks up and drops — only the place names change from call to call.',
  'pilot.choice.func-params.opt.copy': 'Nothing — duplicate the function instead',
  'pilot.choice.func-params.reason.copy':
    'Parameters let one function serve any pile and destination without copying code.',
  'pilot.choice.func-params.opt.places': 'The place names (scrap pile and warehouse)',

  'pilot.choice.func-return.btn': '+ Add pick_dest()',
  'pilot.choice.func-return.prompt': 'What should pick_dest() give back to the caller?',
  'pilot.choice.func-return.opt.return-store': 'return "warehouse" if Hub is full, else return "hub"',
  'pilot.choice.func-return.opt.say-store': 'say "warehouse" without return',
  'pilot.choice.func-return.reason.say-store':
    'say only prints a message; return sends the place name back so set dest can use it.',
  'pilot.choice.func-return.opt.return-pile': 'Always return "scrap pile"',
  'pilot.choice.func-return.reason.return-pile':
    'pick_dest() chooses where to deliver cargo, not where to collect scrap.',

  'pilot.choice.piles-list.btn': '+ Add piles list',
  'pilot.choice.piles-list.prompt': 'Which places belong in the piles list?',
  'pilot.choice.piles-list.reason.stores':
    'Hub and warehouse are drop-off stores, not scrap piles to collect from.',
  'pilot.choice.piles-list.reason.mixed-hub':
    'Hub is where you drop materials — putting "hub" in piles tries to mine scrap there.',

  'pilot.choice.piles-loop.btn': '+ Add for each loop',
  'pilot.choice.piles-loop.prompt': 'How should the for each loop visit the list?',
  'pilot.choice.piles-loop.reason.single':
    'for each loops over a list variable like piles, not a single place name.',
  'pilot.choice.piles-loop.opt.each-pile': 'for each pile in piles: (around the haul steps)',
  'pilot.choice.piles-loop.reason.each-hub': 'Each item in piles is a scrap pile, not the hub.',

  'pilot.choice.grow-list.btn': '+ Add "north scrap pile" to list',
  'pilot.choice.grow-list.prompt': 'How should you include "north scrap pile"?',
  'pilot.choice.grow-list.opt.add-hub': 'Add "hub" to the piles list',
  'pilot.choice.grow-list.reason.add-hub': 'Hub is a storage building, not the new north scrap pile.',
  'pilot.choice.grow-list.opt.dup-loop': 'Add a second for each loop below the first',
  'pilot.choice.grow-list.reason.dup-loop':
    'With a list, you add one new place to the list and keep the same loop.',
  'pilot.choice.grow-list.opt.append-north': 'Add "north scrap pile" inside the piles list',

  'pilot.choice.sites-list.btn': '+ Add sites list',
  'pilot.choice.sites-list.prompt': 'Which places belong in the sites list?',
  'pilot.choice.sites-list.reason.hub-scrap':
    'Those are a store and a scrap pile, not your waiting construction sites.',
  'pilot.choice.sites-list.reason.with-hub':
    'Hub is already built — only include your construction sites in sites.',

  'pilot.choice.sites-loop.btn': '+ Add for each site loop',
  'pilot.choice.sites-loop.prompt': 'Which loop visits every construction site in sites?',
  'pilot.choice.sites-loop.reason.wrong-list':
    'piles holds scrap piles; to supply construction sites, loop over sites.',
  'pilot.choice.sites-loop.reason.wrong-var': 'Each item in sites is a building site, not the hub.',

  'pilot.choice.try-error.btn': '+ Wrap in try / on error',
  'pilot.choice.try-error.prompt': 'What goes inside try: and what should on error: do?',
  'pilot.choice.try-error.opt.whole-stop': 'Wrap the whole program in try:; on error, stop',
  'pilot.choice.try-error.reason.whole-stop':
    'Wrapping the whole loop or calling stop quits on the first empty pile instead of continuing.',
  'pilot.choice.try-error.opt.haul-say':
    'Protect the haul steps in try:; on error, say "Skipping empty pile"',
  'pilot.choice.try-error.opt.haul-wait':
    'Protect the haul steps in try:; on error, wait 2 seconds',
  'pilot.choice.try-error.opt.list-stop': 'Protect only "set piles to [...]"; on error, stop',
  'pilot.choice.try-error.reason.list-stop':
    'Creating the list does not fail — the risky part is hauling from an empty pile inside the loop.',

  'pilot.btn.repeatRoute': '+ Repeat route',
  'pilot.btn.startCounter': '+ Start counter',
  'pilot.btn.countTrip': '+ Count trip',
  'pilot.cond.aria': 'If Hub is full',
  'pilot.cond.placeholder': 'If Hub is full, choose an action...',
  'pilot.cond.stop': 'Stop, else drop',
  'pilot.cond.wait': 'Wait 2 seconds, else drop',
  'pilot.btn.undo': '↶ Undo',
  'pilot.choice.closeAria': 'Close choice',
  'pilot.tripCountAria': 'Trip count',
  'pilot.stepAria': 'Step {n}',
  'pilot.moveStepUpAria': 'Move step {n} up',
  'pilot.moveStepDownAria': 'Move step {n} down',
  'pilot.removeStepAria': 'Remove step {n}',
  'pilot.addStepAria': 'Add step',
  'pilot.addStepOpt': '+ Add step',

  // ── cartPrediction.ts ─────────────────────────────────────────────────────
  'predict.empty.prompt': 'When Cart-1 hits an empty pile, what will happen?',
  'predict.empty.recover': 'Run "on error" and continue to the next pile',
  'predict.empty.crash': 'Stop with an error at the empty pile',
  'predict.empty.refill': 'Refill the empty pile',
  'predict.pickDest.prompt': 'If the Hub is full, which place will pick_dest() give back?',
  'predict.piles.prompt': 'How many different piles does your code send Cart-1 to?',
  'predict.piles.count': { one: '{count} pile', other: '{count} piles' },
  'predict.calls.prompt': 'How many times will Cart-1 run {fn}()?',
  'predict.calls.count': { one: '{count} time', other: '{count} times' },
  'predict.defined.prompt': 'You defined {fn}(). What will Cart-1 do when you press Run?',
  'predict.defined.nothing': 'Nothing yet: a function only runs when called',
  'predict.defined.once': 'Run {fn}() once',
  'predict.defined.forever': 'Run {fn}() forever',
  'predict.firstDrive.prompt': 'Where will Cart-1 drive first?',

  // ── Terminal.tsx (new & updated keys) ─────────────────────────────────────
  'term.state.error': 'Stopped with a problem',
  'term.cardsNeedText': 'This needs real code. Press “Edit as text” above, then: {line}',
  'term.offer.down.Cards':
    'Want to try Cards for this step? Your program stays safe and you can switch back anytime.',
  'term.offer.down.Blocks':
    'Want to snap this together with Blocks for a bit? Your work stays safe and you can switch back anytime.',
  'term.offer.down.Preview':
    'Want to use Blocks with live code preview for a bit? Your work stays safe and you can switch back anytime.',
  'term.offer.down.Guided':
    'Want to try Guided choices for this step? Your work stays safe and you can switch back anytime.',
  'term.offer.up.Blocks':
    'You are cruising through these routes! Want to try building with blocks?',
  'term.offer.up.Preview': 'Nice work! Want to see the live code behind your blocks?',
  'term.offer.up.Guided':
    'You are solving these smoothly! Want to try filling in parts of the code?',
  'term.offer.up.Code': 'Ready to edit the whole program yourself?',
  'term.promoted.aria': 'Editor level up',
  'term.promoted.withFallback': '🎉 Level up! You unlocked {mode} — and you can switch back to {prev} anytime above.',
  'term.promoted.preview': '🎉 Level up! Live code preview is now unlocked alongside your blocks!',
  'term.promoted.noFallback': '🎉 Level up! You unlocked {mode}!',
  'term.getMoreHelp': 'Get more help · {mode}',
  'term.hubSuggestionAria': 'HUB suggestion',
  'term.tryIt': 'Try it',
  'term.maybeLater': 'Maybe later',
  'term.reviewSuggestion': 'Review HUB suggestion',
  'term.needsCodeNote': ' This script needs Code. Your work is preserved.',
  'term.incompatible':
    'This program needs a later editor. Choose another program above. Your work is safe.',
  'term.openingBlocks': 'Opening blocks...',
  'term.scriptNamePlaceholder': 'Script name…',
  'term.coachFallback': 'COACH',
  'term.predict.aria': 'Predict before running',
  'term.predict.head': 'Before you run — what will the cart do?',
  'term.predict.right': '✓ Right! {label}',
  'term.predict.reveal': 'Actually: {label}. Running so you can watch!',
  // Current coding lessons that differ from content.ts or are missing from it
  'term.lesson.order.problem':
    'Cart-1’s command cards got shuffled, so it tries to drop cargo before picking anything up.',
  'term.lesson.order.concept':
    'A program is a list of instructions. The machine follows line 1, then line 2, then line 3 — order matters!',
  'term.lesson.order.goal':
    'Reorder the 4 cards so Cart-1 drives to scrap pile, picks up materials, drives to hub, and drops all. Then press Run.',
  'term.lesson.order.syntaxTip':
    'Order: 1) Go to scrap pile → 2) Pick up materials → 3) Go to hub → 4) Drop all.',
  'term.lesson.loop.problem':
    'One trip only brings 4 Materials, and clicking Run again and again is slow.',
  'term.lesson.loop.concept':
    'Instead of repeating the same 4 steps manually, a Loop wraps your steps and repeats them automatically.',
  'term.lesson.loop.goal':
    'Turn on Repeat above the cards, set it to 4 times, and press Run to deliver 16 Materials.',
  'term.lesson.loop.syntaxTip':
    'Click "Times" in the Repeat bar above the cards, set it to 4, then press Run.',
  'term.lesson.func-define.problem':
    'A "repeat" loop can only repeat identical lines back-to-back. When Cart-1 needs to haul between different tasks (or when we want to upgrade hauling across the whole camp), we need a named Function.',
  'term.lesson.func-params.problem':
    'bring_scrap() is hardcoded to ONE pile ("scrap pile") and ONE store ("warehouse"). Now the camp needs Materials from BOTH "scrap pile" AND "east scrap pile" without duplicating functions!',
  'term.lesson.func-return.problem':
    'Typing "hub" or "warehouse" by hand in every haul() call breaks when storage fills up or a new building site opens. We want a helper function that picks the right destination automatically!',

  // ── OrdersTerminal.tsx (new & updated keys) ───────────────────────────────
  'orders.offer.down.Blocks':
    'Want to snap Nadia’s orders together with Blocks? Your script stays safe and you can switch back anytime.',
  'orders.offer.down.Preview':
    'Want to use Blocks with live code preview? Your script stays safe and you can switch back anytime.',
  'orders.offer.down.Guided':
    'Want to try Guided choices for this step? Your script stays safe and you can switch back anytime.',
  'orders.offer.up.Preview': 'Nice work! Want to see the live code behind your order blocks?',
  'orders.offer.up.Guided':
    'You are handling these orders smoothly! Want to try Guided choices?',
  'orders.offer.up.Code': 'Ready to write Nadia’s orders directly in Code?',
  'orders.siteToast': 'Site: {text}. Choose it in an explore step.',
  'orders.nextHint': 'Next hint ({used}/{total})',
  'orders.loadingBlocks': 'Loading blocks…',
  'orders.buildDefaultMsg': 'Build orders, then press Run.',
  'orders.v2.tip.1':
    'Tell me a place from the list to scout, then press Run orders. Your script keeps going while I walk.',
  'orders.v2.tip.2':
    'I saw scrap out there, but my hands were empty. Tell me what to bring before I leave.',
  'orders.v2.tip.3':
    'Right after an order runs, I am still on my way. Use "when nadia returns:" to hear my report after I get back.',
  'orders.v2.tip.4': 'Someone is stuck at the old garage. Send me out to check on them.',
  'orders.v2.tip.5':
    'The far valley is too far to walk. Build a Garage and the Scout Truck, and I will drive.',
  'orders.v2.tip.6':
    'I have the Scout Truck now. Send me out to the far valley with your usual orders.',

  // ── BuildingTerminal.tsx (new & updated keys) ─────────────────────────────
  'bterm.v2.workshop.goal':
    'Write "craft repair kit" (or guard it with "if materials > 10:") and press Run.',
  'bterm.lesson.warehouse.badge': 'BUILDING CODE · WAREHOUSE',
  'bterm.lesson.warehouse.quote': 'I store extra camp stock and can report how much is left.',
  'bterm.lesson.warehouse.goal': 'Use "say" to log storage status, and "if" to warn when stock is low.',
  'bterm.lesson.warehouse.why':
    'Input: Stored Materials & Food. Output: Status lines in the Console (K). Later, with a Comm Tower, it can send radio alerts.',
  'bterm.lesson.solar.badge': 'BUILDING CODE · SOLAR ARRAY',
  'bterm.lesson.solar.quote': 'I generate clean daytime power for the camp grid.',
  'bterm.lesson.solar.goal': 'Control power output with "turn on" / "turn off" or log with "say".',
  'bterm.lesson.solar.why':
    'Produces +{kw} kW during daylight to keep camp machines and buildings running smoothly.',
  'bterm.lesson.substation.badge': 'BUILDING CODE · BATTERY BANK',
  'bterm.lesson.substation.quote':
    'I store surplus daytime energy to power the camp through the night.',
  'bterm.lesson.substation.goal':
    'Control power routing with "turn on" / "turn off" or check "battery_percent".',
  'bterm.lesson.substation.why':
    'Stores energy during peak solar output and discharges at night when power demand exceeds supply.',
  'bterm.lesson.generator.badge': 'BUILDING CODE · GENERATOR',
  'bterm.lesson.generator.quote': 'I power the camp grid with {kw} kW of steady electricity.',
  'bterm.lesson.generator.goal': 'Log generator status with "say" or follow any active camp request.',
  'bterm.lesson.generator.why':
    'The main camp generator supplies base power to the Hub, lights, pumps, and workshops.',
  'bterm.lesson.generic.badge': 'BUILDING CODE · {label}',
  'bterm.lesson.generic.quote': 'Configure {label} behavior with short REBOOT Script commands.',
  'bterm.lesson.generic.goal': 'Write commands supported by {label} and press Run.',
  'bterm.lesson.generic.why': 'Inputs: {inputs}. Outputs: {outputs}.',
  'bterm.reuseAria': 'Reuse existing program',
  'bterm.reusePlaceholder': 'Reuse program ({count})…',
  'bterm.copyFrom': 'Copy from {name}',
  'bterm.savedPrefix': 'Saved: {name}',
  'bterm.appliedToast': 'Applied "{label}"',
  'bterm.tabEditor': 'Editor',
  'bterm.cardsComposerAria': 'Block card composer',
  'bterm.step1Cond': '1) Choose the condition:',
  'bterm.chooseThreshold': 'Choose the threshold value:',
  'bterm.step2IfTrue': '2) If true, do:',
  'bterm.step1Action': '1) Choose an action:',
  'bterm.step3Else': '3) Otherwise (else), do:',
  'bterm.cmdCardsAria': 'Building command cards',
  'bterm.chooseCmdsFor': 'Choose commands to add to {label}:',
  'bterm.clear': 'Clear',
  'bterm.checksAria': 'Checks',
  'bterm.liveTest': 'Live Test',
  'bterm.checks': 'Checks',
  'bterm.state.CRAFT': 'CRAFT',
  'bterm.state.SKIP': 'SKIP',
  'bterm.state.ON': 'ON',
  'bterm.state.OFF': 'OFF',
  'bterm.lamp.unsupported':
    'Floodlight only supports turn on / turn off / say (remove: {cmds}).',
  'bterm.lamp.previewFailed': 'Preview failed ({failed}/{total}): {label} should be {expected}.',
  'bterm.lamp.composeRule': 'Compose a rule using the blocks below (if / turn on / else / turn off).',
  'bterm.lamp.allPassUnsent': 'All preview cases ✓! Press ▶ Run so the light follows it.',

  // ── BuildingIntroCard.tsx & BeforeAfterCard.tsx ───────────────────────────
  'bintro.newBuilding': 'New Building',
  'bintro.overview': 'Building Overview',
  'bintro.in': 'IN',
  'bintro.out': 'OUT',
  'bintro.spec.outKw': 'OUT {kw} kW',
  'bintro.spec.inKw': 'IN {kw} kW',
  'bintro.spec.storage': '+{n} storage',
  'bintro.spec.beds': '+{n} beds',
  'bintro.spec.jobs': { one: '{count} job', other: '{count} jobs' },
  'bintro.spec.cost': 'Cost {n} mat',
  'bintro.contractAria': 'Ticket contract conditions',

  'ba.aria': 'Before and after impact',
  'ba.kicker': 'BEFORE → AFTER (Live sim)',
  'ba.upgrade': 'Upgrade: {label}',
  'ba.gotIt': 'Got it!',

  // ── BuildingCard.tsx & towerPresentation.ts ───────────────────────────────
  'bcard.renamePlaceholder': 'e.g. "north farm"',
  'bcard.towerStatusAria': 'Comm Tower status',
  'bcard.towerStepsAria': 'Comm Tower steps',
  'bcard.copiedCodeToast': 'Copied & ran code from {name}',
  'bcard.reuseCodeBtn': 'Reuse {name} Code',

  'tower.badge.kid': 'Radio Tower',
  'tower.badge.teen': 'Comm Tower · Status',
  'tower.badge.experienced': 'COMMS · STATUS',
  'tower.step.kid.build-power': 'Power tower',
  'tower.step.kid.wait-night': 'Wait for night',
  'tower.step.kid.signal-ready': 'Check radio',
  'tower.step.kid.arrival-dawn': 'Meet at dawn',
  'tower.step.teen.build-power': 'Build & power',
  'tower.step.teen.wait-night': 'Wait for night',
  'tower.step.teen.signal-ready': 'Open signal',
  'tower.step.teen.arrival-dawn': 'Arrival at dawn',
  'tower.step.experienced.build-power': 'Online',
  'tower.step.experienced.wait-night': 'Night window',
  'tower.step.experienced.signal-ready': 'Signal rx',
  'tower.step.experienced.arrival-dawn': 'Dawn arrival',

  'tower.kid.build-power.headline': 'Let’s get the tower turned on!',
  'tower.kid.build-power.detail': 'Finish building the Comm Tower and make sure it has power.',
  'tower.kid.wait-night.headline': 'Quiet right now — signals come at night.',
  'tower.kid.wait-night.detail': 'Use Skip to night when you are ready to listen.',
  'tower.kid.wait-night.action': 'Skip to night',
  'tower.kid.signal-ready.headline': 'A radio signal is here!',
  'tower.kid.signal-ready.detail': 'Open the radio window when you are ready to take a look.',
  'tower.kid.signal-ready.action': 'Open signal',
  'tower.kid.arrival-dawn.headline': 'Someone heard us and is on the way!',
  'tower.kid.arrival-dawn.detail': 'Fast-forward to morning to welcome the newcomer at dawn.',
  'tower.kid.arrival-dawn.action': 'Skip to morning',

  'tower.teen.build-power.headline': 'Tower needs power to go online.',
  'tower.teen.build-power.detail':
    'Complete construction and supply power so the tower can listen after sunset.',
  'tower.teen.wait-night.headline': 'Waiting for the night window.',
  'tower.teen.wait-night.detail':
    'Incoming transmissions only arrive at night. Skip ahead when ready.',
  'tower.teen.wait-night.action': 'Skip to night',
  'tower.teen.signal-ready.headline': 'Incoming signal available.',
  'tower.teen.signal-ready.detail': 'Open the tower activity to inspect tonight’s transmission.',
  'tower.teen.signal-ready.action': 'Decode signal',
  'tower.teen.arrival-dawn.headline': 'Transmission complete — arrival at dawn.',
  'tower.teen.arrival-dawn.detail':
    'The newcomer arrives in the morning. Skip to morning or let camp run.',
  'tower.teen.arrival-dawn.action': 'Newcomer at dawn',

  'tower.experienced.build-power.headline': 'Comm Tower offline.',
  'tower.experienced.build-power.detail': 'Requires completed construction and steady grid power.',
  'tower.experienced.wait-night.headline': 'Standby until nightfall.',
  'tower.experienced.wait-night.detail': 'Receiver window opens at night. Advance time when ready.',
  'tower.experienced.wait-night.action': 'Skip to night',
  'tower.experienced.signal-ready.headline': 'Signal available.',
  'tower.experienced.signal-ready.detail': 'Open the Comm Tower receiver.',
  'tower.experienced.signal-ready.action': 'Decode signal',
  'tower.experienced.arrival-dawn.headline': 'Tonight’s session complete.',
  'tower.experienced.arrival-dawn.detail': 'Newcomer scheduled for dawn arrival.',
  'tower.experienced.arrival-dawn.action': 'Skip to morning',

  // ── ConceptCard.tsx ───────────────────────────────────────────────────────
  'concept.ch1.aria': 'Binary to Decimal and Logic Gates illustration',
  'concept.ch1.binTitle': 'Binary → Decimal',
  'concept.ch1.binCaption': 'ON (1) and OFF (0) switches add up by place value.',
  'concept.ch1.gatesTitle': 'Logic Gates',
  'concept.ch1.gateAria': 'AND logic gate: 1 and 1 equals ON',
  'concept.ch1.gatesCaption': 'Gates combine inputs into one power signal.',
  'concept.ch1.on': 'ON',

  'concept.ch.1.summary':
    'You turned 0/1 switches into numbers and wired logic gates to bring 60 kW online.',
  'concept.ch.2.summary': 'Machines run instructions one step at a time, top to bottom.',
  'concept.ch.3.summary':
    'Repeat trips automatically, count them in a variable, and check before acting.',
  'concept.ch.4.summary':
    'Each building runs its own code: the pump feeds the farm, power feeds everything, and the camp runs itself.',
  'concept.ch.5.summary': 'Package reusable jobs once and call them across multiple machines.',
  'concept.ch.6.summary':
    'Store multiple targets in one list and supply every site with a single loop.',
  'concept.ch.7.summary':
    'Catch full stores or empty piles gracefully so your camp never stalls.',
  'concept.ch.8.summary':
    'Letters are stored as numbers (A=1 … Z=26). You decoded numbers and undid a shift cipher.',
  'concept.ch.9.summary':
    'Coordinate explorers and automated routes across the entire valley.',

  'concept.badge.Binary → Decimal': 'Binary → Decimal',
  'concept.badge.Logic Gates': 'Logic Gates',
  'concept.badge.Camp Power': 'Camp Power',
  'concept.badge.Sequence': 'Sequence',
  'concept.badge.Commands': 'Commands',
  'concept.badge.Loops': 'Loops',
  'concept.badge.Variables': 'Variables',
  'concept.badge.Conditions': 'Conditions',
  'concept.badge.Building Code': 'Building Code',
  'concept.badge.Dependencies': 'Dependencies',
  'concept.badge.Functions': 'Functions',
  'concept.badge.Parameters': 'Parameters',
  'concept.badge.Return Values': 'Return Values',
  'concept.badge.Lists': 'Lists',
  'concept.badge.For-Each Loops': 'For-Each Loops',
  'concept.badge.Try / On Error': 'Try / On Error',
  'concept.badge.Recovery': 'Recovery',
  'concept.badge.Encoding': 'Encoding',
  'concept.badge.Letters as Numbers': 'Letters as Numbers',
  'concept.badge.Shift Cipher': 'Shift Cipher',
  'concept.badge.Events': 'Events',
  'concept.badge.Delegation': 'Delegation',

  'concept.family.flow': 'Control Flow',
  'concept.family.data': 'Memory & Data',
  'concept.family.logic': 'Decision Logic',
  'concept.family.modular': 'Reusable Code',
  'concept.family.safety': 'Reliability',
  'concept.family.default': 'Concept',

  'concept.prompt.order.name': 'Sequence',
  'concept.prompt.order.realWorld': 'A recipe read top to bottom.',
  'concept.prompt.loop.name': 'Loop',
  'concept.prompt.loop.realWorld': 'Washing plates one after another.',
  'concept.prompt.variables.name': 'Variable',
  'concept.prompt.variables.realWorld': 'A scoreboard counter.',
  'concept.prompt.conditions.name': 'Condition',
  'concept.prompt.conditions.realWorld': 'A hallway light sensor.',
  'concept.prompt.func-define.name': 'Function',
  'concept.prompt.func-define.realWorld': 'A saved recipe you reuse.',
  'concept.prompt.func-params.name': 'Parameter',
  'concept.prompt.func-params.realWorld': 'A blender jar for any fruit.',
  'concept.prompt.func-return.name': 'Return',
  'concept.prompt.func-return.realWorld': 'A thermometer giving you a number.',
  'concept.prompt.use-lists.name': 'List & Loop',
  'concept.prompt.use-lists.realWorld': 'A shopping list you tick off.',
  'concept.prompt.catch-error.name': 'Error Handling',
  'concept.prompt.catch-error.realWorld': 'A GPS rerouting around a closed road.',
  'concept.prompt.order-when.name': 'Event',
  'concept.prompt.order-when.realWorld': 'Answering a doorbell when it rings.',

  'concept.src.nadia': 'Nadia · Your orders',
  'concept.src.workshop': 'Workshop · Your program',
  'concept.src.cart1': 'Cart-1 · Your program',
  'concept.chapterCompleteAria': 'Chapter complete',
  'concept.chapterCompleteTitle': 'Chapter {number} Complete',
  'concept.kicker': 'Concept Card · {family}',
  'concept.unlocked': 'Unlocked',
  'concept.serialTitle': 'Concept deck number',
  'concept.yourProgramAria': 'Your program',
  'concept.cardCollected': 'Card Collected!',
  'concept.inRealLife': 'In real life: {text}',
  'concept.openDocs': 'Open the Docs',
  'concept.continue': 'Continue →',

  // ── ConceptDiagram.tsx ────────────────────────────────────────────────────
  'diag.aria': 'Visual 3D flow for {id}',
  'diag.lbl.Scrap Pile': 'Scrap Pile',
  'diag.lbl.Central Hub': 'Central Hub',
  'diag.lbl.Scrap': 'Scrap',
  'diag.lbl.Warehouse': 'Warehouse',
  'diag.lbl.Hub Full?': 'Hub Full?',
  'diag.lbl.Check Hub': 'Check Hub',
  'diag.lbl.Scrap #1': 'Scrap #1',
  'diag.lbl.East Scrap': 'East Scrap',
  'diag.lbl.Empty Pile': 'Empty Pile',
  'diag.lbl.Main Scrap': 'Main Scrap',
  'diag.lbl.Comm Tower': 'Comm Tower',
  'diag.lbl.Your orders': 'Your orders',
  'diag.lbl.Nadia': 'Nadia',
  'diag.lbl.Rail Yard': 'Rail Yard',
  'diag.lbl.2 Materials': '2 Materials',
  'diag.lbl.Workshop': 'Workshop',
  'diag.lbl.Repair Kit': 'Repair Kit',
  'diag.lbl.Generator': 'Generator',
  'diag.lbl.Water Pump': 'Water Pump',
  'diag.lbl.Hydro Farm': 'Hydro Farm',
  'diag.lbl.Step 1 Line': 'Step 1 Line',
  'diag.lbl.Watch State': 'Watch State',
  'diag.lbl.Log Console': 'Log Console',
  'diag.tag.Input 1': 'Input 1',
  'diag.tag.Input 2': 'Input 2',
  'diag.tag.Answer': 'Answer',
  'diag.tag.delivers': 'delivers',
  'diag.tag.Item 1': 'Item 1',
  'diag.tag.Item 2': 'Item 2',
  'diag.tag.Error!': 'Error!',
  'diag.tag.Backup ✓': 'Backup ✓',
  'diag.tag.No crash!': 'No crash!',
  'diag.tag.You keep going': 'You keep going',
  'diag.tag.Ready': 'Ready',
  'diag.tag.Power': 'Power',
  'diag.tag.Water': 'Water',
  'diag.tag.Food': 'Food',
  'diag.tag.Step': 'Step',
  'diag.tag.Rewind': 'Rewind',
  'diag.arrow.deliver': 'deliver',
  'diag.arrow.next': 'next',
  'diag.arrow.trip 1': 'trip 1',
  'diag.arrow.trip 2': 'trip 2',
  'diag.arrow.check': 'check',
  'diag.arrow.into': 'into',
  'diag.arrow.to': 'to',
  'diag.arrow.1st': '1st',
  'diag.arrow.2nd': '2nd',
  'diag.arrow.drop': 'drop',
  'diag.arrow.signal': 'signal',
  'diag.arrow.relay': 'relay',
  'diag.arrow.she walks': 'she walks',
  'diag.arrow.later': 'later',
  'diag.arrow.input': 'input',
  'diag.arrow.output': 'output',
  'diag.arrow.powers': 'powers',
  'diag.arrow.feeds': 'feeds',
  'diag.arrow.read': 'read',
  'diag.branch.YES': 'YES',
  'diag.branch.NO': 'NO',
  'diag.branch.ON ERROR': 'ON ERROR',
  'diag.branch.SAFE': 'SAFE',
  'diag.loopBadge.loops': 'LOOP · Repeat ×4',
  'diag.loopReturn.loops': '↺ Back to Step 1 · ×4',
  'diag.loopBadge.infinite-loop': 'LOOP · Repeat Forever',
  'diag.loopReturn.infinite-loop': '↺ Back to Step 1 · ∞',
  'diag.loopBadge.functions': 'FUNCTION · haul() = 1 reusable trip',
  'diag.loopBadge.parameters': 'PARAMETERS · haul(pile, store)',
  'diag.loopBadge.lists': 'LIST · for each pile in [ ... ]',
  'diag.loopReturn.lists': '↺ Next item in list',
};
