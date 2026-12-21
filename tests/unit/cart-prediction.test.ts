import { describe, expect, it } from 'vitest';
import { buildCartPrediction, shouldPredictBeforeRun } from '../../src/game/ui/editors/cartPrediction';

const HAUL = '    pick up materials\n    go to hub\n    drop all';
const FN = `function bring_scrap():\n    go to scrap pile\n${HAUL}\n\n`;
const LOOP = (list: string, place = 'pile') =>
  `set piles to [${list}]\nfor each pile in piles:\n    go to ${place}\n${HAUL}`;

function answer(task: string, source: string): string | null {
  const q = buildCartPrediction(task, source);
  if (!q) return null;
  expect(q.options).toHaveLength(3);
  expect(new Set(q.options.map((o) => o.label)).size).toBe(3);
  const right = q.options.filter((o) => o.correct);
  expect(right).toHaveLength(1);
  return right[0].label;
}

describe('What will the cart do? before Run', () => {
  it('asks only on Blocks and Guided cart lessons, never experts', () => {
    expect(shouldPredictBeforeRun('func-define', 'Blocks', false)).toBe(true);
    expect(shouldPredictBeforeRun('catch-error', 'Guided', false)).toBe(true);
    expect(shouldPredictBeforeRun('func-define', 'Code', false)).toBe(false);
    expect(shouldPredictBeforeRun('func-define', 'Blocks', true)).toBe(false);
    expect(shouldPredictBeforeRun('free-play', 'Blocks', false)).toBe(false);
  });

  it('counts function calls, including calls inside a repeat', () => {
    expect(answer('func-define', FN.trimEnd())).toContain('Nothing yet');
    expect(answer('func-define', FN + 'bring_scrap()')).toBe('1 time');
    expect(answer('func-define', FN + 'bring_scrap()\nbring_scrap()')).toBe('2 times');
    expect(answer('func-define', FN + 'repeat 3 times:\n    bring_scrap()')).toBe('3 times');
  });

  it('follows inputs and lists to the first real stop', () => {
    const haul = 'function haul(source, dest):\n    go to source\n    pick up materials\n    go to dest\n    drop all\n\n';
    expect(answer('func-params', haul + 'haul("east scrap pile", "warehouse")')).toBe('east scrap pile');
    expect(
      answer('list-sites', haul + 'set sites to ["solar 2 site"]\nfor each site in sites:\n    haul("north scrap pile", site)'),
    ).toBe('north scrap pile');
  });

  it('counts the piles the loop visits, not the names in the list', () => {
    expect(answer('use-lists', LOOP('"scrap pile", "east scrap pile"'))).toBe('2 piles');
    expect(answer('use-lists', LOOP('"scrap pile", "east scrap pile"', 'scrap pile'))).toBe('1 pile');
    expect(answer('grow-list', LOOP('"scrap pile"'))).toBe('1 pile');
    expect(answer('grow-list', LOOP('"scrap pile", "east scrap pile", "north scrap pile"'))).toBe('3 piles');
  });

  it('reads what pick_dest gives back', () => {
    const pick = (full: string) =>
      `function pick_dest():\n    if hub is full:\n        return "${full}"\n    return "hub"\n\nset dest to pick_dest()\ngo to dest`;
    expect(answer('func-return', pick('warehouse'))).toBe('warehouse');
    expect(answer('func-return', pick('hub'))).toBe('hub');
  });

  it('says what an empty pile does only when it is certain', () => {
    const body = (indent: string) => HAUL.replace(/^ {4}/gm, indent);
    const head = 'set piles to ["roadside scrap", "scrap pile"]\n';
    const inside = (handler: string) =>
      `${head}for each pile in piles:\n    try:\n        go to pile\n${body('        ')}\n    on error:\n        ${handler}`;
    expect(answer('catch-error', LOOP('"roadside scrap", "scrap pile"'))).toContain('Stop with an error');
    expect(answer('catch-error', inside('say "Skipping empty pile"'))).toContain('continue to the next pile');
    // "stop" in the handler, or a try around the whole loop, does not continue: no question.
    expect(answer('catch-error', inside('stop'))).toBeNull();
    expect(
      answer(
        'catch-error',
        `${head}try:\n    for each pile in piles:\n        go to pile\n${body('        ')}\non error:\n    say "Oops"`,
      ),
    ).toBeNull();
  });

  it('asks nothing when the answer depends on the world or the code is broken', () => {
    expect(buildCartPrediction('func-define', 'if hub is full:\n    go to warehouse')).toBeNull();
    expect(buildCartPrediction('func-define', 'for each pile in')).toBeNull();
  });
});
