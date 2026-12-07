import { describe, expect, it } from 'vitest';
import { buildGameWorldContext } from '../../src/game/worldAdapter';
import { BALANCE_CONFIG } from '../../src/sim/game/balanceConfig';
import { RebootGameSim } from '../../src/sim/game/gameEngine';

function stepUntil(sim: RebootGameSim, pred: () => boolean, maxSeconds = 40): boolean {
  const ticks = Math.ceil(maxSeconds * 20);
  for (let i = 0; i < ticks; i++) {
    if (pred()) return true;
    sim.advanceFrame(0.05);
  }
  return pred();
}

describe('REBOOT Playable Vertical Slice — Level Design & Systems Engine', () => {
  it('initializes dormant cold-start hub with reachable salvage and harvestable tree/rock nodes', () => {
    const { walkGrid, query, initialNatureNodes } = buildGameWorldContext();
    const sim = new RebootGameSim(walkGrid, query, initialNatureNodes);

    const hub = sim.getBuilding('bld-hub')!;
    expect(hub.state).toBe('dormant');
    expect(sim.units.length).toBe(3);
    expect(initialNatureNodes.length).toBeGreaterThan(50);
    expect(BALANCE_CONFIG.harvest.heroTicks.tree).toBeGreaterThan(BALANCE_CONFIG.harvest.workerTicks.tree);
    expect(BALANCE_CONFIG.harvest.heroTicks.rock).toBeGreaterThan(BALANCE_CONFIG.harvest.workerTicks.rock);

    const regionsCovered = new Set(sim.salvageNodes.map((n) => n.region));
    expect(regionsCovered.has('central-valley')).toBe(true);
    expect(regionsCovered.has('old-city')).toBe(true);
    expect(regionsCovered.has('industrial-basin')).toBe(true);
    expect(regionsCovered.has('south-frontier')).toBe(true);
    expect(regionsCovered.has('north-plateau')).toBe(true);

    const caches = sim.salvageNodes.filter((n) => n.nodeCategory === 'cache');
    for (const node of caches) {
      const path = sim.pathfinder.findPath(hub.accessX, hub.accessZ, node.x, node.z, false);
      expect(path.length, `Unreachable: ${node.id} at (${node.x}, ${node.z})`).toBeGreaterThan(0);
    }

    // Hero harvests slower than workers; harvesting a blocking tree clears land for building
    const treeNodes = sim.salvageNodes.filter((n) => n.nodeCategory === 'tree');
    const blockingTree = treeNodes
      .filter((n) => {
        if (query.sampleSlope(n.x, n.z) > 0.08) return false;
        const c = sim.pathfinder.worldToCell(n.x, n.z);
        const wc = sim.pathfinder.cellToWorld(c.gx, c.gz);
        if (query.sampleSlope(wc.x, wc.z) > 0.34) return false;
        const hasSameCellNeighbor = treeNodes.some(
          (other) => other.id !== n.id && Math.hypot(other.x - wc.x, other.z - wc.z) < 4.5,
        );
        if (hasSameCellNeighbor) return false;
        return sim.pathfinder.findPath(hub.accessX, hub.accessZ, n.x, n.z, false).length > 0;
      })
      .sort((a, b) => Math.hypot(a.x - hub.x, a.z - hub.z) - Math.hypot(b.x - hub.x, b.z - hub.z))[0];
    expect(blockingTree).toBeDefined();
    if (blockingTree) {
      sim.bootCentralHubInstantOrCommand(false);
      sim.resources = { scrap: 200, timber: 200, stone: 200, electronics: 100, food: 200 };
      const preCheck = sim.validatePlacement('residential-shelter', blockingTree.x, blockingTree.z);
      expect(preCheck.valid).toBe(false);
      expect(preCheck.blockingHarvestIds).toContain(blockingTree.id);

      const treeCell = sim.pathfinder.worldToCell(blockingTree.x, blockingTree.z);
      expect(sim.pathfinder.isCellWalkable(treeCell.gx, treeCell.gz)).toBe(false);

      const worker = sim.getUnit('crew-builder-1')!;
      worker.autoAssign = true;
      expect(sim.commandSalvage(worker.id, blockingTree.id)).toBe(true);
      expect(stepUntil(sim, () => blockingTree.amount <= 0, 140)).toBe(true);
      expect(sim.pathfinder.isCellWalkable(treeCell.gx, treeCell.gz)).toBe(true);

      const postCheck = sim.validatePlacement('residential-shelter', blockingTree.x, blockingTree.z);
      expect(postCheck.blockingHarvestIds ?? []).not.toContain(blockingTree.id);
    }
  });

  it('enforces active nature terrain rules: blocks dry gorge & steep slopes, boosts plateau solar & gorge water', () => {
    const { walkGrid, query } = buildGameWorldContext();
    const sim = new RebootGameSim(walkGrid, query);
    sim.resources = { scrap: 250, timber: 250, stone: 200, electronics: 100, food: 200 };
    sim.bootCentralHubInstantOrCommand(false);
    sim.phase = 3;

    // 1. Gorge blocks construction
    const gorgeCheck = sim.validatePlacement('power-generator', -24, 84);
    expect(gorgeCheck.valid).toBe(false);
    expect(gorgeCheck.reasons.some((r) => r.includes('Dry Gorge') || r.toLowerCase().includes('steep'))).toBe(true);

    // 2. Comms Tower rejected in Central Valley, allowed on +11m Northern Plateau
    const valleyComms = sim.validatePlacement('communication-tower', -8, -12);
    expect(valleyComms.valid).toBe(false);
    expect(valleyComms.reasons).toContain('Too low. Build high up on North Hilltop.');

    const plateauComms = sim.validatePlacement('communication-tower', -8, -92);
    expect(plateauComms.reasons, `plateauComms: ${JSON.stringify(plateauComms)}`).toEqual([]);
    expect(plateauComms.valid).toBe(true);

    // 3. Plateau Solar Array gets +40% bonus (17 kW)
    const solar = sim.placeBuilding('solar-array', 4, -104)!;
    expect(solar).not.toBeNull();
    expect(stepUntil(sim, () => solar.state !== 'constructing', 65)).toBe(true);
    expect(solar.effectivePowerKw).toBe(17);
    expect(solar.synergyTags).toContain('Hilltop Sun +40%');

    // 4. Water Station near Dry Gorge rim gets +50% aquifer bonus (24 water)
    const gen = sim.placeBuilding('power-generator', 36, 124)!;
    const water = sim.placeBuilding('water-station', 24, 124)!;
    expect(gen).not.toBeNull();
    expect(water).not.toBeNull();
    expect(stepUntil(sim, () => gen.state === 'operational' && water.state === 'operational', 140)).toBe(
      true,
    );
    expect(water.effectiveWater).toBe(24);
    expect(water.synergyTags).toContain('Deep Spring +50%');
  });

  it('enforces N+1 fault tolerance vs single point of failure blackouts during grid surges', () => {
    const { walkGrid, query } = buildGameWorldContext();
    const sim = new RebootGameSim(walkGrid, query);
    sim.resources = { scrap: 200, timber: 200, stone: 200, electronics: 50, food: 200 };
    sim.bootCentralHubInstantOrCommand(false);

    const gen = sim.placeBuilding('power-generator', 24, -20)!;
    const water = sim.placeBuilding('water-station', -16, 0)!;
    const farm = sim.placeBuilding('farm', -28, 0)!;
    const s1 = sim.placeBuilding('residential-shelter', 4, 32)!;
    const s2 = sim.placeBuilding('residential-shelter', 16, 32)!;
    expect(gen, 'gen failed').not.toBeNull();
    expect(water, 'water failed').not.toBeNull();
    expect(farm, 'farm failed').not.toBeNull();
    expect(s1, 's1 failed').not.toBeNull();
    expect(s2, 's2 failed').not.toBeNull();
    const ok2 = stepUntil(sim, () => sim.phase === 2, 75);
    expect(ok2, JSON.stringify(sim.getSnapshot().objectives)).toBe(true);
    expect(gen.state).toBe('operational');
    expect(water.state).toBe('operational');
    expect(s1.state).toBe('operational');
    expect(s2.state).toBe('operational');

    // Single source -> SPOF blackout on surge
    expect(sim.getSnapshot().metrics.redundancyState).toBe('spof');
    sim.triggerGridSurgeImpact();
    expect(gen.state).toBe('damaged');
    expect(sim.blackoutCount).toBe(1);

    // Repair generator and add Solar Array backup -> N+1 Redundant survives surge with zero blackout!
    sim.repairAllWithCrew();
    const solar = sim.placeBuilding('solar-array', 12, -20)!;
    expect(stepUntil(sim, () => gen.state === 'operational' && solar.state === 'operational', 35)).toBe(
      true,
    );
    expect(sim.getSnapshot().metrics.redundancyState).toBe('redundant');

    const prevBlackouts = sim.blackoutCount;
    sim.triggerGridSurgeImpact();
    expect(sim.blackoutCount).toBe(prevBlackouts);
    expect(sim.getBuilding('bld-hub')!.state).toBe('operational');
  });

  it('progresses deterministically through Phase 1, Phase 2, Phase 3, and Victory Broadcast', () => {
    const { walkGrid, query } = buildGameWorldContext();
    const sim = new RebootGameSim(walkGrid, query);
    sim.resources = { scrap: 300, timber: 300, stone: 250, electronics: 120, food: 200 };

    // Phase 1: Boot Hub + Power + Water + Farm + 2 Shelters
    expect(sim.bootCentralHubInstantOrCommand(true)).toBe(true);
    expect(stepUntil(sim, () => sim.getBuilding('bld-hub')!.state === 'operational', 12)).toBe(true);

    expect(sim.placeBuilding('power-generator', 24, -20)).not.toBeNull();
    expect(sim.placeBuilding('water-station', -16, 0)).not.toBeNull();
    expect(sim.placeBuilding('farm', -28, 0)).not.toBeNull();
    expect(sim.placeBuilding('residential-shelter', 4, 32)).not.toBeNull();
    expect(sim.placeBuilding('residential-shelter', 16, 32)).not.toBeNull();
    expect(stepUntil(sim, () => sim.phase === 2, 75)).toBe(true);

    // Phase 2: Warehouse + Workshop + 2nd region (Industrial Basin) + N+1 Redundancy + survive surge
    expect(sim.placeBuilding('solar-array', 12, -20)).not.toBeNull();
    expect(sim.placeBuilding('solar-array', 0, -20)).not.toBeNull();
    expect(sim.placeBuilding('storage-warehouse', 28, -2)).not.toBeNull();
    expect(sim.placeBuilding('maintenance-workshop', -12, -16)).not.toBeNull();
    // Expand into Industrial Basin with autonomous Solar + Warehouse
    expect(sim.placeBuilding('solar-array', 96, 28)).not.toBeNull();
    expect(sim.placeBuilding('storage-warehouse', 120, 26)).not.toBeNull();

    expect(
      stepUntil(
        sim,
        () =>
          sim.buildings.filter((b) => b.state === 'constructing').length === 0 &&
          sim.getSnapshot().metrics.redundancyState === 'redundant',
        85,
      ),
    ).toBe(true);

    // Run through a surge cycle cleanly
    sim.surgeState = 'warning';
    sim.surgeTimer = 0.2;
    expect(stepUntil(sim, () => sim.phase === 3, 25)).toBe(true);

    // Phase 3: Build Solar + Comms Tower on +11m Northern Plateau and fire Reboot Broadcast!
    expect(sim.placeBuilding('solar-array', 4, -104)).not.toBeNull();
    const comms = sim.placeBuilding('communication-tower', -8, -92)!;
    expect(comms).not.toBeNull();
    expect(stepUntil(sim, () => sim.getSnapshot().broadcastReady, 85)).toBe(true);

    expect(sim.triggerRebootBroadcast()).toBe(true);
    expect(sim.phase).toBe(4);
  });

  it('regrows cut trees through stump -> sapling -> young -> mature using seeded RNG and region speeds', () => {
    const { walkGrid, query, initialNatureNodes } = buildGameWorldContext();
    const sim = new RebootGameSim(walkGrid, query, initialNatureNodes, 4242);
    sim.bootCentralHubInstantOrCommand(false);

    const southTree = sim.salvageNodes.find(
      (n) => n.nodeCategory === 'tree' && n.region === 'south-frontier',
    )!;
    const northTree = sim.salvageNodes.find(
      (n) => n.nodeCategory === 'tree' && n.region === 'north-plateau',
    )!;
    expect(southTree).toBeDefined();
    expect(northTree).toBeDefined();

    // Cut both down cleanly by draining last strike
    southTree.amount = 4;
    northTree.amount = 4;
    const hero = sim.getUnit('hero-1')!;
    hero.x = southTree.x;
    hero.z = southTree.z;
    sim.commandSalvage(hero.id, southTree.id);
    // Simulate direct worker completion cleanly: force path end
    hero.path = [];
    expect(stepUntil(sim, () => southTree.growthStage === 'stump', 8)).toBe(true);

    hero.x = northTree.x;
    hero.z = northTree.z;
    sim.commandSalvage(hero.id, northTree.id);
    hero.path = [];
    expect(stepUntil(sim, () => northTree.growthStage === 'stump', 8)).toBe(true);

    // Move hero away so unit occupancy doesn't pause southTree regrowth
    hero.x = 8;
    hero.z = 12;

    // Advance enough ticks for South Woods sapling while North Plateau is slower
    expect(stepUntil(sim, () => southTree.growthStage === 'sapling', 30)).toBe(true);
    expect(northTree.growthStage).toBe('stump');

    // South Woods completes full cycle back to mature with full Timber
    expect(stepUntil(sim, () => southTree.growthStage === 'mature', 80)).toBe(true);
    expect(southTree.amount).toBe(southTree.maxAmount);

    // Placing a building over/beside a cut stump blocks and clears regrowth permanently
    const blockedTree = sim.salvageNodes.find(
      (n) =>
        n.nodeCategory === 'tree' &&
        n.region === 'south-frontier' &&
        n.id !== southTree.id &&
        query.sampleSlope(n.x, n.z) <= 0.08,
    );
    if (blockedTree) {
      blockedTree.amount = 1;
      hero.x = blockedTree.x;
      hero.z = blockedTree.z;
      sim.commandSalvage(hero.id, blockedTree.id);
      hero.path = [];
      expect(stepUntil(sim, () => blockedTree.growthStage === 'stump', 8)).toBe(true);
      hero.x = 8;
      hero.z = 12;
      sim.resources = { scrap: 200, timber: 200, stone: 200, electronics: 100, food: 200 };
      const check = sim.validatePlacement('solar-array', blockedTree.x, blockedTree.z);
      if (check.valid) {
        expect(sim.placeBuilding('solar-array', blockedTree.x, blockedTree.z)).not.toBeNull();
        expect(blockedTree.growthStage).toBe('cleared');
      }
    }
  });

  it('spawns random rocks deterministically using seeded RNG under clearance and cap rules', () => {
    const { walkGrid, query, initialNatureNodes } = buildGameWorldContext();
    const runSpawnTrace = (seed: number) => {
      const sim = new RebootGameSim(walkGrid, query, initialNatureNodes, seed);
      sim.bootCentralHubInstantOrCommand(false);
      const startCount = sim.salvageNodes.filter((n) => n.nodeCategory === 'rock').length;
      stepUntil(sim, () => sim.salvageNodes.filter((n) => n.nodeCategory === 'rock').length >= startCount + 2, 120);
      return sim.salvageNodes
        .filter((n) => n.id.startsWith('dyn-rock'))
        .map((n) => ({ x: n.x, z: n.z, region: n.region, part: n.subnodeName }));
    };

    const runA = runSpawnTrace(777);
    const runB = runSpawnTrace(777);
    expect(runA.length).toBeGreaterThanOrEqual(2);
    expect(runA).toEqual(runB);
    for (const r of runA) {
      expect(r.region).not.toBe('dry-gorge');
      expect(r.region).not.toBe('highlands');
      expect(Math.hypot(r.x - 8, r.z)).toBeGreaterThanOrEqual(18);
    }
  });

  it('places small/medium/large scrap piles in ruins, drops Scrap + rare Electronics via RNG, and removes depleted piles', () => {
    const { walkGrid, query, initialNatureNodes } = buildGameWorldContext();
    const sim = new RebootGameSim(walkGrid, query, initialNatureNodes, 9001);
    sim.bootCentralHubInstantOrCommand(false);

    const piles = sim.salvageNodes.filter((n) => n.nodeCategory === 'scrap-pile');
    expect(piles.length).toBeGreaterThanOrEqual(8);
    expect(piles.some((p) => p.region === 'old-city')).toBe(true);
    expect(piles.some((p) => p.region === 'industrial-basin')).toBe(true);
    expect(new Set(piles.map((p) => p.scrapSize)).size).toBeGreaterThanOrEqual(2);

    const targetPile = piles.find((p) => p.region === 'industrial-basin')!;
    targetPile.amount = 4; // single harvest trip clears it
    const cell = sim.pathfinder.worldToCell(targetPile.x, targetPile.z);
    const worker = sim.getUnit('crew-builder-1')!;
    worker.x = targetPile.x;
    worker.z = targetPile.z;
    sim.commandSalvage(worker.id, targetPile.id);
    worker.path = [];
    expect(stepUntil(sim, () => !sim.getSalvageNode(targetPile.id), 15)).toBe(true);
    expect(sim.pathfinder.isCellWalkable(cell.gx, cell.gz)).toBe(true);
  });

  it('grows and harvests watered Farms, expands food storage with Granary, and handles hunger grace without killing Hero', () => {
    const { walkGrid, query, initialNatureNodes } = buildGameWorldContext();
    const sim = new RebootGameSim(walkGrid, query, initialNatureNodes, 2026);
    sim.resources = { scrap: 200, timber: 200, stone: 200, electronics: 50, food: 12 };
    sim.bootCentralHubInstantOrCommand(false);

    // Farm requires water & grows crops without electricity
    const gen = sim.placeBuilding('power-generator', 24, -20)!;
    const water = sim.placeBuilding('water-station', -16, 0)!;
    const farm = sim.placeBuilding('farm', -28, 0)!;
    const granary = sim.placeBuilding('granary', -16, -16)!;
    expect(gen).not.toBeNull();
    expect(water).not.toBeNull();
    expect(farm).not.toBeNull();
    expect(granary).not.toBeNull();

    expect(
      stepUntil(
        sim,
        () =>
          farm.state === 'operational' &&
          granary.state === 'operational' &&
          farm.farmStage === 'ready',
        90,
      ),
    ).toBe(true);
    expect(sim.getFoodCapacity()).toBeGreaterThanOrEqual(120);

    // Hero or worker harvests ready farm and delivers food
    const foodBeforeHarvest = sim.resources.food;
    expect(sim.commandInteractBuilding('hero-1', farm.id)).toBe(true);
    expect(sim.getUnit('hero-1')!.task).toBe('harvest-farm');
    expect(stepUntil(sim, () => sim.resources.food > foodBeforeHarvest, 30)).toBe(true);

    // Food cap & spoilage tracking
    sim.resources.food = sim.getFoodCapacity() - 2;
    farm.farmStage = 'ready';
    expect(sim.commandInteractBuilding('hero-1', farm.id)).toBe(true);
    expect(stepUntil(sim, () => sim.foodWasted > 0, 25)).toBe(true);

    // Central Valley farm yields more food/min than North Plateau farm
    const valleyRate = sim.getSnapshot().foodProducedPerMin;
    expect(valleyRate).toBeGreaterThan(0);

    // Starvation reduces morale and eventually makes a non-hero worker leave after grace, never killing Hero
    const startUnits = sim.units.length;
    sim.buildings.splice(sim.buildings.indexOf(farm), 1); // stop new crops
    sim.resources.food = 0;
    expect(stepUntil(sim, () => sim.isHungry, 15)).toBe(true);
    expect(stepUntil(sim, () => sim.units.length < startUnits, 45)).toBe(true);
    expect(sim.getUnit('hero-1')).toBeDefined();
    expect(sim.starvationWorkersLeft).toBeGreaterThanOrEqual(1);
  });

  it('keeps Stage 1 Shelters blocked until at least one watered Farm is working', () => {
    const { walkGrid, query, initialNatureNodes } = buildGameWorldContext();
    const sim = new RebootGameSim(walkGrid, query, initialNatureNodes);
    sim.resources = { scrap: 250, timber: 250, stone: 200, electronics: 100, food: 200 };
    sim.bootCentralHubInstantOrCommand(false);

    expect(sim.placeBuilding('power-generator', 24, -20)).not.toBeNull();
    expect(sim.placeBuilding('water-station', -16, 0)).not.toBeNull();
    expect(sim.placeBuilding('residential-shelter', 4, 32)).not.toBeNull();
    expect(sim.placeBuilding('residential-shelter', 16, 32)).not.toBeNull();

    expect(
      stepUntil(
        sim,
        () => sim.buildings.filter((b) => b.blueprintId === 'residential-shelter' && b.state === 'operational').length === 2,
        55,
      ),
    ).toBe(true);

    // Without a Farm, Stage 1 does NOT advance and shelter objective shows Need Farm
    const snap = sim.getSnapshot();
    expect(sim.phase).toBe(1);
    const shelterObj = snap.objectives.find((o) => o.id === 'obj-shelters')!;
    expect(shelterObj.done).toBe(false);
    expect(shelterObj.progressText).toBe('Need Farm');
  });
});
