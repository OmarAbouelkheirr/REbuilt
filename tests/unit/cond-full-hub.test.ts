import { describe, expect, it } from 'vitest';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { buildTerrainOracle } from '../../src/game/terrain';
import { TICK_SECONDS } from '../../src/game/sim/world';

/** Conditions must complete on the real outcome: an unguarded drop into a full Hub never counts. */
describe('conditions objective outcome', () => {
  function play(source: string) {
    const w = createCampaignWorld(buildTerrainOracle());
    const m = w.machines.find((x) => x.name === 'Hauler')!;
    m.state = 'idle';
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    hub.state = 'operational';
    hub.stock.materials += 1000;
    const p = w.addProgram('t', source, [m.id]);
    expect(w.runProgram(p.id).ok).toBe(true);
    for (let t = 0; t < 120; t += TICK_SECONDS) w.tick(TICK_SECONDS);
    return { w, m };
  }

  it('does not count a check that still drops into the full Hub', () => {
    const { w } = play(
      'go to scrap pile\npick up materials\ngo to hub\nif hub is full:\n    say "full"\ndrop all',
    );
    expect(w.flags.has('cond_handled_full_hub')).toBe(false);
  });

  it('counts a guarded drop that waits instead of crashing', () => {
    const { w, m } = play(
      'go to scrap pile\npick up materials\ngo to hub\nif hub is full:\n    wait 3 seconds\nelse:\n    drop all',
    );
    expect(m.runtime?.error).toBeFalsy();
    expect(w.flags.has('cond_handled_full_hub')).toBe(true);
  });
});
