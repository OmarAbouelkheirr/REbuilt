import { useEffect, useState } from 'react';
import type { SceneId } from '../beats';
import type { ClipId } from '../clips';
import { CHAPTER_PINS } from '../content';
import { Cup, Ink, Kid, Pen, Wallet } from '../paper/Doodles';
import { Handout } from '../paper/Paper';
import { SHORT } from '../short';
import { cuts } from '../stage/Marks';
import { stage } from '../stage/director';
import { Clip } from './Clip';
import { Guide } from './Guide';
import { Arch } from './Arch';
import { Doors, Try } from './Branches';
import { Inside, Plan, RUNGS } from './Inside';
import { at, Card, Follow, Head } from './kit';
import { Jacket } from './RealEditor';

interface P {
  step: number;
}

function Entrance() {
  return (
    <div className="pz-entrance">
      <p>البرمجة، بس في مدينة إنت اللي بتبنيها</p>
      <small dir="ltr">404 Salary Not Found</small>
    </div>
  );
}

const IDEAS = [
  { t: 'مدينة بتبنيها بالبرمجة', s: 'بتبدأ بمشكلة، مش بدرس' },
  { t: 'ومعاك HUB', s: 'الـAI Assistant بتاعك' },
  { t: 'كل واحد بطريقته', s: 'نفس المشكلة، من كروت لكود كامل' },
  { t: 'والمدينة بتكبر معاك', s: 'وكودك بيفضل شغال فيها' },
];

