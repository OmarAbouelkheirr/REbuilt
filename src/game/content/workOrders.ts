/**
 * Work-order engine and template registry (Phase C + Phase E: ط1, ط2, ط3, ط4).
 * Pure TypeScript: no React or Three.js.
 */
import type { AgeBand, LearnerProfile } from '../assistant/profile';
import { WORK_ORDER_AGE_TONES } from './workOrderAgeTones';
import { editorPath, profileRule, type LearningPath } from '../learningPath';
import {
  gradeLampBatteryProgram,
  gradeLampProgram,
  gradeWorkshopProgram,
  type BuildingGradeResult,
} from '../sim/buildingEval';
import { BALANCE, type BuildingType } from '../sim/defs';
import type { GameWorld } from '../sim/world';
import type { VoiceLocale, VoiceSpeaker } from './campVoices';

export type WorkOrderDifficulty = 'kid' | 'blocks' | 'coder';
export type WorkOrderStatus = 'active' | 'solved-preview' | 'completed';
export type WorkOrderPattern = 'observe' | 'compose' | 'predict' | 'debug' | 'decide' | 'new-case';

export interface WorkOrderBlock {
  id: string;
  kind: 'sensor' | 'action';
  icon: string;
  label: { ar: string; en: string };
  code: string;
  /** Optional preset numbers when this block lets the learner pick a threshold (e.g. battery / materials). */
  thresholdOptions?: readonly number[];
  /** Distractor blocks force the learner to pick the right sensor/action rather than clicking blindly. */
  distractor?: boolean;
}

export interface PredictChoice {
  id: string;
  label: { ar: string; en: string };
  /** Short outcome token matched against the preview fixture (e.g. `'ON'`, `'OFF'`, `'CRAFT'`, `'SKIP'`). */
  expected: string;
}

export interface WorkOrderTemplate {
  id: string;
  /** Campaign chapter number ('1'..'9'). */
  chapter: string;
  /** Mandatory requests serve as the final objective of their chapter. */
  mandatory: boolean;
  /** Canonical building introduced or explained by this request. */
  building: BuildingType;
  /** 'intro' introduces a building before it becomes critical; 'explain' reveals a rule once built. */
  kind: 'intro' | 'explain';
  speaker: VoiceSpeaker;
  buildingType: BuildingType;
  concept: 'sequence' | 'conditions' | 'variables' | 'functions' | 'lists' | 'errors' | 'messages' | 'delegation';
  observationId: string;
  patterns: readonly WorkOrderPattern[];
  blocks: readonly WorkOrderBlock[];
  /** Contract pills displayed to coder-level learners alongside the code editor. */
  contractPills: readonly { ar: string; en: string }[];
  predictPrompt?: { ar: string; en: string };
  predictChoices?: readonly PredictChoice[];
  /** Which fixture id corresponds to `predictPrompt` so UI can show guess vs actual preview. */
  predictFixtureId?: string;
  reward: {
    repairKits?: number;
    supplies?: number;
    batteryCapBonusPercent?: number;
    upgradeLabel: { ar: string; en: string };
  };
  realWorld: { ar: string; en: string };
  fallback: {
    kid: { ar: string; en: string };
    adult: { ar: string; en: string };
  };
  celebration: { ar: string; en: string };
  waitingForNight: { ar: string; en: string };
  cooldownSeconds: number;
  nextId?: string;
  eligible: (world: GameWorld) => boolean;
  grade: (source: string, difficulty: WorkOrderDifficulty) => BuildingGradeResult;
}

export interface ActiveWorkOrder {
  id: string;
  status: WorkOrderStatus;
  difficulty: WorkOrderDifficulty;
  startedAt: number;
  solvedAt?: number;
  completedAt?: number;
  rewarded: boolean;
  failedFixtureIds: string[];
  reminderCount: number;
  predictedChoiceId?: string;
  selectedThreshold?: number;
}

export interface AiTraceEntry {
  orderId: string;
  at: number;
  eligibleRules: string[];
  chosenReason: string;
  lineSource: 'llm' | 'fallback';
  validationOk: boolean;
  validationReason: string;
  gradedBy: 'simulation';
  linePreview: string;
}

export interface BeforeAfterSummary {
  orderId: string;
  title: { ar: string; en: string };
  metrics: { label: { ar: string; en: string }; before: string; after: string }[];
  upgradeLabel: { ar: string; en: string };
  completedAt: number;
}

export interface WorkOrderSaveData {
  active: ActiveWorkOrder | null;
  cooldowns: Record<string, number>;
  completedIds?: string[];
  solvedIds?: string[];
}

/** Lighting radius shared with `world.isBuildingLit` (24m). */
const LAMP_LIGHT_RADIUS_SQ = 24 * 24;

function distSq(a: { x: number; z: number }, b: { x: number; z: number }): number {
  const dx = a.x - b.x;
  const dz = a.z - b.z;
  return dx * dx + dz * dz;
}

function learnedConditionals(world: GameWorld): boolean {
  return (
    world.flags.has('used_conditionals') ||
    world.library.has('conditionals') ||
    world.flags.has('taught_conditions')
  );
}

