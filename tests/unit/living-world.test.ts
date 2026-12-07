import { describe, expect, it } from 'vitest';
import { LivingWorldSim } from '../../src/sim/sandboxWorld';
import { PHASE2_WORLD_PREVIEW_PLACEMENTS } from '../../src/world/phase2Placements';
import { buildLivingWorldWalkGrid } from '../../src/world/walkabilityBuilder';

describe('REBOOT Living World Simulation & A* Pathfinding', () => {
  it('routes cleanly around buildings and obstacles with all 16 distinct character variants active', () => {
    const grid = buildLivingWorldWalkGrid();
    const sim = new LivingWorldSim(grid, PHASE2_WORLD_PREVIEW_PLACEMENTS);

    const uniqueAssets = new Set(sim.units.map((u) => u.assetId));
    expect(sim.units.length).toBeGreaterThanOrEqual(16);
    expect(uniqueAssets.size).toBeGreaterThanOrEqual(16);
    expect(sim.vehicles.length).toBeGreaterThanOrEqual(4);
    expect(sim.buildings.length).toBe(PHASE2_WORLD_PREVIEW_PLACEMENTS.length);

    // Command Hero to move around Central Hub building to north-east plaza
    const moved = sim.commandMove('hero-1', 20, -10, true);
    expect(moved).toBe(true);
    const hero = sim.getUnit('hero-1')!;
    expect(hero.path.length).toBeGreaterThan(0);
    expect(hero.isRunning).toBe(true);

    // Step simulation cleanly for 10 seconds (200 ticks at 20 Hz)
    for (let i = 0; i < 200; i++) {
      sim.advanceFrame(0.05);
    }
    expect(Math.hypot(hero.x - 20, hero.z - -10)).toBeLessThan(1.5);
  });

  it('produces real world state changes for building toggles, props, and character greetings', () => {
    const grid = buildLivingWorldWalkGrid();
    const sim = new LivingWorldSim(grid, PHASE2_WORLD_PREVIEW_PLACEMENTS);

    const gen = sim.getBuilding('w-power-1')!;
    expect(gen.state).toBe('operational');
    sim.toggleBuildingState('w-power-1');
    expect(gen.state).toBe('standby');

    const flood = sim.getProp('prop-tool-flood-1')!;
    expect(flood.active).toBe(true);
    sim.togglePropActive('prop-tool-flood-1');
    expect(flood.active).toBe(false);

    // Command Hero to greet Technician
    const talked = sim.commandTalkToUnit('hero-1', 'crew-builder-f');
    expect(talked).toBe(true);
  });
});
