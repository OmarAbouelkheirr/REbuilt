import type { JourneyEconomySnapshot } from '../../journey/snapshot';
import { displayPlace, t, useLocale } from '../../i18n';
import { buildingTypeLabel, resourceLabel } from '../../i18n/content';
import { RESOURCE_ICON } from '../iconMaps';
import { Icon } from '../Icons';

/**
 * Snapshot-only city economy details panel opened from the top resource bar.
 * Separates building storage from map raw deposits and machine cargo, computes power
 * with exact save rules, and avoids estimating unpersisted worker bonuses.
 */
export function JourneyEconomySheet({
  economy,
  highlightResource,
  onClose,
}: {
  economy: JourneyEconomySnapshot;
  highlightResource: 'materials' | 'supplies' | 'repairKits' | 'storage' | 'population' | null;
  onClose: () => void;
}) {
  useLocale();

  return (
    <div className="j-sheet-backdrop" onClick={onClose}>
      <section
        className="card j-sheet j-sheet-narrow"
        role="dialog"
        aria-modal="true"
        aria-label={t('journey.econ.title', undefined, 'City Economy Snapshot')}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="j-panel-head">
          <Icon name="storage" size={24} />
          <div className="j-panel-head-title">
            <h2>{t('journey.econ.title', undefined, 'City Economy Snapshot')}</h2>
            <small>{t('journey.econ.snapshotBadge', undefined, 'Save-moment snapshot only')}</small>
          </div>
          <button
            type="button"
            className="j-close-btn"
            onClick={onClose}
            aria-label={t('common.close', undefined, 'Close')}
          >
            <Icon name="close" size={16} />
          </button>
        </header>

        <div className="j-sheet-body">
          <div className="j-econ-grid">
            {/* Building Storage */}
            <div className="j-section-box">
              <h3>
                <Icon name="storage" size={18} />
                {t('journey.econ.storageTitle', undefined, 'Building Storage')}
              </h3>
              <div className="j-kv-row">
                <span>{t('hud.store', undefined, 'Store')}</span>
                <b>
                  {t(
                    'journey.econ.storageCap',
                    { used: economy.storage.used, cap: economy.storage.capacity, pct: economy.storage.pct },
                    '{used} / {cap} used ({pct}%)',
                  )}
                </b>
              </div>
              <div className={`j-meter ${economy.storage.pct >= 85 ? 'is-rust' : 'is-green'}`}>
                <i style={{ width: `${economy.storage.pct}%` }} />
              </div>
              <div className="j-stock-chips">
                {(['materials', 'supplies', 'repairKits'] as const).map((k) => (
                  <span
                    key={k}
                    className="j-chip"
                    style={
                      highlightResource === k
                        ? { borderColor: 'var(--ui-amber)', background: 'var(--ui-card-hi)' }
                        : undefined
                    }
                  >
                    <Icon name={RESOURCE_ICON[k]} size={15} />
                    {economy.storage[k]} {resourceLabel(k)}
                  </span>
                ))}
              </div>
              {economy.storage.buildings.length > 0 && (
                <div>
                  {economy.storage.buildings.map((sb) => (
                    <div key={sb.id} className="j-kv-row">
                      <span>
                        {buildingTypeLabel(sb.type)} ({displayPlace(sb.name)})
                      </span>
                      <b>
                        {sb.used} / {sb.capacity}
                      </b>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Population & Housing */}
            <div className="j-section-box">
              <h3>
                <Icon name="people" size={18} />
                {t('journey.econ.popTitle', undefined, 'Population & Housing')}
              </h3>
              <div className="j-kv-row">
                <span>{t('report.tab.people', undefined, 'People')}</span>
                <b>
                  {t(
                    'journey.econ.settlersCount',
                    { count: economy.population.settlers },
                    '{count} settlers',
                  )}
                </b>
              </div>
              <div className="j-kv-row">
                <span>{t('journey.card.settlerHome', undefined, 'Home')}</span>
                <b>
                  {t(
                    'journey.econ.housingBeds',
                    { used: economy.population.settlers, cap: economy.population.housingCapacity },
                    '{used} / {cap} beds',
                  )}
                </b>
              </div>
              <div
                className={`j-meter ${economy.population.settlers > economy.population.housingCapacity ? 'is-amber' : 'is-green'}`}
              >
                <i style={{ width: `${economy.population.housingPct}%` }} />
              </div>
              <small className="muted">
                {t(
                  'journey.econ.workersResidents',
                  { workers: economy.population.workers, residents: economy.population.residents },
                  '{workers} workers · {residents} residents',
                )}
              </small>
            </div>

            {/* Power Grid */}
            <div className="j-section-box">
              <h3>
                <Icon name="power" size={18} />
                {t('journey.econ.powerTitle', undefined, 'Power Grid (Exact Save Rules)')}
              </h3>
              <div className="j-kv-row">
                <span>{t('report.power', undefined, 'Power')}</span>
                <b>
                  {t(
                    'journey.econ.powerDemandSupply',
                    { demand: economy.power.demand, produced: economy.power.produced },
                    '{demand} / {produced} kW',
                  )}
                </b>
              </div>
              <div className={`j-meter ${economy.power.shortfall ? 'is-rust' : 'is-green'}`}>
                <i style={{ width: `${economy.power.pct}%` }} />
              </div>
              <small className="muted">
                {economy.power.isDay
                  ? t('journey.econ.powerDay', undefined, 'Daytime solar active')
                  : t('journey.econ.powerNight', undefined, 'Nighttime solar reduced')}
              </small>
              {economy.power.hasBattery && (
                <small>
                  {t(
                    'journey.econ.batteryLabel',
                    {
                      stored: economy.power.batteryStored,
                      cap: economy.power.batteryCap,
                      pct: economy.power.batteryPct,
                    },
                    'Battery bank: {stored} / {cap} kWh ({pct}%)',
                  )}
                </small>
              )}
            </div>

            {/* Water System (honest about unpersisted worker bonus) */}
            <div className="j-section-box">
              <h3>
                <Icon name="water" size={18} />
                {t('journey.econ.waterTitle', undefined, 'Water System')}
              </h3>
              <div className="j-kv-row">
                <span>{t('journey.econ.waterTitle', undefined, 'Water System')}</span>
                <b>{t('journey.econ.waterDemand', { demand: economy.water.demand }, 'Demand: {demand} L')}</b>
              </div>
              {economy.water.poweredPumps > 0 ? (
                <div className="j-callout">
                  {t(
                    'journey.econ.waterBaseNote',
                    { pumps: economy.water.poweredPumps, base: economy.water.basePumpCapacity },
                    'Base output from {pumps} powered pump(s): {base} L. Worker bonus requires live simulation and is not estimated from empty saved worker lists.',
                  )}
                </div>
              ) : (
                <small className="muted">
                  {t('journey.econ.waterNoPumps', undefined, 'No operational water pumps in this save.')}
                </small>
              )}
            </div>
          </div>

          {/* Separate Pools: Never mixed with building storage */}
          <div className="j-section-box">
            <h3>{t('journey.econ.separateTitle', undefined, 'Separate Pools (Not Mixed with Storage)')}</h3>
            <div className="j-kv-row">
              <span>{t('journey.econ.rawNodesLabel', undefined, 'Raw map deposits')}</span>
              <b>
                {economy.rawNodes.materials} {resourceLabel('materials')} · {economy.rawNodes.supplies}{' '}
                {resourceLabel('supplies')}
              </b>
            </div>
            <div className="j-kv-row">
              <span>{t('journey.econ.machineCargoLabel', undefined, 'Cargo on machines')}</span>
              <b>
                {economy.machineCargo.total > 0
                  ? `${economy.machineCargo.materials} ${resourceLabel('materials')} · ${economy.machineCargo.supplies} ${resourceLabel('supplies')} · ${economy.machineCargo.repairKits} ${resourceLabel('repairKits')}`
                  : t('journey.card.cargoEmpty', undefined, 'Empty')}
              </b>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
