import { useEffect, useRef, useState } from 'react';
import { useProgress } from '@react-three/drei';
import { play } from '../audio/sfx';
import { loadGame, newGame, saveInfo } from '../session';
import { ChapterSelectPanel, SettingsPanel } from './Panels';
import pkg from '../../../package.json';

type Sub = 'none' | 'settings' | 'chapters' | 'credits' | 'confirm-new';

const TIPS = [
  'Every machine in the valley still runs MERIDIAN code. Read it before you rewrite it.',
  'Right-click to gather and deliver by hand. Code comes when the Hub wakes up.',
  'Night is dark and cold. Lamps, food and power decide who stays.',
  'A bug is just a question the code never asked. Add the check.',
];

/** "3 min ago" style label for the save slot. */
function ago(ts: number): string {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

/** Branded loading veil shown over the title until the first models finish loading. */
function LoadingVeil() {
  const { active, progress } = useProgress();
  const [done, setDone] = useState(false);
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  useEffect(() => {
    if (!active && progress >= 100) {
      const t = window.setTimeout(() => setDone(true), 350);
      return () => window.clearTimeout(t);
    }
    // Nothing to load (cached): reveal anyway after a short beat.
    if (!active && progress === 0) {
      const t = window.setTimeout(() => setDone(true), 900);
      return () => window.clearTimeout(t);
    }
  }, [active, progress]);
  if (done) return null;
  const pct = Math.round(progress);
  return (
    <div className={`title-loading ${!active && progress >= 100 ? 'is-out' : ''}`} role="status">
      <div className="title-logo title-logo-lg">
        REBOOT<span>Home Valley</span>
      </div>
      <div className="title-loadbar" aria-label={`Loading ${pct}%`}>
        <i style={{ width: `${pct}%` }} />
      </div>
      <small>Waking the valley… {pct}%</small>
      <p className="title-loading-tip">{tip}</p>
    </div>
  );
}

export function TitleScreen() {
  const [sub, setSub] = useState<Sub>('none');
  const [leaving, setLeaving] = useState(false);
  const info = saveInfo();
  const navRef = useRef<HTMLElement>(null);

  const go = (fn: () => void) => {
    if (leaving) return;
    play('boot');
    setLeaving(true);
    window.setTimeout(fn, 650);
  };
  const startNew = () => {
    if (info && sub !== 'confirm-new') {
      play('click');
      setSub('confirm-new');
      return;
    }
    go(newGame);
  };

  // Arrow keys move between menu buttons; Escape backs out of sub-screens.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && sub !== 'none') {
        setSub('none');
        return;
      }
      if (sub !== 'none' && sub !== 'confirm-new') return;
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const root = sub === 'confirm-new' ? document.querySelector('.title-confirm') : navRef.current;
      const btns = Array.from(root?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
      if (btns.length === 0) return;
      e.preventDefault();
      const i = btns.indexOf(document.activeElement as HTMLButtonElement);
      const n = e.key === 'ArrowDown' ? (i + 1) % btns.length : (i - 1 + btns.length) % btns.length;
      btns[i < 0 ? 0 : n].focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sub]);

  useEffect(() => {
    if (sub === 'none') navRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    if (sub === 'confirm-new') document.querySelector<HTMLButtonElement>('.title-confirm button')?.focus();
  }, [sub]);

  if (sub === 'settings' || sub === 'chapters') {
    return (
      <div className="title-screen title-sub">
        {sub === 'settings' ? (
          <SettingsPanel onClose={() => setSub('none')} />
        ) : (
          <ChapterSelectPanel onClose={() => setSub('none')} />
        )}
      </div>
    );
  }

  return (
    <div className={`title-screen ${leaving ? 'is-leaving' : ''}`}>
      <LoadingVeil />
      <aside className="title-menu">
        <div className="title-logo">
          REBOOT<span>Home Valley</span>
        </div>
        <p className="title-tag">
          Three weeks ago a bad update shut the valley down. The machines still run its broken code. Rebuild the
          camp, wake the machines, and fix them with real code.
        </p>

        <nav className="title-nav" ref={navRef} aria-label="Main menu">
          {info && (
            <button className="title-btn is-primary" onClick={() => go(() => loadGame())}>
              <b>Continue</b>
              <small>
                {info.label} · saved {ago(info.savedAt)}
              </small>
            </button>
          )}
          <button className={`title-btn ${info ? '' : 'is-primary'}`} onClick={startNew}>
            <b>New game</b>
            <small>Start at the dark Hub, alone</small>
          </button>
          <button className="title-btn" onClick={() => (play('click'), setSub('chapters'))}>
            <b>Chapter select</b>
            <small>Jump into any chapter, camp ready</small>
          </button>
          <button className="title-btn" onClick={() => (play('click'), setSub('settings'))}>
            <b>Settings</b>
            <small>Text, sound, graphics, accessibility</small>
          </button>
          <button className="title-btn" onClick={() => (play('click'), setSub('credits'))}>
            <b>Credits</b>
          </button>
        </nav>
      </aside>

      <footer className="title-foot">
        <span>v{pkg.version} · early build</span>
        <span className="title-keys">
          <kbd>↑</kbd>
          <kbd>↓</kbd> choose · <kbd>Enter</kbd> select
        </span>
      </footer>

      {sub === 'confirm-new' && (
        <div className="title-modal" onClick={() => setSub('none')}>
          <div className="title-confirm card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>Start a new game?</h2>
            <p>
              Your saved game (<b>{info?.label}</b>) will be replaced the first time the new game saves.
            </p>
            <div className="title-confirm-actions">
              <button className="kit kit-cream" onClick={() => setSub('none')}>
                Keep my save
              </button>
              <button className="kit kit-amber" onClick={() => go(newGame)}>
                Start new game
              </button>
            </div>
          </div>
        </div>
      )}

      {sub === 'credits' && (
        <div className="title-modal" onClick={() => setSub('none')}>
          <div className="title-credits card" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h2>Credits</h2>
            <dl>
              <dt>Design, code &amp; story</dt>
              <dd>Nour Eldeen</dd>
              <dt>3D buildings &amp; props</dt>
              <dd>Authored in Kiln; adapted from Kenney City Kit Industrial &amp; Factory Kit (CC0)</dd>
              <dt>Characters &amp; animation</dt>
              <dd>Quaternius Modular Characters, Survival Pack &amp; Universal Animation Library (CC0)</dd>
              <dt>Nature</dt>
              <dd>Quaternius Stylized Nature MegaKit (CC0)</dd>
              <dt>UI kit &amp; particles</dt>
              <dd>Kenney UI Pack &amp; Particle Pack (CC0)</dd>
              <dt>Sound</dt>
              <dd>CC0 sound effects and ambience</dd>
              <dt>Fonts</dt>
              <dd>Fredoka &amp; Nunito (SIL Open Font License)</dd>
            </dl>
            <button className="kit kit-cream" onClick={() => setSub('none')}>
              Back
            </button>
          </div>
        </div>
      )}

      <div className="title-fade" aria-hidden />
    </div>
  );
}
