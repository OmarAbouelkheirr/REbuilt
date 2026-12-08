import { describe, expect, it } from 'vitest';
import { CampaignDirector } from '../../src/game/content/missions';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { BALANCE } from '../../src/game/sim/defs';
import { buildTerrainOracle } from '../../src/game/terrain';

function makeWorld() {
  const w = createCampaignWorld(buildTerrainOracle());
  const d = new CampaignDirector();
  w.director = d;
  return { w, d };
}

describe('Phase 4 systems depth & balance', () => {
  it('scales food yield realistically (1 farm for 3-4 settlers, 2 for 8-10, 3-4 for 15+)', () => {
    const farmPerDay = 2 * BALANCE.waterSuppliesPerWorkerPerDay; // 2 workers per farm
    const perSettler = BALANCE.supplyPerSettlerPerDay;
    expect(farmPerDay / perSettler).toBeGreaterThanOrEqual(4);
    expect(farmPerDay / perSettler).toBeLessThan(5);
    expect((2 * farmPerDay) / perSettler).toBeGreaterThanOrEqual(8);
    expect((4 * farmPerDay) / perSettler).toBeGreaterThanOrEqual(16);
  });

  it('models water as a capacity network and reduces pressure when overloaded', () => {
    const { w } = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const pump = w.addBuilding('water', 4, 32, 0, 'operational');
    w.updatePower();
    expect(w.water.produced).toBe(BALANCE.waterPumpBaseCapacity);

    // Add 2 farms (demand = 16 > 8 produced -> pressure drops to 0.5)
    w.addBuilding('farm', 16, 32, 0, 'operational');
    w.addBuilding('farm', 28, 32, 0, 'operational');
    w.updatePower();
    expect(w.water.demand).toBe(16);
    expect(w.water.pressure).toBeCloseTo(0.5, 2);

    // Staff the pump -> capacity rises to 20 -> pressure recovers to 1.0
    const s = w.addSettler('Worker', 'mara', 'p3-worker-builder-female', pump.accessX, pump.accessZ);
    s.task = { kind: 'work', buildingId: pump.id };
    w.updatePower();
    expect(w.water.produced).toBe(BALANCE.waterPumpBaseCapacity + BALANCE.waterPumpWorkerBonus);
    expect(w.water.pressure).toBe(1);
  });

  it('applies day/night cycle to solar output (full 06:00-18:00, 25% at night)', () => {
    const { w } = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    w.addBuilding('solar', 4, 32, 0, 'operational');

    // Daytime (12:00)
    w.time = BALANCE.daySeconds * 0.25; // 06:00 + 6h = 12:00
    w.updatePower();
    expect(w.power.produced).toBe(80); // 60 generator + 20 solar

    // Nighttime (00:00)
    w.time = BALANCE.daySeconds * 0.75; // 06:00 + 18h = 24:00 (00:00)
    w.updatePower();
    expect(w.power.produced).toBe(60 + 20 * BALANCE.solarNightFactor);
  });

  it('enables farm/workshop buffers from Chapter 5+ and pauses production when buffer is full', () => {
    const { w, d } = makeWorld();
    // Chapter 1: logistics buffers off
    expect(w.logisticsEnabled()).toBe(false);

    // Chapter 5: logistics buffers on
    d.s.missionIndex = 4; // Chapter 5
    d.s.phase = 'active';
    expect(w.logisticsEnabled()).toBe(true);

    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const pump = w.addBuilding('water', 4, 32, 0, 'operational');
    const farm = w.addBuilding('farm', 16, 32, 0, 'operational');
    const wp = w.addSettler('PumpOp', 'teo', 'p3-worker-technician', pump.accessX, pump.accessZ);
    wp.task = { kind: 'work', buildingId: pump.id };
    const wf = w.addSettler('Farmer', 'mara', 'p3-worker-builder-female', farm.accessX, farm.accessZ);
    wf.task = { kind: 'work', buildingId: farm.id };
    w.updatePower();

    // Fill farm output buffer to cap -> production should not exceed bufferCapacity
    farm.stock.supplies = BALANCE.bufferCapacity;
    farm.produce = 2;
    for (let i = 0; i < 40; i++) w.tick();
    expect(farm.stock.supplies).toBe(BALANCE.bufferCapacity);
  });
});
