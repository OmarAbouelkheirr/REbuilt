/**
 * Plain-language, live description of a building: what it does, what it needs right now (each
 * need ticked or crossed), what it makes, who depends on it, and why it has stopped.
 * Pure: reads the world, never changes it.
 */
import { BUILDING_DOES, BUILDING_IF_STOPPED } from '../content/campPages';
import { BALANCE, BUILDING_DEFS, BUILDING_PROFESSION, PROFESSION_META, type BuildingType } from '../sim/defs';
import type { Building, SettlerJob } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { PROFESSION_ICON } from './iconMaps';
import type { IconName } from './Icons';

/** The settler job that staffs a building. */
export const BUILDING_JOB: Partial<Record<BuildingType, SettlerJob>> = {
  water: 'water',
  farm: 'farm',
  workshop: 'workshop',
};

export interface Need {
  icon: IconName;
  label: string;
  ok: boolean;
  /** Two-word label for the marker over the building in the world. */
  short: string;
  /** What to do when it isn't met. */
  fix?: string;
  /** One-click fix the card can offer. */
  /** The recipe chip this need lights up red when missing. */
  recipe?: string;
  action?: 'assign-worker' | 'build-solar' | 'build-water' | 'build-warehouse' | 'program';
}

export interface BuildingInfo {
  status: 'working' | 'stopped' | 'building' | 'damaged';
  statusLabel: string;
  does: string;
  needs: Need[];
  makes: string[];
  ifStopped: string;
  /** First need that isn't met, as one sentence. */
  why?: Need;
  /** Power → Water → Food style chain, when the building is part of one. */
  chain?: Array<{ label: string; icon: IconName; ok: boolean; here: boolean }>;
}

function storageFull(world: GameWorld): boolean {
  return world.storageUsed() >= world.storageCapacity();
}

