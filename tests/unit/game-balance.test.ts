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

  it('controls Floodlight power and night lighting via if is_night: turn on / else: turn off', () => {
    const { w } = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    const farm = w.addBuilding('farm', 16, 32, 0, 'operational');
    const lamp = w.addBuilding('lamp', 20, 32, 0, 'operational');
    const code = 'if is_night:\n    turn on\nelse:\n    turn off';

    // A fresh lamp has no rules: it stays ON day and night.
    expect(w.lampHasNightRule(lamp)).toBe(false);

    // Daytime (08:00): lamp switches OFF -> 0 kW draw
    w.setClockTo(8);
    const dayRes = w.runBuildingCode(lamp.id, code);
    expect(dayRes.ok).toBe(true);
    expect(lamp.switchedOff).toBe(true);
    expect(w.lampHasNightRule(lamp)).toBe(true);
    expect(w.isBuildingLit(farm)).toBe(true); // daylight

    // Nighttime (20:00): lamp switches ON -> farm is lit
    w.setClockTo(20);
    const nightRes = w.runBuildingCode(lamp.id, code);
    expect(nightRes.ok).toBe(true);
    expect(lamp.switchedOff).toBe(false);
    expect(w.isBuildingLit(farm)).toBe(true);

    // Explicitly switch lamp OFF at night -> farm becomes dark
    w.runBuildingCode(lamp.id, 'turn off');
    expect(lamp.switchedOff).toBe(true);
    expect(w.isBuildingLit(farm)).toBe(false);
  });

  it('decodes radio signals to unlock Scout and discovers Mechanic + Garage upgrades', () => {
    const { w } = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');

    // A powered Comm Tower only gets a signal at night.
    w.addBuilding('comms', -16, -12, 0, 'operational');
    w.addBuilding('substation', 26, -4, 0, 'operational');
    w.setClockTo(10);
    w.updatePower();
    expect(w.radioSignalReady()).toBe(false);
    w.setClockTo(21);
    w.updatePower();
    expect(w.radioSignalReady()).toBe(true);

    // First signal names the Scout; the word is shifted and the first word is in the reversed code.
    const sig = w.radioSignal();
    expect(sig.second).toBe('SCOUT');
    const first = w.completeRadioDecode();
    expect(first.firstTime).toBe(true);
    expect(first.profession).toBe('scout');
    expect(w.flags.has('scout_unlocked')).toBe(true);
    // One message per night; Nadia walks in at dawn, not at once.
    expect(w.radioSignalReady()).toBe(false);
    expect(w.settlers.some((s) => s.profession === 'scout')).toBe(false);
    w.setClockTo(6.2);
    for (let i = 0; i < 200; i++) w.tick();
    expect(w.settlers.some((s) => s.profession === 'scout')).toBe(true);

    // The next night brings a random core worker.
    w.setClockTo(21);
    w.updatePower();
    expect(w.radioSignalReady()).toBe(true);
    const second = w.completeRadioDecode();
    expect(second.firstTime).toBe(false);
    expect(['worker', 'engineer', 'farmer']).toContain(second.profession);

    // The hero walking past a site only gets a hint: Nadia does the searching.
    const mechPoi = w.explorationSites.find((p) => p.reward === 'mechanic')!;
    w.hero.x = mechPoi.x;
    w.hero.z = mechPoi.z;
    for (let i = 0; i < 25; i++) w.tick();
    expect(mechPoi.discovered).toBe(false);
    w.discoverSite(mechPoi);
    expect(mechPoi.discovered).toBe(true);
    expect(w.flags.has('bp-garage')).toBe(true);
    expect(w.flags.has('mechanic_unlocked')).toBe(true);

    // Buy Scout Buggy Turbo upgrade (costs 12 Materials)
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    hub.stock.materials = 20;
    expect(w.buyRoverUpgrade('turbo')).toBe(true);
    expect(w.roverUpgrades.turbo).toBe(true);
    expect(w.buyRoverUpgrade('turbo')).toBe(false); // already owned
  });

  it('delegates exploration to Nadia: orders return at once, results come in "when nadia returns:"', () => {
    const { w } = makeWorld();
    w.completeMinigame('hub');
    w.completeMinigame('generator');
    w.setClockTo(8);
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    const nadia = w.addSettler('Nadia', 'settler', 'p3-scout-female', hub.accessX, hub.accessZ + 3, true, 'scout');
    const tickFor = (sec: number, until: () => boolean) => {
      for (let i = 0; i < sec / 0.05; i++) {
        w.tick();
        if (until()) return true;
      }
      return false;
    };

    // Carts can't search any more.
    const m = w.machines[0];
    m.state = 'idle';
    const p = w.addProgram('Explore', 'explore next', [m.id]);
    w.assignProgram(m.id, p.id);
    w.runProgram(p.id);
    for (let i = 0; i < 10; i++) w.tick();
    expect(m.runtime?.error?.message).toContain('Only Nadia');

    // Unknown orders are caught while typing.
    expect(w.setOrders('nadia.explor("rail yard")').some((d) => d.message.includes('nadia.explore'))).toBe(true);

    // 1. explore: she sets off, and "say nadia.found" right after says "nothing".
    expect(w.setOrders('nadia.bring("scrap")\nnadia.explore("rail yard")\nsay nadia.found\n\nwhen nadia returns:\n    say nadia.found').filter((d) => d.severity === 'error')).toEqual([]);
    expect(w.runOrders().ok).toBe(true);
    for (let i = 0; i < 5; i++) w.tick();
    expect(w.scoutTrip).not.toBeNull();
    expect(w.ordersSaid[0]).toBe('nothing');

    // 2. she comes back with scrap and the handler reports what she found.
    const before = w.totalStock('materials');
    expect(tickFor(400, () => w.flags.has('nadia_when_returns'))).toBe(true);
    expect(w.flags.has('discovered_poi-scrap-nw')).toBe(true);
    expect(w.totalStock('materials')).toBeGreaterThan(before);
    expect(w.ordersSaid[w.ordersSaid.length - 1]).toBe('scrap');
    expect(nadia.carrying).toBeNull();

    // 3. the far valley is too far on foot...
    w.setOrders('nadia.explore("far valley")\nwhen nadia returns:\n    say nadia.found');
    w.runOrders();
    expect(tickFor(600, () => w.flags.has('nadia_trip_done') && !w.scoutTrip && w.scoutFound !== 'nothing')).toBe(true);
    expect(w.scoutFound).toBe('too far on foot');

    // ...until the Garage builds the Scout Truck.
    w.addBuilding('garage', 30, 20, 0, 'operational');
    w.addSettler('Jules', 'settler', 'p3-mechanic-punk', 30, 24, true, 'mechanic');
    hub.stock.materials = 40;
    hub.stock.repairKits = 6;
    expect(w.buildScoutVehicle().ok).toBe(true);
    w.runOrders();
    expect(tickFor(600, () => w.flags.has('discovered_poi-far-valley'))).toBe(true);
  }, 60_000);

  it('enforces solid collisions for both Scout Buggy and Hero against buildings, props, nodes, and trucks', () => {
    const { w } = makeWorld();
    const hub = w.buildings.find((b) => b.type === 'hub')!;
    const { hw, hd } = w.footprint(hub.type, hub.rotDeg);

    // 1. Scout Buggy WASD driving into Hub must NOT penetrate Hub footprint
    w.rover.mounted = true;
    w.rover.x = hub.x;
    w.rover.z = hub.z + hd + 3.5;
    w.rover.yaw = Math.PI; // facing -Z directly into Hub
    w.roverInput.x = 0;
    w.roverInput.z = -1;
    for (let i = 0; i < 40; i++) w.tick();
    expect(w.rover.z).toBeGreaterThanOrEqual(hub.z + hd + 1.3);

    // 2. Scout Buggy WASD driving into a scrap pile must NOT pass through its core
    const scrap = w.nodes.find((n) => n.kind === 'materials' && n.amount > 0)!;
    w.rover.x = scrap.x;
    w.rover.z = scrap.z + 5;
    w.rover.yaw = Math.PI;
    w.rover.speed = 0;
    for (let i = 0; i < 40; i++) w.tick();
    expect(Math.hypot(w.rover.x - scrap.x, w.rover.z - scrap.z)).toBeGreaterThanOrEqual(2.7);

    // 3. Hero walking directly toward Hub center must be kept outside Hub footprint
    w.rover.mounted = false;
    w.roverInput.z = 0;
    w.hero.x = hub.x;
    w.hero.z = hub.z + hd + 2.0;
    w.hero.path = [{ x: hub.x, z: hub.z }];
    for (let i = 0; i < 40; i++) w.tick();
    expect(Math.abs(w.hero.x - hub.x) >= hw + 0.4 || Math.abs(w.hero.z - hub.z) >= hd + 0.4).toBe(true);
  });
});
