import type { WorkOrderDifficulty } from '../content/workOrders';
import { BUILDING_DEFS, type BuildingType } from '../sim/defs';
import { BUILDING_ICON } from './iconMaps';
import { Icon } from './Icons';

const IO_ICONS: Record<BuildingType, { inIcon: string; outIcon: string }> = {
  hub: { inIcon: '⚡📦', outIcon: '🧠' },
  generator: { inIcon: '🔧', outIcon: '⚡' },
  water: { inIcon: '⚡👷', outIcon: '💧' },
  farm: { inIcon: '💧💡', outIcon: '🍎' },
  warehouse: { inIcon: '⚡📦', outIcon: '🗄️' },
  shelter: { inIcon: '⚡🍎', outIcon: '👷' },
  solar: { inIcon: '☀️', outIcon: '⚡' },
  workshop: { inIcon: '🧱', outIcon: '🧰' },
  lamp: { inIcon: '⚡🌙', outIcon: '💡' },
  substation: { inIcon: '☀️', outIcon: '🔋' },
  comms: { inIcon: '⚡🌙', outIcon: '📡' },
  garage: { inIcon: '🧱🧰', outIcon: '🚚' },
};

export interface BuildingIntroData {
  building: BuildingType;
  label: string;
  inIcon: string;
  buildingIcon: string;
  outIcon: string;
  inText: string;
  outText: string;
  shortLine: { ar: string; en: string };
  specsLine: string;
  kind: 'intro' | 'explain';
}

/** Builds a 3-tier BuildingIntroCard payload directly from `BUILDING_DEFS` (single source of truth). */
export function buildBuildingIntro(
  building: BuildingType,
  kind: 'intro' | 'explain' = 'explain',
): BuildingIntroData {
  const def = BUILDING_DEFS[building];
  const icons = IO_ICONS[building];
  const parts: string[] = [];
  if (def.powerKw < 0) parts.push(`OUT ${Math.abs(def.powerKw)} kW`);
  else if (def.powerKw > 0) parts.push(`IN ${def.powerKw} kW`);
  if (def.storage > 0) parts.push(`+${def.storage} storage`);
  if (def.housing > 0) parts.push(`+${def.housing} beds`);
  if (def.jobs > 0) parts.push(`${def.jobs} job${def.jobs > 1 ? 's' : ''}`);
  if (def.cost > 0) parts.push(`Cost ${def.cost} mat`);
  return {
    building,
    label: def.label,
    inIcon: icons.inIcon,
    buildingIcon: BUILDING_ICON[building],
    outIcon: icons.outIcon,
    inText: def.io.inputs,
    outText: def.io.outputs,
    shortLine: {
      ar: `${def.label}: ${def.io.inputs} ← ${def.io.outputs}`,
      en: `${def.label}: ${def.io.inputs} → ${def.io.outputs}`,
    },
    specsLine: parts.join(' · ') || def.io.outputs,
    kind,
  };
}

export function BuildingIntroCard({
  building,
  kind = 'explain',
  difficulty,
  locale = 'en',
  contractPills = [],
}: {
  building: BuildingType;
  kind?: 'intro' | 'explain';
  difficulty: WorkOrderDifficulty;
  locale?: 'ar' | 'en';
  contractPills?: readonly { ar: string; en: string }[];
}) {
  const info = buildBuildingIntro(building, kind);
  const badge = kind === 'intro' ? 'New Building' : 'Building Overview';

  return (
    <div
      className="bt-intro-card"
      data-tier={difficulty}
      data-building={building}
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className="bt-intro-head">
        <span className="bt-intro-title">
          <Icon name={BUILDING_ICON[building] ?? 'build'} size={18} />
          <strong>{info.label}</strong>
        </span>
        <span className="bt-intro-badge">{badge}</span>
      </div>

      {/* Clean field-kit Input -> Building -> Output strip (no raw emoji chains) */}
      <div className="bt-io-strip" aria-label="building-io-flow">
        <span className="bt-io-pill is-in">
          <small>IN</small>
          <b>{info.inText}</b>
        </span>
        <span className="bt-io-arrow" aria-hidden>
          →
        </span>
        <span className="bt-io-pill is-mid">
          <Icon name={BUILDING_ICON[building] ?? 'build'} size={16} />
        </span>
        <span className="bt-io-arrow" aria-hidden>
          →
        </span>
        <span className="bt-io-pill is-out">
          <small>OUT</small>
          <b>{info.outText}</b>
        </span>
      </div>

      {info.specsLine && (
        <div className="bt-intro-specs">{info.specsLine}</div>
      )}

      {contractPills.length > 0 && (
        <div className="bt-contract-pills" aria-label="Ticket contract conditions">
          {contractPills.map((pill) => (
            <span key={pill.en} className="bt-contract-pill">
              {pill[locale] || pill.en}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
