import { describe, expect, it } from 'vitest';
import { BEATS, BRIEF, FULL } from '../../src/presentation/beats';
import { SAY_SHORT } from '../../src/presentation/sayShort';

const talk = BRIEF.filter((b) => b.part !== 'احتياطي');
const seconds = (beats: typeof FULL) => beats.reduce((n, b) => n + b.seconds, 0);

describe('the short talk', () => {
  it('leaves the full talk as the default', () => {
    expect(BEATS).toBe(FULL);
  });

  it('takes about half the time of the full one', () => {
    expect(seconds(BRIEF) / seconds(FULL)).toBeLessThan(0.53);
  });

  it('keeps every section, in the same order', () => {
    const parts = (beats: typeof FULL) => [...new Set(beats.map((b) => b.part))];
    expect(parts(BRIEF)).toEqual(parts(FULL));
    const at = talk.map((b) => FULL.findIndex((f) => f.title === b.title));
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('uses all the words of its script', () => {
    expect(talk.map((b) => b.notes)).toEqual(Object.values(SAY_SHORT));
  });

  it('keeps the parts of the system behind the last slide', () => {
    const last = BRIEF.findIndex((b) => b.title === 'شكرًا');
    const parts = BRIEF.flatMap((b, i) => (b.scene === 'arch' && b.step > 0 ? [i] : []));
    expect(parts).toHaveLength(6);
    expect(Math.min(...parts)).toBeGreaterThan(last);
  });
});
