import { afterEach, describe, expect, it } from 'vitest';
import { setLocale, t } from '../../src/game/i18n';
import { fixBidi } from '../../src/game/i18n/bidi';

const show = (s: string) => s.replace(/\u200e/g, '<L>').replace(/\u200f/g, '<R>');

describe('bidi marks in Arabic sentences', () => {
  afterEach(() => setLocale('en'));

  it('keeps code calls, quoted code and signed numbers in one piece', () => {
    expect(show(fixBidi('وابعت نتيجتها لـ haul()'))).toBe('<R>وابعت نتيجتها لـ haul()<L>');
    expect(show(fixBidi('جوه "repeat 4 times:" بس'))).toContain('<L>"repeat 4 times:<L>"<L>');
    expect(show(fixBidi('ألواح (+25 kW بالنهار)'))).toContain('(<L>+<L>25 kW');
    expect(show(fixBidi('كهربا 10 kW'))).toBe('<R>كهربا <L>10 kW');
  });

  it('starts sentences that open with an English name on the right', () => {
    expect(show(fixBidi('Cart-2 عطلانة'))).toBe('<R>Cart-2 عطلانة');
  });

  it('leaves plain Arabic, code and English alone', () => {
    for (const s of ['شغّل الكود.', 'haul(source, dest)', 'Press Run']) expect(fixBidi(s)).toBe(s);
    expect(t('x.missing', { n: 2 }, 'Call haul() {n}')).toBe('Call haul() 2');
  });
});