/** Maps the existing adaptive ladder (`learningPath.ts`) + profile to a building work-order tier. */
export function resolveBuildingDifficulty(
  profile: LearnerProfile,
  path?: LearningPath,
  task = 'night-lamp',
): WorkOrderDifficulty {
  const rule = profileRule(profile);
  if (rule.freeSwitch) return 'coder';
  if (path) {
    const res = editorPath(profile, task, path);
    if (res.effectiveLevel >= 4) return 'coder';
    if (res.effectiveLevel === 0) return 'kid';
    if (profile.age_band === 'under_10' && res.effectiveLevel <= 1) return 'kid';
    return 'blocks';
  }
  if (profile.age_band === 'under_10') return 'kid';
  return 'blocks';
}

/** Builds valid REBOOT Script from the kid/blocks card composer choices. */
export function composeBlocksToSource(
  buildingType: BuildingType,
  sensorCode: string,
  thenActionCode: string,
  elseActionCode?: string,
  threshold?: number,
): string {
  const cond =
    threshold !== undefined && sensorCode.includes('{threshold}')
      ? sensorCode.replace('{threshold}', String(threshold))
      : sensorCode;
  if (!cond.trim() || !thenActionCode.trim()) return '';
  if (buildingType === 'workshop') {
    if (elseActionCode && elseActionCode.trim()) {
      return `if ${cond}:\n    ${thenActionCode}\nelse:\n    ${elseActionCode}`;
    }
    return `if ${cond}:\n    ${thenActionCode}`;
  }
  if (elseActionCode && elseActionCode.trim()) {
    return `if ${cond}:\n    ${thenActionCode}\nelse:\n    ${elseActionCode}`;
  }
  return `if ${cond}:\n    ${thenActionCode}`;
}

/** ط1: "الورشة ضلمة" — mandatory first transfer from rover conditions to the Floodlight (Chapter 3). */
export const LAMP_NIGHT_ORDER: WorkOrderTemplate = {
  id: 'lamp-night',
  chapter: '3',
  mandatory: true,
  building: 'lamp',
  kind: 'explain',
  speaker: 'teo',
  buildingType: 'lamp',
  concept: 'conditions',
  observationId: 'dark-workshop',
  patterns: ['observe', 'compose', 'predict'],
  blocks: [
    {
      id: 's-night',
      kind: 'sensor',
      icon: '🌙',
      label: { ar: 'ليل (is_night)', en: 'is_night' },
      code: 'is_night',
    },
    {
      id: 's-day',
      kind: 'sensor',
      icon: '☀️',
      label: { ar: 'نهار (is_day)', en: 'is_day' },
      code: 'is_day',
      distractor: true,
    },
    {
      id: 's-battery',
      kind: 'sensor',
      icon: '🔋',
      label: { ar: 'بطارية < 20%', en: 'battery_percent < 20' },
      code: 'battery_percent < 20',
      distractor: true,
    },
    {
      id: 'a-on',
      kind: 'action',
      icon: '💡',
      label: { ar: 'ولّع (turn on)', en: 'turn on' },
      code: 'turn on',
    },
    {
      id: 'a-off',
      kind: 'action',
      icon: '🌑',
      label: { ar: 'اطفي (turn off)', en: 'turn off' },
      code: 'turn off',
    },
  ],
  contractPills: [
    { ar: 'ولّع بالليل', en: 'ON at night' },
    { ar: 'اطفي بالنهار', en: 'OFF by day' },
    { ar: 'اطفي لو بطارية < 20%', en: 'OFF if battery < 20%' },
  ],
  predictPrompt: {
    ar: 'قبل ما تشغّل: الضهر الكشاف هيعمل إيه؟',
    en: 'Before you run: what will the floodlight do at noon?',
  },
  predictChoices: [
    { id: 'on', label: { ar: '💡 هيولّع', en: '💡 Turn ON' }, expected: 'ON' },
    { id: 'off', label: { ar: '🌑 هيطفي', en: '🌑 Turn OFF' }, expected: 'OFF' },
    { id: 'unsure', label: { ar: '🤔 مش متأكد', en: '🤔 Not sure' }, expected: 'UNSURE' },
  ],
  predictFixtureId: 'day-on',
  reward: {
    repairKits: 2,
    upgradeLabel: {
      ar: 'الورشة بتشتغل 100% بالليل',
      en: 'Workshop runs at 100% at night',
    },
  },
  realWorld: {
    ar: 'زي لمبة السلم اللي فيها حساس ضوء',
    en: 'Like a hallway lamp with a light sensor',
  },
  fallback: {
    kid: {
      ar: 'يا هندسة! الكشاف بيولّع الضهر ويسيبنا في الضلمة بالليل 😩 الشغل نايم.',
      en: 'Chief! The floodlight stays ON at noon and leaves us in the dark at night — work is stuck.',
    },
    adult: {
      ar: 'كشّاف الإضاءة: يشتغل بالليل، ويطفي بالنهار، ويطفي لو البطارية أقل من 20%.',
      en: 'Floodlight control: turn ON at night, OFF by day, and OFF if battery is below 20%.',
    },
  },
  celebration: {
    ar: 'أخيراً شايف المفك! 🔧',
    en: 'Finally I can see my wrench!',
  },
  waitingForNight: {
    ar: 'تمام، هنشوف بالليل 😉',
    en: 'Nice — we will see tonight!',
  },
  cooldownSeconds: BALANCE.dayNightSeconds,
  nextId: 'lamp-battery',
  eligible: (world) => {
    if (!learnedConditionals(world)) return false;
    const lamp = world.buildings.find((b) => b.type === 'lamp' && b.state === 'operational');
    if (world.flags.has('done_conditions') && !world.workOrders.isSolved('lamp-night')) {
      return !lamp || !world.lampHasNightRule(lamp);
    }
    if (!lamp) return false;
    return !world.lampHasNightRule(lamp);
  },
  grade: (source, difficulty) => gradeLampProgram(source, { includeExpert: difficulty === 'coder' }),
};

