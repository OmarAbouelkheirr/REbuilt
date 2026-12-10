/**
 * Arabic copy for the parent report: skills, home activities, code glosses, and the offline paragraph.
 * No React and no Three.js.
 */
import type { ErrorCategory } from './learningJournal';

export type SkillLevel = 'upcoming' | 'learned' | 'independent';

export interface SkillDef {
  id: string;
  concept: string;
  titleAr: string;
  detailAr: string;
  teachMissionId: string;
  /** World flag set when the player has used the skill. */
  usedFlag?: string;
  /** Flags that count as using the skill on their own. */
  independentFlags?: string[];
}

export const SKILLS: readonly SkillDef[] = [
  {
    id: 'sequence',
    concept: 'sequence',
    titleAr: 'ترتيب الخطوات',
    detailAr: 'بيرتّب خطوات الماكينة بالترتيب الصح عشان تنجز المهمة',
    teachMissionId: '3',
    usedFlag: 'used_sequence',
  },
  {
    id: 'loops',
    concept: 'loops',
    titleAr: 'التكرار',
    detailAr: 'بيخلي الماكينة تكرر شغلها من غير ما يكتب نفس الخطوة كذا مرة',
    teachMissionId: '4',
    usedFlag: 'used_loops',
  },
  {
    id: 'variables',
    concept: 'variables',
    titleAr: 'المتغيرات',
    detailAr: 'بيحفظ الأرقام والأسماء في مكان مسمّى عشان يستخدمها بعدين',
    teachMissionId: '4',
    usedFlag: 'used_variables',
  },
  {
    id: 'conditionals',
    concept: 'conditionals',
    titleAr: 'الشروط',
    detailAr: 'بيخلي الماكينة تاخد قرار: لو حصل كذا اعمل كذا',
    teachMissionId: '4',
    usedFlag: 'used_conditionals',
  },
  {
    id: 'building-code',
    concept: 'building-code',
    titleAr: 'برمجة المباني',
    detailAr: 'بيبرمج المباني تشتغل وتنتج لوحدها',
    teachMissionId: '6',
    usedFlag: 'programmed_building',
  },
  {
    id: 'functions',
    concept: 'functions',
    titleAr: 'الدوال',
    detailAr: 'بيجمع خطوات متكررة في أمر واحد جديد يعيد استخدامه',
    teachMissionId: '6',
    usedFlag: 'used_functions',
  },
  {
    id: 'lists',
    concept: 'lists',
    titleAr: 'القوائم',
    detailAr: 'بيتعامل مع مجموعة أماكن أو حاجات مرة واحدة في قائمة',
    teachMissionId: '7',
    usedFlag: 'used_lists',
  },
  {
    id: 'errors',
    concept: 'errors',
    titleAr: 'التعامل مع الأخطاء',
    detailAr: 'بيكتب خطة بديلة عشان الماكينة ما تقفش لو حصلت مشكلة',
    teachMissionId: '8',
    usedFlag: 'used_errors',
    independentFlags: ['caught_runtime_error', 'recovered_delivery'],
  },
  {
    id: 'messages',
    concept: 'messages',
    titleAr: 'الرسائل والتنسيق',
    detailAr: 'بيخلي الماكينات تتواصل مع بعض وتشتغل كفريق',
    teachMissionId: 'radio',
    usedFlag: 'used_messages',
  },
  {
    id: 'debugging',
    concept: 'debugging',
    titleAr: 'التتبع وحل المشكلات',
    detailAr: 'بيراقب شغل الماكينة ويكتشف مكان الغلط ويصلّحه',
    teachMissionId: 'logs',
    usedFlag: 'used_step',
    independentFlags: ['caught_runtime_error', 'recovered_delivery'],
  },
];

export type ActivityKey = ErrorCategory | 'conditionals' | 'loops' | 'general';

export interface HomeActivity {
  titleAr: string;
  confuseAr: string;
  activityAr: string;
}

