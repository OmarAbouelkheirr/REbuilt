import { useEffect, useState } from 'react';
import { play } from '../../audio/sfx';
import { castName } from '../../assistant/profile';
import { loadVault } from '../../content/scriptVault';
import { displayPlace, t, useI18n } from '../../i18n';
import { displayMachineName, translateSimText } from '../../i18n/content';
import { BALANCE, BUILDING_DEFS, PROFESSION_META } from '../../sim/defs';
import type { Building, Profession } from '../../sim/types';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { focusOn, openCode, openPanel } from '../actions';
import { describeBuilding } from '../terminals/buildingInfo';
import { BuildingThumbnail } from '../terminals/BuildingThumbnail';
import { RESOURCE_ICON } from '../iconMaps';
import { Icon } from '../Icons';
import { RecipeStrip } from '../panels/RecipeStrip';

type ReportTab = 'buildings' | 'overview' | 'people' | 'fleet';

interface CardDetail {
  headline: string;
  inputs: string;
  outputs: string;
  specs: Array<[string, string]>;
  fillPct?: number;
  advice?: { text: string; tone: 'good' | 'amber' | 'rust' };
}

function buildingDetails(world: GameWorld, b: Building): CardDetail {
  const def = BUILDING_DEFS[b.type];
  const defOutputs = t(`building.${b.type}.io.outputs`, undefined, def.io.outputs);
  if (b.state === 'construction') {
    const pct = Math.round(b.progress * 100);
    const left = Math.max(0, b.required - b.delivered);
    return {
      headline: t('report.bd.headline.built', { pct }),
      inputs: t('report.bd.inputs.matProgress', { delivered: b.delivered, required: b.required }),
      outputs: defOutputs,
      specs: [
        [t('report.bd.spec.needed'), t('report.bd.val.matLeft', { left })],
        [t('report.bd.spec.codeName'), `“${displayPlace(b.name)}”`],
      ],
      fillPct: pct,
      advice:
        b.delivered < b.required
          ? { text: t('report.bd.adv.haulMat', { left, name: b.name }), tone: 'amber' }
          : { text: t('report.bd.adv.matReady'), tone: 'good' },
    };
  }
  if (b.state === 'damaged') {
    const left = Math.max(0, b.required - b.delivered);
    return {
      headline: t('report.bd.headline.damaged'),
      inputs: t('report.bd.inputs.matProgress', { delivered: b.delivered, required: b.required }),
      outputs: defOutputs,
      specs: [
        [t('report.bd.spec.repair'), t('report.bd.val.matCount', { left })],
        [t('report.bd.spec.codeName'), `“${displayPlace(b.name)}”`],
      ],
      advice: { text: t('report.bd.adv.repairIt'), tone: 'rust' },
    };
  }

  const isDay = world.clockHours >= BALANCE.solarDayStartHour && world.clockHours < BALANCE.solarDayEndHour;
  const buffered = world.logisticsEnabled();
  const info = describeBuilding(world, b);
  const assignedSettlers =
    def.jobs > 0 ? world.settlers.filter((s) => s.task.kind === 'work' && s.task.buildingId === b.id) : [];
  const wAssigned = assignedSettlers.length;
  const workerNames = assignedSettlers.map((s) => s.name).join(', ') || t('report.none');

  switch (b.type) {
    case 'hub':
    case 'warehouse': {
      const used = b.stock.materials + b.stock.supplies + b.stock.repairKits;
      const pct = Math.min(100, Math.round((used / Math.max(1, def.storage)) * 100));
      const free = def.storage - used;
      return {
        headline: `${used}/${def.storage} (${pct}%)`,
        inputs: t('report.bd.inputs.kwCargo', { kw: def.powerKw }),
        outputs: t('report.bd.outputs.freeSlots', { slots: free }),
        specs: [
          [
            t('report.bd.spec.stock'),
            t('report.bd.val.stockSummary', {
              mat: b.stock.materials,
              food: b.stock.supplies,
              kits: b.stock.repairKits,
            }),
          ],
          [t('report.bd.spec.codeName'), `“${displayPlace(b.name)}”`],
        ],
        fillPct: pct,
        advice:
          pct >= 85
            ? {
                text: b.type === 'hub' ? t('report.bd.adv.nearFullHub') : t('report.bd.adv.nearFullWarehouse'),
                tone: 'rust',
              }
            : { text: t('report.bd.adv.healthyBuffer', { slots: free }), tone: 'good' },
      };
    }
    case 'generator': {
      const margin = Math.round(world.power.produced - world.power.demand);
      return {
        headline: `+${-def.powerKw} kW`,
        inputs: t('report.bd.inputs.baseFuel'),
        outputs: t('report.bd.outputs.kwGrid', { kw: -def.powerKw }),
        specs: [
          [
            t('report.bd.spec.gridLoad'),
            `${Math.round(world.power.demand)} / ${Math.round(world.power.produced)} kW`,
          ],
          [t('report.bd.spec.surplus'), `${margin >= 0 ? '+' : ''}${margin} kW`],
        ],
        fillPct: Math.min(100, Math.round((world.power.demand / Math.max(1, world.power.produced)) * 100)),
        advice:
          margin < 10
            ? { text: t('report.bd.adv.gridTight'), tone: 'amber' }
            : { text: t('report.bd.adv.steadyPower'), tone: 'good' },
      };
    }
    case 'solar': {
      const cur = Math.round(-def.powerKw * (isDay ? 1 : BALANCE.solarNightFactor));
      return {
        headline: `+${cur} kW`,
        inputs: isDay ? t('report.bd.inputs.sunlight') : t('report.bd.inputs.night0'),
        outputs: t('report.bd.outputs.kwGrid', { kw: cur }),
        specs: [
          [t('report.bd.spec.dayNight'), t('report.bd.val.dayNight', { kw: -def.powerKw })],
          [t('report.bd.spec.workers'), t('report.bd.val.auto0')],
        ],
        fillPct: isDay ? 100 : 0,
        advice:
          world.power.batteryCap === 0
            ? { text: t('report.bd.adv.buildBattery'), tone: 'amber' }
            : { text: t('report.bd.adv.chargesBattery'), tone: 'good' },
      };
    }
    case 'substation': {
      const pct =
        world.power.batteryCap > 0
          ? Math.round((world.power.batteryStored / world.power.batteryCap) * 100)
          : 0;
      const flow = Math.round(world.power.batteryFlowKw);
      const flowLabel =
        flow > 0
          ? t('report.bd.flow.charging', { flow })
          : flow < 0
            ? t('report.bd.flow.discharging', { flow })
            : t('report.bd.flow.standby');
      return {
        headline: `${pct}% (${Math.round(world.power.batteryStored)} kWh)`,
        inputs: t('report.bd.inputs.daySurplus'),
        outputs: t('report.bd.outputs.nightRate', { rate: BALANCE.batteryRateKwPerBank }),
        specs: [
          [
            t('report.bd.spec.campCharge'),
            `${Math.round(world.power.batteryStored)} / ${world.power.batteryCap} kWh`,
          ],
          [t('report.bd.spec.flow'), flowLabel],
        ],
        fillPct: pct,
        advice:
          pct < 20
            ? { text: t('report.bd.adv.chargeLow'), tone: 'rust' }
            : { text: t('report.bd.adv.autoNightPower'), tone: 'good' },
      };
    }
    case 'water': {
      const lit = BALANCE.waterPumpBaseCapacity + (wAssigned > 0 ? BALANCE.waterPumpWorkerBonus : 0);
      const maxLit = BALANCE.waterPumpBaseCapacity + BALANCE.waterPumpWorkerBonus;
      const pct = Math.round(world.water.pressure * 100);
      return {
        headline: `+${lit}/${maxLit} L`,
        inputs: t('report.bd.inputs.kwWorkers', { kw: def.powerKw, have: wAssigned, need: def.jobs }),
        outputs: t('report.bd.outputs.water', { lit }),
        specs: [
          [t('report.bd.spec.workers'), `${wAssigned}/${def.jobs} (${workerNames})`],
          [t('report.bd.spec.campNeed'), t('report.bd.val.campNeed', { demand: Math.round(world.water.demand), pct })],
        ],
        fillPct: Math.min(100, Math.round((lit / maxLit) * 100)),
        advice:
          wAssigned === 0
            ? { text: t('report.bd.adv.assignWaterWorker', { bonus: BALANCE.waterPumpWorkerBonus }), tone: 'amber' }
            : pct < 100
              ? { text: t('report.bd.adv.pressureLow'), tone: 'rust' }
              : { text: t('report.bd.adv.fullPressure'), tone: 'good' },
      };
    }
    case 'farm': {
      const rate = Math.round(wAssigned * world.water.pressure * BALANCE.waterSuppliesPerWorkerPerDay);
      const maxRate = def.jobs * BALANCE.waterSuppliesPerWorkerPerDay;
      const eff = Math.round((rate / Math.max(1, maxRate)) * 100);
      const feeds = (rate / BALANCE.supplyPerSettlerPerDay).toFixed(1);
      const target = b.outputTarget ?? 'hub';
      return {
        headline: t('report.bd.headline.farm', { rate, maxRate, eff }),
        inputs: t('report.bd.inputs.farm', {
          kw: def.powerKw,
          water: BALANCE.waterDemandPerFarm,
          have: wAssigned,
          need: def.jobs,
        }),
        outputs: t('report.bd.outputs.farm', { rate, feeds }),
        specs: [
          [t('report.bd.spec.workers'), `${wAssigned}/${def.jobs} (${workerNames})`],
          [
            buffered ? t('report.bd.spec.outBuffer') : t('report.bd.spec.route'),
            buffered
              ? t('report.bd.val.farmBuffer', {
                  stock: b.stock.supplies,
                  cap: BALANCE.bufferCapacity,
                  target,
                })
              : `→ ${target}`,
          ],
        ],
        fillPct: eff,
        advice: info.why
          ? { text: info.why.fix ?? info.why.label, tone: 'rust' }
          : buffered && b.stock.supplies >= BALANCE.bufferCapacity - 2
            ? { text: t('report.bd.adv.bufferFull', { name: b.name }), tone: 'rust' }
            : world.water.pressure < 0.99
              ? {
                  text: t('report.bd.adv.waterLowFood', {
                    pct: Math.round(world.water.pressure * 100),
                    extra: maxRate - rate,
                  }),
                  tone: 'amber',
                }
              : { text: t('report.bd.adv.fullSpeedCode', { name: b.name }), tone: 'good' },
      };
    }
    case 'workshop': {
      const rate = Math.round(wAssigned * BALANCE.workshopKitsPerWorkerPerDay * 10) / 10;
      const maxRate = def.jobs * BALANCE.workshopKitsPerWorkerPerDay;
      const target = b.outputTarget ?? 'hub';
      return {
        headline: t('report.bd.headline.workshop', { rate, maxRate }),
        inputs: t('report.bd.inputs.workshop', { kw: def.powerKw, have: wAssigned, need: def.jobs }),
        outputs: t('report.bd.outputs.workshop', { rate, target }),
        specs: [
          [t('report.bd.spec.workers'), `${wAssigned}/${def.jobs} (${workerNames})`],
          [
            buffered ? t('report.bd.spec.buffers') : t('report.bd.spec.recipe'),
            buffered
              ? t('report.bd.val.workshopBuffers', {
                  inStock: b.stock.materials,
                  outStock: b.stock.repairKits,
                  cap: BALANCE.bufferCapacity,
                })
              : t('report.bd.val.workshopRecipe'),
          ],
        ],
        fillPct: Math.round((rate / Math.max(1, maxRate)) * 100),
        advice: info.why
          ? { text: info.why.fix ?? t('report.bd.adv.writeCraft'), tone: 'rust' }
          : buffered && b.stock.materials < 2
            ? { text: t('report.bd.adv.needsScrap', { name: b.name }), tone: 'amber' }
            : { text: t('report.bd.adv.codeAndRoute', { name: b.name, target }), tone: 'good' },
      };
    }
    case 'shelter': {
      const usedBeds = world.settlers.length;
      const totalBeds = world.housingCapacity();
      const free = Math.max(0, totalBeds - usedBeds);
      return {
        headline: t('report.bd.headline.beds', { beds: def.housing }),
        inputs: t('report.bd.inputs.kwPower', { kw: def.powerKw }),
        outputs: t('report.bd.outputs.settlerBeds', { beds: def.housing }),
        specs: [
          [t('report.bd.spec.campBeds'), t('report.bd.val.occupiedBeds', { used: usedBeds, total: totalBeds })],
          [t('report.bd.spec.freeBeds'), t('report.bd.val.availableBeds', { free })],
        ],
        fillPct: Math.min(100, Math.round((usedBeds / Math.max(1, totalBeds)) * 100)),
        advice:
          usedBeds >= totalBeds
            ? { text: t('report.bd.adv.bedsFull'), tone: 'amber' }
            : { text: t('report.bd.adv.freeBeds', { free }), tone: 'good' },
      };
    }
    case 'comms':
      return {
        headline: t('report.bd.headline.radioOnline'),
        inputs: t('report.bd.inputs.kwPower', { kw: def.powerKw }),
        outputs: t('report.bd.outputs.machineSignals'),
        specs: [
          [t('report.bd.spec.commands'), 'send / when message'],
          [t('report.bd.spec.workers'), t('report.bd.val.auto0')],
        ],
        advice: { text: t('report.bd.adv.connectsHaulers'), tone: 'good' },
      };
    case 'lamp': {
      const isNight =
        world.clockHours < BALANCE.solarDayStartHour || world.clockHours >= BALANCE.solarDayEndHour;
      return {
        headline: b.switchedOff
          ? t('report.bd.headline.offCode')
          : b.powered
            ? isNight
              ? t('report.bd.headline.litNight')
              : t('report.bd.headline.onDay')
            : t('report.bd.headline.noPower'),
        inputs: b.switchedOff ? t('report.bd.inputs.lampOff') : t('report.bd.inputs.kwPower', { kw: def.powerKw }),
        outputs: t('report.bd.outputs.nightSpeed'),
        specs: [
          [t('report.bd.spec.radius'), t('report.bd.val.radius')],
          [t('report.bd.spec.control'), 'turn on / turn off'],
        ],
        advice: b.switchedOff
          ? { text: t('report.bd.adv.lampOffSaved'), tone: 'good' }
          : b.powered
            ? { text: t('report.bd.adv.lampLights'), tone: 'good' }
            : { text: t('report.bd.adv.lampNeedsPower'), tone: 'rust' },
      };
    }
    case 'garage': {
      const wAssigned = world.settlers.filter(
        (s) => s.task.kind === 'work' && s.task.buildingId === b.id,
      ).length;
      const doneCount = Object.values(world.roverUpgrades).filter(Boolean).length;
      return {
        headline: t('report.bd.headline.upgrades', { done: doneCount }),
        inputs: t('report.bd.inputs.garage', { kw: def.powerKw }),
        outputs: t('report.bd.outputs.buggyUpgrades'),
        specs: [
          [t('report.bd.spec.mechanic'), t('report.bd.val.assigned', { assigned: wAssigned })],
          [t('report.bd.spec.upgrades'), t('report.bd.val.installed', { done: doneCount })],
        ],
        advice:
          wAssigned > 0
            ? { text: t('report.bd.adv.garageReady'), tone: 'good' }
            : { text: t('report.bd.adv.garageNeedsMechanic'), tone: 'amber' },
      };
    }
  }
}