export function describeBuilding(world: GameWorld, b: Building): BuildingInfo {
  const def = BUILDING_DEFS[b.type];
  const base = { does: BUILDING_DOES[b.type], ifStopped: BUILDING_IF_STOPPED[b.type] };
  if (b.state === 'construction')
    return { ...base, status: 'building', statusLabel: 'Being built', needs: [], makes: [] };
  if (b.state === 'damaged')
    return { ...base, status: 'damaged', statusLabel: 'Broken', needs: [], makes: [] };

  const needs: Need[] = [];
  const { produced, demand } = world.power;
  if (b.type === 'workshop')
    needs.push({
      icon: 'text',
      label: 'An order (code)',
      ok: world.workshopHasOrder(b),
      short: 'No orders',
      recipe: 'Your order',
      fix: 'No orders. Tell it what to make: craft repair kit.',
      action: 'program',
    });
  if (def.powerKw > 0)
    needs.push({
      icon: 'power',
      label: `Power ${def.powerKw} kW`,
      ok: b.powered,
      short: 'No power',
      recipe: 'Power',
      fix: `Not enough power (${produced} kW made, ${demand} kW wanted). Build a Solar Array.`,
      action: world.flags.has('bp-solar') ? 'build-solar' : undefined,
    });
  if (def.dependsOn) {
    const dep = BUILDING_DEFS[def.dependsOn];
    needs.push({
      icon: 'water',
      label: dep.label === 'Water Pump' ? 'Water' : dep.label,
      ok: world.dependencyMet(b),
      short: 'No water',
      recipe: 'Water',
      fix: `No water. Build a ${dep.label} and make sure it has power.`,
      action: world.flags.has('bp-water') ? 'build-water' : undefined,
    });
  }
  const job = BUILDING_JOB[b.type];
  if (def.jobs > 0 && job) {
    const reqProf = BUILDING_PROFESSION[b.type];
    const profInfo = reqProf ? PROFESSION_META[reqProf] : null;
    needs.push({
      icon: reqProf ? PROFESSION_ICON[reqProf] : 'people',
      label: profInfo ? `${profInfo.label} ${b.workers.length}/${def.jobs}` : `Workers ${b.workers.length}/${def.jobs}`,
      ok: b.workers.length > 0,
      short: profInfo ? `No ${profInfo.label}` : 'No worker',
      recipe: 'Workers',
      fix: profInfo ? `Needs a ${profInfo.label} (${profInfo.emoji}) to operate.` : 'Nobody works here yet. Give a settler this job.',
      action: 'assign-worker',
    });
  }
  if (world.logisticsEnabled() && (b.type === 'farm' || b.type === 'workshop') && !world.isBuildingLit(b)) {
    needs.push({
      icon: 'solar',
      label: 'Night lighting (50% speed in dark)',
      ok: false,
      short: '🌙 Dark (50%)',
      fix: 'Build a Floodlight nearby so workers keep 100% speed at night.',
    });
  }
  if (b.type === 'workshop')
    needs.push({
      icon: 'materials',
      label: '2 Materials per kit',
      ok: world.totalStock('materials') >= 2,
      short: 'No Materials',
      recipe: 'Materials',
      fix: 'Needs at least 2 Materials in storage. Gather or haul some scrap.',
    });
  if (b.type === 'shelter')
    needs.push({
      icon: 'food',
      label: 'Food for residents',
      ok: world.totalStock('supplies') > 0,
      short: 'No Food',
      fix: 'No Food in storage. Residents will go hungry.',
    });
  if (b.type === 'farm' || b.type === 'workshop')
    needs.push({
      icon: 'storage',
      label: 'Room to store output',
      ok: !storageFull(world),
      short: 'Storage full',
      fix: 'All storage is full. Build a Warehouse or use some stock.',
      action: world.flags.has('bp-warehouse') ? 'build-warehouse' : undefined,
    });

  const why = needs.find((n) => !n.ok);
  const makes: string[] = [];
  const working = !why;
  switch (b.type) {
    case 'generator':
    case 'solar':
      makes.push(`${-def.powerKw} kW of power`);
      break;
    case 'substation': {
      const pct =
        world.power.batteryCap > 0 ? Math.round((world.power.batteryStored / world.power.batteryCap) * 100) : 0;
      makes.push(
        `Stores ${BALANCE.batteryCapacityPerBank} kWh · Grid battery ${pct}% (${BALANCE.batteryRateKwPerBank} kW max)`,
      );
      break;
    }
    case 'farm': {
      const perDay = Math.round(b.workers.length * BALANCE.waterSuppliesPerWorkerPerDay);
      makes.push(working ? `Food, about ${perDay} a day` : 'Food (stopped)');
      break;
    }
    case 'workshop': {
      const perDay = b.workers.length * BALANCE.workshopKitsPerWorkerPerDay;
      makes.push(working ? `Repair Kits, about ${perDay} a day` : 'Repair Kits (stopped)');
      break;
    }
    case 'water': {
      const farms = world.buildings.filter((x) => x.type === 'farm' && x.state === 'operational').length;
      makes.push(
        farms > 0 ? `Water for ${farms} Hydro Farm${farms > 1 ? 's' : ''}` : 'Water (no farm uses it yet)',
      );
      break;
    }
    case 'shelter': {
      const living = world.settlers.filter((s) => s.homeId === b.id).length;
      makes.push(`Beds: ${living}/${def.housing} used`);
      break;
    }
    case 'hub':
    case 'warehouse': {
      const used = Object.values(b.stock).reduce((a, n) => a + n, 0);
      makes.push(`Storage: ${used}/${def.storage} used`);
      break;
    }
    case 'comms':
      makes.push('Radio messages between machines');
      break;
    case 'lamp':
      makes.push(b.switchedOff ? 'Switched OFF by code (0 kW)' : 'Wide warm floodlight (100% night speed nearby)');
      break;
    case 'garage':
      makes.push('Scout Buggy upgrades (Turbo, Trunk, Lights)');
      break;
  }

  let chain: BuildingInfo['chain'];
  if (b.type === 'water' || b.type === 'farm') {
    const gen = world.buildings.some((x) => x.type === 'generator' && x.state === 'operational');
    const pumpOn = world.hasWaterSupply();
    const farmOn = world.buildings.some(
      (x) => x.type === 'farm' && x.state === 'operational' && x.powered && x.workers.length > 0 && pumpOn,
    );
    chain = [
      { label: 'Power', icon: 'power', ok: gen && produced >= 0, here: false },
      { label: 'Water Pump', icon: 'water', ok: pumpOn, here: b.type === 'water' },
      { label: 'Hydro Farm', icon: 'food', ok: farmOn, here: b.type === 'farm' },
    ];
  }

  return {
    ...base,
    status: why ? 'stopped' : 'working',
    statusLabel: why ? 'Stopped' : 'Working',
    needs,
    makes,
    why,
    chain,
  };
}
