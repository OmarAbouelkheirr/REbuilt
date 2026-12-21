import type { serialization } from 'blockly/core';
import type { Task } from '../../learningPath';

type Piece = serialization.blocks.State;
export const parts = {
  drive: ['drive to %1', 'motion'],
  collect: ['pick up materials', 'cargo'],
  drop: ['drop all', 'cargo'],
  repeat: ['repeat %1 times', 'control'],
  forever: ['repeat forever', 'control'],
  check: ['if Hub is full', 'control'],
  stop: ['stop', 'control'],
  wait: ['wait 2 seconds', 'control'],
  set: ['set trips to %1', 'memory'],
  count: ['change trips by 1', 'memory'],
  say: ['say %1', 'speech'],
  call: ['do %1 ( %2 )', 'function'],
  let: ['set %1 to answer of %2', 'function'],
  ret: ['return %1', 'function'],
  list: ['set %1 to list [ %2 ]', 'list'],
  each: ['for each %1 in %2', 'list'],
  try: ['try', 'error'],
} as const;
/** Top-level "define" block: a named job with its own stack (Scratch's "My Blocks"). */
export const defineLabel = ['define %1 ( %2 )', 'function'] as const;
type Kind = keyof typeof parts;
const literals: Partial<Record<Kind, string>> = {
  collect: 'pick up materials',
  drop: 'drop all',
  stop: 'stop',
  wait: 'wait 2 seconds',
  count: 'set trips to trips + 1',
  check: 'if hub is full:',
  forever: 'repeat forever:',
  try: 'try:',
};
export const places = [
  'scrap pile',
  'hub',
  'warehouse',
  'building site',
  'scraps',
  'roadside scrap',
  'east scrap pile',
  'north scrap pile',
];
/** Named construction sites ("solar 2 site") come from the world, not from this list. */
export const isSiteName = (p: string) => / site$/.test(p) && p !== 'building site';
export const constructionSites = (world: { buildings: Array<{ name: string; state: string }> }) =>
  world.buildings.filter((b) => b.state === 'construction').map((b) => `${b.name} site`);
const FUNCTION_TASKS = new Set(['func-define', 'func-params', 'func-return']);
export const isFunctionTask = (task: Task) => FUNCTION_TASKS.has(task);
const LIST_TASKS = new Set(['use-lists', 'grow-list', 'list-sites']);
export const isListTask = (task: Task) => LIST_TASKS.has(task);
const ERROR_TASKS = new Set(['catch-error']);
export const isErrorTask = (task: Task) => ERROR_TASKS.has(task);

/**
 * Settler requests and monitor steps reuse the tools of the lesson they build on, so the
 * learner's rung can express the answer. Only the palette is shared: the lesson's one-click
 * helpers stay on the lesson itself.
 */
const TOOL_TASK: Record<string, Task> = {
  'request-pump-site': 'order',
  'request-two-carts': 'func-return',
  'request-site-list': 'list-sites',
  'request-warehouse-full': 'catch-error',
};
export const toolTask = (task: Task): Task => TOOL_TASK[task] ?? task;

export function toolbox(rawTask: Task) {
  const task = toolTask(rawTask);
  const focus: string[] =
    task === 'log-machine'
      ? ['say', 'define', 'call', 'let', 'ret', 'check', 'repeat']
      : task === 'order'
      ? []
      : task === 'variables'
        ? ['set', 'count', 'say', 'repeat']
        : task === 'conditions'
          ? ['check', 'stop', 'wait', 'repeat']
          : task === 'func-define' || task === 'func-params'
            ? ['define', 'call', 'repeat']
            : task === 'func-return'
              ? ['define', 'call', 'let', 'ret', 'check', 'repeat']
              : isListTask(task)
                ? ['list', 'each', 'call', 'define', 'repeat']
                : isErrorTask(task)
                  ? [
                      'try',
                      'say',
                      'list',
                      'each',
                      'call',
                      'define',
                      'forever',
                      'repeat',
                      'wait',
                      'let',
                      'ret',
                      'check',
                    ]
                  : ['repeat'];
  return {
    kind: 'flyoutToolbox',
    contents: [...focus, 'drive', 'collect', 'drop'].map((k) => ({ kind: 'block', type: 'cart_' + k })),
  };
}

const IDENT = /^[A-Za-z_]\w*$/;
export const splitParams = (raw: unknown) =>
  String(raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => IDENT.test(s));