/** ط2: "النور فصل البطارية" — mandatory battery-bank explain request in Chapter 8. */
export const LAMP_BATTERY_ORDER: WorkOrderTemplate = {
  id: 'lamp-battery',
  chapter: '8',
  mandatory: true,
  building: 'substation',
  kind: 'explain',
  speaker: 'teo',
  buildingType: 'lamp',
  concept: 'conditions',
  observationId: 'lamp-battery-low',
  patterns: ['new-case', 'decide', 'predict'],
  blocks: [
    {
      id: 's-night-bat',
      kind: 'sensor',
      icon: '🌙🔋',
      label: { ar: 'ليل والبطارية ≥ الحد', en: 'is_night and battery_percent >= N' },
      code: 'is_night and battery_percent >= {threshold}',
      thresholdOptions: [10, 20, 30, 40],
    },
    {
      id: 's-night-only',
      kind: 'sensor',
      icon: '🌙',
      label: { ar: 'ليل بس (is_night)', en: 'is_night only' },
      code: 'is_night',
      distractor: true,
    },
    {
      id: 's-materials',
      kind: 'sensor',
      icon: '🧱',
      label: { ar: 'مواد > 10', en: 'materials > 10' },
      code: 'materials > 10',
      distractor: true,
    },
    {
      id: 'a-on',
      kind: 'action',
      icon: '💡',
      label: { ar: 'ولّع (turn on)', en: 'turn on' },
      code: 'turn on',
    },
    {
      id: 'a-off',
      kind: 'action',
      icon: '🌑',
      label: { ar: 'اطفي (turn off)', en: 'turn off' },
      code: 'turn off',
    },
  ],
  contractPills: [
    { ar: 'ليل + بطارية 50% ← ولّع', en: 'Night + 50% → ON' },
    { ar: 'ليل + بطارية 5% ← اطفي', en: 'Night + 5% → OFF' },
    { ar: 'نهار ← اطفي', en: 'Day → OFF' },
  ],
  predictPrompt: {
    ar: 'لو الليل شغّال والبطارية 5%، الكشاف هيعمل إيه؟',
    en: 'If it is night and battery is 5%, what will the floodlight do?',
  },
  predictChoices: [
    {
      id: 'off',
      label: { ar: '🌑 هيطفي لحماية البطارية', en: '🌑 Turn OFF to save battery' },
      expected: 'OFF',
    },
    { id: 'on', label: { ar: '💡 هيفضل منوّر', en: '💡 Stay ON' }, expected: 'ON' },
  ],
  predictFixtureId: 'night-bat-5',
  reward: {
    batteryCapBonusPercent: 10,
    upgradeLabel: {
      ar: 'ترقية البطارية (+10% سعة)',
      en: 'Battery capacity +10%',
    },
  },
  realWorld: {
    ar: 'زي جهاز الـ UPS اللي بيقفل الحاجات اللي مش مهمة لما البطارية تقل',
    en: 'Like a UPS shutting off non-essential loads on low battery',
  },
  fallback: {
    kid: {
      ar: 'الكشاف شغّال طول الليل والبطارية قربت تخلص! إمتى نطفي حتى لو ليل؟',
      en: 'The floodlight stayed ON and drained our battery! At what % should we turn it off even at night?',
    },
    adult: {
      ar: 'حماية بطارية الكشّاف: يشتغل بالليل لما البطارية >= 10..40%، ويطفي عند 5%، ويطفي بالنهار.',
      en: 'Floodlight battery guard: turn ON at night when battery >= 10..40%, OFF at 5%, and OFF by day.',
    },
  },
  celebration: {
    ar: 'البطارية في أمان! رقّيت السعة +10% 🔋',
    en: 'Battery is safe! Upgraded capacity +10%.',
  },
  waitingForNight: {
    ar: 'تمام، هنشوف البطارية بالليل 😉',
    en: 'Nice — we will watch the battery tonight!',
  },
  cooldownSeconds: BALANCE.dayNightSeconds,
  nextId: 'farm-night-light',
  eligible: (world) => {
    if (!world.workOrders.isSolved('lamp-night')) return false;
    if (world.workOrders.isSolved('lamp-battery')) return false;
    if (world.flags.has('done_nadia-dawn')) return true;
    const lamp = world.buildings.find((b) => b.type === 'lamp' && b.state === 'operational');
    if (!lamp) return false;
    if (world.power.batteryCap <= 0) return false;
    if ((world.power.batteryStored / world.power.batteryCap) * 100 >= 20) return false;
    // Coders who already solved the battery edge in ط1 skip straight past this.
    return !lamp.codeSource || !gradeLampBatteryProgram(lamp.codeSource).ok;
  },
  grade: (source) => gradeLampBatteryProgram(source),
};

