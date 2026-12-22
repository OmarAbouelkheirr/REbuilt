import { castName } from '../../assistant/profile';
import { isPlayerAuthoredSource, type JourneySnapshotReady } from '../../journey/snapshot';
import {
  formatBuildingCodeStatus,
  formatBuildingState,
  formatMachineState,
} from '../../journey/statusFormat';
import { displayPlace, t, useLocale } from '../../i18n';
import {
  buildingTypeLabel,
  displayMachineName,
  displayProgramName,
  displaySettlerName,
  professionLabel,
  resourceLabel,
} from '../../i18n/content';
import { BUILDING_DEFS, RESOURCES } from '../../sim/defs';
import type { EntityRef } from '../../sim/types';
import { BUILDING_ICON, RESOURCE_ICON } from '../iconMaps';
import { Icon, type IconName } from '../Icons';
import type { JourneyCodePayload } from './JourneyCodeViewer';

type StatusTone = 'green' | 'amber' | 'rust' | 'teal' | 'slate';

/**
 * Compact, tactile read-only inspector card for the currently selected entity in My City.
 * Strictly separates storage, map nodes, and machine cargo; never infers worker counts from empty saved arrays.
 */
export function JourneyEntityCard({
  snapshot,
  selection,
  onClose,
  onFocus,
  onOpenCode,
}: {
  snapshot: JourneySnapshotReady;
  selection: EntityRef;
  onClose: () => void;
  onFocus: (ref: EntityRef) => void;
  onOpenCode: (payload: JourneyCodePayload) => void;
}) {
  const locale = useLocale();
  const { world, machineWasRunning } = snapshot;

  let icon: IconName = 'build';
  let title = '';
  let subtitle = '';
  let statusPill: { label: string; tone: StatusTone } | null = null;
  let content: React.ReactNode = null;
  let footnotes: string[] = [];
  let codePayload: JourneyCodePayload | null = null;

  if (selection.kind === 'building') {
    const b = world.building(selection.id);
    if (!b) return null;
    const def = BUILDING_DEFS[b.type];
    icon = BUILDING_ICON[b.type] ?? 'build';
    title = buildingTypeLabel(b.type);
    subtitle = displayPlace(b.name);

    const applied = b.codeSource?.trim() ?? '';
    const draft = b.codeDraft?.trim() ?? '';
    const hasDiffDraft = Boolean(draft && draft !== applied);
    const hasCode = Boolean(applied || hasDiffDraft);

    if (hasCode) {
      codePayload = {
        title: `${title} (${subtitle})`,
        subtitle: t('journey.card.appliedCode', undefined, 'Applied code'),
        appliedSource: b.codeSource ?? '',
        draftSource: hasDiffDraft ? b.codeDraft : undefined,
        statusMessage: b.codeStatus,
      };
    }

    statusPill = {
      label: formatBuildingState(b.state),
      tone: b.state === 'operational' ? 'green' : b.state === 'construction' ? 'amber' : 'rust',
    };

    const usedStock = b.stock.materials + b.stock.supplies + b.stock.repairKits;
    const stockPct = def.storage > 0 ? Math.min(100, Math.round((usedStock / def.storage) * 100)) : 0;
    const formattedCodeStatus = b.codeStatus ? formatBuildingCodeStatus(b.codeStatus, locale) : '';

    if (def.storage > 0 || usedStock > 0) {
      footnotes.push(
        t(
          'journey.card.stockSeparateNote',
          undefined,
          'Counts only stock inside this building (excludes map nodes and cart cargo).',
        ),
      );
    }
    if (hasCode) {
      footnotes.push(
        t(
          'journey.card.codeCaveat',
          undefined,
          'Having code alone does not prove it succeeded or was written from scratch.',
        ),
      );
    }
    if (def.jobs > 0) {
      footnotes.push(
        t(
          'journey.card.workerDeferred',
          undefined,
          'Worker count is not inferred because building worker lists are not stored in saves.',
        ),
      );
    }

    content = (
      <>
        {b.state === 'construction' && (
          <div className="j-card-block">
            <div className="j-kv-row">
              <span>{t('journey.card.buildProgress', undefined, 'Construction')}</span>
              <b className="j-num">
                {Math.round(b.progress * 100)}% ({b.delivered}/{b.required})
              </b>
            </div>
            <div className="j-meter is-amber">
              <i style={{ width: `${Math.min(100, Math.round(b.progress * 100))}%` }} />
            </div>
          </div>
        )}

        {(def.storage > 0 || usedStock > 0) && (
          <div className="j-card-block">
            <div className="j-kv-row">
              <span>{t('journey.card.buildingStock', undefined, 'Building stock')}</span>
              <b className="j-num">{def.storage > 0 ? `${usedStock} / ${def.storage}` : String(usedStock)}</b>
            </div>
            {def.storage > 0 && (
              <div className={`j-meter ${stockPct >= 85 ? 'is-rust' : 'is-teal'}`}>
                <i style={{ width: `${stockPct}%` }} />
              </div>
            )}
            <div className="j-stock-chips">
              {RESOURCES.map((k) => (
                <span key={k} className={`j-chip ${b.stock[k] === 0 ? 'is-zero' : ''}`}>
                  <Icon name={RESOURCE_ICON[k]} size={14} />
                  <b className="j-num">{b.stock[k]}</b>
                  <span>{resourceLabel(k)}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {(b.outputTarget || formattedCodeStatus) && (
          <div className="j-card-meta-list">
            {b.outputTarget && (
              <div className="j-kv-row">
                <span>{t('journey.card.outputTarget', undefined, 'Output route')}</span>
                <b>{displayPlace(b.outputTarget)}</b>
              </div>
            )}
            {formattedCodeStatus && (
              <div className="j-status-line">
                <small>{t('journey.card.lastStatus', undefined, 'Last status')}</small>
                <span>{formattedCodeStatus}</span>
              </div>
            )}
          </div>
        )}

        {hasDiffDraft && (
          <div className="j-callout is-warn is-compact">
            <b>{t('journey.card.unrunDraftTitle', undefined, 'Unrun edits')}</b>
            <span>{t('journey.card.unrunDraftNote', undefined, 'Edited in the terminal, not run yet when saved.')}</span>
          </div>
        )}
      </>
    );
  } else if (selection.kind === 'machine') {
    const m = world.machine(selection.id);
    if (!m) return null;
    icon = 'hauler';
    title = displayMachineName(m.name);
    const wasRunning = Boolean(machineWasRunning[m.id]);
    const stateLabel = formatMachineState(m.state, wasRunning);
    statusPill = {
      label: stateLabel,
      tone:
        wasRunning || m.state === 'running'
          ? 'green'
          : m.state === 'error' || m.state === 'malfunction' || m.state === 'broken'
            ? 'rust'
            : 'slate',
    };

    const prog = m.programId ? world.program(m.programId) : undefined;

    let programSourceLabel = t('journey.card.unavailable', undefined, 'Unavailable');
    if (prog) {
      if (prog.readOnly) {
        programSourceLabel = t('journey.card.sourceReadOnly', undefined, 'MERIDIAN legacy script (read-only)');
      } else if (prog.isTemplate) {
        programSourceLabel = t('journey.card.sourceTemplate', undefined, 'Lesson template (excluded from My Projects)');
      } else {
        programSourceLabel = t('journey.card.sourcePlayer', undefined, 'Player program');
      }
      codePayload = {
        title: `${displayMachineName(m.name)} · ${displayProgramName(prog.name)}`,
        subtitle: programSourceLabel,
        appliedSource: prog.source,
      };
    }

    footnotes = [
      t(
        'journey.card.machineCaveat',
        undefined,
        'Totals span this machine’s full history and may include multiple programs.',
      ),
    ];

    content = (
      <>
        <div className="j-stat-trio">
          <div className="j-mini-stat">
            <small>{t('journey.card.trips', undefined, 'Total trips')}</small>
            <b className="j-num">{m.stats.trips}</b>
          </div>
          <div className="j-mini-stat">
            <small>{t('journey.card.totalDelivered', undefined, 'Total delivered')}</small>
            <b className="j-num">{m.stats.delivered}</b>
          </div>
          <div className="j-mini-stat">
            <small>{t('journey.card.cargo', undefined, 'Cargo')}</small>
            <b>
              {m.cargo > 0 && m.cargoKind
                ? `${m.cargo} ${resourceLabel(m.cargoKind)}`
                : t('journey.card.cargoEmpty', undefined, 'Empty')}
            </b>
          </div>
        </div>

        <div className="j-card-meta-list">
          <div className="j-kv-row">
            <span>{t('journey.card.program', undefined, 'Linked program')}</span>
            <b>{prog ? prog.name : t('journey.card.unavailable', undefined, 'Unavailable')}</b>
          </div>
          {prog && (
            <div className="j-kv-row">
              <span>{t('journey.card.programSource', undefined, 'Source')}</span>
              <b>{programSourceLabel}</b>
            </div>
          )}
        </div>

        {!prog && (
          <div className="j-callout is-warn is-compact">
            {t(
              'journey.card.programMissing',
              undefined,
              'Program unavailable (link missing — stats shown without guessing code)',
            )}
          </div>
        )}
      </>
    );
  } else if (selection.kind === 'node') {
    const n = world.node(selection.id);
    if (!n) return null;
    icon = RESOURCE_ICON[n.kind];
    title = displayPlace(n.name);
    subtitle = t('journey.card.rawNode', undefined, 'Raw map deposit');
    const pct = n.max > 0 ? Math.min(100, Math.round((n.amount / n.max) * 100)) : 0;

    footnotes = [
      t(
        'journey.card.nodeSeparateNote',
        undefined,
        'Raw map resource — separate from building storage and machine cargo.',
      ),
    ];

    content = (
      <div className="j-card-block">
        <div className="j-kv-row">
          <span>{t('journey.card.nodeAmount', undefined, 'Remaining on map')}</span>
          <b className="j-num">
            {Math.floor(n.amount)} / {n.max} {resourceLabel(n.kind)}
          </b>
        </div>
        <div className="j-meter is-amber">
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
    );
  } else if (selection.kind === 'settler') {
    const s = world.settler(selection.id);
    if (!s) return null;
    icon = 'people';
    title =
      s.role !== 'settler'
        ? castName(s.role, snapshot.savedProfile ?? undefined)
        : displaySettlerName(s.name);
    subtitle = s.canWork ? professionLabel(s.profession) : t('wl.resident', undefined, 'Resident');
    statusPill = { label: `${Math.round(s.morale)}%`, tone: s.morale >= 60 ? 'green' : 'amber' };

    if (s.profession === 'scout' && isPlayerAuthoredSource(world.ordersSource)) {
      codePayload = {
        title: `${title} · ${t('journey.card.nadiaOrders', undefined, 'Saved scout orders')}`,
        appliedSource: world.ordersSource,
      };
    }

    const homeBuilding = s.homeId ? world.building(s.homeId) : undefined;
    content = (
      <div className="j-card-meta-list">
        <div className="j-kv-row">
          <span>{t('journey.card.settlerRole', undefined, 'Role')}</span>
          <b>{subtitle}</b>
        </div>
        <div className="j-kv-row">
          <span>{t('journey.card.settlerMood', undefined, 'Morale')}</span>
          <b className="j-num">{Math.round(s.morale)}%</b>
        </div>
        <div className="j-kv-row">
          <span>{t('journey.card.settlerHome', undefined, 'Home')}</span>
          <b>{homeBuilding ? buildingTypeLabel(homeBuilding.type) : t('journey.card.none', undefined, 'None')}</b>
        </div>
      </div>
    );
  } else if (selection.kind === 'hero') {
    icon = 'hero';
    title = castName('hero', snapshot.savedProfile ?? undefined);
    statusPill = { label: t('journey.readOnlyBadge', undefined, 'Read-Only'), tone: 'teal' };
    content = (
      <div className="j-card-meta-list">
        <div className="j-kv-row">
          <span>{t('journey.card.heroCarrying', undefined, 'Carrying')}</span>
          <b>
            {world.hero.carrying
              ? `${world.hero.carrying.amount} ${resourceLabel(world.hero.carrying.kind)}`
              : t('journey.card.cargoEmpty', undefined, 'Empty')}
          </b>
        </div>
      </div>
    );
  } else if (selection.kind === 'rover') {
    icon = 'hauler';
    title = t('journey.card.roverState', undefined, 'Scout SUV');
    const stateLabel = world.rover.mounted
      ? t('journey.card.roverMounted', undefined, 'Mounted at save')
      : t('journey.card.roverParked', undefined, 'Parked at save');
    statusPill = { label: stateLabel, tone: world.rover.mounted ? 'teal' : 'slate' };
    content = (
      <div className="j-card-meta-list">
        <div className="j-kv-row">
          <span>{t('journey.card.status', undefined, 'Status')}</span>
          <b>{stateLabel}</b>
        </div>
      </div>
    );
  }

  return (
    <div className="j-right-dock">
      <section
        className="card j-entity-card"
        aria-label={t('journey.card.aria', undefined, 'Read-only item details')}
      >
        <header className="j-panel-head j-entity-head">
          <span className="j-head-icon-badge">
            <Icon name={icon} size={22} />
          </span>
          <div className="j-panel-head-title">
            <div className="j-entity-title-row">
              <h3>{title}</h3>
              {statusPill && (
                <span className={`j-status-pill is-${statusPill.tone}`}>{statusPill.label}</span>
              )}
            </div>
            {subtitle && <small>{subtitle}</small>}
          </div>
          <button
            type="button"
            className="j-close-btn"
            onClick={onClose}
            aria-label={t('common.close', undefined, 'Close')}
          >
            <Icon name="close" size={15} />
          </button>
        </header>

        <div className="j-entity-body">
          {content}

          <div className="j-card-actions">
            {codePayload && (
              <button
                type="button"
                className="kit kit-teal kit-sm"
                onClick={() => onOpenCode(codePayload!)}
              >
                {t('journey.card.viewCode', undefined, 'View Code')}
              </button>
            )}
            <button
              type="button"
              className="kit kit-cream kit-sm"
              onClick={() => onFocus(selection)}
            >
              {t('journey.card.focus', undefined, 'Focus Camera')}
            </button>
          </div>

          {footnotes.length > 0 && (
            <div className="j-card-footnotes">
              {footnotes.map((note, idx) => (
                <p key={idx}>{note}</p>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