/** Visual 3-tab Camp Report with rich decision metrics, flippable 3D building cards & Camp Advisor. */
export function ReportPanel({ world }: { world: GameWorld }) {
  const { t } = useI18n();
  useGame((s) => s.version);
  const [tab, setTab] = useState<ReportTab>('buildings');
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  useEffect(() => {
    world.flags.add('opened_report');
  }, [world]);
  const toggleFlip = (id: string) => {
    setFlipped((f) => ({ ...f, [id]: !f[id] }));
    play('click');
  };

  const close = () => {
    useGame.setState({ panel: null });
    play('click');
  };

  // ── Core economic numbers ──
  const materials = world.totalStock('materials');
  const food = world.totalStock('supplies');
  const kits = world.totalStock('repairKits');
  const storageCap = world.buildings.reduce(
    (sum, b) => sum + (b.state === 'operational' ? BUILDING_DEFS[b.type].storage : 0),
    0,
  );
  const storageUsed = materials + food + kits;
  const storagePct = storageCap > 0 ? Math.min(100, Math.round((storageUsed / storageCap) * 100)) : 0;

  const settlers = world.settlers.length;
  const workers = world.settlers.filter((s) => s.canWork).length;
  const totalJobs = world.buildings.reduce(
    (sum, b) => sum + (b.state === 'operational' ? BUILDING_DEFS[b.type].jobs : 0),
    0,
  );
  const hungry = world.settlers.filter((s) => s.hungry).length;
  const mood = settlers > 0 ? Math.round(world.averageMorale()) : 100;
  const beds = world.housingCapacity();

  const foodUse = settlers * BALANCE.supplyPerSettlerPerDay;
  const foodProd = world.buildings
    .filter((b) => b.type === 'farm' && b.state === 'operational' && b.powered)
    .reduce((sum, b) => {
      const w = world.settlers.filter((s) => s.task.kind === 'work' && s.task.buildingId === b.id).length;
      return sum + Math.round(w * world.water.pressure * BALANCE.waterSuppliesPerWorkerPerDay);
    }, 0);
  const foodNet = foodProd - foodUse;
  const foodDays = foodUse > 0 ? `${(food / foodUse).toFixed(1)}${t('report.daysSuffix')}` : '∞';

  const pwrProd = Math.round(world.power.produced);
  const pwrDem = Math.round(world.power.demand);
  const pwrPct = pwrProd > 0 ? Math.min(100, Math.round((pwrDem / pwrProd) * 100)) : 100;
  const isDay = world.clockHours >= BALANCE.solarDayStartHour && world.clockHours < BALANCE.solarDayEndHour;
  const batteryBanks = world.buildings.filter(
    (b) => b.type === 'substation' && b.state === 'operational',
  ).length;
  const batteryPct =
    world.power.batteryCap > 0 ? Math.round((world.power.batteryStored / world.power.batteryCap) * 100) : 0;
  const baseNightCap = world.buildings
    .filter((b) => b.state === 'operational' && BUILDING_DEFS[b.type].powerKw < 0)
    .reduce((sum, b) => {
      const kw = -BUILDING_DEFS[b.type].powerKw;
      return sum + Math.round(b.type === 'solar' ? kw * BALANCE.solarNightFactor : kw);
    }, 0);
  const nightCap =
    baseNightCap + (world.power.batteryStored > 1 ? batteryBanks * BALANCE.batteryRateKwPerBank : 0);

  const waterProd = Math.round(world.water.produced);
  const waterDem = Math.round(world.water.demand);
  const waterPct = Math.round(world.water.pressure * 100);

  const bRunning = world.buildings.filter(
    (b) => b.state === 'operational' && !describeBuilding(world, b).why,
  ).length;
  const bStopped = world.buildings.filter(
    (b) => b.state !== 'construction' && (b.state === 'damaged' || Boolean(describeBuilding(world, b).why)),
  ).length;

  const vault = loadVault();
  const vaultMachines = vault.filter((s) => s.scope === 'machine').length;
  const vaultBuildings = vault.filter((s) => s.scope === 'building').length;
  const vaultPinned = vault.filter((s) => s.pinned).length;

  // ── Smart Camp Advisor (actionable build / don't-build verdicts) ──
  const adviceList: Array<{ area: string; tone: 'good' | 'amber' | 'rust'; text: string }> = [
    {
      area: t('report.adv.food'),
      tone: foodNet < 0 ? 'rust' : foodNet < 6 ? 'amber' : 'good',
      text:
        foodNet < 0
          ? t('report.adv.foodDeficit', { net: foodNet })
          : foodNet < 6
            ? t('report.adv.foodThin', { net: foodNet })
            : t('report.adv.foodOk', { prod: foodProd, use: foodUse }),
    },
    {
      area: t('report.adv.power'),
      tone: pwrDem > pwrProd ? 'rust' : pwrDem > nightCap ? 'amber' : 'good',
      text:
        pwrDem > pwrProd
          ? t('report.adv.powerOver', { dem: pwrDem, prod: pwrProd })
          : pwrDem > nightCap
            ? t('report.adv.powerNight', { cap: nightCap })
            : batteryBanks > 0
              ? t('report.adv.powerBat', {
                  pct: batteryPct,
                  stored: Math.round(world.power.batteryStored),
                  cap: Math.round(world.power.batteryCap),
                })
              : t('report.adv.powerOk', { cap: nightCap, dem: pwrDem }),
    },
    {
      area: t('report.adv.water'),
      tone: waterDem > waterProd ? 'rust' : waterDem > 0 && waterProd - waterDem < 6 ? 'amber' : 'good',
      text:
        waterDem > waterProd
          ? t('report.adv.waterShort', { prod: waterProd, dem: waterDem, pct: waterPct })
          : t('report.adv.waterOk', { prod: waterProd, dem: waterDem, spare: Math.max(0, waterProd - waterDem) }),
    },
    {
      area: t('report.adv.workforce'),
      tone: workers < totalJobs ? 'amber' : 'good',
      text:
        workers < totalJobs
          ? t('report.adv.workforceShort', { workers, jobs: totalJobs })
          : t('report.adv.workforceOk', { jobs: totalJobs, workers, settlers, beds }),
    },
    {
      area: t('report.adv.storage'),
      tone: storagePct >= 85 ? 'rust' : storagePct >= 65 ? 'amber' : 'good',
      text:
        storagePct >= 85
          ? t('report.adv.storageFull', { pct: storagePct })
          : t('report.adv.storageOk', { free: storageCap - storageUsed, pct: storagePct }),
    },
  ];

  return (
    <section className="sheet sheet-wide card report-sheet" role="dialog" aria-label={t('report.aria')}>
      <header className="sheet-head">
        <Icon name="storage" size={24} />
        <h2>{t('report.title', { day: world.day })}</h2>
        <button className="kit-sq kit-rust" onClick={close} aria-label={t('common.close')} title={t('panel.closeEsc')}>
          <Icon name="close" size={18} />
        </button>
      </header>

      <div className="manual-tabs rep-tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'buildings'}
          className={tab === 'buildings' ? 'on' : ''}
          onClick={() => {
            setTab('buildings');
            play('click');
          }}
        >
          {t('report.tab.buildings')} <small>{world.buildings.length}</small>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'overview'}
          className={tab === 'overview' ? 'on' : ''}
          onClick={() => {
            setTab('overview');
            play('click');
          }}
        >
          {t('report.tab.overview')}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'people'}
          className={tab === 'people' ? 'on' : ''}
          onClick={() => {
            setTab('people');
            play('click');
          }}
        >
          {t('report.tab.people')} <small>{world.settlers.length}</small>
        </button>
        <button
          role="tab"
          aria-selected={tab === 'fleet'}
          className={tab === 'fleet' ? 'on' : ''}
          onClick={() => {
            setTab('fleet');
            play('click');
          }}
        >
          {t('report.tab.fleet')} <small>{world.machines.length}</small>
        </button>
      </div>

      <div className="sheet-body report-body">
        {/* ── TAB 1: VISUAL 3D BUILDING CARDS WITH DECISION DETAILS ── */}
        {tab === 'buildings' && (
          <>
            <div className="rep-strip">
              <span className="rep-pill is-good">{t('report.runningCount', { count: bRunning })}</span>
              {bStopped > 0 && (
                <span className="rep-pill is-rust">{t('report.attentionCount', { count: bStopped })}</span>
              )}
              <span className="rep-pill is-amber">
                {t('report.jobsBedsPill', { workers, jobs: totalJobs, settlers, beds })}
              </span>
              <span className="rep-pill is-good">
                {t('report.foodPowerPill', {
                  food: foodNet >= 0 ? `+${foodNet}` : foodNet,
                  power: pwrProd - pwrDem >= 0 ? `+${pwrProd - pwrDem}` : pwrProd - pwrDem,
                })}
              </span>
            </div>
            <div className="rep-bld-grid">
              {world.buildings.map((b) => {
                const def = BUILDING_DEFS[b.type];
                const bLabel = t(`building.${b.type}.label`, undefined, def.label);
                const info = describeBuilding(world, b);
                const detail = buildingDetails(world, b);
                const tone =
                  b.state === 'construction'
                    ? 'is-amber'
                    : b.state === 'damaged' || info.why
                      ? 'is-rust'
                      : 'is-good';
                const statusLabel =
                  b.state === 'construction'
                    ? t('report.status.building')
                    : b.state === 'damaged'
                      ? t('report.status.damaged')
                      : info.why
                        ? info.why.short
                        : t('report.status.running');
                const isFlipped = Boolean(flipped[b.id]);
                const missing = info.needs.filter((n) => !n.ok && n.recipe).map((n) => n.recipe!);
                return (
                  <div
                    key={b.id}
                    className={`rep-flip-wrap ${isFlipped ? 'is-flipped' : ''}`}
                    onClick={() => toggleFlip(b.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        toggleFlip(b.id);
                      }
                    }}
                    aria-label={t('report.flipAria', { label: bLabel })}
                  >
                    <div className="rep-flip-inner">
                      {/* ── FRONT FACE ── */}
                      <div
                        className={`rep-bld-card rep-face rep-front ${tone === 'is-rust' ? 'has-issue' : ''}`}
                      >
                        <div className="rep-bld-pic">
                          <BuildingThumbnail type={b.type} label={bLabel} />
                          <span className="rep-flip-hint" title={t('report.flipHintTitle')}>
                            {t('report.flipHint')}
                          </span>
                          <span className={`rep-pill rep-bld-badge ${tone}`}>{statusLabel}</span>
                        </div>
                        <div className="rep-bld-info">
                          <div className="rep-bld-head">
                            <b>{bLabel}</b>
                            <strong className="rep-bld-val">{detail.headline}</strong>
                          </div>
                          <div className="rep-io-bar">
                            <span className="rep-io-in">
                              <small>{t('buildMenu.in')}</small> {detail.inputs}
                            </span>
                            <span className="rep-io-arrow">→</span>
                            <span className="rep-io-out">
                              <small>{t('buildMenu.out')}</small> {detail.outputs}
                            </span>
                          </div>
                          <div className="rep-specs">
                            {detail.specs.map(([k, v]) => (
                              <div key={k} className="rep-spec-row">
                                <span>{k}</span>
                                <b>{v}</b>
                              </div>
                            ))}
                          </div>
                          {detail.fillPct !== undefined && (
                            <div className="rep-bar">
                              <i style={{ width: `${detail.fillPct}%` }} />
                            </div>
                          )}
                          {detail.advice && (
                            <div className={`rep-advice is-${detail.advice.tone}`}>{detail.advice.text}</div>
                          )}
                          <div className="rep-bld-acts" onClick={(e) => e.stopPropagation()}>
                            {def.programmable && b.state === 'operational' && (
                              <button
                                className="kit kit-teal kit-sm"
                                onClick={() => {
                                  useGame.setState({
                                    panel: null,
                                    terminalMachineId: null,
                                    terminalBuildingId: b.id,
                                    selection: { kind: 'building', id: b.id },
                                  });
                                  play('click');
                                }}
                              >
                                {t('programs.code')}
                              </button>
                            )}
                            <button
                              className="kit kit-cream kit-sm"
                              onClick={() => {
                                useGame.setState({ panel: null, selection: { kind: 'building', id: b.id } });
                                focusOn(world, { kind: 'building', id: b.id });
                                play('click');
                              }}
                            >
                              {t('programs.find')}
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* ── BACK FACE (IN-MAP BUILDING CARD DETAILS) ── */}
                      <div
                        className={`rep-bld-card rep-face rep-back ${tone === 'is-rust' ? 'has-issue' : ''}`}
                      >
                        <div className="rep-back-head">
                          <div>
                            <b>{bLabel}</b>
                            <small>{t('report.codeLabel', { name: b.name })}</small>
                          </div>
                          <span className="rep-flip-hint is-back">{t('report.flipBack')}</span>
                        </div>
                        <p className="rep-back-does">{info.does}</p>
                        <div className="rep-back-recipe">
                          <RecipeStrip type={b.type} size="sm" missing={missing} showTag={false} />
                        </div>
                        {info.needs.length > 0 && (
                          <ul className="rep-needs">
                            {info.needs.map((n) => (
                              <li key={n.label} className={n.ok ? 'is-ok' : 'is-bad'}>
                                <span>{n.ok ? '✓' : '✕'}</span>
                                <b>{n.label}</b>
                              </li>
                            ))}
                          </ul>
                        )}
                        <div className="rep-bld-acts rep-back-acts" onClick={(e) => e.stopPropagation()}>
                          {def.programmable && b.state === 'operational' && (
                            <button
                              className="kit kit-teal kit-sm"
                              onClick={() => {
                                useGame.setState({
                                  panel: null,
                                  terminalMachineId: null,
                                  terminalBuildingId: b.id,
                                  selection: { kind: 'building', id: b.id },
                                });
                                play('click');
                              }}
                            >
                              {t('programs.code')}
                            </button>
                          )}
                          {b.type !== 'hub' && b.type !== 'generator' && (
                            <button
                              className="kit kit-cream kit-sm"
                              onClick={() => {
                                useGame.setState({
                                  panel: null,
                                  placing: { type: b.type, rot: b.rotDeg, moveId: b.id },
                                  selection: { kind: 'building', id: b.id },
                                });
                                play('click');
                              }}
                            >
                              {t('bcard.move')}
                            </button>
                          )}
                          <button
                            className="kit kit-cream kit-sm"
                            onClick={() => {
                              useGame.setState({ panel: null, selection: { kind: 'building', id: b.id } });
                              focusOn(world, { kind: 'building', id: b.id });
                              play('click');
                            }}
                          >
                            {t('programs.find')}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* ── TAB 2: ECONOMY GAUGES + SMART CAMP ADVISOR ── */}
        {tab === 'overview' && (
          <>
            <div className="rep-res-row">
              <div className="rep-res-tile">
                <Icon name={RESOURCE_ICON.materials} size={28} />
                <div>
                  <small>{t('resource.materials')}</small>
                  <b>{materials}</b>
                </div>
              </div>
              <div className={`rep-res-tile ${hungry > 0 || foodNet < 0 ? 'is-warn' : ''}`}>
                <Icon name={RESOURCE_ICON.supplies} size={28} />
                <div>
                  <small>{t('report.foodLeft', { days: foodDays })}</small>
                  <b>{food}</b>
                  <span className={foodNet >= 0 ? 'rep-pos' : 'rep-neg'}>
                    {foodNet >= 0 ? `+${foodNet}/d` : `${foodNet}/d`}
                  </span>
                </div>
              </div>
              <div className="rep-res-tile">
                <Icon name={RESOURCE_ICON.repairKits} size={28} />
                <div>
                  <small>{t('resource.repairKits')}</small>
                  <b>{kits}</b>
                </div>
              </div>
            </div>

            <div className="rep-gauges">
              <div className={`rep-gauge ${pwrDem > pwrProd ? 'is-warn' : ''}`}>
                <div className="rep-g-top">
                  <span>
                    <Icon name="power" size={18} /> {t('report.power')}
                  </span>
                  <b>
                    {pwrDem} / {pwrProd} kW
                  </b>
                </div>
                <div className="rep-bar">
                  <i style={{ width: `${pwrPct}%` }} />
                </div>
                <small>
                  {isDay ? t('report.daySolar') : t('report.nightSolar')}
                  {t('report.nightCap', { kw: nightCap })}
                  {world.power.batteryCap > 0
                    ? t('report.batteryPct', {
                        pct: batteryPct,
                        flow:
                          world.power.batteryFlowKw > 0.5
                            ? `+${Math.round(world.power.batteryFlowKw)}`
                            : world.power.batteryFlowKw < -0.5
                              ? Math.round(world.power.batteryFlowKw)
                              : '0',
                      })
                    : ''}
                </small>
              </div>

              <div className={`rep-gauge ${waterPct < 100 && waterDem > 0 ? 'is-warn' : ''}`}>
                <div className="rep-g-top">
                  <span>
                    <Icon name="water" size={18} /> {t('report.water')}
                  </span>
                  <b>
                    {waterDem} / {waterProd} L
                  </b>
                </div>
                <div className="rep-bar">
                  <i style={{ width: `${waterPct}%` }} />
                </div>
                <small>{t('report.waterSub', { pct: waterPct })}</small>
              </div>

              <div className="rep-gauge">
                <div className="rep-g-top">
                  <span>
                    <Icon name="storage" size={18} /> {t('report.storage')}
                  </span>
                  <b>
                    {storageUsed} / {storageCap}
                  </b>
                </div>
                <div className="rep-bar">
                  <i style={{ width: `${storagePct}%` }} />
                </div>
                <small>{t('report.storageSub', { free: storageCap - storageUsed, pct: storagePct })}</small>
              </div>

              <div className={`rep-gauge ${hungry > 0 ? 'is-warn' : ''}`}>
                <div className="rep-g-top">
                  <span>
                    <Icon name="people" size={18} /> {t('report.crewJobs')}
                  </span>
                  <b>{t('report.jobsCount', { workers, jobs: totalJobs })}</b>
                </div>
                <div className="rep-bar">
                  <i style={{ width: `${mood}%` }} />
                </div>
                <small>
                  {t('report.crewSub', { settlers, beds, mood })}
                  {hungry > 0 ? t('report.hungryCount', { count: hungry }) : ''}
                </small>
              </div>
            </div>

            {/* Goods Movement Table (ECONOMY_PLAN Phase 1) */}
            {(() => {
              const ds = world.dailyStats;
              const waitingFood = world.buildings
                .filter((b) => b.type === 'farm')
                .reduce((sum, b) => sum + b.stock.supplies, 0);
              const waitingKits = world.buildings
                .filter((b) => b.type === 'workshop')
                .reduce((sum, b) => sum + b.stock.repairKits, 0);
              const workerTotal =
                ds.hauledByWorkers.materials + ds.hauledByWorkers.supplies + ds.hauledByWorkers.repairKits;
              const truckTotal =
                ds.hauledByMachines.materials + ds.hauledByMachines.supplies + ds.hauledByMachines.repairKits;
              return (
                <div className="rep-flow-box">
                  <div className="rep-flow-head">
                    <h3>{t('report.goodsMovement', { day: world.day })}</h3>
                    <span className="rep-pill is-amber">
                      {t('report.hauledSummary', { workers: workerTotal, trucks: truckTotal })}
                    </span>
                  </div>
                  {waitingFood >= 6 && (
                    <div className="rep-bottleneck">{t('report.bottleneckFood', { count: waitingFood })}</div>
                  )}
                  <table className="rep-flow-tbl">
                    <thead>
                      <tr>
                        <th>{t('report.tbl.resource')}</th>
                        <th>{t('report.tbl.produced')}</th>
                        <th>{t('report.tbl.hauled')}</th>
                        <th>{t('report.tbl.consumed')}</th>
                        <th>{t('report.tbl.waiting')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>🍲 {t('resource.supplies')}</td>
                        <td>{ds.produced.supplies}</td>
                        <td>{ds.hauledByWorkers.supplies + ds.hauledByMachines.supplies}</td>
                        <td>{ds.consumed.supplies}</td>
                        <td className={waitingFood > 6 ? 'is-warn' : ''}>{waitingFood}</td>
                      </tr>
                      <tr>
                        <td>🧱 {t('resource.materials')}</td>
                        <td>—</td>
                        <td>{ds.hauledByWorkers.materials + ds.hauledByMachines.materials}</td>
                        <td>{ds.consumed.materials}</td>
                        <td>—</td>
                      </tr>
                      <tr>
                        <td>🔧 {t('resource.repairKits')}</td>
                        <td>{ds.produced.repairKits}</td>
                        <td>{ds.hauledByWorkers.repairKits + ds.hauledByMachines.repairKits}</td>
                        <td>{ds.consumed.repairKits}</td>
                        <td className={waitingKits > 4 ? 'is-warn' : ''}>{waitingKits}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              );
            })()}

            <div className="rep-advisor">
              <h3>{t('report.advisorTitle')}</h3>
              <div className="rep-adv-grid">
                {adviceList.map((a) => (
                  <div key={a.area} className={`rep-adv-item is-${a.tone}`}>
                    <b>{a.area}</b>
                    <span>{a.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ── TAB 3: PEOPLE & FIXED PROFESSIONS ── */}
        {tab === 'people' && (
          <div className="rep-people">
            <div className="rep-prof-grid">
              {(['worker', 'engineer', 'farmer', 'scout', 'mechanic'] as Profession[]).map((p) => {
                const meta = PROFESSION_META[p];
                const pLabel = t(`profession.${p}.label`, undefined, meta.label);
                const pDesc = t(`profession.${p}.roleDesc`, undefined, meta.roleDesc);
                const list = world.settlers.filter((s) => s.profession === p && s.canWork);
                const busy = list.filter((s) => s.task.kind !== 'none' && s.task.kind !== 'wander').length;
                const locked =
                  (p === 'scout' && !world.flags.has('scout_unlocked') && list.length === 0) ||
                  (p === 'mechanic' && !world.flags.has('mechanic_unlocked') && list.length === 0);
                const missingAlert =
                  !locked &&
                  list.length === 0 &&
                  ((p === 'engineer' &&
                    world.buildings.some((b) => b.type === 'workshop' || b.state === 'construction')) ||
                    (p === 'farmer' && world.buildings.some((b) => b.type === 'farm' || b.type === 'water')));
                return (
                  <div
                    key={p}
                    className={`rep-prof-card ${locked ? 'is-locked' : missingAlert ? 'is-warn' : ''}`}
                  >
                    <div className="rep-prof-top">
                      <span>
                        {locked ? '🔒' : meta.emoji} <b>{pLabel}</b>
                      </span>
                      <b>{locked ? t('buildMenu.locked') : t('report.activeCount', { busy, total: list.length })}</b>
                    </div>
                    <small>{pDesc}</small>
                    {missingAlert && <div className="rep-prof-miss">{t('report.missingProf', { label: pLabel })}</div>}
                  </div>
                );
              })}
            </div>
            {world.dailyStats.departed.length > 0 && (
              <div className="rep-bottleneck">
                {t('report.departedToday')}{' '}
                {world.dailyStats.departed.map((d) => `${d.name} (${d.profession}: ${d.reason})`).join(', ')}
              </div>
            )}
            <div className="rep-people-list">
              {world.settlers.map((s) => {
                const meta = PROFESSION_META[s.profession];
                const settlerLabel =
                  s.role !== 'settler'
                    ? castName(s.role)
                    : s.name === 'Nadia'
                      ? t('cast.nadia.name', undefined, s.name)
                      : s.name;
                return (
                  <div key={s.id} className={`rep-person-row ${s.hungry ? 'is-hungry' : ''}`}>
                    <span className="rep-p-badge">
                      {meta.emoji} {t(`profession.${s.profession}.label`, undefined, meta.label)}
                    </span>
                    <b>{settlerLabel}</b>
                    <span className="rep-p-status">{translateSimText(s.status)}</span>
                    {s.hungry && <span className="rep-pill is-rust">{t('wl.hungry')}</span>}
                    <button
                      type="button"
                      className="kit kit-cream kit-sm rep-p-find"
                      onClick={() => {
                        useGame.setState({ panel: null, selection: { kind: 'settler', id: s.id } });
                        focusOn(world, { kind: 'settler', id: s.id });
                        play('click');
                      }}
                    >
                      {t('programs.find', undefined, 'Find')}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── TAB 4: FLEET & SCRIPT VAULT ── */}
        {tab === 'fleet' && (
          <div className="rep-split">
            <div className="rep-box">
              <div className="rep-sec-head">
                <h3>{t('report.fleetTitle', { count: world.machines.length })}</h3>
              </div>
              <div className="rep-fleet-grid">
                {world.machines.map((m) => {
                  const prog = m.programId ? world.program(m.programId) : undefined;
                  const tone =
                    m.state === 'running' ? 'is-good' : m.state === 'idle' ? 'is-amber' : 'is-rust';
                  return (
                    <div key={m.id} className="rep-truck-card">
                      <div className="rep-bld-head">
                        <b>{displayMachineName(m.name)}</b>
                        <span className={`rep-pill ${tone}`}>
                          {t(`report.machineState.${m.state}`, undefined, m.state)}
                        </span>
                      </div>
                      <div className="rep-specs">
                        <div className="rep-spec-row">
                          <span>{t('report.script')}</span>
                          <b>{prog ? prog.name : t('hud.none')}</b>
                        </div>
                        <div className="rep-spec-row">
                          <span>{t('hud.cargo')}</span>
                          <b>
                            {m.cargo}/{m.capacity}{' '}
                            {m.cargoKind ? t(`report.cargoKind.${m.cargoKind}`, undefined, m.cargoKind) : ''}
                          </b>
                        </div>
                        <div className="rep-spec-row">
                          <span>{t('report.tbl.hauled')}</span>
                          <b>{t('report.hauledsVal', { trips: m.stats.trips, delivered: m.stats.delivered })}</b>
                        </div>
                      </div>
                      <button className="kit kit-teal kit-sm" onClick={() => openCode(world, m.id)}>
                        {t('report.openCode')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rep-box">
              <div className="rep-sec-head">
                <h3>{t('report.vaultTitle')}</h3>
                <button className="kit kit-cream kit-sm" onClick={() => openPanel('programs')}>
                  {t('report.openVault')}
                </button>
              </div>
              <div className="rep-vault-nums">
                <div>
                  <b>{vault.length}</b>
                  <small>{t('report.vaultTotal')}</small>
                </div>
                <div>
                  <b>{vaultMachines}</b>
                  <small>{t('report.vaultTrucks')}</small>
                </div>
                <div>
                  <b>{vaultBuildings}</b>
                  <small>{t('report.vaultBuildings')}</small>
                </div>
                <div>
                  <b>{vaultPinned}</b>
                  <small>{t('report.vaultPinned')}</small>
                </div>
              </div>
              <div className="rep-vault-list">
                {vault.slice(0, 6).map((s) => (
                  <div key={s.id} className="rep-vault-item">
                    <b>
                      {s.pinned ? '★ ' : ''}
                      {s.name}
                    </b>
                    <span className="rep-pill is-amber">{t(`report.vaultScope.${s.scope}`, undefined, s.scope)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
