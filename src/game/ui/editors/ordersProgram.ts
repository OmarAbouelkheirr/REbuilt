import type { serialization } from 'blockly/core';
import { translateQuotedTextToArabic, translateQuotedTextToEnglish } from '../../../script';
import { t, type CodeLanguage } from '../../i18n';
import type { Mode, Task } from '../../learningPath';
import type { GameWorld } from '../../sim/world';

type Piece = serialization.blocks.State;

export const ORDER_SITES = ['rail yard', 'depot', 'garage', 'convoy', 'far valley'] as const;
export const ORDER_ITEMS = ['scrap', 'food'] as const;

export const orderParts = {
  explore: ['send nadia to explore %1', 'motion'],
  bring: ['tell nadia to bring %1', 'cargo'],
  say_found: ['say what nadia found', 'speech'],
  say: ['say %1', 'speech'],
  wait: ['wait %1 seconds', 'control'],
} as const;

export const whenReturnsLabel = ['when nadia returns', 'function'] as const;

export type OrderKind = keyof typeof orderParts;

export const ORDERS_TASKS = new Set<string>([
  'order-explore',
  'order-bring',
  'order-when',
  'find-mechanic',
  'far-valley',
]);

export function isOrdersTask(task: Task): boolean {
  return ORDERS_TASKS.has(task);
}

/** Only describes the visible Nadia orders terminal to HUB. Never persisted across worlds. */
export const visibleOrdersEditor = new WeakMap<GameWorld, { task: Task; mode: Mode }>();

export const ordersInstructions: Readonly<Record<Mode, string>> = {
  Cards: 'Move cards with the arrows.',
  Blocks: 'Drag order blocks from the left tray and snap them under When Run.',
  Guided: 'Pick options in each step or add a step to build Nadia’s orders.',
  Code: 'Edit Nadia’s script directly, then press Run orders.',
};

const ORDERS_GOALS: Readonly<Record<string, Readonly<Record<Mode, string>>>> = {
  'order-explore': {
    Cards: 'Pick a place for Nadia to scout first.',
    Blocks: 'Send Nadia out to explore the rail yard, then run your orders.',
    Guided: 'Choose a destination for Nadia to explore and run your orders.',
    Code: 'Give Nadia an explore order to scout the rail yard. Orders return immediately while she walks.',
  },
  'order-bring': {
    Cards: 'Tell Nadia what to carry before she leaves.',
    Blocks: 'Nadia came back empty-handed. How could she bring scrap home?',
    Guided: 'What does Nadia need to know before she leaves camp?',
    Code: 'Configure what Nadia should bring back before dispatching her explore order.',
  },
  'order-when': {
    Cards: 'Listen for Nadia’s return.',
    Blocks: 'Nadia is still walking when the script ends. When will she know what she found?',
    Guided: 'How can the report wait until Nadia gets home?',
    Code: 'Handle Nadia’s asynchronous return by reporting her finding inside a return handler.',
  },
  'find-mechanic': {
    Cards: 'Send Nadia to check the old garage.',
    Blocks: 'Order Nadia to explore the old garage to see who is stuck there.',
    Guided: 'Direct Nadia to explore the old garage and watch for her return.',
    Code: 'Dispatch Nadia to the old garage site to locate the stranded mechanic.',
  },
  'far-valley': {
    Cards: 'Send Nadia to the far valley.',
    Blocks: 'Use your scout orders to send Nadia to the far valley once the truck is ready.',
    Guided: 'Send Nadia to the far valley and hear her report when she returns.',
    Code: 'Reuse your delegation pattern to explore the far valley with the Scout Truck.',
  },
};

const ORDERS_HINTS: Readonly<Record<string, readonly string[]>> = {
  'order-explore': [
    'Start with an explore order pointing at a site from the Places list.',
    'Notice that pressing Run orders returns right away — Nadia walks on her own while your script finishes.',
    'Choose "rail yard" as the destination and press Run orders.',
  ],
  'order-bring': [
    'Nadia only packs supplies if you tell her what to bring BEFORE she sets off.',
    'Place a bring order above your explore order so it runs first.',
    'Set bring to "scrap" before explore("rail yard").',
  ],
  'order-when': [
    'Right after explore runs, Nadia is still walking — so her finding is still "nothing".',
    'Put the report block inside "when nadia returns:" so it waits until she walks back.',
    'Inside "when nadia returns:", add a say-found block, then run your orders and wait for her return.',
  ],
  'find-mechanic': [
    'Check the Places list for the old garage site name.',
    'Send Nadia to "garage" and listen for her report when she returns.',
  ],
  'far-valley': [
    'Far valley is too far on foot — make sure the Garage and Scout Truck are built first.',
    'Once the Scout Truck is ready, send Nadia to "far valley" with your usual orders.',
  ],
};

