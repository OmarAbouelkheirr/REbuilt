import { BUILDING_DEFS, type BuildingType } from '../sim/defs';
import type { GameWorld } from '../sim/world';
import { BUILDING_DOES, BUILDING_IF_STOPPED, BUILDING_WHEN, campPageId, campPageType } from './campPages';
import { PROLOGUE_HAULER_CODE } from './scenario';

export type LibraryCategory = 'guide' | 'concept' | 'commands' | 'blueprint' | 'insight';

export const CATEGORY_LABEL: Record<LibraryCategory, string> = {
  guide: 'Camp guide',
  concept: 'Programming',
  commands: 'Commands',
  blueprint: 'Blueprints',
  insight: 'Insights',
};

export interface LibraryEntry {
  id: string;
  title: string;
  category: LibraryCategory;
  /** Where it was learned (all sources are local to the valley). */
  source: string;
  summary: string;
  /** Camp pages: when it's worth building one. */
  when?: string;
  body: string[];
  /** Code examples that can be inserted into the editor. */
  examples: Array<{ label: string; code: string }>;
  mistakes?: string[];
  /** A program the Library plays back line by line, with the machine moving on a little map. */
  replay?: { code: string; machine: string };
  /** Depth forms shown under "More" once the core has been used successfully (flag). */
  more?: {
    unlockFlag: string;
    title: string;
    body: string[];
    examples: Array<{ label: string; code: string }>;
  };
}

