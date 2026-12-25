import { useEffect, useRef, useState } from 'react';
import { AI_CODE, AI_DEFINITION } from '../content';
import { Cup, Ink, Kid, Moon, Names, Pen, Question, Sun, Tick, Wallet, Window } from './Doodles';

/** Redraws the pen wobble a few times a second, as if every frame were drawn again by hand. */
function Boil() {
  const ref = useRef<SVGFETurbulenceElement>(null);
  useEffect(() => {
    let i = 0;
    const id = window.setInterval(() => {
      i = (i + 1) % 4;
      ref.current?.setAttribute('seed', String(3 + i));
    }, 210);
    return () => window.clearInterval(id);
  }, []);
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <filter id="boil" x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence
          ref={ref}
          type="fractalNoise"
          baseFrequency="0.018"
          numOctaves="1"
          seed="3"
          result="n"
        />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="7" />
      </filter>
    </svg>
  );
}

function Line({
  children,
  at = 0.3,
  className = '',
}: {
  children: React.ReactNode;
  at?: number;
  className?: string;
}) {
  return (
    <p className={`note-line ${className}`} style={{ animationDelay: `${at}s` }}>
      {children}
    </p>
  );
}

/** The sky in the margin: the sun crosses the top of the page as the day goes by. */
function DaySky({ step }: { step: number }) {
  const x = 330 + step * 190;
  const y = 170 - Math.sin((step / 4) * Math.PI) * 48;
  return (
    <g className="sky" style={{ transform: `translate(${x}px, ${y}px)` }}>
      {step < 3 ? <Sun key="sun" /> : <Moon key="moon" />}
    </g>
  );
}

const ORDERS = [
  { t: 'معلقتين', n: 2 },
  { t: 'معلقة', n: 1 },
  { t: 'من غير', n: 0 },
];
/** In the order it is told: the moon, the orders, one glass per order with its tick, then the line. */
const MAKE = { list: 0.9, first: 2.3, gap: 0.9, line: 5.4 };

export function DayScene({ step }: { step: number }) {
  return (
    <>
      <svg className="drawing" viewBox="0 0 1920 1080">
        {step > 0 && <DaySky step={step} />}
        {step === 0 && (
          <g key="0">
            <g transform="translate(850 560) scale(1.16)">
              <Kid at={0.4} />
            </g>
            <Pen at={1.2} w={3} d="M150 940 H1130" />
            <Ink x={390} y={470} size={76} at={2.4}>
              هحكيلكم عن
            </Ink>
            <Ink x={390} y={580} size={76} at={3} color="var(--red)">
              يوم عادي من حياته
            </Ink>
          </g>
        )}
        {step === 1 && (
          <g key="1">
            <g transform="translate(250 380)">
              <Window at={0.2} />
            </g>
            <g transform="translate(850 560) scale(1.16)">
              <Kid at={-5} jacket jacketAt={1.6} />
            </g>
            <Pen at={-5} w={3} d="M150 940 H1130" />
          </g>
        )}
        {step === 2 && (
          <g key="2">
            <g transform="translate(620 560) scale(1.15)">
              <Wallet at={0.2} />
            </g>
            <Ink x={460} y={772} size={110} at={0.9}>
              50
            </Ink>
            <Ink x={940} y={430} size={90} at={1.7} color="var(--green)">
              10+
            </Ink>
            <Pen
              at={2}
              len={0.5}
              w={6}
              color="var(--green)"
              d="M900 450 C860 500 800 500 770 540 M770 540 l8 -34 M770 540 l36 -8"
            />
            <Pen at={2.8} len={0.4} w={7} color="var(--red)" d="M388 748 L532 718" />
            <Ink x={640} y={780} size={130} at={3.1} color="var(--green)">
              60
            </Ink>
          </g>
        )}
        {step === 3 && (
          <g key="3">
            <g transform="translate(225 600)">
              <Names list={ORDERS.map((o) => o.t)} at={MAKE.list} first={MAKE.first + 1} gap={MAKE.gap} />
            </g>
            <Ink x={225} y={306} size={46} at={MAKE.list + 0.2}>
              طلبات الشاي
            </Ink>
            {ORDERS.map((o, i) => {
              const at = MAKE.first + i * MAKE.gap;
              return (
                <g key={o.t} transform={`translate(${1022 - i * 228} 560)`}>
                  <Cup at={at} sugar={o.n} />
                  <Ink x={0} y={178} size={36} at={at + 0.4}>
                    مية، وشاي
                  </Ink>
                  <Ink x={0} y={238} size={46} at={at + 1} color="var(--red)">
                    {o.n === 0 ? 'من غير سكر' : o.t}
                  </Ink>
                </g>
              );
            })}
          </g>
        )}
        {step === 4 && (
          <g key="4">
            <g transform="translate(320 340) scale(.62)">
              <Kid jacket jacketAt={0.3} />
            </g>
            <g transform="translate(790 390) scale(.62)">
              <Wallet at={0.5} />
            </g>
            <g transform="translate(320 800) scale(.62)">
              <Names list={ORDERS.map((o) => o.t)} at={0.9} first={1.2} gap={0.12} />
            </g>
            <g transform="translate(790 800)">
              <Cup at={1.2} />
            </g>
          </g>
        )}
      </svg>
      {step === 0 && <Line className="is-title">ده عمرو، أخويا الصغير</Line>}
      {step === 1 && <Line>الدنيا برد، فلبس الجاكيت</Line>}
      {step === 2 && <Line>معاه 50، وزاد 10</Line>}
      {step === 3 && <Line at={MAKE.line}>نفس خطوات الشاي، والسكر بس بيتغيّر</Line>}
      {step === 4 && <Line className="is-title">يوم عادي جدًا.</Line>}
    </>
  );
}

