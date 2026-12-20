import { play } from '../audio/sfx';
import { libraryEntry } from '../content/library';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { openLibrary } from './actions';
import { Icon } from './Icons';

/**
 * Corner notification for newly unlocked Library pages.
 * Concept learning modals are now handled solely by ConceptCard.
 */
export function DiscoveryToast({ world }: { world: GameWorld }) {
  void world;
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
    return (
      <aside className="discovery-toast card" role="status" aria-label={`Unlocked: ${unlockEntry.title}`}>
        <span className="discovery-icon">
          <Icon name="library" size={28} />
        </span>
        <div className="discovery-body">
          <small className="label">New in your Library</small>
          <b>{unlockEntry.title}</b>
        </div>
        <div className="discovery-actions">
          <button
            className="kit kit-cream"
            onClick={() => {
              dismiss();
              openLibrary(unlockEntry.id);
            }}
          >
            Open
          </button>
          <button className="kit kit-teal" onClick={dismiss} aria-label="Dismiss">
            Got it
          </button>
        </div>
      </aside>
    );
  }

  return null;
}

export { DiscoveryToast as LearnedPopup };
