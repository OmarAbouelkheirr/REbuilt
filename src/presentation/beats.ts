import type { BuildingType } from '../game/sim/defs';
import { CLIPS, type ClipId } from './clips';
import {
  AMBIENT,
  ARCH,
  type Branch,
  CHAPTER_GLANCE,
  CHAPTER_PINS,
  IDEAL,
  IF_WAIT,
  IF_WAREHOUSE,
  LOOP,
  LOOP_FOREVER,
} from './content';
import { useDeck, type LiveId } from './deck';
import { SAY } from './say';
import type { Part } from './scenes/Clip';
import type { EditorProps } from './scenes/RealEditor';
import { SHORT, shorten } from './short';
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
  | 'ask'
  | 'rungs'
  | 'chapters'
  | 'city'
  | 'journey'
  | 'inside'
  | 'arch'
  | 'doors'
  | 'try'
  | 'closing'
  | 'backup'
  | 'none';

/** What fills the frame: one recording, a few next to each other, or the game's own editor over the live city. */
export type Screen =
  { clip: ClipId } | { parts: Part[]; stack?: boolean; ask?: string } | { live: EditorProps };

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
  /** Slides with the same group are listed together beside the frame. */
  group?: string;
  /** Part of the section, shown on the bar while we are in it. */
  branch?: Branch;
  /** The second half of the slide before it: no line of its own in that list. */
  twin?: boolean;
  /** Heading on screen, when the title is too long for it. */
  head?: string;
  sub?: string;
  /** What is new on this step of the ladder from cards to code. */
  rung?: string;
  /** The four cards read out as words, one after another. */
  words?: string[];
  /** Before and after the program is replaced on the slide: the second lights up with the new code. */
  stages?: [string, string];
  screen?: Screen;
  /** The spot in the city the frame grows out of, and the label that points at it first. */
  place?: string;
  pin?: string;
  /** Labels on the live city inside the frame. */
  marks?: Array<{ to: string; name: string; text: string; at: number }>;
  /** Short words along the bottom of the frame. */
  chips?: string[];
  /** Label and short line, under the steps beside the frame. */
  glance?: Array<[string, string]>;
  /** Shows the jacket from the first slides beside the editor. */
  jacket?: boolean;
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
  stage.metroGoal = 0;
  stage.clear = false;
  stage.metroSpeed = 0.32;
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
  /** Behind the frame while the real editor is open: the route shows in the free left half of it. */
  work: { at: [-3, 1, 4], bearing: 80, pitch: 50, distance: 64, fov: 40, time: 1.2, shift: -0.48 },
  /** The same for routes that also use the warehouse. */
  haul: { at: [-3, 1, 11], bearing: 80, pitch: 54, distance: 98, fov: 40, time: 1.2, shift: -0.42 },
  wide: { at: [8, 4, 6], bearing: 64, pitch: 32, distance: 118, fov: 38, time: 2.2, drift: 0.8 },
} satisfies Record<string, Shot>;

const PART = {
  day: 'يوم عادي',
  problem: 'البرمجة صعبة',
  idea: 'REBOOT',
  cart: 'المشكلة',
  hub: 'HUB',
  ways: 'كل واحد وحلّه',
  chapters: 'الفصول',
  city: 'المدينة',
  journey: 'رحلتي',
  inside: 'جوه HUB',
  end: 'الختام',
};
const BACKUP = 'احتياطي';

export const PARTS = Object.values(PART);

/** The camp by day with the cart easy to follow. */
function job(s: Shot, hour = 10): void {
  city();
  setHour(hour);
  stage.clear = true;
  shot(s);
}

/** Around a recording: a calm view of the town, turned toward the place the recording is about. */
function backdrop(hour: number, at: [number, number, number] = [8, 4, 6], lamp = true): void {
  city();
  setHour(hour, 3);
  stage.farmLamp = lamp;
  shot({ ...S.wide, at, distance: 96, drift: 0.4 });
  cart('ambient', AMBIENT, 1, () => emptyHub(300));
}

