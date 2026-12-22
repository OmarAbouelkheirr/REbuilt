import { useEffect, useRef, useState } from 'react';
import { BEATS, LAST, TOTAL_SECONDS } from './beats';
import { CHANNEL, type DeckNews, type Remote } from './control';

const clock = (s: number) =>
  `${s < 0 ? '−' : ''}${Math.floor(Math.abs(s) / 60)}:${String(Math.floor(Math.abs(s) % 60)).padStart(2, '0')}`;

/** Presenter window: open it on the laptop while the talk runs on the projector. */
export function Notes() {
  const [news, setNews] = useState<DeckNews | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const ch = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    const c = new BroadcastChannel(CHANNEL);
    ch.current = c;
    c.onmessage = (e: MessageEvent<DeckNews | Remote>) => {
      if (e.data.type === 'state') setNews(e.data);
    };
    c.postMessage({ type: 'hello' } satisfies Remote);
    const id = window.setInterval(() => setNow(Date.now()), 500);
    const onKey = (e: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowDown', ' ', 'PageDown'].includes(e.key))
        c.postMessage({ type: 'next' } satisfies Remote);
      else if (['ArrowRight', 'ArrowUp', 'PageUp'].includes(e.key))
        c.postMessage({ type: 'back' } satisfies Remote);
      else return;
      e.preventDefault();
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
  const late = spent - planned - beat.seconds;
  const upcoming = news.index < LAST ? BEATS[news.index + 1] : null;
  return (
    <div className="pn" dir="rtl">
      <header>
        <b>{beat.part}</b>
        <span className={late > 20 ? 'is-late' : ''} dir="ltr">
          {clock(spent)} / {clock(TOTAL_SECONDS)}
        </span>
        <span>{late > 20 ? `متأخر ${clock(late)}` : 'في الوقت'}</span>
      </header>
      <h1>{beat.title}</h1>
      <ul>
        {beat.notes.map((n) => (
          <li key={n}>{n}</li>
        ))}
      </ul>
      {beat.live && (
        <p className="pn-live">{news.live ? 'لايف شغال. Shift + Esc يرجّعك' : 'L يفتح اللعبة لايف'}</p>
      )}
      <footer>
        {upcoming ? `بعدها: ${upcoming.title}` : 'آخر سلايد. الأسئلة'}
        <div>
          <button type="button" onClick={() => ch.current?.postMessage({ type: 'back' } satisfies Remote)}>
            السابق
          </button>
          <button type="button" onClick={() => ch.current?.postMessage({ type: 'next' } satisfies Remote)}>
            التالي
          </button>
        </div>
      </footer>
    </div>
  );
}