function Idea({ step }: P) {
  const i = IDEAS[step];
  if (step === 1) return <Guide />;
  if (step === 3)
    return (
      <Head className="is-top" sub={i.s}>
        {i.t}
      </Head>
    );
  return (
    <div className="pz-side">
      <Head sub={i.s}>{i.t}</Head>
      {step === 2 && (
        <ul className="pz-people">
          {['طفل: كروت', 'كبير أول مرة يبرمج: بلوكات', 'مبرمج: كود'].map((p, k) => (
            <li key={p} style={at(0.5 + k * 0.25)}>
              {p}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** What the cart has to do before it unloads, and the name of that idea. */
function Ask() {
  return (
    <>
      <Follow to="b:hub" className="is-ask" delay={0.6}>
        المركز مليان؟
      </Follow>
      <div className="pz-side is-ask">
        <Head sub="العربية تسأل قبل ما تنزّل">
          اسمها <code className="pz-word">if</code>
        </Head>
        <Jacket />
      </div>
    </>
  );
}

function Rungs() {
  return (
    <div className="pz-side is-wide">
      <Head sub="بيقرّبك خطوة، وإنت اللي توصل">بيساعد درجة درجة</Head>
      <ol className="pz-rungs">
        {RUNGS.map((r, i) => (
          <li key={r} style={{ ...at(0.4 + i * 0.6), ['--n' as string]: i }}>
            <b>{i + 1}</b>
            {r}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The recording that shows each chapter's new idea being played. */
const CHAPTER_CLIP: Record<number, ClipId> = {
  1: 'ch1-puzzle',
  2: 'ch2-runaway',
  3: 'if-problem',
  4: 'ch4-building-code',
  5: 'ch5-predict',
  6: 'ch6-list',
  7: 'ch7-error',
  8: 'ch8-radio',
  9: 'ch9-nadia',
};

function Chapters() {
  const [open, setOpen] = useState(0);
  if (open) {
    const p = CHAPTER_PINS[open - 1];
    return (
      <div className="pz-window is-in" dir="rtl">
        <div className="pz-around" />
        <div className="pz-frame">
          <div className="pz-screen-in">
            <Clip id={CHAPTER_CLIP[open]} />
          </div>
        </div>
        <span className="pz-tag">تسجيل من اللعبة</span>
        <aside className="pz-steps">
          <div>
            <h1>{p.title}</h1>
            <p>{p.extra}</p>
          </div>
          <button type="button" className="pz-btn is-back" onClick={() => setOpen(0)}>
            الخريطة
          </button>
        </aside>
      </div>
    );
  }
  return (
    <>
      <div className="pz-side is-map">
        <Head sub={SHORT ? 'وكل فصل بـconcept جديد' : 'وهنقف عند 3'}>دي كانت مهمة واحدة، من 9 فصول</Head>
      </div>
      {CHAPTER_PINS.map((p, i) => (
        <Follow key={p.n} to={`p:${p.n}`} className="is-pin" delay={0.35 + i * 0.16}>
          <button type="button" onClick={() => setOpen(p.n)}>
            <b>{p.n}</b>
            <span>
              {p.title}
              <code dir={/[؀-ۿ]/.test(p.concept) ? 'rtl' : 'ltr'}>{p.concept}</code>
            </span>
          </button>
        </Follow>
      ))}
    </>
  );
}

function Links() {
  const [off, setOff] = useState({ power: false, water: false });
  useEffect(() => {
    cuts.power = off.power;
    cuts.water = off.water;
  }, [off]);
  const dry = off.power || off.water;
  return (
    <>
      <Head className="is-top">كل حاجة مربوطة ببعض</Head>
      <Follow to="b:generator" className={`is-tag ${off.power ? 'is-off' : ''}`} delay={0.4}>
        الكهربا
      </Follow>
      <Follow to="b:water" className={`is-tag ${dry ? 'is-off' : ''}`} delay={0.7}>
        {off.power ? 'المية وقفت' : 'المية'}
      </Follow>
      <Follow to="b:farm" className={`is-tag ${dry ? 'is-off' : ''}`} delay={1}>
        {dry ? 'المزرعة وقفت' : 'المزرعة'}
      </Follow>
      <Follow to="b:shelter" className={`is-tag ${dry ? 'is-off' : ''}`} delay={1.3}>
        {dry ? 'مفيش أكل جديد' : 'الناس'}
      </Follow>
      <div className="pz-switches" style={at(1.4)}>
        {(['power', 'water'] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={off[k] ? 'is-off' : ''}
            onClick={() => setOff((v) => ({ ...v, [k]: !v[k] }))}
          >
            <i />
            {k === 'power' ? 'الكهربا' : 'المية'}
          </button>
        ))}
      </div>
    </>
  );
}

/** The battery of the real city, read from the running simulation. */
function DayNight() {
  const [s, set] = useState({ charge: 100, night: false });
  useEffect(() => {
    const id = window.setInterval(() => {
      const p = stage.world?.power;
      const h = stage.hour % 24;
      if (p)
        set({
          charge: Math.round((p.batteryStored / Math.max(1, p.batteryCap)) * 100),
          night: h < 5.5 || h > 18.5,
        });
    }, 200);
    return () => window.clearInterval(id);
  }, []);
  return (
    <>
      <Head
        className="is-top"
        sub={s.night ? 'بالليل عايشة على البطارية، والشغل أبطأ' : 'الشمس بتدي كهربا بالنهار'}
      >
        ليل ونهار
      </Head>
      <Card delay={0.6} className={`pz-battery ${s.charge < 35 ? 'is-low' : ''}`}>
        <span>البطارية</span>
        <i>
          <u style={{ width: `${s.charge}%` }} />
        </i>
        <b dir="ltr">{s.charge}%</b>
      </Card>
    </>
  );
}

function City({ step }: P) {
  if (step === 2) return <Links />;
  if (step === 3) return <DayNight />;
  return (
    <Head className="is-top" sub="وكل عربية ماشية بكود">
      من معسكر صغير لمدينة
    </Head>
  );
}

/** The question the next slides answer. It stays until the presenter moves on. */
function Doubt() {
  return (
    <div className="pz-doubt">
      <Head>يعرف منين إنه اتعلّم؟</Head>
      <ul>
        {['فهم ولا حفظ؟', 'لوحده ولا بمساعدة؟', 'لسه فاكر؟'].map((q, i) => (
          <li key={q} style={at(2 + i * 0.9)}>
            {q}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The grey page from the first minutes. Nothing on it changed: he now knows where three of its words come from. */
function SamePage() {
  return (
    <>
      <Handout lit={[2.6, 0, 0, 4.6, 6.6]} />
      <svg className="pz-chalk" viewBox="0 0 1920 1080">
        <g transform="translate(1260 215) scale(.6)">
          <Kid at={2.8} jacket jacketAt={3.2} />
        </g>
        <Ink x={1490} y={300} size={64} at={3.6}>
          الجاكيت
        </Ink>
        <Pen at={2.6} len={0.7} w={5} color="var(--ui-amber)" d="M380 275 C620 210 900 300 1120 250" />
        <g transform="translate(1290 500) scale(.62)">
          <Wallet at={4.8} />
        </g>
        <Ink x={1590} y={605} size={64} at={5.4}>
          المحفظة
        </Ink>
        <Pen at={4.6} len={0.7} w={5} color="var(--ui-amber)" d="M480 558 C700 520 900 610 1110 580" />
        <g transform="translate(1290 860) scale(.8)">
          <Cup at={6.8} />
        </g>
        <Ink x={1510} y={850} size={64} at={7.4}>
          الشاي
        </Ink>
        <Pen at={6.6} len={0.7} w={5} color="var(--ui-amber)" d="M480 652 C740 660 900 860 1160 830" />
      </svg>
    </>
  );
}

/** The last word: "hard" is rubbed out, "in your day" is written in its place, and his day comes back as code. */
function Last() {
  const day: Array<{ x: number; name: string; code: string; at: number }> = [
    { x: 1400, name: 'الجاكيت', code: 'if', at: 5 },
    { x: 960, name: 'المحفظة', code: 'variable', at: 6.3 },
    { x: 520, name: 'الشاي', code: 'function', at: 7.6 },
  ];
  return (
    <div className="pz-last">
      <h1>
        البرمجة{' '}
        <span className="pz-swap">
          <s>صعبة</s>
          <em>في يومك</em>
        </span>
      </h1>
      <svg className="pz-chalk" viewBox="0 0 1920 1080" aria-hidden="true">
        <g transform="translate(1400 455) scale(.48)">
          <Kid at={5} jacket jacketAt={5.4} />
        </g>
        <g transform="translate(960 470) scale(.55)">
          <Wallet at={6.3} />
        </g>
        <g transform="translate(520 570) scale(.72)">
          <Cup at={7.6} />
        </g>
        {day.map((d) => (
          <g key={d.code}>
            <Ink x={d.x} y={730} size={50} at={d.at + 0.8}>
              {d.name}
            </Ink>
            <Ink x={d.x} y={800} size={56} at={d.at + 1.1} color="var(--ui-amber)">
              {d.code}
            </Ink>
          </g>
        ))}
      </svg>
      <p>كانت بس بتبدأ من المكان الغلط</p>
    </div>
  );
}

function Closing({ step }: P) {
  if (step === 0) return <SamePage />;
  if (step === 1) return <Plan />;
  if (step === 2) return <Last />;
  return (
    <div className="pz-thanks">
      <h1>شكرًا</h1>
      <p dir="ltr">404 Salary Not Found</p>
    </div>
  );
}

const BACKUP: Array<{ t: string; rows: Array<[string, string]> }> = [
  {
    t: 'إزاي بنقلّل احتمال إن HUB يسرّب الحل؟',
    rows: [
      ['درجة المساعدة', 'السيرفر بيحددها، والموديل مايقدرش يغيرها'],
      ['فلتر الكود', 'بنفلتر أي كود شبه الحل'],
      ['مراجعة الرد', 'في دروس الكود، الرد بيتراجع قبل ما يوصل'],
    ],
  },
  {
    t: 'نتايج الموديل كاملة',
    rows: [
      ['على 150 سؤال جديد', 'من 48 لـ102 رد سليم (32% لـ68%)'],
      ['من غير 27 سؤال قريبين في الصياغة', '63%'],
      ['البيانات', '600 للتدريب و100 للـvalidation'],
      ['شرح المفاهيم', 'من 18 لـ17 من 36: ماتحسنش'],
      ['الحكم', 'موديل تاني، ومش عارف مين كتب الرد. وقراءة تانية مستقلة، واتفقوا في 84 من 90'],
    ],
  },
  {
    t: 'لو كبرنا؟',
    rows: [
      ['اللعبة', 'بتشتغل على جهاز المستخدم'],
      ['HUB', 'حوالي 1.7 دولار لكل 1000 سؤال في قياسنا'],
      ['خصوصية', 'سياق الحوار للجلسة بس، والذاكرة الطويلة ملخص تعلّم'],
      ['من غير نت', 'بعد تحميل اللعبة، التشغيل والتصحيح محليين'],
    ],
  },
];

function Stack() {
  return (
    <div className="pz-full">
      <Head sub="اللعبة شغالة من غير نت. المحادثة مع HUB بس محتاجاه">بُنيت بإيه</Head>
      <div className="pz-arch" dir="ltr">
        <Card delay={0.3}>
          <h2>اللعبة</h2>
          <p>React</p>
          <p>Three.js</p>
          <p>TypeScript</p>
        </Card>
        <i style={at(0.7)} />
        <Card delay={0.9}>
          <h2>HUB</h2>
          <p>FastAPI</p>
          <p>LangGraph</p>
        </Card>
        <i style={at(1.3)} />
        <Card delay={1.5}>
          <h2>الموديل</h2>
          <p>موديل سحابي</p>
          <p className="is-next">موديلنا بعدين</p>
        </Card>
      </div>
      <p className="pz-under" style={at(1.9)}>
        والنشر على Cloudflare
      </p>
    </div>
  );
}

function Backup({ step }: P) {
  if (step === 3) return <Stack />;
  const b = BACKUP[step];
  return (
    <div className="pz-full">
      <Head>{b.t}</Head>
      <Card delay={0.2} className="pz-table">
        <dl>
          {b.rows.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </div>
  );
}

/** Slides that are not the game's own screen: titles over the city, drawings and the last word. */
export function Scene({ scene, step, visit }: { scene: SceneId; step: number; visit: number }) {
  const key = `${step}-${visit}`;
  switch (scene) {
    case 'entrance':
      return <Entrance />;
    case 'idea':
      return <Idea key={key} step={step} />;
    case 'ask':
      return <Ask key={key} />;
    case 'rungs':
      return <Rungs key={key} />;
    case 'chapters':
      return <Chapters key={key} />;
    case 'city':
      return <City key={key} step={step} />;
    case 'inside':
      return <Inside step={step} visit={visit} />;
    case 'journey':
      return <Doubt key={key} />;
    case 'doors':
      return <Doors key={key} />;
    case 'try':
      return <Try key={key} />;
    case 'arch':
      return <Arch key={key} step={step} />;
    case 'closing':
      return <Closing key={key} step={step} />;
    case 'backup':
      return <Backup key={key} step={step} />;
    default:
      return null;
  }
}
