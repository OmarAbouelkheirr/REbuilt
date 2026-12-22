import { useEffect, useRef, useState } from 'react';
import { voiceIdForText } from '../../audio/hubVoice';
import { useHubSpeech } from '../../audio/useHubSpeech';
import { OPENING_FILM } from '../../cinematic/opening';
import { filmElapsed, finishOpeningFilm, openingSeen } from '../../cinematic/runtime';
import { sampleCutscene } from '../../cinematic/sample';
import type { CutsceneFrame, UiInsert } from '../../cinematic/types';
import { useI18n } from '../../i18n';
import { useGame } from '../../store';

/** Hold this long (Space, Esc or the button) to skip the film. */
const HOLD_TO_SKIP_MS = 800;

const CAPTION_KEYS: Record<string, string> = {
  'This city ran on MERIDIAN.': 'film.caption.0',
  'One network drove the trucks, made the power and pumped the water.': 'film.caption.1',
  'Its brain: six servers in a data center up in the valley.': 'film.caption.2',
  'One night, an update went out to every server at once.': 'film.caption.3',
  'It passed every test. But nobody asked: what if a machine sends an empty message?': 'film.caption.4',
  'One broken machine sent an empty message. Server 1 crashed.': 'film.caption.5',
  'Its machines moved to Server 2 and sent the same message. Server 2 crashed. Then all of them.': 'film.caption.6',
  'People called it the Cascade. Machines lost their servers and repeated their last orders forever.': 'film.caption.7',
  'People left the city.': 'film.caption.8',
  "MERIDIAN's servers are in the valley data center. If it can be fixed, it's there.": 'film.caption.9',
  "Nobody's here. And the Hub is dark.": 'film.caption.10',
  "...Hello? I'm still here.": 'film.caption.11',
};

/** Captions, title cards, terminal inserts, the fade and hold-to-skip for the opening film. */
export function FilmOverlay() {
  const started = useGame((s) => (s.cinematic?.kind === 'film' ? s.cinematic.started : null));
  if (started === null) return null;
  // Not keyed on `started`: it changes from "waiting" to the real start time once the scene has
  // loaded, and a remount there would drop a skip the player is already holding.
  return <FilmLayer started={started} />;
}

