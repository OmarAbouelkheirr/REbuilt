import type { GameWorld } from '../sim/world';
import { blocksCanShow } from './blockProgram';

import type { Mode, Task } from '../learningPath';
export type { Mode, Task } from '../learningPath';

export const goals: Record<string, string> = {
  order: 'Put the four steps in delivery order. Where should Cart-1 go first?',
  loop: 'One trip carries 4. How many trips deliver 16?',
  variables: 'Start a counter before the loop. Add one after each drop and say the count.',
  conditions: 'Check the Hub before dropping. What should happen when it is full?',
  water: 'Send Cart-1 from scraps to the building site to build the Water Pump.',
  farm: 'Supply the Hydro Farm building site so settlers can grow food.',
  warehouse: 'Deliver materials to the Warehouse building site for extra storage.',
  shelter: 'Haul materials to the Shelter building site to add beds for newcomers.',
  solar: 'Supply the Solar Array building site to expand camp power.',
  workshop: 'Deliver materials to the Workshop building site so we can craft Repair Kits.',
  'func-define': 'Give the haul trip a name. Put its steps in a function, then call it to run the trip.',
  'func-params': 'Make one function that hauls from ANY pile to ANY place. Give it two inputs.',
  'func-return': 'Let a helper function choose where to deliver, then pass its answer into haul().',
  'use-lists': 'Put two scrap piles in a list, like a shopping list of places. Use one loop to visit both.',
  'grow-list': 'Add "north scrap pile" to the same list. Keep the loop as it is.',
  'list-sites': 'Put two building sites in a list. Use one loop to deliver materials to both.',
  'catch-error':
    'Include empty "roadside scrap" and wrap the haul in try / on error so Cart-1 skips it and still delivers.',
};
export const tips: Record<string, string> = {
  order: 'Pick up at the scrap pile, then travel to the Hub before dropping.',
  loop: 'Repeat the whole trip, including the return to the Hub.',
  variables: 'Initialise trips once, outside Repeat. Replace the fixed message with the variable.',
  conditions: 'Put Stop under the full check and Drop under Else.',
  water: 'Go to scraps, pick up materials, go to building site, and drop all. Repeat it to finish faster.',
  farm: 'Use a repeat loop from scraps to building site so Cart-1 finishes the Hydro Farm.',
  warehouse: 'Repeat the scraps-to-building-site route so Cart-1 brings all 24 materials.',
  shelter: 'Send Cart-1 from scraps to building site in a loop to supply the Shelter.',
  solar: 'Loop scraps → pick up materials → building site → drop all for the Solar Array.',
  workshop: 'Repeat the scraps-to-building-site route to finish the Workshop.',
  'func-define':
    'Define bring_scrap() with the four haul steps inside, then call bring_scrap() under When Run.',
  'func-params': 'Inside the function, go to source and go to dest. Call it once for each scrap pile.',
  'func-return':
    'pick_dest() returns "warehouse" when the Hub is full, else "hub". Set dest to its answer and haul to dest.',
  'use-lists':
    'Make a piles list with scrap pile and east scrap pile. Loop for each pile in piles and haul from pile.',
  'grow-list': 'Only edit the list so it includes north scrap pile. Do not add a second loop.',
  'list-sites': 'Place two buildings first, then list their site names and loop for each site in sites.',
  'catch-error':
    'Put risky haul steps under try: and a backup step under on error: so Cart-1 recovers from empty roadside scrap.',
};
export const instructions = {
  Cards: 'Move cards with the arrows.',
  Blocks: 'Drag from the left tray. Snap blocks together under When Run.',
  Guided: 'Complete the program using the highlighted choices.',
  Code: 'Edit the script directly. Run or step through it.',
};

