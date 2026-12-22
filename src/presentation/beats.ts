import type { BuildingType } from '../game/sim/defs';
import { AMBIENT, CHAPTER_PINS, FUNCTION, IF_CART_TRIP, LONG_WAY, LOOP, ONE_TRIP, WHILE } from './content';
import type { LiveId } from './deck';
import { playSound } from './sound';
import {
  emptyHub,
  fillHub,
  jumpLook,
  runCart,
  setHour,
  shot,
  stage,
  wave,
  type Shot,
} from './stage/director';
import { cuts } from './stage/Marks';

export type SceneId =
  | 'day'
  | 'problem'
  | 'entrance'
  | 'idea'
  | 'cart'
  | 'ways'
  | 'evolve'
  | 'same'
  | 'hub'
  | 'ladder'
  | 'chapters'
  | 'city'
  | 'journey'
  | 'inside'
  | 'closing'
  | 'backup';

export interface Beat {
  scene: SceneId;
  step: number;
  /** Section shown on the road strip and in the presenter window. */
  part: string;
  /** Presenter window only. */
  title: string;
  notes: string[];
  /** Planned seconds on this beat. */
  seconds: number;
  live?: LiveId;
  /** Sets the 3D stage. Always absolute, so any beat can be entered from anywhere. */
  cue?: () => void;
}

const timers = new Set<number>();
/** Runs later unless the presenter has moved on. */
function later(ms: number, fn: () => void): void {
  const id = window.setTimeout(() => {
    timers.delete(id);
    fn();
  }, ms);
  timers.add(id);
}
export function clearTimers(): void {
  timers.forEach((id) => window.clearTimeout(id));
  timers.clear();
}

let program = '';
/** Runs a program on Cart-1 once; stepping between beats that share it does not restart it. */
function cart(key: string, source: string | null, speed = 1, before?: () => void): void {
  // One cart to follow while its program is the subject.
  stage.carts = key === 'ambient';
  if (program === key) {
    stage.speed = speed;
    return;
  }
  program = key;
  before?.();
  runCart(source, { speed });
}

/** The city as it normally is. Every beat starts from here and changes only what it needs. */
function city(): void {
  stage.running = true;
  stage.only = null;
  stage.settlers = true;
  stage.carts = true;
  stage.farmLamp = true;
  stage.flowsGoal = 0;
  stage.pinsGoal = 0;
  stage.pinFocus = 0;
  stage.ghostsGoal = 0;
  stage.packet = -1;
  stage.riseGoal = 1;
  stage.riseSpeed = 1.2;
  stage.penGoal = 1;
  stage.penSpeed = 3;
  stage.signGoal = 0;
  stage.speed = 1;
  cuts.power = false;
  cuts.water = false;
  wave('real', 1.6);
}

const only = (...types: BuildingType[]) => new Set<BuildingType>(types);

const S = {
  plan: { at: [8, 0, 6], bearing: 62, pitch: 89, distance: 150, fov: 38, time: 0.01 },
  hero: { at: [4, 7, -4], bearing: 58, pitch: 15, distance: 86, fov: 40, time: 2.6, drift: 0.7 },
  cart: { at: [-2, 1.5, 4], bearing: 78, pitch: 27, distance: 44, fov: 36, time: 1.7, shift: -0.26 },
  cartLow: {
    at: [0, 1.6, 0],
    bearing: 74,
    pitch: 24,
    distance: 15.5,
    fov: 44,
    time: 1.4,
    shift: -0.3,
    follow: 'cart',
  },
  wide: { at: [8, 4, 6], bearing: 64, pitch: 32, distance: 118, fov: 38, time: 2.2, drift: 0.8 },
} satisfies Record<string, Shot>;

const PART = {
  day: 'يوم عادي',
  problem: 'المشكلة',
  idea: 'REBOOT',
  cart: 'العربية',
  chapters: 'الفصول',
  city: 'المدينة',
  journey: 'رحلتي',
  inside: 'جوه HUB',
  end: 'الختام',
};
const BACKUP = 'احتياطي';

export const PARTS = Object.values(PART);

const paper = () => {
  program = '';
  stage.running = false;
  stage.pen = stage.penGoal = 0;
  stage.rise = stage.riseGoal = 0;
  stage.sign = stage.signGoal = 0;
  jumpLook('notebook');
  stage.shot = S.plan;
  stage.snap = true;
  stage.hour = stage.hourGoal = 11;
};