export const HOME_ACTIVITIES: Record<ActivityKey, HomeActivity> = {
  indentation: {
    titleAr: 'المسافات والترتيب',
    confuseAr: 'ترتيب السطور والمسافات اللي بتقول للماكينة إيه جوا إيه',
    activityAr: 'رتّبوا خطوات سندوتش بالتفصيل: العيش، وبعدين الحشو، وبعدين الغطا. كل خطوة تحت اللي فاتت.',
  },
  syntax: {
    titleAr: 'شكل الأمر',
    confuseAr: 'كتابة الأمر بالشكل الكامل اللي الماكينة بتستناه',
    activityAr: 'لعبة «كمّل الجملة»: حد يقول بداية أمر زي «حط التفاح…» والتاني يكمله لحد ما يبقى جملة تامة.',
  },
  unknown_place: {
    titleAr: 'اسم المكان',
    confuseAr: 'إن المكان لازم يتسمّى بنفس الاسم الموجود في الوادي',
    activityAr: 'لعبة الأماكن: قبل ما تمشوا لأوضة، قولوا اسمها بصوت واضح. لو الاسم غلط، ارجعوا وسمّوها تاني.',
  },
  storage_full: {
    titleAr: 'المكان مليان',
    confuseAr: 'إن العلبة لما تتملى لازم الخطة تروح لمكان تاني',
    activityAr: 'علبة مليانة على الترابيزة: لما تتملى، اختاروا علبة تانية فاضية قبل ما تكملوا الرص.',
  },
  runtime: {
    titleAr: 'الماكينة وقفت وهي شغالة',
    confuseAr: 'إن الخطة تحتاج سطر بديل لما حاجة تحصل والماكينة شغالة',
    activityAr: 'لو الكوباية وقعت والمايه اتكبت، اتفقوا على خطة بديلة جاهزة: نجيب فوطة، وبعدين نكمّل.',
  },
  conditionals: {
    titleAr: 'الشروط',
    confuseAr: 'قرار «لو حصل كذا اعمل كذا»',
    activityAr: 'لعبة الإشارة: لو قلت أحمر اقعد، لو أخضر قوم. غيّروا الإشارة وخليهم يختاروا الحركة الصح.',
  },
  loops: {
    titleAr: 'التكرار',
    confuseAr: 'تكرار نفس الشغل من غير ما الجملة تتقال كل مرة',
    activityAr: 'صفوا روتين تجهيز الشنطة مرة واحدة، وبعدين قولوا «كرّر الخطوات دي 5 مرات» بدل ما تعيدوا الجملة.',
  },
  general: {
    titleAr: 'لسه مفيش حاجة متكررة',
    confuseAr: 'لسه مفيش خطأ بيتكرر. ده شيء كويس',
    activityAr: 'احكوا مع بعض إزاي بتعملوا حاجة بسيطة في البيت، خطوة ورا خطوة، من غير كمبيوتر.',
  },
};

const MISTAKE_KEYWORDS: Array<{ key: ActivityKey; pattern: RegExp }> = [
  { key: 'indentation', pattern: /indent|مساف|ترتيب السطور|spaces/i },
  { key: 'unknown_place', pattern: /place|مكان|اسم المكان/i },
  { key: 'storage_full', pattern: /full|storage|مليان|علبة/i },
  { key: 'conditionals', pattern: /condition|if\b|else|شرط|قرار/i },
  { key: 'loops', pattern: /loop|repeat|تكرار|حلقة/i },
  { key: 'runtime', pattern: /runtime|crash|وقف|خطة بديلة/i },
  { key: 'syntax', pattern: /syntax|colon|أمر|نقطتين|:/i },
];

export type ReportAudience = 'parent' | 'teen' | 'adult';

export function reportAudienceForAge(ageBand: string | null | undefined): ReportAudience {
  if (ageBand === '18_plus') return 'adult';
  if (ageBand === '14_17') return 'teen';
  return 'parent';
}