const technicalGoals: Record<string, string> = {
  order: 'Sequence the route so Cart-1 delivers materials to the Hub.',
  loop: 'Deliver 16 materials using a counted loop. Capacity is 4 per trip.',
  variables: 'Initialise a trip counter, increment it on delivery and report its value.',
  conditions: 'Guard the drop operation against a full Hub.',
  water: 'Route Cart-1 from scraps to building site in a loop to construct the Water Pump.',
  farm: 'Automate material delivery from scraps to building site for the Hydro Farm.',
  warehouse: 'Supply the Warehouse construction site with repeated hauls from scraps.',
  shelter: 'Automate construction deliveries to the Shelter building site.',
  solar: 'Route materials from scraps to building site to complete the Solar Array.',
  workshop: 'Deliver construction materials to the Workshop building site via a haul loop.',
  'func-define': 'Extract the haul route into a named function and invoke it.',
  'func-params': 'Parameterise the haul function with (source, dest) and call it for both scrap piles.',
  'func-return': 'Add a pick_dest() helper that returns the destination, and pass its result into haul().',
  'use-lists': 'Store two scrap piles in a list and iterate over them with a for each loop.',
  'grow-list': 'Add "north scrap pile" to the existing list without duplicating the loop.',
  'list-sites': 'Store two construction site names in a list and supply both in one for each loop.',
  'catch-error':
    'Wrap the haul in try: / on error: and include empty "roadside scrap" so Cart-1 catches the failure and still delivers.',
};
export function lessonGoal(task: Task, mode: Mode) {
  if (mode === 'Blocks') {
    if (task === 'variables')
      return 'Set trips above Repeat. Change trips after drop all, then choose trips in the say block.';
    if (task === 'conditions') return 'Put stop inside if Hub is full and drop all inside else.';
    if (task === 'func-define')
      return 'Use "Turn route into a function", or drag a define block and put the trip inside. Then call it with a do block.';
    if (task === 'func-params')
      return 'Type source, dest in the define block. Drive to (source) and (dest) inside it, then do it for each pile.';
    if (task === 'func-return')
      return 'Make pick_dest return a place. Set dest to its answer, then haul to dest.';
    if (task === 'use-lists')
      return 'Use "Loop over a list of piles", or snap a list block above "for each". Then use pile inside the loop.';
    if (task === 'grow-list')
      return 'Click the list block and add , north scrap pile at the end. Leave the loop alone.';
    if (task === 'list-sites')
      return 'Make a list named sites with your two building site names. Loop for each site in sites.';
    if (task === 'catch-error')
      return 'Use "Wrap in try / on error", snap a backup block into "on error", and include roadside scrap so Cart-1 skips it and delivers.';
    if (task === 'loop')
      return 'Wrap the route in Repeat. Each trip brings 4 materials. How many trips bring 16?';
  }
  return (mode === 'Code' ? technicalGoals[task] : goals[task]) ?? goals.water;
}

export function lessonTip(task: Task): string {
  return tips[task] ?? tips.water;
}

// Only describe the visible pilot terminal to HUB. Never persist this across worlds.
export const visibleEditor = new WeakMap<GameWorld, { machine: string; task: Task; mode: Mode }>();

