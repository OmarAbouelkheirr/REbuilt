import { useEffect, useRef, useState } from 'react';
import { useProgress } from '@react-three/drei';
import { play } from '../../audio/sfx';
import { filmRuntime } from '../../cinematic/runtime';
import { LOCALE_OPTIONS, t, tp, useLocale } from '../../i18n';
import { loadGame, newGame, saveInfo } from '../../session';
import { enterJourney } from '../../journey/sessionBridge';
import { useGame } from '../../store';
import { ChapterSelectPanel, SettingsPanel } from './Panels';
import pkg from '../../../../package.json';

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
  if (s < 60) return t('common.justNow', undefined, 'just now');
  if (s < 3600) return tp('common.minAgo', Math.round(s / 60));
  if (s < 86400) return tp('common.hourAgo', Math.round(s / 3600));
  return tp('common.dayAgo', Math.round(s / 86400));
}

/** One main-menu entry: the label and a one-line hint. */
function MenuButton({
  label,
  hint,
  primary = false,
  onClick,
}: {
  label: string;
  hint?: string;
  primary?: boolean;
  onClick: () => void;
}) {
  return (
    <button className={`title-btn ${primary ? 'is-primary' : ''}`} onClick={onClick}>
      <span className="title-btn-text">
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <span className="title-btn-arrow" aria-hidden>
        ›
      </span>
    </button>
  );
}

/** The longest the loading veil may cover the menu. */
const VEIL_MAX_MS = 20_000;

/** Branded loading veil shown over the title until the first models finish loading. */
/** Loading has to stay finished this long before the bar may reach 100% (new batches can start). */
const SETTLE_MS = 500;
/** With nothing requested at all (everything cached), wait this long before revealing. */
const EMPTY_SETTLE_MS = 900;
/** The bar never passes this until loading has settled. */
const BAR_CAP = 97;

/** Show the initial asset-loading veil once per session, not again when returning from Settings or Chapters. */
let initialVeilDone = false;

/**
 * One loading bar from start to finish. Models load in several batches, and each new batch
 * raised the loader's total and pulled the raw percentage back down; the bar shown here only
 * ever moves forward, eases smoothly, and reaches 100% once loading has really settled.
 */
