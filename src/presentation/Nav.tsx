import { useEffect, useState } from 'react';
import { BEATS, LAST, PARTS } from './beats';
import { BRANCHES } from './content';
import { goTo } from './control';
import { useDeck } from './deck';
import { useTools } from './tools';

/** The sections on the bar: everything after the notebook. Digits 1 to 9 jump to them. */
export const STOPS = PARTS.slice(2);
export const firstOf = (part: string) => BEATS.findIndex((b) => b.part === part);

/** How many sections wide the open one is, while its parts are listed in it. */
const OPEN = 5.6;

/** The bar along the bottom: one button per section, and the game's own cart driving over them. */
export function Road({ index }: { index: number }) {
  const part = BEATS[index].part;
  const n = STOPS.indexOf(part);
  if (n < 0) return null;
  const inPart = BEATS.filter((b) => b.part === part);
  const steps = inPart.length;
  const here = index - firstOf(part);
  const { branch } = BEATS[index];
  const split = inPart.some((b) => b.branch);
  const at = BRANCHES.findIndex((b) => b.name === branch);
  const inBranch = inPart.filter((b) => b.branch === branch);
  const along = inBranch.indexOf(BEATS[index]) + 1;
  // How far the cart is through the section it is in, 0 to 1.
  const way = !split
    ? (here + 0.5) / steps
    : at < 0
      ? 0
      : (at + (along - 0.5) / inBranch.length) / BRANCHES.length;
  const wide = split ? OPEN : 1;
  const pos = ((n + way * wide) / (STOPS.length - 1 + wide)) * 100;
  return (
    <nav className="pz-road" aria-label="أجزاء العرض" dir="rtl">
      <div
        className={`pz-road-stops ${split ? 'is-split' : ''}`}
        style={{ gridTemplateColumns: STOPS.map((_, i) => `minmax(0, ${i === n ? wide : 1}fr)`).join(' ') }}
      >
        <img className="pz-road-cart" src="/presentation/cart.png" alt="" style={{ right: `${pos}%` }} />
        {STOPS.map((s, i) =>
          split && i === n ? (
            <div key={s} className="pz-road-parts">
              {BRANCHES.map((b, k) => (
                <button
                  key={b.name}
                  type="button"
                  tabIndex={-1}
                  className={k < at ? 'is-done' : k === at ? 'is-on' : ''}
                  onClick={() => goTo(BEATS.findIndex((x) => x.branch === b.name))}
                >
                  <i>{k === at && <u style={{ width: `${(along / inBranch.length) * 100}%` }} />}</i>
                  {b.name}
                </button>
              ))}
            </div>
          ) : (
            <button
              key={s}
              type="button"
              tabIndex={-1}
              className={i < n ? 'is-done' : i === n ? 'is-on' : ''}
              onClick={() => goTo(firstOf(s))}
            >
              <i>{i === n && <u style={{ width: `${((here + 1) / steps) * 100}%` }} />}</i>
              {s}
            </button>
          ),
        )}
      </div>
    </nav>
  );
}

/** Every slide, one click away. */
export function Overview({ index }: { index: number }) {
  const parts = [...new Set(BEATS.map((b) => b.part))];
  return (
    <div className="pz-over" dir="rtl">
      {parts.map((p) => {
        const n = STOPS.indexOf(p) + 1;
        return (
          <section key={p}>
            <h2>
              {p}
              {n > 0 && <kbd>{n}</kbd>}
            </h2>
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
                    {b.live && <em>لايف</em>}
                  </button>
                ) : null,
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

const TOOLS: Array<[string, string]> = [
  ['KeyO', 'كل السلايدات'],
  ['KeyL', 'العبها لايف'],
  ['KeyR', 'عيد السلايد'],
  ['KeyS', 'مؤشر'],
  ['KeyZ', 'تكبير'],
  ['KeyM', 'الصوت'],
  ['KeyF', 'ملء الشاشة'],
];

/** Shown only while the mouse moves, so the audience never sees it for long. */
export function Tools({ act }: { act: (code: string) => void }) {
  const [awake, setAwake] = useState(false);
  const { pointer, zoom } = useTools();
  const { sound, index } = useDeck();
  useEffect(() => {
    let id = 0;
    const wake = () => {
      setAwake(true);
      window.clearTimeout(id);
      id = window.setTimeout(() => setAwake(false), 2200);
    };
    window.addEventListener('mousemove', wake);
    return () => {
      window.removeEventListener('mousemove', wake);
      window.clearTimeout(id);
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle('deck-idle', !awake);
  }, [awake]);
  const on: Record<string, boolean> = { KeyS: pointer !== 'off', KeyZ: Boolean(zoom), KeyM: sound };
  return (
    <div className={`pz-tools-menu ${awake ? 'is-awake' : ''}`} dir="rtl">
      {TOOLS.filter(([c]) => c !== 'KeyL' || BEATS[index].live).map(([code, label]) => (
        <button
          key={code}
          type="button"
          tabIndex={-1}
          className={`${on[code] ? 'is-on' : ''} ${code === 'KeyL' ? 'is-go' : ''}`}
          onClick={() => act(code)}
        >
          <kbd>{code.slice(3)}</kbd>
          {label}
        </button>
      ))}
      <span dir="ltr">
        {Math.min(index, LAST) + 1} / {LAST + 1}
      </span>
    </div>
  );
}

/** A dot or a spotlight that follows the mouse, for pointing at the big screen. */
export function Pointer() {
  const { pointer, black } = useTools();
  const [at, setAt] = useState({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
  useEffect(() => {
    if (pointer === 'off') return;
    const move = (e: MouseEvent) => setAt({ x: e.clientX, y: e.clientY });
    window.addEventListener('mousemove', move);
    return () => window.removeEventListener('mousemove', move);
  }, [pointer]);
  return (
    <>
      {pointer === 'dot' && <div className="deck-dot" style={{ left: at.x, top: at.y }} />}
      {pointer === 'spot' && (
        <div
          className="deck-spot"
          style={{
            background: `radial-gradient(circle 15vw at ${at.x}px ${at.y}px, transparent 92%, rgb(6 8 14 / 0.78))`,
          }}
        />
      )}
      {black && <div className="deck-black" />}
    </>
  );
}
