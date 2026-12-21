import { it, expect } from 'vitest';
import { parseProgram } from '../../src/script';
import { CART1_SHUFFLED } from '../../src/game/content/scenario';
import { LESSON_PROGRAMS } from '../../src/game/content/missions';
import {
  blocksCanShow,
  readProgram,
  readStack,
  toolbox,
  writeProgram,
  writeStack,
} from '../../src/game/ui/editors/blockProgram';

it('round-trips the Cart-1 programs and nested control flow without dropping comments', () => {
  const programs = [
    CART1_SHUFFLED,
    LESSON_PROGRAMS.variables,
    LESSON_PROGRAMS.conditions,
    'set trips to 0\nrepeat 4 times:\n    go to scraps\n    pick up materials\n    go to hub\n    if hub is full:\n        stop\n    else:\n        drop all\n        set trips to trips + 1\n        say trips',
    'repeat 4 times:\n    go to scraps\n    pick up materials\n    go to building site\n    drop all',
  ];
  for (const source of programs) {
    const stack = readStack(source);
    const generated = writeStack(stack);
    expect(generated.source).toBe(source);
    expect(generated.missing).toBe(false);
    expect(parseProgram(generated.source).diagnostics).toEqual([]);
  }
});
it('detects missing blocks and maps active lines to connected pieces', () => {
  const root = readStack('repeat 4 times:\n    drop all');
  root.next!.block!.id = 'loop';
  root.next!.block!.inputs!.BODY.block!.id = 'drop';
  expect(writeStack(root).ids).toEqual(['loop', 'drop']);
  delete root.next!.block!.inputs!.BODY.block;
  expect(writeStack(root).missing).toBe(true);
  expect(writeStack(readStack('')).missing).toBe(true);
  expect(writeStack(readStack('if hub is full:\n    stop\nelse:')).missing).toBe(true);
});
it('offers pieces for the current lesson only', () => {
  expect(toolbox('order').contents.map((b) => b.type)).not.toContain('cart_repeat');
  expect(toolbox('variables').contents.map((b) => b.type)).toContain('cart_count');
  expect(toolbox('conditions').contents.map((b) => b.type)).toContain('cart_check');
  expect(toolbox('water').contents.map((b) => b.type)).toContain('cart_repeat');
  expect(toolbox('water').contents.map((b) => b.type)).not.toContain('cart_check');
});

const RETURN_PROGRAM = `function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

function pick_dest():
    if hub is full:
        return "warehouse"
    else:
        return "hub"

set dest to pick_dest()
haul("scrap pile", dest)
haul("east scrap pile", dest)`;

it('round-trips Chapter 6 functions, inputs and return values as define and call blocks', () => {
  const programs = [
    LESSON_PROGRAMS.parameters,
    'function bring_scrap():\n    go to scrap pile\n    pick up materials\n    go to warehouse\n    drop all\n\nrepeat 2 times:\n    bring_scrap()',
    RETURN_PROGRAM,
  ];
  for (const source of programs) {
    const { root, defs } = readProgram(source);
    expect(defs.length).toBeGreaterThan(0);
    const out = writeProgram(root, defs);
    expect(out.source).toBe(source);
    expect(out.missing).toBe(false);
    expect(parseProgram(out.source).diagnostics).toEqual([]);
    expect(blocksCanShow(source)).toBe(true);
  }
  const { root, defs } = readProgram(RETURN_PROGRAM);
  expect(defs.map((d) => d.fields)).toEqual([
    { NAME: 'haul', PARAMS: 'source, dest' },
    { NAME: 'pick_dest', PARAMS: '' },
  ]);
  // Place names are typed without quotes in the "do" block and quoted in the code.
  expect(root.next!.block!.next!.block!.fields).toEqual({ NAME: 'haul', ARGS: 'scrap pile, dest' });
});

it('flags empty functions and calls, and refuses scripts it would change', () => {
  const { root, defs } = readProgram('function bring_scrap():\n    drop all\n\nbring_scrap()');
  delete defs[0].inputs!.BODY.block;
  expect(writeProgram(root, defs).missing).toBe(true);
  // A function with nothing under When Run never runs.
  expect(
    writeProgram(
      readProgram('function a():\n    drop all').root,
      readProgram('function a():\n    drop all').defs,
    ).missing,
  ).toBe(true);
  const call = readProgram('bring_scrap()');
  call.root.next!.block!.fields!.NAME = '';
  expect(writeProgram(call.root).missing).toBe(true);
  expect(blocksCanShow('say "Checking camp"')).toBe(false);
  expect(blocksCanShow('set trips to 5')).toBe(false);
  expect(blocksCanShow('# only a note\nfunction a():\n    drop all\n\na()')).toBe(false);
});

it('offers define and call blocks in the function lessons', () => {
  const types = (t: string) => toolbox(t).contents.map((b) => b.type);
  expect(types('func-define')).toEqual(expect.arrayContaining(['cart_define', 'cart_call']));
  expect(types('func-define')).not.toContain('cart_ret');
  expect(types('func-return')).toEqual(expect.arrayContaining(['cart_let', 'cart_ret', 'cart_check']));
});

const LIST_PROGRAMS = [
  `set piles to ["scrap pile", "east scrap pile"]
for each pile in piles:
    go to pile
    pick up materials
    go to hub
    drop all`,
  `function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

set piles to ["scrap pile", "east scrap pile", "north scrap pile"]
for each pile in piles:
    haul(pile, "warehouse")`,
  `function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

set sites to ["solar 2 site", "shelter 3 site"]
for each site in sites:
    haul("north scrap pile", site)`,
];