/** Place names are written as text ("scrap pile"); anything else is a variable or input name. */
function writeArgs(raw: unknown) {
  return String(raw ?? '')
    .split(',')
    .map((s) => s.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean)
    .map((s) => (IDENT.test(s) && !places.includes(s) ? s : '"' + s + '"'))
    .join(', ');
}
function readArgs(raw: string) {
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const text = s.match(/^"([^"]*)"$/)?.[1];
      if (text !== undefined) return text;
      if (IDENT.test(s)) return s;
      throw Error('Unsupported input');
    })
    .join(', ');
}
function writeListItems(raw: unknown) {
  return String(raw ?? '')
    .split(',')
    .map((s) => s.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean)
    .map((s) => '"' + s + '"')
    .join(', ');
}
function readListItems(raw: string) {
  if (!raw.trim()) return '';
  return raw
    .split(',')
    .map((s) => {
      const text = s.trim().match(/^"([^"]+)"$/)?.[1];
      if (text === undefined) throw Error('Unsupported list item');
      return text;
    })
    .join(', ');
}

function piece(line: string): Piece {
  const literal = Object.entries(literals).find(([, v]) => v === line);
  if (literal) return { type: 'cart_' + literal[0] };
  const make = (key: Kind, fields: Record<string, string | number>) => ({ type: 'cart_' + key, fields });
  let m: RegExpMatchArray | null;
  if (line.startsWith('go to ')) {
    const place = line.slice(6);
    if (places.includes(place) || isSiteName(place) || IDENT.test(place)) return make('drive', { VALUE: place });
  }
  if (line === 'say trips' || line === 'say "Trip done!"' || line === 'say "Skipping empty pile"')
    return make('say', { VALUE: line.slice(4) });
  if ((m = line.match(/^set trips to ([01])$/))) return make('set', { VALUE: Number(m[1]) });
  if ((m = line.match(/^repeat (\d+) times:$/))) return make('repeat', { VALUE: Number(m[1]) });
  if ((m = line.match(/^set ([A-Za-z_]\w*) to ([A-Za-z_]\w*)\(\)$/)))
    return make('let', { VAR: m[1], FN: m[2] });
  if ((m = line.match(/^set ([A-Za-z_]\w*) to \[(.*)\]$/)))
    return make('list', { VAR: m[1], ITEMS: readListItems(m[2]) });
  if ((m = line.match(/^for each ([A-Za-z_]\w*) in ([A-Za-z_]\w*):$/)))
    return make('each', { ITEM: m[1], LIST: m[2] });
  if ((m = line.match(/^return "([^"]+)"$/)) && places.includes(m[1])) return make('ret', { VALUE: m[1] });
  if ((m = line.match(/^([A-Za-z_]\w*)\((.*)\)$/))) return make('call', { NAME: m[1], ARGS: readArgs(m[2]) });
  throw Error('Unsupported instruction');
}

const FUNCTION_HEADER = /^function ([A-Za-z_]\w*)\(([^)]*)\):$/;

export interface BlockProgram {
  /** The "When Run" stack. */
  root: Piece;
  /** One top-level "define" stack per function, in source order. */
  defs: Piece[];
}

// The editor owns only the subset taught by Cart-1. Preserve comment lines with their step.
export function readProgram(source: string): BlockProgram {
  const rows = source.trimEnd().split('\n');
  let i = 0;
  function chain(depth: number): Piece | undefined {
    let first: Piece | undefined, last: Piece | undefined;
    let prefix = '';
    while (i < rows.length) {
      const row = rows[i],
        text = row.trim();
      if (!text) {
        i++;
        continue;
      }
      const indent = row.search(/\S/);
      if (indent < depth || text === 'else:' || text === 'on error:') break;
      if (indent !== depth) throw Error('Unexpected indentation');
      if (depth === 0 && FUNCTION_HEADER.test(text)) break;
      i++;
      if (text.startsWith('#')) {
        prefix += row + '\n';
        continue;
      }
      const step = piece(text);
      if (prefix) {
        step.data = prefix;
        prefix = '';
      }
      if (last) last.next = { block: step };
      else first = step;
      last = step;
      if (text.endsWith(':')) {
        step.inputs = { BODY: { block: chain(depth + 4) } };
        if (step.type === 'cart_check' && rows[i] === ' '.repeat(depth) + 'else:') {
          i++;
          step.inputs.OTHER = { block: chain(depth + 4) };
        }
        if (step.type === 'cart_try' && rows[i] === ' '.repeat(depth) + 'on error:') {
          i++;
          step.inputs.OTHER = { block: chain(depth + 4) };
        }
      }
    }
    return first;
  }
  const defs: Piece[] = [];
  let mainFirst: Piece | undefined, mainLast: Piece | undefined;
  while (i < rows.length) {
    const header = rows[i].match(FUNCTION_HEADER);
    if (header) {
      i++;
      defs.push({
        type: 'cart_define',
        x: 26,
        y: 0,
        fields: { NAME: header[1], PARAMS: splitParams(header[2]).join(', ') },
        inputs: { BODY: { block: chain(4) } },
      });
      continue;
    }
    const part = chain(0);
    if (!part) {
      // Only comments before a function: they are dropped, so canStructure() rejects the script.
      if (i < rows.length && FUNCTION_HEADER.test(rows[i].trim())) continue;
      break;
    }
    if (mainLast) mainLast.next = { block: part };
    else mainFirst = part;
    mainLast = part;
    while (mainLast.next?.block) mainLast = mainLast.next.block;
  }
  if (i < rows.length) throw Error('Incomplete block');
  // Functions sit to the right of When Run, stacked down the board.
  defs.forEach((d, n) => {
    d.x = 240;
    d.y = 20 + n * 220;
  });
  return {
    root: {
      type: 'cart_run',
      x: 26,
      y: 20,
      deletable: false,
      movable: false,
      next: mainFirst ? { block: mainFirst } : undefined,
    },
    defs,
  };
}