export const LIBRARY: LibraryEntry[] = [
  {
    id: 'guide-power',
    title: 'Power: Generator vs Solar Array',
    category: 'guide',
    source: 'Starting the Generator',
    summary:
      'The Generator is your main 60 kW plant (only 1 exists). Build Solar Arrays (+25 kW each) to expand power.',
    body: [
      'Every building — including Shelters, Pumps, Farms, and Workshops — draws power from the grid.',
      'The heavy Generator produces 60 kW, but you cannot build a second one. When demand gets close to 60 kW, build Solar Arrays (+25 kW each) to keep everything running.',
      'If demand exceeds supply, non-Hub buildings lose power and stop producing!',
    ],
    examples: [],
  },
  {
    id: 'guide-food',
    title: 'Food, water & morale',
    category: 'guide',
    source: 'Your first Hydro Farm',
    summary: 'Hydro Farms grow Food, but they depend on a powered Water Pump. Hungry settlers slow down!',
    body: [
      'Each settler eats Food regularly. If Food runs out, settlers become hungry, lose morale, and move & build almost half as fast (55% speed).',
      'A Hydro Farm needs Power, a worker, AND a powered Water Pump to grow Food.',
      'You can also haul emergency Food from the supply cache using Cart-1 while building your Farm.',
    ],
    examples: [
      {
        label: 'Haul emergency Food',
        code: 'repeat 3 times:\n    go to supply cache\n    pick up food\n    go to hub\n    drop all',
      },
    ],
  },
  {
    id: 'dependency',
    title: 'Dependency (Systems relying on systems)',
    category: 'concept',
    source: 'Connecting Water Pump → Hydro Farm',
    summary: 'A dependency means System B cannot work unless System A is running first.',
    body: [
      'In Home Valley: Generator (Power) → Water Pump (Water) → Hydro Farm (Food). If Power or Water stops, Food production stops too!',
      'In programming, code works the same way: a function or program depends on data, variables, or other systems being ready first.',
      'When something stops working, always trace its dependencies back to the root cause.',
    ],
    examples: [],
  },
  {
    id: 'guide-homes',
    title: 'Homes and mood',
    category: 'guide',
    source: 'Your first Shelter',
    summary: 'A Shelter is home to 3. New people only come when there is a free bed.',
    body: [
      'Settlers with a home, food and work are happy. Happy settlers work faster.',
      'Newcomers arrive when there is room and the camp is doing well.',
    ],
    examples: [],
  },
  {
    id: 'sequence',
    title: 'Sequence',
    category: 'concept',
    source: 'The runaway hauler',
    summary: 'A program is a list of commands. They run one at a time, top to bottom.',
    body: [
      'A machine reads its program from the first line to the last. Each line finishes before the next one starts.',
      'Order matters: "pick up" before "go to" means the machine tries to pick up where it already is.',
      'When the last line is done, the program ends and the machine waits.',
    ],
    examples: [
      {
        label: 'One delivery',
        code: 'go to scrap pile\npick up materials\ngo to hub\ndrop all',
      },
    ],
    mistakes: [
      'Dropping before travelling: "drop all" puts the cargo down right where the machine stands.',
      'Forgetting to pick up: a machine can only drop what it carries.',
    ],
  },
  {
    id: 'commands',
    title: 'Hauler commands',
    category: 'commands',
    source: "Cart-1's control panel",
    summary: 'What a hauler can do: go to, pick up, drop, wait and say.',
    body: [
      '"go to <place>" drives to a building or pile. Use "scraps" to pick the nearest scrap pile automatically, or "building site" to supply any active construction site.',
      '"pick up materials" (or food) loads as much as the hauler can carry: 4 units. "pick up 1 food" loads one.',
      '"drop all" unloads at a store (the hub or a warehouse) or a construction site.',
      '"wait 3 seconds" pauses the program. "say "Hello"" shows a speech bubble.',
      'English is forgiving: "move to" means "go to", and "the" is optional.',
    ],
    examples: [
      { label: 'Wait', code: 'wait 2 seconds' },
      { label: 'Say', code: 'say "Delivery done!"' },
    ],
  },
  {
    id: 'debugging',
    title: 'Debugging: Step, Rewind and the watch panel',
    category: 'concept',
    source: 'Your first program',
    summary: 'Pause the world, then Step one line at a time or Rewind to see what already happened.',
    body: [
      'Pause freezes the whole valley. Your programs wait with it.',
      'Step runs exactly one line, then pauses again. Use it to watch a program think.',
      'Rewind walks back through the last 200 lines a program ran. A ghost shows where the machine was and what it carried. Nothing in the world changes.',
      'Restart runs the program again from line 1. The world stays as it is.',
      'When a machine is stuck it shows a "?" and the line that failed, with the reason in plain words.',
    ],
    examples: [],
  },
  {
    id: 'infinite-loop',
    title: 'Insight: the loop that never ends',
    category: 'insight',
    source: 'The runaway hauler on the valley road',
    summary: 'A loop with no way out runs forever. Sometimes that is the bug.',
    replay: { code: PROLOGUE_HAULER_CODE, machine: 'Hauler' },
    body: [
      'The hauler repeated the same two moves for three weeks, because its program said "repeat forever".',
      'A loop that never ends is useful for jobs that never end, like a supply line. It is a bug when the job should stop.',
    ],
    examples: [],
  },
  {
    id: 'loops',
    title: 'Loops',
    category: 'concept',
    source: 'Teaching Cart-1',
    summary: '"repeat N times:" runs the indented lines below it again and again.',
    body: [
      'When the same lines appear over and over, say them once inside a loop.',
      'Everything indented under "repeat 4 times:" is the loop body. It runs 4 times, then the program continues after it.',
      'The editor keeps the indent for you. Lines that line up belong to the same block.',
    ],
    examples: [
      {
        label: 'Four trips',
        code: 'repeat 4 times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
      },
    ],
    mistakes: [
      'Forgetting the ":" at the end of the repeat line.',
      'Lines that should repeat but are not indented run only once, after the loop.',
    ],
    more: {
      unlockFlag: 'used_loops',
      title: 'More loops: while and repeat forever',
      body: [
        '"repeat forever:" never stops. Good for a job that never ends; the machine still pauses between actions, so the game never freezes.',
        '"while storage is not full:" checks before every pass and stops as soon as the check is false.',
      ],
      examples: [
        {
          label: 'Until the hub is full',
          code: 'while hub is not full:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
        },
        {
          label: 'Forever',
          code: 'repeat forever:\n    go to scrap pile\n    pick up materials\n    go to warehouse\n    drop all',
        },
      ],
    },
  },
  {
    id: 'storage-full',
    title: 'Insight: storage full',
    category: 'insight',
    source: 'Problem-solving at the Hub',
    summary: 'An edge case: the program is right, but the world ran out of room.',
    body: [
      'A store holds only so much. When it is full, "drop all" fails and the machine stops with a "?".',
      'For now: build a warehouse, move things by hand, or send the hauler somewhere else.',
      'Later you will learn to check first, with "if", before the problem happens.',
    ],
    examples: [],
  },
  {
    id: 'construction',
    title: 'Blueprints: construction',
    category: 'blueprint',
    source: 'Starting the Hub',
    summary: 'Shelters, farms, warehouses, water pumps, solar arrays and the workshop.',
    body: [
      'Open Build, choose a blueprint and place it on flat, clear ground (R rotates).',
      'A construction site needs Materials. Settlers carry only 1 at a time, so programming Cart-1 to "go to <site name>" and "drop all" (4 per trip) lets builders work nonstop!',
      'Right-click a site to help build with your own hands.',
    ],
    examples: [
      {
        label: 'Supply a construction site directly',
        code: 'repeat 3 times:\n    go to scrap pile\n    pick up materials\n    go to building site\n    drop all',
      },
    ],
  },
  {
    id: 'text-code',
    title: 'Code as text',
    category: 'concept',
    source: 'Cart-1, after its first loop',
    summary: 'Cards and text are the same program. Text is faster once you know the words.',
    body: [
      'Every card is one line of code. A Repeat block is a line ending in ":" with the steps indented under it.',
      'The editor checks each line as you type and underlines mistakes. Hover one for a fix.',
      'Click a building or pile in the world to type its name.',
    ],
    examples: [
      {
        label: 'East scrap run',
        code: 'repeat 4 times:\n    go to east scrap pile\n    pick up materials\n    go to hub\n    drop all',
      },
    ],
  },
  {
    id: 'variables',
    title: 'Variables',
    category: 'concept',
    source: 'Writing real code for Cart-1',
    summary: 'A variable is a named box that holds a value, like a number, so you can reuse it.',
    body: [
      'Write "set trips to 3" to store the number 3 under the name "trips".',
      'Then write "repeat trips times:" — if you change "trips" in one place, the whole program updates.',
      'You can also update a variable with math: "set trips to trips + 1".',
    ],
    examples: [
      {
        label: 'Use a variable for trips',
        code: 'set trips to 3\nrepeat trips times:\n    go to east scrap pile\n    pick up materials\n    go to hub\n    drop all',
      },
    ],
    mistakes: ['Using a variable name before setting it first with "set <name> to <value>".'],
  },
  {
    id: 'conditionals',
    title: 'Conditions (if / else)',
    category: 'concept',
    source: 'Smart hauling with Cart-1',
    summary: '"if" lets a machine check the world and make a decision before acting.',
    body: [
      'Write "if hub is full:" followed by indented lines that only run when the check is true.',
      'You can add "else:" underneath for what to do when the check is false.',
      'Checks you can use: "hub is full", "hub is empty", "cargo is empty", or comparisons like "trips > 2".',
    ],
    examples: [
      {
        label: 'Wait when hub is full',
        code: 'repeat 3 times:\n    if hub is full:\n        wait 2 seconds\n    else:\n        go to scrap pile\n        pick up materials\n        go to hub\n        drop all',
      },
    ],
    mistakes: [
      'Forgetting the ":" at the end of the "if" or "else" line.',
      'Forgetting to indent the lines inside the "if" block.',
    ],
  },
  {
    id: 'building-code',
    title: 'Programming Buildings (Input → Output)',
    category: 'concept',
    source: 'Programming the Workshop',
    summary:
      'Functional buildings take Inputs, run a job, and route Outputs — and you can control them with code.',
    body: [
      'Click any operational Workshop, Hydro Farm, or Water Pump and press "Program" to write REBOOT Script for it.',
      'Use "if materials > 10:" to protect your stockpile, "craft repair kit" / "grow food" to produce, and "route output to warehouse" to choose where output goes.',
      'A building is the real-world version of a Function: Inputs go in, Process runs, Output comes out!',
    ],
    examples: [
      {
        label: 'Safe Workshop crafting',
        code: 'if materials > 10:\n    craft repair kit\n    route output to warehouse',
      },
    ],
  },
  {
    id: 'functions',
    title: 'Functions (Define & Call)',
    category: 'concept',
    source: 'Chapter 5 · Reusable Machines',
    summary: 'A function groups repeated steps under one name so you define it once and call it anywhere.',
    body: [
      'Defining a function ("function bring_scrap():") saves a recipe — it does not run until you call it.',
      'Calling a function ("bring_scrap()") runs every indented line inside that function, then returns to the line after the call.',
    ],
    examples: [
      {
        label: 'Define and call twice',
        code: 'function bring_scrap():\n    go to scrap pile\n    pick up materials\n    go to warehouse\n    drop all\n\nbring_scrap()\nbring_scrap()',
      },
    ],
  },
  {
    id: 'parameters',
    title: 'Parameters (Function Inputs)',
    category: 'concept',
    source: 'Chapter 5 · Flexible Haul Routes',
    summary:
      'Parameters inside (source, dest) let one function work with different inputs each time you call it.',
    body: [
      'Instead of writing separate functions for every pile and store, add parameter names inside parentheses: "function haul(source, dest):".',
      'Each time you call haul("east scrap pile", "hub"), those values plug straight into source and dest.',
    ],
    examples: [
      {
        label: 'One function, two routes',
        code: 'function haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\n\nhaul("scrap pile", "warehouse")\nhaul("east scrap pile", "hub")',
      },
    ],
  },
  {
    id: 'return-values',
    title: 'Return Values (Function Outputs)',
    category: 'concept',
    source: 'Chapter 5 · Smart Store Picker',
    summary:
      '"return" hands an Output value back to the caller so you can store it in a variable or pass it to another function.',
    body: [
      'When a function runs "return \\"warehouse\\"", it stops immediately and hands "warehouse" back.',
      'You can save that output: "set target to pick_store()" and then call "haul(\\"scrap pile\\", target)".',
    ],
    examples: [
      {
        label: 'Pick store & haul',
        code: 'function pick_store():\n    if hub is full:\n        return "warehouse"\n    else:\n        return "hub"\n\nset target to pick_store()\nhaul("scrap pile", target)',
      },
    ],
  },
  {
    id: 'lists',
    title: 'Lists & "for each" Loops',
    category: 'concept',
    source: 'Chapter 6 · Supply Network',
    summary: 'A List holds multiple values inside [...], and "for each" visits every item automatically.',
    body: [
      'Write set piles to ["scrap pile", "east scrap pile", "north scrap pile"] to store a list of places.',
      'Then write "for each pile in piles:" — the indented block runs once for every place in the list!',
    ],
    examples: [
      {
        label: 'Visit every scrap pile',
        code: 'set piles to ["scrap pile", "east scrap pile"]\nfor each pile in piles:\n    go to pile\n    pick up materials\n    go to warehouse\n    drop all',
      },
    ],
  },
  {
    id: 'errors',
    title: 'Error Handling (try / on error)',
    category: 'concept',
    source: 'Chapter 7 · Never Stop',
    summary:
      'Wrap risky steps in "try:" and give a backup plan under "on error:" so machines recover automatically.',
    body: [
      'If a scrap pile empties or the Hub fills up, a normal program stops with an error.',
      'Inside a "try:" block, any failure jumps straight to "on error:" instead of stopping the machine!',
    ],
    examples: [
      {
        label: 'Fallback to Warehouse',
        code: 'try:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all\non error:\n    go to warehouse\n    drop all',
      },
    ],
  },
  {
    id: 'messages',
    title: 'Events & Messages (Comm Tower)',
    category: 'concept',
    source: 'Free Play · Connected Valley',
    summary:
      'With a powered Comm Tower, machines broadcast messages ("send") and react to them ("when message").',
    body: [
      'Use send "need food" to broadcast a radio signal across the valley.',
      'Any other machine with a matching when message "need food": block automatically wakes up and runs its handler!',
    ],
    examples: [
      {
        label: 'Broadcast & listen',
        code: 'if food < 10:\n    send "need food"\n\nwhen message "need food":\n    go to supply cache\n    pick up food\n    go to hub\n    drop all',
      },
    ],
  },
  {
    id: 'encoding',
    title: 'Encoding (letters as numbers)',
    category: 'concept',
    source: 'Chapter 8 · Radio Tower',
    summary: 'Computers store every letter as a number. A=1, B=2 … Z=26. A cipher shifts those numbers.',
    body: [
      'Letter code: A=1 B=2 C=3 D=4 E=5 F=6 G=7 H=8 I=9 J=10 K=11 L=12 M=13 N=14 O=15 P=16 Q=17 R=18 S=19 T=20 U=21 V=22 W=23 X=24 Y=25 Z=26.',
      'Decoding means going back: 8 · 9 → H · I → "HI".',
      'A shift cipher moves every letter by the same amount. Shifted by 1, "HI" becomes "IJ". Move each letter back by 1 to read it.',
      'Real computers do the same with bigger tables (ASCII, Unicode): "A" is stored as 65.',
    ],
    examples: [],
  },
  {
    id: 'delegation',
    title: 'Delegation (orders for Nadia)',
    category: 'concept',
    source: 'Chapter 9 · Outer Valley',
    summary:
      'Give a person an order and keep going. Their answer comes back later, in "when nadia returns:".',
    body: [
      'nadia.explore("rail yard") sends Nadia off. Your code does not wait: the next line runs right away.',
      'That is why "say nadia.found" right after says "nothing": she is still walking.',
      'Code under "when nadia returns:" runs each time she is back, so nadia.found has her answer there.',
      'nadia.bring("scrap") tells her what to carry home from her next trip.',
    ],
    examples: [
      {
        label: 'Send, then hear the report',
        code: 'nadia.bring("scrap")\nnadia.explore("rail yard")\n\nwhen nadia returns:\n    say nadia.found',
      },
    ],
  },
  {
    id: 'group-programs',
    title: 'Group programs',
    category: 'concept',
    source: 'Teo, after Cart-2 was repaired',
    summary: 'One program can run on several machines at once.',
    body: [
      'In the code editor, choose "All haulers" to share the program. Each machine runs its own copy with its own variables.',
      'New haulers you repair join the group automatically when you choose it again.',
    ],
    examples: [],
  },
];