it('round-trips Chapter 7 lists and for-each loops with functions and place names', () => {
  for (const source of LIST_PROGRAMS) {
    const { root, defs } = readProgram(source);
    const out = writeProgram(root, defs);
    expect(out.source).toBe(source);
    expect(out.missing).toBe(false);
    expect(parseProgram(out.source).diagnostics).toEqual([]);
    expect(blocksCanShow(source)).toBe(true);
  }
  const { root } = readProgram(LIST_PROGRAMS[1]);
  expect(root.next!.block!.fields).toEqual({
    VAR: 'piles',
    ITEMS: 'scrap pile, east scrap pile, north scrap pile',
  });
  expect(root.next!.block!.next!.block!.fields).toEqual({ ITEM: 'pile', LIST: 'piles' });
});

it('flags empty list blocks and for-each bodies, and rejects unsupported list items', () => {
  const emptyBody = readProgram('set piles to ["scrap pile"]\nfor each pile in piles:\n    drop all');
  delete emptyBody.root.next!.block!.next!.block!.inputs!.BODY.block;
  expect(writeProgram(emptyBody.root).missing).toBe(true);

  const emptyItems = readProgram('set piles to ["scrap pile"]');
  emptyItems.root.next!.block!.fields!.ITEMS = '';
  expect(writeProgram(emptyItems.root).missing).toBe(true);

  const emptyItemVar = readProgram('for each pile in piles:\n    drop all');
  emptyItemVar.root.next!.block!.fields!.ITEM = '';
  expect(writeProgram(emptyItemVar.root).missing).toBe(true);

  expect(blocksCanShow('set piles to [1, 2]')).toBe(false);
  expect(blocksCanShow('for each pile in ["scrap pile"]:\n    drop all')).toBe(false);
});

it('offers list and for-each blocks in the Chapter 7 list lessons', () => {
  const types = (t: string) => toolbox(t).contents.map((b) => b.type);
  for (const task of ['use-lists', 'grow-list', 'list-sites']) {
    expect(types(task)).toEqual(
      expect.arrayContaining(['cart_list', 'cart_each', 'cart_call', 'cart_define']),
    );
  }
});

const ERROR_PROGRAMS = [
  `try:
    go to roadside scrap
    pick up materials
    go to hub
    drop all
on error:
    go to scrap pile
    pick up materials
    go to hub
    drop all`,
  `set piles to ["roadside scrap", "scrap pile", "east scrap pile"]
for each pile in piles:
    try:
        go to pile
        pick up materials
        go to hub
        drop all
    on error:
        say "Skipping empty pile"`,
  `function haul(source, dest):
    go to source
    pick up materials
    go to dest
    drop all

function pick_dest():
    if hub is full:
        return "warehouse"
    else:
        return "hub"

set piles to ["roadside scrap", "scrap pile", "east scrap pile"]
repeat forever:
    for each pile in piles:
        try:
            set dest to pick_dest()
            haul(pile, dest)
        on error:
            say "Skipping empty pile"`,
];

it('round-trips Chapter 8 try/on error and repeat forever with lists and functions', () => {
  for (const source of ERROR_PROGRAMS) {
    const { root, defs } = readProgram(source);
    const out = writeProgram(root, defs);
    expect(out.source).toBe(source);
    expect(out.missing).toBe(false);
    expect(parseProgram(out.source).diagnostics).toEqual([]);
    expect(blocksCanShow(source)).toBe(true);
  }
});

it('flags empty try or on error slots and rejects incomplete try blocks', () => {
  const missingBody = readProgram('try:\n    drop all\non error:\n    say "Skipping empty pile"');
  delete missingBody.root.next!.block!.inputs!.BODY.block;
  expect(writeProgram(missingBody.root).missing).toBe(true);

  const missingHandler = readProgram('try:\n    drop all\non error:\n    say "Skipping empty pile"');
  delete missingHandler.root.next!.block!.inputs!.OTHER.block;
  expect(writeProgram(missingHandler.root).missing).toBe(true);

  const missingForever = readProgram('repeat forever:\n    drop all');
  delete missingForever.root.next!.block!.inputs!.BODY.block;
  expect(writeProgram(missingForever.root).missing).toBe(true);

  expect(blocksCanShow('try:\n    drop all')).toBe(false);
  expect(blocksCanShow('on error:\n    drop all')).toBe(false);
});

it('offers try/on error, say, list, and loop blocks in Chapter 8', () => {
  const types = toolbox('catch-error').contents.map((b) => b.type);
  expect(types).toEqual(
    expect.arrayContaining(['cart_try', 'cart_say', 'cart_list', 'cart_each', 'cart_forever']),
  );
});

it('gives settler requests and monitor steps the blocks their answer needs', () => {
  const types = (task: string) => toolbox(task).contents.map((b) => b.type);
  expect(types('request-two-carts')).toEqual(expect.arrayContaining(['cart_define', 'cart_call']));
  expect(types('request-site-list')).toEqual(expect.arrayContaining(['cart_list', 'cart_each']));
  expect(types('request-warehouse-full')).toContain('cart_try');
  expect(types('log-machine')).toEqual(expect.arrayContaining(['cart_say', 'cart_define', 'cart_call']));
  expect(types('request-pump-site')).not.toContain('cart_repeat');
});
