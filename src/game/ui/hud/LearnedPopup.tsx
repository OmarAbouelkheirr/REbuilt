import { play } from '../../audio/sfx';
import { libraryEntry } from '../../content/library';
import { t, useLocale } from '../../i18n';
import { libraryTitle } from '../../i18n/content';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { openLibrary } from '../actions';
import { Icon } from '../Icons';

/**
 * Corner notification for newly unlocked Library pages.
 * Concept learning modals are now handled solely by ConceptCard.
 */
export function DiscoveryToast({ world }: { world: GameWorld }) {
  void world;
  useLocale();
  useGame((s) => s.version);
  const cinematic = useGame((s) => s.cinematic);
  const minigame = useGame((s) => s.minigame);
  const chapterComplete = useGame((s) => s.chapterComplete);
  const banner = useGame((s) => s.unlockBanner);

  const unlockEntry = banner ? libraryEntry(banner.entryId) : undefined;

  const hidden = Boolean(cinematic || minigame || chapterComplete);
  const mode = hidden ? null : unlockEntry ? 'unlock' : null;

  const dismiss = () => {
    if (banner) {
      useGame.setState({ unlockBanner: null });
    }
    useGame.getState().bump();
    play('click');
  };

  if (!mode) return null;

  if (mode === 'unlock' && unlockEntry) {
    const title = libraryTitle(unlockEntry.id, unlockEntry.title);
    return (
      <aside
        className="discovery-toast card"
        role="status"
        aria-label={t('learned.unlockAria', { title }, 'Unlocked: {title}')}
      >
        <span className="discovery-icon">
          <Icon name="library" size={28} />
        </span>
        <div className="discovery-body">
          <small className="label">{t('learned.newInLibrary', undefined, 'New in your Library')}</small>
          <b>{title}</b>
        </div>
        <div className="discovery-actions">
          <button
            className="kit kit-cream"
            onClick={() => {
              dismiss();
              openLibrary(unlockEntry.id);
            }}
          >
            {t('learned.open', undefined, 'Open')}
          </button>
          <button
            className="kit kit-teal"
            onClick={dismiss}
            aria-label={t('learned.dismiss', undefined, 'Dismiss')}
          >
            {t('learned.gotIt', undefined, 'Got it')}
          </button>
        </div>
      </aside>
    );
  }

  return null;
}

export { DiscoveryToast as LearnedPopup };
