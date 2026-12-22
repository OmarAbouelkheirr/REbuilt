import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { displayCode } from '../../game/i18n/codeLang';
import { HubFace } from '../../game/ui/hud/HubVoiceButton';
import { useDeck } from '../deck';
import { cartDelivered, cartLine, stage } from '../stage/director';

/** Delay helper: `style={at(0.4)}` starts an entrance 0.4 s after the beat begins. */
export const at = (seconds: number): CSSProperties => ({ ['--at' as string]: `${seconds}s` });

export function Head({
  children,
  sub,
  className = '',
}: {
  children: ReactNode;
  sub?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`pz-head ${className}`}>
      <h1>{children}</h1>
      {sub && <p>{sub}</p>}
    </header>
  );
}

export function Card({
  children,
  className = '',
  delay = 0,
  style,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  style?: CSSProperties;
}) {
  return (
    <section className={`pz-card ${className}`} style={{ ...at(delay), ...style }}>
      {children}
    </section>
  );
}

/** What the real cart is doing right now, sampled for the overlay. */
export function useCart(): { line: number; delivered: number } {
  const [s, set] = useState({ line: 0, delivered: 0 });
  useEffect(() => {
    const id = window.setInterval(() => {
      const line = cartLine();
      const delivered = cartDelivered();
      set((v) => (v.line === line && v.delivered === delivered ? v : { line, delivered }));
    }, 90);
    return () => window.clearInterval(id);
  }, []);
  return s;
}

