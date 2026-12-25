/** The playground: REBOOT Script, read and run by the game's own parser and interpreter, on one small shared city. */
import {
  analyzeProgram,
  ScriptRuntime,
  toArabic,
  toEnglish,
  translatePlaceToArabic,
  type ActionRequest,
  type Diagnostic,
  type Program,
  type ScriptHost,
} from '../script';
import { CART_STOPS } from './stops';
import type { World } from './world';

const SITE_NEED = 8;
const CARRY = 4;
const HUB_START = 8;
/** Seconds between two batches, and between two looks at a building's rule. */
const BATCH = 3;
const LOOK = 0.6;
const PLACES = Object.keys(CART_STOPS);

type Unit = 'cart' | 'water' | 'farm' | 'workshop';
type Building = Exclude<Unit, 'cart'>;
const UNITS: Record<Unit, { name: string; start: string; lines: string[]; hint: string }> = {
  cart: {
    name: 'العربية',
    start: 'repeat 2 times:\n    go to scrap pile\n    pick up materials',
    lines: [
      'go to scrap pile',
      'pick up materials',
      'go to building site',
      'go to hub',
      'drop all',
      'say "hello"',
    ],
    hint: 'العربية بتحمّل بس مش بتوصّل. كمّل البرنامج عشان المأوى يتبني.',
  },
  water: {
    name: 'المضخة',
    start: 'pump water',
    lines: ['pump water', 'turn off', 'if materials > 10:', 'else:', 'say "hello"'],
    hint: 'المضخة واقفة لحد ما تشغّل الكود بتاعها.',
  },
  farm: {
    name: 'المزرعة',
    start: 'grow food',
    lines: ['grow food', 'turn off', 'if materials > 10:', 'else:', 'say "hello"'],
    hint: 'المزرعة مستنية أول أمر.',
  },
  workshop: {
    name: 'الورشة',
    start: 'if materials > 10:\n    craft repair kit',
    lines: ['craft repair kit', 'turn off', 'if materials > 10:', 'else:', 'say "hello"'],
    hint: 'الشرط بيبص على مواد المركز. شغّله، وبعدين خلّي العربية توصّل مواد.',
  },
};
/** Programs to open, change and break. */
const IDEAS: { name: string; unit: Unit; code: string }[] = [
  { name: 'ابني المأوى', unit: 'cart', code: UNITS.cart.start },
  {
    name: 'املا المركز',
    unit: 'cart',
    code: 'repeat 3 times:\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all',
  },
  {
    name: 'كمّل لحد ما يتملي',
    unit: 'cart',
    code: 'while building site is not full:\n    go to scrap pile\n    pick up materials\n    go to building site\n    drop all\nsay "done"',
  },
  {
    name: 'اعمل أمر من عندك',
    unit: 'cart',
    code: 'function trip():\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all\n\ntrip()\ntrip()',
  },
  {
    name: 'ورشة بتقرر لوحدها',
    unit: 'workshop',
    code: 'if materials > 10:\n    craft repair kit\nelse:\n    say "waiting"',
  },
  { name: 'صفحة فاضية', unit: 'cart', code: '' },
];

const $ = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)!;

