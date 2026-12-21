import { useEffect, useMemo, useState } from 'react';
import { displayCode, useCodeLanguage } from '../../i18n';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { buildParentReport, type AiParentNotes, type HintBar, type SkillRow } from '../../report/parentReport';
import { loadOptionalAiParagraph, summaryFromJournal } from '../../report/parentReportAi';
import { loadLearningJournal } from '../../report/learningJournal';
import { ReportSkillMap3D } from './ReportSkillMap3D';
import '../styles/parentReport.css';

type AtlasTab = 'atlas' | 'analysis' | 'certificate';

const LEVEL_META: Record<
  SkillRow['level'],
  { labelAr: string; shortAr: string; pct: number; hintAr: string; stateAr: string }
> = {
  independent: {
    labelAr: 'إتقان مستقل',
    shortAr: 'مكتمل ومستقل',
    pct: 100,
    hintAr: 'أعاد استخدام المفهوم بنجاح في شباتر لاحقة دون توجيه مباشر.',
    stateAr: 'مبني ويعمل بكامل طاقته',
  },
  learned: {
    labelAr: 'تم التعلّم',
    shortAr: 'مُطبَّق في الدرس',
    pct: 64,
    hintAr: 'استوعب المفهوم وطبّقه داخل الدرس، ومع الاستخدام المتكرر يرتقي للإتقان المستقل.',
    stateAr: 'مبني ومُشغَّل بنجاح',
  },
  upcoming: {
    labelAr: 'مخطط قادم',
    shortAr: 'قيد التخطيط',
    pct: 0,
    hintAr: 'تُفتح هذه المحطة في الشباتر القادمة مع توسّع شبكة الوادي.',
    stateAr: 'مخطط ثلاثي الأبعاد بانتظار البناء',
  },
};

const LANDMARK_NAMES_AR: Record<string, string> = {
  sequence: 'المركز الرئيسي',
  loops: 'مولّد الطاقة الدوّار',
  variables: 'مستودع الموارد',
  conditionals: 'محطة التحويل الكهربائي',
  'building-code': 'ورشة الصيانة الآلية',
  functions: 'مصفوفة الطاقة الشمسية',
  lists: 'الحي السكني',
  errors: 'محطة إمداد المياه',
  messages: 'برج الاتصال اللاسلكي',
  debugging: 'مركز التشخيص والمتابعة',
};

function IconPrint() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="6 9 6 2 18 2 18 9" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect x="6" y="14" width="12" height="8" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

function IconPlay() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <polygon points="6 4 20 12 6 20 6 4" />
    </svg>
  );
}

function IconStop() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <rect x="5" y="5" width="14" height="14" rx="2" />
    </svg>
  );
}

function IconOrbit() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a8 8 0 1 0-2.4 3.4" />
      <polyline points="19 10 19.4 15 14.5 14.5" />
    </svg>
  );
}

function IconReset() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <polyline points="3 3 3 8 8 8" />
    </svg>
  );
}

function IconShield() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      <polyline points="9 12 11 14 15 10" />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