const CONTROL = /^(repeat|while|if|else|function|for|when|try|on error)\b/;
const COMMAND = /^(go to|pick up|drop all|turn on|turn off|wait|say|haul|\w+(?=\())/;

function EnglishLine({ text }: { text: string }) {
  const body = text.trimStart();
  const m = CONTROL.exec(body) ?? COMMAND.exec(body);
  const verb = m ? m[0] : '';
  const rest = body.slice(verb.length).split(/("[^"]*"|\b\d+\b|\bis not\b|\bis\b|\btimes\b|\bforever\b)/);
  return (
    <>
      <b className={CONTROL.test(body) ? 'k' : 'c'}>{verb}</b>
      {rest.map((r, i) => (
        <span
          key={i}
          className={
            /^"/.test(r) ? 's' : /^\d/.test(r) ? 'n' : /^(is|times|forever)/.test(r) ? 'k' : undefined
          }
        >
          {r}
        </span>
      ))}
    </>
  );
}

export function Code({
  source,
  line = 0,
  arabic = false,
  title,
  mark = 0,
  className = '',
  delay = 0,
}: {
  source: string;
  line?: number;
  arabic?: boolean;
  title?: ReactNode;
  /** A line HUB points at. */
  mark?: number;
  className?: string;
  delay?: number;
}) {
  const en = source.split('\n');
  const shown = arabic ? displayCode(source, 'ar').split('\n') : en;
  return (
    <div
      className={`pz-code ${arabic ? 'is-ar' : ''} ${className}`}
      dir={arabic ? 'rtl' : 'ltr'}
      style={at(delay)}
    >
      {title && <div className="pz-code-bar">{title}</div>}
      <ol>
        {shown.map((l, i) => {
          const indent = (l.length - l.trimStart().length) / 4;
          return (
            <li
              key={i}
              className={`${line === i + 1 ? 'is-on' : ''} ${mark === i + 1 ? 'is-mark' : ''}`}
              style={{ ['--i' as string]: i }}
            >
              <span className="ln">{i + 1}</span>
              <code style={{ paddingInlineStart: `${indent * 1.6}em` }}>
                {arabic ? (
                  <b className={CONTROL.test(en[i]?.trimStart() ?? '') ? 'k' : 'c'}>{l.trim()}</b>
                ) : (
                  <EnglishLine text={l} />
                )}
              </code>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const ICON: Record<string, string> = {
  go: 'M4 18 H26 M18 9 L27 18 L18 27',
  pick: 'M8 22 H28 V30 H8 Z M18 4 V17 M12 11 L18 17 L24 11',
  drop: 'M8 22 H28 V30 H8 Z M18 17 V4 M12 10 L18 4 L24 10',
  loop: 'M27 13 A10.5 10.5 0 1 0 28 20 M28 5 V13 H20',
};

/** A program as the game's own picture cards (child) or snapping blocks (adult beginner). */
export function Steps({
  kind,
  line = 0,
  repeat = null,
  delay = 0,
}: {
  kind: 'cards' | 'blocks';
  line?: number;
  repeat?: number | null;
  delay?: number;
}) {
  const base = repeat ? 1 : 0;
  const rows = [
    { icon: 'go', kid: 'روح لكومة الخردة', block: 'روح', slot: 'كومة الخردة', c: 'motion' },
    { icon: 'pick', kid: 'شيل المواد', block: 'شيل', slot: 'مواد', c: 'cargo' },
    { icon: 'go', kid: 'روح للمركز', block: 'روح', slot: 'المركز', c: 'motion' },
    { icon: 'drop', kid: 'نزّل الكل', block: 'نزّل الكل', slot: '', c: 'cargo' },
  ];
  const list = rows.map((r, i) => (
    <div
      key={i}
      className={`pz-step c-${r.c} ${line === i + 1 + base ? 'is-on' : ''}`}
      style={{ ['--i' as string]: i }}
    >
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <path d={ICON[r.icon]} />
      </svg>
      {kind === 'cards' ? (
        <span>{r.kid}</span>
      ) : (
        <span>
          {r.block} {r.slot && <em>{r.slot}</em>}
        </span>
      )}
    </div>
  ));
  return (
    <div className={`pz-steps is-${kind}`} dir="rtl" style={at(delay)}>
      {repeat ? (
        <div className={`pz-loop ${line === 1 ? 'is-on' : ''}`}>
          <div className="pz-loop-top">
            <svg viewBox="0 0 36 36" aria-hidden="true">
              <path d={ICON.loop} />
            </svg>
            كرّر <em>{repeat}</em> مرات
          </div>
          <div className="pz-loop-in">{list}</div>
          <div className="pz-loop-end" />
        </div>
      ) : (
        list
      )}
    </div>
  );
}

/** Sixteen crates in four trips: the job, counted by the real cart. */
export function Gauge({
  value,
  goal = 16,
  label = 'المركز',
}: {
  value: number;
  goal?: number;
  label?: string;
}) {
  return (
    <div className={`pz-gauge ${value >= goal ? 'is-full' : ''}`} dir="rtl">
      <div className="pz-gauge-top">
        <span>{label}</span>
        <b dir="ltr">
          {Math.min(value, goal)}
          <i>/{goal}</i>
        </b>
      </div>
      <div className="pz-crates">
        {Array.from({ length: goal }, (_, i) => (
          <i key={i} className={i < value ? 'is-in' : ''} />
        ))}
      </div>
    </div>
  );
}

export function Hub({
  size = 150,
  mood,
  talking = false,
}: {
  size?: number;
  mood?: 'celebrate' | 'playful' | 'concern';
  talking?: boolean;
}) {
  return (
    <div
      className="hv-mini pz-hub"
      data-mood={mood}
      style={{ width: size, height: size * 0.94, ['--amplitude' as string]: talking ? 0.6 : 0 }}
    >
      <HubFace speaking={false} level={talking ? 0.6 : 0} />
    </div>
  );
}

export function Say({
  children,
  who = 'hub',
  delay = 0,
  className = '',
}: {
  children: ReactNode;
  who?: 'hub' | 'me';
  delay?: number;
  className?: string;
}) {
  return (
    <div className={`pz-say from-${who} ${className}`} style={at(delay)}>
      {children}
    </div>
  );
}

export function Typing({ text, delay = 0, speed = 42 }: { text: string; delay?: number; speed?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let id = 0;
    const t = window.setTimeout(() => {
      id = window.setInterval(() => setN((v) => Math.min(text.length, v + 1)), speed);
    }, delay * 1000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(id);
    };
  }, [text, delay, speed]);
  return (
    <span className="pz-typing">
      <span>{text.slice(0, n)}</span>
      <span aria-hidden="true" style={{ visibility: 'hidden' }}>
        {text.slice(n)}
      </span>
    </span>
  );
}

/** Pins a label to something in the 3D city. */
export function Follow({
  to,
  children,
  className = '',
  dy = 0,
  delay = 0,
}: {
  to: string;
  children: ReactNode;
  className?: string;
  dy?: number;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const run = () => {
      const n = ref.current;
      const p = stage.track.get(to);
      if (n) {
        const { k, x, y } = useDeck.getState().fit;
        const on = Boolean(p?.on);
        n.style.opacity = on ? '1' : '0';
        if (p && on) n.style.transform = `translate(${(p.x - x) / k}px, ${(p.y - y) / k + dy}px)`;
      }
      id = requestAnimationFrame(run);
    };
    run();
    return () => cancelAnimationFrame(id);
  }, [to, dy]);
  return (
    <div className={`pz-follow ${className}`} ref={ref}>
      <div style={at(delay)}>{children}</div>
    </div>
  );
}

/** Plays public/presentation/videos/<id>.mp4 once it exists; until then shows a real screenshot. */
export function VideoSlot({
  id,
  poster,
  caption,
  delay = 0,
}: {
  id: string;
  poster: string;
  caption?: string;
  delay?: number;
}) {
  const [ok, setOk] = useState(false);
  return (
    <figure className="pz-video" style={at(delay)}>
      <img src={`/presentation/posters/${poster}`} alt="" />
      <video
        src={`/presentation/videos/${id}.mp4`}
        muted
        autoPlay
        loop
        playsInline
        style={{ opacity: ok ? 1 : 0 }}
        onPlaying={() => setOk(true)}
        onError={() => setOk(false)}
      />
      <figcaption>{ok ? 'تسجيل من اللعبة' : (caption ?? 'صورة من اللعبة')}</figcaption>
    </figure>
  );
}