/** ط3: "الزرع بيقف بالليل" — mandatory Hydro Farm explain request in Chapter 4. */
export const FARM_NIGHT_LIGHT_ORDER: WorkOrderTemplate = {
  id: 'farm-night-light',
  chapter: '4',
  mandatory: true,
  building: 'farm',
  kind: 'explain',
  speaker: 'ruth',
  buildingType: 'lamp',
  concept: 'conditions',
  observationId: 'dark-farm',
  patterns: ['observe', 'compose'],
  blocks: LAMP_NIGHT_ORDER.blocks,
  contractPills: [
    { ar: 'كشاف جنب المزرعة (≤ 24م)', en: 'Floodlight near Farm (≤ 24m)' },
    { ar: 'ولّع بالليل · اطفي بالنهار', en: 'ON at night · OFF by day' },
  ],
  predictPrompt: {
    ar: 'لما المزرعة تنوّر بالليل، إنتاج الأكل هيبقى كام؟',
    en: 'When the farm is lit at night, what happens to food output?',
  },
  predictChoices: [
    { id: 'full', label: { ar: '🌱 هيرجع 100%', en: '🌱 Back to 100%' }, expected: 'ON' },
    { id: 'half', label: { ar: '🌑 هيفضل 50%', en: '🌑 Stays 50%' }, expected: 'OFF' },
  ],
  predictFixtureId: 'night-off',
  reward: {
    supplies: 10,
    upgradeLabel: {
      ar: 'إنتاج المزرعة 100% بالليل (+10 أكل)',
      en: 'Farm runs at 100% at night (+10 supplies)',
    },
  },
  realWorld: {
    ar: 'زي الصوب الزراعية اللي فيها إضاءة بالليل عشان الزرع مايقفش',
    en: 'Like greenhouses using grow lights so crops keep growing at night',
  },
  fallback: {
    kid: {
      ar: 'يا بطل، الزرع بيقف بالليل… الناس هتجوع 🥺 حط كشاف جنب المزرعة وبرمجه زي ما عملت!',
      en: 'Chief, crops crawl at night in the dark! Put a floodlight near the farm with a night rule.',
    },
    adult: {
      ar: 'نور المزرعة: ابني وبرمج كشّاف إضاءة في حدود 24 متر من المزرعة المائية عشان يشتغل بالليل ويطفي بالنهار.',
      en: 'Farm lighting: place and program a floodlight within 24m of the Hydro Farm so it turns ON at night and OFF by day.',
    },
  },
  celebration: {
    ar: 'الزرع صحصح والمخزن بيتملي! 🌱',
    en: 'The crops are thriving again! +10 supplies.',
  },
  waitingForNight: {
    ar: 'تمام، هنشوف المزرعة لما الليل ييجي 😉',
    en: 'Great — we will check the farm at nightfall!',
  },
  cooldownSeconds: BALANCE.dayNightSeconds,
  nextId: 'workshop-materials',
  eligible: (world) => {
    if (!world.workOrders.isSolved('lamp-night')) return false;
    if (world.workOrders.isSolved('farm-night-light')) return false;
    // Do not offer before the Floodlight step so it does not hijack the HUD during earlier Ch4 objectives (F11).
    if (!world.flags.has('done_night-lamp')) return false;
    const farm = world.buildings.find((b) => b.type === 'farm' && b.state === 'operational');
    if (!farm) return false;
    return true;
  },
  grade: (source, difficulty) => gradeLampProgram(source, { includeExpert: difficulty === 'coder' }),
};

