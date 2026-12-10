/**
 * Pure helper that turns any single line of REBOOT Script into a concise,
 * beginner-friendly plain-English explanation for the Library Docs.
 */
export function explainCodeLine(rawLine: string): string {
  const line = rawLine.trim();
  if (!line) return 'Blank spacing line';
  if (line.startsWith('#')) return 'Comment — note for humans (ignored by the machine)';

  // Loops
  const repNum = line.match(/^repeat\s+(.+?)\s+times:$/i);
  if (repNum) return `Repeats the indented lines below ${repNum[1]} times`;
  if (/^repeat\s+forever:$/i.test(line)) return 'Loops the indented lines endlessly until stopped';
  const repWhile = line.match(/^(?:repeat\s+)?while\s+(.+):$/i);
  if (repWhile) return `Keeps looping as long as "${repWhile[1]}" is true`;

  // For-each lists
  const forEach = line.match(/^for\s+each\s+(\w+)\s+in\s+(.+):$/i);
  if (forEach) return `Steps through every item in "${forEach[2]}", naming it "${forEach[1]}"`;

  // Functions & return
  const fnDef = line.match(/^function\s+(\w+)\s*\((.*?)\):$/i);
  if (fnDef) {
    const params = fnDef[2].trim();
    return params
      ? `Defines reusable function "${fnDef[1]}" taking input(s): ${params}`
      : `Defines reusable function "${fnDef[1]}" (no inputs)`;
  }
  const ret = line.match(/^return\s+(.+)$/i);
  if (ret) return `Sends ${ret[1]} back to whoever called this function`;

  // Conditionals
  const ifStmt = line.match(/^if\s+(.+):$/i);
  if (ifStmt) return `Checks "${ifStmt[1]}" — runs indented block only if true`;
  const elifStmt = line.match(/^else\s+if\s+(.+):$/i);
  if (elifStmt) return `Otherwise checks "${elifStmt[1]}"`;
  if (/^else:$/i.test(line)) return 'Fallback branch — runs when the "if" check above was false';

  // Error handling
  if (/^try:$/i.test(line)) return 'Protected block — tries running the risky lines safely';
  if (/^on\s+error:$/i.test(line)) return 'Safety net — runs automatically if anything in "try:" fails';

  // Radio messages
  const whenMsg = line.match(/^when\s+message\s+(.+):$/i);
  if (whenMsg) return `Listens on radio and runs when ${whenMsg[1]} arrives`;
  const sendMsg = line.match(/^send\s+(.+)$/i);
  if (sendMsg) return `Broadcasts ${sendMsg[1]} over radio to all machines`;

  // Variables & lists
  const setVar = line.match(/^set\s+(\w+)\s+to\s+(.+)$/i);
  if (setVar) {
    if (setVar[2].trim().startsWith('[')) {
      return `Creates a list named "${setVar[1]}" holding ${setVar[2]}`;
    }
    return `Stores ${setVar[2]} inside variable "${setVar[1]}"`;
  }

  // Core hauler & building commands
  const goTo = line.match(/^(?:go|move)\s+to\s+(.+)$/i);
  if (goTo) return `Drives to ${goTo[1]}`;
  const pickUp = line.match(/^pick\s+up\s+(.+)$/i);
  if (pickUp) return `Loads ${pickUp[1]} into the truck bed`;
  if (/^drop\s+all$/i.test(line)) return 'Unloads all cargo at the current store or site';
  const wait = line.match(/^wait\s+(.+)$/i);
  if (wait) return `Pauses execution for ${wait[1]}`;
  const say = line.match(/^(?:say|print)\s+(.+)$/i);
  if (say) return `Shows speech bubble & logs ${say[1]} to Log Console (K)`;
  const craft = line.match(/^craft\s+(.+)$/i);
  if (craft) return `Orders this building to produce ${craft[1]}`;
  const route = line.match(/^route(?:\s+output)?\s+to\s+(.+)$/i);
  if (route) return `Routes building output automatically to ${route[1]}`;
  if (/^turn\s+on$/i.test(line)) return 'Switches this Floodlight ON (6 kW, lights nearby buildings at night)';
  if (/^turn\s+off$/i.test(line)) return 'Switches this Floodlight OFF (0 kW, saves power during the day)';
  if (/^explore(?:\s+next)?$/i.test(line)) return 'Drives to the nearest undiscovered exploration site in the outer valley';

  // Function call
  const call = line.match(/^(\w+)\s*\((.*?)\)$/);
  if (call) {
    return call[2].trim()
      ? `Calls function "${call[1]}" with input(s): ${call[2]}`
      : `Calls function "${call[1]}"`;
  }

  return 'Executes this instruction';
}

