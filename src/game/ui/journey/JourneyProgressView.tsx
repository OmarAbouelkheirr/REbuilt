import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { castName } from '../../assistant/profile';
import { libraryEntry } from '../../content/library';
import { MISSIONS } from '../../content/missions';
import type {
  JourneyAnalytics,
  JourneyEvidencePointer,
  JourneyProjectItem,
} from '../../journey/snapshot';
import { displayPlace, t, useLocale } from '../../i18n';
import {
  buildingTypeLabel,
  displayMachineName,
  displayProgramName,
  displaySettlerName,
  libraryTitle,
  missionTitle,
  objectiveText,
} from '../../i18n/content';
import type { HelpClass } from '../../learningPath';
import type { EntityRef } from '../../sim/types';
import { Icon, type IconName } from '../Icons';
import type { JourneyCodePayload } from './JourneyCodeViewer';

function formatJournalPlayTime(seconds: number): string {
  const totalMins = Math.floor(Math.max(0, seconds) / 60);
  if (totalMins < 1) {
    return t('journey.parent.playTimeUnderMin', undefined, 'under 1 min');
  }
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hrs > 0) {
    return t('journey.parent.playTimeHrMin', { hrs, mins }, '{hrs}h {mins}m');
  }
  return t('journey.parent.playTimeMin', { mins }, '{mins} min');
}