/** ط4: نقاش مارا وتيو — optional Workshop explain request in Chapter 4. */
export const WORKSHOP_MATERIALS_ORDER: WorkOrderTemplate = {
  id: 'workshop-materials',
  chapter: '4',
  mandatory: false,
  building: 'workshop',
  kind: 'explain',
  speaker: 'mara',
  buildingType: 'workshop',
  concept: 'variables',
  observationId: 'workshop-debate',
  patterns: ['decide', 'compose', 'predict'],
  blocks: [
    {
      id: 's-mat-gt',
      kind: 'sensor',
      icon: '🧱',
      label: { ar: 'مواد > الحد', en: 'materials > N' },
      code: 'materials > {threshold}',
      thresholdOptions: [10, 15, 20],
    },
    {
      id: 's-night-d',
      kind: 'sensor',
      icon: '🌙',
      label: { ar: 'ليل (is_night)', en: 'is_night' },
      code: 'is_night',
      distractor: true,
    },
    {
      id: 's-bat-d',
      kind: 'sensor',
      icon: '🔋',
      label: { ar: 'بطارية ≥ 20%', en: 'battery_percent >= 20' },
      code: 'battery_percent >= 20',
      distractor: true,
    },
    {
      id: 'a-craft',
      kind: 'action',
      icon: '🧰',
      label: { ar: 'اصنع عدة تصليح', en: 'craft repair kit' },
      code: 'craft repair kit',
    },
    {
      id: 'a-say-d',
      kind: 'action',
      icon: '💬',
      label: { ar: 'قول رسالة بس', en: 'say "ok"' },
      code: 'say "ok"',
      distractor: true,
    },
  ],
  contractPills: [
    { ar: 'مواد 30 ← تصنع', en: 'Materials 30 → craft' },
    { ar: 'مواد 5 ← ماتصنعش', en: 'Materials 5 → skip' },
    { ar: 'عُدد 6 ← ماتصنعش', en: 'Repair kits 6 → skip (kits < 4)' },
  ],
  predictPrompt: {
    ar: 'لو المواد 5 بس، الورشة هتعمل إيه؟',
    en: 'If materials drop to 5, what will the workshop do?',
  },
  predictChoices: [
    { id: 'skip', label: { ar: '✋ هتستنى وماتصنعش', en: '✋ Wait and skip crafting' }, expected: 'SKIP' },
    { id: 'craft', label: { ar: '🧰 هتصنع برضه', en: '🧰 Craft anyway' }, expected: 'CRAFT' },
  ],
  predictFixtureId: 'mat-5',
  reward: {
    supplies: 5,
    upgradeLabel: {
      ar: 'توازن المواد بين الشيلتر والورشة',
      en: 'Balanced materials between Shelter and Workshop',
    },
  },
  realWorld: {
    ar: 'زي المحل اللي مابيبيعش آخر 10 كراتين عشان مايفضاش',
    en: 'Like a store keeping a safety reserve of its last 10 boxes',
  },
  fallback: {
    kid: {
      ar: 'مارا: الورشة بتاكل كل المواد! تيو: ومن غير عُدد العربيات هتعطل! اختار حدّ للمواد.',
      en: 'Mara: The workshop eats all materials! Teo: Without kits carts break! Pick a materials threshold.',
    },
    adult: {
      ar: 'حماية الورشة: اصنع طقم تصليح بس لما المواد تزيد عن الحد المطلوب وتكون الأطقم أقل من 4.',
      en: 'Workshop guard: craft a repair kit only when materials are above the threshold and kits are under 4.',
    },
  },
  celebration: {
    ar: 'مارا وتيو اتفقوا أخيراً! المواد في أمان 🛠️',
    en: 'Mara and Teo finally agree — materials are balanced!',
  },
  waitingForNight: {
    ar: 'تمام، هنشوف الورشة في الدورة الجاية.',
    en: 'Nice — we will see the workshop on its next cycle.',
  },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (world) => {
    if (!learnedConditionals(world)) return false;
    const ws = world.buildings.find((b) => b.type === 'workshop' && b.state === 'operational');
    if (!ws) return false;
    return !ws.codeSource || !gradeWorkshopProgram(ws.codeSource).ok;
  },
  grade: (source, difficulty) => gradeWorkshopProgram(source, { includeExpert: difficulty === 'coder' }),
};

import {
  FARM_ROUTE_ORDER,
  GEN_STARTUP_ORDER,
  NADIA_EXPLORE_ORDER,
  PUMP_POWER_ORDER,
  PUMP_SITE_ORDER,
  SITE_LIST_ORDER,
  TRIP_COUNTER_ORDER,
  TWO_CARTS_ORDER,
  TWO_SITES_ORDER,
  WAREHOUSE_CALL_ORDER,
  WAREHOUSE_FULL_ORDER,
} from './workOrderCatalog';

export {
  FARM_ROUTE_ORDER,
  GEN_STARTUP_ORDER,
  NADIA_EXPLORE_ORDER,
  PUMP_POWER_ORDER,
  PUMP_SITE_ORDER,
  SITE_LIST_ORDER,
  TRIP_COUNTER_ORDER,
  TWO_CARTS_ORDER,
  TWO_SITES_ORDER,
  WAREHOUSE_CALL_ORDER,
  WAREHOUSE_FULL_ORDER,
};

export const WORK_ORDER_TEMPLATES: readonly WorkOrderTemplate[] = [
  PUMP_SITE_ORDER,
  TWO_SITES_ORDER,
  LAMP_NIGHT_ORDER,
  TRIP_COUNTER_ORDER,
  FARM_NIGHT_LIGHT_ORDER,
  WORKSHOP_MATERIALS_ORDER,
  FARM_ROUTE_ORDER,
  TWO_CARTS_ORDER,
  PUMP_POWER_ORDER,
  SITE_LIST_ORDER,
  WAREHOUSE_FULL_ORDER,
  LAMP_BATTERY_ORDER,
  WAREHOUSE_CALL_ORDER,
  NADIA_EXPLORE_ORDER,
] as const;

export function getMandatoryOrderForChapter(chapter: string): WorkOrderTemplate | undefined {
  return WORK_ORDER_TEMPLATES.find((t) => t.chapter === chapter && t.mandatory);
}

