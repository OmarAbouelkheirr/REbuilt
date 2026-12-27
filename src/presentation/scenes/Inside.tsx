import type { ReactNode } from 'react';
import { CLIPS } from '../clips';
import { SHORT } from '../short';
import { at, Card, Head, Hub } from './kit';
import { Proof } from './Proof';

export const RUNGS = ['يوضّح المطلوب', 'يشرح الفكرة', 'يقولك تستخدم إيه', 'يقول مكانه'];

const ICON = {
  ask: 'M20 4 a8 8 0 0 1 8 8 v8 a8 8 0 0 1 -16 0 v-8 a8 8 0 0 1 8 -8 M6 19 a14 14 0 0 0 28 0 M20 33 v5',
  eye: 'M3 20 C10 8 30 8 37 20 C30 32 10 32 3 20 M20 14 a6 6 0 1 0 0.1 0',
  fork: 'M20 38 V24 M20 24 L7 11 M20 24 V4 M20 24 L33 11 M7 20 V11 H16 M24 11 H33 V20',
  lock: 'M8 18 H32 V36 H8 Z M13 18 V12 a7 7 0 0 1 14 0 V18 M20 25 v5',
  tools: 'M6 34 L22 18 M20 10 a9 9 0 0 1 13 -5 l-6 6 3 4 6 -5 a9 9 0 0 1 -12 11',
  check: 'M20 3 L35 9 V20 C35 30 28 35 20 38 C12 35 5 30 5 20 V9 Z M13 20 L18 26 L28 14',
  memory: 'M8 4 H32 V36 L20 28 L8 36 Z',
  screen: 'M4 7 H36 V28 H4 Z M20 28 V35 M12 35 H28',
  chip: 'M10 10 H30 V30 H10 Z M16 4 V10 M24 4 V10 M16 30 V36 M24 30 V36 M4 16 H10 M4 24 H10 M30 16 H36 M30 24 H36',
} as const;

const NODES: Array<{ icon: keyof typeof ICON; t: string }> = [
  { icon: 'ask', t: 'السؤال' },
  { icon: 'eye', t: 'حالة اللعبة' },
  { icon: 'fork', t: 'نوع السؤال' },
  { icon: 'lock', t: 'درجة المساعدة' },
  { icon: 'tools', t: 'agent وأدواته' },
  { icon: 'check', t: 'المراجعة' },
  { icon: 'memory', t: 'الذاكرة' },
];

export function Icon({ name }: { name: keyof typeof ICON }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <path d={ICON[name]} />
    </svg>
  );
}

/** One drawing for the whole section: each slide adds its station, and the ones before stay softly lit. */
function Path({ step }: { step: number }) {
  return (
    <ol className="pz-path" dir="rtl">
      {(SHORT ? NODES.slice(0, -1) : NODES).map((n, i) => (
        <li key={n.t} className={i < step ? 'is-done' : i === step ? 'is-now' : ''}>
          <span>
            <Icon name={n.icon} />
          </span>
          <b>{n.t}</b>
        </li>
      ))}
    </ol>
  );
}

function Wave({ who }: { who: 'me' | 'hub' }) {
  return (
    <div className={`pz-wave from-${who}`} aria-hidden="true">
      {Array.from({ length: 13 }, (_, i) => (
        <i
          key={i}
          style={{ ['--h' as string]: 0.35 + Math.abs(Math.sin(i * 1.9)) * 0.65, ['--i' as string]: i }}
        />
      ))}
    </div>
  );
}

const TOOLS = [
  'open_library_page',
  'focus_camera',
  'highlight_code_line',
  'get_player_code',
  'get_runtime_trace',
  'get_code_diagnostics',
  'get_current_objective',
  'get_objective_hints',
  'get_world_summary',
  'get_player_progress',
  'get_library_entry',
  'point_at_hud',
];

const Question = () => <div className="pz-q">العربية وقفت ليه؟</div>;