/** 5-axis pentagonal competency radar derived live from the student's skills & solo fixes. */
function CompetencyRadar({
  skills,
  soloRatio,
}: {
  skills: SkillRow[];
  soloRatio: number;
}) {
  const scoreOf = (ids: string[]) => {
    const matched = skills.filter((s) => ids.includes(s.id));
    if (matched.length === 0) return 0.18;
    const sum = matched.reduce((acc, s) => acc + (s.level === 'independent' ? 1 : s.level === 'learned' ? 0.65 : 0.14), 0);
    return sum / matched.length;
  };

  const axes = [
    { label: 'التسلسل والمنطق', value: scoreOf(['sequence', 'conditionals']) },
    { label: 'التكرار والبيانات', value: scoreOf(['loops', 'variables', 'lists']) },
    { label: 'الهندسة والدوال', value: scoreOf(['building-code', 'functions']) },
    { label: 'الأخطاء والتتبع', value: scoreOf(['errors', 'debugging']) },
    { label: 'الاستقلالية', value: Math.max(0.2, soloRatio) },
  ];

  const cx = 100;
  const cy = 96;
  const maxR = 62;

  const pointAt = (i: number, ratio: number) => {
    const angle = -Math.PI / 2 + (i * Math.PI * 2) / axes.length;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio] as const;
  };

  const rings = [0.33, 0.66, 1];
  const polyPoints = axes.map((a, i) => pointAt(i, a.value).join(',')).join(' ');

  return (
    <div className="radar-widget" aria-label="رادار المهارات البرمجية">
      <div className="radar-head">
        <span>رادار الكفاءة</span>
        <strong>5 محاور</strong>
      </div>
      <svg viewBox="0 0 200 192" className="radar-svg" role="img">
        {rings.map((r) => (
          <polygon
            key={r}
            className="radar-ring"
            points={axes.map((_, i) => pointAt(i, r).join(',')).join(' ')}
          />
        ))}
        {axes.map((_, i) => {
          const [x, y] = pointAt(i, 1);
          return <line key={i} className="radar-axis" x1={cx} y1={cy} x2={x} y2={y} />;
        })}
        <polygon className="radar-area" points={polyPoints} />
        {axes.map((a, i) => {
          const [x, y] = pointAt(i, a.value);
          const [lx, ly] = pointAt(i, 1.24);
          return (
            <g key={a.label}>
              <circle className="radar-dot" cx={x} cy={y} r="3.2" />
              <text className="radar-label" x={lx} y={ly} textAnchor="middle" dominantBaseline="middle">
                {a.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function InteractiveHintChart({ bars, emptyText }: { bars: HintBar[]; emptyText: string }) {
  const [activeId, setActiveId] = useState<string | null>(null);
  if (bars.length === 0) return <p className="atlas-muted">{emptyText}</p>;
  const max = Math.max(1, ...bars.map((b) => b.hints));
  const active = bars.find((b) => b.id === activeId) ?? null;

  return (
    <div className="editorial-chart">
      <div className="editorial-bars" role="img" aria-label="توزيع التلميحات حسب الشباتر">
        {bars.map((bar) => {
          const pct = bar.hints === 0 ? 6 : Math.max(16, Math.round((bar.hints / max) * 100));
          const isActive = activeId === bar.id;
          return (
            <button
              key={bar.id}
              type="button"
              className={`ed-bar-col${isActive ? ' is-active' : ''}`}
              onMouseEnter={() => setActiveId(bar.id)}
              onFocus={() => setActiveId(bar.id)}
              onClick={() => setActiveId(bar.id)}
            >
              <span className="ed-bar-val">{bar.hints}</span>
              <span className="ed-bar-well">
                <span className={`ed-bar-fill${bar.hints === 0 ? ' is-clean' : ''}`} style={{ height: `${pct}%` }} />
              </span>
              <span className="ed-bar-lbl">{bar.label}</span>
            </button>
          );
        })}
      </div>
      <div className="ed-chart-foot">
        {active
          ? `الشابتر ${active.label} — ${active.hints} ${active.hints === 1 ? 'تلميح واحد' : 'تلميحات'}`
          : 'مرّر المؤشر فوق أي عمود لعرض عدد التلميحات.'}
      </div>
    </div>
  );
}

function InteractiveCodeBlueprint({
  name,
  source,
  explanationAr,
}: {
  name: string;
  source: string;
  explanationAr: string[];
}) {
  const codeLang = useCodeLanguage();
  const [activeLine, setActiveLine] = useState<number>(0);
  const codeLines = useMemo(() => source.split('\n').filter((raw) => raw.trim().length > 0), [source]);

  return (
    <div className="blueprint-split">
      <div className="blueprint-code" dir={codeLang === 'ar' ? 'rtl' : 'ltr'}>
        <div className="blueprint-bar">
          <span className="blueprint-filename">{name}</span>
          <span className="blueprint-tag">REBOOT SCRIPT</span>
        </div>
        <div className="blueprint-lines">
          {codeLines.map((line, idx) => (
            <button
              key={`${idx}-${line}`}
              type="button"
              className={`bp-line${activeLine === idx ? ' is-active' : ''}`}
              onMouseEnter={() => setActiveLine(idx)}
              onClick={() => setActiveLine(idx)}
            >
              <span className="bp-no">{String(idx + 1).padStart(2, '0')}</span>
              <code>{displayCode(line)}</code>
            </button>
          ))}
        </div>
      </div>

      <div className="blueprint-notes" dir="rtl">
        <div className="blueprint-notes-head">القراءة التحليلية سطراً بسطر</div>
        <ol className="bp-gloss-list">
          {explanationAr.map((gloss, idx) => (
            <li
              key={`${idx}-${gloss}`}
              className={activeLine === idx ? 'is-active' : ''}
              onMouseEnter={() => setActiveLine(idx)}
              onClick={() => setActiveLine(idx)}
            >
              <span className="bp-gloss-idx">{String(idx + 1).padStart(2, '0')}</span>
              <span>{gloss}</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function ParentReportModal({ world }: { world: GameWorld }) {
  const director = useGame((s) => s.director);
  const profile = useGame((s) => s.profile);
  const journal = useMemo(() => loadLearningJournal(), []);
  const [ai, setAi] = useState<AiParentNotes | null>(null);
  const [tab, setTab] = useState<AtlasTab>('atlas');
  const codeLang = useCodeLanguage();
  const [tourActive, setTourActive] = useState(true);
  const [resetSignal, setResetSignal] = useState(0);
  const [replayStep, setReplayStep] = useState<number | null>(null);

  const report = useMemo(
    () => buildParentReport(world, director, profile, journal, ai),
    [world, director, profile, journal, ai],
  );

  const initialSkillId = useMemo(() => {
    const firstActive =
      report.skills.find((s) => s.level === 'independent') ??
      report.skills.find((s) => s.level === 'learned') ??
      report.skills[0];
    return firstActive?.id ?? null;
  }, [report.skills]);

  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(initialSkillId);

  useEffect(() => {
    const snapshot = buildParentReport(world, director, profile, journal, null);
    const attempts = Object.values(journal.chapters).map((chapter) => chapter.attemptsBeforePass);
    const summary = summaryFromJournal(journal, {
      progress: snapshot.progressAr,
      skills: snapshot.skills.map((skill) => ({ id: skill.id, level: skill.level })),
      hints_by_chapter: snapshot.hintsByChapter.map((bar) => ({ id: bar.id, hints: bar.hints })),
      top_mistake: snapshot.confusionTitleAr,
      attempts_max: attempts.length > 0 ? Math.max(...attempts) : 0,
    });
    let cancel = false;
    void loadOptionalAiParagraph(summary).then((result) => {
      if (!cancel && result) setAi(result);
    });
    return () => {
      cancel = true;
    };
  }, [director, journal, profile, world]);

  // Time-lapse replay timer: steps through all stations, illuminating unlocked buildings sequentially
  useEffect(() => {
    if (replayStep === null) return;
    if (replayStep >= report.skills.length) {
      const doneTimer = window.setTimeout(() => setReplayStep(null), 900);
      return () => window.clearTimeout(doneTimer);
    }
    const currSkill = report.skills[replayStep];
    const delay = currSkill && currSkill.level !== 'upcoming' ? 1150 : 420;
    const timer = window.setTimeout(() => {
      setReplayStep((step) => (step === null ? null : step + 1));
    }, delay);
    return () => window.clearTimeout(timer);
  }, [replayStep, report.skills]);

  const activeSkillId =
    replayStep !== null
      ? (report.skills[Math.min(replayStep, report.skills.length - 1)]?.id ?? selectedSkillId)
      : selectedSkillId;

  const selectedIndex = Math.max(
    0,
    report.skills.findIndex((s) => s.id === activeSkillId),
  );
  const selectedSkill = report.skills[selectedIndex] ?? report.skills[0];

  const independentCount = report.skills.filter((s) => s.level === 'independent').length;
  const learnedCount = report.skills.filter((s) => s.level === 'learned').length;
  const totalSkills = Math.max(1, report.skills.length);
  const masteryPct = Math.round(((independentCount + learnedCount * 0.64) / totalSkills) * 100);

  const soloFixes = journal.errorStats.fixedSolo;
  const hubFixes = journal.errorStats.fixedWithHub;
  const totalFixes = soloFixes + hubFixes;
  const soloRatio = totalFixes > 0 ? soloFixes / totalFixes : 0.82;
  const soloPct = totalFixes > 0 ? Math.round(soloRatio * 100) : 100;

  const selectSkill = (id: string) => {
    setReplayStep(null);
    setSelectedSkillId(id);
    setTourActive(false);
  };

  const stepSkill = (dir: -1 | 1) => {
    if (report.skills.length === 0) return;
    const nextIdx = (selectedIndex + dir + report.skills.length) % report.skills.length;
    selectSkill(report.skills[nextIdx].id);
  };

  const toggleReplay = () => {
    if (replayStep !== null) {
      setReplayStep(null);
      return;
    }
    setTab('atlas');
    setTourActive(false);
    setReplayStep(0);
  };

  const close = () => useGame.setState({ panel: null });

  return (
    <div className="atlas-overlay" role="dialog" aria-modal="true" aria-label={report.labels.ariaLabelAr}>
      {/* Full-Viewport 3D Living Valley Atlas Backdrop */}
      <div className={`atlas-stage${tab !== 'atlas' ? ' is-dimmed' : ''}`}>
        <ReportSkillMap3D
          skills={report.skills}
          selectedId={selectedSkill?.id ?? null}
          onSelect={selectSkill}
          tourActive={tourActive}
          resetSignal={resetSignal}
          replayStep={replayStep}
        />
      </div>

      {/* Top Floating Studio Header + Mode Tabs (Close button stays on far right in all locales) */}
      <header className="atlas-topbar" dir="ltr">
        <div className="atlas-brand" dir="rtl">
          <span className="atlas-tag">REBOOT // ATLAS</span>
          <div className="atlas-identity">
            <strong>{report.heroName}</strong>
            <span>
              {report.progressAr} · تمكّن {masteryPct}%
            </span>
          </div>
        </div>

        <nav className="atlas-tabs" dir="rtl" aria-label="أقسام التقرير">
          <button
            type="button"
            className={tab === 'atlas' ? 'is-active' : ''}
            onClick={() => setTab('atlas')}
          >
            الخريطة الحية
          </button>
          <button
            type="button"
            className={tab === 'analysis' ? 'is-active' : ''}
            onClick={() => setTab('analysis')}
          >
            التحليل والكود
          </button>
          <button
            type="button"
            className={tab === 'certificate' ? 'is-active' : ''}
            onClick={() => setTab('certificate')}
          >
            الشهادة والطباعة
          </button>
        </nav>

        <div className="atlas-top-actions">
          <button type="button" className="atlas-btn atlas-btn-amber" dir="rtl" onClick={() => window.print()}>
            <IconPrint />
            <span>حفظ PDF</span>
          </button>
          <button type="button" className="atlas-btn" dir="rtl" onClick={close}>
            <IconClose />
            <span>إغلاق</span>
          </button>
        </div>
      </header>

      {/* TAB 1: FULL-SCREEN 3D LIVING ATLAS HUD */}
      {tab === 'atlas' && (
        <div className="atlas-hud" dir="rtl">
          {/* Top-right: Live Competency Radar + Quick Stats */}
          <div className="hud-right-stack">
            <CompetencyRadar skills={report.skills} soloRatio={soloRatio} />
            <div className="hud-mini-strip">
              <div>
                <span>الاستقلالية</span>
                <strong>{totalFixes > 0 ? `${soloPct}%` : 'بداية'}</strong>
              </div>
              <div>
                <span>وقت التعلّم</span>
                <strong>{report.playTimeAr}</strong>
              </div>
              <div>
                <span>المباني المُفعّلة</span>
                <strong>
                  {independentCount + learnedCount} / {report.skills.length}
                </strong>
              </div>
            </div>
          </div>

          {/* Top-left: Landmark Inspector Card + Camera Controls */}
          <div className="hud-left-stack">
            <div className="hud-cam-bar">
              <button
                type="button"
                className={`hud-ctrl hud-ctrl-replay${replayStep !== null ? ' is-playing' : ''}`}
                onClick={toggleReplay}
              >
                {replayStep !== null ? <IconStop /> : <IconPlay />}
                <span>{replayStep !== null ? 'إيقاف العرض الزمني' : 'تشغيل رحلة الإحياء'}</span>
              </button>
              <button
                type="button"
                className={`hud-ctrl${tourActive && replayStep === null ? ' is-active' : ''}`}
                onClick={() => {
                  setReplayStep(null);
                  setTourActive((v) => !v);
                }}
              >
                <IconOrbit />
                <span>جولة</span>
              </button>
              <button
                type="button"
                className="hud-ctrl"
                onClick={() => {
                  setReplayStep(null);
                  setResetSignal((n) => n + 1);
                  setTourActive(true);
                }}
                aria-label="إعادة ضبط الكاميرا"
              >
                <IconReset />
              </button>
            </div>

            {selectedSkill && (
              <aside className="hud-landmark-card" aria-live="polite">
                <div className="lm-head">
                  <span className="lm-num">
                    محطة {String(selectedIndex + 1).padStart(2, '0')} / {String(report.skills.length).padStart(2, '0')}
                  </span>
                  <span className={`lm-status level-${selectedSkill.level}`}>
                    <i />
                    {LEVEL_META[selectedSkill.level].labelAr}
                  </span>
                </div>
                <div className="lm-building">{LANDMARK_NAMES_AR[selectedSkill.id] ?? 'منشأة الوادي'}</div>
                <h2>{selectedSkill.titleAr}</h2>
                <p className="lm-desc">{selectedSkill.detailAr}</p>
                <div className="lm-meter">
                  <div className="lm-meter-row">
                    <span>{LEVEL_META[selectedSkill.level].stateAr}</span>
                    <strong>{LEVEL_META[selectedSkill.level].shortAr}</strong>
                  </div>
                  <div className="lm-bar">
                    <span
                      className={`level-${selectedSkill.level}`}
                      style={{ width: `${Math.max(8, LEVEL_META[selectedSkill.level].pct)}%` }}
                    />
                  </div>
                  <p className="lm-hint">{LEVEL_META[selectedSkill.level].hintAr}</p>
                </div>
                <div className="lm-nav">
                  <button type="button" onClick={() => stepSkill(-1)}>
                    السابقة
                  </button>
                  <button type="button" onClick={() => stepSkill(1)}>
                    التالية
                  </button>
                </div>
              </aside>
            )}
          </div>

          {/* Bottom Timeline Scrubber */}
          <div className="hud-scrubber" aria-label="خط زمني لمحطات التعلّم">
            {report.skills.map((skill, idx) => {
              const isRevealed = replayStep === null || idx <= replayStep;
              const visualLevel = isRevealed ? skill.level : 'upcoming';
              return (
                <button
                  key={skill.id}
                  type="button"
                  className={`scrub-node level-${visualLevel}${selectedSkill?.id === skill.id ? ' is-selected' : ''}`}
                  onClick={() => selectSkill(skill.id)}
                >
                  <span className="scrub-code">{String(idx + 1).padStart(2, '0')}</span>
                  <span className="scrub-title">{skill.titleAr}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: FLOATING EDITORIAL ANALYSIS & CODE DRAWER */}
      {tab === 'analysis' && (
        <div className="atlas-drawer-wrap" dir="rtl" lang="ar">
          <div className="atlas-drawer">
            <section className="hub-editorial-note">
              <div className="hub-note-header">
                <div>
                  <span className="section-eyebrow">تقييم المرشد الذكي</span>
                  <h2>كلمة من HUB</h2>
                </div>
                <div className="hub-badges">
                  <span className={`ed-badge source-${report.hubSource}`}>
                    {report.hubSource === 'ai' ? 'تحليل مخصّص عبر HUB' : 'تقرير محلي فوري'}
                  </span>
                  <span className="ed-badge ed-badge-privacy">
                    <IconShield />
                    <span>بدون حفظ محادثات</span>
                  </span>
                </div>
              </div>
              <blockquote className="hub-quote">{report.hubParagraphAr}</blockquote>
            </section>

            <section className="drawer-columns">
              <div className="drawer-block">
                <span className="section-eyebrow">منحنى الاعتماد على الذات</span>
                <h3>التلميحات والاستقلالية</h3>
                <InteractiveHintChart bars={report.hintsByChapter} emptyText={report.labels.emptyHintsAr} />
                <p className="block-body">{report.independenceAr}</p>
                <p className="block-body block-muted">{report.persistenceAr}</p>
                {report.perseveranceMarks.length > 0 && (
                  <ul className="perseverance-list">
                    {report.perseveranceMarks.map((mark) => (
                      <li key={mark}>
                        <IconCheck />
                        <span>{mark}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="drawer-block">
                <span className="section-eyebrow">توصية تربوية عملية</span>
                <h3>{report.labels.confusionHeadingAr}</h3>
                <div className="editorial-callout">
                  <strong>{report.confusionTitleAr}</strong>
                  <p>{report.confusionAr}</p>
                </div>
                <div className="editorial-callout editorial-callout-action">
                  <strong>{report.labels.tipLabelAr}</strong>
                  <p>{report.homeActivityAr}</p>
                </div>
                <div className="editorial-next">
                  <span className="section-eyebrow">الخطوة التالية</span>
                  <p>{report.nextStepAr}</p>
                </div>
              </div>
            </section>

            <section className="drawer-block drawer-block-wide">
              <div className="block-head-row">
                <div>
                  <span className="section-eyebrow">نموذج من كتابة الطالب</span>
                  <h3>{report.labels.proudHeadingAr}</h3>
                </div>
                {report.proud && <span className="block-hint">مرّر المؤشر على أي سطر لعرض شرحه المقابل</span>}
              </div>
              {report.proud ? (
                <InteractiveCodeBlueprint
                  name={report.proud.name}
                  source={report.proud.source}
                  explanationAr={report.proud.explanationAr}
                />
              ) : (
                <p className="atlas-muted">{report.labels.emptyProudAr}</p>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 3 (AND PRINT TARGET): OFFICIAL A4 ARCHIVAL CERTIFICATE */}
      <article
        className={`certificate-sheet${tab === 'certificate' ? ' is-visible' : ''}`}
        dir="rtl"
        lang="ar"
      >
        <div className="cert-frame">
          <header className="cert-header">
            <div>
              <span className="cert-kicker">MERIDIAN ACADEMY · {report.labels.kickerAr}</span>
              <h1>{report.heroName}</h1>
            </div>
            <div className="cert-stamp">
              <strong>{masteryPct}%</strong>
              <span>مؤشر الإتقان</span>
            </div>
          </header>

          <ul className="cert-meta">
            <li>
              <strong>السن:</strong> {report.ageBandAr}
            </li>
            <li>
              <strong>وقت التعلّم:</strong> {report.playTimeAr}
            </li>
            <li>
              <strong>آخر نشاط:</strong> {report.lastPlayedAr}
            </li>
            <li>
              <strong>التقدم:</strong> {report.progressAr}
            </li>
          </ul>

          <section className="cert-section">
            <h2>سجل المهارات البرمجية</h2>
            <ol className="cert-skills">
              {report.skills.map((skill, idx) => (
                <li key={skill.id} className={`level-${skill.level}`}>
                  <span className="cert-num">{String(idx + 1).padStart(2, '0')}</span>
                  <div>
                    <strong>{skill.titleAr}</strong>
                    <span>{skill.detailAr}</span>
                  </div>
                  <em>{LEVEL_META[skill.level].labelAr}</em>
                </li>
              ))}
            </ol>
          </section>

          <section className="cert-section">
            <h2>تقييم HUB</h2>
            <p>{report.hubParagraphAr}</p>
            <p className="cert-sub">{report.independenceAr} — {report.persistenceAr}</p>
          </section>

          {report.proud && (
            <section className="cert-section">
              <h2>{report.labels.proudHeadingAr}: {report.proud.name}</h2>
              <pre className="cert-code" dir={codeLang === 'ar' ? 'rtl' : 'ltr'}>
                {displayCode(report.proud.source, codeLang)}
              </pre>
            </section>
          )}

          <footer className="cert-footer">
            <IconShield />
            <span>{report.privacyAr}</span>
          </footer>
        </div>
      </article>
    </div>
  );
}