export function getOrdersForChapter(chapter: string): readonly WorkOrderTemplate[] {
  return WORK_ORDER_TEMPLATES.filter((t) => t.chapter === chapter);
}

export function getWorkOrderTemplate(id: string): WorkOrderTemplate | undefined {
  return WORK_ORDER_TEMPLATES.find((t) => t.id === id);
}

export function getWorkOrderFallbackText(
  template: WorkOrderTemplate,
  difficulty: WorkOrderDifficulty,
  locale: VoiceLocale,
  ageBand?: AgeBand | null,
): string {
  if (ageBand) {
    const aged = WORK_ORDER_AGE_TONES[template.id]?.[ageBand]?.[locale];
    if (aged) return aged;
  }
  const bucket = difficulty === 'kid' ? template.fallback.kid : template.fallback.adult;
  return bucket[locale];
}

/** Work orders solved in Cart-1's code editor rather than a building's own terminal. */
const CART_WORK_ORDER_IDS = new Set<string>([
  'pump-site',
  'two-sites',
  'trip-counter',
  'food-flow',
  'two-carts',
  'site-list',
  'warehouse-full',
  'warehouse-call',
]);

export function isCartWorkOrder(tpl: WorkOrderTemplate | undefined): boolean {
  return Boolean(tpl && CART_WORK_ORDER_IDS.has(tpl.id));
}

/** Finds the best matching active work order template for a building type (if any). */
export function getActiveOrderForBuilding(
  mgr: WorkOrderManager,
  buildingType: BuildingType,
): WorkOrderTemplate | undefined {
  const tpl = mgr.getTemplate();
  if (tpl && !isCartWorkOrder(tpl) && tpl.buildingType === buildingType) return tpl;
  return undefined;
}

/**
 * Pure manager keeping at most one active work order, tracking preview grading,
 * and granting each reward once when the real in-game payoff happens.
 */
export class WorkOrderManager {
  active: ActiveWorkOrder | null = null;
  private cooldowns: Record<string, number> = {};
  private completedIds = new Set<string>();
  private solvedIds = new Set<string>();
  aiTrace: AiTraceEntry[] = [];
  lastBeforeAfter: BeforeAfterSummary | null = null;

  getTemplate(): WorkOrderTemplate | undefined {
    return this.active ? getWorkOrderTemplate(this.active.id) : undefined;
  }

  getTrace(): readonly AiTraceEntry[] {
    return this.aiTrace;
  }

  updateTraceLine(
    orderId: string,
    update: { lineSource: 'llm' | 'fallback'; validationOk: boolean; validationReason: string; linePreview: string },
  ): void {
    for (let i = this.aiTrace.length - 1; i >= 0; i--) {
      if (this.aiTrace[i].orderId === orderId) {
        this.aiTrace[i] = { ...this.aiTrace[i], ...update };
        return;
      }
    }
  }

  private describeEligibility(world: GameWorld, tpl: WorkOrderTemplate): { rules: string[]; reason: string } {
    const rules: string[] = [];
    if (tpl.concept === 'conditions') rules.push('learned_conditionals');
    if (tpl.observationId) rules.push(`observation:${tpl.observationId}`);
    if (world.buildings.some((b) => b.type === tpl.buildingType && b.state === 'operational')) {
      rules.push(`has_operational_${tpl.buildingType}`);
    }
    if (tpl.id === 'lamp-battery') rules.push('completed:lamp-night', 'battery_below_20%');
    if (tpl.id === 'farm-night-light') rules.push('completed:lamp-night', 'farm_unlit_at_night');
    if (tpl.id === 'workshop-materials') rules.push('workshop_needs_materials_guard');
    const eligibleCount = WORK_ORDER_TEMPLATES.filter((t) => t.eligible(world)).length;
    const reason =
      eligibleCount > 1
        ? `Triggered by ${tpl.observationId}; prioritized among ${eligibleCount} eligible orders.`
        : `Triggered by ${tpl.observationId}; only eligible order.`;
    return { rules, reason };
  }

  isCompleted(id: string): boolean {
    return this.completedIds.has(id) || (this.active?.id === id && this.active.status === 'completed');
  }

  /** True once an order has passed isolated preview grading (`solved-preview`) or finished live (`completed`). */
  isSolved(id: string): boolean {
    return (
      this.completedIds.has(id) ||
      this.solvedIds.has(id) ||
      (this.active?.id === id && (this.active.status === 'solved-preview' || this.active.status === 'completed'))
    );
  }