function formatDateShort(ts: number, locale: string): string {
  if (!ts) return t('journey.card.unavailable', undefined, 'Unavailable');
  try {
    return new Date(ts).toLocaleString(locale === 'ar-EG' ? 'ar-EG' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return new Date(ts).toLocaleDateString();
  }
}

function objectiveLabel(objectiveId: string): string {
  for (const m of MISSIONS) {
    const found = m.objectives.find((o) => o.id === objectiveId);
    if (found) return objectiveText(found.id, found.text);
  }
  return objectiveId;
}

const HELP_STROKE_COLOR: Record<HelpClass, string> = {
  none: 'var(--ui-green)',
  clarify: 'var(--ui-teal)',
  concept: 'var(--ui-blue)',
  name: 'var(--ui-amber)',
  solution: 'var(--ui-rust)',
};

const SPEAKER_ICON: Record<string, IconName> = {
  mara: 'roleWorker',
  teo: 'roleEngineer',
  nadia: 'roleScout',
  ruth: 'people',
};

const SKILL_ICON: Record<string, IconName> = {
  sequence: 'hauler',
  loops: 'programs',
  variables: 'storage',
  conditionals: 'power',
  'building-code': 'build',
  functions: 'roleMechanic',
  lists: 'shop',
  errors: 'repairKits',
  encoding: 'tier',
  delegation: 'roleScout',
};

/**
 * Interactive My Progress & Parent Summary Dashboard (تقدّمي وملخّص ولي الأمر).
 * 100% local & read-only: real data visualizations, keyboard/hover/tap drilldowns,
 * strict source separation (Last Local Save vs Device Learning Journal),
 * no misleading scores, and both approved extras (Review Concept & Solved Settler Requests).
 */
export function JourneyProgressView({
  analytics,
  onClose,
  onOpenCode,
  onOpenConcept,
  onInspectEntity,
}: {
  analytics: JourneyAnalytics;
  onClose: () => void;
  onOpenCode: (payload: JourneyCodePayload) => void;
  onOpenConcept: (entryId: string) => void;
  onInspectEntity: (ref: EntityRef) => void;
}) {
  const locale = useLocale();
  const chapterLabel = locale === 'ar-EG' ? 'فصل' : 'Ch';

  const defaultChapterIdx = useMemo(() => {
    const cur = analytics.chapters.findIndex((c) => c.status === 'current');
    if (cur >= 0) return cur;
    return Math.max(0, analytics.chapters.length - 1);
  }, [analytics.chapters]);

  const defaultSkillId = useMemo(() => {
    const preferred =
      analytics.skills.find((s) => s.canReviewLibrary && s.status !== 'not_yet') ??
      analytics.skills.find((s) => s.canReviewLibrary) ??
      analytics.skills.find((s) => s.status !== 'not_yet') ??
      analytics.skills[0];
    return preferred?.id ?? '';
  }, [analytics.skills]);

  const [selectedChapterIdx, setSelectedChapterIdx] = useState<number>(defaultChapterIdx);
  const [selectedSkillId, setSelectedSkillId] = useState<string>(defaultSkillId);
  const [hoveredHelpKey, setHoveredHelpKey] = useState<HelpClass | null>(null);
  const [pinnedHelpKey, setPinnedHelpKey] = useState<HelpClass | null>(null);
  const activeHelpKey = hoveredHelpKey ?? pinnedHelpKey;
  const [activeErrorCat, setActiveErrorCat] = useState<string | null>(null);
  const [expandedReqId, setExpandedReqId] = useState<string | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const achievementsRef = useRef<HTMLDivElement>(null);
  const requestsRef = useRef<HTMLDivElement>(null);
  const chapterBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const skillBtnRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const selectedChapter = analytics.chapters[selectedChapterIdx] ?? analytics.chapters[0];
  const selectedSkill =
    analytics.skills.find((s) => s.id === selectedSkillId) ?? analytics.skills[0];

  const recordedSkillsCount = useMemo(
    () => analytics.skills.filter((s) => s.status !== 'not_yet').length,
    [analytics.skills],
  );

  const selectedChapterCompletions = useMemo(
    () =>
      selectedChapter
        ? analytics.achievements.filter((a) => a.chapter === selectedChapter.id)
        : [],
    [analytics.achievements, selectedChapter],
  );

  const selectedChapterSkills = useMemo(
    () =>
      selectedChapter
        ? analytics.skills.filter(
            (s) =>
              s.saveChapters.includes(selectedChapter.id) ||
              s.journalChapters.includes(selectedChapter.id),
          )
        : [],
    [analytics.skills, selectedChapter],
  );

  // Compute SVG Donut arcs for Help Breakdown (real data only).
  const donutRadius = 54;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    const total = analytics.helpSummary.classifiedTotal;
    if (total <= 0) return [];
    let offset = 0;
    return analytics.helpSummary.buckets
      .filter((b) => b.count > 0)
      .map((b) => {
        const fraction = b.count / total;
        const length = fraction * donutCircumference;
        const seg = {
          ...b,
          length,
          dashOffset: -offset,
          color: HELP_STROKE_COLOR[b.key],
        };
        offset += length;
        return seg;
      });
  }, [analytics.helpSummary, donutCircumference]);

  const activeHelpBucket = activeHelpKey
    ? analytics.helpSummary.buckets.find((b) => b.key === activeHelpKey) ?? null
    : null;

  // Chapter route progress percentage for the glowing trail line.
  const routeProgressPct = useMemo(() => {
    const total = Math.max(1, analytics.chapters.length - 1);
    if (analytics.saveSource.freePlay) return 100;
    const curIdx = analytics.chapters.findIndex((c) => c.status === 'current');
    if (curIdx < 0) return 100;
    return Math.round((curIdx / total) * 100);
  }, [analytics.chapters, analytics.saveSource.freePlay]);

  const projectDisplay = (proj: JourneyProjectItem) => {
    if (proj.kind === 'building' && proj.buildingType) {
      return {
        title: buildingTypeLabel(proj.buildingType),
        subtitle: displayPlace(proj.title),
      };
    }
    if (proj.kind === 'machine') {
      return {
        title: displayMachineName(proj.title),
        subtitle: displayProgramName(proj.subtitle),
      };
    }
    if (proj.kind === 'orders') {
      return {
        title: displaySettlerName(proj.title),
        subtitle: t('orders.title', undefined, proj.subtitle),
      };
    }
    return { title: proj.title, subtitle: proj.subtitle };
  };

  const openProjectCode = (proj: JourneyProjectItem) => {
    const shown = projectDisplay(proj);
    onOpenCode({
      title: proj.kind === 'building' ? `${shown.title} (${shown.subtitle})` : shown.title,
      subtitle: proj.kind === 'building' ? t('journey.card.appliedCode', undefined, 'Applied code') : shown.subtitle,
      sourceTag: t('journey.parent.tagCurrentCode', undefined, 'Current code in save'),
      appliedSource: proj.source,
      draftSource: proj.draftSource,
      statusMessage: proj.statusNote,
    });
  };

  const handleEvidencePointer = (ptr: JourneyEvidencePointer) => {
    if (ptr.kind === 'concept') {
      onOpenConcept(ptr.targetId);
      return;
    }
    if (ptr.kind === 'code') {
      const proj = analytics.projects.find((p) => p.id === ptr.targetId);
      if (proj) openProjectCode(proj);
      return;
    }
    if (ptr.kind === 'mission') {
      setHighlightId(`ach:${ptr.targetId}`);
      achievementsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    if (ptr.kind === 'request') {
      setHighlightId(`req:${ptr.targetId}`);
      setExpandedReqId(ptr.targetId);
      requestsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  };

  const handleChapterKeyDown = (idx: number, e: KeyboardEvent<HTMLButtonElement>) => {
    const len = analytics.chapters.length;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (idx + 1) % len;
      setSelectedChapterIdx(next);
      chapterBtnRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = (idx - 1 + len) % len;
      setSelectedChapterIdx(prev);
      chapterBtnRefs.current[prev]?.focus();
    }
  };

  const handleSkillKeyDown = (idx: number, e: KeyboardEvent<HTMLButtonElement>) => {
    const len = analytics.skills.length;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      const next = (idx + 1) % len;
      setSelectedSkillId(analytics.skills[next].id);
      skillBtnRefs.current[next]?.focus();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      const prev = (idx - 1 + len) % len;
      setSelectedSkillId(analytics.skills[prev].id);
      skillBtnRefs.current[prev]?.focus();
    }
  };

  const maxErrorCount = Math.max(1, ...analytics.errorBars.map((b) => b.count));

  const selectedSkillEntry = selectedSkill ? libraryEntry(selectedSkill.libraryEntryId) : null;
  const selectedSkillTitle = selectedSkillEntry
    ? libraryTitle(selectedSkillEntry.id, selectedSkillEntry.title)
    : (selectedSkill?.id ?? '');

  return (
    <div className="j-sheet-backdrop" onClick={onClose}>
      <section
        className="card j-sheet j-sheet-dashboard"
        role="dialog"
        aria-modal="true"
        aria-label={t('journey.prog.title', undefined, 'My Progress & Parent Summary')}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Fixed LTR Header: Icon Left, Close Right */}
        <header className="j-panel-head j-dash-head">
          <span className="j-head-icon-badge is-teal">
            <Icon name="tier" size={22} />
          </span>
          <div className="j-panel-head-title">
            <h2>{t('journey.prog.title', undefined, 'My Progress & Parent Summary')}</h2>
            <small>{t('journey.prog.sourcesTitle', undefined, 'Data Sources (Kept Separate)')}</small>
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

        <div className="j-sheet-body j-dash-body">
          <section className="j-dash-card j-dash-route-card" aria-label={t('journey.prog.q1Title', undefined, 'Where am I?')}>
            <div className="j-dash-card-head">
              <div className="j-dash-card-title">
                <span className="j-dash-icon-pill is-green">
                  <Icon name="roleScout" size={16} />
                </span>
                <h3>{t('journey.prog.q1Title', undefined, 'Where am I?')}</h3>
                <span className="j-tag-pill">
                  {t('journey.prog.campaignTrack', undefined, 'Campaign (Chapters 1–9)')}
                </span>
              </div>
              {analytics.saveSource.freePlay ? (
                <span className="j-tag-pill is-recorded">
                  {t('journey.prog.freePlayBadge', undefined, 'Free Play Active (separate from 9-chapter campaign)')}
                </span>
              ) : (
                <small className="j-micro-hint">
                  {t('journey.dash.routeHint', undefined, 'Tap or use arrow keys to inspect any chapter along the route')}
                </small>
              )}
            </div>

            {/* Interactive SVG-Connected Chapter Route Track */}
            <div className="j-route-track-wrap">
              <div className="j-route-rail" aria-hidden>
                <span className="j-route-rail-bg" />
                <span className="j-route-rail-fill" style={{ width: `${routeProgressPct}%` }} />
              </div>

              <div className="j-route-nodes" role="group" aria-label={t('journey.prog.campaignTrack', undefined, 'Campaign (Chapters 1–9)')}>
                {analytics.chapters.map((ch, idx) => {
                  const isSelected = idx === selectedChapterIdx;
                  const objPct =
                    ch.totalObjectives > 0
                      ? Math.round((ch.doneObjectives / ch.totalObjectives) * 100)
                      : 0;
                  const ringR = 21;
                  const ringC = 2 * Math.PI * ringR;
                  const ringFill = (objPct / 100) * ringC;

                  return (
                    <button
                      key={ch.id}
                      ref={(el) => {
                        chapterBtnRefs.current[idx] = el;
                      }}
                      type="button"
                      className={`j-route-node is-${ch.status} ${isSelected ? 'is-selected' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedChapterIdx(idx)}
                      onKeyDown={(e) => handleChapterKeyDown(idx, e)}
                    >
                      <span className="j-route-medallion">
                        {ch.status === 'current' && (
                          <svg className="j-route-ring" viewBox="0 0 48 48" aria-hidden>
                            <circle cx="24" cy="24" r={ringR} fill="none" stroke="var(--ui-card-deep)" strokeWidth="4" />
                            <circle
                              cx="24"
                              cy="24"
                              r={ringR}
                              fill="none"
                              stroke="var(--ui-amber-dark)"
                              strokeWidth="4"
                              strokeLinecap="round"
                              strokeDasharray={`${ringFill} ${ringC}`}
                              transform="rotate(-90 24 24)"
                            />
                          </svg>
                        )}
                        <span className="j-route-num j-num">{ch.number}</span>
                        {ch.mandatoryRequestStatus !== 'none' && (
                          <i
                            className={`j-route-req-pip ${ch.mandatoryRequestStatus === 'completed' ? 'is-live' : 'is-preview'}`}
                            title={
                              ch.mandatoryRequestStatus === 'completed'
                                ? t('journey.prog.reqLiveDone', undefined, 'Request completed in city')
                                : t('journey.prog.reqPreviewOnly', undefined, 'Request passed in preview')
                            }
                          />
                        )}
                      </span>
                      <span className="j-route-node-name">{missionTitle(ch.id, ch.title)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Chapter Inspector Drawer */}
            {selectedChapter && (
              <div className={`j-route-inspector is-${selectedChapter.status}`} aria-live="polite">
                <div className="j-route-inspector-main">
                  <div className="j-route-inspector-head">
                    <span className="j-ch-badge j-num">
                      {chapterLabel} {selectedChapter.number}
                    </span>
                    <b>{missionTitle(selectedChapter.id, selectedChapter.title)}</b>
                    <span
                      className={`j-tag-pill ${
                        selectedChapter.status === 'completed'
                          ? 'is-recorded'
                          : selectedChapter.status === 'current'
                            ? 'is-current'
                            : ''
                      }`}
                    >
                      {selectedChapter.status === 'completed'
                        ? t('journey.prog.chCompleted', undefined, 'Past chapter')
                        : selectedChapter.status === 'current'
                          ? t(
                              'journey.prog.chCurrent',
                              {
                                done: selectedChapter.doneObjectives,
                                total: selectedChapter.totalObjectives,
                              },
                              'In Progress ({done}/{total})',
                            )
                          : t('journey.prog.chUpcoming', undefined, 'Upcoming')}
                    </span>
                    {selectedChapter.mandatoryRequestStatus !== 'none' && (
                      <span
                        className={`j-tag-pill ${
                          selectedChapter.mandatoryRequestStatus === 'completed'
                            ? 'is-recorded'
                            : 'is-preview'
                        }`}
                      >
                        {selectedChapter.mandatoryRequestStatus === 'completed'
                          ? t('journey.prog.reqLiveDone', undefined, 'Request completed in city')
                          : t('journey.prog.reqPreviewOnly', undefined, 'Request passed in preview')}
                      </span>
                    )}
                  </div>

                  <div className="j-route-inspector-meta">
                    <div className="j-route-obj-meter">
                      <small>
                        {t(
                          'journey.dash.objectivesProgress',
                          {
                            done: selectedChapter.doneObjectives,
                            total: selectedChapter.totalObjectives,
                          },
                          'Chapter objectives: {done} / {total}',
                        )}
                      </small>
                      <div
                        className={`j-meter ${
                          selectedChapter.status === 'completed'
                            ? 'is-green'
                            : selectedChapter.status === 'current'
                              ? 'is-amber'
                              : ''
                        }`}
                      >
                        <i
                          style={{
                            width: `${
                              selectedChapter.totalObjectives > 0
                                ? Math.round(
                                    (selectedChapter.doneObjectives / selectedChapter.totalObjectives) * 100,
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="j-route-inspector-evidence">
                      <small>
                        {selectedChapterCompletions.length > 0
                          ? t(
                              'journey.dash.chapterCompletions',
                              { count: selectedChapterCompletions.length },
                              '{count} recorded coding mission(s) in this chapter',
                            )
                          : t(
                              'journey.dash.chapterNoCompletions',
                              undefined,
                              'No completed coding missions recorded for this chapter in this save.',
                            )}
                      </small>
                      {selectedChapterSkills.length > 0 && (
                        <div className="j-mini-pills">
                          {selectedChapterSkills.map((sk) => {
                            const ent = libraryEntry(sk.libraryEntryId);
                            return (
                              <span key={sk.id} className="j-tag-pill is-recorded">
                                {ent ? libraryTitle(ent.id, ent.title) : sk.id}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Compact Source Separation Ribbon */}
          <div className="j-dash-sources-strip">
            <div className="j-dash-sources-top">
              <div className="j-source-pills">
                <span className="j-source-pill is-save">
                  <i className="j-src-dot is-save" aria-hidden />
                  <b>{t('journey.prog.sourceSave', undefined, 'Last Local Save')}:</b>{' '}
                  <span>{formatDateShort(analytics.saveSource.savedAt, locale)}</span>
                </span>
                <span className="j-source-pill is-journal">
                  <i className="j-src-dot is-journal" aria-hidden />
                  <b>{t('journey.prog.sourceJournal', undefined, 'Device Learning Journal')}:</b>{' '}
                  <span>
                    {analytics.journalSource.hasData
                      ? formatJournalPlayTime(analytics.journalSource.totalPlaySeconds)
                      : t('journey.prog.sourceJournalMissing', undefined, 'Unavailable (no journal recorded on this device)')}
                  </span>
                </span>
                {analytics.journalSource.olderThanSave && (
                  <span className="j-source-warn-pill">
                    {t('journey.prog.journalOlderWarn', undefined, 'Note: This device journal started earlier than the current save.')}
                  </span>
                )}
              </div>
            </div>
            <details className="j-source-details">
              <summary>{t('journey.dash.sourceNoteToggle', undefined, 'Why sources stay separate')}</summary>
              <span className="j-privacy-pill">
                {t('journey.prog.privacyBadge', undefined, 'Local only · No AI calls · No code sent · No chat transcripts')}
              </span>
              <p className="j-source-micro-note">
                {t(
                  'journey.prog.sourceSeparationNote',
                  undefined,
                  'The device journal can persist across multiple games and is never automatically attributed to this saved city or merged into a single score.',
                )}
              </p>
            </details>
          </div>

          <div className="j-dash-hero-grid">
            {/* Parent Summary + KPI Telemetry + Evidence Jumps */}
            <section className="j-dash-card j-dash-parent-card">
              <div className="j-dash-card-head">
                <div className="j-dash-card-title">
                  <span className="j-dash-icon-pill is-teal">
                    <Icon name="hero" size={16} />
                  </span>
                  <h3>{t('journey.parent.title', undefined, 'Parent Summary')}</h3>
                </div>
                <span className="j-tag-pill is-recorded">
                  {t('journey.parent.localOnly', undefined, '100% Local Summary')}
                </span>
              </div>

              <div className="j-parent-copy">
                <p>
                  {analytics.saveSource.freePlay
                    ? t(
                        'journey.parent.saveSummaryFree',
                        {
                          total: analytics.saveSource.totalChapters,
                          requests: analytics.solvedRequests.length,
                        },
                        'Free Play is open. Chapter selection can prefill prior chapters and requests.',
                      )
                    : t(
                        'journey.parent.saveSummary',
                        {
                          done: analytics.saveSource.completedChaptersCount,
                          total: analytics.saveSource.totalChapters,
                          requests: analytics.solvedRequests.length,
                        },
                        'Campaign position: {done} of {total} chapters behind you. Chapter selection can prefill prior chapters and requests.',
                      )}
                </p>
              </div>

              {/* 4 Distinct Telemetry Counters (No Combined Score) */}
              <div className="j-kpi-row">
                <div className="j-kpi-tile is-amber">
                  <small>{t('journey.dash.kpiChapters', undefined, 'Chapters (Save)')}</small>
                  <b className="j-num">
                    {analytics.saveSource.freePlay
                      ? t('journey.summary.freePlay', undefined, 'Free Play')
                      : `${analytics.saveSource.completedChaptersCount}/${analytics.saveSource.totalChapters}`}
                  </b>
                </div>
                <div className="j-kpi-tile is-teal">
                  <small>{t('journey.dash.kpiSkills', undefined, 'Recorded skills')}</small>
                  <b className="j-num">
                    {recordedSkillsCount}/{analytics.skills.length}
                  </b>
                </div>
                <div className="j-kpi-tile is-green">
                  <small>{t('journey.dash.kpiCompletions', undefined, 'Missions (Save)')}</small>
                  <b className="j-num">{analytics.achievements.length}</b>
                </div>
                <div className="j-kpi-tile is-blue">
                  <small>{t('journey.dash.kpiRequests', undefined, 'Solved requests')}</small>
                  <b className="j-num">{analytics.solvedRequests.length}</b>
                </div>
              </div>

              {/* Jump to Saved Evidence */}
              <div className="j-evidence-block">
                <small className="j-sublabel">
                  {t('journey.parent.evidenceTitle', undefined, 'Jump to Saved Evidence')}
                </small>
                {analytics.parentEvidencePointers.length > 0 ? (
                  <div className="j-evidence-list">
                    {analytics.parentEvidencePointers.map((ptr) => {
                      const tagClass =
                        ptr.sourceTag === 'recorded_completion'
                          ? 'is-recorded'
                          : ptr.sourceTag === 'current_code'
                            ? 'is-current'
                            : 'is-preview';
                      const tagText =
                        ptr.sourceTag === 'recorded_completion'
                          ? t('journey.parent.tagRecorded', undefined, 'Recorded completion')
                          : ptr.sourceTag === 'current_code'
                            ? t('journey.parent.tagCurrentCode', undefined, 'Current code in save')
                            : ptr.sourceTag === 'library_concept'
                              ? t('journey.parent.tagLibrary', undefined, 'Library reference')
                              : t('journey.parent.tagRequest', undefined, 'Settler request');
                      const matchedProj =
                        ptr.kind === 'code'
                          ? analytics.projects.find((p) => p.id === ptr.targetId)
                          : undefined;
                      const labelVars =
                        matchedProj && matchedProj.kind === 'building' && matchedProj.buildingType
                          ? { ...ptr.labelVars, name: buildingTypeLabel(matchedProj.buildingType) }
                          : ptr.labelVars;
                      return (
                        <button
                          key={ptr.id}
                          type="button"
                          className="j-evidence-btn"
                          title={tagText}
                          onClick={() => handleEvidencePointer(ptr)}
                        >
                          <span className="j-evidence-label">
                            {t(ptr.labelKey, labelVars)}
                          </span>
                          <span className={`j-tag-pill ${tagClass}`} aria-hidden="true">{locale === 'ar-EG' ? '←' : '→'}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="j-empty-inline">
                    {t(
                      'journey.parent.noEvidence',
                      undefined,
                      'Save progress after completing a programming mission to link direct evidence here.',
                    )}
                  </p>
                )}
              </div>
            </section>

            {/* Q5: Interactive Help Breakdown SVG Donut */}
            <section className="j-dash-card j-dash-donut-card">
              <div className="j-dash-card-head">
                <div className="j-dash-card-title">
                  <span className="j-dash-icon-pill is-amber">
                    <Icon name="mood" size={16} />
                  </span>
                  <h3>{t('journey.prog.q5Title', undefined, 'How much help did I use?')}</h3>
                </div>
                <span className="j-tag-pill">
                  {t('journey.dash.sourceSaveTag', undefined, 'From Save')}
                </span>
              </div>

              {analytics.helpSummary.classifiedTotal > 0 ? (
                <div className="j-donut-layout">
                  <div className="j-donut-stage">
                    <svg
                      className="j-donut-svg"
                      viewBox="0 0 148 148"
                      role="img"
                      aria-label={t('journey.prog.q5Title', undefined, 'How much help did I use?')}
                    >
                      <circle
                        cx="74"
                        cy="74"
                        r={donutRadius}
                        fill="none"
                        stroke="var(--ui-card-deep)"
                        strokeWidth="18"
                      />
                      <g transform="rotate(-90 74 74)">
                        {donutSegments.map((seg) => {
                          const isActive = activeHelpKey === seg.key;
                          const isDimmed = activeHelpKey !== null && !isActive;
                          return (
                            <circle
                              key={seg.key}
                              cx="74"
                              cy="74"
                              r={donutRadius}
                              fill="none"
                              stroke={seg.color}
                              strokeWidth={isActive ? 22 : 18}
                              strokeDasharray={`${Math.max(0, seg.length - 1.5)} ${donutCircumference}`}
                              strokeDashoffset={seg.dashOffset}
                              className={`j-donut-seg ${isActive ? 'is-active' : ''} ${isDimmed ? 'is-dim' : ''}`}
                              onMouseEnter={() => setHoveredHelpKey(seg.key)}
                              onMouseLeave={() => setHoveredHelpKey(null)}
                              onClick={() =>
                                setPinnedHelpKey((prev) => (prev === seg.key ? null : seg.key))
                              }
                            />
                          );
                        })}
                      </g>
                    </svg>
                    <div className="j-donut-center" aria-live="polite">
                      {activeHelpBucket ? (
                        <>
                          <b className="j-num">
                            {activeHelpBucket.count}/{analytics.helpSummary.classifiedTotal}
                          </b>
                          {activeHelpBucket.pct !== null && (
                            <span className="j-donut-pct j-num">{activeHelpBucket.pct}%</span>
                          )}
                          <small>{t(`journey.prog.help.${activeHelpBucket.key}`)}</small>
                        </>
                      ) : (
                        <>
                          <b className="j-num">{analytics.helpSummary.classifiedTotal}</b>
                          <small>{t('journey.dash.donutTotal', undefined, 'Classified')}</small>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="j-donut-legend">
                    {analytics.helpSummary.buckets.map((b) => {
                      const isActive = activeHelpKey === b.key;
                      return (
                        <button
                          key={b.key}
                          type="button"
                          aria-pressed={pinnedHelpKey === b.key}
                          className={`j-donut-legend-btn ${isActive ? 'is-active' : ''} ${b.count === 0 ? 'is-zero' : ''}`}
                          onMouseEnter={() => setHoveredHelpKey(b.key)}
                          onMouseLeave={() => setHoveredHelpKey(null)}
                          onFocus={() => setHoveredHelpKey(b.key)}
                          onBlur={() => setHoveredHelpKey(null)}
                          onClick={() => setPinnedHelpKey((prev) => (prev === b.key ? null : b.key))}
                        >
                          <span className="j-donut-legend-label">
                            <i className={`j-dot is-${b.key}`} aria-hidden />
                            {t(`journey.prog.help.${b.key}`)}
                          </span>
                          <b className="j-num">
                            {b.count}/{analytics.helpSummary.classifiedTotal}
                            {b.pct !== null ? ` (${b.pct}%)` : ''}
                          </b>
                        </button>
                      );
                    })}
                    {!analytics.helpSummary.showPercent && (
                      <small className="j-micro-hint">
                        {t(
                          'journey.prog.helpFewDataNote',
                          undefined,
                          'Percentage hidden until at least 3 classified programming missions are completed.',
                        )}
                      </small>
                    )}
                  </div>
                </div>
              ) : (
                <div className="j-donut-empty-wrap">
                  <svg className="j-donut-svg is-empty" viewBox="0 0 148 148" aria-hidden>
                    <circle
                      cx="74"
                      cy="74"
                      r={donutRadius}
                      fill="none"
                      stroke="var(--ui-card-edge)"
                      strokeWidth="14"
                      strokeDasharray="8 7"
                    />
                  </svg>
                  <div className="j-donut-empty-copy">
                    <b>{t('journey.dash.donutEmpty', undefined, 'No classified data yet')}</b>
                    <p>
                      {t(
                        'journey.prog.helpNoData',
                        undefined,
                        'Unavailable — no classified programming completions in this save yet.',
                      )}
                    </p>
                  </div>
                </div>
              )}

              {analytics.helpSummary.unclassifiedCount > 0 && (
                <div className="j-unclassified-chip">
                  {t(
                    'journey.prog.helpUnclassified',
                    { count: analytics.helpSummary.unclassifiedCount },
                    'Legacy / unclassified completions (shown separately): {count}',
                  )}
                </div>
              )}

              {/* Separate Device Journal Counters */}
              <div className="j-journal-counters-strip">
                <div className="j-journal-counter-pill">
                  <span>{t('journey.prog.hubQuestionsCount', undefined, 'HUB questions (device journal)')}</span>
                  <b className="j-num">
                    {analytics.helpSummary.journalHubQuestions !== null
                      ? analytics.helpSummary.journalHubQuestions
                      : t('journey.card.unavailable', undefined, 'Unavailable')}
                  </b>
                </div>
                <div className="j-journal-counter-pill">
                  <span>{t('journey.prog.manualHintsCount', undefined, 'Manual hints (device journal)')}</span>
                  <b className="j-num">
                    {analytics.helpSummary.journalManualHints !== null
                      ? analytics.helpSummary.journalManualHints
                      : t('journey.card.unavailable', undefined, 'Unavailable')}
                  </b>
                </div>
              </div>

              <small className="j-micro-hint">
                {t(
                  'journey.prog.helpHonestyNote',
                  undefined,
                  'Mission help levels are distinct from HUB question counts. Asking about a concept does not reduce independence, and a question before a later success does not prove HUB fixed the error. No AI dependency percentage is computed.',
                )}
              </small>
            </section>
          </div>

          {/* ROW 3: Q2 — Interactive Skills Medallion Trail + Live Spotlight (Approved Extra #1) */}
          <section className="j-dash-card j-dash-skills-card">
            <div className="j-dash-card-head">
              <div className="j-dash-card-title">
                <span className="j-dash-icon-pill is-violet">
                  <Icon name="library" size={16} />
                </span>
                <h3>{t('journey.prog.q2Title', undefined, 'What did I learn and apply?')}</h3>
              </div>
              <div className="j-skill-legend">
                <span className="j-legend-chip">
                  <i className="j-state-dot is-reapplied" aria-hidden />
                  {t('journey.prog.skillReapplied', undefined, 'Used again in a later chapter')}
                </span>
                <span className="j-legend-chip">
                  <i className="j-state-dot is-recorded" aria-hidden />
                  {t('journey.prog.skillRecorded', undefined, 'Recorded in lesson')}
                </span>
                <span className="j-legend-chip">
                  <i className="j-state-dot is-not_yet" aria-hidden />
                  {t('journey.prog.skillNotYet', undefined, 'Not recorded yet')}
                </span>
              </div>
            </div>

            <div className="j-skills-interactive-layout">
              <div className="j-skill-medallions" role="group" aria-label={t('journey.prog.q2Title', undefined, 'What did I learn and apply?')}>
                {analytics.skills.map((skill, idx) => {
                  const entry = libraryEntry(skill.libraryEntryId);
                  const title = entry ? libraryTitle(entry.id, entry.title) : skill.id;
                  const isSelected = skill.id === selectedSkill?.id;
                  const iconName = SKILL_ICON[skill.id] ?? 'library';

                  return (
                    <button
                      key={skill.id}
                      ref={(el) => {
                        skillBtnRefs.current[idx] = el;
                      }}
                      type="button"
                      className={`j-skill-pill is-${skill.status} ${isSelected ? 'is-selected' : ''}`}
                      aria-pressed={isSelected}
                      onClick={() => setSelectedSkillId(skill.id)}
                      onKeyDown={(e) => handleSkillKeyDown(idx, e)}
                    >
                      <span className="j-skill-pill-top">
                        <span className="j-skill-pill-icon">
                          <Icon name={iconName} size={18} />
                        </span>
                        <span className="j-skill-source-dots" aria-hidden>
                          {skill.saveChapters.length > 0 && <i className="j-src-dot is-save" />}
                          {skill.journalChapters.length > 0 && <i className="j-src-dot is-journal" />}
                        </span>
                      </span>
                      <b className="j-skill-pill-name">{title}</b>
                      <small className="j-skill-pill-meta">
                        {skill.status === 'reapplied'
                          ? '★'
                          : skill.status === 'recorded'
                            ? '●'
                            : '○'}{' '}
                        {chapterLabel} {skill.teachChapter}
                      </small>
                    </button>
                  );
                })}
              </div>

              {/* Selected Skill Detail Spotlight + Approved Extra #1 (Review Concept) */}
              {selectedSkill && (
                <div className={`j-skill-spotlight is-${selectedSkill.status}`} aria-live="polite">
                  <div className="j-skill-spotlight-head">
                    <div>
                      <h4>{selectedSkillTitle}</h4>
                      <span
                        className={`j-tag-pill ${
                          selectedSkill.status === 'reapplied'
                            ? 'is-recorded'
                            : selectedSkill.status === 'recorded'
                              ? 'is-current'
                              : ''
                        }`}
                      >
                        {selectedSkill.status === 'reapplied'
                          ? t('journey.prog.skillReapplied', undefined, 'Used again in a later chapter')
                          : selectedSkill.status === 'recorded'
                            ? t('journey.prog.skillRecorded', undefined, 'Recorded in lesson')
                            : t('journey.prog.skillNotYet', undefined, 'Not recorded yet')}
                      </span>
                    </div>

                    {selectedSkill.canReviewLibrary ? (
                      <button
                        type="button"
                        className="kit kit-teal kit-sm"
                        onClick={() => onOpenConcept(selectedSkill.libraryEntryId)}
                      >
                        {t('journey.prog.reviewConcept', undefined, 'Review Concept')}
                      </button>
                    ) : (
                      <span className="j-tag-pill">
                        {t('journey.prog.conceptLocked', undefined, 'Locked in this save')}
                      </span>
                    )}
                  </div>

                  <div className="j-skill-chapters-split">
                    {selectedSkill.saveChapters.length > 0 && (
                      <div className="j-skill-ch-row">
                        <i className="j-src-dot is-save" aria-hidden />
                        <span>
                          {t(
                            'journey.prog.saveChapters',
                            {
                              list: selectedSkill.saveChapters
                                .map((c) => `${chapterLabel} ${c}`)
                                .join(', '),
                            },
                            'Save chapters: {list}',
                          )}
                        </span>
                      </div>
                    )}
                    {selectedSkill.journalChapters.length > 0 && (
                      <div className="j-skill-ch-row">
                        <i className="j-src-dot is-journal" aria-hidden />
                        <span>
                          {t(
                            'journey.prog.journalChapters',
                            {
                              list: selectedSkill.journalChapters
                                .map((c) => `${chapterLabel} ${c}`)
                                .join(', '),
                            },
                            'Device journal chapters: {list}',
                          )}
                        </span>
                      </div>
                    )}
                    {selectedSkill.saveChapters.length === 0 &&
                      selectedSkill.journalChapters.length === 0 && (
                        <p className="j-empty-inline">
                          {t(
                            'journey.dash.skillNoEvidenceYet',
                            undefined,
                            'No recorded coding attempt for this skill in this save or device journal yet.',
                          )}
                        </p>
                      )}
                  </div>

                  <small className="j-micro-hint">
                    {t(
                      'journey.prog.skillReuseCaveat',
                      undefined,
                      'Using a concept in a later chapter alone does not prove full independence.',
                    )}
                  </small>
                </div>
              )}
            </div>
          </section>

          {/* ROW 4: Q4 (Practice Error Chart) & Q3 (Recorded Completions vs Current Code) */}
          <div className="j-dash-split-grid">
            {/* Q4: Practice Error Bars (Device Learning Journal) */}
            <section className="j-dash-card">
              <div className="j-dash-card-head">
                <div className="j-dash-card-title">
                  <span className="j-dash-icon-pill is-rust">
                    <Icon name="repairKits" size={16} />
                  </span>
                  <h3>{t('journey.prog.q4Title', undefined, 'Where do I need practice?')}</h3>
                </div>
                <span className="j-tag-pill is-preview">
                  {t('journey.prog.errorsSourceTag', undefined, 'Source: Device Learning Journal')}
                </span>
              </div>

              {analytics.errorBars.length > 0 ? (
                <>
                  <div className="j-err-chart">
                    {analytics.errorBars.map((bar) => {
                      const pct = Math.max(14, Math.round((bar.count / maxErrorCount) * 100));
                      const isHovered = activeErrorCat === bar.category;
                      return (
                        <div
                          key={bar.category}
                          className={`j-err-row ${bar.isResourceBottleneck ? 'is-resource' : ''} ${isHovered ? 'is-active' : ''}`}
                          onMouseEnter={() => setActiveErrorCat(bar.category)}
                          onMouseLeave={() => setActiveErrorCat(null)}
                        >
                          <div className="j-err-row-head">
                            <span className="j-err-label">
                              <b>{t(`journey.prog.err.${bar.category}`)}</b>
                            </span>
                            <div className="j-err-actions">
                              <span className="j-err-count j-num">
                                {t('journey.dash.errorsCountLabel', { count: bar.count }, '{count}×')}
                              </span>
                              {bar.canReviewLibrary && (
                                <button
                                  type="button"
                                  className="kit kit-cream kit-sm"
                                  onClick={() => onOpenConcept(bar.reviewLibraryId)}
                                >
                                  {t('journey.prog.reviewConcept', undefined, 'Review Concept')}
                                </button>
                              )}
                            </div>
                          </div>
                          <div className={`j-err-track ${bar.isResourceBottleneck ? 'is-amber' : 'is-rust'}`}>
                            <span className="j-err-fill" style={{ width: `${pct}%` }} />
                          </div>
                          {bar.isResourceBottleneck && (
                            <small className="j-err-caveat">
                              {t(
                                'journey.prog.storageFullCaveat',
                                undefined,
                                'Storage full is a city resource bottleneck, not necessarily a coding mistake.',
                              )}
                            </small>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <small className="j-micro-hint">
                    {t(
                      'journey.dash.errorsTotal',
                      { total: analytics.totalRecordedErrors },
                      'Total recorded errors: {total}',
                    )}
                  </small>
                </>
              ) : (
                <div className="j-empty-box">
                  <Icon name="repairKits" size={26} />
                  <p>
                    {t(
                      'journey.prog.noErrors',
                      undefined,
                      'Unavailable — no recorded coding errors in the device journal.',
                    )}
                  </p>
                </div>
              )}
            </section>

            {/* Q3: What did I do well? (Recorded Completions vs Current Player Code) */}
            <section className="j-dash-card" ref={achievementsRef}>
              <div className="j-dash-card-head">
                <div className="j-dash-card-title">
                  <span className="j-dash-icon-pill is-teal">
                    <Icon name="programs" size={16} />
                  </span>
                  <h3>{t('journey.prog.q3Title', undefined, 'What did I do well?')}</h3>
                </div>
                <span className="j-tag-pill">
                  {t('journey.dash.sourceSaveTag', undefined, 'From Save')}
                </span>
              </div>

              <small className="j-micro-hint">
                {t(
                  'journey.prog.distinctionNote',
                  undefined,
                  'Current saved code is shown separately from past completions — we do not attribute a mission’s success to current code without a saved link.',
                )}
              </small>

              <div className="j-evidence-dual">
                <div className="j-evidence-col">
                  <span className="j-sublabel">
                    {t('journey.prog.recordedCompletions', undefined, 'Recorded mission completions (from save)')}
                  </span>
                  {analytics.achievements.length > 0 ? (
                    <div className="j-compact-list">
                      {analytics.achievements.map((ach) => (
                        <div
                          key={ach.id}
                          className={`j-ach-item ${highlightId === ach.id ? 'is-highlight' : ''}`}
                        >
                          <div className="j-ach-text">
                            <b>
                              {chapterLabel} {ach.chapter} · {objectiveLabel(ach.objectiveId)}
                            </b>
                            <small className="muted">
                              {t('journey.prog.runsCount', { runs: ach.runs }, '{runs} run(s)')}
                            </small>
                          </div>
                          <span className={`j-tag-pill j-help-tag is-${ach.helpClass}`}>
                            {t(`journey.prog.help.${ach.helpClass}`)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="j-empty-inline">
                      {t(
                        'journey.prog.noCompletions',
                        undefined,
                        'Unavailable — no completed programming objectives recorded in this save yet.',
                      )}
                    </p>
                  )}
                </div>

                <div className="j-evidence-col">
                  <span className="j-sublabel">
                    {t('journey.prog.currentSavedCode', undefined, 'Current player code in this save')}
                  </span>
                  {analytics.projects.length > 0 ? (
                    <div className="j-compact-list j-projects-scroll">
                      {analytics.projects.map((proj) => {
                        const shown = projectDisplay(proj);
                        return (
                          <div key={proj.id} className="j-ach-item">
                            <div className="j-ach-text">
                              <b>{shown.title}</b>
                              <small className="muted">{shown.subtitle}</small>
                            </div>
                            <div className="j-ach-btns">
                              <button
                                type="button"
                                className="kit kit-teal kit-sm"
                                onClick={() => openProjectCode(proj)}
                              >
                                {t('journey.prog.viewSavedCode', undefined, 'View Code')}
                              </button>
                              {proj.ref && (
                                <button
                                  type="button"
                                  className="kit kit-cream kit-sm"
                                  onClick={() => onInspectEntity(proj.ref!)}
                                >
                                  {t('journey.prog.openInCity', undefined, 'Show in City')}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="j-empty-inline">
                      {t(
                        'journey.prog.noProjects',
                        undefined,
                        'No player-authored code saved yet (templates and prologue scripts are excluded).',
                      )}
                    </p>
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* ROW 5: Approved Extra #2 — Solved Settler Requests */}
          <section className="j-dash-card" ref={requestsRef}>
            <div className="j-dash-card-head">
              <div className="j-dash-card-title">
                <span className="j-dash-icon-pill is-blue">
                  <Icon name="people" size={16} />
                </span>
                <h3>{t('journey.prog.requestsTitle', undefined, 'Solved Settler Requests')}</h3>
                <span className="j-tag-pill j-num">{analytics.solvedRequests.length}</span>
              </div>
              <small className="j-micro-hint">
                {t(
                  'journey.prog.requestsSelectionNote',
                  undefined,
                  'Includes requests unlocked automatically by chapter selection.',
                )}{' '}
                {t(
                  'journey.prog.reqBuildingNote',
                  undefined,
                  'Linked by building type only (not attributed to a specific building instance).',
                )}
              </small>
            </div>

            {analytics.solvedRequests.length > 0 ? (
              <div className="j-requests-grid">
                {analytics.solvedRequests.map((req) => {
                  const speakerName =
                    req.speaker === 'nadia'
                      ? t('cast.nadia.name', undefined, 'Nadia')
                      : castName(req.speaker);
                  const isExpanded = expandedReqId === req.id;
                  const spkIcon = SPEAKER_ICON[req.speaker] ?? 'people';
                  const realWorld = locale === 'ar-EG' ? req.realWorldAr : req.realWorldEn;

                  return (
                    <article
                      key={req.id}
                      className={`j-req-card ${highlightId === `req:${req.id}` ? 'is-highlight' : ''} ${isExpanded ? 'is-expanded' : ''}`}
                    >
                      <div className="j-req-head">
                        <span className="j-req-speaker">
                          <Icon name={spkIcon} size={18} />
                          <b>
                            {chapterLabel} {req.chapter} · {speakerName}
                          </b>
                        </span>
                        <span
                          className={`j-tag-pill ${req.status === 'completed' ? 'is-recorded' : 'is-preview'}`}
                        >
                          {req.status === 'completed'
                            ? t('journey.prog.reqStatusCompleted', undefined, 'Completed in City')
                            : t('journey.prog.reqStatusPreview', undefined, 'Passed in Preview')}
                        </span>
                      </div>

                      <p className="j-req-prompt">
                        {locale === 'ar-EG' ? req.promptAr : req.promptEn}
                      </p>

                      <div className="j-req-foot">
                        <span className="j-req-bld-chip">
                          {t(
                            'journey.prog.reqBuildingType',
                            { label: buildingTypeLabel(req.buildingType) },
                            'Related building type: {label}',
                          )}
                        </span>
                        {realWorld && (
                          <button
                            type="button"
                            className="j-req-more-btn"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedReqId((prev) => (prev === req.id ? null : req.id))
                            }
                          >
                            {t('journey.prog.reqRealWorld', undefined, 'Real-world link')}{' '}
                            {isExpanded ? '▴' : '▾'}
                          </button>
                        )}
                      </div>

                      {isExpanded && realWorld && (
                        <p className="j-req-realworld">{realWorld}</p>
                      )}
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="j-empty-box is-compact">
                <p>
                  {t('journey.prog.requestsEmpty', undefined, 'No settler requests solved in this save yet.')}
                </p>
              </div>
            )}
          </section>
        </div>
      </section>
    </div>
  );
}
