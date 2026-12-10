import { describe, expect, it } from 'vitest';
import { OPENING_FILM } from '../../src/game/cinematic/opening';
import { eventsBetween, sampleActor, sampleCutscene, sampleNumber } from '../../src/game/cinematic/sample';
import type { Cutscene } from '../../src/game/cinematic/types';

const base: Cutscene = {
  id: 'test',
  duration: 10,
  shots: [
    { id: 'a', start: 0, end: 5 },
    { id: 'b', start: 5, end: 10 },
  ],
  camera: [
    { t: 0, v: { pos: [0, 1, 0], look: [0, 0, 10], fov: 40 } },
    { t: 5, v: { pos: [10, 1, 0], look: [0, 0, 10], fov: 40 } },
    { t: 5, v: { pos: [100, 5, 100], look: [0, 0, 0], fov: 50 } },
    { t: 10, v: { pos: [100, 5, 100], look: [0, 0, 0], fov: 50 } },
  ],
  clock: [
    { t: 0, v: 5 },
    { t: 10, v: 6 },
  ],
  hero: [
    { t: 0, x: 0, z: 0, clip: 'Walk_Loop' },
    { t: 4, x: 0, z: 8, clip: 'Interact', yaw: 1 },
  ],
  captions: [{ start: 1, end: 3, speaker: 'hero', text: 'hi' }],
  inserts: [],
  titleCards: [],
  black: [{ t: 0, v: 0 }],
  grade: [{ t: 0, v: 0 }],
  events: [
    { t: 2, sfx: 'boot' },
    { t: 6, sfx: 'scan' },
  ],
  districtCount: 2,
  districts: [{ t: 3, district: 1, on: false }],
  serverCount: 2,
  servers: [{ t: 3, server: 1, ok: false }],
  cityUntil: 5,
};

describe('cutscene evaluator', () => {
  it('interpolates keys linearly and with easing', () => {
    expect(sampleNumber(base.clock, 5)).toBeCloseTo(5.5);
    expect(
      sampleNumber(
        [
          { t: 0, v: 0, ease: 'inOut' },
          { t: 2, v: 1 },
        ],
        0.5,
      ),
    ).toBeCloseTo(0.15625);
    expect(sampleNumber(base.clock, -1)).toBe(5);
    expect(sampleNumber(base.clock, 99)).toBe(6);
  });

  it('makes a hard cut when two camera keys share a time', () => {
    expect(sampleCutscene(base, 4.99).camera.pos[0]).toBeCloseTo(9.98);
    expect(sampleCutscene(base, 5).camera.pos[0]).toBe(100);
  });

  it('walks the hero between keys, facing the way they move, then switches clip', () => {
    const mid = sampleActor(base.hero, 2);
    expect(mid).toMatchObject({ x: 0, z: 4, clip: 'Walk_Loop' });
    expect(mid.yaw).toBeCloseTo(0);
    expect(sampleActor(base.hero, 6)).toMatchObject({ x: 0, z: 8, clip: 'Interact', yaw: 1 });
  });

  it('holds one still camera per shot with reduced motion', () => {
    const a = sampleCutscene(base, 0.5, { reducedMotion: true }).camera.pos;
    const b = sampleCutscene(base, 4.5, { reducedMotion: true }).camera.pos;
    expect(a).toEqual(b);
  });

  it('shows captions only inside their window', () => {
    expect(sampleCutscene(base, 2).captions).toHaveLength(1);
    expect(sampleCutscene(base, 3).captions).toHaveLength(0);
  });

  it('switches districts and servers at their keys, and the set at cityUntil', () => {
    const before = sampleCutscene(base, 2.9);
    expect(before.districtsOn).toEqual([true, true]);
    expect(before.serversOk).toEqual([true, true]);
    expect(before.onCity).toBe(true);
    const after = sampleCutscene(base, 5);
    expect(after.districtsOn).toEqual([true, false]);
    expect(after.serversOk).toEqual([true, false]);
    expect(after.onCity).toBe(false);
  });

  it('moves the map message from start to end of its window', () => {
    const cs: Cutscene = {
      ...base,
      inserts: [
        { start: 0, end: 10, kind: 'map', title: 'map', messages: [{ start: 2, end: 4, server: 1 }] },
      ],
    };
    expect(sampleCutscene(cs, 1).message).toBeNull();
    expect(sampleCutscene(cs, 3).message).toEqual({ server: 1, p: 0.5 });
    expect(sampleCutscene(cs, 4.5).message).toBeNull();
  });

  it('fires each event once as time moves forward', () => {
    const steps = [0, 1.9, 2, 2.1, 5.9, 6.5, 10];
    const fired = steps.slice(1).flatMap((t, i) => eventsBetween(base, steps[i], t).map((e) => e.sfx));
    expect(fired).toEqual(['boot', 'scan']);
    expect(eventsBetween(base, 3, 3)).toEqual([]);
  });
});

describe('opening film data', () => {
  it('has ordered keys, shots that cover the film, and readable captions', () => {
    const f = OPENING_FILM;
    for (const track of [f.camera, f.clock, f.black, f.grade, f.hero]) {
      for (let i = 1; i < track.length; i++) expect(track[i].t).toBeGreaterThanOrEqual(track[i - 1].t);
    }
    expect(f.shots[0].start).toBe(0);
    expect(f.shots.at(-1)!.end).toBe(f.duration);
    for (let i = 1; i < f.shots.length; i++) expect(f.shots[i].start).toBe(f.shots[i - 1].end);
    for (const c of f.captions) {
      const words = c.text.split(/\s+/).length;
      expect(c.end - c.start, c.text).toBeGreaterThanOrEqual(words / 3);
    }
  });

  it('takes the city down one server and one district at a time, all before the valley', () => {
    const f = OPENING_FILM;
    const crashT = f.servers.map((s) => s.t);
    expect(crashT).toEqual([...crashT].sort((a, b) => a - b));
    expect(f.districts.map((d) => d.t)).toEqual(crashT);
    expect(Math.max(...crashT)).toBeLessThan(f.cityUntil);
    const mid = sampleCutscene(f, 10);
    expect(mid.onCity).toBe(true);
    expect(mid.serversOk.every(Boolean)).toBe(true);
    const end = sampleCutscene(f, f.cityUntil - 0.1);
    expect(end.serversOk.some(Boolean)).toBe(false);
    expect(end.districtsOn.some(Boolean)).toBe(false);
    // Each crash is preceded by the empty message reaching that server.
    const map = f.inserts.find((i) => i.messages)!;
    for (const s of f.servers)
      expect(map.messages!.some((m) => m.server === s.server && m.end === s.t)).toBe(true);
  });

  it('ends at gameplay light and colour, with the hero at the Hub panel', () => {
    const end = sampleCutscene(OPENING_FILM, OPENING_FILM.duration);
    expect(end.hour).toBeCloseTo(6);
    expect(end.grade).toBe(0);
    expect(end.black).toBe(0);
    expect(end.hero.clip).toBe('Idle_Loop');
  });
});