export interface ReportLabels {
  kickerAr: string;
  buttonAr: string;
  buttonEn: string;
  ariaLabelAr: string;
  emptyHintsAr: string;
  confusionHeadingAr: string;
  tipLabelAr: string;
  proudHeadingAr: string;
  emptyProudAr: string;
}

export function reportLabelsForAudience(audience: ReportAudience): ReportLabels {
  if (audience === 'adult') {
    return {
      kickerAr: 'REBOOT · تقرير المتابعة',
      buttonAr: 'تقرير المتابعة',
      buttonEn: 'Progress Report',
      ariaLabelAr: 'تقرير المتابعة',
      emptyHintsAr: 'لسه ما اتسجلش تلميحات. لما تطلب مساعدة، العمود هنا هيطول.',
      confusionHeadingAr: 'نقاط محتاجة تركيز',
      tipLabelAr: 'نصيحة للتمرين: ',
      proudHeadingAr: 'أفضل كود كتبته',
      emptyProudAr: 'لسه ما كتبتش برنامج خاص بيك. أول كود تكتبه بنفسك هيظهر هنا مع شرح مبسّط.',
    };
  }
  if (audience === 'teen') {
    return {
      kickerAr: 'REBOOT · تقرير التقدّم',
      buttonAr: 'تقرير التقدّم',
      buttonEn: 'Progress Report',
      ariaLabelAr: 'تقرير التقدّم',
      emptyHintsAr: 'لسه ما اتسجلش تلميحات. لما تطلب مساعدة، العمود هنا هيطول.',
      confusionHeadingAr: 'أكتر حاجة محتاجة تركيز',
      tipLabelAr: 'تمرين سريع: ',
      proudHeadingAr: 'أحلى كود كتبته',
      emptyProudAr: 'لسه ما كتبتش برنامج خاص بيك. أول كود تكتبه بنفسك هيظهر هنا مترجم بالعربي.',
    };
  }
  return {
    kickerAr: 'REBOOT · تقرير ولي الأمر',
    buttonAr: 'تقرير ولي الأمر',
    buttonEn: 'Parent Report',
    ariaLabelAr: 'تقرير ولي الأمر',
    emptyHintsAr: 'لسه ما اتسجلش تلميحات. لما يطلب مساعدة، العمود هنا هيطول.',
    confusionHeadingAr: 'أكتر حاجة بتلخبطه',
    tipLabelAr: 'نشاط في البيت من غير كمبيوتر: ',
    proudHeadingAr: 'كود يفتخر بيه',
    emptyProudAr: 'لسه ما كتبش برنامج خاص بيه. أول كود يكتبه بنفسه هيظهر هنا مترجم بالعربي.',
  };
}

