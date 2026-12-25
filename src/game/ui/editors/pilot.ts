import { t } from '../../i18n';
import type { GameWorld } from '../../sim/world';
import { blocksCanShow } from './blockProgram';

import type { Mode, Task } from '../../learningPath';
export type { Mode, Task } from '../../learningPath';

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
  'request-pump-site': 'Deliver materials from a scrap pile to the Water Pump building site.',
  'request-two-carts': 'Share one haul function and call it twice so both carts reuse the same steps.',
  'request-site-list': 'Put the waiting building sites in a list and supply them with for each.',
  'request-warehouse-full': 'Wrap the warehouse drop in try / on error and fall back to the Hub.',
  'log-machine': 'Add a say message so Cart-1 reports what it is doing in the Logs.',
  'free-play': 'Program your carts however you like across the whole valley.',
};
export const tips: Record<string, string> = {
  order: 'Pick up at the scrap pile, then travel to the Hub before dropping.',
  loop: 'Repeat the whole trip, including the return to the Hub.',
  variables: 'Initialise trips once, outside Repeat. Replace the fixed message with the variable.',
  conditions: 'Look at the drop step. What does Cart-1 need to know just before it?',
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
  'request-pump-site': 'Go to scrap pile, pick up materials, go to building site, then drop all.',
  'request-two-carts': 'Define a function for the haul steps, then call it twice (with parameters for coders).',
  'request-site-list': 'Create a list with the site names and loop for each site in the list.',
  'request-warehouse-full': 'Inside on error:, send the cart to hub and drop all.',
  'log-machine': 'Use say "..." inside your cart program, run it, and check the Logs (K).',
  'free-play': 'Combine loops, functions, lists, and try / on error to automate the camp.',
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
export function lessonInstruction(mode: Mode): string {
  return t(`pilot.inst.${mode}`, undefined, instructions[mode]);
}

export function modeLabel(mode: Mode): string {
  return t(`pilot.mode.${mode}`, undefined, mode);
}

export function lessonGoal(task: Task, mode: Mode) {
  if (mode === 'Blocks') {
    if (task === 'variables')
      return t(
        'pilot.blockGoal.variables',
        undefined,
        'Set trips above Repeat. Change trips after drop all, then choose trips in the say block.',
      );
    if (task === 'conditions')
      return t(
        'pilot.blockGoal.conditions',
        undefined,
        'The Hub can fill up. Make Cart-1 check it first and drop only when there is room.',
      );
    if (task === 'func-define')
      return t(
        'pilot.blockGoal.func-define',
        undefined,
        'Add a function block (or drag define). Move the trip inside it, then snap the do block under When Run.',
      );
    if (task === 'func-params')
      return t(
        'pilot.blockGoal.func-params',
        undefined,
        'Type source, dest in the define block. Drive to (source) and (dest) inside it, then do it for each pile.',
      );
    if (task === 'func-return')
      return t(
        'pilot.blockGoal.func-return',
        undefined,
        'Make pick_dest return a place. Set dest to its answer, then haul to dest.',
      );
    if (task === 'use-lists')
      return t(
        'pilot.blockGoal.use-lists',
        undefined,
        'Use "Loop over a list of piles", or snap a list block above "for each". Then click scrap pile in drive to and choose (pile).',
      );
    if (task === 'grow-list')
      return t(
        'pilot.blockGoal.grow-list',
        undefined,
        'Click the list block and add , north scrap pile at the end. Leave the loop alone.',
      );
    if (task === 'list-sites')
      return t(
        'pilot.blockGoal.list-sites',
        undefined,
        'Make a list named sites with your two building site names. Loop for each site in sites.',
      );
    if (task === 'catch-error')
      return t(
        'pilot.blockGoal.catch-error',
        undefined,
        'Use "Wrap in try / on error", then snap a backup step (like say) into "on error".',
      );
    if (task === 'loop')
      return t(
        'pilot.blockGoal.loop',
        undefined,
        'Wrap the route in Repeat. Each trip brings 4 materials. How many trips bring 16?',
      );
  }
  if (mode === 'Code' && technicalGoals[task]) {
    return t(`pilot.techGoal.${task}`, undefined, technicalGoals[task]);
  }
  const key = goals[task] ? task : 'water';
  return t(`pilot.goal.${key}`, undefined, goals[key]);
}

export function lessonTip(task: Task): string {
  const key = tips[task] ? task : 'water';
  return t(`pilot.tip.${key}`, undefined, tips[key]);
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
  const m = source.match(/^set ([A-Za-z_\u0621-\u064A][A-Za-z0-9_\u0621-\u064A\p{Mn}]*) to \[(.*)\]$/mu);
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
  const eachIdx = rows.findIndex((l) => /^for each [A-Za-z_\u0621-\u064A][A-Za-z0-9_\u0621-\u064A\p{Mn}]* in [A-Za-z_\u0621-\u064A][A-Za-z0-9_\u0621-\u064A\p{Mn}]*:$/u.test(l.trim()));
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
  while (i < mainRows.length && /^set [A-Za-z_\u0621-\u064A][A-Za-z0-9_\u0621-\u064A\p{Mn}]* to \[/u.test(mainRows[i].trim())) head.push(mainRows[i++]);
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

export type GuidedHelperId =
  | 'func-define'
  | 'func-params'
  | 'func-return'
  | 'piles-list'
  | 'piles-loop'
  | 'grow-list'
  | 'sites-list'
  | 'sites-loop'
  | 'try-error';

export interface GuidedOption {
  id: string;
  label: string;
  correct: boolean;
  /** Short explanation shown when a wrong option is picked. */
  reason?: string;
}

export interface GuidedChoice {
  id: GuidedHelperId;
  buttonLabel: string;
  prompt: string;
  options: GuidedOption[];
}

/**
 * Pure definition for each Guided helper's learner choice (Phase 3 Part 2).
 * Every helper mixes 1-2 wrong options with the right choice so no lesson is solved in one blind click.
 * For `sites-list`, `sites` must come from `constructionSites(world)`.
 */
export function guidedChoice(id: GuidedHelperId, sites: string[] = []): GuidedChoice {
  switch (id) {
    case 'func-define':
      return {
        id,
        buttonLabel: t('pilot.choice.func-define.btn', undefined, '+ Turn route into a function'),
        prompt: t(
          'pilot.choice.func-define.prompt',
          undefined,
          'Which lines belong inside function bring_scrap()?',
        ),
        options: [
          {
            id: 'half',
            label: t(
              'pilot.choice.func-define.opt.half',
              undefined,
              'Only the first 2 steps (go to scrap pile, pick up)',
            ),
            correct: false,
            reason: t(
              'pilot.choice.func-define.reason.half',
              undefined,
              'Without driving back and dropping off, calling the function leaves Cart-1 holding scrap.',
            ),
          },
          {
            id: 'route',
            label: t(
              'pilot.choice.func-define.opt.route',
              undefined,
              'All 4 route steps (go, pick up, go, drop)',
            ),
            correct: true,
          },
          {
            id: 'say-only',
            label: t('pilot.choice.func-define.opt.say-only', undefined, 'Only "say trips"'),
            correct: false,
            reason: t(
              'pilot.choice.func-define.reason.say-only',
              undefined,
              'A function should wrap the hauling steps you want to reuse, not just a message.',
            ),
          },
        ],
      };
    case 'func-params':
      return {
        id,
        buttonLabel: t('pilot.choice.func-params.btn', undefined, '+ Give the function inputs'),
        prompt: t(
          'pilot.choice.func-params.prompt',
          undefined,
          'Which words change between trips and should become inputs (source, dest)?',
        ),
        options: [
          {
            id: 'actions',
            label: t(
              'pilot.choice.func-params.opt.actions',
              undefined,
              'The action words ("pick up" and "drop")',
            ),
            correct: false,
            reason: t(
              'pilot.choice.func-params.reason.actions',
              undefined,
              'Every trip picks up and drops — only the place names change from call to call.',
            ),
          },
          {
            id: 'copy',
            label: t(
              'pilot.choice.func-params.opt.copy',
              undefined,
              'Nothing — duplicate the function instead',
            ),
            correct: false,
            reason: t(
              'pilot.choice.func-params.reason.copy',
              undefined,
              'Parameters let one function serve any pile and destination without copying code.',
            ),
          },
          {
            id: 'places',
            label: t(
              'pilot.choice.func-params.opt.places',
              undefined,
              'The place names (scrap pile and warehouse)',
            ),
            correct: true,
          },
        ],
      };
    case 'func-return':
      return {
        id,
        buttonLabel: t('pilot.choice.func-return.btn', undefined, '+ Add pick_dest()'),
        prompt: t(
          'pilot.choice.func-return.prompt',
          undefined,
          'What should pick_dest() give back to the caller?',
        ),
        options: [
          {
            id: 'return-store',
            label: t(
              'pilot.choice.func-return.opt.return-store',
              undefined,
              'return "warehouse" if Hub is full, else return "hub"',
            ),
            correct: true,
          },
          {
            id: 'say-store',
            label: t('pilot.choice.func-return.opt.say-store', undefined, 'say "warehouse" without return'),
            correct: false,
            reason: t(
              'pilot.choice.func-return.reason.say-store',
              undefined,
              'say only prints a message; return sends the place name back so set dest can use it.',
            ),
          },
          {
            id: 'return-pile',
            label: t('pilot.choice.func-return.opt.return-pile', undefined, 'Always return "scrap pile"'),
            correct: false,
            reason: t(
              'pilot.choice.func-return.reason.return-pile',
              undefined,
              'pick_dest() chooses where to deliver cargo, not where to collect scrap.',
            ),
          },
        ],
      };
    case 'piles-list':
      return {
        id,
        buttonLabel: t('pilot.choice.piles-list.btn', undefined, '+ Add piles list'),
        prompt: t('pilot.choice.piles-list.prompt', undefined, 'Which places belong in the piles list?'),
        options: [
          {
            id: 'stores',
            label: '["hub", "warehouse"]',
            correct: false,
            reason: t(
              'pilot.choice.piles-list.reason.stores',
              undefined,
              'Hub and warehouse are drop-off stores, not scrap piles to collect from.',
            ),
          },
          {
            id: 'piles',
            label: '["scrap pile", "east scrap pile"]',
            correct: true,
          },
          {
            id: 'mixed-hub',
            label: '["scrap pile", "hub"]',
            correct: false,
            reason: t(
              'pilot.choice.piles-list.reason.mixed-hub',
              undefined,
              'Hub is where you drop materials — putting "hub" in piles tries to mine scrap there.',
            ),
          },
        ],
      };
    case 'piles-loop':
      return {
        id,
        buttonLabel: t('pilot.choice.piles-loop.btn', undefined, '+ Add for each loop'),
        prompt: t('pilot.choice.piles-loop.prompt', undefined, 'How should the for each loop visit the list?'),
        options: [
          {
            id: 'single',
            label: 'for each pile in "scrap pile":',
            correct: false,
            reason: t(
              'pilot.choice.piles-loop.reason.single',
              undefined,
              'for each loops over a list variable like piles, not a single place name.',
            ),
          },
          {
            id: 'each-pile',
            label: t(
              'pilot.choice.piles-loop.opt.each-pile',
              undefined,
              'for each pile in piles: (around the haul steps)',
            ),
            correct: true,
          },
          {
            id: 'each-hub',
            label: 'for each hub in piles:',
            correct: false,
            reason: t(
              'pilot.choice.piles-loop.reason.each-hub',
              undefined,
              'Each item in piles is a scrap pile, not the hub.',
            ),
          },
        ],
      };
    case 'grow-list':
      return {
        id,
        buttonLabel: t('pilot.choice.grow-list.btn', undefined, '+ Add "north scrap pile" to list'),
        prompt: t('pilot.choice.grow-list.prompt', undefined, 'How should you include "north scrap pile"?'),
        options: [
          {
            id: 'add-hub',
            label: t('pilot.choice.grow-list.opt.add-hub', undefined, 'Add "hub" to the piles list'),
            correct: false,
            reason: t(
              'pilot.choice.grow-list.reason.add-hub',
              undefined,
              'Hub is a storage building, not the new north scrap pile.',
            ),
          },
          {
            id: 'dup-loop',
            label: t(
              'pilot.choice.grow-list.opt.dup-loop',
              undefined,
              'Add a second for each loop below the first',
            ),
            correct: false,
            reason: t(
              'pilot.choice.grow-list.reason.dup-loop',
              undefined,
              'With a list, you add one new place to the list and keep the same loop.',
            ),
          },
          {
            id: 'append-north',
            label: t(
              'pilot.choice.grow-list.opt.append-north',
              undefined,
              'Add "north scrap pile" inside the piles list',
            ),
            correct: true,
          },
        ],
      };
    case 'sites-list': {
      const realList = '[' + sites.map((s) => JSON.stringify(s)).join(', ') + ']';
      const firstSite = sites[0] ?? 'building site';
      return {
        id,
        buttonLabel: t('pilot.choice.sites-list.btn', undefined, '+ Add sites list'),
        prompt: t('pilot.choice.sites-list.prompt', undefined, 'Which places belong in the sites list?'),
        options: [
          {
            id: 'hub-scrap',
            label: '["hub", "scrap pile"]',
            correct: false,
            reason: t(
              'pilot.choice.sites-list.reason.hub-scrap',
              undefined,
              'Those are a store and a scrap pile, not your waiting construction sites.',
            ),
          },
          {
            id: 'real-sites',
            label: realList,
            correct: true,
          },
          {
            id: 'with-hub',
            label: `[${JSON.stringify(firstSite)}, "hub"]`,
            correct: false,
            reason: t(
              'pilot.choice.sites-list.reason.with-hub',
              undefined,
              'Hub is already built — only include your construction sites in sites.',
            ),
          },
        ],
      };
    }
    case 'sites-loop':
      return {
        id,
        buttonLabel: t('pilot.choice.sites-loop.btn', undefined, '+ Add for each site loop'),
        prompt: t(
          'pilot.choice.sites-loop.prompt',
          undefined,
          'Which loop visits every construction site in sites?',
        ),
        options: [
          {
            id: 'wrong-list',
            label: 'for each site in piles:',
            correct: false,
            reason: t(
              'pilot.choice.sites-loop.reason.wrong-list',
              undefined,
              'piles holds scrap piles; to supply construction sites, loop over sites.',
            ),
          },
          {
            id: 'each-site',
            label: 'for each site in sites:',
            correct: true,
          },
          {
            id: 'wrong-var',
            label: 'for each hub in sites:',
            correct: false,
            reason: t(
              'pilot.choice.sites-loop.reason.wrong-var',
              undefined,
              'Each item in sites is a building site, not the hub.',
            ),
          },
        ],
      };
    case 'try-error':
      return {
        id,
        buttonLabel: t('pilot.choice.try-error.btn', undefined, '+ Wrap in try / on error'),
        prompt: t(
          'pilot.choice.try-error.prompt',
          undefined,
          'What goes inside try: and what should on error: do?',
        ),
        options: [
          {
            id: 'whole-stop',
            label: t(
              'pilot.choice.try-error.opt.whole-stop',
              undefined,
              'Wrap the whole program in try:; on error, stop',
            ),
            correct: false,
            reason: t(
              'pilot.choice.try-error.reason.whole-stop',
              undefined,
              'Wrapping the whole loop or calling stop quits on the first empty pile instead of continuing.',
            ),
          },
          {
            id: 'haul-say',
            label: t(
              'pilot.choice.try-error.opt.haul-say',
              undefined,
              'Protect the haul steps in try:; on error, say "Skipping empty pile"',
            ),
            correct: true,
          },
          {
            id: 'haul-wait',
            label: t(
              'pilot.choice.try-error.opt.haul-wait',
              undefined,
              'Protect the haul steps in try:; on error, wait 2 seconds',
            ),
            correct: true,
          },
          {
            id: 'list-stop',
            label: t(
              'pilot.choice.try-error.opt.list-stop',
              undefined,
              'Protect only "set piles to [...]"; on error, stop',
            ),
            correct: false,
            reason: t(
              'pilot.choice.try-error.reason.list-stop',
              undefined,
              'Creating the list does not fail — the risky part is hauling from an empty pile inside the loop.',
            ),
          },
        ],
      };
  }
}

/**
 * Evaluates a learner's pick for a Guided helper.
 * Wrong picks return a short reason and leave `source` unchanged; right picks apply the transform.
 */
export function applyGuidedChoice(
  id: GuidedHelperId,
  optionId: string,
  source: string,
  sites: string[] = [],
): { ok: true; next: string } | { ok: false; reason: string } {
  const choice = guidedChoice(id, sites);
  const opt = choice.options.find((o) => o.id === optionId);
  if (!opt) return { ok: false, reason: t('pilot.choice.pickOne', undefined, 'Pick one of the options above.') };
  if (!opt.correct) {
    return { ok: false, reason: opt.reason ?? t('pilot.choice.notQuite', undefined, 'Not quite — try another option.') };
  }
  switch (id) {
    case 'func-define':
      return { ok: true, next: routeToFunction(source) };
    case 'func-params':
      return { ok: true, next: addInputs(source) };
    case 'func-return':
      return { ok: true, next: addPickDest(source) };
    case 'piles-list':
      return { ok: true, next: addList(source, 'piles', ['scrap pile', 'east scrap pile']) };
    case 'piles-loop':
      return { ok: true, next: wrapInForEach(source, 'pile', 'piles') };
    case 'grow-list':
      return { ok: true, next: addToList(source, 'north scrap pile') };
    case 'sites-list':
      return { ok: true, next: addList(source, 'sites', sites) };
    case 'sites-loop':
      return { ok: true, next: wrapInForEach(source, 'site', 'sites') };
    case 'try-error':
      return {
        ok: true,
        next: wrapInTry(source, optionId === 'haul-wait' ? 'wait 2 seconds' : 'say "Skipping empty pile"'),
      };
  }
}