/** What happens at each station, under the path. */
const DETAIL: Array<{ t: string; s?: string; body: ReactNode }> = [
  {
    t: 'بيسمعك',
    s: 'Live Voice Chat: ولو قاطعته، بيسكت ويسمعك',
    body: (
      <div className="pz-voice">
        <div>
          <Wave who="me" />
          <p>عمرو</p>
        </div>
        <div>
          <Hub size={190} />
          <Wave who="hub" />
          <p>HUB</p>
        </div>
      </div>
    ),
  },
  {
    t: 'شايف كل حاجة',
    s: 'السؤال مش بيوصل لوحده',
    body: (
      <div className="pz-carry">
        <Question />
        <ul className="pz-ctx">
          {[
            ['المهمة', 'مواد للمركز'],
            ['الكود', 'drop all'],
            ['الرحلة', 'وقفت عند التنزيل'],
            ['المدينة', 'المركز مليان'],
          ].map(([a, b], i) => (
            <li key={a} style={at(0.7 + i * 0.45)}>
              <b>{a}</b>
              <span dir="auto">{b}</span>
            </li>
          ))}
        </ul>
      </div>
    ),
  },
  {
    t: 'فاهم إنت عايز إيه',
    s: 'Semantic Router بيودّي السؤال للـagent المناسب',
    body: (
      <div className="pz-carry">
        <Question />
        <div className="pz-router" style={at(0.4)}>
          <b dir="ltr">Semantic Router</b>
          <span dir="ltr">
            embedding <i>→</i> [0.12, −0.83, 0.47, …]
          </span>
        </div>
        <ul className="pz-lanes">
          {[
            ['Guide', 'عايز يعرف يعمل إيه'],
            ['Tutor', 'عايز يفهم'],
            ['Debugger', 'عايز يصلّح غلطة'],
          ].map(([a, b], i) => (
            <li key={a} className={i === 2 ? 'is-on' : ''} style={at(1.2 + i * 0.35)}>
              <b dir="ltr">{a}</b>
              <span>{b}</span>
            </li>
          ))}
        </ul>
      </div>
    ),
  },
  {
    t: 'عارف يساعد قد إيه',
    s: 'السيرفر هو اللي بيقرر، مش الموديل',
    body: (
      <ol className="pz-rungs is-blue">
        {RUNGS.map((r, i) => (
          <li
            key={r}
            className={i === 0 ? 'is-on' : 'is-locked'}
            style={{ ...at(0.3 + i * 0.25), ['--n' as string]: i }}
          >
            <b>{i + 1}</b>
            {r}
            {i > 0 && <Icon name="lock" />}
          </li>
        ))}
      </ol>
    ),
  },
  {
    t: 'بيوريك، مش بس بيقولك',
    s: 'agent مبني بـLangGraph، ومعاه 12 أداة',
    body: (
      <div className="pz-carry is-tools">
        <ul className="pz-does">
          {['ينوّرلك السطر', 'يلفّ الكاميرا للمبنى', 'يفتحلك صفحة الشرح'].map((t, i) => (
            <li key={t} style={at(1 + i * 0.7)}>
              {t}
            </li>
          ))}
        </ul>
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
      </div>
    ),
  },
  {
    t: 'بيراجع نفسه',
    s: 'طبقة الـGuard: الرد بيعدّي على حارسين',
    body: (
      <div className="pz-gates">
        <div className="pz-gate" style={at(0.4)}>
          <small dir="ltr">Code Guard</small>
          <h2>فلتر ثابت</h2>
          <p>مفيش أكتر من سطرين كود</p>
        </div>
        <div className="pz-gate" style={at(0.8)}>
          <small dir="ltr">Reply Guard</small>
          <h2>موديل تاني</h2>
          <p>فيه الحل؟ صعب على سنه؟ اخترع حاجة؟</p>
        </div>
        <span className="pz-reply is-bad">رد فيه الحل</span>
        <span className="pz-reply is-ok">رد جديد</span>
        <p className="pz-again">يتكتب من جديد</p>
      </div>
    ),
  },
  {
    t: 'بيفتكرك',
    s: 'بيحفظ ملخص. المحادثة نفسها مابتتحفظش',
    body: (
      <div className="pz-memory">
        <div className="pz-talk" aria-hidden="true">
          {[62, 88, 48, 80, 56].map((w, i) => (
            <i key={i} style={{ width: `${w}%` }} />
          ))}
        </div>
        <svg viewBox="0 0 120 40" aria-hidden="true">
          <path d="M112 20 H14 M30 6 L14 20 L30 34" />
        </svg>
        <ul>
          <li style={at(2)}>
            <b>فهم</b> التكرار
          </li>
          <li style={at(2.4)}>
            <b>بيتلخبط في</b> الشرط
          </li>
        </ul>
      </div>
    ),
  },
];

