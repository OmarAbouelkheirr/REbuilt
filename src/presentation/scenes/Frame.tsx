import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { BEATS, type Beat } from '../beats';
import { CLIPS, type ClipId } from '../clips';
import { useDeck } from '../deck';
import { stage } from '../stage/director';
import { Answers, Clip, Group } from './Clip';
import { at, Follow, Head } from './kit';
import { Jacket, RealEditor } from './RealEditor';

/** The one place every picture of the game appears in, on the 1920×1080 slide. */
const BOX = { x: 40, y: 104, w: 1456, h: 819 };

export function clipsOf(b: Beat | undefined): ClipId[] {
  const s = b?.screen;
  if (!s) return [];
  if ('clip' in s) return [s.clip];
  if ('parts' in s) return s.parts.map((p) => p.id);
  return [];
}

function tagOf(b: Beat): string {
  if (b.screen && 'live' in b.screen) return 'محرر اللعبة نفسه، شغال دلوقتي';
  const ids = clipsOf(b);
  const speed = ids.length === 1 ? CLIPS[ids[0]].speed : undefined;
  const demo = ids.some((id) => CLIPS[id].demo);
  return `تسجيل من اللعبة${demo ? '، ببيانات لاعب تجريبية' : ''}${speed ? `، المشاوير متسرّعة ×${speed}` : ''}`;
}

function Content({ beat }: { beat: Beat }): ReactNode {
  const s = beat.screen;
  if (!s) return null;
  if ('parts' in s && s.ask) return <Answers ask={s.ask} parts={s.parts} />;
  if ('parts' in s) return <Group parts={s.parts} stack={s.stack} />;
  if ('clip' in s)
    return (
      <div className="pz-screen-in">
        <Clip id={s.clip} />
      </div>
    );
  return null;
}

/** From cards to code, climbed from the bottom: every step already reached keeps the word for what it added. */
function Ladder({ steps, now }: { steps: Array<{ b: Beat; i: number }>; now: number }) {
  return (
    <ol className="pz-ladder">
      {steps
        .filter(({ b }) => b.rung)
        .map(({ b, i }) => (
          <li key={i} className={i < now ? 'is-done' : i === now ? 'is-now' : ''}>
            <span>{b.title}</span>
            <b>{b.rung}</b>
          </li>
        ))}
    </ol>
  );
}

