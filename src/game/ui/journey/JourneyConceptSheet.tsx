import { useMemo } from 'react';
import { libraryEntry } from '../../content/library';
import { highlightRebootSource } from '../../journey/syntaxHighlight';
import { t, useCodeLanguage, useLocale } from '../../i18n';
import {
  libraryBody,
  libraryExampleLabel,
  libraryMistake,
  librarySource,
  librarySummary,
  libraryTitle,
} from '../../i18n/content';
import { Icon } from '../Icons';

/**
 * Approved Extra #1: Read-only Library Concept Review sheet ("راجع مفهوم").
 * Opens only for entries unlocked in the saved world and returns cleanly to Progress
 * without altering flags, library state, or save data.
 */
export function JourneyConceptSheet({
  entryId,
  onClose,
}: {
  entryId: string;
  onClose: () => void;
}) {
  useLocale();
  const codeLang = useCodeLanguage();
  const entry = useMemo(() => libraryEntry(entryId), [entryId]);
  if (!entry) return null;

  return (
    <div className="j-sheet-backdrop" onClick={onClose}>
      <section
        className="card j-sheet j-sheet-narrow"
        role="dialog"
        aria-modal="true"
        aria-label={t('journey.prog.concept.title', undefined, 'Concept Review (Read-Only)')}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="j-panel-head">
          <Icon name="library" size={24} />
          <div className="j-panel-head-title">
            <h2>{libraryTitle(entry.id, entry.title)}</h2>
            <small>{librarySource(entry.id, entry.source)}</small>
          </div>
          <button type="button" className="kit kit-cream kit-sm" onClick={onClose}>
            {t('journey.prog.concept.back', undefined, 'Back to Progress')}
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

        <div className="j-sheet-body">
          <div className="j-callout is-info">
            {t(
              'journey.prog.concept.readOnlyNote',
              undefined,
              'Reading this concept does not modify your save or progress.',
            )}
          </div>

          <div className="j-section-box">
            <h3>{librarySummary(entry.id, entry.summary)}</h3>
            {entry.body.map((para, idx) => (
              <p key={idx} style={{ margin: 0, lineHeight: 1.5 }}>
                {libraryBody(entry.id, idx, para)}
              </p>
            ))}
          </div>

          {entry.examples.length > 0 && (
            <div className="j-section-box">
              <h3>{t('journey.prog.concept.examples', undefined, 'Examples from Library')}</h3>
              {entry.examples.map((ex, idx) => {
                const lines = highlightRebootSource(ex.code, codeLang);
                return (
                  <div key={idx} className="j-code-block">
                    <div className="j-code-header">
                      <span>{libraryExampleLabel(entry.id, idx, ex.label)}</span>
                    </div>
                    <div className="j-code-lines">
                      {lines.map((line) => (
                        <div key={line.lineNumber} className="j-code-row">
                          <span className="j-code-ln">{line.lineNumber}</span>
                          <pre className="j-code-src" dir={codeLang === 'ar' ? 'rtl' : 'ltr'}>
                            {line.tokens.map((tok, ti) => (
                              <span key={ti} className={`j-tok-${tok.kind}`}>
                                {tok.text}
                              </span>
                            ))}
                          </pre>
                          <span className="j-code-explain">{line.explanation}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {entry.mistakes && entry.mistakes.length > 0 && (
            <div className="j-section-box">
              <h3>{t('journey.prog.concept.mistakes', undefined, 'Common Mistakes')}</h3>
              <ul style={{ margin: 0, paddingInlineStart: '1.25rem' }}>
                {entry.mistakes.map((m, idx) => (
                  <li key={idx}>{libraryMistake(entry.id, idx, m)}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
