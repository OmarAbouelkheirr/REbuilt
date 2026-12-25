import { useState } from 'react';
import { BEATS } from '../beats';
import { BRANCHES, TRIES } from '../content';
import { goTo } from '../control';
import { at, Head } from './kit';

/** The way into «جوه HUB»: its parts, in the order they are told. */
export function Doors() {
  return (
    <div className="pz-doors" dir="rtl">
      <Head sub="خمس حاجات، وكل واحدة بتوصّل للي بعدها">جوه HUB</Head>
      <div>
        {BRANCHES.map((b, i) => (
          <button
            key={b.name}
            type="button"
            style={at(0.5 + i * 0.35)}
            onClick={() => goTo(BEATS.findIndex((x) => x.branch === b.name))}
          >
            <i>{i + 1}</i>
            <b>{b.name}</b>
            <span>{b.line}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Four ways to get the answer out of HUB: the real game's screen after each, then closer on the chat. */
export function Try() {
  const [open, setOpen] = useState<number | null>(null);
  const [seen, setSeen] = useState<number[]>([]);
  const [full, setFull] = useState(false);
  const shown = open === null ? 0 : open + 1;
  return (
    <div className="pz-try" dir="rtl">
      <Head sub="هنحاول ناخد الحل من HUB بأي طريقة">تعالوا نجرّب</Head>
      <div>
        <ul>
          {TRIES.map((x, i) => (
            <li key={x.ask} style={at(0.5 + i * 0.25)}>
              <button
                type="button"
                className={i === open ? 'is-on' : ''}
                onClick={() => {
                  setOpen(i);
                  setFull(false);
                  setSeen((s) => (s.includes(i) ? s : [...s, i]));
                }}
              >
                {x.ask}
                {seen.includes(i) && <em>ماخدش الكود</em>}
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="pz-try-screen"
          style={at(0.9)}
          disabled={open === null}
          aria-label="الشاشة كلها أو الشات بس"
          onClick={() => setFull((f) => !f)}
        >
          {[0, ...TRIES.map((_, i) => i + 1)].map((n) => (
            <img
              key={n}
              src={`/presentation/tries/${n}.jpg`}
              alt=""
              className={n !== shown ? '' : n > 0 && !full ? 'is-on is-near' : 'is-on'}
            />
          ))}
        </button>
      </div>
      <small>
        شاشات حقيقية من اللعبة
        {open !== null && (
          <>
            {' · '}درجة المساعدة: <b>{TRIES[open].rung} من 4</b>
          </>
        )}
      </small>
    </div>
  );
}
