import { useEffect, useRef } from 'react';
import { useDeck } from '../deck';
import { stage } from '../stage/director';
import { at, Head, Hub } from './kit';

/** What HUB does, each line with the moment it happens to the cart. */
const DOES = [
  { t: 'شايف اللي بتعمله', at: 1 },
  { t: 'بيوريك الغلطة فين', at: 2.7 },
  { t: 'ولو وقفت، بييجي لك', at: 4.4 },
];
const YOURS = 6;
const SIZE = 210;

const ease = (t: number) => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};

/** HUB watches the cart, marks where it went wrong, then flies over to it. */
export function Guide() {
  const home = useRef<HTMLDivElement>(null);
  const bot = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLDivElement>(null);
  const line = useRef<SVGLineElement>(null);
  const ring = useRef<SVGCircleElement>(null);
  useEffect(() => {
    let id = 0;
    const began = performance.now();
    const run = () => {
      id = requestAnimationFrame(run);
      const cart = stage.track.get('Cart-1');
      const h = home.current?.getBoundingClientRect();
      if (!cart || !h || !bot.current || !mark.current || !line.current || !ring.current) return;
      const { k, x, y } = useDeck.getState().fit;
      const s = (performance.now() - began) / 1000;
      const c = { x: (cart.x - x) / k, y: (cart.y - y) / k };
      const from = { x: (h.left + h.width / 2 - x) / k, y: (h.top + h.height / 2 - y) / k };
      const go = ease((s - DOES[2].at) / 1.1);
      const b = {
        x: from.x + (c.x + 190 - from.x) * go,
        y: from.y + (c.y - 90 - from.y) * go - Math.sin(go * Math.PI) * 60,
      };
      const look = ease((s - DOES[0].at) / 0.7);
      const on = cart.on ? 1 : 0;
      bot.current.style.transform = `translate(${b.x - SIZE / 2}px, ${b.y - SIZE / 2}px) scale(${1 - go * 0.2})`;
      line.current.setAttribute('x1', String(b.x));
      line.current.setAttribute('y1', String(b.y));
      line.current.setAttribute('x2', String(b.x + (c.x - b.x) * look));
      line.current.setAttribute('y2', String(b.y + (c.y + 66 - b.y) * look));
      line.current.style.opacity = String(look > 0 ? on * (1 - go) : 0);
      ring.current.setAttribute('cx', String(c.x));
      ring.current.setAttribute('cy', String(c.y + 66));
      ring.current.style.opacity = String(on * ease((s - DOES[0].at - 0.5) / 0.4));
      mark.current.style.transform = `translate(${c.x}px, ${c.y - 84}px)`;
      mark.current.style.opacity = String(on);
    };
    run();
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <>
      <svg className="pz-watch" viewBox="0 0 1920 1080">
        <line ref={line} />
        <circle ref={ring} r="105" />
      </svg>
      <div className="pz-mark" ref={mark}>
        <b style={at(DOES[1].at)}>!</b>
      </div>
      <div className="pz-side is-guide">
        <div ref={home} style={{ width: SIZE, height: SIZE * 0.94 }} />
        <Head sub="الـAI Assistant بتاعك">ومعاك HUB</Head>
        <ul className="pz-helps">
          {DOES.map((d) => (
            <li key={d.t} style={at(d.at)}>
              {d.t}
            </li>
          ))}
        </ul>
        <p className="pz-yours" style={at(YOURS)}>
          بس الحل بإيدك إنت
        </p>
      </div>
      <div className="pz-fly" ref={bot}>
        <Hub size={SIZE} mood="celebrate" />
      </div>
    </>
  );
}