/** Title, one line, and the steps of this section with the current one lit. */
function Rail({ beat }: { beat: Beat }) {
  const here = BEATS.indexOf(beat);
  const group = BEATS.map((b, i) => ({ b, i })).filter(
    ({ b }) => b.part === beat.part && b.branch === beat.branch && b.group === beat.group && !b.twin,
  );
  const now = beat.twin ? here - 1 : here;
  const edited = useDeck((s) => s.edits > 0);
  return (
    <aside className="pz-steps" dir="rtl">
      <div key={beat.title}>
        <h1>{beat.head ?? beat.title}</h1>
        {beat.sub && <p>{beat.sub}</p>}
        {beat.stages && (
          <ul className="pz-stages">
            {beat.stages.map((s, i) => (
              <li key={s} className={i === Number(edited) ? 'is-on' : ''} hidden={i === 1 && !edited}>
                {s}
              </li>
            ))}
          </ul>
        )}
      </div>
      {beat.group === 'levels' ? (
        <Ladder steps={group} now={now} />
      ) : (
        <ol className={group.length > 7 ? 'is-many' : ''}>
          {group.map(({ b, i }) => (
            <li key={i} className={i < now ? 'is-done' : i === now ? 'is-now' : ''}>
              {b.title}
            </li>
          ))}
        </ol>
      )}
      {beat.glance && (
        <dl key={`${beat.title}-glance`}>
          {beat.glance.map(([label, text], i) => (
            <div key={label} style={at(0.4 + i * 0.3)}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      )}
    </aside>
  );
}

type Phase = 'off' | 'pin' | 'in' | 'out';

/**
 * The game inside the slides. The frame grows out of the place in the city we are talking about, stays while
 * the slides move through it, and goes back to that place at the end. The city is never closed: it is
 * blurred around the frame, and seen through it while the real editor is open.
 */
export function Frame({ index, visit }: { index: number; visit: number }) {
  const beat = BEATS[index];
  const [show, setShow] = useState<{ beat: Beat; visit: number } | null>(null);
  const [phase, setPhase] = useState<Phase>('off');
  const state = useRef<{ phase: Phase; place?: string }>({ phase: 'off' });
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const ids: number[] = [];
    const go = (p: Phase, place?: string) => {
      state.current = { phase: p, place };
      setPhase(p);
    };
    const open = beat.screen;
    const was = state.current;
    const enter = () => {
      setShow({ beat, visit });
      go('pin', beat.place);
      ids.push(window.setTimeout(() => go('in', beat.place), beat.pin ? 1500 : 700));
    };
    if (!open) {
      if (was.phase === 'in') {
        go('out', was.place);
        ids.push(
          window.setTimeout(() => {
            go('off');
            setShow(null);
          }, 620),
        );
      } else {
        go('off');
        setShow(null);
      }
    } else if (was.phase === 'in' && was.place === beat.place) setShow({ beat, visit });
    else if (was.phase === 'in') {
      go('out', was.place);
      ids.push(window.setTimeout(enter, 480));
    } else enter();
    return () => ids.forEach(window.clearTimeout);
  }, [beat, visit]);

  // Where on the slide the frame comes out of: the tracked place, read right before it moves.
  useLayoutEffect(() => {
    const n = box.current;
    if (!n) return;
    const p = stage.track.get(state.current.place ?? 'b:hub');
    const { k, x, y } = useDeck.getState().fit;
    const cx = p?.on ? (p.x - x) / k : 960;
    const cy = p?.on ? (p.y - y) / k : 560;
    n.style.setProperty('--ox', `${Math.max(60, Math.min(1860, cx)) - BOX.x - BOX.w / 2}px`);
    n.style.setProperty('--oy', `${Math.max(120, Math.min(960, cy)) - BOX.y - BOX.h / 2}px`);
  }, [phase]);

  // Keys typed in the editor belong to it only while it is on screen.
  useEffect(() => {
    if (phase === 'out') (document.activeElement as HTMLElement | null)?.blur?.();
  }, [phase]);

  if (!show) return null;
  const b = show.beat;
  const live = b.screen && 'live' in b.screen ? b.screen.live : null;
  const on = phase === 'in';
  return (
    <div className={`pz-window is-${phase} ${live ? 'is-live' : ''}`} dir="rtl">
      {phase === 'pin' && b.pin && (
        <>
          <Head className="is-top">{b.head ?? b.title}</Head>
          <Follow to={b.place ?? 'b:hub'} className="is-place">
            {b.pin}
          </Follow>
        </>
      )}
      <div className="pz-around" />
      <div className="pz-frame" ref={box}>
        <div className="pz-frame-in" key={`${BEATS.indexOf(b)}-${show.visit}`}>
          {phase !== 'pin' && <Content beat={b} />}
        </div>
        {on && b.chips && (
          <ul className="pz-chips">
            {b.chips.map((c, i) => (
              <li key={c} style={at(0.8 + i * 0.35)}>
                {c}
              </li>
            ))}
          </ul>
        )}
      </div>
      {on && live && (
        <>
          {b.marks?.map((m) => (
            <Follow key={m.to} to={m.to} className="is-scan" delay={m.at}>
              <b>{m.name}</b> {m.text}
            </Follow>
          ))}
          {b.jacket && <Jacket />}
          <RealEditor {...live} />
          {b.words && (
            <ol className="pz-words">
              {b.words.map((w, i) => (
                <li key={i} style={at(1.2 + i * 0.8)}>
                  {w}
                </li>
              ))}
            </ol>
          )}
        </>
      )}
      <span className="pz-tag">{tagOf(b)}</span>
      <Rail beat={b} />
    </div>
  );
}
