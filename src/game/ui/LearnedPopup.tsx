import { useEffect } from 'react';
import { play } from '../audio/sfx';
import { libraryEntry, pageOpen } from '../content/library';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { openLibrary } from './actions';
import { Icon } from './Icons';
import { doneFlag, LEARNED, seenFlag } from './lessons';

/** Library page for each named idea. */
const LEARNED_PAGE: Record<string, string> = {
  order: 'sequence',
  loop: 'loops',
  variables: 'variables',
  conditions: 'conditionals',
  'program-workshop': 'building-code',
  'func-define': 'functions',
  'func-params': 'parameters',
  'func-return': 'return-values',
  'use-lists': 'lists',
  'catch-error': 'errors',
};

/**
 * "You just used a …": names the idea the player has just used, in the middle of the screen,
 * once. Older unseen ones are marked seen with it, so the player never gets a queue of them.
 */
export function LearnedPopup({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const cinematic = useGame((s) => s.cinematic);
  const minigame = useGame((s) => s.minigame);
  const pending = Object.keys(LEARNED).filter(
    (k) => world.flags.has(doneFlag(k)) && !world.flags.has(seenFlag(k)),
  );
  const key = pending[pending.length - 1];
  const show = Boolean(key) && !cinematic && !minigame;

  const dismiss = () => {
    for (const k of pending) world.flags.add(seenFlag(k));
    useGame.getState().bump();
    play('click');
  };
  useEffect(() => {
    if (show) play('objective');
  }, [show, key]);
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape') {
        e.stopPropagation();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });
  if (!show || !key) return null;

  const l = LEARNED[key];
  const page = LEARNED_PAGE[key];
  const example = page ? libraryEntry(page)?.examples[0] : undefined;
  return (
    <div className="learned-scrim" onClick={dismiss}>
      <section
        className="learned-pop card"
        role="dialog"
        aria-label={`New idea: ${l.word}`}
        onClick={(e) => e.stopPropagation()}
      >
        <span className="learned-star">
          <Icon name="star" size={44} />
        </span>
        <small>You just used a</small>
        <h2>{l.word}</h2>
        <p>{l.text}</p>
        {example && <pre className="learned-code">{example.code}</pre>}
        <div className="learned-actions">
          {page && pageOpen(world, page) && (
            <button
              className="kit kit-cream"
              onClick={() => {
                dismiss();
                openLibrary(page, true);
              }}
            >
              <Icon name="library" size={18} /> Read more
            </button>
          )}
          <button className="kit kit-teal" onClick={dismiss} autoFocus>
            Got it
          </button>
        </div>
      </section>
    </div>
  );
}
