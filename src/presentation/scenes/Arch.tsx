import { useState, type ReactNode } from 'react';
import { BEATS } from '../beats';
import { ARCH, type ArchId } from '../content';
import { goTo } from '../control';
import { Icon } from './Inside';
import { at, Head } from './kit';

/** The slides of this section are next to each other: the map first, then one for each part. */
const open = (step: number) => goTo(BEATS.findIndex((b) => b.scene === 'arch' && b.step === step));

const Arrow = () => (
  <svg className="pz-sys-arrow" viewBox="0 0 120 40" aria-hidden="true">
    <path d="M112 20 H14 M30 6 L14 20 L30 34" />
  </svg>
);

/** One part on the map. The parts light up one after the other, in the order a question goes through them. */
function Part({ id, className = '' }: { id: ArchId; className?: string }) {
  const i = ARCH.findIndex((p) => p.id === id);
  const p = ARCH[i];
  return (
    <button
      type="button"
      className={`pz-sys-part ${className}`}
      style={{ ...at(0.3 + i * 0.22), ['--n' as string]: i }}
      onClick={() => open(i + 1)}
    >
      <Icon name={p.icon} />
      <b>{p.name}</b>
      <span>{p.line}</span>
    </button>
  );
}

function Overview() {
  return (
    <div className="pz-sys" dir="rtl">
      <Head className="is-top" sub="دوس على أي جزء يفتح">
        الـAI System من جوه
      </Head>
      <div className="pz-sys-map">
        <Part id="client" className="is-device" />
        <div className="pz-sys-link" style={at(0.6)}>
          <code>WebSocket</code>
          <i className="pz-wire" />
        </div>
        <section className="pz-sys-hub" style={at(0.4)}>
          <h2>
            HUB <code>Cloudflare Worker · FastAPI</code>
          </h2>
          <div>
            <Part id="router" />
            <Arrow />
            <Part id="agent" />
            <Arrow />
            <Part id="guard" />
          </div>
          <Part id="memory" className="is-wide" />
        </section>
        <div className="pz-sys-link" style={at(1.4)}>
          <code>HTTPS</code>
          <i className="pz-wire" />
        </div>
        <Part id="models" />
      </div>
    </div>
  );
}