const LESSON = ['if', 'list', 'loop', 'variable', 'function', 'parameter', 'argument'];

/** The course page. It stays in English and never changes; `lit` gives the second a word starts to make sense. */
export function Handout({ lit = [] }: { lit?: number[] }) {
  return (
    <div className={`handout ${lit.length ? 'is-lit' : ''}`} dir="ltr">
      <h2>Programming Basics</h2>
      <ul>
        {LESSON.map((w, i) => (
          <li key={w}>
            <code className={lit[i] ? 'is-on' : ''} style={{ ['--at' as string]: `${lit[i] ?? 0}s` }}>
              {w}
            </code>
            <i style={{ width: `${92 - ((i * 23) % 40)}%` }} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function Typed({ text, at = 0, speed = 24 }: { text: string; at?: number; speed?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let id = 0;
    const start = window.setTimeout(() => {
      id = window.setInterval(() => setN((v) => (v >= text.length ? v : v + 1)), speed);
    }, at * 1000);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
    };
  }, [text, at, speed]);
  return <>{text.slice(0, n)}</>;
}

/** The four words that stopped him, around his head. */
const WORDS = [
  { t: 'function؟', x: 1210, y: 330 },
  { t: 'parameter؟', x: 1660, y: 330 },
  { t: 'argument؟', x: 1190, y: 520 },
  { t: 'function call؟', x: 1700, y: 500 },
];

/** Each word next to the thing he already does. */
const TEA = [
  { word: 'function', t: 'طريقة الشاي' },
  { word: 'parameter', t: 'سكر كام؟' },
  { word: 'argument', t: 'معلقتين' },
  { word: 'function call', t: '«اعملي شاي»' },
];

/** The same day, matched to the course: word on one side, the moment it came from on the other. */
const MATCH = [
  { words: ['if'], at: 0.2, art: <Kid jacket jacketAt={0.4} />, t: 'scale(.46) translate(0 -80)' },
  { words: ['variable'], at: 1.4, art: <Wallet at={1.5} />, t: 'scale(.5) translate(0 -140)' },
  {
    words: ['function', 'parameter · argument'],
    at: 2.6,
    art: <Cup at={2.7} />,
    t: 'scale(.8) translate(0 10)',
  },
];

export function ProblemScene({ step }: { step: number }) {
  return (
    <>
      <div className={`grey-wash ${step < 3 ? 'is-on' : ''}`} />
      {step === 0 && (
        <>
          <Handout />
          <svg className="drawing" viewBox="0 0 1920 1080">
            <g transform="translate(1340 640) scale(1.1)">
              <Kid at={0.4} lost />
            </g>
            <Pen
              at={1.6}
              len={0.9}
              w={5}
              d="M1300 366 C1180 360 1160 250 1290 226 C1400 170 1660 180 1690 270 C1720 350 1560 376 1440 366 L1392 418 L1384 368 Z"
            />
            <Ink x={1430} y={312} size={62} at={2.2}>
              البرمجة صعبة
            </Ink>
          </svg>
        </>
      )}
      {step === 1 && (
        <>
          <pre className="printed big" dir="ltr">
            def make_tea(<mark className="pale">sugar</mark>):{'\n'}make_tea(<mark className="pale">2</mark>)
          </pre>
          <div className="plain-chat is-late" dir="rtl">
            <header>AI عادي · مثال</header>
            <p className="q">يعني إيه function؟</p>
            <p className="a">
              <Typed text={AI_DEFINITION} at={3} />
            </p>
          </div>
          <svg className="drawing" viewBox="0 0 1920 1080">
            <g transform="translate(1440 700) scale(.98)">
              <Kid at={0.2} lost />
            </g>
            <g transform="translate(1440 370)">
              <Question at={1.6} size={1.3} />
            </g>
            {WORDS.map((w, i) => (
              <Ink
                key={w.t}
                x={w.x}
                y={w.y}
                size={48}
                at={0.7 + i * 0.35}
                color="var(--red)"
                rotate={i % 2 ? 5 : -5}
              >
                {w.t}
              </Ink>
            ))}
          </svg>
          <p className="aside a1">إجابة صح... بكلمات عمرو مش فاهمها</p>
        </>
      )}
      {step === 2 && (
        <>
          <div className="plain-chat" dir="rtl">
            <header>AI عادي · مثال</header>
            <p className="q">اكتبلي الكود</p>
            <p className="a is-short">اتفضل، الكود جاهز:</p>
            <pre className="a-code" dir="ltr">
              {AI_CODE}
              <span className="copy">نسخ</span>
            </pre>
          </div>
          <div className="paste" dir="ltr">
            <pre>{AI_CODE}</pre>
            <span className="out">tea</span>
            <svg viewBox="-60 -60 120 120">
              <Tick at={2.4} />
            </svg>
          </div>
          <svg className="drawing" viewBox="0 0 1920 1080">
            <g transform="translate(1590 720) scale(.92)">
              <Kid at={-5} lost />
            </g>
            <g transform="translate(1590 420)">
              <Question at={-5} size={1.75} />
            </g>
          </svg>
          <p className="aside a2">اشتغل! وعمرو لسه مش فاهم</p>
        </>
      )}
      {step === 3 && (
        <>
          <Line at={0.2} className="is-bridge">
            <code dir="ltr">function</code> = الشاي اللي عمله للضيوف
          </Line>
          <svg className="drawing" viewBox="0 0 1920 1080">
            <g transform="translate(330 640) scale(1.5)">
              <Cup at={0.8} />
            </g>
            <g transform="translate(1620 640) scale(1)">
              <Kid at={-5} />
            </g>
            <g transform="translate(1620 400)">
              <Question at={-5} size={1.5} gone />
            </g>
          </svg>
          <ul className="tea-words" dir="rtl">
            {TEA.map((w, i) => (
              <li key={w.word} style={{ ['--at' as string]: `${2.2 + i * 1.5}s` }}>
                <span>{w.t}</span>
                <code dir="ltr">{w.word}</code>
              </li>
            ))}
          </ul>
        </>
      )}
      {step === 4 && (
        <>
          <svg className="drawing" viewBox="0 0 1920 1080">
            {MATCH.map((m, i) => (
              <g key={m.at} transform={`translate(330 ${270 + i * 270})`}>
                <g transform={m.t}>{m.art}</g>
                <Pen
                  at={m.at + 0.5}
                  len={0.45}
                  w={5}
                  color="var(--red)"
                  d="M200 0 C260 -22 320 22 390 0 M390 0 l-24 -16 M390 0 l-22 20"
                />
              </g>
            ))}
          </svg>
          <ul className="match" dir="ltr">
            {MATCH.map((m) => (
              <li key={m.at}>
                {m.words.map((w, i) => (
                  <code key={w} style={{ ['--at' as string]: `${m.at + 0.8 + i * 0.6}s` }}>
                    {w}
                  </code>
                ))}
              </li>
            ))}
          </ul>
          <Line at={3.8} className="side">
            عملها كلها في يومه
          </Line>
        </>
      )}
      {step === 5 && (
        <div className="need" dir="rtl">
          <Line at={0.2}>
            طب ما نخلّي البرمجة هي <mark>اللعبة</mark>؟
          </Line>
          <Line at={3}>وAI Assistant عارف مستواه، وبيعلّمه خطوة بخطوة.</Line>
        </div>
      )}
    </>
  );
}

export function Paper({ scene, step, leaving }: { scene: string; step: number; leaving: boolean }) {
  return (
    <div className={`paper ${leaving ? 'is-leaving' : ''}`} dir="rtl">
      <Boil />
      <div className="paper-content" key={`${scene}${step}`}>
        {scene === 'day' && <DayScene step={step} />}
        {scene === 'problem' && <ProblemScene step={step} />}
      </div>
    </div>
  );
}
