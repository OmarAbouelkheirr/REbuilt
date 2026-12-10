import { useEffect, useState } from 'react';
import { play } from '../audio/sfx';
import { loadVault } from '../content/scriptVault';
import { BALANCE, BUILDING_DEFS, PROFESSION_META } from '../sim/defs';
import type { Building, Profession } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { focusOn, openCode, openPanel } from './actions';
import { describeBuilding } from './buildingInfo';
import { BuildingThumbnail } from './BuildingThumbnail';
import { RESOURCE_ICON } from './iconMaps';
import { Icon } from './Icons';
import { RecipeStrip } from './RecipeStrip';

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
  if (b.state === 'construction') {
    const pct = Math.round(b.progress * 100);
    return {
      headline: `${pct}% built`,
      inputs: `${b.delivered}/${b.required} Mat`,
      outputs: def.io.outputs,
      specs: [
        ['Needed', `${Math.max(0, b.required - b.delivered)} Materials left`],
        ['Code name', `“${b.name}”`],
      ],
      fillPct: pct,
      advice:
        b.delivered < b.required
          ? { text: `Haul ${b.required - b.delivered} Mat → go to ${b.name}`, tone: 'amber' }
          : { text: 'Materials ready — builders finishing up', tone: 'good' },
    };
  }
  if (b.state === 'damaged') {
    return {
      headline: 'Damaged',
      inputs: `${b.delivered}/${b.required} Mat`,
      outputs: def.io.outputs,
      specs: [
        ['Repair', `${Math.max(0, b.required - b.delivered)} Materials`],
        ['Code name', `“${b.name}”`],
      ],
      advice: { text: 'Deliver Materials & boot/repair it', tone: 'rust' },
    };
  }

  const isDay = world.clockHours >= BALANCE.solarDayStartHour && world.clockHours < BALANCE.solarDayEndHour;
  const buffered = world.logisticsEnabled();
  const info = describeBuilding(world, b);
  const assignedSettlers =
    def.jobs > 0 ? world.settlers.filter((s) => s.task.kind === 'work' && s.task.buildingId === b.id) : [];
  const wAssigned = assignedSettlers.length;
  const workerNames = assignedSettlers.map((s) => s.name).join(', ') || 'None';

  switch (b.type) {
    case 'hub':
    case 'warehouse': {
      const used = b.stock.materials + b.stock.supplies + b.stock.repairKits;
      const pct = Math.min(100, Math.round((used / Math.max(1, def.storage)) * 100));
      return {
        headline: `${used}/${def.storage} (${pct}%)`,
        inputs: `${def.powerKw} kW · Cargo`,
        outputs: `${def.storage - used} free slots`,
        specs: [
          ['Stock', `Mat ${b.stock.materials} · Food ${b.stock.supplies} · Kits ${b.stock.repairKits}`],
          ['Code name', `“${b.name}”`],
        ],
        fillPct: pct,
        advice:
          pct >= 85
            ? {
                text:
                  b.type === 'hub'
                    ? 'Nearly full → route haulers to warehouse'
                    : 'Nearly full → build 2nd Warehouse',
                tone: 'rust',
              }
            : { text: `Healthy buffer · ${def.storage - used} slots open`, tone: 'good' },
      };
    }
    case 'generator': {
      const margin = Math.round(world.power.produced - world.power.demand);
      return {
        headline: `+${-def.powerKw} kW`,
        inputs: '24/7 Base Fuel',
        outputs: `+${-def.powerKw} kW Grid`,
        specs: [
          ['Grid Load', `${Math.round(world.power.demand)} / ${Math.round(world.power.produced)} kW`],
          ['Surplus', `${margin >= 0 ? '+' : ''}${margin} kW`],
        ],
        fillPct: Math.min(100, Math.round((world.power.demand / Math.max(1, world.power.produced)) * 100)),
        advice:
          margin < 10
            ? { text: 'Grid tight → build Solar Array (+20 kW)', tone: 'amber' }
            : { text: 'Steady day & night base power', tone: 'good' },
      };
    }
    case 'solar': {
      const cur = Math.round(-def.powerKw * (isDay ? 1 : BALANCE.solarNightFactor));
      return {
        headline: `+${cur} kW`,
        inputs: isDay ? 'Sunlight (100%)' : 'Night (0%)',
        outputs: `+${cur} kW Grid`,
        specs: [
          ['Day / Night', `+${-def.powerKw} kW / 0 kW`],
          ['Workers', 'Auto (0 needed)'],
        ],
        fillPct: isDay ? 100 : 0,
        advice:
          world.power.batteryCap === 0
            ? { text: '0 kW at night → build Battery Bank to store surplus', tone: 'amber' }
            : { text: 'Charges Battery Banks during the day', tone: 'good' },
      };
    }
    case 'substation': {
      const pct =
        world.power.batteryCap > 0
          ? Math.round((world.power.batteryStored / world.power.batteryCap) * 100)
          : 0;
      const flow = Math.round(world.power.batteryFlowKw);
      const flowLabel = flow > 0 ? `+${flow} kW charging` : flow < 0 ? `${flow} kW discharging` : 'Standby';
      return {
        headline: `${pct}% (${Math.round(world.power.batteryStored)} kWh)`,
        inputs: 'Daytime Surplus kW',
        outputs: `Up to +${BALANCE.batteryRateKwPerBank} kW Night`,
        specs: [
          ['Camp Charge', `${Math.round(world.power.batteryStored)} / ${world.power.batteryCap} kWh`],
          ['Flow', flowLabel],
        ],
        fillPct: pct,
        advice:
          pct < 20
            ? { text: 'Charge low — add Solar Arrays to recharge faster', tone: 'rust' }
            : { text: 'Automatically powers camp after sunset', tone: 'good' },
      };
    }
    case 'water': {
      const lit = BALANCE.waterPumpBaseCapacity + (wAssigned > 0 ? BALANCE.waterPumpWorkerBonus : 0);
      const maxLit = BALANCE.waterPumpBaseCapacity + BALANCE.waterPumpWorkerBonus;
      const pct = Math.round(world.water.pressure * 100);
      return {
        headline: `+${lit}/${maxLit} L`,
        inputs: `${def.powerKw} kW · ${wAssigned}/${def.jobs} Worker`,
        outputs: `+${lit} L Water`,
        specs: [
          ['Workers', `${wAssigned}/${def.jobs} (${workerNames})`],
          ['Camp Need', `${Math.round(world.water.demand)} L (${pct}% pressure)`],
        ],
        fillPct: Math.min(100, Math.round((lit / maxLit) * 100)),
        advice:
          wAssigned === 0
            ? { text: `Assign 1 worker → +${BALANCE.waterPumpWorkerBonus} L more water`, tone: 'amber' }
            : pct < 100
              ? { text: 'Pressure low → build another Water Pump', tone: 'rust' }
              : { text: 'Full pressure · supports 2+ Hydro Farms', tone: 'good' },
      };
    }
    case 'farm': {
      const rate = Math.round(wAssigned * world.water.pressure * BALANCE.waterSuppliesPerWorkerPerDay);
      const maxRate = def.jobs * BALANCE.waterSuppliesPerWorkerPerDay;
      const eff = Math.round((rate / Math.max(1, maxRate)) * 100);
      const feeds = (rate / BALANCE.supplyPerSettlerPerDay).toFixed(1);
      return {
        headline: `+${rate}/${maxRate} d (${eff}%)`,
        inputs: `${def.powerKw} kW · ${BALANCE.waterDemandPerFarm} L · ${wAssigned}/${def.jobs} W`,
        outputs: `+${rate} Food/d (~${feeds} crew)`,
        specs: [
          ['Workers', `${wAssigned}/${def.jobs} (${workerNames})`],
          [
            buffered ? 'Out Buffer' : 'Route',
            buffered
              ? `${b.stock.supplies}/${BALANCE.bufferCapacity} Food → ${b.outputTarget ?? 'hub'}`
              : `→ ${b.outputTarget ?? 'hub'}`,
          ],
        ],
        fillPct: eff,
        advice: info.why
          ? { text: info.why.fix ?? info.why.label, tone: 'rust' }
          : buffered && b.stock.supplies >= BALANCE.bufferCapacity - 2
            ? { text: `Buffer full → haul: go to ${b.name} / pick up food`, tone: 'rust' }
            : world.water.pressure < 0.99
              ? {
                  text: `Water at ${Math.round(world.water.pressure * 100)}% → staff Pump for +${maxRate - rate} Food/d`,
                  tone: 'amber',
                }
              : { text: `Full speed · Code name: “${b.name}”`, tone: 'good' },
      };
    }
    case 'workshop': {
      const rate = Math.round(wAssigned * BALANCE.workshopKitsPerWorkerPerDay * 10) / 10;
      const maxRate = def.jobs * BALANCE.workshopKitsPerWorkerPerDay;
      return {
        headline: `+${rate}/${maxRate} Kits/d`,
        inputs: `${def.powerKw} kW · 2 Mat · ${wAssigned}/${def.jobs} W`,
        outputs: `+${rate} Kits/d → ${b.outputTarget ?? 'hub'}`,
        specs: [
          ['Workers', `${wAssigned}/${def.jobs} (${workerNames})`],
          [
            buffered ? 'Buffers' : 'Recipe',
            buffered
              ? `In ${b.stock.materials}/${BALANCE.bufferCapacity} Mat · Out ${b.stock.repairKits}/${BALANCE.bufferCapacity} Kits`
              : '2 Materials → 1 Repair Kit',
          ],
        ],
        fillPct: Math.round((rate / Math.max(1, maxRate)) * 100),
        advice: info.why
          ? { text: info.why.fix ?? 'Click Code → write "craft repair kit"', tone: 'rust' }
          : buffered && b.stock.materials < 2
            ? { text: `Needs scrap → go to ${b.name} / drop all`, tone: 'amber' }
            : { text: `Code name: “${b.name}” · Route → ${b.outputTarget ?? 'hub'}`, tone: 'good' },
      };
    }
    case 'shelter': {
      const usedBeds = world.settlers.length;
      const totalBeds = world.housingCapacity();
      return {
        headline: `+${def.housing} Beds`,
        inputs: `${def.powerKw} kW Power`,
        outputs: `+${def.housing} Settler Beds`,
        specs: [
          ['Camp Beds', `${usedBeds} / ${totalBeds} occupied`],
          ['Free Beds', `${Math.max(0, totalBeds - usedBeds)} available`],
        ],
        fillPct: Math.min(100, Math.round((usedBeds / Math.max(1, totalBeds)) * 100)),
        advice:
          usedBeds >= totalBeds
            ? { text: 'Beds full → build another Shelter for workers', tone: 'amber' }
            : { text: `${totalBeds - usedBeds} free beds for newcomers`, tone: 'good' },
      };
    }
    case 'comms':
      return {
        headline: 'Radio Online',
        inputs: `${def.powerKw} kW Power`,
        outputs: 'Machine Signals',
        specs: [
          ['Commands', 'send / when message'],
          ['Workers', 'Auto (0 needed)'],
        ],
        advice: { text: 'Connects all haulers over radio', tone: 'good' },
      };
    case 'lamp': {
      const isNight =
        world.clockHours < BALANCE.solarDayStartHour || world.clockHours >= BALANCE.solarDayEndHour;
      return {
        headline: b.switchedOff
          ? 'OFF (Code)'
          : b.powered
            ? isNight
              ? 'Lit (Night)'
              : 'ON (Day)'
            : 'No Power',
        inputs: b.switchedOff ? '0 kW (OFF)' : `${def.powerKw} kW Power`,
        outputs: '100% Night Speed',
        specs: [
          ['Radius', '24m Work Light'],
          ['Control', 'turn on / turn off'],
        ],
        advice: b.switchedOff
          ? { text: 'Switched OFF by code (saving 6 kW)', tone: 'good' }
          : b.powered
            ? { text: 'Lights nearby Farms & Workshops at night', tone: 'good' }
            : { text: 'Needs 6 kW power to light up at night', tone: 'rust' },
      };
    }
    case 'garage': {
      const wAssigned = world.settlers.filter(
        (s) => s.task.kind === 'work' && s.task.buildingId === b.id,
      ).length;
      const doneCount = Object.values(world.roverUpgrades).filter(Boolean).length;
      return {
        headline: `${doneCount}/3 Upgrades`,
        inputs: `${def.powerKw} kW · 1 Mechanic`,
        outputs: 'Buggy Upgrades',
        specs: [
          ['Mechanic', `${wAssigned}/1 assigned`],
          ['Upgrades', `${doneCount} / 3 installed`],
        ],
        advice:
          wAssigned > 0
            ? { text: 'Click Garage in map to install Buggy upgrades', tone: 'good' }
            : { text: 'Needs 🔩 Mechanic (discover in Exploration)', tone: 'amber' },
      };
    }
  }
}