/**
 * Curated second practical example shown at the bottom of each Code Docs page
 * when the Library entry only defines a single primary example.
 */
export const SECOND_EXAMPLES: Record<string, { label: string; code: string }> = {
  sequence: {
    label: 'Another example: Deliver Food from Supply Cache',
    code: 'go to supply cache\npick up food\ngo to hub\ndrop all',
  },
  commands: {
    label: 'Another example: Supply an active building site',
    code: 'go to scraps\npick up materials\ngo to building site\ndrop all\nsay "Site supplied!"',
  },
  loops: {
    label: 'Another example: Supply a building site 4 times',
    code: 'repeat 4 times:\n    go to scraps\n    pick up materials\n    go to building site\n    drop all',
  },
  'infinite-loop': {
    label: 'Another example: Endless smart hauling loop',
    code: 'repeat forever:\n    go to scraps\n    pick up materials\n    go to warehouse\n    drop all',
  },
  variables: {
    label: 'Another example: Store your target place in a variable',
    code: 'set target to "east scrap pile"\nrepeat 3 times:\n    go to target\n    pick up materials\n    go to hub\n    drop all',
  },
  conditionals: {
    label: 'Another example: Only haul Food when camp is low',
    code: 'if food in hub < 20:\n    go to supply cache\n    pick up food\n    go to hub\n    drop all\nelse:\n    say "Food stock is fine"',
  },
  functions: {
    label: 'Another example: Reusable food delivery function',
    code: 'function bring_food():\n    go to supply cache\n    pick up food\n    go to hub\n    drop all\n\nbring_food()\nbring_food()',
  },
  parameters: {
    label: 'Another example: Function with pile & destination inputs',
    code: 'function deliver(pile, store):\n    go to pile\n    pick up materials\n    go to store\n    drop all\n\ndeliver("east scrap pile", "warehouse")\ndeliver("north scrap pile", "hub")',
  },
  'return-values': {
    label: 'Another example: Choose the best store automatically',
    code: 'function best_store():\n    if hub is full:\n        return "warehouse"\n    return "hub"\n\nset dest to best_store()\ngo to scraps\npick up materials\ngo to dest\ndrop all',
  },
  lists: {
    label: 'Another example: Deliver to a list of stores in order',
    code: 'set stores to ["hub", "warehouse"]\nfor each store in stores:\n    go to scraps\n    pick up materials\n    go to store\n    drop all',
  },
  errors: {
    label: 'Another example: Safe drop when a store might be full',
    code: 'go to scraps\npick up materials\ntry:\n    go to hub\n    drop all\non error:\n    say "Hub full — using Warehouse"\n    go to warehouse\n    drop all',
  },
  messages: {
    label: 'Another example: Signal when a scrap pile runs dry',
    code: 'if scrap pile is empty:\n    send "switch pile"\n    say "Alert sent!"',
  },
  'building-code': {
    label: 'Another example: Smart Workshop that logs every batch',
    code: 'if materials >= 4:\n    craft repair kit\n    say "Repair Kit ready!"',
  },
  debugging: {
    label: 'Another example: Print live values while testing',
    code: 'set trips to 0\nrepeat 3 times:\n    set trips to trips + 1\n    say trips\n    wait 1 seconds',
  },
};

