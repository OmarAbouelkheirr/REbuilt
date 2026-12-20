import { describe, expect, it } from 'vitest';
import { migrateDirectorState, MISSIONS } from '../../src/game/content/missions';

describe('save v1 -> v2 migration', () => {
  it('keeps old Chapter 1 progress inside new Chapter 1 steps 1-2', () => {
    const out = migrateDirectorState({ missionIndex: 0, objectiveIndex: 1, done: ['gather-hub'] }, 1);
    expect(out.missionIndex).toBe(0);
    expect(out.objectiveIndex).toBe(1);
    expect(out.done).toEqual(['gather-hub']);
  });

  it('maps old Chapter 2 progress to new Chapter 1 steps 3-4 with hub steps marked done', () => {
    const out = migrateDirectorState({ missionIndex: 1, objectiveIndex: 1, done: ['gather-gen'] }, 1);
    expect(out.missionIndex).toBe(0);
    expect(out.objectiveIndex).toBe(3);
    expect(out.done).toContain('gather-hub');
    expect(out.done).toContain('boot-hub');
    expect(out.done).toContain('gather-gen');
  });

  it('shifts old Chapters 3-6 down by one (new Ch2-Ch5)', () => {
    expect(migrateDirectorState({ missionIndex: 2, objectiveIndex: 2 }, 1)).toMatchObject({
      missionIndex: 1,
      objectiveIndex: 2,
    });
    expect(migrateDirectorState({ missionIndex: 3, objectiveIndex: 1 }, 1)).toMatchObject({
      missionIndex: 2,
      objectiveIndex: 1,
    });
    expect(migrateDirectorState({ missionIndex: 4, objectiveIndex: 0 }, 1)).toMatchObject({
      missionIndex: 3,
      objectiveIndex: 0,
    });
    expect(migrateDirectorState({ missionIndex: 5, objectiveIndex: 3 }, 1)).toMatchObject({
      missionIndex: 4,
      objectiveIndex: 3,
    });
  });

  it('merges old logs chapter (6) into the end of new Chapter 5 (index 4)', () => {
    const out = migrateDirectorState({ missionIndex: 6, objectiveIndex: 1, done: ['open-report'] }, 1);
    expect(out.missionIndex).toBe(4);
    expect(out.objectiveIndex).toBe(6);
    expect(out.done).toContain('func-return');
    expect(out.done).toContain('open-report');
  });

  it('shifts old Ch7/Ch8/radio/explore down by two to new Ch6-Ch9 and keeps free play', () => {
    expect(migrateDirectorState({ missionIndex: 7, objectiveIndex: 0 }, 1).missionIndex).toBe(5);
    expect(migrateDirectorState({ missionIndex: 8, objectiveIndex: 0 }, 1).missionIndex).toBe(6);
    expect(migrateDirectorState({ missionIndex: 9, objectiveIndex: 0 }, 1).missionIndex).toBe(7);
    expect(migrateDirectorState({ missionIndex: 10, objectiveIndex: 0 }, 1).missionIndex).toBe(8);
    expect(migrateDirectorState({ missionIndex: 11, objectiveIndex: 0 }, 1).missionIndex).toBe(MISSIONS.length);
  });

  it('leaves v2 saves untouched', () => {
    const input = { missionIndex: 4, objectiveIndex: 2, done: ['program-workshop'] };
    expect(migrateDirectorState(input, 2)).toBe(input);
  });

  it('appending final mandatory request objectives does not shift migrated indices or auto-complete them', () => {
    // Old Ch2 step 1 -> new Ch1 index 3 (start-gen), and Chapter 1 has no mandatory request objective.
    const ch1 = migrateDirectorState({ missionIndex: 1, objectiveIndex: 1, done: ['gather-gen'] }, 1);
    expect(ch1.missionIndex).toBe(0);
    expect(ch1.objectiveIndex).toBe(3);
    expect(MISSIONS[0].objectives).toHaveLength(4);
    expect(MISSIONS[0].objectives[3].id).toBe('start-gen');
    expect(ch1.done).not.toContain('request-gen-startup');

    // Old logs chapter step 1 -> new Ch5 index 6 (log-machine), NOT index 8 (request-two-carts).
    const ch5 = migrateDirectorState({ missionIndex: 6, objectiveIndex: 1, done: ['open-report'] }, 1);
    expect(ch5.missionIndex).toBe(4);
    expect(ch5.objectiveIndex).toBe(6);
    expect(MISSIONS[4].objectives[6].id).toBe('log-machine');
    expect(MISSIONS[4].objectives[8].id).toBe('request-two-carts');
    expect(ch5.done).not.toContain('request-two-carts');

    // Chapters 2..9 keep request-* at the end of every chapter.
    for (let m = 1; m < MISSIONS.length; m++) {
      const last = MISSIONS[m].objectives[MISSIONS[m].objectives.length - 1];
      expect(last.id.startsWith('request-')).toBe(true);
    }
  });
});
