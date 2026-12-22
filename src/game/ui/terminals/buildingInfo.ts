/**
 * Plain-language, live description of a building: what it does, what it needs right now (each
 * need ticked or crossed), what it makes, who depends on it, and why it has stopped.
 * Pure: reads the world, never changes it.
 */
import { BUILDING_DOES, BUILDING_IF_STOPPED } from '../../content/campPages';
import { t, tp } from '../../i18n';
import { BALANCE, BUILDING_DEFS, BUILDING_PROFESSION, PROFESSION_META, type BuildingType } from '../../sim/defs';
import type { Building, SettlerJob } from '../../sim/types';
import type { GameWorld } from '../../sim/world';
import { PROFESSION_ICON } from '../iconMaps';
import type { IconName } from '../Icons';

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
  const base = {
    does: t(`library.camp-${b.type}.summary`, undefined, BUILDING_DOES[b.type]),
    ifStopped: t(`campPage.${b.type}.ifStopped`, undefined, BUILDING_IF_STOPPED[b.type]),
  };
  if (b.state === 'construction')
    return { ...base, status: 'building', statusLabel: t('binfo.status.building'), needs: [], makes: [] };
  if (b.state === 'damaged')
    return { ...base, status: 'damaged', statusLabel: t('binfo.status.damaged'), needs: [], makes: [] };

  const needs: Need[] = [];
  const { produced, demand } = world.power;
  if (b.type === 'workshop')
    needs.push({
      icon: 'text',
      label: t('binfo.need.order.label'),
      ok: world.workshopHasOrder(b),
      short: t('binfo.need.order.short'),
      recipe: 'Your order',
      fix: t('binfo.need.order.fix'),
      action: 'program',
    });
  if (def.powerKw > 0)
    needs.push({
      icon: 'power',
      label: t('binfo.need.power.label', { kw: def.powerKw }),
      ok: b.powered,
      short: t('binfo.need.power.short'),
      recipe: 'Power',
      fix:
        demand > produced
          ? t('binfo.need.power.fix', { produced, demand })
          : t('binfo.need.power.unpowered', { produced, demand }),
      action: world.flags.has('bp-solar') ? 'build-solar' : undefined,
    });
  if (def.dependsOn) {
    const dep = BUILDING_DEFS[def.dependsOn];
    const depLabel = t(`building.${def.dependsOn}.label`, undefined, dep.label);
    needs.push({
      icon: 'water',
      label: dep.label === 'Water Pump' ? t('binfo.need.water.label') : depLabel,
      ok: world.dependencyMet(b),
      short: t('binfo.need.water.short'),
      recipe: 'Water',
      fix: t('binfo.need.water.fix', { dep: depLabel }),
      action: world.flags.has('bp-water') ? 'build-water' : undefined,
    });
  }
  const job = BUILDING_JOB[b.type];
  if (def.jobs > 0 && job) {
    const reqProf = BUILDING_PROFESSION[b.type];
    const profInfo = reqProf ? PROFESSION_META[reqProf] : null;
    const profLabel = reqProf ? t(`profession.${reqProf}.label`, undefined, profInfo?.label) : '';
    needs.push({
      icon: reqProf ? PROFESSION_ICON[reqProf] : 'people',
      label: profInfo
        ? t('binfo.need.worker.labelProf', { prof: profLabel, have: b.workers.length, need: def.jobs })
        : t('binfo.need.worker.labelGen', { have: b.workers.length, need: def.jobs }),
      ok: b.workers.length > 0,
      short: profInfo ? t('binfo.need.worker.shortProf', { prof: profLabel }) : t('binfo.need.worker.shortGen'),
      recipe: 'Workers',
      fix: profInfo
        ? t('binfo.need.worker.fixProf', { prof: profLabel, emoji: profInfo.emoji })
        : t('binfo.need.worker.fixGen'),
      action: 'assign-worker',
    });
  }
  if (world.logisticsEnabled() && (b.type === 'farm' || b.type === 'workshop') && !world.isBuildingLit(b)) {
    needs.push({
      icon: 'solar',
      label: t('binfo.need.light.label'),
      ok: false,
      short: t('binfo.need.light.short'),
      fix: t('binfo.need.light.fix'),
    });
  }
  if (b.type === 'workshop')
    needs.push({
      icon: 'materials',
      label: t('binfo.need.mats.label'),
      ok: world.totalStock('materials') >= 2,
      short: t('binfo.need.mats.short'),
      recipe: 'Materials',
      fix: t('binfo.need.mats.fix'),
    });
  if (b.type === 'shelter')
    needs.push({
      icon: 'food',
      label: t('binfo.need.food.label'),
      ok: world.totalStock('supplies') > 0,
      short: t('binfo.need.food.short'),
      fix: t('binfo.need.food.fix'),
    });
  if (b.type === 'farm' || b.type === 'workshop')
    needs.push({
      icon: 'storage',
      label: t('binfo.need.storage.label'),
      ok: !storageFull(world),
      short: t('binfo.need.storage.short'),
      fix: t('binfo.need.storage.fix'),
      action: world.flags.has('bp-warehouse') ? 'build-warehouse' : undefined,
    });

  const why = needs.find((n) => !n.ok);
  const makes: string[] = [];
  const working = !why;
  switch (b.type) {
    case 'generator':
    case 'solar':
      makes.push(t('binfo.makes.power', { kw: -def.powerKw }));
      break;
    case 'substation': {
      const pct =
        world.power.batteryCap > 0 ? Math.round((world.power.batteryStored / world.power.batteryCap) * 100) : 0;
      makes.push(
        t('binfo.makes.battery', {
          cap: BALANCE.batteryCapacityPerBank,
          pct,
          rate: BALANCE.batteryRateKwPerBank,
        }),
      );
      break;
    }
    case 'farm': {
      const perDay = Math.round(b.workers.length * BALANCE.waterSuppliesPerWorkerPerDay);
      makes.push(working ? t('binfo.makes.farmOn', { perDay }) : t('binfo.makes.farmOff'));
      break;
    }
    case 'workshop': {
      const perDay = b.workers.length * BALANCE.workshopKitsPerWorkerPerDay;
      makes.push(working ? t('binfo.makes.workshopOn', { perDay }) : t('binfo.makes.workshopOff'));
      break;
    }
    case 'water': {
      const farms = world.buildings.filter((x) => x.type === 'farm' && x.state === 'operational').length;
      makes.push(farms > 0 ? tp('binfo.makes.waterOn', farms) : t('binfo.makes.waterOff'));
      break;
    }
    case 'shelter': {
      const living = world.settlers.filter((s) => s.homeId === b.id).length;
      makes.push(t('binfo.makes.beds', { used: living, total: def.housing }));
      break;
    }
    case 'hub':
    case 'warehouse': {
      const used = Object.values(b.stock).reduce((a, n) => a + n, 0);
      makes.push(t('binfo.makes.storage', { used, total: def.storage }));
      break;
    }
    case 'comms':
      makes.push(t('binfo.makes.comms'));
      break;
    case 'lamp':
      makes.push(b.switchedOff ? t('binfo.makes.lampOff') : t('binfo.makes.lampOn'));
      break;
    case 'garage':
      makes.push(t('binfo.makes.garage'));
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
      { label: t('binfo.chain.power'), icon: 'power', ok: gen && produced >= 0, here: false },
      {
        label: t('building.water.label', undefined, 'Water Pump'),
        icon: 'water',
        ok: pumpOn,
        here: b.type === 'water',
      },
      {
        label: t('building.farm.label', undefined, 'Hydro Farm'),
        icon: 'food',
        ok: farmOn,
        here: b.type === 'farm',
      },
    ];
  }

  return {
    ...base,
    status: why ? 'stopped' : 'working',
    statusLabel: why ? t('binfo.status.stopped') : t('binfo.status.working'),
    needs,
    makes,
    why,
    chain,
  };
}