export const SELF_ACTIVITIES: Record<ActivityKey, HomeActivity> = {
  indentation: {
    titleAr: 'المسافات والترتيب',
    confuseAr: 'ترتيب السطور والمسافات (Indentation) اللي بتحدد إيه جوا إيه',
    activityAr: 'قبل ما تشغّل الكود، راجع كل سطر بعد `:` واتأكد إن السطور اللي تحته متزاحة بنفس عدد المسافات.',
  },
  syntax: {
    titleAr: 'صياغة الأوامر',
    confuseAr: 'كتابة الأمر بالصيغة الكاملة اللي الماكينة بتستناها',
    activityAr: 'راجع أسماء الأوامر وعلامة `:` في آخر جمل التكرار والشروط قبل التشغيل.',
  },
  unknown_place: {
    titleAr: 'أسماء الأماكن',
    confuseAr: 'مطابقة اسم المكان في الكود مع اسمه الحقيقي في الوادي',
    activityAr: 'اتأكد من اسم المكان على الخريطة أو من قائمة الأماكن قبل ما تكتبه في الأمر.',
  },
  storage_full: {
    titleAr: 'امتلاء المخزن',
    confuseAr: 'التعامل مع حالة امتلاء المخزن وتوجيه الماكينة لمكان بديل',
    activityAr: 'أضف شرط يتحقق هل المخزن مليان قبل التفريغ، أو جهّز مخزن احتياطي.',
  },
  runtime: {
    titleAr: 'أخطاء وقت التشغيل',
    confuseAr: 'إضافة خطة بديلة (`try` / `on error`) عشان الماكينة ما تقفش فجأة',
    activityAr: 'جرّب تغلّف الخطوات اللي ممكن تفشل بـ `try` وحط خطوة آمنة جوا `on error`.',
  },
  conditionals: {
    titleAr: 'الشروط',
    confuseAr: 'بناء قرارات `if` / `else` بشكل واضح',
    activityAr: 'اكتب الشرط بجملة واضحة الأول في دماغك (لو حصل كذا اعمل كذا، وإلا اعمل كذا) وبعدين ترجمه لكود.',
  },
  loops: {
    titleAr: 'التكرار',
    confuseAr: 'استخدام الحلقات بدل تكرار نفس السطور يدويًا',
    activityAr: 'لو لقيت نفسك بتكتب نفس الخطوتين أكتر من مرة، حطّهم جوا `repeat` وخلي الكود أقصر.',
  },
  general: {
    titleAr: 'لسه مفيش حاجة متكررة',
    confuseAr: 'لسه مفيش خطأ بيتكرر، وده مؤشر ممتاز',
    activityAr: 'استمر في التجربة، وحاول تقسّم أي مهمة كبيرة لخطوات صغيرة واضحة قبل ما تكتب الكود.',
  },
};

/** Picks the home activity or practice tip from server mistake notes, then from the local top category. */
export function activityForMistakes(
  topCategory: ErrorCategory | null,
  recurringMistakes: string[] = [],
  audience: ReportAudience = 'parent',
): HomeActivity & { key: ActivityKey } {
  const table = audience === 'parent' ? HOME_ACTIVITIES : SELF_ACTIVITIES;
  for (const note of recurringMistakes) {
    const hit = MISTAKE_KEYWORDS.find((row) => row.pattern.test(note));
    if (hit) return { key: hit.key, ...table[hit.key] };
  }
  if (topCategory && table[topCategory]) {
    return { key: topCategory, ...table[topCategory] };
  }
  return { key: 'general', ...table.general };
}

/** What the parent can expect in each chapter, in everyday Arabic. */
export const NEXT_STEP_AR: Record<string, string> = {
  '1': 'يجمّع خردة بإيده ويشغّل البطارية الاحتياطية للمركز. لسه من غير برمجة.',
  '2': 'يجيب طاقة للمخيم ويشغّل المولّد قبل ما البناء يكبر.',
  '3': 'يوقف العربة اللي ماشية لوحدها، يصلّحها، ويرتّب أوامرها بالترتيب الصح.',
  '4': 'يخلّي العربة تكرّر المشوار، تعدّ الرحلات، وتاخد قرار لو المخزن مليان.',
  '5': 'يبني الماء والمزرعة والمخزن والملجأ والطاقة والورشة عشان المخيم يعيش.',
  '6': 'يبرمج الورشة تنتج، ويجمع الخطوات المتكررة في أمر واحد يقدر يستخدمه تاني.',
  logs: 'يراقب المخيم ويتابع سطر السجل عشان يشوف الماكينات بتقول إيه وهي شغالة.',
  '7': 'يحط أكتر من مكان في قائمة واحدة، والعربة تعدّي عليهم بلفّة واحدة.',
  '8': 'يكتب خطة بديلة عشان العربة ما تقفش لو كومة فاضية أو مخزن مليان.',
  radio: 'يبني برج الاتصال ويفك شفرة رسالة الليل عشان حد جديد يوصل الوادي.',
  explore: 'يدي أوامر للكشّافة تمشي وتجيب، وهو يكمّل شغله لحد ما ترجع بالخبر.',
};