export interface BuildOnExample {
  /** Short title naming what previous code this builds on. */
  fromLabel: string;
  /** The earlier script the player already had. */
  before: string;
  /** The upgraded script with newly added / changed lines marked. */
  after: Array<{ code: string; added?: boolean }>;
  /** Plain-English rule for where the new lines go & how indentation changes. */
  tip: string;
  /** Optional common nesting mistake to avoid. */
  watchOut?: string;
}

/**
 * Optional "Building on Previous Code" (Before → After) guides shown right after
 * Code Breakdown for concepts that wrap or upgrade an existing script.
 */
export const BUILD_ON_EXAMPLES: Record<string, BuildOnExample> = {
  loops: {
    fromLabel: 'Upgrading a single haul trip with a Loop',
    before: 'go to scrap pile\npick up materials\ngo to hub\ndrop all',
    after: [
      { code: 'repeat 3 times:', added: true },
      { code: '    go to scrap pile' },
      { code: '    pick up materials' },
      { code: '    go to hub' },
      { code: '    drop all' },
    ],
    tip: 'Put "repeat ... times:" on the line ABOVE your old commands, then indent every old line by 4 spaces so they sit inside the loop.',
  },
  variables: {
    fromLabel: 'Replacing fixed numbers/names inside a Loop',
    before: 'repeat 3 times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
    after: [
      { code: 'set trips to 3', added: true },
      { code: 'set target to "scrap pile"', added: true },
      { code: 'repeat trips times:', added: true },
      { code: '    go to target', added: true },
      { code: '    pick up materials' },
      { code: '    go to hub' },
      { code: '    drop all' },
    ],
    tip: 'Always put "set ..." lines at the TOP (before the loop uses them), then swap the hardcoded number or place name for the variable name.',
  },
  conditionals: {
    fromLabel: 'Adding if / else inside an existing Loop',
    before: 'repeat 4 times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
    after: [
      { code: 'repeat 4 times:' },
      { code: '    go to scrap pile' },
      { code: '    pick up materials' },
      { code: '    if hub is full:', added: true },
      { code: '        go to warehouse', added: true },
      { code: '    else:', added: true },
      { code: '        go to hub' },
      { code: '    drop all' },
    ],
    tip: 'Keep "if" indented INSIDE the loop (4 spaces), and indent the lines under "if" and "else" one level deeper (8 spaces).',
    watchOut: 'Keep "drop all" at 4 spaces so it runs after either branch!',
  },
  functions: {
    fromLabel: 'Wrapping your haul steps into a Function',
    before: 'go to scrap pile\npick up materials\ngo to warehouse\ndrop all',
    after: [
      { code: 'function bring_scrap():', added: true },
      { code: '    go to scrap pile' },
      { code: '    pick up materials' },
      { code: '    go to warehouse' },
      { code: '    drop all' },
      { code: '' },
      { code: 'bring_scrap()', added: true },
      { code: 'bring_scrap()', added: true },
    ],
    tip: 'Define "function name():" at the TOP with your old lines indented 4 spaces inside it. Then call "name()" at the BOTTOM (0 spaces) to run it.',
    watchOut: 'Defining a function alone does nothing until you call it below!',
  },
  parameters: {
    fromLabel: 'Upgrading bring_scrap() to take (source, dest)',
    before:
      'function bring_scrap():\n    go to scrap pile\n    pick up materials\n    go to warehouse\n    drop all\n\nbring_scrap()',
    after: [
      { code: 'function haul(source, dest):', added: true },
      { code: '    go to source', added: true },
      { code: '    pick up materials' },
      { code: '    go to dest', added: true },
      { code: '    drop all' },
      { code: '' },
      { code: 'haul("scrap pile", "warehouse")', added: true },
      { code: 'haul("east scrap pile", "warehouse")', added: true },
    ],
    tip: 'Keep the same function body — just add parameter names in parentheses, replace the fixed places inside with those names, and pass real quoted names when calling it.',
  },
  'return-values': {
    fromLabel: 'Connecting pick_dest() into your existing haul() calls',
    before:
      'function haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\n\nhaul("scrap pile", "warehouse")',
    after: [
      { code: 'function haul(source, dest):' },
      { code: '    go to source' },
      { code: '    pick up materials' },
      { code: '    go to dest' },
      { code: '    drop all' },
      { code: '' },
      { code: 'function pick_dest():', added: true },
      { code: '    if warehouse is full:', added: true },
      { code: '        return "hub"', added: true },
      { code: '    return "warehouse"', added: true },
      { code: '' },
      { code: 'set dest to pick_dest()', added: true },
      { code: 'haul("scrap pile", dest)', added: true },
    ],
    tip: 'Keep your existing haul() function untouched! Add pick_dest() below it, store its returned answer in a variable ("set dest to pick_dest()"), and pass that variable into haul().',
  },
  lists: {
    fromLabel: 'Replacing repeated haul() calls with a List + for each (full script)',
    before:
      'function haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\n\nfunction pick_dest():\n    if warehouse is full:\n        return "hub"\n    return "warehouse"\n\nset dest to pick_dest()\nhaul("scrap pile", dest)\nhaul("east scrap pile", dest)',
    after: [
      { code: 'function haul(source, dest):' },
      { code: '    go to source' },
      { code: '    pick up materials' },
      { code: '    go to dest' },
      { code: '    drop all' },
      { code: '' },
      { code: 'function pick_dest():' },
      { code: '    if warehouse is full:' },
      { code: '        return "hub"' },
      { code: '    return "warehouse"' },
      { code: '' },
      { code: 'set dest to pick_dest()' },
      { code: 'set piles to ["scrap pile", "east scrap pile"]', added: true },
      { code: 'for each pile in piles:', added: true },
      { code: '    haul(pile, dest)', added: true },
    ],
    tip: 'Keep both functions at the top of your script untouched! Only replace the repeated haul() calls at the bottom with a list and a "for each" loop.',
  },
  errors: {
    fromLabel: 'Adding try / on error inside your full Autonomous Hauler script',
    before:
      'function haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\n\nfunction pick_dest():\n    if warehouse is full:\n        return "hub"\n    return "warehouse"\n\nset dest to pick_dest()\nset piles to ["scrap pile", "east scrap pile"]\nfor each pile in piles:\n    haul(pile, dest)',
    after: [
      { code: 'function haul(source, dest):' },
      { code: '    go to source' },
      { code: '    pick up materials' },
      { code: '    go to dest' },
      { code: '    drop all' },
      { code: '' },
      { code: 'function pick_dest():' },
      { code: '    if warehouse is full:' },
      { code: '        return "hub"' },
      { code: '    return "warehouse"' },
      { code: '' },
      { code: 'set dest to pick_dest()' },
      { code: 'set piles to ["roadside scrap", "scrap pile", "east scrap pile"]', added: true },
      { code: 'for each pile in piles:' },
      { code: '    try:', added: true },
      { code: '        haul(pile, dest)' },
      { code: '    on error:', added: true },
      { code: '        say "Skipping empty pile"', added: true },
    ],
    tip: 'Keep your functions at the top! Put "try:" and "on error:" INSIDE the "for each" loop (4 spaces), and indent haul(pile, dest) one level deeper (8 spaces).',
    watchOut: 'Never put "try:" OUTSIDE "for each" — otherwise the first empty pile will exit the entire loop!',
  },
  messages: {
    fromLabel: 'Triggering an existing function from a Radio Message',
    before: 'function bring_scrap():\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
    after: [
      { code: 'function bring_scrap():' },
      { code: '    go to scrap pile' },
      { code: '    pick up materials' },
      { code: '    go to hub' },
      { code: '    drop all' },
      { code: '' },
      { code: 'when message "need_materials":', added: true },
      { code: '    bring_scrap()', added: true },
    ],
    tip: 'Leave your function defined at the top, and place "when message ...:" at the bottom with the function call indented inside it.',
  },
};
