import { describe, expect, it } from 'vitest';
import { ProactiveCoach } from '../../src/game/assistant/proactiveCoach';

describe('ProactiveCoach', () => {
  it('nudges after 2 consecutive failed runs with unchanged code', () => {
    const coach = new ProactiveCoach({ cooldownMs: 60_000 });
    const first = coach.recordProgramRun({
      objectiveKey: 'ch4-1',
      owner: 'Cart-1',
      source: 'move to hub',
      errorKey: '1:Unknown command',
      errorLine: 1,
      now: 1_000,
    });
    expect(first).toBeNull();

    const second = coach.recordProgramRun({
      objectiveKey: 'ch4-1',
      owner: 'Cart-1',
      source: 'move to hub',
      errorKey: '1:Unknown command',
      errorLine: 1,
      now: 5_000,
    });
    expect(second?.reason).toBe('unchanged_failed_run');
    expect(second?.line).toBe(1);
    expect(second?.promptAr).toContain('سطر 1');
    expect(second?.promptEn).toContain('line 1');
  });

  it('nudges after 3 repeated identical errors even when the player edits other lines', () => {
    const coach = new ProactiveCoach({ cooldownMs: 60_000 });
    expect(
      coach.recordProgramRun({
        objectiveKey: 'ch4-2',
        owner: 'Cart-1',
        source: 'set x to 0\nmove to hub',
        errorKey: '2:Unknown command',
        errorLine: 2,
        now: 1_000,
      }),
    ).toBeNull();
    expect(
      coach.recordProgramRun({
        objectiveKey: 'ch4-2',
        owner: 'Cart-1',
        source: 'set x to 1\nmove to hub',
        errorKey: '2:Unknown command',
        errorLine: 2,
        now: 2_000,
      }),
    ).toBeNull();
    const third = coach.recordProgramRun({
      objectiveKey: 'ch4-2',
      owner: 'Cart-1',
      source: 'set x to 2\nmove to hub',
      errorKey: '2:Unknown command',
      errorLine: 2,
      now: 3_000,
    });
    expect(third?.reason).toBe('repeated_error');
    expect(third?.line).toBe(2);
  });

  it('nudges after 3 clean runs on the same objective without advancing', () => {
    const coach = new ProactiveCoach({ cooldownMs: 60_000 });
    for (let i = 1; i <= 2; i++) {
      expect(
        coach.recordProgramRun({
          objectiveKey: 'ch4-1',
          owner: 'Cart-1',
          source: `repeat ${i} times:\n  go to hub`,
          errorKey: null,
          now: i * 1_000,
        }),
      ).toBeNull();
    }
    const third = coach.recordProgramRun({
      objectiveKey: 'ch4-1',
      owner: 'Cart-1',
      source: 'repeat 3 times:\n  go to hub',
      errorKey: null,
      now: 3_000,
    });
    expect(third?.reason).toBe('no_progress_runs');
  });

  it('nudges when idle inside a code lesson with an open editor, never when chat is open', () => {
    const coach = new ProactiveCoach({ idleMs: 75_000, cooldownMs: 60_000 });
    expect(
      coach.checkIdle({
        objectiveKey: 'ch4-1',
        inCodeLesson: true,
        hasOpenEditor: true,
        assistantOpen: false,
        now: 10_000,
      }),
    ).toBeNull();
    // Still below threshold
    expect(
      coach.checkIdle({
        objectiveKey: 'ch4-1',
        inCodeLesson: true,
        hasOpenEditor: true,
        assistantOpen: false,
        now: 80_000,
      }),
    ).toBeNull();
    // Crossing threshold with chat open suppresses nudge and resets idle clock
    expect(
      coach.checkIdle({
        objectiveKey: 'ch4-1',
        inCodeLesson: true,
        hasOpenEditor: true,
        assistantOpen: true,
        now: 90_000,
      }),
    ).toBeNull();
    // Crossing threshold with chat closed triggers nudge
    const nudge = coach.checkIdle({
      objectiveKey: 'ch4-1',
      inCodeLesson: true,
      hasOpenEditor: true,
      assistantOpen: false,
      now: 170_000,
    });
    expect(nudge?.reason).toBe('idle_in_lesson');
  });

  it('respects dismiss per objective, cooldown, and clears on objective change or accept', () => {
    const coach = new ProactiveCoach({ cooldownMs: 120_000 });
    coach.recordProgramRun({
      objectiveKey: 'obj-a',
      owner: 'Cart-1',
      source: 'bad',
      errorKey: '1:err',
      now: 1_000,
    });
    const nudge = coach.recordProgramRun({
      objectiveKey: 'obj-a',
      owner: 'Cart-1',
      source: 'bad',
      errorKey: '1:err',
      now: 2_000,
    });
    expect(nudge).not.toBeNull();

    // Dismissing silences the rest of obj-a
    coach.dismiss();
    expect(coach.getSnapshot()).toBeNull();
    expect(
      coach.recordProgramRun({
        objectiveKey: 'obj-a',
        owner: 'Cart-1',
        source: 'bad2',
        errorKey: '1:err',
        now: 200_000,
      }),
    ).toBeNull();

    // Advancing to obj-b within cooldown still respects cooldown
    coach.syncObjective('obj-b', 10_000);
    coach.recordProgramRun({
      objectiveKey: 'obj-b',
      owner: 'Cart-1',
      source: 'bad',
      errorKey: '1:err',
      now: 11_000,
    });
    expect(
      coach.recordProgramRun({
        objectiveKey: 'obj-b',
        owner: 'Cart-1',
        source: 'bad',
        errorKey: '1:err',
        now: 12_000,
      }),
    ).toBeNull();

    // After cooldown expires on obj-b, nudge fires and accept() clears it
    const next = coach.recordProgramRun({
      objectiveKey: 'obj-b',
      owner: 'Cart-1',
      source: 'bad',
      errorKey: '1:err',
      now: 130_000,
    });
    expect(next?.objectiveKey).toBe('obj-b');
    const accepted = coach.accept();
    expect(accepted?.id).toBe(next?.id);
    expect(coach.getSnapshot()).toBeNull();
  });
});