/** Visual 3-tab Camp Report with rich decision metrics, flippable 3D building cards & Camp Advisor. */
export function ReportPanel({ world }: { world: GameWorld }) {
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
  const foodDays = foodUse > 0 ? `${(food / foodUse).toFixed(1)}d` : '∞';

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
      area: 'Food',
      tone: foodNet < 0 ? 'rust' : foodNet < 6 ? 'amber' : 'good',
      text:
        foodNet < 0
          ? `Deficit (${foodNet}/d) — assign Farm workers or build a Hydro Farm.`
          : foodNet < 6
            ? `Thin margin (+${foodNet}/d) — add a Farm before building more Shelters.`
            : `Healthy (+${foodProd}/d vs ${foodUse}/d) — no Farm needed right now.`,
    },
    {
      area: 'Power',
      tone: pwrDem > pwrProd ? 'rust' : pwrDem > nightCap ? 'amber' : 'good',
      text:
        pwrDem > pwrProd
          ? `Overloaded (${pwrDem}/${pwrProd} kW) — build Solar Arrays or Battery Banks.`
          : pwrDem > nightCap
            ? `Day OK, but Night cap is ${nightCap} kW (Solar sleeps at night) — build a Battery Bank.`
            : batteryBanks > 0
              ? `Safe day & night · Batteries at ${batteryPct}% (${Math.round(world.power.batteryStored)}/${Math.round(world.power.batteryCap)} kWh).`
              : `Safe day & night (Night cap ${nightCap} kW vs ${pwrDem} kW demand).`,
    },
    {
      area: 'Water',
      tone: waterDem > waterProd ? 'rust' : waterDem > 0 && waterProd - waterDem < 6 ? 'amber' : 'good',
      text:
        waterDem > waterProd
          ? `Shortage (${waterProd}/${waterDem} L · ${waterPct}%) — staff Pump or build another.`
          : `OK (${waterProd}/${waterDem} L) — ${Math.max(0, waterProd - waterDem)} L spare.`,
    },
    {
      area: 'Workforce',
      tone: workers < totalJobs ? 'amber' : 'good',
      text:
        workers < totalJobs
          ? `${workers} workers for ${totalJobs} job slots — build Shelter (+3 beds) for more crew.`
          : `All ${totalJobs} job slots covered (${workers} workers, ${settlers}/${beds} beds).`,
    },
    {
      area: 'Storage',
      tone: storagePct >= 85 ? 'rust' : storagePct >= 65 ? 'amber' : 'good',
      text:
        storagePct >= 85
          ? `Almost full (${storagePct}%) — build a Warehouse or craft kits.`
          : `${storageCap - storageUsed} slots free (${storagePct}% used) — no Warehouse needed yet.`,
    },
  ];

  return (
    <section className="sheet sheet-wide card report-sheet" role="dialog" aria-label="Camp Report">
      <header className="sheet-head">
        <Icon name="storage" size={24} />
        <h2>Camp Report · Day {world.day}</h2>
        <button className="kit-sq kit-rust" onClick={close} aria-label="Close" title="Close (Esc)">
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
          Buildings <small>{world.buildings.length}</small>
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
          Economy & Advisor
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
          People <small>{world.settlers.length}</small>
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
          Fleet & Code <small>{world.machines.length}</small>
        </button>
      </div>

      <div className="sheet-body report-body">
        {/* ── TAB 1: VISUAL 3D BUILDING CARDS WITH DECISION DETAILS ── */}
        {tab === 'buildings' && (
          <>
            <div className="rep-strip">
              <span className="rep-pill is-good">{bRunning} Running</span>
              {bStopped > 0 && <span className="rep-pill is-rust">{bStopped} Needs Attention</span>}
              <span className="rep-pill is-amber">
                {workers}/{totalJobs} Jobs · {settlers}/{beds} Beds
              </span>
              <span className="rep-pill is-good">
                Food {foodNet >= 0 ? `+${foodNet}` : foodNet}/d · Power{' '}
                {pwrProd - pwrDem >= 0 ? `+${pwrProd - pwrDem}` : pwrProd - pwrDem} kW
              </span>
            </div>
            <div className="rep-bld-grid">
              {world.buildings.map((b) => {
                const def = BUILDING_DEFS[b.type];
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
                    ? 'Building'
                    : b.state === 'damaged'
                      ? 'Damaged'
                      : info.why
                        ? info.why.short
                        : 'Running';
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
                    aria-label={`${def.label} — click to flip for details`}
                  >
                    <div className="rep-flip-inner">
                      {/* ── FRONT FACE ── */}
                      <div
                        className={`rep-bld-card rep-face rep-front ${tone === 'is-rust' ? 'has-issue' : ''}`}
                      >
                        <div className="rep-bld-pic">
                          <BuildingThumbnail type={b.type} label={def.label} />
                          <span className="rep-flip-hint" title="Click card to flip">
                            ↻ Details
                          </span>
                          <span className={`rep-pill rep-bld-badge ${tone}`}>{statusLabel}</span>
                        </div>
                        <div className="rep-bld-info">
                          <div className="rep-bld-head">
                            <b>{def.label}</b>
                            <strong className="rep-bld-val">{detail.headline}</strong>
                          </div>
                          <div className="rep-io-bar">
                            <span className="rep-io-in">
                              <small>IN</small> {detail.inputs}
                            </span>
                            <span className="rep-io-arrow">→</span>
                            <span className="rep-io-out">
                              <small>OUT</small> {detail.outputs}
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
                                Code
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
                              Find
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
                            <b>{def.label}</b>
                            <small>Code: “{b.name}”</small>
                          </div>
                          <span className="rep-flip-hint is-back">↺ Back</span>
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
                              Code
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
                              Move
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
                            Find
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
                  <small>Materials</small>
                  <b>{materials}</b>
                </div>
              </div>
              <div className={`rep-res-tile ${hungry > 0 || foodNet < 0 ? 'is-warn' : ''}`}>
                <Icon name={RESOURCE_ICON.supplies} size={28} />
                <div>
                  <small>Food ({foodDays} left)</small>
                  <b>{food}</b>
                  <span className={foodNet >= 0 ? 'rep-pos' : 'rep-neg'}>
                    {foodNet >= 0 ? `+${foodNet}/d` : `${foodNet}/d`}
                  </span>
                </div>
              </div>
              <div className="rep-res-tile">
                <Icon name={RESOURCE_ICON.repairKits} size={28} />
                <div>
                  <small>Repair Kits</small>
                  <b>{kits}</b>
                </div>
              </div>
            </div>

            <div className="rep-gauges">
              <div className={`rep-gauge ${pwrDem > pwrProd ? 'is-warn' : ''}`}>
                <div className="rep-g-top">
                  <span>
                    <Icon name="power" size={18} /> Power
                  </span>
                  <b>
                    {pwrDem} / {pwrProd} kW
                  </b>
                </div>
                <div className="rep-bar">
                  <i style={{ width: `${pwrPct}%` }} />
                </div>
                <small>
                  {isDay ? 'Day (Solar 100%)' : 'Night (Solar 0%)'} · Night Cap: {nightCap} kW
                  {world.power.batteryCap > 0
                    ? ` · Battery ${batteryPct}% (${world.power.batteryFlowKw > 0.5 ? `+${Math.round(world.power.batteryFlowKw)}` : world.power.batteryFlowKw < -0.5 ? Math.round(world.power.batteryFlowKw) : '0'} kW)`
                    : ''}
                </small>
              </div>

              <div className={`rep-gauge ${waterPct < 100 && waterDem > 0 ? 'is-warn' : ''}`}>
                <div className="rep-g-top">
                  <span>
                    <Icon name="water" size={18} /> Water
                  </span>
                  <b>
                    {waterDem} / {waterProd} L
                  </b>
                </div>
                <div className="rep-bar">
                  <i style={{ width: `${waterPct}%` }} />
                </div>
                <small>Pressure {waterPct}% · Farms scale by pressure</small>
              </div>

              <div className="rep-gauge">
                <div className="rep-g-top">
                  <span>
                    <Icon name="storage" size={18} /> Storage
                  </span>
                  <b>
                    {storageUsed} / {storageCap}
                  </b>
                </div>
                <div className="rep-bar">
                  <i style={{ width: `${storagePct}%` }} />
                </div>
                <small>
                  {storageCap - storageUsed} free slots ({storagePct}% full)
                </small>
              </div>

              <div className={`rep-gauge ${hungry > 0 ? 'is-warn' : ''}`}>
                <div className="rep-g-top">
                  <span>
                    <Icon name="people" size={18} /> Crew & Jobs
                  </span>
                  <b>
                    {workers}/{totalJobs} Jobs
                  </b>
                </div>
                <div className="rep-bar">
                  <i style={{ width: `${mood}%` }} />
                </div>
                <small>
                  {settlers}/{beds} Beds · Mood {mood}%{hungry > 0 ? ` · ${hungry} hungry!` : ''}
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
                    <h3>Goods Movement (Day {world.day})</h3>
                    <span className="rep-pill is-amber">
                      👷 Workers hauled: {workerTotal} · 🚚 Trucks hauled: {truckTotal}
                    </span>
                  </div>
                  {waitingFood >= 6 && (
                    <div className="rep-bottleneck">
                      ⚠️ Bottleneck: {waitingFood} Food waiting in Hydro Farm — program a Truck to haul it to
                      storage!
                    </div>
                  )}
                  <table className="rep-flow-tbl">
                    <thead>
                      <tr>
                        <th>Resource</th>
                        <th>Produced</th>
                        <th>Hauled</th>
                        <th>Consumed</th>
                        <th>Waiting</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>🍲 Food</td>
                        <td>{ds.produced.supplies}</td>
                        <td>{ds.hauledByWorkers.supplies + ds.hauledByMachines.supplies}</td>
                        <td>{ds.consumed.supplies}</td>
                        <td className={waitingFood > 6 ? 'is-warn' : ''}>{waitingFood}</td>
                      </tr>
                      <tr>
                        <td>🧱 Materials</td>
                        <td>—</td>
                        <td>{ds.hauledByWorkers.materials + ds.hauledByMachines.materials}</td>
                        <td>{ds.consumed.materials}</td>
                        <td>—</td>
                      </tr>
                      <tr>
                        <td>🔧 Repair Kits</td>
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
              <h3>What to Build / Fix Next</h3>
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
                        {locked ? '🔒' : meta.emoji} <b>{meta.label}</b>
                      </span>
                      <b>{locked ? 'Locked' : `${busy}/${list.length} active`}</b>
                    </div>
                    <small>{meta.roleDesc}</small>
                    {missingAlert && (
                      <div className="rep-prof-miss">Missing {meta.label} — related buildings paused!</div>
                    )}
                  </div>
                );
              })}
            </div>
            {world.dailyStats.departed.length > 0 && (
              <div className="rep-bottleneck">
                Departed today:{' '}
                {world.dailyStats.departed.map((d) => `${d.name} (${d.profession}: ${d.reason})`).join(', ')}
              </div>
            )}
            <div className="rep-people-list">
              {world.settlers.map((s) => {
                const meta = PROFESSION_META[s.profession];
                return (
                  <div key={s.id} className={`rep-person-row ${s.hungry ? 'is-hungry' : ''}`}>
                    <span className="rep-p-badge">
                      {meta.emoji} {meta.label}
                    </span>
                    <b>{s.name}</b>
                    <span className="rep-p-status">{s.status}</span>
                    {s.hungry && <span className="rep-pill is-rust">Hungry</span>}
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
                <h3>Fleet ({world.machines.length})</h3>
              </div>
              <div className="rep-fleet-grid">
                {world.machines.map((m) => {
                  const prog = m.programId ? world.program(m.programId) : undefined;
                  const tone =
                    m.state === 'running' ? 'is-good' : m.state === 'idle' ? 'is-amber' : 'is-rust';
                  return (
                    <div key={m.id} className="rep-truck-card">
                      <div className="rep-bld-head">
                        <b>{m.name}</b>
                        <span className={`rep-pill ${tone}`}>{m.state}</span>
                      </div>
                      <div className="rep-specs">
                        <div className="rep-spec-row">
                          <span>Script</span>
                          <b>{prog ? prog.name : 'None'}</b>
                        </div>
                        <div className="rep-spec-row">
                          <span>Cargo</span>
                          <b>
                            {m.cargo}/{m.capacity} {m.cargoKind ?? ''}
                          </b>
                        </div>
                        <div className="rep-spec-row">
                          <span>Hauled</span>
                          <b>
                            {m.stats.trips} trips · {m.stats.delivered} units
                          </b>
                        </div>
                      </div>
                      <button className="kit kit-teal kit-sm" onClick={() => openCode(world, m.id)}>
                        Open Code
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rep-box">
              <div className="rep-sec-head">
                <h3>Script Vault</h3>
                <button className="kit kit-cream kit-sm" onClick={() => openPanel('programs')}>
                  Open Vault (P)
                </button>
              </div>
              <div className="rep-vault-nums">
                <div>
                  <b>{vault.length}</b>
                  <small>Total</small>
                </div>
                <div>
                  <b>{vaultMachines}</b>
                  <small>Trucks</small>
                </div>
                <div>
                  <b>{vaultBuildings}</b>
                  <small>Buildings</small>
                </div>
                <div>
                  <b>{vaultPinned}</b>
                  <small>Pinned</small>
                </div>
              </div>
              <div className="rep-vault-list">
                {vault.slice(0, 6).map((s) => (
                  <div key={s.id} className="rep-vault-item">
                    <b>
                      {s.pinned ? '★ ' : ''}
                      {s.name}
                    </b>
                    <span className="rep-pill is-amber">{s.scope}</span>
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