  /** Starts an eligible template if no work order is currently active (a `solved-preview` or optional order may be superseded by a mandatory order). */
  offer(
    world: GameWorld,
    templateId: string,
    difficulty: WorkOrderDifficulty = 'blocks',
  ): ActiveWorkOrder | null {
    const tpl = getWorkOrderTemplate(templateId);
    if (!tpl) return null;
    if (this.active && this.active.status === 'active') {
      const currentTpl = getWorkOrderTemplate(this.active.id);
      const canSupersede = Boolean(tpl.mandatory && currentTpl && !currentTpl.mandatory);
      if (!canSupersede) return this.active;
    }
    if (this.active && this.active.status === 'solved-preview' && this.active.id === templateId) {
      return this.active;
    }
    const readyAt = this.cooldowns[tpl.id] ?? -Infinity;
    if (world.time < readyAt) return null;
    if (!tpl.eligible(world)) return null;

    this.active = {
      id: tpl.id,
      status: 'active',
      difficulty,
      startedAt: world.time,
      rewarded: false,
      failedFixtureIds: [],
      reminderCount: 0,
    };
    const { rules, reason } = this.describeEligibility(world, tpl);
    this.aiTrace = [
      ...this.aiTrace.slice(-19),
      {
        orderId: tpl.id,
        at: world.time,
        eligibleRules: rules,
        chosenReason: reason,
        lineSource: 'fallback',
        validationOk: true,
        validationReason: 'offline_fallback_initial',
        gradedBy: 'simulation',
        linePreview: getWorkOrderFallbackText(
          tpl,
          difficulty,
          world.voiceContext.locale ?? 'en',
          world.voiceContext.ageBand,
        ),
      },
    ];
    return this.active;
  }

  /** Records the player's pre-run prediction without penalty for wrong guesses. */
  recordPrediction(choiceId: string): void {
    if (this.active) this.active.predictedChoiceId = choiceId;
  }

  /** Records the player's chosen threshold (for ط2 battery or ط4 materials). */
  recordThreshold(value: number): void {
    if (this.active) this.active.selectedThreshold = value;
  }

  /** Grades the player's code for the active work order without advancing game time. */
  gradeActive(world: GameWorld, source: string): BuildingGradeResult | null {
    if (!this.active) return null;
    const tpl = getWorkOrderTemplate(this.active.id);
    if (!tpl) return null;
    const result = tpl.grade(source, this.active.difficulty);
    if (tpl.id === 'farm-night-light') {
      const farm = world.buildings.find((b) => b.type === 'farm' && b.state === 'operational');
      const nearLamp =
        farm !== undefined &&
        world.buildings.some(
          (b) => b.type === 'lamp' && b.state === 'operational' && distSq(b, farm) <= LAMP_LIGHT_RADIUS_SQ,
        );
      if (!nearLamp) {
        result.fixtures.push({
          id: 'near-farm',
          label: { ar: 'كشاف جنب المزرعة (≤ 24م)', en: 'Floodlight within 24m of Hydro Farm' },
          isNight: true,
          batteryPercent: 80,
          startOn: false,
          expectedOn: true,
          actualOn: false,
          pass: false,
        });
        result.failedIds.push('near-farm');
        result.ok = false;
      }
    }
    this.active.failedFixtureIds = [...result.failedIds];
    if (result.ok) {
      this.solvedIds.add(this.active.id);
      if (this.active.status === 'active') {
        this.active.status = 'solved-preview';
        this.active.solvedAt = world.time;
      }
    }
    return result;
  }

  private completeActive(
    world: GameWorld,
    tpl: WorkOrderTemplate,
    buildingId: string,
    locale: VoiceLocale,
  ): { orderId: string; speaker: VoiceSpeaker; buildingId: string; celebrationText: string } {
    this.active!.status = 'completed';
    this.active!.completedAt = world.time;
    this.completedIds.add(tpl.id);
    this.solvedIds.add(tpl.id);
    this.cooldowns[tpl.id] = world.time + tpl.cooldownSeconds;
    if (!this.active!.rewarded) {
      this.active!.rewarded = true;
      const parts: string[] = [];
      if (tpl.reward.repairKits) {
        world.depositToPreferred('repairKits', tpl.reward.repairKits);
        parts.push(`+${tpl.reward.repairKits} Repair Kits`);
      }
      if (tpl.reward.supplies) {
        world.depositToPreferred('supplies', tpl.reward.supplies);
        parts.push(`+${tpl.reward.supplies} Supplies`);
      }
      if (tpl.reward.batteryCapBonusPercent) {
        world.batteryCapBonus += tpl.reward.batteryCapBonusPercent / 100;
        world.updatePower(0);
        parts.push(`Battery capacity +${tpl.reward.batteryCapBonusPercent}%`);
      }
      world.addLog(
        'Work Order',
        'system',
        `Completed ${tpl.id}${parts.length > 0 ? `: ${parts.join(', ')}` : ''}.`,
        'info',
      );
    }
    const wastedLightHrs = Number((world.lampWastedDaySeconds / 3600).toFixed(1));
    const metrics: BeforeAfterSummary['metrics'] =
      tpl.id === 'lamp-night'
        ? [
            {
              label: { ar: 'ساعات نور مهدرة بالنهار', en: 'Wasted day light-hours' },
              before: `${wastedLightHrs} h`,
              after: '0 h',
            },
            {
              label: { ar: 'سرعة الورشة بالليل', en: 'Workshop night speed' },
              before: '50%',
              after: '100%',
            },
          ]
        : tpl.id === 'lamp-battery'
          ? [
              {
                label: { ar: 'سعة البطارية', en: 'Battery capacity' },
                before: '100%',
                after: '110%',
              },
              {
                label: { ar: 'حماية البطارية', en: 'Low-battery guard' },
                before: 'OFF',
                after: 'ON',
              },
            ]
          : tpl.id === 'farm-night-light'
            ? [
                {
                  label: { ar: 'إنتاج المزرعة بالليل', en: 'Farm night output' },
                  before: '50%',
                  after: '100%',
                },
                {
                  label: { ar: 'أكل مكافأة', en: 'Reward supplies' },
                  before: '0',
                  after: '+10',
                },
              ]
            : [
                {
                  label: { ar: 'حماية المواد', en: 'Materials guard' },
                  before: 'OFF',
                  after: 'ON',
                },
                {
                  label: { ar: 'توازن الشيلتر والورشة', en: 'Shelter / Workshop balance' },
                  before: 'Unchecked',
                  after: 'Guarded',
                },
              ];
    this.lastBeforeAfter = {
      orderId: tpl.id,
      title:
        tpl.id === 'lamp-night'
          ? { ar: 'الورشة نوّرت بالليل!', en: 'Workshop Lit at Night!' }
          : tpl.id === 'lamp-battery'
            ? { ar: 'البطارية في أمان!', en: 'Battery Protected!' }
            : tpl.id === 'farm-night-light'
              ? { ar: 'المزرعة بتنتج بالليل!', en: 'Farm Lit at Night!' }
              : { ar: 'المواد متوازنة!', en: 'Materials Balanced!' },
      metrics,
      upgradeLabel: tpl.reward.upgradeLabel,
      completedAt: world.time,
    };
    return {
      orderId: tpl.id,
      speaker: tpl.speaker,
      buildingId,
      celebrationText: tpl.celebration[locale],
    };
  }

