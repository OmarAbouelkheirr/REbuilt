import { useEffect, useMemo, useState } from 'react';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { buildParentReport, type AiParentNotes, type HintBar } from '../report/parentReport';
import { loadOptionalAiParagraph, summaryFromJournal } from '../report/parentReportAi';
import { loadLearningJournal } from '../report/learningJournal';
import './parentReport.css';

function HintChart({ bars, emptyText }: { bars: HintBar[]; emptyText: string }) {
  if (bars.length === 0) return <p>{emptyText}</p>;
  const max = Math.max(1, ...bars.map((bar) => bar.hints));
  const width = 520;
  const barW = (width - 6 * (bars.length - 1)) / bars.length;
  return (
    <svg className="hint-chart" viewBox={`0 0 ${width} 78`} role="img" aria-label="عدد التلميحات في كل شابتر">
      {bars.map((bar, index) => {
        const h = bar.hints === 0 ? 2 : Math.max(6, (bar.hints / max) * 56);
        const x = index * (barW + 6);
        return (
          <g key={bar.id}>
            <rect className="hint-bar" x={x} y={62 - h} width={barW} height={h} rx="1" />
            <text className="hint-label" x={x + barW / 2} y="74" textAnchor="middle">
              {bar.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function ParentReportModal({ world }: { world: GameWorld }) {
  const director = useGame((s) => s.director);
  const profile = useGame((s) => s.profile);
  const journal = useMemo(() => loadLearningJournal(), []);
  const [ai, setAi] = useState<AiParentNotes | null>(null);

  const report = useMemo(
    () => buildParentReport(world, director, profile, journal, ai),
    [world, director, profile, journal, ai],
  );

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

  const close = () => useGame.setState({ panel: null });

  return (
    <div className="parent-report-overlay" role="dialog" aria-modal="true" aria-label={report.labels.ariaLabelAr}>
      <div className="parent-report-toolbar">
        <button type="button" onClick={() => window.print()}>
          طباعة / حفظ PDF
        </button>
        <button type="button" onClick={close}>
          إغلاق
        </button>
      </div>
      <article className="parent-report-sheet" dir="rtl" lang="ar">
        <header>
          <p className="parent-report-kicker">{report.labels.kickerAr}</p>
          <h1>{report.heroName}</h1>
          <ul className="parent-report-meta">
            <li>
              <strong>السن: </strong>
              {report.ageBandAr}
            </li>
            <li>
              <strong>وقت اللعب: </strong>
              {report.playTimeAr}
            </li>
            <li>
              <strong>آخر لعب: </strong>
              {report.lastPlayedAr}
            </li>
            <li>
              <strong>التقدم: </strong>
              {report.progressAr}
            </li>
          </ul>
        </header>

        <h2>خريطة المهارات</h2>
        <ul className="skill-grid">
          {report.skills.map((skill) => (
            <li key={skill.id}>
              <i className={`level-dot level-${skill.level}`} title={skill.badge} />
              <div>
                <b>
                  {skill.badge} {skill.titleAr}
                </b>
                <span>{skill.detailAr}</span>
              </div>
            </li>
          ))}
        </ul>

        <h2>الاستقلالية</h2>
        <HintChart bars={report.hintsByChapter} emptyText={report.labels.emptyHintsAr} />
        <p>{report.independenceAr}</p>

        <h2>المثابرة</h2>
        <p>{report.persistenceAr}</p>
        {report.perseveranceMarks.length > 0 && (
          <ul className="report-marks">
            {report.perseveranceMarks.map((mark) => (
              <li key={mark}>{mark}</li>
            ))}
          </ul>
        )}

        <h2>{report.labels.confusionHeadingAr}</h2>
        <p>
          <strong>{report.confusionTitleAr}. </strong>
          {report.confusionAr}
        </p>
        <p>
          <strong>{report.labels.tipLabelAr}</strong>
          {report.homeActivityAr}
        </p>

        <h2>{report.labels.proudHeadingAr}</h2>
        {report.proud ? (
          <>
            <p>
              <strong>{report.proud.name}</strong>
            </p>
            <pre className="report-code">{report.proud.source}</pre>
            <ol className="report-gloss">
              {report.proud.explanationAr.map((line, index) => (
                <li key={`${index}-${line}`}>{line}</li>
              ))}
            </ol>
          </>
        ) : (
          <p>{report.labels.emptyProudAr}</p>
        )}

        <h2>كلمة من HUB</h2>
        <p className="hub-paragraph">{report.hubParagraphAr}</p>

        <h2>الخطوة الجاية</h2>
        <p>{report.nextStepAr}</p>
        <p className="report-privacy">{report.privacyAr}</p>
      </article>
    </div>
  );
}