function idea(n: number): void {
  city();
  const grow: BuildingType[][] = [
    ['hub'],
    ['hub'],
    ['hub', 'generator'],
    ['hub', 'generator', 'lamp', 'water'],
    ['hub', 'generator', 'lamp', 'water', 'farm', 'warehouse', 'workshop'],
    [
      'hub',
      'generator',
      'lamp',
      'water',
      'farm',
      'warehouse',
      'workshop',
      'shelter',
      'solar',
      'substation',
      'comms',
      'garage',
    ],
  ];
  stage.only = only(...grow[n]);
  stage.settlers = n > 2;
  stage.carts = n > 3;
  stage.farmLamp = n > 4;
  setHour(9 + n * 0.8);
  cart('ambient', AMBIENT, 1, () => emptyHub(300));
  const dist = [40, 34, 46, 58, 84, 112][n];
  shot({
    at: [n < 4 ? 0 : 6, 3, n < 4 ? 2 : 6],
    bearing: 70 - n * 5,
    pitch: 20 + n * 2.4,
    distance: dist,
    fov: 38,
    time: 1.8,
    shift: -0.28,
    drift: 0.5,
  });
}

function chapters(focus: number): void {
  city();
  setHour(focus === 8 ? 21 : 16.2, 2.4);
  stage.pinsGoal = 1;
  stage.pinFocus = focus;
  cart('ambient', AMBIENT);
  if (focus === 0)
    shot({
      at: [-10, 0, 2],
      bearing: 66,
      pitch: 60,
      distance: 176,
      fov: 40,
      time: 2.4,
      drift: 0.2,
      shift: -0.24,
    });
  else {
    const p = CHAPTER_PINS[focus - 1];
    shot({
      at: [p.x, 5, p.z],
      bearing: focus === 9 ? 30 : 58,
      pitch: 22,
      distance: 48,
      fov: 38,
      time: 1.9,
      shift: -0.3,
      drift: 1,
    });
  }
}

function inside(packet: number): void {
  city();
  setHour(21, 4);
  wave('blueprint', 1.8);
  stage.packet = packet;
  cart('ambient', AMBIENT);
  const looks: Array<[number, number, number]> = [
    [4, 26, 40],
    [8, 0, 34],
    [-20, 10, 36],
    [-14, -10, 38],
    [8, 0, 44],
  ];
  const [x, z, d] = looks[Math.max(0, Math.min(packet, 4))];
  shot({
    at: [x, 5, z],
    bearing: 62 + packet * 9,
    pitch: 26,
    distance: d + 16,
    fov: 40,
    time: 1.7,
    shift: -0.26,
    drift: 1.2,
  });
}