const WORDS: [string, RegExp][] = [
  ['s', /^"[^"]*"?/],
  [
    'k',
    /^(repeat|times|forever|while|if|else|set|to be|for each|in|function|try|on error|كرّ?ر|مرات|مرتين|مرة|طول ما|لو|غير كده|على طول|دالة)(?![\w\u0621-\u0652])/,
  ],
  [
    'c',
    /^(go to|pick up|drop all|drop|say|wait|pump|grow|craft|turn on|turn off|روح|شيل|نزّ?ل الكل|نزّ?ل|قول|استنى|ضخ|ازرع|اصنع|شغّ?ل|اطفي|طفّ?ي)(?![\w\u0621-\u0652])/,
  ],
  ['n', /^\d+/],
  ['m', /^#.*/],
];
/** One line of REBOOT Script, coloured. */
export function paint(line: string): string {
  let out = '';
  let rest = line;
  let fresh = true;
  while (rest) {
    const hit: readonly [string, string | undefined] | undefined = fresh
      ? WORDS.map(([k, re]) => [k, re.exec(rest)?.[0]] as const).find(([, m]) => m)
      : undefined;
    const text: string = hit?.[1] ?? rest[0];
    const safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
    out += hit ? `<span class="${hit[0]}">${safe}</span>` : safe;
    fresh = !/[\w\u0621-\u0652]$/.test(text);
    rest = rest.slice(text.length);
  }
  return out;
}

export function mountPlay(getWorld: () => World | null) {
  const box = $<HTMLTextAreaElement>('#code');
  const back = $('#code-back');
  const say = $('#play-say');
  const runBtn = $<HTMLButtonElement>('#run');
  let arabic = false;
  let unit: Unit = 'cart';
  let marked = -1;
  let bad = -1;
  const source = Object.fromEntries(Object.entries(UNITS).map(([k, u]) => [k, u.start])) as Record<
    Unit,
    string
  >;
  const last = Object.fromEntries(
    Object.entries(UNITS).map(([k, u]) => [k, { text: u.hint, tone: '' }]),
  ) as Record<Unit, { text: string; tone: string }>;

  // The city's state, shared by every program.
  let hub = HUB_START;
  let site = 0;
  let kits = 0;

  // The cart.
  let runtime: ScriptRuntime | null = null;
  let cargo = 0;
  let place = '';
  let until = 0;
  let acting = false;

  // The buildings: once applied, their code keeps looking at the city, as in the game.
  const rules: Partial<Record<Building, Program>> = {};
  const power: Record<Building, boolean> = { water: false, farm: false, workshop: false };
  const batchAt: Record<Building, number> = { water: 0, farm: 0, workshop: 0 };
  let lookAt = 0;

  const speech = { at: 'cart' as Unit, text: '', until: 0 };
  const speak = (at: Unit, text: string) =>
    Object.assign(speech, { at, text, until: performance.now() + 2200 });

  // The game's own translation, with the wording its pages use for water and for counts.
  const word = (en: string) =>
    arabic
      ? toArabic(en)
          .replace(/^(\s*)ضخ أكل/gm, '$1ضخ مياه')
          .replace(/(\d+) مرة:/g, '$1 مرات:')
      : en;
  const english = () => (arabic ? toEnglish(box.value).replace(/pump مياه/g, 'pump water') : box.value);
  const placeName = (en: string) => (arabic ? translatePlaceToArabic(en) : en);
  const live = (u: Unit) => (u === 'cart' ? runtime !== null : u in rules);

  function tell(text: string, tone: '' | 'bad' | 'good' = '', who: Unit = unit) {
    last[who] = { text, tone };
    if (who !== unit) return;
    say.textContent = text;
    say.className = `say ${tone}`;
  }
  function draw() {
    const rows = box.value.split('\n');
    back.innerHTML = rows
      .map(
        (l, i) =>
          `<div class="${i === marked && unit === 'cart' ? 'now' : i === bad ? 'bad' : ''}">${paint(l) || ' '}</div>`,
      )
      .join('');
    box.rows = Math.max(6, rows.length);
    const on = live(unit);
    runBtn.textContent = on ? 'وقّف' : 'شغّل الكود';
    runBtn.classList.toggle('stop', on);
    for (const b of document.querySelectorAll<HTMLElement>('[data-unit]')) {
      b.setAttribute('aria-pressed', String(b.dataset.unit === unit));
      b.classList.toggle('live', live(b.dataset.unit as Unit));
    }
  }
  function meter() {
    $('#hub-count').textContent = String(hub);
    $('#kit-count').textContent = String(kits);
    $('#site-count').textContent = `${Math.min(site, SITE_NEED)}/${SITE_NEED}`;
    $('#site-count').parentElement!.classList.toggle('full', site >= SITE_NEED);
    const w = getWorld();
    if (w) {
      w.site = Math.min(1, site / SITE_NEED);
      w.cart.loaded = cargo > 0;
    }
  }

  /** The game's own fix when it has one, in the visitor's language. */
  function explain(d: Diagnostic): string {
    const at = `سطر ${d.line}: `;
    if (/no place called/.test(d.message))
      return `${at}${d.fix ? `تقصد «${placeName(d.fix.replacement)}»؟` : `العربية هنا بتوصل لـ «${placeName('scrap pile')}» و«${placeName('building site')}» و«${placeName('hub')}».`}`;
    if (/":"/.test(d.message) && /end|open/.test(d.message)) return `${at}ناقص نقطتين «:» في آخر السطر.`;
    if (/indent/i.test(d.message))
      return `${at}ظبط المسافات اللي في أول السطر: الأوامر اللي جوه بتبدأ بـ 4 مسافات.`;
    const fix = d.fix?.replacement.trim();
    if (fix) return `${at}تقصد «${word(fix === 'pick' ? 'pick up materials' : fix).trim()}»؟`;
    return `${at}مش فاهم الأمر ده. جرّب واحد من الأزرار اللي تحت.`;
  }

  function sense(e: Parameters<ScriptHost['sense']>[0]) {
    switch (e.kind) {
      case 'cargo':
        return cargo;
      case 'batteryPercent':
        return 100;
      case 'isNight':
        return true;
      case 'stock':
        if (e.resource === 'repairKits') return kits;
        if (e.resource !== 'materials') return 0;
        return e.place === 'building site' ? site : !e.place || e.place === 'hub' ? hub : 0;
      case 'placeState': {
        // The parser hands the cart's own load over under this name.
        const [n, cap] =
          e.place === '__cargo__'
            ? [cargo, CARRY]
            : e.place === 'building site'
              ? [site, SITE_NEED]
              : [hub, Infinity];
        return e.state === 'full' ? n >= cap : n === 0;
      }
      default:
        return false;
    }
  }
  const snapshot = () => ({
    x: 0,
    z: 0,
    cargo,
    cargoKind: cargo ? ('materials' as const) : null,
    target: null,
  });

  const cart: ScriptHost = {
    startAction(req: ActionRequest) {
      const w = getWorld();
      if (!w) return { ok: false, message: 'المدينة لسه بتحمّل.' };
      const now = performance.now();
      switch (req.command) {
        case 'goTo': {
          const to = req.place ?? '';
          if (!(to in CART_STOPS))
            return { ok: false, message: `العربية هنا متعرفش توصل لـ «${placeName(to)}».` };
          place = '';
          w.cart.goTo(to);
          until = 0;
          acting = true;
          const arrive = () => {
            if (!acting) return;
            if (w.cart.moving) requestAnimationFrame(arrive);
            else {
              place = to;
              acting = false;
            }
          };
          requestAnimationFrame(arrive);
          return { ok: true };
        }
        case 'pickUp': {
          if (req.resource && req.resource !== 'materials')
            return { ok: false, message: 'مفيش هنا غير مواد.' };
          if (place !== 'scrap pile' && place !== 'hub')
            return { ok: false, message: `مفيش مواد هنا. روح «${placeName('scrap pile')}» الأول.` };
          const n = Math.min(
            CARRY - cargo,
            Math.max(0, req.amount ?? CARRY),
            place === 'hub' ? hub : Infinity,
          );
          cargo += n;
          if (place === 'hub') hub -= n;
          break;
        }
        case 'drop': {
          if (place !== 'building site' && place !== 'hub')
            return {
              ok: false,
              message: `نزّل الحمولة في «${placeName('building site')}» أو «${placeName('hub')}».`,
            };
          const room = place === 'hub' ? Infinity : Math.max(0, SITE_NEED - site);
          const n = Math.min(cargo, room, Math.max(0, req.amount ?? cargo));
          if (cargo && !room) return { ok: false, message: 'المأوى خلص ومش محتاج مواد تاني.' };
          cargo -= n;
          if (place === 'hub') hub += n;
          else site += n;
          break;
        }
        case 'say':
          speak('cart', req.text ?? '');
          break;
        case 'wait':
          until = now + Math.min(10, req.seconds ?? 1) * 1000;
          return { ok: true };
        default:
          return { ok: false, message: 'الأمر ده بتاع المباني. اختار مبنى من فوق.' };
      }
      meter();
      until = now + 700;
      return { ok: true };
    },
    actionStatus: () => (acting || performance.now() < until ? 'running' : 'done'),
    sense,
    snapshot,
  };

  /** One look of a building's code at the city. Returns what went wrong, if anything did. */
  function look(b: Building, program: Program): string | null {
    const now = performance.now();
    let on = false;
    const rt = new ScriptRuntime(program);
    const host: ScriptHost = {
      startAction(req) {
        if (req.command === 'say') {
          if (speech.until < now) speak(b, req.text ?? '');
        } else if (req.command === 'turnOn') on = true;
        else if (req.command === 'turnOff') on = false;
        else if (req.command === 'craft') {
          const makes =
            req.resource === 'repairKits' ? 'workshop' : req.resource === 'supplies' ? 'plant' : '';
          if (makes !== (b === 'workshop' ? 'workshop' : 'plant'))
            return { ok: false, message: `${UNITS[b].name} مش بتعمل كده. جرّب «${word(UNITS[b].lines[0])}».` };
          on = true;
          if (b === 'workshop') {
            if (hub < 2) return { ok: false, message: 'الورشة محتاجة مادتين على الأقل في المركز.' };
            if (now - batchAt[b] >= BATCH * 1000) {
              batchAt[b] = now;
              hub -= 2;
              kits++;
              meter();
            }
          }
        } else return { ok: false, message: 'الأمر ده بتاع العربية، مش المباني.' };
        return { ok: true };
      },
      actionStatus: () => 'done',
      sense,
      snapshot,
    };
    for (let i = 0; i < 40 && !rt.finished; i++) rt.tick(host);
    power[b] = on && rt.status !== 'error';
    if (rt.status !== 'error') return null;
    bad = unit === b ? rt.error!.line - 1 : bad;
    return `سطر ${rt.error!.line}: ${/[\u0621-\u064A]/.test(rt.error!.message) ? rt.error!.message : 'المبنى مقدرش ينفّذ السطر ده.'}`;
  }

  function stop(u: Unit, text?: string, tone: '' | 'bad' | 'good' = '') {
    if (u === 'cart') {
      runtime = null;
      acting = false;
      marked = -1;
      getWorld()?.cart.goTo(null);
    } else {
      delete rules[u];
      power[u] = false;
    }
    if (text) tell(text, tone, u);
    draw();
  }
  function start() {
    const { program, diagnostics } = analyzeProgram(english(), { places: PLACES, orders: false });
    const err = diagnostics.find((d) => d.severity === 'error');
    bad = err ? err.line - 1 : -1;
    if (err || !program.body.length) {
      tell(err ? explain(err) : 'اكتب أمر واحد على الأقل، وبعدين شغّل.', 'bad');
      draw();
      return;
    }
    if (!getWorld()) {
      tell(
        document.body.matches('.flat')
          ? 'المتصفح ده مش بيعرض 3D، فالعربية مش هتتحرك هنا. جرّب من متصفح تاني.'
          : 'ثواني، المدينة لسه بتحمّل.',
      );
      return;
    }
    if (matchMedia('(max-width: 860px), (max-aspect-ratio: 85/100)').matches)
      $('#view').scrollIntoView({ block: 'start' });
    if (unit === 'cart') {
      if (site >= SITE_NEED) site = 0; // a finished shelter makes room for the next try
      cargo = 0;
      place = '';
      runtime = new ScriptRuntime(program);
      tell('العربية بتنفّذ الكود بتاعك…');
    } else {
      rules[unit] = program;
      const wrong = look(unit, program);
      if (wrong) {
        const line = bad;
        stop(unit, wrong, 'bad');
        bad = line;
      } else report(unit);
    }
    meter();
    draw();
  }
  function report(b: Building) {
    if (power[b])
      tell(
        b === 'workshop'
          ? `الشرط اتحقق والورشة بتصنّع. المواد: ${hub}`
          : `${UNITS[b].name} اشتغلت بالكود بتاعك.`,
        'good',
        b,
      );
    else tell(`الكود شغال، و${UNITS[b].name} مستنية. مواد المركز دلوقتي ${hub}.`, '', b);
  }

  function chips() {
    $('#lines').innerHTML = UNITS[unit].lines
      .map(
        (l) =>
          `<button type="button" data-line="${l.replace(/"/g, '&quot;')}" dir="${arabic ? 'rtl' : 'ltr'}">${paint(word(l))}</button>`,
      )
      .join('');
  }
  function show(next: Unit) {
    source[unit] = english();
    unit = next;
    box.value = word(source[unit]);
    bad = -1;
    say.textContent = last[unit].text;
    say.className = `say ${last[unit].tone}`;
    chips();
    draw();
  }

  runBtn.addEventListener('click', () => (live(unit) ? stop(unit, 'وقفت. عدّل وشغّل تاني.') : start()));
  $('#units').innerHTML = Object.entries(UNITS)
    .map(([k, u]) => `<button type="button" data-unit="${k}">${u.name}</button>`)
    .join('');
  $('#units').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-unit]');
    if (b) show(b.dataset.unit as Unit);
  });
  $('#ideas').innerHTML = IDEAS.map(
    (d, i) => `<button type="button" data-idea="${i}">${d.name}</button>`,
  ).join('');
  $('#ideas').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-idea]');
    if (!b) return;
    const idea = IDEAS[Number(b.dataset.idea)];
    if (live(idea.unit)) stop(idea.unit);
    show(idea.unit);
    source[unit] = idea.code;
    box.value = word(idea.code);
    tell(
      idea.code
        ? idea.code === UNITS[unit].start
          ? UNITS[unit].hint
          : 'اقرا الكود، شغّله، وبعدين غيّر فيه.'
        : 'المدينة ليك. اكتب أي برنامج.',
    );
    draw();
  });
  $('#reset').addEventListener('click', () => {
    for (const u of Object.keys(UNITS) as Unit[]) if (live(u)) stop(u, UNITS[u].hint);
    hub = HUB_START;
    site = kits = cargo = 0;
    place = '';
    meter();
    tell('المدينة رجعت زي الأول. الكود بتاعك زي ما هو.');
  });

  box.addEventListener('input', () => {
    bad = -1;
    if (live(unit)) stop(unit, 'الكود اتغيّر. شغّله من جديد.');
    draw();
  });
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) return start();
    const line = box.value.slice(0, box.selectionStart).split('\n').pop()!;
    box.setRangeText(
      `\n${/^\s*/.exec(line)![0]}${/:\s*$/.test(line) ? '    ' : ''}`,
      box.selectionStart,
      box.selectionEnd,
      'end',
    );
    box.dispatchEvent(new Event('input'));
  });
  $('#lines').addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-line]');
    if (!b) return;
    const rows = box.value.replace(/\s+$/, '').split('\n');
    const end = rows[rows.length - 1];
    let pad = /^\s*/.exec(end)![0] + (/:\s*$/.test(end) ? '    ' : '');
    if (b.dataset.line === 'else:') pad = pad.slice(4);
    box.value = `${end.trim() ? `${rows.join('\n')}\n${pad}` : ''}${word(b.dataset.line!)}`;
    box.dispatchEvent(new Event('input'));
  });
  for (const b of document.querySelectorAll<HTMLElement>('[data-tongue]'))
    b.addEventListener('click', () => {
      const next = b.dataset.tongue === 'ar';
      if (next === arabic) return;
      source[unit] = english();
      arabic = next;
      box.value = word(source[unit]);
      document
        .querySelectorAll<HTMLElement>('[data-tongue]')
        .forEach((x) => x.setAttribute('aria-pressed', String((x.dataset.tongue === 'ar') === arabic)));
      $('#pad').dir = arabic ? 'rtl' : 'ltr';
      chips();
      draw();
    });

  box.value = UNITS.cart.start;
  tell(UNITS.cart.hint);
  chips();
  meter();
  draw();

  /** Called every frame while the playground is on screen. */
  function tick() {
    const now = performance.now();
    if (now > lookAt) {
      lookAt = now + LOOK * 1000;
      for (const b of Object.keys(rules) as Building[]) {
        const was = power[b];
        const wrong = look(b, rules[b]!);
        if (wrong) stop(b, wrong, 'bad');
        else if (was !== power[b] || b === 'workshop') report(b);
      }
    }
    if (!runtime) return;
    runtime.tick(cart);
    if (runtime.currentLine - 1 !== marked && !runtime.finished) {
      marked = runtime.currentLine - 1;
      if (unit === 'cart') draw();
    }
    if (runtime.status === 'error') {
      const { line, message } = runtime.error!;
      if (unit === 'cart') bad = line - 1;
      stop(
        'cart',
        `سطر ${line}: ${/[\u0621-\u064A]/.test(message) ? message : 'العربية مقدرتش تنفّذ السطر ده.'}`,
        'bad',
      );
    } else if (runtime.status === 'done') {
      if (site >= SITE_NEED) stop('cart', 'برافو! المأوى اتبنى بالكود اللي كتبته انت.', 'good');
      else if (cargo) stop('cart', 'المواد لسه في العربية. وصّلها ونزّلها.', 'bad');
      else if (site) stop('cart', `وصل الموقع ${site} من ${SITE_NEED}. محتاج مشاوير أكتر.`);
      else stop('cart', 'البرنامج خلص. غيّر فيه حاجة وشوف الفرق.');
    }
  }
  return {
    tick,
    power,
    /** What a program is saying right now, and who says it. */
    saying: () => (performance.now() < speech.until && speech.text ? speech : null),
    arabic: () => arabic,
  };
}
