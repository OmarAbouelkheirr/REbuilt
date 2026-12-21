import { play } from '../../audio/sfx';
import { t, useLocale } from '../../i18n';
import { useGame } from '../../store';

/**
 * Before/After impact card shown once after a work order completes live.
 * All metrics come from real simulation records (no fast-forward).
 */
export function BeforeAfterCard({ locale = 'en' }: { locale?: 'ar' | 'en' }) {
  const uiLocale = useLocale();
  const effLocale: 'ar' | 'en' = uiLocale === 'ar-EG' ? 'ar' : locale;
  const card = useGame((s) => s.beforeAfterCard);
  if (!card) return null;

  const upgradeText = card.upgradeLabel[effLocale] || card.upgradeLabel.en;

  return (
    <div
      className="card bt-before-after"
      role="dialog"
      aria-label={t('ba.aria', undefined, 'Before and after impact')}
      dir={effLocale === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className="bt-ba-kicker">{t('ba.kicker', undefined, 'BEFORE → AFTER (Live sim)')}</div>
      <div className="bt-ba-title">{card.title[effLocale] || card.title.en}</div>
      <div className="bt-ba-metrics">
        {card.metrics.map((m) => (
          <div key={m.label.en} className="bt-ba-row">
            <span>{m.label[effLocale] || m.label.en}</span>
            <span>
              <span className="bt-ba-before">{m.before}</span>
              {' → '}
              <strong className="bt-ba-after">{m.after}</strong>
            </span>
          </div>
        ))}
      </div>
      <div className="bt-ba-reward">{t('ba.upgrade', { label: upgradeText }, `Upgrade: ${upgradeText}`)}</div>
      <button
        type="button"
        className="kit kit-teal kit-sm kit-wide"
        onClick={() => {
          useGame.setState({ beforeAfterCard: null });
          play('click');
        }}
      >
        {t('ba.gotIt', undefined, 'Got it!')}
      </button>
    </div>
  );
}
