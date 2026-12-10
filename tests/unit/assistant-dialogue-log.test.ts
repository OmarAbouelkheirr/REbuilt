import { describe, expect, it } from 'vitest';
import { CampaignDirector, MISSIONS } from '../../src/game/content/missions';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { buildTerrainOracle } from '../../src/game/terrain';

function setup() {
  const w = createCampaignWorld(buildTerrainOracle());
  const d = new CampaignDirector();
  w.director = d;
  return { w, d };
}

describe('mission dialogue log', () => {
  it('records mission intro on startMission and keeps it after dialogue is skipped', () => {
    const { w } = setup();
    // Tick once to trigger mission 0 start
    w.tick();
    expect(w.missionDialogueLog.length).toBeGreaterThanOrEqual(1);
    const intro = MISSIONS[0].intro[0];
    expect(w.missionDialogueLog[0]).toEqual({ speaker: intro.speaker, text: intro.text });

    // Player skips active dialogue
    w.skipLine();
    expect(w.dialogue).toEqual([]);
    expect(w.missionDialogueLog[0]).toEqual({ speaker: intro.speaker, text: intro.text });
  });

  it('keeps only the last 20 lines (oldest first) via say()', () => {
    const { w } = setup();
    w.resetMissionDialogueLog();
    for (let i = 1; i <= 25; i++) {
      w.say([{ speaker: 'hub', text: `Line ${i}` }]);
    }
    expect(w.missionDialogueLog).toHaveLength(20);
    expect(w.missionDialogueLog[0]).toEqual({ speaker: 'hub', text: 'Line 6' });
    expect(w.missionDialogueLog[19]).toEqual({ speaker: 'hub', text: 'Line 25' });
  });

  it('resets when a new mission starts', () => {
    const { w, d } = setup();
    w.tick();
    w.say([{ speaker: 'mara', text: 'Old mission chatter' }]);
    expect(w.missionDialogueLog.some((l) => l.text === 'Old mission chatter')).toBe(true);

    // Jump to mission 1 and accept it
    d.s.missionIndex = 1;
    d.s.phase = 'offer';
    d.accept(w);

    expect(w.missionDialogueLog.some((l) => l.text === 'Old mission chatter')).toBe(false);
    const m1Intro = MISSIONS[1].intro[0];
    expect(w.missionDialogueLog[0]).toEqual({ speaker: m1Intro.speaker, text: m1Intro.text });
  });

  it('persists across serialize/restore and tolerates old saves without missionDialogueLog', () => {
    const { w } = setup();
    w.resetMissionDialogueLog([
      { speaker: 'hub', text: 'Signal online.' },
      { speaker: 'mara', text: 'Check the generator.' },
    ]);
    const saved = w.serialize();
    expect(saved.missionDialogueLog).toEqual([
      { speaker: 'hub', text: 'Signal online.' },
      { speaker: 'mara', text: 'Check the generator.' },
    ]);

    const { w: w2 } = setup();
    w2.restore(saved);
    expect(w2.missionDialogueLog).toEqual([
      { speaker: 'hub', text: 'Signal online.' },
      { speaker: 'mara', text: 'Check the generator.' },
    ]);

    // Backwards compatibility with older saves lacking missionDialogueLog
    const legacySave = { ...saved };
    delete legacySave.missionDialogueLog;
    w2.restore(legacySave);
    expect(w2.missionDialogueLog).toEqual([]);
  });
});