function LoadingVeil() {
  useLocale();
  const { active, loaded, total } = useProgress();
  const [tipIdx] = useState(() => Math.floor(Math.random() * TIPS.length));
  const [shown, setShown] = useState(() => (initialVeilDone ? 100 : 0));
  const [done, setDone] = useState(() => initialVeilDone);
  // Latest loader state, read by the animation loop below.
  const loader = useRef({ raw: 0, finished: false, empty: true });
  useEffect(() => {
    loader.current = {
      raw: total > 0 ? (loaded / total) * 100 : 0,
      finished: !active && loaded >= total,
      empty: total === 0,
    };
  }, [active, loaded, total]);

  // Ease the bar forward only; it reaches 100% once loading has stayed finished for a moment.
  useEffect(() => {
    if (done) return;
    let raf = 0;
    let last = performance.now();
    let value = 0;
    let best = 0;
    let finishedSince = -1;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const l = loader.current;
      best = Math.max(best, Math.min(BAR_CAP, l.raw));
      if (!l.finished) finishedSince = -1;
      else if (finishedSince < 0) finishedSince = now;
      const settled = finishedSince >= 0 && now - finishedSince >= (l.empty ? EMPTY_SETTLE_MS : SETTLE_MS);
      const target = settled ? 100 : best;
      if (value < target) value = Math.min(target, value + Math.max(6 * dt, (target - value) * dt * 4));
      // While the last files load (and shaders compile) keep creeping, so the bar never looks stuck.
      else if (!settled && value < BAR_CAP) value += (BAR_CAP - value) * dt * 0.3;
      setShown((prev) => (Math.abs(prev - value) >= 0.5 || (value === 100 && prev !== 100) ? value : prev));
      if (value < 100) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [done]);

  const full = shown >= 100;
  useEffect(() => {
    if (done || !full) return;
    const t = window.setTimeout(() => {
      initialVeilDone = true;
      setDone(true);
    }, 350);
    return () => window.clearTimeout(t);
  }, [done, full]);
  // Never trap the player behind the veil: if a load stalls, show the menu anyway.
  useEffect(() => {
    if (done) return;
    const t = window.setTimeout(() => {
      initialVeilDone = true;
      setDone(true);
    }, VEIL_MAX_MS);
    return () => window.clearTimeout(t);
  }, [done]);
  if (done) return null;
  const pct = Math.floor(shown);
  return (
    <div className={`title-loading ${full ? 'is-out' : ''}`} role="status">
      <div className="title-logo title-logo-lg">
        {t('title.logo', undefined, 'REBOOT')}
        <span>{t('title.subtitle', undefined, 'Home Valley')}</span>
      </div>
      <div className="title-loadbar" aria-label={t('title.loadingAria', { pct }, 'Loading {pct}%')}>
        <i style={{ width: `${shown}%` }} />
      </div>
      <small>{t('title.wakingValley', { pct }, 'Waking the valley… {pct}%')}</small>
      <p className="title-loading-tip">{t(`title.tip.${tipIdx + 1}`, undefined, TIPS[tipIdx])}</p>
    </div>
  );
}

/** Smooth dark crossfade veil behind the menu UI between Title Screen reel cuts. */
function TitleCutVeil() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let raf = 0;
    const tick = () => {
      if (ref.current) {
        const a = Math.max(0, Math.min(1, filmRuntime.titleCutFade));
        ref.current.style.opacity = a.toFixed(3);
      }
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, []);
  return <div ref={ref} className="title-cut-veil" aria-hidden />;
}

