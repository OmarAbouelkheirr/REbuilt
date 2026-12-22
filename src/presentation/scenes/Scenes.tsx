import { useEffect, useState } from 'react';
import { CHAPTER_PINS, FUNCTION, HUB_REPLIES, IF_CART, IF_LAMP, LONG_WAY, LOOP, WHILE } from '../content';
import { Bag, Kid, Pen, Phone, Wallet } from '../paper/Doodles';
import type { SceneId } from '../beats';
import { cuts } from '../stage/Marks';
import { stage } from '../stage/director';
import { at, Card, Code, Follow, Gauge, Head, Hub, Say, Steps, Typing, useCart, VideoSlot } from './kit';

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
  { t: 'ومعاك HUB من أول خطوة', s: 'AI Tutor عايش جوه المدينة' },
  { t: 'نفس المشكلة، وكل واحد بطريقته', s: 'وHUB بيكلم كل واحد بأسلوبه' },
  { t: 'بيساعدك تفكر، مش بيحل مكانك', s: '' },
  { t: 'ومستواك بيتطور', s: '' },
  { t: 'والمدينة بتكبر معاك', s: 'وكودك بيفضل شغال فيها' },
];

function Idea({ step }: P) {
  const i = IDEAS[step];
  return (
    <div className="pz-side">
      {step === 1 && <Hub size={330} mood="celebrate" />}
      {step === 3 && (
        <div className="pz-row is-talk">
          <Hub size={190} talking />
          <Say delay={0.5}>إيه أول حاجة العربية محتاجة تعملها؟</Say>
        </div>
      )}
      <Head sub={i.s}>{i.t}</Head>
      {step === 2 && (
        <ul className="pz-people">
          {['طفل', 'كبير أول مرة يبرمج', 'مبرمج'].map((p, k) => (
            <li key={p} style={at(0.5 + k * 0.25)}>
              {p}
            </li>
          ))}
        </ul>
      )}
      {step === 4 && (
        <ol className="pz-grow">
          {['كروت', 'بلوكات', 'كود كامل'].map((p, k) => (
            <li key={p} style={{ ...at(0.4 + k * 0.45), ['--h' as string]: k }}>
              {p}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function CartScene({ step }: P) {
  const { line, delivered } = useCart();
  if (step === 3)
    return (
      <div className="pz-concept">
        <Head>
          اسمها <code>loop</code>
        </Head>
        <div className="pz-two">
          <Card delay={0.3} className="is-game">
            <h2>في اللعبة</h2>
            <Steps kind="cards" repeat={4} line={line} />
          </Card>
          <div className="pz-note" style={at(0.7)}>
            <h2>في الحياة</h2>
            <svg viewBox="0 0 560 420">
              <g transform="translate(280 60)">
                <Bag at={0.9} />
              </g>
            </svg>
            <p>كتاب كتاب، لحد ما الجدول يخلص</p>
          </div>
        </div>
      </div>
    );
  return (
    <div className="pz-side">
      <Head
        key={`h${step}`}
        sub={
          step === 0
            ? 'والعربية بتشيل 4 في المرة'
            : step === 1
              ? delivered >= 4
                ? 'وصلت 4 بس. نعمل إيه؟'
                : 'نجرّب رحلة واحدة'
              : 'رحلة، وكمان رحلة، لحد ما نخلص'
        }
      >
        {step === 0 ? (
          'المركز محتاج 16 مادة'
        ) : step === 1 ? (
          'رحلة واحدة'
        ) : (
          <>
            نكرّر <code className="pz-word">loop</code>
          </>
        )}
      </Head>
      <Card delay={0.35}>
        <Gauge value={step === 0 ? 0 : delivered} />
      </Card>
      {step > 0 && (
        <Steps key={`s${step}`} kind="cards" repeat={step === 2 ? 4 : null} line={line} delay={0.5} />
      )}
    </div>
  );
}

function Ways({ step }: P) {
  const { line, delivered } = useCart();
  return (
    <>
      <Head className="is-top">{step < 3 ? 'نفس المشكلة، بتلات طرق' : 'والكود بالعربي كمان'}</Head>
      <div className="pz-ways">
        <div className={`pz-way ${step === 0 ? 'is-now' : ''}`} style={at(0.1)}>
          <h2>طفل</h2>
          <Steps kind="cards" repeat={4} line={line} />
        </div>
        {step >= 1 && (
          <div className={`pz-way ${step === 1 ? 'is-now' : ''}`} style={at(0.1)}>
            <h2>كبير أول مرة يبرمج</h2>
            <Steps kind="blocks" repeat={4} line={line} />
          </div>
        )}
        {step >= 2 && (
          <div className={`pz-way ${step >= 2 ? 'is-now' : ''}`} style={at(0.1)}>
            <h2>مبرمج</h2>
            <Code key={String(step === 3)} source={LOOP} arabic={step === 3} line={line} />
          </div>
        )}
      </div>
      <span hidden>{delivered}</span>
    </>
  );
}

const VERSIONS = [
  { src: LONG_WAY, name: '16 سطر', note: 'شغالة، بس طويلة' },
  { src: LOOP, name: 'repeat', note: 'نفس الشغل في 5 سطور' },
  { src: WHILE, name: 'while', note: 'بتقف لوحدها لما المركز يتملى' },
  { src: FUNCTION, name: 'function', note: 'تنفع لأي مكان، زي رسالة العيد' },
];

function Evolve({ step }: P) {
  const { line } = useCart();
  if (step === 4)
    return (
      <>
        <Head className="is-top" sub="نفس المشكلة، بحل أذكى">
          ارجع لكودك في أي وقت، وحسّنه
        </Head>
        <div className="pz-fan">
          {VERSIONS.map((v, i) => (
            <div key={v.name} style={{ ...at(0.2 + i * 0.22), ['--n' as string]: i }}>
              <Code source={v.src} title={v.name} />
            </div>
          ))}
        </div>
      </>
    );
  const v = VERSIONS[step];
  return (
    <div className="pz-side is-wide">
      <Head key={`h${step}`} sub={v.note}>
        {step === 0 ? 'اكتبها زي ما تيجي' : <code className="pz-word">{v.name}</code>}
      </Head>
      <Code key={v.name} source={v.src} line={line} className={step === 0 ? 'is-long' : ''} delay={0.25} />
      <div className="pz-trail" hidden={step === 0}>
        {VERSIONS.map((x, i) => (
          <i
            key={x.name}
            className={i <= step ? 'is-on' : ''}
            style={{ ['--l' as string]: x.src.split('\n').filter(Boolean).length }}
          />
        ))}
      </div>
    </div>
  );
}

function Same({ step }: P) {
  const { line } = useCart();
  return (
    <div className="pz-side is-wide">
      <Head>
        <code className="pz-word">if</code> في كل مكان
      </Head>
      <div className="pz-ifs">
        <div className={step === 0 ? 'is-now' : ''} style={at(0.2)}>
          <h2>في العربية</h2>
          <Code source={IF_CART} line={step === 0 && line >= 3 ? line - 1 : 0} />
        </div>
        {step >= 1 && (
          <div className={step === 1 ? 'is-now' : ''} style={at(0.2)}>
            <h2>في عمود النور</h2>
            <Code source={IF_LAMP} line={2} />
          </div>
        )}
        {step >= 2 && (
          <div className="pz-note is-now" style={at(0.2)}>
            <h2>في حياتنا</h2>
            <div className="pz-row">
              <p>لو الجو سقعة، البس الجاكيت</p>
              <svg viewBox="-140 -170 280 510">
                <Kid at={0.3} jacket jacketAt={1.1} />
              </svg>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const THREE_TRIPS = LOOP.replace('4 times', '3 times');
const RUNGS = ['يوضّح المطلوب', 'يشرح الفكرة', 'يسمّي الأمر', 'يقول مكانه'];

function HubScene({ step }: P) {
  const { line, delivered } = useCart();
  if (step === 0)
    return (
      <div className="pz-side">
        <Head sub={delivered >= 12 ? `وقفت عند ${delivered}، والمركز محتاج 16` : ' '}>
          العربية وقفت؟ اسأل HUB
        </Head>
        <div className="pz-chat">
          <Hub size={190} />
          <Say who="me" delay={0.8}>
            <Typing text={HUB_REPLIES.ask} delay={1.2} />
          </Say>
        </div>
        <ul className="pz-people">
          {['كتابة', 'صوت', 'سؤال جاهز', 'عربي أو English'].map((x, i) => (
            <li key={x} style={at(1.6 + i * 0.18)}>
              {x}
            </li>
          ))}
        </ul>
      </div>
    );
  if (step === 1)
    return (
      <>
        <Head className="is-top">شايف اللي إنت شايفه</Head>
        <Follow to="b:hub" className="is-scan" delay={0.6}>
          <b>مهمتك</b> 16 مادة، ووصل {Math.min(delivered, 12)}
        </Follow>
        <Follow to="Cart-1" className="is-scan" delay={1.1}>
          <b>الرحلة</b> {line ? `سطر ${line}` : 'خلصت أوامرها'}
        </Follow>
        <Follow to="n:scrap pile" className="is-scan" delay={1.6} dy={60}>
          <b>المكان</b> لسه فيه مواد
        </Follow>
        <Follow to="b:generator" className="is-scan" delay={2.1}>
          <b>المدينة</b> الكهرباء شغالة
        </Follow>
        <div className="pz-scan-code">
          <Code source={THREE_TRIPS} title="كودك" mark={1} line={line} delay={0.3} />
        </div>
      </>
    );
  if (step === 2)
    return (
      <div className="pz-side is-wide">
        <Head>تلميح، مش الحل</Head>
        <Code source={THREE_TRIPS} mark={1} delay={0.2} />
        <div className="pz-replies">
          <div style={at(0.8)}>
            <h2>لطفل</h2>
            <Say delay={0.9}>{HUB_REPLIES.kid}</Say>
          </div>
          <div style={at(1.7)}>
            <h2>لمبرمج</h2>
            <Say delay={1.8}>{HUB_REPLIES.adult}</Say>
          </div>
        </div>
        <Hub size={150} talking />
      </div>
    );
  if (step === 3)
    return (
      <div className="pz-side is-wide">
        <Head sub="مابيقفزش للحل">بيساعد درجة درجة</Head>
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
  if (step === 4)
    return (
      <div className="pz-side">
        <Head sub="بيلاحظ إنك واقف، أو بتكرر نفس الغلطة">مش مستنيك تسأل</Head>
        <div className="pz-chat">
          <Hub size={230} mood="playful" />
          <Say delay={1}>{HUB_REPLIES.proactive}</Say>
        </div>
      </div>
    );
  return (
    <div className="pz-side is-wide">
      <Head sub="كل مفهوم فتحته، بأمثلة وأخطاء شائعة">عايز تقرا بنفسك؟</Head>
      <Card delay={0.4} className="pz-doc">
        <h2>
          <code>loop</code> التكرار
        </h2>
        <p>بدل ما تكتب نفس الأوامر كذا مرة، قول للعربية تكررها.</p>
        <Code source={LOOP} />
        <p className="pz-warn">غلطة شائعة: نسيت المسافة قبل السطر، فالعربية كررت أول أمر بس.</p>
      </Card>
    </div>
  );
}

const LEVELS = ['كروت', 'بلوكات', 'بلوكات وكود', 'تكملة كود', 'كود كامل'];

function LevelArt({ n }: { n: number }) {
  if (n === 0)
    return (
      <>
        <i className="a" />
        <i className="b" />
        <i className="a" />
      </>
    );
  if (n === 1)
    return (
      <>
        <i className="b w" />
        <i className="a w" />
        <i className="b w" />
      </>
    );
  if (n === 2)
    return (
      <>
        <i className="b h" />
        <code>go to hub</code>
        <i className="a h" />
      </>
    );
  if (n === 3)
    return (
      <>
        <code>repeat 4 times:</code>
        <code>&nbsp;&nbsp;go to ____</code>
      </>
    );
  return (
    <>
      <code>haul(a, b)</code>
      <code>while x &lt; 4:</code>
      <code>&nbsp;&nbsp;go to a</code>
    </>
  );
}

function Ladder({ step }: P) {
  return (
    <>
      <Head className="is-top" sub={step ? 'اللعبة بتلاحظ إنك جاهز، وإنت اللي بتقرر' : undefined}>
        {step ? 'تطلع لما تحب' : 'من كروت لكود كامل'}
      </Head>
      <ol className="pz-stairs">
        {LEVELS.map((l, i) => (
          <li
            key={l}
            className={step && i === 1 ? 'is-next' : ''}
            style={{ ...at(step ? 0 : 0.2 + i * 0.28), ['--n' as string]: i }}
          >
            <div className="pz-lv">
              <LevelArt n={i} />
            </div>
            <span>{l}</span>
          </li>
        ))}
      </ol>
      {step === 1 && (
        <div className="pz-offer" style={at(0.5)}>
          <Hub size={150} mood="celebrate" />
          <Card>
            <p>شكلك جاهز للبلوكات. تجرّب؟</p>
            <div className="pz-row">
              <span className="pz-btn is-go">يلا</span>
              <span className="pz-btn">بعدين</span>
            </div>
          </Card>
        </div>
      )}
    </>
  );
}

const CHAPTER_VIDEO: Record<number, { poster: string }> = {
  5: { poster: 'chapter-5.jpg' },
  8: { poster: 'chapter-8.jpg' },
};

function Chapters({ step }: P) {
  if (step === 0)
    return (
      <>
        <div className="pz-side is-slim">
          <Head sub="وكل محطة بتركز على حاجة">دي كانت محطة واحدة من 9</Head>
        </div>
        {CHAPTER_PINS.map((p, i) => (
          <Follow key={p.n} to={`p:${p.n}`} className="is-pin" delay={0.35 + i * 0.16}>
            <b>{p.n}</b>
            <span>
              {p.title}
              <code dir={/[؀-ۿ]/.test(p.concept) ? 'rtl' : 'ltr'}>{p.concept}</code>
            </span>
          </Follow>
        ))}
      </>
    );
  const p = CHAPTER_PINS[step - 1];
  return (
    <div className="pz-side is-wide" key={step}>
      <Head sub={p.extra}>{p.title}</Head>
      <code className="pz-concept-line" dir="ltr">
        {p.concept}
      </code>
      {step === 9 ? (
        <Code
          delay={0.4}
          source={'nadia.explore("far valley")\n\nwhen nadia returns:\n    say nadia.found'}
        />
      ) : (
        <VideoSlot id={`chapter-${step}`} poster={CHAPTER_VIDEO[step].poster} delay={0.4} />
      )}
    </div>
  );
}

function City({ step }: P) {
  const [off, setOff] = useState({ power: false, water: false });
  useEffect(() => {
    cuts.power = off.power;
    cuts.water = off.water;
  }, [off]);
  if (step === 0) {
    const farmOff = off.power || off.water;
    return (
      <>
        <Head className="is-top">كل حاجة مربوطة ببعض</Head>
        <Follow to="b:generator" className={`is-tag ${off.power ? 'is-off' : ''}`} delay={0.4}>
          المولد
        </Follow>
        <Follow to="b:water" className={`is-tag ${farmOff ? 'is-off' : ''}`} delay={0.7}>
          المية
        </Follow>
        <Follow to="b:farm" className={`is-tag ${farmOff ? 'is-off' : ''}`} delay={1}>
          {farmOff ? 'المزرعة وقفت' : 'المزرعة'}
        </Follow>
        <Follow to="b:shelter" className={`is-tag ${farmOff ? 'is-off' : ''}`} delay={1.3}>
          {farmOff ? 'مفيش أكل جديد' : 'السكان'}
        </Follow>
        <Follow to="b:hub" className="is-tag" delay={0.2}>
          المركز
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
              {k === 'power' ? 'الكهرباء' : 'المية'}
            </button>
          ))}
        </div>
      </>
    );
  }
  if (step === 1) return <People />;
  const solved = step === 3;
  return (
    <div className="pz-side">
      <Head sub={solved ? 'والزرع رجع لسرعته' : 'المزرعة بتبطأ بالليل'}>
        {solved ? 'نوّرت' : 'روث محتاجة مساعدة'}
      </Head>
      {!solved && (
        <Card delay={0.4} className="pz-ticket">
          <h2>طلب من روث</h2>
          <p>الدنيا ضلمة على المزرعة بالليل، والزرع بيبطأ.</p>
          <ul>
            <li>كشاف قريب من المزرعة</li>
            <li>كود يولّعه بالليل بس</li>
          </ul>
        </Card>
      )}
      {solved && (
        <>
          <Code source={IF_LAMP} line={2} delay={0.3} />
          <Card delay={0.8} className="pz-ba">
            <h2>سرعة المزرعة بالليل</h2>
            <div>
              <span>قبل</span>
              <i style={{ ['--v' as string]: 0.5 }} />
              <b dir="ltr">50%</b>
            </div>
            <div className="is-after">
              <span>بعد</span>
              <i style={{ ['--v' as string]: 1 }} />
              <b dir="ltr">100%</b>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

const ROLE: Record<string, string> = {
  Mara: 'مارا، بنّاءة',
  Teo: 'تيو، فني',
  Ruth: 'روث، مدرّسة سابقة',
  Nadia: 'ناديا، مستكشفة',
};

function People() {
  const names = stage.world?.settlers.map((s) => s.name).filter((n) => ROLE[n]) ?? [];
  return (
    <>
      <Head className="is-top" sub="الشمس بتدي كهربا، والبطارية بتكمّل بالليل">
        ناس عايشة، ونهار وليل
      </Head>
      {names.map((n, i) => (
        <Follow key={n} to={`s:${n}`} className="is-person" delay={0.4 + i * 0.3}>
          {ROLE[n]}
        </Follow>
      ))}
    </>
  );
}

const SKILLS = [
  { n: 'sequence', v: 1 },
  { n: 'loop', v: 0.9 },
  { n: 'variable', v: 0.7 },
  { n: 'if', v: 0.55 },
  { n: 'function', v: 0.2 },
];

function Journey({ step }: P) {
  const kid = step === 0;
  return (
    <div className="pz-side is-left is-wide" key={step}>
      <Head
        sub={
          kid
            ? 'الأب يعرف ابنه اتعلم إيه، وفين احتاج مساعدة'
            : 'مهاراتك، وأخطاؤك، واعتمدت على المساعدة قد إيه'
        }
      >
        {kid ? 'رحلة عمرو' : 'رحلتي'}
      </Head>
      <Card delay={0.3} className="pz-report">
        <h2>{kid ? 'اتعلم إيه' : 'مهاراتي'}</h2>
        <ul className="pz-skills" dir="ltr">
          {SKILLS.map((s, i) => (
            <li key={s.n} style={at(0.5 + i * 0.12)}>
              <code>{s.n}</code>
              <i style={{ ['--v' as string]: kid ? s.v * (i > 3 ? 0 : 1) : Math.min(1, s.v + 0.1) }} />
            </li>
          ))}
        </ul>
        {kid ? (
          <>
            <h2>من كوده</h2>
            <Code source={'repeat 4 times:\n    go to scrap pile'} />
            <p className="pz-ask">اسأله: لو العربية بتشيل 8، يكرر كام مرة؟</p>
          </>
        ) : (
          <div className="pz-help">
            <h2>حلّيت إزاي</h2>
            <div className="pz-split" dir="ltr">
              <i style={{ flex: 7 }}>7 لوحدي</i>
              <i style={{ flex: 3 }}>3 بتلميح</i>
            </div>
            <p>أكتر غلطة اتكررت: المسافة قبل السطر</p>
          </div>
        )}
        <small>بيانات مثال</small>
      </Card>
    </div>
  );
}

const TOOLS = [
  'get_player_code',
  'get_runtime_trace',
  'highlight_code_line',
  'get_code_diagnostics',
  'get_current_objective',
  'get_objective_hints',
  'get_world_summary',
  'get_player_progress',
  'get_library_entry',
  'open_library_page',
  'focus_camera',
  'point_at_hud',
];
const STATIONS = [
  'السؤال ومعاه حالة اللعبة',
  'إيه نوع السؤال؟',
  'السيرفر بيحدد الدرجة',
  'ومعاه 12 أداة',
  'الرد بيتراجع قبل ما يوصل',
];
const SCORE = [
  { t: 'حلّها لوحده', v: 35 },
  { t: 'استخدم مفهوم قديم', v: 25 },
  { t: 'صلّح غلطته بنفسه', v: 20 },
  { t: 'محاولات قليلة', v: 20 },
];

function Station({ step }: P) {
  return (
    <div className="pz-side is-wide">
      <div className="pz-rail" dir="rtl">
        {STATIONS.map((s, i) => (
          <i key={s} className={i < step ? 'is-done' : i === step ? 'is-on' : ''} />
        ))}
      </div>
      <Head key={step}>{STATIONS[step]}</Head>
      <div className="pz-q" dir="rtl">
        العربية وقفت ليه؟
      </div>
      {step === 0 && (
        <ul className="pz-ctx">
          {[
            ['المهمة', '16 مادة للمركز'],
            ['الكود', 'repeat 3 times'],
            ['الرحلة', '3 لفات، وبعدها وقفت'],
            ['المدينة', 'المركز 12 من 16'],
          ].map(([a, b], i) => (
            <li key={a} style={at(0.5 + i * 0.25)}>
              <b>{a}</b>
              <span dir="auto">{b}</span>
            </li>
          ))}
        </ul>
      )}
      {step === 1 && (
        <ul className="pz-lanes">
          {[
            ['Guide', 'أعمل إيه؟'],
            ['Tutor', 'عايز أفهم'],
            ['Debugger', 'عايز أصلّح'],
          ].map(([a, b], i) => (
            <li key={a} className={i === 2 ? 'is-on' : ''} style={at(0.4 + i * 0.2)}>
              <b dir="ltr">{a}</b>
              <span>{b}</span>
            </li>
          ))}
        </ul>
      )}
      {step === 2 && (
        <ol className="pz-rungs is-blue">
          {RUNGS.map((r, i) => (
            <li
              key={r}
              className={i === 0 ? 'is-on' : 'is-locked'}
              style={{ ...at(0.3 + i * 0.18), ['--n' as string]: i }}
            >
              <b>{i + 1}</b>
              {r}
            </li>
          ))}
        </ol>
      )}
      {step === 3 && (
        <ul className="pz-tools" dir="ltr">
          {TOOLS.map((t, i) => (
            <li
              key={t}
              className={i < 3 ? 'is-on' : ''}
              style={{ ...at(0.25 + i * 0.05), ['--n' as string]: i }}
            >
              {t}
            </li>
          ))}
        </ul>
      )}
      {step === 4 && (
        <div className="pz-guard">
          <Say delay={0.3} className="is-bad">
            غيّر السطر لـ <code dir="ltr">repeat 4 times</code>
          </Say>
          <p style={at(1.3)}>فيه الحل؟ يتكتب من جديد</p>
          <Say delay={2}>العربية عملت كام رحلة؟ والمركز محتاج كام؟</Say>
        </div>
      )}
    </div>
  );
}

function Inside({ step }: P) {
  if (step < 5) return <Station step={step} />;
  if (step === 5)
    return (
      <div className="pz-full">
        <Head sub="قواعد واضحة هي اللي بتقرر، مش الـAI">إزاي بيعرف مستواك؟</Head>
        <Card delay={0.3} className="pz-score">
          <h2>بعد كل مهمة</h2>
          <div className="pz-score-bar">
            {SCORE.map((s, i) => (
              <div key={s.t} style={{ ...at(0.6 + i * 0.5), flex: s.v, ['--n' as string]: i }}>
                <b>{s.v}</b>
                <span>{s.t}</span>
              </div>
            ))}
          </div>
          <div className="pz-rule" style={at(3)}>
            <p>
              <b dir="ltr">85+</b> مرتين ورا بعض
            </p>
            <svg viewBox="0 0 120 40">
              <path d="M112 20 H14 M30 6 L14 20 L30 34" />
            </svg>
            <p>عرض مستوى أعلى، واللاعب يقدر يأجله</p>
          </div>
        </Card>
      </div>
    );
  if (step === 6) return <Model />;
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

function Model() {
  const [after, setAfter] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setAfter(true), 2600);
    return () => window.clearTimeout(id);
  }, []);
  const good = after ? 102 : 48;
  return (
    <div className="pz-full">
      <Head sub="Qwen2.5 1.5B، اتدرب في ربع ساعة تقريبًا على RTX 2060">وبندرّب موديل بتاعنا</Head>
      <div className="pz-model">
        <div className="pz-dots" dir="rtl">
          {Array.from({ length: 150 }, (_, i) => (
            <i
              key={i}
              className={i < good ? (i < 48 ? 'is-on' : 'is-new') : ''}
              style={{ ['--i' as string]: Math.max(0, i - 48) }}
            />
          ))}
        </div>
        <div className="pz-model-side">
          <p className={`pz-big ${after ? 'is-after' : ''}`} dir="ltr">
            {good}
            <small>/150</small>
          </p>
          <p>{after ? 'رد سليم بعد التدريب' : 'رد سليم قبل التدريب'}</p>
          <ul>
            <li>1.6 ثانية على معالج عادي</li>
            <li>لسه تجربة: إنجليزي بس، ومش متركب في اللعبة</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

const NEXT = ['تجربة وقياس مع مدارس', 'نسخة للمدرس', 'موديلنا بالعربي جوه اللعبة'];

function Closing({ step }: P) {
  if (step === 0)
    return (
      <>
        <Head className="is-top">الخطوة الجاية</Head>
        {NEXT.map((n, i) => (
          <Follow key={n} to={`g:${i}`} className="is-ghost" delay={0.7 + i * 0.4}>
            {n}
          </Follow>
        ))}
      </>
    );
  if (step === 1)
    return (
      <>
        <svg className="pz-chalk" viewBox="0 0 1920 1080">
          <g transform="translate(330 330) scale(.8)">
            <Kid at={0.2} jacket jacketAt={0.6} />
          </g>
          <g transform="translate(760 250) scale(.66)">
            <Bag at={0.7} />
          </g>
          <g transform="translate(1190 290) scale(.6)">
            <Wallet at={1.2} />
          </g>
          <g transform="translate(1600 340) scale(.46)">
            <Phone at={1.7} messages />
          </g>
          <Pen
            at={2.4}
            len={1.4}
            w={4}
            d="M430 250 C520 190 580 190 640 236 M900 240 C960 190 1000 190 1040 240 M1350 260 C1410 200 1450 200 1500 240"
          />
        </svg>
        <Head className="is-bottom">كان بيعمل كل ده من أول ما صحي</Head>
      </>
    );
  return (
    <div className="pz-thanks">
      <h1>شكرًا</h1>
      <p dir="ltr">404 Salary Not Found</p>
    </div>
  );
}

const BACKUP: Array<{ t: string; rows: Array<[string, string]> }> = [
  {
    t: 'إيه اللي بيمنع HUB يدي الحل؟',
    rows: [
      ['درجة المساعدة', 'السيرفر بيحددها، والموديل مايقدرش يغيرها'],
      ['فلتر الكود', 'أي كود شبه الحل بيتشال'],
      ['مراجعة الرد', 'في دروس الكود، الرد بيتراجع قبل ما يوصل'],
    ],
  },
  {
    t: 'نتايج الموديل كاملة',
    rows: [
      ['على 150 سؤال جديد', 'من 48 لـ102 رد سليم (32% لـ68%)'],
      ['من غير 27 سؤال قريبين في الصياغة', '63%'],
      ['البيانات', '600 للتدريب و100 للـvalidation'],
      ['العيوب', 'إنجليزي بس، وشرح المفاهيم ماتحسنش'],
    ],
  },
  {
    t: 'لو كبرنا؟',
    rows: [
      ['اللعبة', 'بتشتغل على جهاز المستخدم'],
      ['HUB', 'حوالي 1.7 دولار لكل 1000 سؤال في قياسنا'],
      ['خصوصية', 'بنحفظ ملخص تعلّم، مش نص المحادثات'],
      ['من غير نت', 'اللعب والتصحيح والدروس شغالين'],
    ],
  },
];

function Backup({ step }: P) {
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

/** Scenes that keep their state while the presenter steps through them. */
export function Scene({ scene, step }: { scene: SceneId; step: number }) {
  switch (scene) {
    case 'entrance':
      return <Entrance />;
    case 'idea':
      return <Idea key={step} step={step} />;
    case 'cart':
      return <CartScene step={step} />;
    case 'ways':
      return <Ways step={step} />;
    case 'evolve':
      return <Evolve step={step} />;
    case 'same':
      return <Same step={step} />;
    case 'hub':
      return <HubScene key={step} step={step} />;
    case 'ladder':
      return <Ladder step={step} />;
    case 'chapters':
      return <Chapters key={step} step={step} />;
    case 'city':
      return <City key={step} step={step} />;
    case 'journey':
      return <Journey step={step} />;
    case 'inside':
      return <Inside step={step} />;
    case 'closing':
      return <Closing key={step} step={step} />;
    case 'backup':
      return <Backup key={step} step={step} />;
    default:
      return null;
  }
}