export const BEATS: Beat[] = [
  // ───────── 1. يوم عادي
  {
    scene: 'day',
    step: 0,
    part: PART.day,
    title: 'صفحة فاضية',
    seconds: 6,
    notes: ['أهلًا وسهلًا، وابدأ بهدوء', 'مفيش أي كلمة برمجة في الجزء ده'],
    cue: paper,
  },
  {
    scene: 'day',
    step: 1,
    part: PART.day,
    title: 'عمرو والجاكيت',
    seconds: 16,
    notes: ['ده عمرو، أخويا الصغير', 'الجو سقعة، فلبس الجاكيت'],
    cue: paper,
  },
  {
    scene: 'day',
    step: 2,
    part: PART.day,
    title: 'عمرو والشنطة',
    seconds: 16,
    notes: ['بيحضّر الشنطة من الجدول', 'كتاب كتاب، لحد ما الجدول يخلص'],
    cue: paper,
  },
  {
    scene: 'day',
    step: 3,
    part: PART.day,
    title: 'عمرو والمحفظة',
    seconds: 16,
    notes: ['يزوّد عليها، ويسحب منها', 'ودايمًا عارف فيها كام'],
    cue: paper,
  },
  {
    scene: 'day',
    step: 4,
    part: PART.day,
    title: 'أنا ورسالة العيد',
    seconds: 20,
    notes: ['وده أنا: رسالة واحدة لكل الناس', 'الاسم بس بيتغير', 'لو حصلت: مرة نسيت أغيّر الاسم'],
    cue: paper,
  },
  {
    scene: 'day',
    step: 5,
    part: PART.day,
    title: 'يوم عادي جدًا',
    seconds: 12,
    notes: ['يوم عادي جدًا. (سكتة)'],
    cue: paper,
  },
  // ───────── 2. المشكلة
  {
    scene: 'problem',
    step: 0,
    part: PART.problem,
    title: 'أول درس',
    seconds: 16,
    notes: ['في آخر اليوم، عمرو قعد يتعلم برمجة', 'قال: البرمجة صعبة'],
    cue: paper,
  },
  {
    scene: 'problem',
    step: 1,
    part: PART.problem,
    title: 'وأنا كنت زيه',
    seconds: 14,
    notes: ['وده أنا لما كنت بتعلم', 'ماكنتش فاهم الـparameters'],
    cue: paper,
  },
  {
    scene: 'problem',
    step: 2,
    part: PART.problem,
    title: 'ما تسأل الـAI؟',
    seconds: 18,
    notes: [
      'هتقولي: ما تسأل الـAI؟',
      'هقولك: هيديني تعريف صح، بكلمات أنا مش فاهمها',
      'ومايعرفش أنا مين ولا واقف فين',
    ],
    cue: paper,
  },
  {
    scene: 'problem',
    step: 3,
    part: PART.problem,
    title: 'نسخ ولصق',
    seconds: 16,
    notes: ['أو هيديني الكود جاهز', 'أنسخه ويشتغل... وأنا لسه مش فاهم'],
    cue: paper,
  },
  {
    scene: 'problem',
    step: 4,
    part: PART.problem,
    title: 'دي رسالة العيد',
    seconds: 16,
    notes: ['اللي كان ناقصني مش إجابة', 'كان ناقصني حد يقولي: دي رسالة العيد بتاعتك'],
    cue: paper,
  },
  {
    scene: 'problem',
    step: 5,
    part: PART.problem,
    title: 'عملناها كلها النهارده',
    seconds: 22,
    notes: ['كل كلمة في الدرس أنا وعمرو عملناها في يومنا', 'البرمجة مفاهيم قبل ما تكون أدوات'],
    cue: paper,
  },
  {
    scene: 'problem',
    step: 6,
    part: PART.problem,
    title: 'محتاجين حاجة تانية',
    seconds: 14,
    notes: [
      'محتاجين حاجة تبدأ من الواقع',
      'وAI يعلّمك، بدل ما يحل مكانك',
      '(الضغطة الجاية هي الدخول. ماتتكلمش وقتها)',
    ],
    cue: paper,
  },
  // ───────── الدخول
  {
    scene: 'entrance',
    step: 0,
    part: PART.idea,
    title: 'الدخول',
    seconds: 18,
    notes: ['سيب المشهد يشتغل لوحده 15 ثانية', 'لما الاسم ينزل: إحنا فريق 404 Salary Not Found، ودي REBOOT'],
    cue: () => {
      paper();
      stage.running = false;
      stage.settlers = true;
      stage.carts = true;
      stage.only = null;
      stage.farmLamp = true;
      stage.flowsGoal = stage.pinsGoal = stage.ghostsGoal = 0;
      stage.packet = -1;
      stage.hour = stage.hourGoal = 11;
      stage.penSpeed = 0.42;
      stage.penGoal = 1;
      stage.riseSpeed = 0.3;
      playSound('pen');
      later(2700, () => {
        stage.riseGoal = 1;
        shot({ at: [8, 2, 2], bearing: 74, pitch: 34, distance: 104, fov: 38, time: 3.4 });
        playSound('rise');
      });
      later(5600, () => {
        stage.running = true;
        cart('ambient', AMBIENT, 1, () => emptyHub(300));
        stage.origin.set(8, 2, 0);
        stage.hour = 6.4;
        setHour(9.4, 0.42);
        wave('real', 5.2);
        playSound('bloom');
        shot({ at: [3, 3, 2], bearing: 66, pitch: 13, distance: 52, fov: 44, time: 2.6 });
      });
      later(9400, () => {
        shot({ ...S.hero, time: 3 });
      });
      later(10200, () => {
        stage.signGoal = 1;
        for (let i = 0; i < 6; i++) later(1000 + i * 160, () => playSound('land', i));
      });
    },
  },
  // ───────── 3. الفكرة
  {
    scene: 'idea',
    step: 0,
    part: PART.idea,
    title: 'مدينة بتبنيها بالبرمجة',
    seconds: 10,
    notes: ['مدينة بتبنيها بالبرمجة', 'بتبدأ بمشكلة، مش بدرس'],
    cue: () => idea(0),
  },
  {
    scene: 'idea',
    step: 1,
    part: PART.idea,
    title: 'ومعاك HUB',
    seconds: 10,
    notes: ['ومعاك HUB من أول خطوة', 'AI Tutor عايش جوه المدينة، شايف كودك واللي حصل فيها'],
    cue: () => idea(1),
  },
  {
    scene: 'idea',
    step: 2,
    part: PART.idea,
    title: 'نفس المشكلة',
    seconds: 10,
    notes: ['نفس المشكلة، وكل واحد بيحلها بطريقته', 'من طفل لحد مبرمج', 'وHUB بيكلم كل واحد بأسلوبه'],
    cue: () => idea(2),
  },
  {
    scene: 'idea',
    step: 3,
    part: PART.idea,
    title: 'بيساعدك تفكر',
    seconds: 10,
    notes: ['بيساعدك تفكر، مش بيحل مكانك'],
    cue: () => idea(3),
  },
  {
    scene: 'idea',
    step: 4,
    part: PART.idea,
    title: 'مستواك بيتطور',
    seconds: 8,
    notes: ['مستواك بيتطور: من كروت لكود كامل'],
    cue: () => idea(4),
  },
  {
    scene: 'idea',
    step: 5,
    part: PART.idea,
    title: 'والمدينة بتكبر',
    seconds: 12,
    notes: ['والمدينة بتكبر معاك، وكودك بيفضل شغال فيها', 'خلونا ننزل على عربية واحدة'],
    cue: () => idea(5),
  },
  // ───────── 4أ. العربية
  {
    scene: 'cart',
    step: 0,
    part: PART.cart,
    title: 'المشكلة الأول',
    seconds: 14,
    live: 'cards',
    notes: ['المركز محتاج 16 مادة، والعربية بتشيل 4', 'L = العب المهمة دي لايف'],
    cue: () => {
      city();
      setHour(10);
      shot(S.cart);
      cart('stop', null, 1, () => emptyHub());
    },
  },
  {
    scene: 'cart',
    step: 1,
    part: PART.cart,
    title: 'رحلة واحدة',
    seconds: 16,
    live: 'cards',
    notes: ['نشغّلها مرة: وصلت 4 بس', 'اسأل اللجنة: نعمل إيه؟'],
    cue: () => {
      city();
      setHour(10);
      shot(S.cart);
      cart('one', ONE_TRIP, 2, () => emptyHub());
    },
  },
  {
    scene: 'cart',
    step: 2,
    part: PART.cart,
    title: 'نكرر = loop',
    seconds: 20,
    live: 'cards',
    notes: ['محتاجين نكرر', 'هنا بس يظهر اسم الـloop، بعد ما احتجناه'],
    cue: () => {
      city();
      setHour(10);
      shot(S.cart);
      cart('loop', LOOP, 3, () => emptyHub());
    },
  },
  {
    scene: 'cart',
    step: 3,
    part: PART.cart,
    title: 'في اللعبة وفي الحياة',
    seconds: 12,
    notes: ['كارت المفهوم: في اللعبة وفي الحياة', 'زي شنطة عمرو: كتاب كتاب'],
    cue: () => {
      city();
      setHour(10.6);
      shot({ ...S.cart, distance: 58, pitch: 30, drift: 1 });
      cart('loop', LOOP, 3, () => emptyHub());
    },
  },
  {
    scene: 'ways',
    step: 0,
    part: PART.cart,
    title: 'طفل: كروت',
    seconds: 14,
    notes: ['نفس المشكلة، وكل واحد حسب مستواه', 'طفل: كروت'],
    cue: () => {
      city();
      setHour(11);
      shot({ at: [0, -9, 8], bearing: 78, pitch: 40, distance: 66, fov: 38, time: 1.8 });
      cart('ways', `${LOOP}\n`, 1.5, () => emptyHub());
    },
  },
  {
    scene: 'ways',
    step: 1,
    part: PART.cart,
    title: 'كبير مبتدئ: بلوكات',
    seconds: 14,
    notes: ['كبير أول مرة يبرمج: بلوكات'],
    cue: () => {
      city();
      setHour(11);
      shot({ at: [0, -9, 8], bearing: 78, pitch: 40, distance: 66, fov: 38, time: 1.8 });
      cart('ways', `${LOOP}\n`, 1.5, () => emptyHub());
    },
  },
  {
    scene: 'ways',
    step: 2,
    part: PART.cart,
    title: 'مبرمج: كود',
    seconds: 14,
    notes: ['مبرمج: كود', 'نفس السطر بينوّر في التلاتة: نفس العربية ونفس النتيجة'],
    cue: () => {
      city();
      setHour(11);
      shot({ at: [0, -9, 8], bearing: 78, pitch: 40, distance: 66, fov: 38, time: 1.8 });
      cart('ways2', LOOP.replace('4 times', '40 times'), 1.5, () => emptyHub(400));
    },
  },
  {
    scene: 'ways',
    step: 3,
    part: PART.cart,
    title: 'وبالعربي كمان',
    seconds: 12,
    notes: ['ولو الإنجليزي عائق: نفس الكود بالعربي'],
    cue: () => {
      city();
      setHour(11);
      shot({ at: [0, -9, 8], bearing: 78, pitch: 40, distance: 66, fov: 38, time: 1.8 });
      cart('ways2', LOOP.replace('4 times', '40 times'), 1.5, () => emptyHub(400));
    },
  },
  {
    scene: 'evolve',
    step: 0,
    part: PART.cart,
    title: 'زي ما تيجي',
    seconds: 12,
    notes: ['اكتبها زي ما تيجي: 16 سطر، وشغالة', '(قول "شغالة، بس فيه أحسن". المهمة نفسها محتاجة loop)'],
    cue: () => {
      city();
      setHour(12);
      shot(S.cartLow);
      cart('long', LONG_WAY, 1.5, () => emptyHub());
    },
  },
  {
    scene: 'evolve',
    step: 1,
    part: PART.cart,
    title: 'repeat',
    seconds: 10,
    notes: ['بعدها: 5 سطور بس'],
    cue: () => {
      city();
      setHour(12);
      shot(S.cartLow);
      cart('loop2', LOOP, 1.5, () => emptyHub());
    },
  },
  {
    scene: 'evolve',
    step: 2,
    part: PART.cart,
    title: 'while',
    seconds: 12,
    notes: ['بعدها: بتقف لوحدها لما المركز يتملى'],
    cue: () => {
      city();
      setHour(12);
      shot(S.cartLow);
      cart('while', WHILE, 1.5, () => emptyHub(600));
    },
  },
  {
    scene: 'evolve',
    step: 3,
    part: PART.cart,
    title: 'function',
    seconds: 14,
    notes: ['بعدها: تنفع لأي مكان', 'نفس رسالة العيد، والاسم بيتغير'],
    cue: () => {
      city();
      setHour(12);
      shot(S.cartLow);
      cart('function', FUNCTION, 1.5, () => emptyHub());
    },
  },
  {
    scene: 'evolve',
    step: 4,
    part: PART.cart,
    title: 'ارجع وحسّن',
    seconds: 12,
    notes: ['ترجع لكودك أو للفصل في أي وقت', 'نفس المشكلة، بحل أذكى'],
    cue: () => {
      city();
      setHour(12.4);
      shot({ ...S.wide, distance: 92, shift: -0.26 });
      cart('function', FUNCTION, 1.5, () => emptyHub());
    },
  },
  {
    scene: 'same',
    step: 0,
    part: PART.cart,
    title: 'if في العربية',
    seconds: 14,
    notes: ['نفس الـconcept في أكتر من مكان', 'if في العربية: لو المركز مليان، روح المخزن'],
    cue: () => {
      city();
      setHour(16.6, 3);
      shot(S.cart);
      cart('if', IF_CART_TRIP, 1.6, fillHub);
    },
  },
  {
    scene: 'same',
    step: 1,
    part: PART.cart,
    title: 'if في عمود النور',
    seconds: 14,
    notes: ['if في عمود النور: لو الدنيا ليل، نوّر'],
    cue: () => {
      city();
      setHour(20.5, 1.7);
      shot({
        at: [-4, 3.2, 8],
        bearing: 40,
        pitch: 17,
        distance: 18,
        fov: 40,
        time: 1.8,
        shift: -0.24,
        drift: 1,
      });
      cart('ambient', AMBIENT, 1, () => emptyHub(300));
    },
  },
  {
    scene: 'same',
    step: 2,
    part: PART.cart,
    title: 'if في حياتنا',
    seconds: 10,
    notes: ['وفي حياتنا: لو الجو سقعة، البس الجاكيت'],
    cue: () => {
      city();
      setHour(20.5, 1.7);
      shot({
        at: [-4, 3.2, 8],
        bearing: 48,
        pitch: 19,
        distance: 20,
        fov: 40,
        time: 1.8,
        shift: -0.24,
        drift: -0.6,
      });
      cart('ambient', AMBIENT, 1, () => emptyHub(300));
    },
  },
  {
    scene: 'hub',
    step: 0,
    part: PART.cart,
    title: 'اسأل HUB',
    seconds: 14,
    live: 'hub',
    notes: [
      'العربية وقفت عند 12. نسأل HUB',
      'كتابة، أو صوت، أو أسئلة جاهزة، عربي أو إنجليزي',
      'L = اسأل HUB لايف',
    ],
    cue: () => {
      city();
      setHour(9.5);
      shot(S.cart);
      cart('three', LOOP.replace('4 times', '3 times'), 3, () => emptyHub());
    },
  },
  {
    scene: 'hub',
    step: 1,
    part: PART.cart,
    title: 'شايف اللي إنت شايفه',
    seconds: 22,
    live: 'hub',
    notes: ['HUB شايف مهمتك، وكودك، والخطأ، ورحلة العربية، والمدينة', 'من غير ما تشرح له حاجة'],
    cue: () => {
      city();
      setHour(9.5);
      stage.origin.set(8, 2, 0);
      wave('blueprint', 1.7);
      shot({ at: [0, 3, 3], bearing: 66, pitch: 33, distance: 66, fov: 40, time: 1.8, drift: 1.4 });
      cart('three', LOOP.replace('4 times', '3 times'), 3, () => emptyHub());
    },
  },
  {
    scene: 'hub',
    step: 2,
    part: PART.cart,
    title: 'الرد: تلميح',
    seconds: 18,
    live: 'hub',
    notes: ['بينوّر السطر، ويسأل سؤال', 'طلبنا الحل، ومدّاش الحل', 'نفس السؤال من كبير: أسلوب مختلف'],
    cue: () => {
      city();
      setHour(9.8);
      shot(S.cart);
      cart('three', LOOP.replace('4 times', '3 times'), 3, () => emptyHub());
    },
  },
  {
    scene: 'hub',
    step: 3,
    part: PART.cart,
    title: 'درجة درجة',
    seconds: 14,
    notes: ['4 درجات: يوضّح، يشرح، يسمّي الأمر، يقول مكانه', 'مابيقفزش للحل'],
    cue: () => {
      city();
      setHour(10);
      shot(S.cart);
      cart('three', LOOP.replace('4 times', '3 times'), 3, () => emptyHub());
    },
  },
  {
    scene: 'hub',
    step: 4,
    part: PART.cart,
    title: 'proactive',
    seconds: 14,
    notes: ['مش مستنيك تسأل', 'يلاحظ إنك واقف أو بتكرر نفس الغلطة'],
    cue: () => {
      city();
      setHour(10.4);
      shot({ ...S.cart, distance: 38 });
      cart('three', LOOP.replace('4 times', '3 times'), 3, () => emptyHub());
    },
  },
  {
    scene: 'hub',
    step: 5,
    part: PART.cart,
    title: 'الدوكس',
    seconds: 12,
    notes: ['ولو عايز تقرا بنفسك: الدوكس', 'كل مفهوم فتحته، بأمثلة وأخطاء شائعة'],
    cue: () => {
      city();
      setHour(10.8);
      shot({ ...S.wide, shift: -0.2 });
      cart('ambient', AMBIENT, 1, () => emptyHub(300));
    },
  },
  // ───────── 4ب. السلم
  {
    scene: 'ladder',
    step: 0,
    part: PART.cart,
    title: 'خمس مستويات',
    seconds: 16,
    notes: ['كروت، بلوكات، بلوكات والكود جنبها، تكملة كود، كود كامل'],
    cue: () => {
      city();
      setHour(13);
      shot({ at: [8, -9, 6], bearing: 52, pitch: 30, distance: 98, fov: 38, time: 2, drift: 0.7 });
      cart('ambient', AMBIENT);
    },
  },
  {
    scene: 'ladder',
    step: 1,
    part: PART.cart,
    title: 'إنت اللي بتقرر',
    seconds: 14,
    notes: ['اللعبة بتلاحظ إنك جاهز، وإنت اللي بتقرر', 'واللي بدأ بالكروت يقدر يوصل لكود كامل'],
    cue: () => {
      city();
      setHour(13);
      shot({ at: [8, -9, 6], bearing: 52, pitch: 30, distance: 98, fov: 38, time: 2, drift: 0.7 });
      cart('ambient', AMBIENT);
    },
  },
  // ───────── 4ج. الفصول
  {
    scene: 'chapters',
    step: 0,
    part: PART.chapters,
    title: 'خريطة الفصول',
    seconds: 34,
    notes: ['العربية دي كانت فصل 3 بس', 'كل فصل بيركز على حاجة', 'عدّي على الخريطة بسرعة'],
    cue: () => chapters(0),
  },
  {
    scene: 'chapters',
    step: 5,
    part: PART.chapters,
    title: 'فصل 5',
    seconds: 16,
    live: 'ch5',
    notes: ['function وparameter وreturn', 'والزيادة: السجلات، وتوقّع قبل ما تشغّل'],
    cue: () => chapters(5),
  },
  {
    scene: 'chapters',
    step: 8,
    part: PART.chapters,
    title: 'فصل 8',
    seconds: 16,
    live: 'ch8',
    notes: ['encoding: فك إشارة راديو بالليل'],
    cue: () => chapters(8),
  },
  {
    scene: 'chapters',
    step: 9,
    part: PART.chapters,
    title: 'فصل 9',
    seconds: 16,
    live: 'ch9',
    notes: [
      'أوامر لناديا وهي بتستكشف',
      'والعربية تتحرك لما ترجع: event',
      'وفي كل الفصول: تشغيل خطوة خطوة، وأكتر من حل صح',
    ],
    cue: () => chapters(9),
  },
  // ───────── 4د. المدينة
  {
    scene: 'city',
    step: 0,
    part: PART.city,
    title: 'الاقتصاد',
    seconds: 26,
    notes: ['كل حاجة مربوطة ببعض', 'دوس على "الكهرباء" أو "المية" ووريهم اللي بيقف'],
    cue: () => {
      city();
      setHour(14, 3);
      stage.flowsGoal = 1;
      shot({ at: [9, 0, 15], bearing: 58, pitch: 43, distance: 112, fov: 38, time: 2.2, drift: 0.5 });
      cart('ambient', AMBIENT);
    },
  },
  {
    scene: 'city',
    step: 1,
    part: PART.city,
    title: 'الليل والنهار والسكان',
    seconds: 24,
    notes: ['الشمس بتدي كهربا بالنهار، والبطارية لليل', 'سكان بوظايف، وبيتكلموا عن حال المدينة'],
    cue: () => {
      city();
      setHour(18.3, 0.8);
      shot({
        at: [6, 2, 12],
        bearing: 60,
        pitch: 17,
        distance: 40,
        fov: 42,
        time: 2.2,
        drift: 1.2,
        shift: -0.12,
      });
      cart('ambient', AMBIENT);
    },
  },
  {
    scene: 'city',
    step: 2,
    part: PART.city,
    title: 'تيكت روث',
    seconds: 22,
    live: 'lamp',
    notes: ['روث: المزرعة بتبطأ بالليل', 'مفيش زرار حل: المكان والكود مع بعض', 'L = حلّها لايف'],
    cue: () => {
      city();
      setHour(21.5, 1.4);
      stage.farmLamp = false;
      shot({
        at: [15, 2.4, 28],
        bearing: 48,
        pitch: 20,
        distance: 42,
        fov: 40,
        time: 2,
        shift: -0.26,
        drift: 0.8,
      });
      cart('ambient', AMBIENT);
    },
  },
  {
    scene: 'city',
    step: 3,
    part: PART.city,
    title: 'نوّرت',
    seconds: 20,
    live: 'lamp',
    notes: ['عمود النور قريب، وكوده صح', 'والمزرعة رجعت لسرعتها: كارت قبل وبعد'],
    cue: () => {
      city();
      setHour(21.5, 1.4);
      shot({
        at: [15, 2.4, 28],
        bearing: 52,
        pitch: 18,
        distance: 38,
        fov: 40,
        time: 2,
        shift: -0.26,
        drift: 0.8,
      });
      playSound('lamp');
      cart('ambient', AMBIENT);
    },
  },
  // ───────── 4هـ. رحلتي
  {
    scene: 'journey',
    step: 0,
    part: PART.journey,
    title: 'لو اللاعب طفل',
    seconds: 38,
    live: 'journey',
    notes: [
      'الأب يعرف ابنه اتعلم إيه، وفين احتاج مساعدة',
      'وأمثلة من كوده، وسؤال يناقشه فيه',
      'L = افتح رحلتي لايف',
    ],
    cue: () => {
      city();
      setHour(22.4, 1);
      shot({
        at: [8, 3, 8],
        bearing: 40,
        pitch: 30,
        distance: 92,
        fov: 38,
        time: 2.4,
        drift: 1.6,
        shift: 0.24,
      });
      cart('ambient', AMBIENT);
    },
  },
  {
    scene: 'journey',
    step: 1,
    part: PART.journey,
    title: 'لو اللاعب بالغ',
    seconds: 34,
    live: 'journey',
    notes: ['يعرف أداءه عامل إزاي', 'مهاراته، وأخطاؤه، واعتمد على المساعدة قد إيه', 'ويرجع لأي مفهوم'],
    cue: () => {
      city();
      setHour(22.4, 1);
      shot({
        at: [8, 3, 8],
        bearing: 40,
        pitch: 30,
        distance: 92,
        fov: 38,
        time: 2.4,
        drift: 1.6,
        shift: 0.24,
      });
      cart('ambient', AMBIENT);
    },
  },
  // ───────── 5. جوه HUB
  {
    scene: 'inside',
    step: 0,
    part: PART.inside,
    title: 'السؤال بيوصل',
    seconds: 20,
    notes: [
      'ندخل جوه HUB: سؤال واحد، "العربية وقفت ليه؟"',
      'بيوصل ومعاه حالة اللعبة: المهمة، والكود، والرحلة',
    ],
    cue: () => {
      stage.origin.set(4, 2, 26);
      inside(0);
    },
  },
  {
    scene: 'inside',
    step: 1,
    part: PART.inside,
    title: 'نوع السؤال',
    seconds: 16,
    notes: ['نحدد نوعه: أعمل إيه، ولا أفهم، ولا أصلّح', 'Guide وTutor وDebugger، ولكل واحد أدواته'],
    cue: () => inside(1),
  },
  {
    scene: 'inside',
    step: 2,
    part: PART.inside,
    title: 'درجة المساعدة',
    seconds: 16,
    notes: ['السيرفر بيحدد الدرجة، مش الموديل'],
    cue: () => inside(2),
  },
  {
    scene: 'inside',
    step: 3,
    part: PART.inside,
    title: 'الـagent',
    seconds: 20,
    notes: ['LangGraph agent معاه 12 أداة', 'يقرا الكود، ويشوف الرحلة، وينوّر السطر'],
    cue: () => inside(3),
  },
  {
    scene: 'inside',
    step: 4,
    part: PART.inside,
    title: 'المراجعة',
    seconds: 18,
    notes: ['في دروس الكود، الرد بيتراجع قبل ما يوصل', 'لو فيه الحل: يتكتب من جديد، أو تلميح آمن'],
    cue: () => inside(4),
  },
  {
    scene: 'inside',
    step: 5,
    part: PART.inside,
    title: 'personalization',
    seconds: 56,
    notes: [
      'البداية: السن والخبرة',
      'بعد كل مهمة درجة من 100: مستقل 35، مفهوم قديم 25، تصليح بنفسه 20، محاولات قليلة 20',
      '85 مرتين ورا بعض = عرض مستوى أعلى',
      'قواعد واضحة، مش الـAI. واللاعب يقدر يأجل',
    ],
    cue: () => {
      inside(4);
      stage.packet = -1;
    },
  },
  {
    scene: 'inside',
    step: 6,
    part: PART.inside,
    title: 'موديلنا',
    seconds: 60,
    notes: [
      'Qwen2.5 1.5B، اتدرب على RTX 2060 في ربع ساعة تقريبًا',
      'من 48 لـ102 رد سليم من 150 سؤال جديد',
      '1.6 ثانية على معالج عادي',
      'لسه تجربة: إنجليزي بس، ومش متركب في اللعبة، وشرح المفاهيم ماتحسنش',
    ],
    cue: () => {
      inside(4);
      stage.packet = -1;
    },
  },
  {
    scene: 'inside',
    step: 7,
    part: PART.inside,
    title: 'بُنيت بإيه',
    seconds: 30,
    notes: [
      'React وThree.js، وFastAPI وLangGraph، وCloudflare',
      'اللعبة شغالة من غير نت. المحادثة مع HUB بس محتاجاه',
    ],
    cue: () => {
      inside(4);
      stage.packet = -1;
    },
  },
  // ───────── 6. الختام
  {
    scene: 'closing',
    step: 0,
    part: PART.end,
    title: 'الخطوة الجاية',
    seconds: 24,
    notes: ['تجربة مع مدارس وقياس', 'نسخة للمدرس', 'وموديلنا بالعربي جوه اللعبة'],
    cue: () => {
      city();
      setHour(22.5, 4);
      stage.ghostsGoal = 1;
      shot({ at: [2, 3, 4], bearing: 66, pitch: 30, distance: 116, fov: 40, time: 2.4, drift: 0.8 });
      cart('ambient', AMBIENT);
    },
  },
  {
    scene: 'closing',
    step: 1,
    part: PART.end,
    title: 'نرجع لعمرو',
    seconds: 18,
    notes: ['نرجع لعمرو', 'كان بيعمل كل ده من أول ما صحي'],
    cue: () => {
      city();
      setHour(22.5, 4);
      stage.ghostsGoal = 0;
      shot({ at: [2, 14, -4], bearing: 62, pitch: 16, distance: 104, fov: 42, time: 2.8, drift: 0.6 });
      cart('ambient', AMBIENT);
    },
  },
  {
    scene: 'closing',
    step: 2,
    part: PART.end,
    title: 'شكرًا',
    seconds: 18,
    notes: [
      'إحنا بس وريناه يقدر يبني بيها إيه',
      'شكرًا. وتفضلوا الأسئلة',
      '(المشهد ده يفضل شغال وقت الأسئلة)',
    ],
    cue: () => {
      city();
      setHour(22.5, 4);
      stage.signGoal = 1;
      if (stage.sign < 0.5) for (let i = 0; i < 6; i++) later(1000 + i * 160, () => playSound('land', i));
      shot({ ...S.hero, drift: 0.5 });
      cart('ambient', AMBIENT);
    },
  },
  // ───────── شرايح احتياطية: من الخريطة (O) بس
  {
    scene: 'backup',
    step: 0,
    part: BACKUP,
    title: 'احتياطي: منع الحل',
    seconds: 0,
    notes: ['للأسئلة بس'],
    cue: () => {
      inside(4);
      stage.packet = -1;
    },
  },
  {
    scene: 'backup',
    step: 1,
    part: BACKUP,
    title: 'احتياطي: نتايج الموديل',
    seconds: 0,
    notes: ['للأسئلة بس'],
    cue: () => {
      inside(4);
      stage.packet = -1;
    },
  },
  {
    scene: 'backup',
    step: 2,
    part: BACKUP,
    title: 'احتياطي: التكلفة والخصوصية',
    seconds: 0,
    notes: ['للأسئلة بس'],
    cue: () => {
      inside(4);
      stage.packet = -1;
    },
  },
];

/** The last beat of the talk; the backup slides after it open only from the overview. */
export const LAST = BEATS.findIndex((b) => b.scene === 'backup') - 1;

export const TOTAL_SECONDS = BEATS.reduce((n, b) => n + b.seconds, 0);

export function forgetProgram(): void {
  program = '';
}
