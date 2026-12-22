import { useCallback, useEffect, useMemo, useState } from 'react';
import { play } from '../../audio/sfx';
import { MISSIONS } from '../../content/missions';
import {
  buildJourneyAnalytics,
  buildJourneyEconomy,
  collectPlayerProjects,
  isBuildingProject,
  isMachineProject,
  loadJourneySaveSnapshot,
  type JourneyFilter,
  type JourneySnapshot,
  type JourneySnapshotReady,
} from '../../journey/snapshot';
import { exitJourney, getJourneySnapshot } from '../../journey/sessionBridge';
import { displayPlace, t, useLocale } from '../../i18n';
import {
  buildingTypeLabel,
  displayMachineName,
  displayProgramName,
  missionTitle,
  resourceLabel,
} from '../../i18n/content';
import { loadLearningJournal } from '../../report/learningJournal';
import type { EntityRef } from '../../sim/types';
import { useGame } from '../../store';
import { focusOn } from '../actions';
import { BUILDING_ICON, RESOURCE_ICON } from '../iconMaps';
import { Icon, type IconName } from '../Icons';
import { JourneyCodeViewer, type JourneyCodePayload } from './JourneyCodeViewer';
import { JourneyConceptSheet } from './JourneyConceptSheet';
import { JourneyEconomySheet } from './JourneyEconomySheet';
import { JourneyEntityCard } from './JourneyEntityCard';
import { JourneyProgressView } from './JourneyProgressView';
import { JourneyWorldLabels } from './JourneyWorldLabels';
import './journey.css';

type JourneyTab = 'city' | 'progress';
type ActiveDetail =
  | { kind: 'none' }
  | { kind: 'economy'; resource: 'materials' | 'supplies' | 'repairKits' | 'storage' | 'population' | null }
  | { kind: 'code'; payload: JourneyCodePayload; returnToTab: JourneyTab }
  | { kind: 'concept'; entryId: string };

