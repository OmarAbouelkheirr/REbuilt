import { play } from '../audio/sfx';
import { useGame } from '../store';

/**
 * Before/After impact card shown once after a work order completes live.
 * All metrics come from real simulation records (no fast-forward).
 */
export function BeforeAfterCard({ locale = 'en' }: { locale?: 'ar' | 'en' }) {
  const card = useGame((s) => s.beforeAfterCard);
  if (!card) return null;

  return (
    <div
      className="card bt-before-after"
      role="dialog"
      aria-label="Before and after impact"
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
    >
      <div className="bt-ba-kicker">BEFORE → AFTER (Live sim)</div>
      <div className="bt-ba-title">{card.title[locale] || card.title.en}</div>
      <div className="bt-ba-metrics">
        {card.metrics.map((m) => (
          <div key={m.label.en} className="bt-ba-row">
            <span>{m.label[locale] || m.label.en}</span>
            <span>
              <span className="bt-ba-before">{m.before}</span>
              {' → '}
              <strong className="bt-ba-after">{m.after}</strong>
            </span>
          </div>
        ))}
      </div>
      <div className="bt-ba-reward">Upgrade: {card.upgradeLabel[locale] || card.upgradeLabel.en}</div>
      <button
        type="button"
        className="kit kit-teal kit-sm kit-wide"
        onClick={() => {
          useGame.setState({ beforeAfterCard: null });
          play('click');
        }}
      >
        Got it!
      </button>
    </div>
  );
}
