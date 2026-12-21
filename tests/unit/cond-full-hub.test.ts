import { describe, expect, it } from 'vitest';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { jumpToChapter } from '../../src/game/session';
import { useGame } from '../../src/game/store';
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

  it('fills the Hub to zero free space when entering the conditions lesson so a guarded drop succeeds', () => {
    jumpToChapter('3');
    const { world: w, director: dir } = useGame.getState();
    const hub = w!.buildings.find((b) => b.type === 'hub')!;
    const cart = w!.machines.find((m) => m.name === 'Hauler' || m.name === 'Cart-1')!;
    cart.state = 'idle';

    // Advance past loops & variables so variables.onDone queues fillHub.
    dir!.s.objectiveIndex = 1; // variables
    w!.flags.add('used_variables');
    w!.flags.add('machine_counted_deliveries');
    dir!.tick(w!, 0.1);
    // Tick once more while cart is idle so the queued conditions lesson applies fillHub.
    dir!.tick(w!, 0.1);

    expect(w!.freeSpace(hub)).toBe(0);

    const p = w!.addProgram(
      'guarded',
      'go to scrap pile\npick up materials\ngo to hub\nif hub is full:\n    stop\nelse:\n    drop all',
      [cart.id],
    );
    expect(w!.runProgram(p.id).ok).toBe(true);
    for (let t = 0; t < 120; t += TICK_SECONDS) {
      w!.tick(TICK_SECONDS);
      dir!.tick(w!, TICK_SECONDS);
    }
    expect(cart.runtime?.error).toBeFalsy();
    expect(w!.flags.has('cond_handled_full_hub')).toBe(true);
  });
});