function formatSaveTimestamp(ts: number, locale: string): string {
  if (!ts) return t('journey.savedUnknown', undefined, 'Save time unavailable');
  try {
    const formatted = new Date(ts).toLocaleString(locale === 'ar-EG' ? 'ar-EG' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    return t('journey.savedAt', { when: formatted }, 'Saved {when}');
  } catch {
    return t('journey.savedAt', { when: new Date(ts).toLocaleDateString() }, 'Saved {when}');
  }
}

function cityHeading(snap: JourneySnapshotReady): string {
  if (snap.director.s.phase === 'free') {
    return t('journey.freePlayTitle', undefined, 'Free Play · Home Valley');
  }
  const m = snap.director.mission ?? MISSIONS[snap.director.s.missionIndex];
  if (m) {
    return t(
      'journey.chapterTitle',
      { number: m.number, title: missionTitle(m.id, m.title) },
      'Ch {number} · {title}',
    );
  }
  return snap.rawLabel || t('title.subtitle', undefined, 'Home Valley');
}

function useCompactViewport(): boolean {
  const [compact, setCompact] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 1380 : false,
  );
  useEffect(() => {
    const onResize = () => setCompact(window.innerWidth <= 1380);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return compact;
}

/**
 * Top-level read-only My Journey (رحلتي) screen.
 * Preserves localStorage, journal, and learner profile untouched.
 */
export function JourneyScreen() {
  const locale = useLocale();
  const compact = useCompactViewport();
  const selection = useGame((s) => s.selection);

  const [snapshot] = useState<JourneySnapshot>(() => getJourneySnapshot() ?? loadJourneySaveSnapshot());
  const journal = useMemo(() => loadLearningJournal(), []);

  const [tab, setTab] = useState<JourneyTab>('city');
  const [filter, setFilter] = useState<JourneyFilter>('all');
  const [summaryToggle, setSummaryToggle] = useState<{ selKey: string; collapsed: boolean } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [detail, setDetail] = useState<ActiveDetail>({ kind: 'none' });

  const readySnap = snapshot.status === 'ready' ? snapshot : null;

  const economy = useMemo(
    () => (readySnap ? buildJourneyEconomy(readySnap.world) : null),
    [readySnap],
  );
  const analytics = useMemo(
    () => (readySnap ? buildJourneyAnalytics(readySnap, journal) : null),
    [readySnap, journal],
  );
  const projects = useMemo(
    () => (readySnap ? collectPlayerProjects(readySnap.world) : []),
    [readySnap],
  );

  // On laptop viewports, auto-collapse the left summary card when an entity card opens
  // unless the user explicitly toggled it for the current selection.
  const selectionKey = selection ? `${selection.kind}:${selection.id}` : '';
  const summaryCollapsed =
    summaryToggle && summaryToggle.selKey === selectionKey
      ? summaryToggle.collapsed
      : Boolean(compact && selection);

  const selectEntity = useCallback(
    (ref: EntityRef, focusCamera = true) => {
      useGame.setState({ selection: ref });
      if (readySnap && focusCamera) {
        focusOn(readySnap.world, ref);
      }
      play('select');
    },
    [readySnap],
  );

  const resetOverview = useCallback(() => {
    if (!readySnap) return;
    const hub = readySnap.world.buildings.find((b) => b.type === 'hub');
    const cx = hub ? (readySnap.world.hero.x + hub.x) * 0.5 : readySnap.world.hero.x;
    const cz = hub ? (readySnap.world.hero.z + hub.z) * 0.5 : readySnap.world.hero.z;
    useGame.setState({ cameraFocus: { x: cx, z: cz, ts: performance.now() } });
    play('click');
  }, [readySnap]);

  // Escape / Back stack: Concept Review -> Code -> Economy -> List -> Progress Tab -> Entity Card -> Main Menu.
  const handleBack = useCallback(() => {
    play('click');
    if (detail.kind === 'concept') {
      setDetail({ kind: 'none' });
      return;
    }
    if (detail.kind === 'code') {
      const returnTab = detail.returnToTab;
      setDetail({ kind: 'none' });
      setTab(returnTab);
      return;
    }
    if (detail.kind === 'economy') {
      setDetail({ kind: 'none' });
      return;
    }
    if (moreOpen) {
      setMoreOpen(false);
      return;
    }
    if (tab === 'progress') {
      setTab('city');
      return;
    }
    if (listOpen) {
      setListOpen(false);
      return;
    }
    if (useGame.getState().selection) {
      useGame.setState({ selection: null });
      return;
    }
    exitJourney();
  }, [detail, listOpen, moreOpen, tab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleBack();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleBack]);

  // Empty or corrupted save states (never overwrite or clear localStorage!)
  if (!readySnap || !economy || !analytics) {
    const isCorrupted = snapshot.status === 'corrupted';
    const hasJournal =
      journal.firstPlayedAt > 0 || journal.totalPlaySeconds > 0 || Object.keys(journal.chapters).length > 0;
    return (
      <div className="journey-hud" data-journey-state={snapshot.status}>
        <div className="j-empty-wrap">
          <section className="card j-empty-card" role="dialog" aria-modal="true">
            <div className="j-panel-head" style={{ padding: 0, borderBottom: 0 }}>
              <Icon name="tier" size={28} />
              <div className="j-panel-head-title">
                <h1>
                  {isCorrupted
                    ? t('journey.corrupted.title', undefined, 'Saved city could not be read')
                    : t('journey.empty.title', undefined, 'Your journey starts with your first save')}
                </h1>
              </div>
              <span className="j-readonly-badge">
                {t('journey.readOnlyBadge', undefined, 'Read-Only')}
              </span>
            </div>
            <p>
              {isCorrupted
                ? t(
                    'journey.corrupted.body',
                    undefined,
                    'The local save file appears damaged or unreadable. Nothing was overwritten or deleted — you can return safely to the main menu.',
                  )
                : t(
                    'journey.empty.body',
                    undefined,
                    'Play the campaign and save once to explore your 3D city, inspect your code, and view learning evidence here.',
                  )}
            </p>
            {!isCorrupted && hasJournal && (
              <div className="j-callout is-info">
                {t(
                  'journey.empty.journalHint',
                  undefined,
                  'A device learning journal was found, but no saved city exists yet. Start or save a game to unlock My City.',
                )}
              </div>
            )}
            <div>
              <button
                type="button"
                className="kit kit-amber"
                onClick={() => {
                  play('click');
                  exitJourney();
                }}
              >
                {t('journey.safeBack', undefined, 'Return to Main Menu')}
              </button>
            </div>
          </section>
        </div>
      </div>
    );
  }

  // Build filtered entity list for keyboard-accessible browsing
  const listItems: Array<{
    key: string;
    ref: EntityRef;
    icon: IconName;
    title: string;
    subtitle: string;
    hasCode: boolean;
  }> = [];

  if (filter === 'all' || filter === 'buildings' || filter === 'projects') {
    for (const b of readySnap.world.buildings) {
      const isProj = isBuildingProject(readySnap.world, b.id);
      if (filter === 'projects' && !isProj) continue;
      listItems.push({
        key: `b:${b.id}`,
        ref: { kind: 'building', id: b.id },
        icon: BUILDING_ICON[b.type] ?? 'build',
        title: buildingTypeLabel(b.type),
        subtitle: displayPlace(b.name),
        hasCode: isProj,
      });
    }
  }

  if (filter === 'all' || filter === 'machines' || filter === 'projects') {
    for (const m of readySnap.world.machines) {
      const isProj = isMachineProject(readySnap.world, m.id);
      if (filter === 'projects' && !isProj) continue;
      const prog = m.programId ? readySnap.world.program(m.programId) : undefined;
      listItems.push({
        key: `m:${m.id}`,
        ref: { kind: 'machine', id: m.id },
        icon: 'hauler',
        title: displayMachineName(m.name),
        subtitle: prog ? displayProgramName(prog.name) : t('journey.card.unavailable', undefined, 'Unavailable'),
        hasCode: Boolean(prog),
      });
    }
  }

  const openEconomy = (
    resource: 'materials' | 'supplies' | 'repairKits' | 'storage' | 'population' | null,
  ) => {
    setMoreOpen(false);
    setTab('city');
    setDetail({ kind: 'economy', resource });
    play('click');
  };

  const openListWithFilter = (nextFilter: JourneyFilter) => {
    setFilter(nextFilter);
    setTab('city');
    setDetail({ kind: 'none' });
    setListOpen(true);
    play('click');
  };

  const showCityHud = tab === 'city' && detail.kind === 'none';

  return (
    <div className="journey-hud" data-journey-state="ready" data-journey-tab={tab} data-journey-filter={filter}>
      {/* Read-only 3D world labels (shown when viewing the city) */}
      {showCityHud && (
        <JourneyWorldLabels
          world={readySnap.world}
          filter={filter}
          selection={selection}
          onSelect={(ref) => selectEntity(ref, true)}
        />
      )}

      {/* Familiar Top Bar (no speed, no time-skip, no gameplay commands) */}
      <header className="j-topbar" role="banner">
        <div className="j-tb-group">
          <div className="j-identity-pill">
            <div className="j-identity-text">
              <b>{cityHeading(readySnap)}</b>
              <small>{formatSaveTimestamp(readySnap.savedAt, locale)}</small>
            </div>
            <span className="j-readonly-badge" data-testid="journey-readonly-badge">
              {t('journey.readOnlyBadge', undefined, 'Read-Only')}
            </span>
          </div>

          <div className="j-tabs" role="tablist" aria-label={t('journey.titleBtn', undefined, 'My Journey')}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'city'}
              className={`j-tab-btn ${tab === 'city' ? 'is-active' : ''}`}
              onClick={() => {
                setTab('city');
                setDetail({ kind: 'none' });
                play('click');
              }}
            >
              {t('journey.tab.city', undefined, 'My City')}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'progress'}
              className={`j-tab-btn ${tab === 'progress' ? 'is-active' : ''}`}
              onClick={() => {
                setTab('progress');
                setDetail({ kind: 'none' });
                setMoreOpen(false);
                play('click');
              }}
            >
              {t('journey.tab.progress', undefined, 'My Progress')}
            </button>
          </div>
        </div>

        <div className="j-tb-group">
          <button
            type="button"
            className={`j-stat-btn ${detail.kind === 'economy' && detail.resource === 'population' ? 'is-active' : ''}`}
            onClick={() => openEconomy('population')}
          >
            <Icon name="people" size={20} />
            <b>{economy.population.settlers}</b>
          </button>

          <button
            type="button"
            className={`j-stat-btn ${detail.kind === 'economy' && detail.resource === 'storage' ? 'is-active' : ''}`}
            onClick={() => openEconomy('storage')}
          >
            <Icon name="storage" size={20} />
            <b>
              {economy.storage.used}/{economy.storage.capacity}
            </b>
          </button>

          <button
            type="button"
            className={`j-stat-btn ${detail.kind === 'economy' && detail.resource === 'materials' ? 'is-active' : ''}`}
            onClick={() => openEconomy('materials')}
          >
            <Icon name={RESOURCE_ICON.materials} size={20} />
            <b>{economy.storage.materials}</b>
          </button>

          {!compact ? (
            <>
              <button
                type="button"
                className={`j-stat-btn ${detail.kind === 'economy' && detail.resource === 'supplies' ? 'is-active' : ''}`}
                onClick={() => openEconomy('supplies')}
              >
                <Icon name={RESOURCE_ICON.supplies} size={20} />
                <b>{economy.storage.supplies}</b>
              </button>
              <button
                type="button"
                className={`j-stat-btn ${detail.kind === 'economy' && detail.resource === 'repairKits' ? 'is-active' : ''}`}
                onClick={() => openEconomy('repairKits')}
              >
                <Icon name={RESOURCE_ICON.repairKits} size={20} />
                <b>{economy.storage.repairKits}</b>
              </button>
            </>
          ) : (
            <div className="j-more-wrap">
              <button
                type="button"
                className={`j-stat-btn ${moreOpen ? 'is-active' : ''}`}
                onClick={() => {
                  setMoreOpen((v) => !v);
                  play('click');
                }}
                aria-expanded={moreOpen}
              >
                <b>{t('journey.moreResources', undefined, 'More')}</b>
              </button>
              {moreOpen && (
                <div className="card j-more-menu">
                  <button type="button" className="j-stat-btn" onClick={() => openEconomy('supplies')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Icon name={RESOURCE_ICON.supplies} size={18} />
                      {resourceLabel('supplies')}
                    </span>
                    <b>{economy.storage.supplies}</b>
                  </button>
                  <button type="button" className="j-stat-btn" onClick={() => openEconomy('repairKits')}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                      <Icon name={RESOURCE_ICON.repairKits} size={18} />
                      {resourceLabel('repairKits')}
                    </span>
                    <b>{economy.storage.repairKits}</b>
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="kit kit-cream kit-sm"
            onClick={() => {
              play('click');
              exitJourney();
            }}
          >
            {t('journey.backToMenu', undefined, 'Main Menu')}
          </button>
        </div>
      </header>

      {/* Left Collapsible City Snapshot + Keyboard-Accessible Entity List */}
      {showCityHud && (
        <div className="j-left-stack">
          <section className="card j-summary-card">
            <div className="j-summary-head">
              <span className="j-summary-title">
                <Icon name="tier" size={18} />
                {t('journey.summary.title', undefined, 'City Snapshot')}
              </span>
              <button
                type="button"
                className="j-collapse-btn"
                onClick={() => {
                  setSummaryToggle({ selKey: selectionKey, collapsed: !summaryCollapsed });
                  play('click');
                }}
                aria-expanded={!summaryCollapsed}
                aria-label={
                  summaryCollapsed
                    ? t('journey.summary.expand', undefined, 'Expand snapshot')
                    : t('journey.summary.collapse', undefined, 'Collapse snapshot')
                }
              >
                {summaryCollapsed ? '+' : '−'}
              </button>
            </div>
            {!summaryCollapsed && (
              <div className="j-summary-grid">
                <button
                  type="button"
                  className="j-summary-tile"
                  onClick={() => {
                    setTab('progress');
                    play('click');
                  }}
                >
                  <small>{t('journey.summary.chapters', undefined, 'Chapters')}</small>
                  <b>
                    {analytics.saveSource.freePlay
                      ? t('journey.summary.freePlay', undefined, 'Free Play')
                      : t(
                          'journey.summary.chaptersVal',
                          {
                            done: analytics.saveSource.completedChaptersCount,
                            total: analytics.saveSource.totalChapters,
                          },
                          '{done} / {total}',
                        )}
                  </b>
                </button>
                <button
                  type="button"
                  className="j-summary-tile"
                  onClick={() => openListWithFilter('buildings')}
                >
                  <small>{t('journey.summary.buildings', undefined, 'Buildings')}</small>
                  <b>{readySnap.world.buildings.length}</b>
                </button>
                <button
                  type="button"
                  className="j-summary-tile"
                  onClick={() => openListWithFilter('machines')}
                >
                  <small>{t('journey.summary.machines', undefined, 'Machines')}</small>
                  <b>{readySnap.world.machines.length}</b>
                </button>
                <button
                  type="button"
                  className="j-summary-tile"
                  onClick={() => openListWithFilter('projects')}
                >
                  <small>{t('journey.summary.projects', undefined, 'My Projects')}</small>
                  <b>{projects.length}</b>
                </button>
              </div>
            )}
          </section>

          {listOpen && (
            <section className="card j-entity-list-card" aria-label={t('journey.list.title', undefined, 'Browse City Items')}>
              <header className="j-panel-head">
                <Icon name="build" size={20} />
                <div className="j-panel-head-title">
                  <h3>{t('journey.list.title', undefined, 'Browse City Items')}</h3>
                  <small>{t('journey.list.selectHint', undefined, 'Click or press Enter to focus camera')}</small>
                </div>
                <button
                  type="button"
                  className="j-close-btn"
                  onClick={() => {
                    setListOpen(false);
                    play('click');
                  }}
                  aria-label={t('common.close', undefined, 'Close')}
                >
                  <Icon name="close" size={14} />
                </button>
              </header>
              <div className="j-list-scroll">
                {listItems.length === 0 ? (
                  <p className="muted" style={{ margin: '0.4rem' }}>
                    {t('journey.list.empty', undefined, 'No items match this filter.')}
                  </p>
                ) : (
                  listItems.map((item) => {
                    const isSel =
                      selection?.kind === item.ref.kind && selection.id === item.ref.id;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        className={`j-list-item ${isSel ? 'is-selected' : ''}`}
                        onClick={() => selectEntity(item.ref, true)}
                      >
                        <Icon name={item.icon} size={20} />
                        <span className="j-list-item-body">
                          <b>{item.title}</b>
                          <small>{item.subtitle}</small>
                        </span>
                        {item.hasCode && (
                          <span className="j-list-badge">
                            {t('programs.code', undefined, 'Code')}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Right Docked Read-Only Entity Card (swaps content when selecting another entity) */}
      {showCityHud && selection && (
        <JourneyEntityCard
          snapshot={readySnap}
          selection={selection}
          onClose={() => {
            useGame.setState({ selection: null });
            play('click');
          }}
          onFocus={(ref) => focusOn(readySnap.world, ref)}
          onOpenCode={(payload) => {
            setDetail({ kind: 'code', payload, returnToTab: 'city' });
            play('click');
          }}
        />
      )}

      {/* Bottom Command / Filter Bar */}
      {showCityHud && (
        <nav className="j-commandbar" aria-label={t('journey.tab.city', undefined, 'My City')}>
          {(
            [
              ['all', t('journey.filter.all', undefined, 'All')],
              ['buildings', t('journey.filter.buildings', undefined, 'Buildings')],
              ['machines', t('journey.filter.machines', undefined, 'Machines')],
              ['projects', t('journey.filter.projects', undefined, 'My Projects')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`j-filter-btn ${filter === id ? 'is-active' : ''}`}
              aria-pressed={filter === id}
              onClick={() => {
                setFilter(id);
                if (id !== 'all') setListOpen(true);
                play('click');
              }}
            >
              {label}
            </button>
          ))}
          <span className="j-filter-divider" aria-hidden />
          <button type="button" className="j-filter-btn" onClick={resetOverview}>
            {t('journey.action.overview', undefined, 'Reset Overview')}
          </button>
        </nav>
      )}

      {/* Single Details Panel at a Time */}
      {detail.kind === 'economy' && (
        <JourneyEconomySheet
          economy={economy}
          highlightResource={detail.resource}
          onClose={() => {
            setDetail({ kind: 'none' });
            play('click');
          }}
        />
      )}

      {detail.kind === 'code' && (
        <JourneyCodeViewer
          payload={detail.payload}
          onClose={() => {
            const returnTab = detail.returnToTab;
            setDetail({ kind: 'none' });
            setTab(returnTab);
            play('click');
          }}
        />
      )}

      {detail.kind === 'concept' && (
        <JourneyConceptSheet
          entryId={detail.entryId}
          onClose={() => {
            setDetail({ kind: 'none' });
            play('click');
          }}
        />
      )}

      {tab === 'progress' && detail.kind === 'none' && (
        <JourneyProgressView
          analytics={analytics}
          onClose={() => {
            setTab('city');
            play('click');
          }}
          onOpenCode={(payload) => {
            setDetail({ kind: 'code', payload, returnToTab: 'progress' });
            play('click');
          }}
          onOpenConcept={(entryId) => {
            setDetail({ kind: 'concept', entryId });
            play('click');
          }}
          onInspectEntity={(ref) => {
            setTab('city');
            setDetail({ kind: 'none' });
            selectEntity(ref, true);
          }}
        />
      )}
    </div>
  );
}
