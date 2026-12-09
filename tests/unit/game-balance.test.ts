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

  it('applies day/night cycle to solar output (full +25 kW day, 0 kW night) and charges/discharges Battery Banks', () => {
    const { w } = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    w.addBuilding('solar', 4, 32, 0, 'operational');
    w.addBuilding('substation', 14, 32, 0, 'operational');

    // Daytime (12:00): 60 kW generator + 25 kW solar = 85 kW, surplus charges Battery Bank
    w.time = BALANCE.dayNightSeconds * 0.25; // 06:00 + 6h = 12:00
    w.updatePower(10);
    expect(w.power.produced).toBe(85);
    expect(w.power.batteryCap).toBe(BALANCE.batteryCapacityPerBank);
    expect(w.power.batteryStored).toBeGreaterThan(0);
    expect(w.power.batteryFlowKw).toBeGreaterThan(0);

    // Add heavy load (demand > 60 kW generator alone) and switch to Nighttime (00:00)
    w.addBuilding('workshop', 24, 32, 0, 'operational');
    w.addBuilding('workshop', 34, 32, 0, 'operational');
    w.addBuilding('workshop', 44, 32, 0, 'operational');
    w.addBuilding('workshop', 54, 32, 0, 'operational'); // Hub 10 + 4*15 = 70 kW > 60 kW
    w.time = BALANCE.dayNightSeconds * 0.75; // 00:00 (night: solar = 0 kW)
    const beforeNight = w.power.batteryStored;
    w.updatePower(2);
    expect(w.power.demand).toBe(70);
    expect(w.power.produced).toBe(70); // 60 kW generator + 10 kW battery discharge
    expect(w.power.batteryFlowKw).toBeLessThan(0);
    expect(w.power.batteryStored).toBeLessThan(beforeNight);
  });

  it('uses smart load shedding priority (Hub & Water stay powered before Workshop during blackout)', () => {
    const { w } = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const pump = w.addBuilding('water', 4, 32, 0, 'operational');
    // Add 5 workshops (5 * 15 = 75 kW) -> total demand = 10 + 8 + 75 = 93 kW > 60 kW generator
    const workshops = [0, 1, 2, 3, 4].map((i) =>
      w.addBuilding('workshop', 16 + i * 12, 32, 0, 'operational'),
    );
    w.updatePower(1);
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    expect(hub.powered).toBe(true);
    expect(pump.powered).toBe(true);
    expect(workshops.some((ws) => !ws.powered)).toBe(true);
  });

  it('persists batteryStored across Save/Load and exposes battery_percent and is_night to REBOOT Script', () => {
    const { w } = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    w.addBuilding('solar', 4, 32, 0, 'operational');
    w.addBuilding('substation', 14, 32, 0, 'operational');
    w.time = BALANCE.dayNightSeconds * 0.25; // 12:00 daytime
    w.updatePower(20);
    const savedStored = w.power.batteryStored;
    expect(savedStored).toBeGreaterThan(0);

    // Save & restore into a fresh world
    const snapshot = w.serialize();
    const { w: w2 } = makeWorld();
    w2.restore(snapshot);
    expect(w2.power.batteryStored).toBeCloseTo(savedStored, 2);

    // Verify REBOOT Script parses and evaluates battery_percent & is_night
    const workshop = w2.addBuilding('workshop', 24, 32, 0, 'operational');
    w2.time = BALANCE.dayNightSeconds * 0.75; // 00:00 nighttime
    w2.updatePower(0);
    const res = w2.runBuildingCode(
      workshop.id,
      'if is_night and battery_percent > 0:\n    say "night battery ok"\n',
    );
    expect(res.ok).toBe(true);
    expect(w2.logs.some((l) => l.message.includes('night battery ok'))).toBe(true);
  });

  it('supports mounting, WASD driving, field scanning, and saving the personal Scout SUV', () => {
    const { w } = makeWorld();
    // Place hero right next to parked Scout SUV and mount
    w.hero.x = w.rover.x + 1;
    w.hero.z = w.rover.z;
    expect(w.toggleRover()).toBe('mounted');
    expect(w.rover.mounted).toBe(true);

    // Drive forward with WASD input
    const startX = w.rover.x;
    const startZ = w.rover.z;
    w.roverInput.x = 1;
    for (let i = 0; i < 20; i++) w.tick();
    expect(Math.hypot(w.rover.x - startX, w.rover.z - startZ)).toBeGreaterThan(2);
    expect(w.hero.x).toBeCloseTo(w.rover.x, 4);

    // Fire Field Scanner and confirm log entry
    w.roverScan();
    expect(w.logs.some((l) => l.source === 'Scout SUV' && l.message.includes('Field Scan'))).toBe(true);

    // Persist across Save/Load
    const snap = w.serialize();
    const { w: w2 } = makeWorld();
    w2.restore(snap);
    expect(w2.rover.mounted).toBe(true);
    expect(w2.rover.x).toBeCloseTo(w.rover.x, 2);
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