export function nextStepAr(missionId: string | null, freePlay: boolean): string {
  if (freePlay) return 'اللعب الحر: يوسّع المخيم ويخلّي الماكينات تشتغل لوحدها.';
  if (missionId && NEXT_STEP_AR[missionId]) return NEXT_STEP_AR[missionId];
  return 'الخطوة الجاية بتظهر هنا أول ما يبدأ شابتر.';
}

export interface LocalSummaryInput {
  heroName: string;
  playTimeAr: string;
  progressAr: string;
  independentCount: number;
  learnedCount: number;
  fixedSolo: number;
  fixedWithHub: number;
  maxAttempts: number;
  confuseAr: string;
  audience?: ReportAudience;
}

/** Offline paragraph built only from the player's own numbers. */
export function buildLocalArabicSummary(input: LocalSummaryInput): string {
  const skillWord = (count: number) => (count === 1 ? 'مهارة' : 'مهارات');
  const audience = input.audience ?? 'parent';
  if (audience !== 'parent') {
    const intro =
      audience === 'adult'
        ? `ملخص متابعتك يا ${input.heroName}. وقتك في الوادي ${input.playTimeAr}، و${input.progressAr}.`
        : `تقرير تقدّمك يا ${input.heroName}. وقتك في الوادي ${input.playTimeAr}، و${input.progressAr}.`;
    const tries =
      input.maxAttempts > 1
        ? `جرّبت ${input.maxAttempts} مرات قبل ما توصل للحل، وماستسلمتش.`
        : 'لما بتواجه فكرة جديدة بتاخد وقتك لحد ما الخطوة تظبط.';
    return [
      intro,
      `بتستخدم ${input.independentCount} ${skillWord(input.independentCount)} لوحدك، واتعلمت ${input.learnedCount} ${skillWord(input.learnedCount)} في دروسها.`,
      `صلّحت ${input.fixedSolo} أخطاء لوحدك، و${input.fixedWithHub} بمساعدة HUB.`,
      `${tries} أكتر نقطة محتاجة تمرين: ${input.confuseAr}.`,
    ].join(' ');
  }
  const tries =
    input.maxAttempts > 1
      ? `جرّب ${input.maxAttempts} مرات قبل ما يوصل للحل، وماستسلمش.`
      : 'لما بيواجه حاجة جديدة بياخد وقته لحد ما الخطوة تظبط.';
  return [
    `ده تقرير عن ${input.heroName}. الوقت في الوادي ${input.playTimeAr}، و${input.progressAr}.`,
    `بيستخدم ${input.independentCount} ${skillWord(input.independentCount)} لوحده، واتعلم ${input.learnedCount} ${skillWord(input.learnedCount)} في دروسها.`,
    `صلّح ${input.fixedSolo} أخطاء لوحده، و${input.fixedWithHub} بمساعدة HUB.`,
    `${tries} أكتر حاجة محتاجة تمرين هادي: ${input.confuseAr}.`,
  ].join(' ');
}

/**
 * Everyday Arabic for one line of REBOOT Script, parallel to the English code explainer.
 * Written for a parent, not as a second programming lesson.
 */