export function writeProgram(root: Piece, defs: Piece[] = []) {
  const rows: string[] = [],
    ids: string[] = [];
  let missing = false;
  function push(text: string, b: Piece | null) {
    rows.push(text);
    ids.push(b?.id ?? '');
  }
  function emit(b: Piece | undefined, pad: string) {
    while (b) {
      if (b.data)
        for (const comment of b.data.trimEnd().split('\n'))
          if (comment.trimStart().startsWith('#')) push(comment, b);
      const kind = b.type.slice(5) as Kind;
      const f = b.fields ?? {};
      const value = f.VALUE;
      const line =
        literals[kind] ??
        (kind === 'drive'
          ? 'go to ' + value
          : kind === 'repeat'
            ? 'repeat ' + value + ' times:'
            : kind === 'set'
              ? 'set trips to ' + value
              : kind === 'call'
                ? f.NAME + '(' + writeArgs(f.ARGS) + ')'
                : kind === 'let'
                  ? 'set ' + f.VAR + ' to ' + f.FN + '()'
                  : kind === 'list'
                    ? 'set ' + f.VAR + ' to [' + writeListItems(f.ITEMS) + ']'
                    : kind === 'each'
                      ? 'for each ' + f.ITEM + ' in ' + f.LIST + ':'
                      : kind === 'ret'
                        ? 'return "' + value + '"'
                        : 'say ' + value);
      if (
        (kind === 'call' && !IDENT.test(String(f.NAME ?? ''))) ||
        (kind === 'let' && (!IDENT.test(String(f.VAR ?? '')) || !IDENT.test(String(f.FN ?? '')))) ||
        (kind === 'list' && (!IDENT.test(String(f.VAR ?? '')) || !writeListItems(f.ITEMS))) ||
        (kind === 'each' && (!IDENT.test(String(f.ITEM ?? '')) || !IDENT.test(String(f.LIST ?? ''))))
      )
        missing = true;
      push(pad + line, b);
      if (kind === 'repeat' || kind === 'forever' || kind === 'check' || kind === 'each' || kind === 'try') {
        const body = b.inputs?.BODY?.block;
        if (!body) missing = true;
        emit(body, pad + '    ');
        if (kind === 'check' || kind === 'try') {
          push(pad + (kind === 'try' ? 'on error:' : 'else:'), b);
          const other = b.inputs?.OTHER?.block;
          if (!other) missing = true;
          emit(other, pad + '    ');
        }
      }
      b = b.next?.block;
    }
  }
  for (const d of defs) {
    const name = String(d.fields?.NAME ?? '');
    if (!IDENT.test(name)) missing = true;
    push('function ' + name + '(' + splitParams(d.fields?.PARAMS).join(', ') + '):', d);
    const body = d.inputs?.BODY?.block;
    if (!body) missing = true;
    emit(body, '    ');
    push('', null);
  }
  const before = rows.length;
  emit(root.next?.block, '');
  // Nothing runs unless something hangs under When Run.
  if (rows.length === before) missing = true;
  return { source: rows.join('\n'), ids, missing };
}

/** True when the blocks editor can show this script and write it back without losing anything. */
export function blocksCanShow(source: string) {
  try {
    const { root, defs } = readProgram(source);
    const squash = (s: string) =>
      s
        .split('\n')
        .filter((l) => l.trim())
        .join('\n');
    return squash(writeProgram(root, defs).source) === squash(source.trimEnd());
  } catch {
    return false;
  }
}

/** Single-stack helpers kept for programs without functions. */
export const readStack = (source: string) => readProgram(source).root;
export const writeStack = (root: Piece) => writeProgram(root);