const SCORE = [
  { t: 'نوع المساعدة', v: 35 },
  { t: 'استخدم مفهوم قديم', v: 25 },
  { t: 'صلّح غلطته بنفسه', v: 20 },
  { t: 'محاولات قليلة', v: 20 },
];

function Score() {
  return (
    <div className="pz-full">
      <Head sub="قواعد واضحة، مش AI بيخمّن">إزاي بيعرف مستواك؟</Head>
      <Card delay={0.3} className="pz-score">
        <h2>بعد كل مهمة: درجة من 100</h2>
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
            <b dir="ltr">85+</b> في مهمتين ورا بعض
          </p>
          <svg viewBox="0 0 120 40">
            <path d="M112 20 H14 M30 6 L14 20 L30 34" />
          </svg>
          <p>المستوى بيترقّى لوحده، واللي قبله يفضل مفتوح</p>
        </div>
      </Card>
    </div>
  );
}

/** Why a model of our own: the easy questions stay on the player's machine. */
function Split() {
  return (
    <div className="pz-full">
      <Head sub="أغلب الأسئلة سهلة وبتتكرر. ليه تروح كلها للسحابة؟">موديل صغير بتاعنا</Head>
      <div className="pz-rounds is-split">
        <Card delay={0.4} className="is-on">
          <small>سؤال سهل بيتكرر</small>
          <h2>موديلنا، على الجهاز</h2>
          <p>«أعمل إيه دلوقتي؟» «المبنى ده بكام؟»</p>
          <ul className="pz-facts">
            {['1 جيجا', 'من غير نت', 'من غير كارت شاشة'].map((t, i) => (
              <li key={t} style={at(1 + i * 0.3)}>
                {t}
              </li>
            ))}
          </ul>
        </Card>
        <Card delay={2.2}>
          <small>سؤال محتاج تفكير</small>
          <h2>HUB في السحابة</h2>
          <p>«الكود بتاعي غلط ليه؟» «يعني إيه loop؟»</p>
        </Card>
      </div>
    </div>
  );
}

/** Two rounds of training, and what they changed on questions it never saw. */
function Training() {
  return (
    <div className="pz-full is-results">
      <Head sub="اتدرّب مرتين">اتعلّم إزاي؟</Head>
      <div className="pz-rounds is-small">
        <Card delay={0.4}>
          <h2>التدريب الأول: الأسلوب</h2>
          <p>بيتكلم زي HUB، بس مش عارف</p>
        </Card>
        <svg viewBox="0 0 120 40" style={at(1.2)}>
          <path d="M112 20 H14 M30 6 L14 20 L30 34" />
        </svg>
        <Card delay={1.5} className="is-on">
          <h2>التدريب التاني: المعلومات</h2>
          <p>معلومات المهمة بتوصله مع السؤال</p>
        </Card>
      </div>
      <div className="pz-versus is-percent">
        {[
          { n: 32, t: 'قبل التدريب', d: 2.6 },
          { n: 68, t: 'بعد التدريب', d: 4 },
        ].map((m, k) => (
          <div key={m.t} className={k ? 'is-after' : ''} style={at(m.d)}>
            <p dir="ltr">
              {m.n}
              <small>%</small>
            </p>
            <div className="pz-dots">
              {Array.from({ length: 100 }, (_, i) => (
                <i key={i} className={i < m.n ? 'is-on' : ''} style={at(m.d + 0.3 + i * 0.015)} />
              ))}
            </div>
            <h2>{m.t}</h2>
          </div>
        ))}
      </div>
      <p className="pz-under" style={at(5.6)}>
        ردود كويسة، على 150 سؤال جديد عمره ما شافهم
      </p>
    </div>
  );
}