/** One Camp page per building, written from the same text the Building Card shows. */
function campPage(t: BuildingType): LibraryEntry {
  const d = BUILDING_DEFS[t];
  const power =
    d.powerKw < 0 ? `Makes ${-d.powerKw} kW` : d.powerKw > 0 ? `Uses ${d.powerKw} kW` : 'No power needed';
  const body = [
    `Needs: ${d.io.inputs}.`,
    `Makes: ${d.io.outputs}.`,
    `If it stops: ${BUILDING_IF_STOPPED[t]}`,
    d.cost > 0 ? `Costs ${d.cost} Materials to build. ${power}.` : `${power}.`,
  ];
  if (d.dependsOn) body.push(`Depends on: a powered ${BUILDING_DEFS[d.dependsOn].label}.`);
  if (d.jobs > 0)
    body.push(`Jobs: ${d.jobs}. Click a settler and set their Job, or press “Add a worker” on the building.`);
  const examples: LibraryEntry['examples'] = [];
  if (d.storage > 0)
    examples.push({
      label: `Haul to the ${d.scriptName}`,
      code: `go to scrap pile
pick up materials
go to ${d.scriptName}
drop all`,
    });
  if (d.programmable && t !== 'water')
    examples.push({
      label: 'Building code: send output to the warehouse',
      code: 'route output to warehouse',
    });
  return {
    id: campPageId(t),
    title: d.label,
    category: 'guide',
    source: 'Camp',
    summary: BUILDING_DOES[t],
    when: BUILDING_WHEN[t],
    body,
    examples,
  };
}

const CAMP_PAGES = (Object.keys(BUILDING_DEFS) as BuildingType[]).map(campPage);

export function libraryEntry(id: string): LibraryEntry | undefined {
  return LIBRARY.find((e) => e.id === id) ?? CAMP_PAGES.find((e) => e.id === id);
}

/** Every page, Camp pages first. */
export function allPages(): LibraryEntry[] {
  return [...CAMP_PAGES, ...LIBRARY];
}

/** Is this page readable yet? Camp pages open once that building exists or can be built. */
export function pageOpen(world: GameWorld, id: string): boolean {
  const t = campPageType(id);
  if (!t) return world.library.has(id);
  const d = BUILDING_DEFS[t];
  return (
    world.buildings.some((b) => b.type === t) ||
    (d.buildable && (!d.requires || world.flags.has(d.requires) || world.library.has(d.requires)))
  );
}
