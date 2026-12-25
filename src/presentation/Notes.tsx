import { useEffect, useRef, useState } from 'react';
import { BEATS, LAST, PARTS, TOTAL_SECONDS } from './beats';
import { CHANNEL, type DeckNews, type Remote } from './control';

const clock = (s: number) =>
  `${s < 0 ? '−' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`;

const KEYS: Record<string, Exclude<Remote['type'], 'go'>> = {
  ArrowLeft: 'next',
  ArrowDown: 'next',
  Space: 'next',
  PageDown: 'next',
  ArrowRight: 'back',
  ArrowUp: 'back',
  PageUp: 'back',
  KeyL: 'live',
  KeyB: 'black',
  KeyR: 'replay',
};

/** Presenter window: open it on the laptop while the talk runs on the projector. */
export function Notes() {
  const [news, setNews] = useState<DeckNews | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const ch = useRef<BroadcastChannel | null>(null);
  const send = (m: Remote) => ch.current?.postMessage(m);
  useEffect(() => {
    const c = new BroadcastChannel(CHANNEL);
    ch.current = c;
    c.onmessage = (e: MessageEvent<DeckNews | Remote>) => {
      if (e.data.type === 'state') setNews(e.data);
    };
    c.postMessage({ type: 'hello' } satisfies Remote);
    const id = window.setInterval(() => setNow(Date.now()), 500);
    const onKey = (e: KeyboardEvent) => {
      const type = KEYS[e.code];
      if (!type || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      if (!e.repeat) c.postMessage({ type } satisfies Remote);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.clearInterval(id);
      c.close();
    };
  }, []);
  if (!news)
    return (
      <div className="pn-wait" dir="rtl">
        افتح العرض في نافذة تانية، والملاحظات هتظهر هنا.
      </div>
    );
  const beat = BEATS[news.index];
  const planned = BEATS.slice(0, news.index).reduce((n, b) => n + b.seconds, 0);
  const spent = news.startedAt ? (now - news.startedAt) / 1000 : 0;
  // Behind only once this slide's own time has run out; ahead when it has not even been reached.
  const late = spent - planned - beat.seconds;
  const early = planned - spent;
  const state = late > 20 ? `متأخر ${clock(late)}` : early > 30 ? `بدري ${clock(early)}` : 'في الوقت';
  const upcoming = news.index < LAST ? BEATS[news.index + 1] : null;
  return (
    <div className="pn" dir="rtl">
      <header>
        <b>{beat.part}</b>
        <span className={late > 20 ? 'is-late' : ''} dir="ltr">
          {clock(spent)} / {clock(TOTAL_SECONDS)}
        </span>
        <span>{news.startedAt ? state : 'الوقت لسه مابدأش'}</span>
        <button type="button" className="is-quiet" onClick={() => send({ type: 'reset' })}>
          صفّر الوقت
        </button>
      </header>
      <nav>
        {PARTS.map((p) => (
          <button
            key={p}
            type="button"
            className={p === beat.part ? '' : 'is-quiet'}
            onClick={() => send({ type: 'go', index: BEATS.findIndex((b) => b.part === p) })}
          >
            {p}
          </button>
        ))}
      </nav>
      <h1>{beat.title}</h1>
      <ul>
        {beat.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      <footer>
        <p>
          {upcoming ? (
            <>
              بعدها: <b>{upcoming.title}</b>
              <br />
              {upcoming.notes[0]}
            </>
          ) : (
            'آخر سلايد. الأسئلة'
          )}
        </p>
        <div>
          {beat.live && (
            <button type="button" className="is-live" onClick={() => send({ type: 'live' })}>
              {news.live ? 'اقفل اللايف' : 'لايف'}
            </button>
          )}
          <button type="button" className="is-quiet" onClick={() => send({ type: 'back' })}>
            السابق
          </button>
          <button type="button" onClick={() => send({ type: 'next' })}>
            التالي
          </button>
        </div>
      </footer>
    </div>
  );
}