function Picks<T extends string>({
  ask,
  all,
  value,
  onPick,
}: {
  ask: string;
  all: Array<[T, string]>;
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <div className="pz-sys-picks">
      <span>{ask}</span>
      {all.map(([id, label]) => (
        <button key={id} type="button" className={id === value ? 'is-on' : ''} onClick={() => onPick(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

const CONTEXT = `{
  "objective": "…",
  "progress": [4, 10],
  "in_code_lesson": true,
  "diagnostics": [],
  "hints": ["…"],
  "player": {
    "day": 3,
    "night": false,
    "action": "…"
  }
}`;

const WIRE: Array<{ to: 'hub' | 'game'; type: string; text: string }> = [
  { to: 'hub', type: 'user_message', text: 'السؤال + TurnContext' },
  { to: 'game', type: 'tool_request', text: 'هات كود اللاعب' },
  { to: 'hub', type: 'tool_result', text: 'اللعبة نفّذت ورجّعت النتيجة' },
  { to: 'game', type: 'assistant_delta', text: 'نص الرد' },
  { to: 'game', type: 'assistant_done', text: 'خلص، ومعاه درجة المساعدة' },
];

function Client() {
  return (
    <div className="pz-sys-client">
      <div className="pz-sys-wire">
        <header>
          <b>اللعبة</b>
          <b>HUB</b>
        </header>
        <ol>
          {WIRE.map((m, i) => (
            <li key={m.type} className={`to-${m.to}`} style={at(0.5 + i * 0.55)}>
              <code>{m.type}</code>
              <Arrow />
              <span>{m.text}</span>
            </li>
          ))}
        </ol>
      </div>
      <figure>
        <figcaption>
          مثال لـ<code>TurnContext</code>
        </figcaption>
        <pre dir="ltr">{CONTEXT}</pre>
      </figure>
    </div>
  );
}

type Ask = 'rule' | 'meaning' | 'unsure';
const ASKS: Array<[Ask, string]> = [
  ['rule', 'زرار «أعمل إيه؟»'],
  ['meaning', '«يعني إيه loop؟»'],
  ['unsure', '«هممم»'],
];
const LAYERS: Array<{ id: Ask; t: string; text: string; out: string }> = [
  { id: 'rule', t: 'Rules', text: 'زرار معروف؟ أو خطأ ظاهر في الكود؟', out: 'اتحدد من غير موديل' },
  { id: 'meaning', t: 'Embeddings', text: 'أقرب معنى من 37 مثال', out: 'أقرب لأمثلة الـTutor' },
  { id: 'unsure', t: 'Fallback', text: 'مفيش نوع واضح', out: 'في درس كود: الـDebugger' },
];
const AGENTS: Array<{ t: string; from: Ask; model: string; tools: string }> = [
  { t: 'Guide', from: 'rule', model: 'flash-lite', tools: '8 أدوات' },
  { t: 'Tutor', from: 'meaning', model: 'flash-lite', tools: '8 أدوات' },
  { t: 'Debugger', from: 'unsure', model: '3.8-flash', tools: '12 أداة' },
];

/** Three questions, one for each layer of ai-server/app/agent/router.py. */
function Router() {
  const [ask, setAsk] = useState<Ask>('meaning');
  const hit = LAYERS.findIndex((l) => l.id === ask);
  return (
    <>
      <Picks ask="جرّب سؤال:" all={ASKS} value={ask} onPick={setAsk} />
      <ol className="pz-sys-layers" key={ask}>
        {LAYERS.map((l, i) => (
          <li
            key={l.id}
            className={i < hit ? 'is-past' : i === hit ? 'is-hit' : 'is-off'}
            style={at(0.15 + Math.min(i, hit) * 0.45)}
          >
            <b>{i + 1}</b>
            <code>{l.t}</code>
            <span>{l.text}</span>
            <em>{i < hit ? 'مش هنا، كمّل' : i === hit ? l.out : ''}</em>
          </li>
        ))}
      </ol>
      <ul className="pz-sys-agents">
        {AGENTS.map((a) => (
          <li key={a.t} className={a.from === ask ? 'is-on' : ''}>
            <b>{a.t}</b>
            <code>{a.model}</code>
            <span>{a.tools}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

type Rung = '1' | '2' | '3' | '4';
const RUNG: Array<[Rung, string]> = [
  ['1', '1 المطلوب'],
  ['2', '2 الفكرة'],
  ['3', '3 أمر واحد'],
  ['4', '4 مكانه'],
];
const ALLOWED: Record<Rung, string> = {
  '1': 'يوضّح المهمة عايزة إيه. ممنوع يسمّي أي أمر',
  '2': 'يشرح الفكرة بتشبيه. ممنوع يقول تستخدم إيه',
  '3': 'يسمّي أمر واحد بس. ممنوع يقول مكانه',
  '4': 'يقول الأمر ده يتحط فين. ممنوع البرنامج كله',
};

/** The graph of ai-server/app/agent/loop.py, with one question going around it. */
function Graph() {
  return (
    <svg
      className="pz-sys-graph"
      viewBox="0 0 1384 460"
      role="img"
      aria-label="START, agent, tools, guard, END"
    >
      <defs>
        <marker
          id="pz-tip"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto"
        >
          <path d="M0 0 L10 5 L0 10 Z" />
        </marker>
      </defs>
      <g className="is-edges">
        <path d="M1216 150 H1086" />
        <path d="M780 150 H596" />
        <path d="M290 150 H178" />
        <path d="M970 212 V318" />
        <path d="M894 322 V216" />
        <path className="is-back" d="M442 88 C442 14 932 14 932 84" />
      </g>
      <g className="is-nodes">
        <rect x="1220" y="112" width="156" height="76" rx="38" />
        <rect className="is-main" x="784" y="90" width="296" height="120" rx="22" />
        <rect x="784" y="324" width="296" height="120" rx="22" />
        <rect x="294" y="90" width="296" height="120" rx="22" />
        <rect x="8" y="112" width="164" height="76" rx="38" />
      </g>
      <circle r="15">
        <animateMotion
          dur="9s"
          repeatCount="indefinite"
          path="M1298 210 H932 L970 212 V322 H894 V212 L932 210 H442 V88 C442 14 932 14 932 88 V210 H90"
        />
      </circle>
      <g className="is-names">
        <text x="1298" y="162">
          START
        </text>
        <text x="932" y="143">
          agent
        </text>
        <text x="932" y="377">
          tools
        </text>
        <text x="442" y="143">
          guard
        </text>
        <text x="90" y="162">
          END
        </text>
      </g>
      <g className="is-says">
        <text x="932" y="188">
          الموديل بيكتب
        </text>
        <text x="932" y="422">
          اللعبة بتنفّذ
        </text>
        <text x="442" y="188">
          بيراجع
        </text>
        <text x="687" y="70">
          اترفض؟ اكتب تاني
        </text>
        <text x="1110" y="278">
          محتاج معلومة
        </text>
        <text x="800" y="278">
          النتيجة
        </text>
      </g>
    </svg>
  );
}

function Agent() {
  const [rung, setRung] = useState<Rung>('1');
  return (
    <>
      <Picks ask="سلّم المساعدة:" all={RUNG} value={rung} onPick={setRung} />
      <p className="pz-sys-rule" key={rung}>
        {ALLOWED[rung]}
      </p>
      <Graph />
    </>
  );
}

type Draft = 'good' | 'long' | 'leak';
const DRAFTS: Array<[Draft, string]> = [
  ['long', '5 سطور كود'],
  ['leak', 'الحل بالكلام'],
  ['good', 'تلميح واحد'],
];
/** `stop` is the gate that sends the draft back; 2 is the player. */
const VERDICT: Record<Draft, { stop: number; code?: string; then: string }> = {
  long: { stop: 0, then: 'يتكتب تاني، لحد مرتين. وبعدها الكود الطويل بيتشال من الرد' },
  leak: {
    stop: 1,
    code: '{ "ok": false, "reason": "…" }',
    then: 'السبب يرجع للـagent ويكتب مرة كمان. اترفض تاني؟ رد آمن جاهز',
  },
  good: { stop: 2, code: '{ "ok": true }', then: 'الرد يوصل، والسطر ينوّر والكاميرا تتحرك' },
};
const GATES = [
  { t: 'Code Guard', kind: 'فلتر ثابت', checks: ['عدد سطور الكود', 'أوامر متقسّمة على قايمة'] },
  {
    t: 'Reply Guard',
    kind: 'موديل تاني',
    checks: ['فيه الحل؟', 'أعلى من درجة المساعدة؟', 'صعب على سنه؟', 'اخترع زرار أو أمر؟'],
  },
];

function Guard() {
  const [draft, setDraft] = useState<Draft>('long');
  const v = VERDICT[draft];
  const sent = v.stop === 2;
  return (
    <>
      <Picks ask="المسودة فيها:" all={DRAFTS} value={draft} onPick={setDraft} />
      <div className="pz-sys-gates" key={draft}>
        {GATES.map((g, i) => (
          <div
            key={g.t}
            className={i < v.stop ? 'is-ok' : i === v.stop ? 'is-bad' : 'is-off'}
            style={at(0.2 + i * 0.6)}
          >
            <h2>{g.t}</h2>
            <small>{g.kind}</small>
            <ul>
              {g.checks.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <b>{i < v.stop ? 'عدّى' : i === v.stop ? 'اترفض' : 'ماوصلوش'}</b>
          </div>
        ))}
        <div className={sent ? 'is-ok' : 'is-off'} style={at(1.4)}>
          <h2>اللاعب</h2>
          <b>{sent ? 'وصله الرد' : 'ماشافش المسودة'}</b>
        </div>
      </div>
      <p className={`pz-sys-rule ${sent ? 'is-ok' : ''}`} key={`${draft}-rule`}>
        {v.code && <code>{v.code}</code>}
        {v.then}
      </p>
    </>
  );
}

const ROW = `{
  "understood_concepts":
    ["repeat"],
  "recurring_mistakes":
    ["if"],
  "chapters": ["1", "2"],
  "notes": "…"
}`;

function Memory() {
  return (
    <div className="pz-sys-memory">
      <section style={at(0.3)}>
        <h2>المحادثة</h2>
        <small>في الرام بس</small>
        <div className="pz-talk" aria-hidden="true">
          {[62, 88, 48, 80].map((w, i) => (
            <i key={i} style={{ width: `${w}%` }} />
          ))}
        </div>
      </section>
      <Arrow />
      <section style={at(0.9)}>
        <h2>Summarizer</h2>
        <small>موديل صغير، في الخلفية</small>
        <p>
          آخر <b>4000</b> حرف + الملخص القديم = ملخص جديد
        </p>
      </section>
      <Arrow />
      <section className="is-row" style={at(1.5)}>
        <h2>
          <code>learner_memory</code>
        </h2>
        <small>صف في Cloudflare D1 (مثال)</small>
        <pre dir="ltr">{ROW}</pre>
      </section>
      <p className="pz-sys-rule" style={at(2.2)}>
        <b>المرة الجاية:</b>
        الملخص يرجع بالـ<code>player_id</code> ويدخل الـsystem prompt من أول رسالة
      </p>
    </div>
  );
}

const ROLES: Array<[string, string]> = [
  ['Debugger', 'gemini-3.8-flash'],
  ['Guide و Tutor', 'gemini-3.5-flash-lite'],
  ['Guard والتلخيص', 'gemini-3.5-flash-lite'],
  ['Router', 'bge-m3'],
  ['الصوت', 'Gemini Live'],
];
const CHAIN: Array<[string, string]> = [
  ['gemini-3.8-flash', 'Google'],
  ['gemini-3.5-flash-lite', 'Google'],
  ['gpt-oss-120b', 'Groq'],
  ['qwen3.8-27b', 'Groq'],
];

/** Press a model to take it down: the next one in the chain of ai-server/wrangler.jsonc answers. */
function Models() {
  const [down, setDown] = useState<number[]>([]);
  const live = CHAIN.findIndex((_, i) => !down.includes(i));
  const flip = (i: number) => setDown((d) => (d.includes(i) ? d.filter((x) => x !== i) : [...d, i]));
  return (
    <div className="pz-sys-models">
      <section>
        <h2>كل شغلانة وموديلها</h2>
        <dl>
          {ROLES.map(([who, model], i) => (
            <div key={who} style={at(0.3 + i * 0.2)}>
              <dt>{who}</dt>
              <dd>
                <code>{model}</code>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h2>دوس على موديل يقع</h2>
        <ol>
          {CHAIN.map(([model, host], i) => (
            <li key={model} style={at(0.5 + i * 0.25)}>
              <button
                type="button"
                className={down.includes(i) ? 'is-down' : i === live ? 'is-live' : ''}
                onClick={() => flip(i)}
              >
                <code>{model}</code>
                <small>{host}</small>
                <b>{down.includes(i) ? 'وقع' : i === live ? 'بيرد دلوقتي' : 'احتياطي'}</b>
              </button>
            </li>
          ))}
        </ol>
      </section>
      <p className="pz-sys-rule">
        {live < 0
          ? 'كلهم وقعوا؟ رسالة «جرّب تاني»، واللعبة شغالة عادي'
          : 'الموديل اللي بيقع بيستريح شوية، وبعدين يرجع مكانه لوحده'}
      </p>
    </div>
  );
}

const BODY: Record<ArchId, () => ReactNode> = {
  client: Client,
  router: Router,
  agent: Agent,
  guard: Guard,
  memory: Memory,
  models: Models,
};

/** The architecture: a map of the whole system, then each part like a chapter's screen, its points on the left. */
export function Arch({ step }: { step: number }) {
  if (step === 0) return <Overview />;
  const p = ARCH[step - 1];
  const Body = BODY[p.id];
  return (
    <div className="pz-sys" dir="rtl">
      <nav className="pz-sys-tabs">
        <button type="button" className="is-home" onClick={() => open(0)}>
          الخريطة
        </button>
        {ARCH.map((a, i) => (
          <button
            key={a.id}
            type="button"
            className={i === step - 1 ? 'is-on' : ''}
            onClick={() => open(i + 1)}
          >
            {a.name}
          </button>
        ))}
      </nav>
      <div className="pz-sys-box">
        <Body />
      </div>
      <aside className="pz-sys-side">
        <h1>{p.title}</h1>
        <p>{p.sub}</p>
        <dl>
          {p.points.map(([label, text], i) => (
            <div key={label} style={at(0.5 + i * 0.25)}>
              <dt>{label}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
