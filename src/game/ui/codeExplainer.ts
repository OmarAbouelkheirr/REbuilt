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