  /**
   * Checks whether the real in-game payoff has occurred for a solved-preview order.
   * No fast-forward: waits for actual night / real crafting cycle in the simulation.
   */
  checkLivePayoff(
    world: GameWorld,
    locale: VoiceLocale = 'en',
  ): { orderId: string; speaker: VoiceSpeaker; buildingId: string; celebrationText: string } | null {
    if (!this.active || this.active.status !== 'solved-preview') return null;
    const tpl = getWorkOrderTemplate(this.active.id);
    if (!tpl) return null;

    if (tpl.id === 'lamp-night') {
      if (!world.isNightNow()) return null;
      const lamp = world.buildings.find(
        (b) => b.type === 'lamp' && b.state === 'operational' && !b.switchedOff && world.lampHasNightRule(b),
      );
      if (!lamp) return null;
      return this.completeActive(world, tpl, lamp.id, locale);
    }

    if (tpl.id === 'lamp-battery') {
      if (!world.isNightNow()) return null;
      const lamp = world.buildings.find(
        (b) =>
          b.type === 'lamp' &&
          b.state === 'operational' &&
          Boolean(b.codeSource) &&
          gradeLampBatteryProgram(b.codeSource!).ok,
      );
      if (!lamp) return null;
      return this.completeActive(world, tpl, lamp.id, locale);
    }

    if (tpl.id === 'farm-night-light') {
      if (!world.isNightNow()) return null;
      const farm = world.buildings.find((b) => b.type === 'farm' && b.state === 'operational');
      if (!farm) return null;
      const lamp = world.buildings.find(
        (b) =>
          b.type === 'lamp' &&
          b.state === 'operational' &&
          !b.switchedOff &&
          distSq(b, farm) <= LAMP_LIGHT_RADIUS_SQ &&
          world.lampHasNightRule(b),
      );
      if (!lamp) return null;
      return this.completeActive(world, tpl, lamp.id, locale);
    }

    if (tpl.id === 'workshop-materials') {
      const ws = world.buildings.find(
        (b) =>
          b.type === 'workshop' &&
          b.state === 'operational' &&
          Boolean(b.codeSource) &&
          gradeWorkshopProgram(b.codeSource!, { includeExpert: this.active!.difficulty === 'coder' }).ok,
      );
      if (!ws) return null;
      return this.completeActive(world, tpl, ws.id, locale);
    }

    return null;
  }

  serialize(): WorkOrderSaveData {
    return {
      active: this.active ? { ...this.active, failedFixtureIds: [...this.active.failedFixtureIds] } : null,
      cooldowns: { ...this.cooldowns },
      completedIds: [...this.completedIds],
      solvedIds: [...this.solvedIds],
    };
  }

  restore(data: WorkOrderSaveData | undefined): void {
    if (!data) return;
    this.active = data.active
      ? { ...data.active, failedFixtureIds: [...(data.active.failedFixtureIds ?? [])] }
      : null;
    this.cooldowns = { ...(data.cooldowns ?? {}) };
    this.completedIds = new Set(data.completedIds ?? []);
    this.solvedIds = new Set(data.solvedIds ?? []);
    if (this.active?.status === 'completed') {
      this.completedIds.add(this.active.id);
      this.solvedIds.add(this.active.id);
    } else if (this.active?.status === 'solved-preview') {
      this.solvedIds.add(this.active.id);
    }
  }
}