const ORDERS_HINTS_BLOCKS: Readonly<Record<string, readonly string[]>> = {
  'order-explore': [
    'Drag a "send nadia to explore" block from the left tray and snap it under When Run.',
    'Notice that pressing Run orders returns right away — Nadia walks on her own while your script finishes.',
    'Pick "rail yard" inside the explore block and press Run orders.',
  ],
  'order-bring': [
    'Nadia only packs supplies if you tell her what to bring BEFORE she sets off.',
    'Snap a "tell nadia to bring" block above your explore block so it runs first.',
    'Set the bring block to "scrap" above the "rail yard" explore block.',
  ],
  'order-when': [
    'Right after explore runs, Nadia is still walking — so her finding is still "nothing".',
    'Drag out a "when nadia returns" block from the left tray so the report waits until she gets back.',
    'Snap a "say what nadia found" block inside "when nadia returns", then press Run orders and wait for her return.',
  ],
  'find-mechanic': [
    'Check the Places list for the old garage site name.',
    'Pick "garage" in your explore block and watch for her report when she returns.',
  ],
  'far-valley': [
    'Far valley is too far on foot — make sure the Garage and Scout Truck are built first.',
    'Once the Scout Truck is ready, pick "far valley" in your explore block with your return block in place.',
  ],
};

export function ordersInstruction(mode: Mode): string {
  return t(`ordersProg.inst.${mode}`, undefined, ordersInstructions[mode]);
}

export function ordersGoal(task: Task, mode: Mode): string {
  const key = ORDERS_GOALS[task] ? task : 'order-explore';
  return t(`ordersProg.goal.${key}.${mode}`, undefined, ORDERS_GOALS[key][mode]);
}

export function ordersHints(task: Task, mode: Mode = 'Code'): readonly string[] {
  const key = ORDERS_HINTS[task] ? task : 'order-explore';
  if (mode !== 'Code' && ORDERS_HINTS_BLOCKS[key]) {
    return ORDERS_HINTS_BLOCKS[key].map((fallback, i) => t(`ordersProg.hintBlocks.${key}.${i}`, undefined, fallback));
  }
  const raw = ORDERS_HINTS[key];
  return raw.map((fallback, i) => t(`ordersProg.hint.${key}.${i}`, undefined, fallback));
}

export function ordersToolbox(task: Task) {
  const focus: string[] =
    task === 'order-explore'
      ? ['explore', 'wait']
      : task === 'order-bring'
        ? ['bring', 'explore', 'wait']
        : ['when_returns', 'say_found', 'say', 'bring', 'explore', 'wait'];
  return {
    kind: 'flyoutToolbox',
    contents: focus.map((k) => ({ kind: 'block', type: 'nadia_' + k })),
  };
}

interface CommentData {
  comments?: string[];
  unit?: 'bare' | 'seconds';
}

function encodeData(data: CommentData): string | undefined {
  if (!data.comments?.length && !data.unit) return undefined;
  return JSON.stringify(data);
}

