import { describe, expect, it } from 'vitest';
import { CART1_SHUFFLED } from '../../src/game/content/scenario';
import { sourceToCards } from '../../src/game/ui/editors/cards';
import { checkCards, machineSays, nudgeFor } from '../../src/game/ui/concepts/lessons';

const steps = (src: string) => sourceToCards(src)!.steps;
const SOLVED = 'go to scrap pile\npick up materials\ngo to hub\ndrop all';

describe('card lesson checks', () => {
  it('flags the first card Cart-1 cannot do, with a plain reason', () => {
    const c = checkCards(steps(CART1_SHUFFLED));
    expect(c.bad).toBe(0);
    expect(c.reason).toMatch(/hands are empty/);
    expect(c.marks).toEqual(['bad', null, null, null]);
  });

  it('accepts the solved order and knows it delivers', () => {
    const c = checkCards(steps(SOLVED));
    expect(c.bad).toBe(-1);
    expect(c.delivers).toBe(true);
    expect(c.marks.every((m) => m === 'ok')).toBe(true);
  });

  it('catches picking up away from a pile and dropping on the pile', () => {
    expect(checkCards(steps('go to hub\npick up materials')).reason).toMatch(/nothing to pick up at the hub/);
    expect(checkCards(steps('go to scrap pile\npick up materials\ndrop all')).reason).toMatch(
      /back on the pile/,
    );
    expect(checkCards(steps('go to scrap pile\npick up materials')).reason).toMatch(/never drops/);
  });

  it('points the arrow the way that fixes the bad card', () => {
    expect(nudgeFor(steps(CART1_SHUFFLED))).toBe(1);
    expect(nudgeFor(steps('go to scrap pile\ngo to hub\npick up materials\ndrop all'))).toBe(-1);
    expect(nudgeFor(steps(SOLVED))).toBe(0);
  });

  it('lets Cart-1 explain its error in its own words', () => {
    expect(machineSays('Cart-1 has nothing to drop.')).toMatch(/hands are empty/);
  });
});