const VERSUS = [
  { t: 'إجابات صح', ours: '87%', cloud: '62%' },
  { t: 'لما مايعرفش، بيقول «معرفش»', ours: '92%', cloud: '33%', key: true },
  { t: 'سرعة الرد', ours: '1.6s', cloud: '2.6s' },
  { t: 'التكلفة لكل 1000 سؤال', ours: '$0', cloud: '$1.70' },
];

/** The same 120 questions, sent to our model and to the real HUB. */
function Versus() {
  return (
    <div className="pz-full is-results">
      <Head sub="نفس الـ120 سؤال، على موديلنا وعلى HUB الحقيقي">قصاد Gemini</Head>
      <div className="pz-vs">
        {VERSUS.map((c, i) => (
          <Card key={c.t} delay={0.4 + i * 0.5} className={c.key ? 'is-on' : ''}>
            <h2>{c.t}</h2>
            <p className="is-ours">
              <b dir="ltr">{c.ours}</b>
              <span>موديلنا</span>
            </p>
            <p>
              <b dir="ltr">{c.cloud}</b>
              <span>السحابة</span>
            </p>
          </Card>
        ))}
      </div>
      <p className="pz-under" style={at(3.4)}>
        Gemini لسه بيكسب في شرح المفاهيم. ودي خطوتنا الجاية
      </p>
    </div>
  );
}

const PLAN = [
  'نعلّمه المفاهيم بتشبيهات راجعناها بإيدينا',
  'نختبره على مهمات عمره ما شافها',
  'لما يكسب السحابة، يبقى هو HUB: على الجهاز، والسحابة احتياطي',
];

/** Where both tracks go next, shown at the close: our model takes over HUB, and the game grows bigger concepts. */
export function Plan() {
  return (
    <div className="pz-full is-results">
      <Head sub="اللي بنشتغل عليه دلوقتي">واللي جاي أكبر</Head>
      <div className="pz-plan">
        <Card delay={0.4} className="is-on">
          <h2>موديلنا يحل محل السحابة</h2>
          <ol>
            {PLAN.map((t, i) => (
              <li key={t} style={at(1 + i * 0.6)}>
                <b>{i + 1}</b>
                {t}
              </li>
            ))}
          </ol>
          <p className="pz-goal" style={at(3)}>
            شرح المفاهيم: <b dir="ltr">47%</b> ← هدفنا <b dir="ltr">70%+</b>
          </p>
        </Card>
        <Card delay={3.6}>
          <h2>مفاهيم أكبر في اللعبة</h2>
          <ul>
            <li style={at(4.2)}>
              <code>system design</code>
              <span>المركز مابقاش ملاحق، فالشغل يتوزّع</span>
            </li>
            <li style={at(4.8)}>
              <code>design patterns</code>
              <span>الكهربا قطعت، والكل عرف لوحده</span>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

export function Inside({ step, visit }: { step: number; visit: number }) {
  const key = `${step}-${visit}`;
  if (step === 7) return <Score key={key} />;
  if (step === 8) return <Split key={key} />;
  if (step === 9) return <Training key={key} />;
  if (step === 10) return <Versus key={key} />;
  if (step > 10) return <Proof key={key} step={step - 11} />;
  // Two stations have a recording: the frame shows it, and the drawing stays out of its way.
  if ((step === 0 && !CLIPS['hub-voice'].missing) || (step === 4 && !CLIPS['hub-shows'].missing)) return null;
  const d = DETAIL[step];
  return (
    <div className="pz-board">
      <Path step={step} />
      <div className="pz-station" key={key}>
        <Head sub={d.s}>{d.t}</Head>
        <div className="pz-detail">{d.body}</div>
      </div>
    </div>
  );
}