function FilmLayer({ started }: { started: number }) {
  const { t: tr } = useI18n();
  const [now, setNow] = useState(() => performance.now());
  const holdFrom = useRef<number | null>(null);
  const [hold, setHold] = useState(0);
  const [showSkip, setShowSkip] = useState(openingSeen);
  const holdCtl = useRef<{ begin: () => void; end: () => void } | null>(null);

  useEffect(() => {
    let raf = 0;
    let timer = 0;
    let done = false;
    const skip = () => {
      if (done) return;
      done = true;
      const world = useGame.getState().world;
      if (world) finishOpeningFilm(world, true);
    };
    // Skipping runs on a timer and on release, not in the frame loop: a slow 3D frame must not eat the hold.
    const begin = () => {
      if (holdFrom.current !== null) return;
      holdFrom.current = performance.now();
      timer = window.setTimeout(skip, HOLD_TO_SKIP_MS);
    };
    const end = () => {
      if (holdFrom.current !== null && performance.now() - holdFrom.current >= HOLD_TO_SKIP_MS) skip();
      holdFrom.current = null;
      window.clearTimeout(timer);
    };
    holdCtl.current = { begin, end };
    const loop = () => {
      const n = performance.now();
      setNow(n);
      setHold(holdFrom.current === null ? 0 : Math.min(1, (n - holdFrom.current) / HOLD_TO_SKIP_MS));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const isSkipKey = (e: KeyboardEvent) => e.code === 'Space' || e.key === 'Escape';
    const down = (e: KeyboardEvent) => {
      setShowSkip(true);
      if (!isSkipKey(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      begin();
    };
    const up = (e: KeyboardEvent) => {
      if (isSkipKey(e)) end();
    };
    const move = () => setShowSkip(true);
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('pointermove', move);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      holdCtl.current = null;
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('pointermove', move);
    };
  }, []);

  const t = filmElapsed(started, now);
  const f = sampleCutscene(OPENING_FILM, t);
  const hubCaption = f.captions.find((c) => c.speaker === 'hub')?.text ?? null;
  useHubSpeech([hubCaption && voiceIdForText(hubCaption)], hubCaption);
  const skipVisible = showSkip || t > 2;

  // Dusty, desaturated look for "three weeks later"; it fades out before the handover.
  useEffect(() => {
    const wrap = document.querySelector<HTMLElement>('.canvas-wrap');
    if (!wrap) return;
    wrap.style.filter = f.grade > 0.001 ? `saturate(${1 - 0.5 * f.grade}) sepia(${0.14 * f.grade})` : '';
    return () => {
      wrap.style.filter = '';
    };
  }, [f.grade]);

  const startHold = () => holdCtl.current?.begin();
  const endHold = () => holdCtl.current?.end();

  return (
    <div className="film" data-testid="opening-film">
      <div className="film-black" style={{ opacity: f.black }} aria-hidden />
      {f.titleCard && (
        <div className="film-title" key={f.titleCard.text}>
          {f.titleCard.text === 'THREE WEEKS LATER' ? tr('film.titleCard.threeWeeks') : f.titleCard.text}
        </div>
      )}
      {f.inserts.map((ins) => (
        <FilmInsert key={`${ins.title}@${ins.start}`} ins={ins} frame={f} />
      ))}
      <div className="film-captions" aria-live="polite">
        {f.captions.map((c) => (
          <p key={c.text} className={`film-caption speaker-${c.speaker ?? 'none'}`}>
            {c.speaker && (
              <>
                <b>{c.speaker === 'hub' ? 'HUB' : tr('common.you')}</b>{' '}
              </>
            )}
            <span>{CAPTION_KEYS[c.text] ? tr(CAPTION_KEYS[c.text], undefined, c.text) : c.text}</span>
          </p>
        ))}
      </div>
      <button
        type="button"
        className={`film-skip ${skipVisible ? 'is-visible' : ''}`}
        data-testid="film-skip"
        onPointerDown={startHold}
        onPointerUp={endHold}
        onPointerLeave={endHold}
        aria-label={tr('film.skipAria')}
        style={{ ['--hold' as string]: hold }}
      >
        <span className="film-skip-ring" aria-hidden />
        {tr('film.holdSpace')} <kbd>Space</kbd> {tr('film.toSkip')}
      </button>
    </div>
  );
}

function FilmInsert({ ins, frame }: { ins: UiInsert; frame: CutsceneFrame }) {
  const { t: tr } = useI18n();
  const kind = ins.kind ?? 'panel';
  return (
    <div
      className={`film-insert film-insert--${ins.place ?? 'right'} film-insert--${kind}`}
      data-testid={`film-insert-${kind}`}
    >
      <div className="film-insert-title">{tr(`film.insert.title.${ins.title}`, undefined, ins.title)}</div>
      {kind === 'panel' && ins.lines?.map((l) => <div key={l}>{tr(`film.insert.line.${l}`, undefined, l)}</div>)}
      {kind === 'code' && (
        <pre className="film-code">
          {ins.code?.map((l, i) => (
            <div key={i} className={l.mark ? `film-code-${l.mark}` : undefined}>
              {l.text}
            </div>
          ))}
        </pre>
      )}
      {kind === 'map' && <NetworkMap frame={frame} />}
    </div>
  );
}

/**
 * The MERIDIAN network: six city districts on the left, each wired to the data center in the
 * valley on the right, where six servers sit in a row. Crashed servers and dark districts show red
 * and grey; the empty message { } travels from the broken pump (district 1) to its server.
 */
function NetworkMap({ frame }: { frame: CutsceneFrame }) {
  const { t } = useI18n();
  const n = frame.serversOk.length;
  const rowY = (i: number) => 22 + i * 26;
  const pulse = (frame.t * 40) % 24;
  const msg = frame.message;
  const msgPos = msg
    ? { x: 70 + (222 - 70) * msg.p, y: rowY(0) + (rowY(msg.server) - rowY(0)) * msg.p }
    : null;
  return (
    <svg className="film-map" viewBox="0 0 320 180" role="img" aria-label={t('film.mapAria')}>
      <text x="8" y="10" className="film-map-label">
        {t('film.mapCity')}
      </text>
      <text x="200" y="10" className="film-map-label">
        {t('film.mapDataCenter')}
      </text>
      <rect x="194" y="12" width="120" height={n * 26 + 4} rx="5" className="film-map-dc" />
      {frame.serversOk.map((ok, i) => {
        const lit = frame.districtsOn[i] ?? ok;
        return (
          <g key={i}>
            <line
              x1="62"
              y1={rowY(i)}
              x2="200"
              y2={rowY(i)}
              className={ok ? 'film-map-link' : 'film-map-link is-down'}
              strokeDashoffset={ok ? -pulse : 0}
            />
            <rect
              x="8"
              y={rowY(i) - 9}
              width="54"
              height="18"
              rx="3"
              className={lit ? 'film-map-district' : 'film-map-district is-dark'}
            />
            <text x="35" y={rowY(i) + 4} className="film-map-text" textAnchor="middle">
              {i === 0 ? t('film.mapPumps') : i === n - 1 ? t('film.mapPower') : t('film.mapDistrict', { n: i + 1 })}
            </text>
            <rect
              x="200"
              y={rowY(i) - 9}
              width="108"
              height="18"
              rx="3"
              className={ok ? 'film-map-server' : 'film-map-server is-down'}
            />
            <text x="254" y={rowY(i) + 4} className="film-map-text" textAnchor="middle">
              {ok ? t('film.mapServer', { n: i + 1 }) : t('film.mapServerCrashed', { n: i + 1 })}
            </text>
          </g>
        );
      })}
      {msgPos && (
        <g transform={`translate(${msgPos.x} ${msgPos.y})`}>
          <rect x="-13" y="-8" width="26" height="16" rx="4" className="film-map-msg" />
          <text y="4" textAnchor="middle" className="film-map-msg-text">
            {'{ }'}
          </text>
        </g>
      )}
    </svg>
  );
}