/** Scripts the Blocks and Guided editors can show and write back unchanged. */
export function canStructure(source: string) {
  return blocksCanShow(source);
}
/** Guided step: name the whole route as bring_scrap() and call it once. */
export function routeToFunction(source: string) {
  const body = source
    .trimEnd()
    .split('\n')
    .map((l) => (l.trim() ? '    ' + l : l))
    .join('\n');
  return 'function bring_scrap():\n' + body + '\n\nbring_scrap()';
}
/** Guided step: the first function becomes haul(source, dest); its calls name a pile and a store. */
export function addInputs(source: string) {
  const header = source.match(/^function (\w+)\(\):$/m);
  if (!header) return source;
  const name = header[1];
  return source
    .replace(header[0], 'function haul(source, dest):')
    .split('\n')
    .map((l) => (l.trim() === name + '()' ? l.replace(name + '()', 'haul("scrap pile", "warehouse")') : l))
    .join('\n');
}
/** Guided step: add a helper that answers with a store; the player decides where to use it. */
export function addPickDest(source: string) {
  const helper = [
    'function pick_dest():',
    '    if hub is full:',
    '        return "warehouse"',
    '    else:',
    '        return "hub"',
  ].join('\n');
  return helper + '\n\n' + source.trimEnd();
}
function splitFunctions(source: string): [string, string] {
  const rows = source.trimEnd().split('\n');
  let i = 0;
  while (i < rows.length) {
    const t = rows[i].trim();
    if (!t) {
      i++;
      continue;
    }
    if (/^function [A-Za-z_]\w*\([^)]*\):$/.test(t)) {
      i++;
      while (i < rows.length && (!rows[i].trim() || rows[i].startsWith('    '))) i++;
      continue;
    }
    break;
  }
  return [rows.slice(0, i).join('\n').trimEnd(), rows.slice(i).join('\n').trim()];
}
/** Guided step: insert a list variable above the main steps. */
export function addList(source: string, name: string, items: string[]) {
  const [defs, main] = splitFunctions(source);
  const line = 'set ' + name + ' to [' + items.map((x) => '"' + x + '"').join(', ') + ']';
  const body = main ? line + '\n' + main : line;
  return defs ? defs + '\n\n' + body : body;
}
/** Guided step: wrap the main steps (after any list setup) in "for each <item> in <list>:". */
export function wrapInForEach(source: string, item: string, listName: string) {
  const [defs, main] = splitFunctions(source);
  const rows = main ? main.split('\n') : [];
  const head: string[] = [];
  let i = 0;
  while (i < rows.length && /^set [A-Za-z_]\w* to \[/.test(rows[i].trim())) head.push(rows[i++]);
  const body = rows.slice(i).map((l) => (l.trim() ? '    ' + l : l));
  const loop = ['for each ' + item + ' in ' + listName + ':', ...body].join('\n');
  const nextMain = [...head, loop].join('\n');
  return defs ? defs + '\n\n' + nextMain : nextMain;
}
/** Guided step: append one place to the first list in the script. */
export function addToList(source: string, place: string) {
  const m = source.match(/^set ([A-Za-z_]\w*) to \[(.*)\]$/m);
  if (!m) return addList(source, 'piles', ['scrap pile', 'east scrap pile', place]);
  const inner = m[2].trim();
  const next = 'set ' + m[1] + ' to [' + (inner ? inner + ', ' : '') + '"' + place + '"]';
  return source.replace(m[0], next);
}
/** Guided step: wrap the for-each body (or main steps after list setup) in "try: / on error:". */
export function wrapInTry(
  source: string,
  recovery: 'wait 2 seconds' | 'say "Skipping empty pile"' = 'say "Skipping empty pile"',
) {
  const rows = source.trimEnd().split('\n');
  const eachIdx = rows.findIndex((l) => /^for each [A-Za-z_]\w* in [A-Za-z_]\w*:$/.test(l.trim()));
  if (eachIdx >= 0) {
    const baseIndent = rows[eachIdx].slice(0, rows[eachIdx].search(/\S/));
    const bodyIndent = baseIndent + '    ';
    let end = eachIdx + 1;
    while (end < rows.length && (!rows[end].trim() || rows[end].startsWith(bodyIndent))) end++;
    while (end > eachIdx + 1 && !rows[end - 1].trim()) end--;
    const body = rows.slice(eachIdx + 1, end).map((l) => (l.trim() ? '    ' + l : l));
    const wrapped = [bodyIndent + 'try:', ...body, bodyIndent + 'on error:', bodyIndent + '    ' + recovery];
    return [...rows.slice(0, eachIdx + 1), ...wrapped, ...rows.slice(end)].join('\n');
  }
  const [defs, main] = splitFunctions(source);
  const mainRows = main ? main.split('\n') : [];
  const head: string[] = [];
  let i = 0;
  while (i < mainRows.length && /^set [A-Za-z_]\w* to \[/.test(mainRows[i].trim())) head.push(mainRows[i++]);
  const body = mainRows.slice(i).map((l) => (l.trim() ? '    ' + l : l));
  const block = ['try:', ...body, 'on error:', '    ' + recovery].join('\n');
  const nextMain = [...head, block].join('\n');
  return defs ? defs + '\n\n' + nextMain : nextMain;
}
export function repeatRoute(source: string, count: number) {
  return (
    'repeat ' +
    count +
    ' times:\n' +
    source
      .split('\n')
      .map((l) => '    ' + l)
      .join('\n')
  );
}
export function guardDrop(indent: string, action: 'stop' | 'wait 2 seconds' = 'stop') {
  return ['if hub is full:', '    ' + action, 'else:', '    drop all'].map((s) => indent + s).join('\n');
}
export function swapSteps(source: string, a: number, b: number) {
  const rows = source.split('\n');
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    !rows[a]?.trim() ||
    !rows[b]?.trim() ||
    [rows[a], rows[b]].some((l) => l.endsWith(':') || l.trimStart().startsWith('#')) ||
    rows[a].search(/\S/) !== rows[b].search(/\S/)
  )
    return source;
  [rows[a], rows[b]] = [rows[b], rows[a]];
  return rows.join('\n');
}
