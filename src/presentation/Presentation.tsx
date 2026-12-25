import { lazy, Suspense, useEffect, useState } from 'react';
import type { GameWorld } from '../game/sim/world';
import { BEATS, LAST } from './beats';
import { back, CHANNEL, goTo, next, openLive, startClock, type DeckNews, type Remote } from './control';
import { useDeck } from './deck';
import { firstOf, Overview, Pointer, Road, STOPS, Tools } from './Nav';
import { Paper } from './paper/Paper';
import { Preload } from './scenes/Clip';
import { clipsOf, Frame } from './scenes/Frame';
import { Scene } from './scenes/Scenes';
import { Stage } from './stage/Stage';
import { StageGuard } from './stage/StageGuard';
import { nextPointer, toggleBlack, toggleZoom, useTools } from './tools';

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

/** One place for every key, so the on-screen tools do exactly the same. */
function act(code: string): boolean {
  const s = useDeck.getState();
  const digit = /^(?:Digit|Numpad)([0-9])$/.exec(code);
  if (digit) {
    const n = Number(digit[1]);
    goTo(n === 0 ? 0 : firstOf(STOPS[n - 1]));
    return true;
  }
  switch (code) {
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
      useTools.setState({ pointer: 'off', zoom: null, black: false });
      break;
    case 'KeyS':
      nextPointer();
      break;
    case 'KeyZ':
      toggleZoom();
      break;
    case 'KeyM':
      useDeck.setState({ sound: !s.sound });
      break;
    case 'KeyF':
      if (document.fullscreenElement) void document.exitFullscreen();
      else void document.documentElement.requestFullscreen();
      break;
    default:
      return false;
  }
  return true;
}

function useKeys(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (useDeck.getState().live) {
        // The game owns the keyboard while it is live. Shift+Esc (or the button) comes back.
        if (e.key === 'Escape' && e.shiftKey) {
          e.preventDefault();
          e.stopImmediatePropagation();
          useDeck.setState({ live: null });
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      // Typing in the real editor must not move the slides. The clicker still does; Esc leaves the editor.
      const typing = (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable="true"]');
      if (typing && e.code === 'Escape') (typing as HTMLElement).blur();
      if (typing && !['PageUp', 'PageDown', 'Escape'].includes(e.code)) return;
      if (e.repeat) return e.preventDefault();
      if (!act(e.code)) return;
      e.preventDefault();
      e.stopPropagation();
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
      else if (e.data.type === 'black') toggleBlack();
      else if (e.data.type === 'reset') startClock(null);
      else if (e.data.type === 'replay') act('KeyR');
      else if (e.data.type === 'live') {
        if (useDeck.getState().live) useDeck.setState({ live: null });
        else openLive();
      }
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

export function Presentation({ world }: { world: GameWorld }) {
  useFit();
  useKeys();
  useNotesWindow();
  const { index, visit, ready, live, overview, fit } = useDeck();
  const zoom = useTools((s) => s.zoom);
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
      <div
        className="deck-zoom"
        style={zoom ? { transform: 'scale(2)', transformOrigin: `${zoom.x}px ${zoom.y}px` } : undefined}
      >
        <div className="deck-stage">
          <StageGuard>
            <Stage world={world} />
          </StageGuard>
        </div>
        <div
          className="deck-canvas"
          style={{ transform: `translate(${fit.x}px, ${fit.y}px) scale(${fit.k})` }}
        >
          {(onPaper || beat.scene === 'entrance') && (
            <Paper scene={lastPage.scene} step={lastPage.step} leaving={!onPaper} />
          )}
          {!onPaper && (
            <div
              className={`pz-scene s-${beat.scene}`}
              dir="rtl"
              key={beat.scene + (beat.scene === 'entrance' ? visit : '')}
            >
              <Scene scene={beat.scene} step={beat.step} visit={visit} />
            </div>
          )}
          {!onPaper && <Frame index={index} visit={visit} />}
          {!onPaper && beat.scene !== 'entrance' && <Road index={index} />}
          {overview && <Overview index={index} />}
        </div>
      </div>
      <Preload ids={[1, 2].flatMap((n) => clipsOf(BEATS[index + n]))} />
      {!live && <Tools act={act} />}
      {!live && <Pointer />}
      {live && (
        <Suspense fallback={null}>
          <Live id={live} city={world} />
        </Suspense>
      )}
      {!ready && !onPaper && <div className="deck-wait" />}
    </div>
  );
}
