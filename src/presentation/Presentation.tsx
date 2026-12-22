import { lazy, Suspense, useEffect, useState } from 'react';
import type { GameWorld } from '../game/sim/world';
import { BEATS, LAST, PARTS } from './beats';
import { back, CHANNEL, goTo, next, openLive, type DeckNews, type Remote } from './control';
import { useDeck } from './deck';
import { Paper } from './paper/Paper';
import { Scene } from './scenes/Scenes';
import { Stage } from './stage/Stage';

const Live = lazy(() => import('./Live').then((m) => ({ default: m.Live })));

function useFit(): void {
  useEffect(() => {
    const fit = () => {
      const k = Math.min(window.innerWidth / 1920, window.innerHeight / 1080);
      useDeck.setState({
        fit: { k, x: (window.innerWidth - 1920 * k) / 2, y: (window.innerHeight - 1080 * k) / 2 },
      });
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
}

function useKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useDeck.getState();
      if (s.live) {
        // The game owns the keyboard while it is live. Shift+Esc (or the button) comes back.
        if (e.key === 'Escape' && e.shiftKey) {
          e.preventDefault();
          e.stopImmediatePropagation();
          useDeck.setState({ live: null });
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      switch (e.code) {
        // The deck reads right to left, so the left arrow goes forward. Clickers send PageDown/PageUp.
        case 'ArrowLeft':
        case 'ArrowDown':
        case 'Space':
        case 'PageDown':
        case 'Enter':
          next();
          break;
        case 'ArrowRight':
        case 'ArrowUp':
        case 'PageUp':
        case 'Backspace':
          back();
          break;
        case 'Home':
          goTo(0);
          break;
        case 'End':
          goTo(LAST);
          break;
        case 'KeyR':
          goTo(s.index, true);
          break;
        case 'KeyL':
          openLive();
          break;
        case 'KeyO':
          useDeck.setState({ overview: !s.overview });
          break;
        case 'Escape':
          useDeck.setState({ overview: false });
          break;
        case 'KeyM':
          useDeck.setState({ sound: !s.sound });
          break;
        case 'KeyF':
          if (document.fullscreenElement) void document.exitFullscreen();
          else void document.documentElement.requestFullscreen();
          break;
        case 'KeyN':
        case 'KeyP':
          window.open('?notes', 'reboot-notes', 'width=900,height=700');
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}

function useNotesWindow(): void {
  useEffect(() => {
    const ch = new BroadcastChannel(CHANNEL);
    const tell = () => {
      const { index, startedAt, live } = useDeck.getState();
      ch.postMessage({ type: 'state', index, startedAt, live } satisfies DeckNews);
    };
    ch.onmessage = (e: MessageEvent<Remote>) => {
      if (e.data.type === 'hello') tell();
      else if (e.data.type === 'next') next();
      else if (e.data.type === 'back') back();
      else if (e.data.type === 'go') goTo(e.data.index);
    };
    const off = useDeck.subscribe((s, p) => {
      if (s.index !== p.index || s.live !== p.live || s.startedAt !== p.startedAt) tell();
    });
    return () => {
      off();
      ch.close();
    };
  }, []);
}

/** The road along the bottom: a small cart drives from part to part as the talk goes on. */
function Road({ index }: { index: number }) {
  const stops = PARTS.slice(2);
  const part = BEATS[index].part;
  const n = stops.indexOf(part);
  if (n < 0) return null;
  const inPart = BEATS.map((b, i) => ({ b, i })).filter((x) => x.b.part === part);
  const along = inPart.findIndex((x) => x.i === index) / Math.max(1, inPart.length);
  const pos = ((n + along) / stops.length) * 100;
  return (
    <nav className="pz-road" dir="rtl" aria-label="أجزاء العرض">
      <div className="pz-road-line" />
      {stops.map((s, i) => (
        <span
          key={s}
          className={i < n ? 'is-done' : i === n ? 'is-on' : ''}
          style={{ right: `${(i / stops.length) * 100}%` }}
        >
          {s}
        </span>
      ))}
      <svg className="pz-road-cart" viewBox="0 0 74 44" style={{ right: `${pos}%` }} aria-hidden="true">
        <path d="M6 12 H44 V32 H4 Z" fill="var(--ui-wood)" />
        <path d="M44 6 H60 L70 20 V32 H44 Z" fill="var(--ui-amber)" />
        <path d="M50 11 H58 L64 20 H50 Z" fill="var(--ui-blue-light)" />
        <circle cx="18" cy="34" r="8" fill="var(--ui-ink)" />
        <circle cx="55" cy="34" r="8" fill="var(--ui-ink)" />
      </svg>
    </nav>
  );
}

function Overview({ index }: { index: number }) {
  const parts = [...new Set(BEATS.map((b) => b.part))];
  return (
    <div className="pz-over" dir="rtl">
      {parts.map((p) => (
        <section key={p}>
          <h2>{p}</h2>
          <div>
            {BEATS.map((b, i) =>
              b.part === p ? (
                <button
                  key={i}
                  type="button"
                  className={i === index ? 'is-on' : ''}
                  onClick={() => goTo(i, true)}
                >
                  {b.title}
                </button>
              ) : null,
            )}
          </div>
        </section>
      ))}
    </div>
  );
}

export function Presentation({ world }: { world: GameWorld }) {
  useFit();
  useKeys();
  useNotesWindow();
  const { index, visit, ready, live, overview, fit } = useDeck();
  const beat = BEATS[index];
  const onPaper = beat.scene === 'day' || beat.scene === 'problem';
  // The last notebook page stays under the pen for a moment, then its lines become the shader's lines.
  const [lastPage, setLastPage] = useState(beat);
  if (onPaper && lastPage !== beat) setLastPage(beat);

  useEffect(() => goTo(useDeck.getState().index), []);

  return (
    <div
      className={`deck ${live ? 'is-live' : ''} ${!onPaper && beat.scene !== 'entrance' ? 'is-graded' : ''}`}
    >
      <div className="deck-stage">
        <Stage world={world} />
      </div>
      <div className="deck-canvas" style={{ transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.k})` }}>
        {(onPaper || beat.scene === 'entrance') && (
          <Paper scene={lastPage.scene} step={lastPage.step} leaving={!onPaper} />
        )}
        {!onPaper && (
          <div
            className={`pz-scene s-${beat.scene}`}
            dir="rtl"
            key={beat.scene + (beat.scene === 'entrance' ? visit : '')}
          >
            <Scene scene={beat.scene} step={beat.step} />
          </div>
        )}
        {!onPaper && beat.scene !== 'entrance' && <Road index={index} />}
        {beat.live && !live && (
          <button
            type="button"
            className={`pz-live ${beat.scene === 'journey' ? 'is-right' : ''}`}
            onClick={() => openLive()}
          >
            العبها لايف
          </button>
        )}
        {overview && <Overview index={index} />}
      </div>
      {live && (
        <Suspense fallback={null}>
          <Live id={live} city={world} />
        </Suspense>
      )}
      {!ready && !onPaper && <div className="deck-wait" />}
    </div>
  );
}