export function TitleScreen() {
  const locale = useLocale();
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
      <TitleCutVeil />
      <div className="title-vignette" aria-hidden />
      <aside className="title-menu">
        <h1 className="title-logo title-logo-main" data-text={t('title.logo', undefined, 'REBOOT')}>
          {t('title.logo', undefined, 'REBOOT')}
          <i className="title-cursor" aria-hidden />
          <span>{t('title.subtitle', undefined, 'Home Valley')}</span>
        </h1>
        <nav className="title-nav" ref={navRef} aria-label={t('title.mainMenuAria', undefined, 'Main menu')}>
          {info && (
            <MenuButton
              primary
              label={t('title.continue', undefined, 'Continue')}
              hint={t(
                'title.continueHint',
                { label: info.label, ago: ago(info.savedAt) },
                '{label} · saved {ago}',
              )}
              onClick={() => go(() => loadGame())}
            />
          )}
          <MenuButton
            label={t('journey.titleBtn', undefined, 'My Journey')}
            hint={
              info
                ? t('journey.titleHint', undefined, 'Explore your saved city, code & learning evidence (read-only)')
                : t('journey.titleHintEmpty', undefined, 'Inspect your saved city & learning progress once you save')
            }
            onClick={() => go(() => enterJourney())}
          />
          <MenuButton
            primary={!info}
            label={t('title.newGame', undefined, 'New game')}
            hint={t('title.newGameHint', undefined, 'Wake the valley, one machine at a time')}
            onClick={startNew}
          />
          <MenuButton
            label={t('title.chapterSelect', undefined, 'Chapter select')}
            hint={t('title.chapterSelectHint', undefined, 'Jump into any chapter, camp ready')}
            onClick={() => (play('click'), setSub('chapters'))}
          />
          <MenuButton
            label={t('title.settings', undefined, 'Settings')}
            hint={t('title.settingsHint', undefined, 'Text, sound, graphics, accessibility')}
            onClick={() => (play('click'), setSub('settings'))}
          />
          <MenuButton label={t('title.credits', undefined, 'Credits')} onClick={() => (play('click'), setSub('credits'))} />
        </nav>
      </aside>

      <footer className="title-foot">
        <span>v{pkg.version}</span>
        <div className="title-lang-switch" role="group" aria-label={t('settings.language', undefined, 'Language / اللغة')}>
          {LOCALE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              className={`title-lang-btn ${locale === opt.code ? 'is-active' : ''}`}
              aria-pressed={locale === opt.code}
              onClick={() => {
                if (locale !== opt.code) {
                  play('click');
                  useGame.getState().updateSettings({ locale: opt.code });
                }
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </footer>

      {sub === 'confirm-new' &&
        (() => {
          const confirmParts = t(
            'title.confirmNewBody',
            { label: '__LABEL__' },
            'Your saved game ({label}) will be replaced the first time the new game saves.',
          ).split('__LABEL__');
          return (
            <div className="title-modal" onClick={() => setSub('none')}>
              <div
                className="title-confirm card"
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
              >
                <h2>{t('title.confirmNewTitle', undefined, 'Start a new game?')}</h2>
                <p>
                  {confirmParts[0]}
                  <b>{info?.label}</b>
                  {confirmParts[1]}
                </p>
                <div className="title-confirm-actions">
                  <button className="kit kit-cream" onClick={() => setSub('none')}>
                    {t('title.keepSave', undefined, 'Keep my save')}
                  </button>
                  <button className="kit kit-amber" onClick={() => go(newGame)}>
                    {t('title.startNewGame', undefined, 'Start new game')}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {sub === 'credits' && (
        <div className="title-modal" onClick={() => setSub('none')}>
          <div
            className="title-credits card"
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>{t('title.credits', undefined, 'Credits')}</h2>
            <div className="credits-team">
              <span className="credits-team-kicker">{t('title.credits.createdBy', undefined, 'Created by')}</span>
              <ul className="credits-names">
                <li>
                  <a
                    className="credits-link"
                    href="https://www.linkedin.com/in/nour-eldeen-eg/"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Nour Eldeen Mahmoud on LinkedIn"
                  >
                    <span>Nour Eldeen Mahmoud</span>
                    <span className="credits-linkedin-badge" aria-hidden="true">
                      in
                    </span>
                  </a>
                </li>
                <li>
                  <a
                    className="credits-link"
                    href="https://www.linkedin.com/in/omar-abouelkhier-eg/"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Omar Abo Elkheir Ramadan on LinkedIn"
                  >
                    <span>Omar Abo Elkheir Ramadan</span>
                    <span className="credits-linkedin-badge" aria-hidden="true">
                      in
                    </span>
                  </a>
                </li>
                <li>Moamen Mohsen Mosaad</li>
              </ul>
              <small className="credits-team-role">
                {t('title.credits.roles', undefined, 'Design · Engineering · AI · Narrative')}
              </small>
            </div>
            <div className="credits-ack">
              <span className="credits-ack-head">
                {t('title.credits.thirdParty', undefined, 'Third-Party Assets & Tools')}
              </span>
              <dl>
                <dt>{t('title.credits.cat3d', undefined, '3D & environment')}</dt>
                <dd>
                  Kiln · Kenney City Kit Industrial, Factory &amp; Car Kits · Quaternius Downtown City,
                  Modular Characters, Survival, Nature &amp; Animation Library (CC0)
                </dd>
                <dt>{t('title.credits.catUiAudio', undefined, 'UI, VFX & audio')}</dt>
                <dd>Kenney UI &amp; Particle Packs · Stylized VFX · CC0 SFX &amp; Ambience</dd>
                <dt>{t('title.credits.catFonts', undefined, 'Fonts')}</dt>
                <dd>Fredoka &amp; Nunito (SIL Open Font License)</dd>
              </dl>
            </div>
            <button className="kit kit-cream" onClick={() => setSub('none')}>
              {t('common.back', undefined, 'Back')}
            </button>
          </div>
        </div>
      )}

      <div className="title-fade" aria-hidden />
    </div>
  );
}