/** The Hub fills up while the cart is on its way, the way it does in the mission. */
function fullHub(key: string, source: string, speed = 2.4): void {
  cart(key, source, speed, fillHub);
}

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
    ['hub', 'generator', 'lamp'],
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
  stage.settlers = n > 1;
  stage.farmLamp = n > 1;
  setHour(8 + n * 0.6);
  // Beside HUB the cart drives up and stops, so there is something to notice and come over for.
  if (n === 1) cart('stuck', 'go to hub', 1.6);
  else cart('ambient', AMBIENT, 1, () => emptyHub(300));
  stage.carts = n > 1;
  if (n === 3) {
    stage.metroGoal = 1;
    shot({
      at: [44, 3, 16],
      bearing: 52,
      pitch: 24,
      distance: 168,
      fov: 40,
      time: 3.6,
      drift: 0.7,
      shift: -0.1,
    });
    return;
  }
  const dist = [40, 42, 74][n];
  shot({
    at: [n < 2 ? 0 : 6, n === 1 ? 0 : 3, n < 2 ? 2 : 8],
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
  setHour(16.2, 2.4);
  stage.pinsGoal = 1;
  stage.pinFocus = focus;
  cart('ambient', AMBIENT);
  if (focus === 0)
    shot({
      at: [-4, 0, 13],
      bearing: 66,
      pitch: 60,
      distance: 206,
      fov: 40,
      time: 2.4,
      drift: 0.2,
      shift: -0.17,
    });
  else {
    const p = CHAPTER_PINS[focus - 1];
    shot({
      at: [p.x, 5, p.z],
      bearing: 58,
      pitch: 22,
      distance: 48,
      fov: 38,
      time: 1.9,
      shift: -0.3,
      drift: 1,
    });
  }
}

/** One dark, still view of the blueprint city: the drawing of HUB is built over it. */
function inside(): void {
  city();
  setHour(21, 4);
  stage.origin.set(4, 2, 26);
  wave('blueprint', 1.8);
  cart('ambient', AMBIENT);
  shot({ at: [8, 5, 6], bearing: 66, pitch: 30, distance: 96, fov: 40, time: 1.7, drift: 0.3 });
}

const spoken = (lines: string[]) =>
  lines
    .filter((l) => !l.startsWith('['))
    .join(' ')
    .split(/\s+/)
    .filter(Boolean).length;

/** The words of the script are the presenter notes; the planned time follows from their length. */
function say(key: string, pause = 3): Pick<Beat, 'notes' | 'seconds'> {
  const notes = SAY[key] ?? [];
  return { notes, seconds: Math.round(spoken(notes) / 2) + pause };
}

const ready = (id: ClipId): Screen | undefined => (CLIPS[id].missing ? undefined : { clip: id });

/** One job and five editors, from cards to a full program. The Arabic step sits in the middle: a start, not the goal. */
const LEVELS: Array<Omit<Beat, 'scene' | 'step' | 'part'>> = [
  {
    title: 'كروت',
    head: 'الطفل هيوصل للكود إزاي؟',
    sub: 'يبدأ بكروت، من غير ولا سطر كود',
    rung: 'يرتّب',
    words: ['روح', 'شيل', 'روح', 'نزّل'],
    screen: { live: { who: 'kid', level: 0, lesson: 'loop' } },
    ...say('7/كروت'),
  },
  {
    title: 'بلوكات',
    sub: 'يركّب الخطوات في بعض',
    rung: 'يركّب',
    screen: { live: { who: 'adult', level: 1 } },
    ...say('7/بلوكات'),
  },
  {
    title: 'بلوكات والكود جنبها',
    sub: 'عينه تتعوّد على الكود',
    rung: 'يشوف',
    screen: { live: { who: 'adult', level: 2 } },
    ...say('7/بلوكات والكود جنبها'),
  },
  {
    title: 'اللغة مش عائق',
    sub: 'اللعبة كلها بالعربي، وحتى الكود',
    rung: 'يفهم',
    screen: { live: { who: 'pro', level: 4, arabic: true } },
    jacket: true,
    notes: SAY['7/اللغة مش عائق'].slice(0, 2),
    seconds: 20,
  },
  {
    title: 'اللغة مش عائق: إنجليزي',
    head: 'اللغة مش عائق',
    sub: 'نفس البرنامج، الكلمات بس اتغيّرت',
    twin: true,
    screen: { live: { who: 'pro', level: 4, flip: true } },
    jacket: true,
    notes: SAY['7/اللغة مش عائق'].slice(2),
    seconds: 15,
  },
  {
    title: 'تكملة كود',
    sub: 'شاف الكود وفهمه، دلوقتي يكمّله',
    rung: 'يكمّل',
    screen: { live: { who: 'adult', level: 3 } },
    ...say('7/تكملة كود'),
  },
  {
    title: 'كود كامل',
    sub: 'بدأ بكروت، ووصل لكود',
    rung: 'يكتب',
    screen: { live: { who: 'pro', level: 4 } },
    ...say('7/كود كامل'),
  },
];

/** Where INSIDE is cut: the question's path, then how it knows the level, then our own model. */
const STATIONS = 7;
const MODEL = 8;
const INSIDE = [
  'بيسمعك',
  'شايف كل حاجة',
  'فاهم إنت عايز إيه',
  'عارف يساعد قد إيه',
  'بيوريك، مش بس بيقولك',
  'بيراجع نفسه',
  'بيفتكرك',
  'إزاي بيعرف مستواك؟',
  'موديل صغير بتاعنا',
  'اتعلّم إزاي؟',
  'قصاد Gemini',
];
/** The test results and the limits: drawn by the same scene, after the steps above. */
const PROOF = INSIDE.length;

function insideBeats(): Beat[] {
  return INSIDE.map((title, i): Beat => ({
    scene: 'inside',
    step: i,
    part: PART.inside,
    branch: i < STATIONS ? 'رحلة السؤال' : i < MODEL ? 'مستواك' : 'موديلنا',
    title,
    place: 'b:hub',
    screen: i === 0 ? ready('hub-voice') : i === 4 ? ready('hub-shows') : undefined,
    ...say(`11/${title}`, i === 0 ? 10 : 3),
    cue: inside,
  }));
}

/** The whole system: its map, then a slide for each part. */
function archBeats(): Beat[] {
  const same = { scene: 'arch', part: PART.inside, branch: 'Architecture', cue: inside } as const;
  return [
    { ...same, step: 0, title: 'الـAI System من جوه', ...say('11/الـAI System من جوه', 5) },
    ...ARCH.map((p, i): Beat => ({ ...same, step: i + 1, title: p.title, ...say(`11/${p.title}`) })),
  ];
}

/** The finished city at night, behind the last slides. */
function night(step: number): void {
  city();
  setHour(22.5, 4);
  stage.metroGoal = step === 1 ? 0 : 1;
  stage.ghostsGoal = step === 1 ? 1 : 0;
  stage.nextAt = performance.now();
  shot(
    step === 1
      ? { at: [2, 3, 6], bearing: 66, pitch: 40, distance: 136, fov: 40, time: 2.4, drift: 0.3 }
      : { at: [2, 14, -4], bearing: 62, pitch: 16, distance: 104, fov: 42, time: 2.8, drift: 0.6 },
  );
  cart('ambient', AMBIENT);
}

/** The whole talk. */
export const FULL: Beat[] = [
  // ───────── يوم عادي
  { scene: 'day', step: 0, part: PART.day, title: 'ده عمرو', ...say('1/ده عمرو', 2), cue: paper },
  { scene: 'day', step: 1, part: PART.day, title: 'عمرو والجاكيت', ...say('1/عمرو والجاكيت'), cue: paper },
  { scene: 'day', step: 2, part: PART.day, title: 'عمرو والمحفظة', ...say('1/عمرو والمحفظة'), cue: paper },
  { scene: 'day', step: 3, part: PART.day, title: 'عمرو والشاي', ...say('1/عمرو والشاي'), cue: paper },
  { scene: 'day', step: 4, part: PART.day, title: 'يوم عادي جدًا', ...say('1/يوم عادي جدًا', 4), cue: paper },
  // ───────── البرمجة صعبة
  {
    scene: 'problem',
    step: 0,
    part: PART.problem,
    title: 'كورس البرمجة',
    ...say('2/كورس البرمجة'),
    cue: paper,
  },
  {
    scene: 'problem',
    step: 1,
    part: PART.problem,
    title: 'ما يسأل الـAI؟',
    ...say('2/ما يسأل الـAI؟'),
    cue: paper,
  },
  { scene: 'problem', step: 2, part: PART.problem, title: 'نسخ ولصق', ...say('2/نسخ ولصق', 5), cue: paper },
  {
    scene: 'problem',
    step: 3,
    part: PART.problem,
    title: 'ده الشاي بتاعك',
    ...say('2/ده الشاي بتاعك'),
    cue: paper,
  },
  {
    scene: 'problem',
    step: 4,
    part: PART.problem,
    title: 'عملها كلها في يومه',
    ...say('2/عملها كلها في يومه'),
    cue: paper,
  },
  {
    scene: 'problem',
    step: 5,
    part: PART.problem,
    title: 'محتاجين حاجة تانية',
    ...say('2/محتاجين حاجة تانية'),
    cue: paper,
  },
  // ───────── الدخول
  {
    scene: 'entrance',
    step: 0,
    part: PART.idea,
    title: 'الدخول',
    notes: ['سيب المشهد يشتغل لوحده 10 ثواني', ...say('3/[لما الاسم ينزل]').notes],
    seconds: 16,
    cue: () => {
      paper();
      stage.running = false;
      stage.settlers = true;
      stage.carts = true;
      stage.only = null;
      stage.farmLamp = true;
      stage.flowsGoal = stage.pinsGoal = stage.ghostsGoal = 0;
      stage.hour = stage.hourGoal = 11;
      stage.penSpeed = 0.75;
      stage.penGoal = 1;
      stage.riseSpeed = 0.52;
      playSound('pen');
      later(1500, () => {
        stage.riseGoal = 1;
        shot({ at: [8, 2, 2], bearing: 74, pitch: 34, distance: 104, fov: 38, time: 2 });
        playSound('rise');
      });
      later(3200, () => {
        stage.running = true;
        cart('ambient', AMBIENT, 1, () => emptyHub(300));
        stage.origin.set(8, 2, 0);
        stage.hour = 6.4;
        setHour(9.4, 0.7);
        wave('real', 3);
        playSound('bloom');
        shot({ at: [3, 3, 2], bearing: 66, pitch: 13, distance: 52, fov: 44, time: 1.6 });
      });
      later(5100, () => {
        shot({ ...S.hero, time: 2.2 });
      });
      later(5700, () => {
        stage.signGoal = 1;
        for (let i = 0; i < 6; i++) later(1000 + i * 160, () => playSound('land', i));
      });
    },
  },
  // ───────── REBOOT
  {
    scene: 'idea',
    step: 0,
    part: PART.idea,
    title: 'مدينة بتبنيها بالبرمجة',
    ...say('3/مدينة بتبنيها بالبرمجة'),
    cue: () => idea(0),
  },
  { scene: 'idea', step: 1, part: PART.idea, title: 'ومعاك HUB', ...say('3/ومعاك HUB'), cue: () => idea(1) },
  {
    scene: 'idea',
    step: 2,
    part: PART.idea,
    title: 'كل واحد بطريقته',
    ...say('3/كل واحد بطريقته'),
    cue: () => idea(2),
  },
  {
    scene: 'idea',
    step: 3,
    part: PART.idea,
    title: 'والمدينة بتكبر',
    ...say('3/والمدينة بتكبر', 5),
    cue: () => idea(3),
  },
  // ───────── المشكلة والـconcept
  {
    scene: 'none',
    step: 0,
    part: PART.cart,
    title: 'الوضع دلوقتي',
    sub: 'كروت عمرو جوه loop، والعربية رايحة جاية',
    place: 'b:hub',
    pin: 'عربية عمرو شغالة هنا',
    screen: { live: { who: 'kid', level: 0, lesson: 'loop' } },
    ...say('4/الوضع دلوقتي', 8),
    live: 'if',
    cue: () => {
      job(S.work);
      cart('forever', LOOP_FOREVER, 1.8, () => emptyHub(600));
    },
  },
  {
    scene: 'none',
    step: 1,
    part: PART.cart,
    title: 'المشكلة',
    sub: 'المركز اتملى، والعربية وقفت',
    place: 'b:hub',
    pin: 'هنا المشكلة',
    screen: { clip: 'if-problem' },
    ...say('4/المشكلة', 12),
    live: 'if',
    cue: () => backdrop(10),
  },
  {
    scene: 'ask',
    step: 0,
    part: PART.cart,
    title: 'المطلوب',
    ...say('4/المطلوب'),
    live: 'if',
    cue: () => {
      job({
        at: [2, 3, 3],
        bearing: 72,
        pitch: 34,
        distance: 58,
        fov: 38,
        time: 1.6,
        shift: -0.28,
        drift: 0.4,
      });
      fullHub('full', LOOP);
    },
  },
  // ───────── HUB
  {
    scene: 'none',
    step: 0,
    part: PART.hub,
    title: 'الدوكس',
    sub: 'شرح، وأمثلة، وأخطاء شائعة',
    place: 'b:hub',
    pin: 'يتعلمها منين؟',
    screen: { clip: 'docs-if' },
    ...say('5/الدوكس'),
    live: 'if',
    cue: () => backdrop(10.2),
  },
  {
    scene: 'none',
    step: 1,
    part: PART.hub,
    title: 'يسأل HUB',
    sub: 'مثال من الحياة، والحل عليه',
    place: 'b:hub',
    screen: { clip: 'if-hub-kid' },
    ...say('5/الأحسن: يسأل HUB', 9),
    live: 'hub',
    cue: () => backdrop(10.3),
  },
  {
    scene: 'none',
    step: 2,
    part: PART.hub,
    title: 'شايف اللي إنت شايفه',
    sub: 'من غير ما عمرو يشرح',
    place: 'b:hub',
    screen: { live: { who: 'kid', level: 1 } },
    marks: [
      { to: 'b:hub', name: 'المهمة', text: 'المركز مليان', at: 0.6 },
      { to: 'Cart-1', name: 'العربية', text: 'واقفة، ومعاها حمولة', at: 1.4 },
    ],
    ...say('5/شايف اللي إنت شايفه'),
    live: 'hub',
    cue: () => {
      job({ ...S.work, distance: 72 });
      fullHub('seen', LOOP, 4);
    },
  },
  {
    scene: 'rungs',
    step: 0,
    part: PART.hub,
    title: 'درجة درجة',
    ...say('5/درجة درجة'),
    cue: () => {
      job({ at: [-2, 1.5, 4], bearing: 78, pitch: 27, distance: 44, fov: 36, time: 1.7, shift: -0.38 });
      cart('ambient', AMBIENT, 1, () => emptyHub(300));
    },
  },
  {
    scene: 'none',
    step: 4,
    part: PART.hub,
    title: 'بيشرح لكل واحد بطريقته',
    sub: 'طفل ومبرمج سألوا: يعني إيه if؟',
    place: 'b:hub',
    screen: {
      ask: 'يعني إيه `if`؟',
      parts: [
        {
          id: 'if-explain-kid',
          label: 'عمرو، طفل',
          box: { x: 1331, y: 390, w: 566, h: 306 },
          quote: 'لو الكوباية فاضية، صبّ فيها شاي',
          gist: 'مثال من البيت',
        },
        {
          id: 'if-explain-adult',
          label: 'أحمد، مبرمج',
          box: { x: 1331, y: 444, w: 566, h: 306 },
          quote: 'بنستخدم أمر زي `if` عشان نخلي الماكينة تاخد قرار بنفسها',
          gist: 'المثال، وربطه بالكود',
        },
      ],
    },
    ...say('5/بيشرح لكل واحد بطريقته'),
    live: 'hub',
    cue: () => backdrop(10.4),
  },
  {
    scene: 'none',
    step: 5,
    part: PART.hub,
    title: 'مش مستنيك تسأل',
    sub: 'بيلاحظ إنك واقف، ويعرض مساعدة',
    place: 'b:hub',
    screen: { clip: 'hub-proactive-if' },
    ...say('5/مش مستنيك تسأل', 8),
    cue: () => backdrop(10.6),
  },
  {
    scene: 'none',
    step: 6,
    part: PART.hub,
    title: 'عمرو اللي صلّحها',
    sub: 'لو المركز مليان، استنى. غير كده، نزّل',
    place: 'b:hub',
    screen: { clip: 'if-fix' },
    ...say('5/عمرو اللي صلّحها', 7),
    live: 'if',
    cue: () => backdrop(10.8),
  },
  // ───────── كل واحد وحلّه
  {
    scene: 'none',
    step: 0,
    part: PART.ways,
    group: 'solutions',
    title: 'كذا حل',
    head: 'نفس المشكلة، كذا حل',
    sub: 'وكلهم صح',
    place: 'b:warehouse',
    pin: 'نفس المهمة',
    screen: {
      parts: [
        { id: 'if-fix', label: 'عمرو: بلوكات، ويستنى', box: { x: 1330, y: 360, w: 545, h: 590 } },
        { id: 'if-code-adult', label: 'مبرمج: كود، ويروح المخزن', box: { x: 1331, y: 362, w: 545, h: 590 } },
      ],
    },
    ...say('6/نفس المشكلة، كذا حل'),
    cue: () => backdrop(11),
  },
  {
    scene: 'none',
    step: 1,
    part: PART.ways,
    group: 'solutions',
    title: 'حل بسيط، وطوّره بعدين',
    sub: 'مش لازم أول حل يبقى الأحسن',
    stages: ['الأول: تستنى', 'وبعدين: تروح المخزن'],
    place: 'b:warehouse',
    screen: { live: { who: 'pro', level: 4, lit: [6, 5] } },
    ...say('6/حل بسيط، وطوّره بعدين', 6),
    cue: () => {
      job(S.haul);
      fullHub('wait', IF_WAIT, 2.2);
      useDeck.setState({ edits: 0 });
      later(8000, () => {
        fullHub('warehouse', IF_WAREHOUSE, 2.2);
        useDeck.setState((s) => ({ edits: s.edits + 1 }));
      });
    },
  },
  {
    scene: 'none',
    step: 2,
    part: PART.ways,
    group: 'solutions',
    title: 'أو حل مثالي من الأول',
    sub: 'زي الشاي: الطريقة ثابتة، والمكان بيتغيّر',
    place: 'b:warehouse',
    screen: { live: { who: 'pro', level: 4, long: true } },
    ...say('6/أو حل مثالي من الأول'),
    cue: () => {
      job(S.haul);
      fullHub('ideal', IDEAL, 1.8);
    },
  },
  {
    scene: 'none',
    step: 3,
    part: PART.ways,
    group: 'solutions',
    title: 'نفس الـif في كل حتة',
    head: 'نفس الـif',
    sub: 'في العربية، وفي عمود النور',
    place: 'b:lamp',
    screen: {
      stack: true,
      parts: [
        { id: 'if-code-adult', label: 'العربية: لو المركز مليان', box: { x: 1331, y: 366, w: 545, h: 236 } },
        {
          id: 'ch4-building-code',
          label: 'عمود النور: لو الدنيا ليل',
          box: { x: 1331, y: 536, w: 545, h: 236 },
        },
      ],
    },
    ...say('6/نفس الـif في عمود النور'),
    cue: () => backdrop(19.5),
  },
  // ───────── واحدة واحدة
  ...LEVELS.map((l, i): Beat => ({
    scene: 'none',
    step: 10 + i,
    part: PART.ways,
    group: 'levels',
    place: 'b:hub',
    pin: i === 0 ? 'من أول كارت' : undefined,
    ...l,
    cue: () => {
      job(S.work, 10);
      cart(`level${i}`, i === 0 ? LOOP : IF_WAIT, 1.8, () => emptyHub());
    },
  })),
  {
    scene: 'none',
    step: 20,
    part: PART.ways,
    group: 'levels',
    title: 'اللعبة بتلاحظ مستواك',
    sub: 'هو يلعب، واللعبة تعرف إمتى جاهز',
    place: 'b:hub',
    screen: { clip: 'level-offer' },
    ...say('7/اللعبة بتلاحظ مستواك'),
    cue: () => backdrop(13),
  },
  // ───────── الفصول
  {
    scene: 'chapters',
    step: 0,
    part: PART.chapters,
    title: 'خريطة الفصول',
    ...say('8/خريطة الفصول', 5),
    cue: () => chapters(0),
  },
  ...([5, 6, 7] as const).map((n): Beat => {
    const p = CHAPTER_PINS[n - 1];
    return {
      scene: 'none',
      step: n,
      part: PART.chapters,
      title: `فصل ${n}`,
      head: p.title,
      sub: p.extra,
      glance: CHAPTER_GLANCE[n],
      place: `p:${n}`,
      pin: `فصل ${n}`,
      live: `ch${n}`,
      screen: { clip: n === 5 ? 'ch5-predict' : n === 6 ? 'ch6-list' : 'ch7-error' },
      ...say(`8/فصل ${n}`, 5),
      cue: () => chapters(n),
    };
  }),
  // ───────── المدينة
  {
    scene: 'city',
    step: 0,
    part: PART.city,
    title: 'من معسكر لمدينة',
    ...say('9/من معسكر لمدينة', 7),
    cue: () => {
      city();
      stage.metroGoal = 1;
      setHour(16.5, 0.7);
      shot({ at: [46, 3, 12], bearing: 46, pitch: 19, distance: 132, fov: 42, time: 3.4, drift: 0.9 });
      cart('ambient', AMBIENT);
    },
  },
  {
    scene: 'none',
    step: 1,
    part: PART.city,
    title: 'بتبنيها بإيدك',
    sub: 'تختار المبنى ومكانه، والعربية تبنيه',
    place: 'b:farm',
    pin: 'نبني هنا',
    screen: { clip: 'build-place' },
    ...say('9/بتبنيها بإيدك', 5),
    cue: () => backdrop(12, [10, 3, 14]),
  },
  {
    scene: 'city',
    step: 2,
    part: PART.city,
    title: 'كل حاجة مربوطة',
    ...say('9/كل حاجة مربوطة', 8),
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
    step: 3,
    part: PART.city,
    title: 'ليل ونهار',
    ...say('9/ليل ونهار', 5),
    cue: () => {
      city();
      stage.hour = 16.4;
      setHour(21.6, 0.62);
      shot({ at: [12, 4, 10], bearing: 52, pitch: 24, distance: 98, fov: 40, time: 2.4, drift: 1 });
      cart('ambient', AMBIENT);
    },
  },
  {
    scene: 'none',
    step: 4,
    part: PART.city,
    title: 'الناس اللي عايشة فيها',
    sub: 'بيتكلموا لوحدهم عن حال المدينة',
    place: 'b:shelter',
    pin: 'وهنا ساكنين',
    screen: { clip: 'settlers-talk' },
    chips: ['عامل', 'مهندس', 'مزارع', 'مستكشف', 'ميكانيكي'],
    ...say('9/الناس اللي عايشة فيها'),
    cue: () => backdrop(9.5, [14, 3, 20]),
  },
  {
    scene: 'none',
    step: 5,
    part: PART.city,
    title: 'وليهم طلبات',
    sub: 'نفس الطلب، بكلام على قد سنك',
    place: 'b:farm',
    pin: 'روث محتاجة مساعدة',
    screen: {
      stack: true,
      parts: [
        { id: 'ruth-ask', label: 'طفل' },
        { id: 'ruth-ask-adult', label: 'كبير' },
      ],
    },
    ...say('9/وليهم طلبات'),
    live: 'lamp',
    cue: () => backdrop(21.5, [12, 3, 20], false),
  },
  {
    scene: 'none',
    step: 6,
    part: PART.city,
    title: 'المكان والكود مع بعض',
    sub: 'تختار المكان، وتكتب الكود',
    place: 'b:farm',
    screen: { clip: 'ruth-solve' },
    ...say('9/المكان والكود مع بعض', 8),
    live: 'lamp',
    cue: () => backdrop(21.5, [12, 3, 20], false),
  },
  {
    scene: 'none',
    step: 7,
    part: PART.city,
    title: 'نوّرت',
    sub: 'والمزرعة رجعت لسرعتها',
    place: 'b:farm',
    screen: { clip: 'ruth-result' },
    ...say('9/نوّرت', 4),
    cue: () => backdrop(21.5, [12, 3, 20]),
  },
  {
    scene: 'none',
    step: 8,
    part: PART.city,
    title: 'استكشف الوادي',
    sub: 'بعربية الاستكشاف، وبنفسك',
    place: 'b:garage',
    pin: 'نخرج بره',
    screen: { clip: 'rover-drive' },
    ...say('9/استكشف الوادي'),
    cue: () => backdrop(9.5, [30, 3, 10]),
  },
  {
    scene: 'none',
    step: 9,
    part: PART.city,
    title: 'ألغاز',
    sub: 'وكل لغز وراه concept',
    place: 'b:generator',
    pin: 'وجواها ألغاز',
    screen: {
      parts: [
        { id: 'ch1-puzzle', label: 'binary', box: { x: 580, y: 270, w: 760, h: 540 } },
        { id: 'generator-puzzle', label: 'logic gates', box: { x: 580, y: 200, w: 760, h: 675 } },
        { id: 'ch8-radio', label: 'encoding', box: { x: 580, y: 312, w: 760, h: 456 } },
      ],
    },
    ...say('9/ألغاز', 5),
    cue: () => backdrop(10),
  },
  // ───────── رحلتي
  {
    scene: 'journey',
    step: 0,
    part: PART.journey,
    title: 'يعرف منين إنه اتعلّم؟',
    group: 'question',
    ...say('10/يعرف منين إنه اتعلّم؟', 10),
    cue: () => backdrop(22.4),
  },
  {
    scene: 'none',
    step: 0,
    part: PART.journey,
    title: 'وصلت لفين؟',
    sub: 'الفصول، والمهارات، واللي محتاج تدريب',
    place: 'b:comms',
    pin: 'شاشة «رحلتي»',
    screen: { clip: 'journey-adult' },
    ...say('10/وصلت لفين؟'),
    live: 'journey',
    cue: () => backdrop(22.4),
  },
  {
    scene: 'none',
    step: 1,
    part: PART.journey,
    title: 'اعتمدت على المساعدة قد إيه؟',
    sub: 'عملتها لوحدي ولا لأ؟',
    place: 'b:comms',
    screen: { clip: 'journey-help' },
    ...say('10/اعتمدت على المساعدة قد إيه؟'),
    live: 'journey',
    cue: () => backdrop(22.4),
  },
  {
    scene: 'none',
    step: 2,
    part: PART.journey,
    title: 'ولو اللاعب طفل',
    sub: 'ملخّص لولي الأمر',
    place: 'b:comms',
    screen: { clip: 'journey-parent' },
    ...say('10/ولو اللاعب طفل'),
    live: 'journey',
    cue: () => backdrop(22.4),
  },
  {
    scene: 'none',
    step: 3,
    part: PART.journey,
    title: 'المدينة نفسها دليل',
    sub: 'دوس على أي عربية، تشوف كودها',
    place: 'b:comms',
    screen: { clip: 'journey-city' },
    ...say('10/المدينة نفسها دليل'),
    live: 'journey',
    cue: () => backdrop(22.4),
  },
  // ───────── جوه HUB
  {
    scene: 'doors',
    step: 0,
    part: PART.inside,
    title: 'جوه HUB',
    ...say('11/جوه HUB', 4),
    cue: inside,
  },
  ...insideBeats().slice(0, STATIONS),
  ...archBeats(),
  ...insideBeats().slice(STATIONS, MODEL),
  {
    scene: 'try',
    step: 0,
    part: PART.inside,
    branch: 'تعالوا نجرّب',
    title: 'تعالوا نجرّب',
    ...say('11/تعالوا نجرّب', 25),
    cue: inside,
  },
  {
    scene: 'inside',
    step: PROOF,
    part: PART.inside,
    branch: 'تعالوا نجرّب',
    title: 'HUB بالأرقام',
    place: 'b:hub',
    ...say('11/HUB بالأرقام', 6),
    cue: inside,
  },
  {
    scene: 'inside',
    step: PROOF + 1,
    part: PART.inside,
    branch: 'الأمان والحدود',
    title: 'الأمان والحدود',
    place: 'b:hub',
    ...say('11/الأمان والحدود', 6),
    cue: inside,
  },
  ...insideBeats().slice(MODEL),
  // ───────── الختام
  {
    scene: 'closing',
    step: 0,
    part: PART.end,
    title: 'نفس صفحة الكورس',
    ...say('12/نفس صفحة الكورس', 5),
    cue: () => night(0),
  },
  {
    scene: 'closing',
    step: 1,
    part: PART.end,
    title: 'واللي جاي',
    ...say('12/واللي جاي', 5),
    cue: () => night(0),
  },
  {
    scene: 'closing',
    step: 2,
    part: PART.end,
    title: 'ماكانتش صعبة',
    ...say('12/ماكانتش صعبة', 5),
    cue: () => night(2),
  },
  {
    scene: 'closing',
    step: 3,
    part: PART.end,
    title: 'شكرًا',
    ...say('12/شكرًا', 5),
    cue: () => {
      night(2);
      stage.signGoal = 1;
      if (stage.sign < 0.5) for (let i = 0; i < 6; i++) later(1000 + i * 160, () => playSound('land', i));
      shot({ ...S.hero, drift: 0.5 });
    },
  },
  // ───────── شرايح احتياطية: من الخريطة (O) بس
  ...['منع الحل', 'نتايج الموديل', 'التكلفة والخصوصية', 'بُنيت بإيه'].map((t, i): Beat => ({
    scene: 'backup',
    step: i,
    part: BACKUP,
    title: `احتياطي: ${t}`,
    seconds: 0,
    notes: ['للأسئلة بس'],
    cue: inside,
  })),
];

export const BRIEF: Beat[] = shorten(FULL, PARTS, BACKUP, spoken);

export const BEATS = SHORT ? BRIEF : FULL;

/** The last beat of the talk; the backup slides after it open only from the overview. */
export const LAST = BEATS.findIndex((b) => b.part === BACKUP) - 1;

export const TOTAL_SECONDS = BEATS.reduce((n, b) => n + b.seconds, 0);

export function forgetProgram(): void {
  program = '';
}