export function explainCodeLineAr(rawLine: string): string {
  const line = rawLine.trim();
  if (!line) return 'سطر فاضي بيفصل بين الخطوات';
  if (line.startsWith('#')) return 'ملاحظة للناس، والماكينة بتتجاهلها';

  const repNum = line.match(/^repeat\s+(.+?)\s+times:$/i);
  if (repNum) return `يكرّر السطور اللي تحت ${repNum[1]} مرات`;
  if (/^repeat\s+forever:$/i.test(line)) return 'يفضّل يكرّر الشغل من غير ما يقف لحد ما نوقفه';
  const repWhile = line.match(/^(?:repeat\s+)?while\s+(.+):$/i);
  if (repWhile) return `يفضّل يلف طالما «${repWhile[1]}» لسه صح`;

  const forEach = line.match(/^for\s+each\s+(\w+)\s+in\s+(.+):$/i);
  if (forEach) return `يعدّي على كل حاجة في «${forEach[2]}» ويسمّيها «${forEach[1]}»`;

  const fnDef = line.match(/^function\s+(\w+)\s*\((.*?)\):$/i);
  if (fnDef) {
    const params = fnDef[2].trim();
    return params
      ? `يعمل أمر جديد اسمه «${fnDef[1]}» وياخد: ${params}`
      : `يعمل أمر جديد اسمه «${fnDef[1]}» يقدر يناده تاني`;
  }
  const ret = line.match(/^return\s+(.+)$/i);
  if (ret) return `يرجّع ${ret[1]} للي نادى الأمر ده`;

  const ifStmt = line.match(/^if\s+(.+):$/i);
  if (ifStmt) return `لو «${ifStmt[1]}» حصل، يعمل السطور اللي تحت`;
  const elifStmt = line.match(/^else\s+if\s+(.+):$/i);
  if (elifStmt) return `ولو لأ، يبص على «${elifStmt[1]}»`;
  if (/^else:$/i.test(line)) return 'الخطة التانية، لما الشرط اللي فوق ما يتحققش';

  if (/^try:$/i.test(line)) return 'يجرّب السطور دي، ولو حصلت مشكلة عنده خطة بديلة';
  if (/^on\s+error:$/i.test(line)) return 'الخطة البديلة اللي تشتغل لو المحاولة وقفت';

  const whenMsg = line.match(/^when\s+message\s+(.+):$/i);
  if (whenMsg) return `لما رسالة ${whenMsg[1]} توصل، يعمل السطور دي`;
  const sendMsg = line.match(/^send\s+(.+)$/i);
  if (sendMsg) return `يبعت ${sendMsg[1]} لباقي الماكينات`;

  const setVar = line.match(/^set\s+(\w+)\s+to\s+(.+)$/i);
  if (setVar) {
    if (setVar[2].trim().startsWith('[')) return `يعمل قائمة اسمها «${setVar[1]}» فيها ${setVar[2]}`;
    return `يحفظ ${setVar[2]} في اسم «${setVar[1]}» عشان يستخدمه بعدين`;
  }

  const goTo = line.match(/^(?:go|move)\s+to\s+(.+)$/i);
  if (goTo) return `يروح لـ ${goTo[1]}`;
  const pickUp = line.match(/^pick\s+up\s+(.+)$/i);
  if (pickUp) return `يشيل ${pickUp[1]}`;
  if (/^drop\s+all$/i.test(line)) return 'ينزّل كل اللي شايله في المكان الحالي';
  const wait = line.match(/^wait\s+(.+)$/i);
  if (wait) return `يستنى ${wait[1]}`;
  const say = line.match(/^(?:say|print)\s+(.+)$/i);
  if (say) return `يقول ${say[1]} عشان نقدر نتابع الشغل`;
  const craft = line.match(/^craft\s+(.+)$/i);
  if (craft) return `يطلب من المبنى ينتج ${craft[1]}`;
  const route = line.match(/^route(?:\s+output)?\s+to\s+(.+)$/i);
  if (route) return `يبعت الإنتاج لـ ${route[1]}`;
  if (/^turn\s+on$/i.test(line)) return 'يولاّع النور';
  if (/^turn\s+off$/i.test(line)) return 'يطفي النور';
  if (/^explore(?:\s+next)?$/i.test(line)) return 'يمشي لأقرب مكان لسه ما اتكشفش';

  const call = line.match(/^(\w+)\s*\((.*?)\)$/);
  if (call) {
    return call[2].trim() ? `ينادي الأمر «${call[1]}» ويعطيه: ${call[2]}` : `ينادي الأمر «${call[1]}»`;
  }

  return 'ينفّذ الخطوة دي';
}
