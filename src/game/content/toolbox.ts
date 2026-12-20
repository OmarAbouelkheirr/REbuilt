/**
 * The code Toolbox: every word the player can write, in one place, with what it means and a line
 * to insert. Words the player hasn't found yet stay listed but locked, so they can see what's ahead.
 * `unlock` is a Library entry id; no unlock means always available.
 */

export type ToolGroup = 'commands' | 'checks' | 'words' | 'building';

export const TOOL_GROUP_LABEL: Record<ToolGroup, string> = {
  commands: 'Things a machine can do',
  checks: 'Things a machine can check',
  words: 'Code words',
  building: 'Building code',
};

export interface ToolItem {
  id: string;
  group: ToolGroup;
  /** What the player sees, e.g. `go to <place>`. */
  label: string;
  /** One plain sentence. */
  meaning: string;
  /** Code inserted on click; also a full example that must parse. */
  code: string;
  unlock?: string;
  /** Library page with the longer explanation. */
  page?: string;
}

export const TOOLBOX: ToolItem[] = [
  // Commands
  {
    id: 'go',
    group: 'commands',
    label: 'go to <place>',
    meaning:
      'Drive to a building or pile. Use "scraps" for nearest scrap, or "building site" for any open site.',
    code: 'go to scraps\n',
    page: 'commands',
  },
  {
    id: 'pick',
    group: 'commands',
    label: 'pick up materials',
    meaning: 'Load up to 4 Materials (or "food") from where it stands.',
    code: 'pick up materials\n',
    page: 'commands',
  },
  {
    id: 'drop',
    group: 'commands',
    label: 'drop all',
    meaning: 'Unload everything at a store or building site.',
    code: 'drop all\n',
    page: 'commands',
  },
  {
    id: 'wait',
    group: 'commands',
    label: 'wait 2 seconds',
    meaning: 'Stand still for a moment.',
    code: 'wait 2 seconds\n',
    unlock: 'commands',
    page: 'commands',
  },
  {
    id: 'say',
    group: 'commands',
    label: 'say "text"',
    meaning: 'Show a speech bubble. Handy for checking what a program is doing.',
    code: 'say "On my way"\n',
    unlock: 'commands',
    page: 'commands',
  },
  {
    id: 'send',
    group: 'commands',
    label: 'send "message"',
    meaning: 'Broadcast a radio message to every machine (needs a Comm Tower).',
    code: 'send "need food"\n',
    unlock: 'messages',
    page: 'messages',
  },

  // Checks and values
  {
    id: 'full',
    group: 'checks',
    label: '<place> is full',
    meaning: 'True when that store has no room left.',
    code: 'hub is full',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'empty',
    group: 'checks',
    label: '<place> is empty',
    meaning: 'True when there is nothing left there.',
    code: 'scrap pile is empty',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'not',
    group: 'checks',
    label: 'is not full / is not empty',
    meaning: 'The opposite check.',
    code: 'hub is not full',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'cargo',
    group: 'checks',
    label: 'cargo',
    meaning: 'How much the machine is carrying right now (a number).',
    code: 'cargo > 0',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'stock',
    group: 'checks',
    label: 'materials in <place>',
    meaning: 'How many of something a store holds (a number). Also "food in hub".',
    code: 'materials in hub < 20',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'compare',
    group: 'checks',
    label: '<  >  =  <=  >=',
    meaning: 'Compare two numbers.',
    code: 'cargo >= 4',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'andor',
    group: 'checks',
    label: 'and / or / not',
    meaning: 'Join checks: both true (and), either true (or), the opposite (not).',
    code: 'hub is not full and cargo > 0',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'battery_percent',
    group: 'checks',
    label: 'battery_percent',
    meaning: 'Current Battery Bank charge percentage (0 to 100). Unlocked in late game.',
    code: 'battery_percent < 25',
    unlock: 'errors',
    page: 'errors',
  },
  {
    id: 'is_night',
    group: 'checks',
    label: 'is_night',
    meaning: 'True after sunset (18:00–06:00) when Solar Arrays sleep and lamps are needed.',
    code: 'is_night',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'is_day',
    group: 'checks',
    label: 'is_day',
    meaning: 'True during daylight (06:00–18:00) when Solar Arrays produce power and exploration is safe.',
    code: 'is_day',
    unlock: 'conditionals',
    page: 'conditionals',
  },

  // Code words
  {
    id: 'repeat',
    group: 'words',
    label: 'repeat N times:',
    meaning: 'Run the indented lines N times.',
    code: 'repeat 3 times:\n    ',
    unlock: 'loops',
    page: 'loops',
  },
  {
    id: 'forever',
    group: 'words',
    label: 'repeat forever:',
    meaning: 'Keep running the indented lines until you press Stop.',
    code: 'repeat forever:\n    ',
    unlock: 'loops',
    page: 'loops',
  },
  {
    id: 'while',
    group: 'words',
    label: 'while <check>:',
    meaning: 'Keep repeating as long as the check is true.',
    code: 'while hub is not full:\n    ',
    unlock: 'loops',
    page: 'loops',
  },
  {
    id: 'set',
    group: 'words',
    label: 'set <name> to <value>',
    meaning: 'Store a value in a named box (a variable).',
    code: 'set trips to 3\n',
    unlock: 'variables',
    page: 'variables',
  },
  {
    id: 'count',
    group: 'words',
    label: 'set <name> to <name> + 1',
    meaning: 'Change a variable using its old value, e.g. count trips.',
    code: 'set done to done + 1\n',
    unlock: 'variables',
    page: 'variables',
  },
  {
    id: 'if',
    group: 'words',
    label: 'if <check>:',
    meaning: 'Run the indented lines only when the check is true.',
    code: 'if hub is full:\n    ',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'elseif',
    group: 'words',
    label: 'else if <check>:',
    meaning: 'Another check, tried only if the one above was false.',
    code: 'else if cargo > 0:\n    ',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'else',
    group: 'words',
    label: 'else:',
    meaning: 'Runs when none of the checks above were true.',
    code: 'else:\n    ',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'stop',
    group: 'words',
    label: 'stop',
    meaning: 'End the program right here.',
    code: 'stop\n',
    unlock: 'conditionals',
  },
  {
    id: 'function',
    group: 'words',
    label: 'function <name>():',
    meaning: 'Save some steps under a name. They run only when you call it.',
    code: 'function bring_scrap():\n    ',
    unlock: 'functions',
    page: 'functions',
  },
  {
    id: 'call',
    group: 'words',
    label: '<name>()',
    meaning: 'Call (run) a function you defined.',
    code: 'bring_scrap()\n',
    unlock: 'functions',
    page: 'functions',
  },
  {
    id: 'params',
    group: 'words',
    label: 'function <name>(a, b):',
    meaning: 'A function with inputs, so one recipe works for many places.',
    code: 'function haul(source, dest):\n    ',
    unlock: 'parameters',
    page: 'parameters',
  },
  {
    id: 'return',
    group: 'words',
    label: 'return <value>',
    meaning: 'Send a value back out of a function.',
    code: 'return "warehouse"\n',
    unlock: 'return-values',
    page: 'return-values',
  },
  {
    id: 'list',
    group: 'words',
    label: '["a", "b"]',
    meaning: 'A list: many values in one variable.',
    code: 'set piles to ["scrap pile", "east scrap pile"]\n',
    unlock: 'lists',
    page: 'lists',
  },
  {
    id: 'foreach',
    group: 'words',
    label: 'for each <x> in <list>:',
    meaning: 'Run the indented lines once for every item in a list.',
    code: 'for each pile in piles:\n    ',
    unlock: 'lists',
    page: 'lists',
  },
  {
    id: 'try',
    group: 'words',
    label: 'try: / on error:',
    meaning: 'If a line under try fails, run the backup plan instead of stopping.',
    code: 'try:\n    \non error:\n    ',
    unlock: 'errors',
    page: 'errors',
  },
  {
    id: 'when',
    group: 'words',
    label: 'when message "text":',
    meaning: 'Run the indented lines whenever that radio message arrives.',
    code: 'when message "need food":\n    ',
    unlock: 'messages',
    page: 'messages',
  },
  {
    id: 'comment',
    group: 'words',
    label: '# note',
    meaning: 'A note for people. The machine skips it.',
    code: '# ',
  },

  // Building code
  {
    id: 'route',
    group: 'building',
    label: 'route output to <store>',
    meaning: 'Choose where this building sends what it makes.',
    code: 'route output to warehouse\n',
    unlock: 'building-code',
    page: 'building-code',
  },
  {
    id: 'craft',
    group: 'building',
    label: 'craft repair kit',
    meaning: 'Make one batch now. Workers keep producing on their own.',
    code: 'craft repair kit\n',
    unlock: 'building-code',
    page: 'building-code',
  },
  {
    id: 'total',
    group: 'building',
    label: 'materials',
    meaning: 'All Materials in the camp’s storage (a number).',
    code: 'materials >= 4',
    unlock: 'building-code',
    page: 'building-code',
  },
  {
    id: 'turn_on',
    group: 'building',
    label: 'turn on',
    meaning: 'Switch a programmable Floodlight ON (uses 6 kW, removes night penalty nearby).',
    code: 'turn on\n',
    unlock: 'conditionals',
    page: 'conditionals',
  },
  {
    id: 'turn_off',
    group: 'building',
    label: 'turn off',
    meaning: 'Switch a programmable Floodlight OFF to save 6 kW during the day.',
    code: 'turn off\n',
    unlock: 'conditionals',
    page: 'conditionals',
  },
];

/** Full lines that each Toolbox entry must parse inside (used by tests and to keep examples honest). */
export function toolExample(item: ToolItem): string {
  const body = '    say "ok"';
  const code = item.code.replace(/\n?\s*$/, '');
  if (item.group === 'checks' || item.id === 'total') return `if ${code}:\n${body}`;
  if (item.id === 'elseif') return `if cargo > 0:\n${body}\n${code.trimEnd()}\n${body}`;
  if (item.id === 'else') return `if cargo > 0:\n${body}\nelse:\n${body}`;
  if (item.id === 'try') return `try:\n${body}\non error:\n${body}`;
  if (item.id === 'count') return `set done to 0\n${code}`;
  if (item.id === 'call') return `function bring_scrap():\n${body}\nbring_scrap()`;
  if (item.id === 'return') return `function pick():\n    return "warehouse"`;
  if (item.id === 'foreach') return `set piles to ["a", "b"]\nfor each pile in piles:\n${body}`;
  if (code.endsWith(':')) return `${code}\n${body}`;
  return code;
}