function decodeData(raw: unknown): CommentData {
  if (typeof raw !== 'string' || !raw) return {};
  try {
    const parsed = JSON.parse(raw) as CommentData;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function parseOrderLine(line: string): Piece {
  let m: RegExpMatchArray | null;
  if ((m = line.match(/^nadia\.explore\("([^"]+)"\)$/))) {
    const place = m[1];
    if (!ORDER_SITES.includes(place as (typeof ORDER_SITES)[number])) {
      throw Error('Unsupported exploration site');
    }
    return { type: 'nadia_explore', fields: { VALUE: place } };
  }
  if ((m = line.match(/^nadia\.bring\("([^"]+)"\)$/))) {
    const item = m[1];
    if (!['scrap', 'food', 'materials', 'supplies'].includes(item)) {
      throw Error('Unsupported item');
    }
    return { type: 'nadia_bring', fields: { VALUE: item } };
  }
  if (line === 'say nadia.found') {
    return { type: 'nadia_say_found' };
  }
  if ((m = line.match(/^say "([^"]*)"$/))) {
    return { type: 'nadia_say', fields: { VALUE: m[1] } };
  }
  if ((m = line.match(/^wait (\d+(?:\.\d+)?)(?:\s+(seconds))?$/))) {
    const data = encodeData({ unit: m[2] === 'seconds' ? 'seconds' : 'bare' });
    return {
      type: 'nadia_wait',
      fields: { VALUE: Number(m[1]) },
      ...(data ? { data } : {}),
    };
  }
  throw Error('Unsupported order instruction');
}

const WHEN_RETURNS_HEADER = /^when nadia returns:$/;

export interface OrdersBlockProgram {
  /** The "When Run" stack. */
  root: Piece;
  /** Top-level "when nadia returns:" event hats, in source order. */
  events: Piece[];
}

/**
 * Parses a supported subset of Nadia's orders REBOOT Script into Blockly state.
 * Preserves comments losslessly. Throws on unsupported syntax so callers never rewrite user code.
 */
export function readOrdersProgram(source: string, codeLang: CodeLanguage = 'en'): OrdersBlockProgram {
  const rows = source.replace(/\r\n/g, '\n').trimEnd().split('\n');
  let i = 0;
  let orphanComments: string[] = [];

  function chain(depth: number): { first?: Piece; trailing: string[] } {
    let first: Piece | undefined;
    let last: Piece | undefined;
    let pending: string[] = [];
    while (i < rows.length) {
      const row = rows[i];
      const text = row.trim();
      if (!text) {
        i++;
        continue;
      }
      const indent = row.search(/\S/);
      if (indent < depth) break;
      if (indent !== depth) throw Error('Unexpected indentation');
      if (depth === 0 && WHEN_RETURNS_HEADER.test(text)) break;
      i++;
      if (text.startsWith('#')) {
        pending.push(row);
        continue;
      }
      const step = parseOrderLine(text);
      if (codeLang === 'ar' && step.type === 'nadia_say' && step.fields && typeof step.fields.VALUE === 'string') {
        step.fields = { ...step.fields, VALUE: translateQuotedTextToArabic(step.fields.VALUE, false) };
      }
      if (pending.length) {
        const existing = decodeData(step.data);
        step.data = encodeData({ ...existing, comments: pending });
        pending = [];
      }
      if (last) last.next = { block: step };
      else first = step;
      last = step;
    }
    return { first, trailing: pending };
  }

  const events: Piece[] = [];
  let mainFirst: Piece | undefined;
  let mainLast: Piece | undefined;

  while (i < rows.length) {
    const raw = rows[i];
    const trimmed = raw.trim();
    if (!trimmed) {
      i++;
      continue;
    }
    if (WHEN_RETURNS_HEADER.test(trimmed) && raw.search(/\S/) === 0) {
      i++;
      const body = chain(4);
      if (body.trailing.length) {
        // Comments inside an event block with no following statement cannot attach to a block cleanly.
        throw Error('Unsupported trailing comment inside event');
      }
      const ev: Piece = {
        type: 'nadia_when_returns',
        x: 240,
        y: 20 + events.length * 190,
        ...(orphanComments.length ? { data: encodeData({ comments: orphanComments }) } : {}),
        inputs: body.first ? { BODY: { block: body.first } } : {},
      };
      orphanComments = [];
      events.push(ev);
      continue;
    }
    const part = chain(0);
    if (part.first) {
      if (orphanComments.length) {
        const existing = decodeData(part.first.data);
        part.first.data = encodeData({
          ...existing,
          comments: [...orphanComments, ...(existing.comments ?? [])],
        });
        orphanComments = [];
      }
      if (mainLast) mainLast.next = { block: part.first };
      else mainFirst = part.first;
      mainLast = part.first;
      while (mainLast.next?.block) mainLast = mainLast.next.block;
    }
    if (part.trailing.length) orphanComments.push(...part.trailing);
  }

  if (i < rows.length) throw Error('Incomplete orders block');

  const root: Piece = {
    type: 'nadia_run',
    x: 26,
    y: 20,
    deletable: false,
    movable: false,
    ...(orphanComments.length ? { data: encodeData({ comments: orphanComments }) } : {}),
    ...(mainFirst ? { next: { block: mainFirst } } : {}),
  };

  return { root, events };
}

/**
 * Serializes Nadia's Blockly stacks back to REBOOT Script.
 * Reports `missing: true` when there are no statements, an event has an empty body,
 * or a required field is blank.
 */
export function writeOrdersProgram(root: Piece, events: Piece[] = [], codeLang: CodeLanguage = 'en') {
  const rows: string[] = [];
  const ids: string[] = [];
  let missing = false;
  let statementCount = 0;

  function push(text: string, b: Piece | null) {
    rows.push(text);
    ids.push(b?.id ?? '');
  }

  function pushComments(rawData: unknown, b: Piece) {
    const data = decodeData(rawData);
    if (data.comments) {
      for (const c of data.comments) {
        if (c.trimStart().startsWith('#')) push(c, b);
      }
    }
  }

  function emit(b: Piece | undefined, pad: string) {
    while (b) {
      pushComments(b.data, b);
      const kind = b.type.replace(/^nadia_/, '') as OrderKind;
      const f = b.fields ?? {};
      let line: string;
      if (kind === 'explore') {
        const val = String(f.VALUE ?? '').trim();
        if (!val) missing = true;
        line = `nadia.explore("${val}")`;
      } else if (kind === 'bring') {
        const val = String(f.VALUE ?? '').trim();
        if (!val) missing = true;
        line = `nadia.bring("${val}")`;
      } else if (kind === 'say_found') {
        line = 'say nadia.found';
      } else if (kind === 'say') {
        const rawVal = String(f.VALUE ?? '');
        if (!rawVal.trim()) missing = true;
        const val = codeLang === 'ar' ? translateQuotedTextToEnglish(rawVal, false) : rawVal;
        line = `say "${val}"`;
      } else if (kind === 'wait') {
        const num = Number(f.VALUE ?? 1);
        const unit = decodeData(b.data).unit;
        if (!Number.isFinite(num) || num < 0) missing = true;
        line = unit === 'bare' ? `wait ${num}` : `wait ${num} seconds`;
      } else {
        missing = true;
        b = b.next?.block;
        continue;
      }
      statementCount += 1;
      push(pad + line, b);
      b = b.next?.block;
    }
  }

  const mainStart = root.next?.block;
  // Keep the original header when the first block snaps into an empty workspace.
  pushComments(root.data, root);
  if (!mainStart) missing = true;
  emit(mainStart, '');

  for (const ev of events) {
    if (rows.length > 0 && rows[rows.length - 1] !== '') push('', null);
    pushComments(ev.data, ev);
    push('when nadia returns:', ev);
    const body = ev.inputs?.BODY?.block;
    if (!body) missing = true;
    emit(body, '    ');
  }

  if (statementCount === 0) missing = true;
  return { source: rows.join('\n'), ids, missing };
}

/** True when the Blocks and Guided editors can display and write back this script losslessly. */
export function ordersCanShow(source: string): boolean {
  try {
    const normalized = source.replace(/\r\n/g, '\n').trimEnd();
    const { root, events } = readOrdersProgram(normalized);
    const squash = (s: string) =>
      s
        .split('\n')
        .filter((l) => l.trim())
        .join('\n');
    return squash(writeOrdersProgram(root, events).source) === squash(normalized);
  } catch {
    return false;
  }
}

export function incompleteOrders(source: string): boolean {
  const { root, events } = readOrdersProgram(source);
  return writeOrdersProgram(root, events).missing;
}

/** Pure Guided helper: appends a command under main steps (before any "when nadia returns:"). */
export function appendMainOrder(source: string, line: string): string {
  const rows = source.replace(/\r\n/g, '\n').trimEnd().split('\n');
  const whenIdx = rows.findIndex((r) => WHEN_RETURNS_HEADER.test(r.trim()) && r.search(/\S/) === 0);
  if (whenIdx === -1) {
    const nonEmpty = rows.filter((r) => r.length > 0 || rows.length === 1);
    return nonEmpty.length === 1 && !nonEmpty[0].trim() ? line : [...rows, line].join('\n');
  }
  const before = rows.slice(0, whenIdx);
  while (before.length > 0 && !before[before.length - 1].trim()) before.pop();
  return [...before, line, '', ...rows.slice(whenIdx)].join('\n');
}

/** Pure Guided helper: appends a blank "when nadia returns:" event section if none exists. */
export function addWhenReturnsSection(source: string): string {
  if (/^when nadia returns:$/m.test(source)) return source;
  const trimmed = source.replace(/\r\n/g, '\n').trimEnd();
  return (trimmed ? trimmed + '\n\n' : '') + 'when nadia returns:';
}

/** Pure Guided helper: appends a line inside the "when nadia returns:" section. */
export function appendReturnOrder(source: string, line: string): string {
  const rows = source.replace(/\r\n/g, '\n').trimEnd().split('\n');
  const whenIdx = rows.findIndex((r) => WHEN_RETURNS_HEADER.test(r.trim()) && r.search(/\S/) === 0);
  if (whenIdx === -1) return source;
  let end = whenIdx + 1;
  while (end < rows.length && (!rows[end].trim() || rows[end].startsWith('    '))) end++;
  while (end > whenIdx + 1 && !rows[end - 1].trim()) end--;
  return [...rows.slice(0, end), '    ' + line, ...rows.slice(end)].join('\n');
}

/** Pure Guided helper: swaps two sibling non-header lines at the same indentation. */
export function swapOrderLines(source: string, a: number, b: number): string {
  const rows = source.replace(/\r\n/g, '\n').split('\n');
  if (
    !Number.isInteger(a) ||
    !Number.isInteger(b) ||
    !rows[a]?.trim() ||
    !rows[b]?.trim() ||
    [rows[a], rows[b]].some((l) => l.trimEnd().endsWith(':') || l.trimStart().startsWith('#')) ||
    rows[a].search(/\S/) !== rows[b].search(/\S/)
  ) {
    return source;
  }
  [rows[a], rows[b]] = [rows[b], rows[a]];
  return rows.join('\n');
}
