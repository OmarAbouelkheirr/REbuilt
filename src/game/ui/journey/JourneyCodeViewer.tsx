import { useMemo } from 'react';
import { formatBuildingCodeStatus } from '../../journey/statusFormat';
import { prepareJourneyCodeDisplay } from '../../journey/syntaxHighlight';
import { t, useCodeLanguage, useLocale } from '../../i18n';
import { Icon } from '../Icons';

export interface JourneyCodePayload {
  title: string;
  subtitle?: string;
  sourceTag?: string;
  appliedSource: string;
  draftSource?: string;
  statusMessage?: string;
}

function CodeBlock({
  heading,
  source,
}: {
  heading: string;
  source: string;
}) {
  const codeLang = useCodeLanguage();
  const prepared = useMemo(() => prepareJourneyCodeDisplay(source, codeLang), [source, codeLang]);

  return (
    <div className="j-code-block">
      <div className="j-code-header">
        <span className="j-code-header-title">
          <b>{heading}</b>
          {prepared.lines.length > 0 && (
            <span className="j-code-count">
              {t('journey.code.linesCount', { count: prepared.lines.length }, '{count} line(s)')}
            </span>
          )}
        </span>
        <span className="j-code-lang-pill">
          {codeLang === 'ar'
            ? t('journey.code.langAr', undefined, 'Arabic code')
            : t('journey.code.langEn', undefined, 'English code')}
        </span>
      </div>

      {prepared.hadOnlyComments ? (
        <div className="j-code-empty-state" data-testid="journey-code-comments-only">
          {t(
            'journey.code.commentsOnly',
            undefined,
            'Only comments are saved here — comments are hidden in this preview and no executable commands exist yet.',
          )}
        </div>
      ) : prepared.lines.length === 0 ? (
        <div className="j-code-empty-state">
          {t('journey.code.empty', undefined, 'No code saved for this item.')}
        </div>
      ) : (
        <div className="j-code-lines">
          {prepared.lines.map((line) => (
            <div key={line.lineNumber} className="j-code-row">
              <span className="j-code-ln">{line.lineNumber}</span>
              <pre className="j-code-src" dir={codeLang === 'ar' ? 'rtl' : 'ltr'}>
                {line.tokens.length === 0 ? (
                  ' '
                ) : (
                  line.tokens.map((tok, i) => (
                    <span key={i} className={`j-tok-${tok.kind}`}>
                      {tok.text}
                    </span>
                  ))
                )}
              </pre>
              <span className="j-code-explain">{line.explanation}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Compact read-only code viewer with REBOOT syntax coloring, presentation-only comment hiding,
 * and plain-language line explanations. Never mounts an editable terminal or mutates saved source.
 */
export function JourneyCodeViewer({
  payload,
  onClose,
}: {
  payload: JourneyCodePayload;
  onClose: () => void;
}) {
  const locale = useLocale();
  const hasApplied = payload.appliedSource.trim().length > 0;
  const hasDraft = Boolean(
    payload.draftSource &&
      payload.draftSource.trim().length > 0 &&
      payload.draftSource.trim() !== payload.appliedSource.trim(),
  );
  const formattedStatus = payload.statusMessage
    ? formatBuildingCodeStatus(payload.statusMessage, locale)
    : '';

  return (
    <div className="j-sheet-backdrop" onClick={onClose}>
      <section
        className="card j-sheet j-sheet-code"
        role="dialog"
        aria-modal="true"
        aria-label={t('journey.code.title', undefined, 'Code View (Read-Only)')}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="j-panel-head">
          <span className="j-head-icon-badge">
            <Icon name="programs" size={22} />
          </span>
          <div className="j-panel-head-title">
            <h2>{payload.title}</h2>
            <small>
              {[payload.subtitle, payload.sourceTag].filter(Boolean).join(' · ') ||
                t('journey.code.title', undefined, 'Code View (Read-Only)')}
            </small>
          </div>
          <button type="button" className="kit kit-cream kit-sm" onClick={onClose}>
            {t('journey.code.backToCard', undefined, 'Back to Card')}
          </button>
          <button
            type="button"
            className="j-close-btn"
            onClick={onClose}
            aria-label={t('common.close', undefined, 'Close')}
          >
            <Icon name="close" size={16} />
          </button>
        </header>

        <div className="j-sheet-body j-code-body">
          {formattedStatus && (
            <div className="j-code-status-bar">
              <span className="j-code-status-label">
                {t('journey.card.lastStatus', undefined, 'Last status')}
              </span>
              <b>{formattedStatus}</b>
            </div>
          )}

          {hasApplied ? (
            <CodeBlock
              heading={t('journey.code.appliedSection', undefined, 'Applied Code')}
              source={payload.appliedSource}
            />
          ) : !hasDraft ? (
            <div className="j-callout">
              {t('journey.code.empty', undefined, 'No code saved for this item.')}
            </div>
          ) : null}

          {hasDraft && payload.draftSource && (
            <div className="j-code-draft-wrap">
              <div className="j-callout is-warn is-compact">
                <b>{t('journey.card.unrunDraftTitle', undefined, 'Unrun edits')}</b>
                <span>
                  {t('journey.card.unrunDraftNote', undefined, 'Edited in the terminal, not run yet when saved.')}
                </span>
              </div>
              <CodeBlock
                heading={t('journey.code.draftSection', undefined, 'Unrun Edits')}
                source={payload.draftSource}
              />
            </div>
          )}

          <p className="j-code-footnote">
            {t('journey.code.readOnlyNotice', undefined, 'Read-only preview — no execution or automatic grading runs here.')}
            {' · '}
            {t('journey.card.codeCaveat', undefined, 'Having code alone does not prove it succeeded or was written from scratch.')}
          </p>
        </div>
      </section>
    </div>
  );
}
