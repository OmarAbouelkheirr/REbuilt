/**
 * Extended work-order templates covering Chapters 1–9 (mandatory & optional).
 * Pure TypeScript: no React or Three.js.
 */
import {
  countCalls,
  gradeLampProgram,
  gradePumpPowerProgram,
  gradeScriptOrder,
  hasCommand,
  hasExpr,
  hasStmt,
  walkExprs,
  walkStmts,
} from '../sim/buildingEval';
import type { Expr, Program } from '../../script';
import { BALANCE } from '../sim/defs';
import type { WorkOrderTemplate } from './workOrders';

/** Ch 1 (mandatory): Mara — "المولّد بيفصل" (Generator load-ordering intro). */
export const GEN_STARTUP_ORDER: WorkOrderTemplate = {
  id: 'gen-startup',
  chapter: '1',
  mandatory: false,
  building: 'generator',
  kind: 'explain',
  speaker: 'mara',
  buildingType: 'generator',
  concept: 'sequence',
  observationId: 'gen-overload',
  patterns: ['observe', 'compose', 'predict'],
  blocks: [
    { id: 'g-hub', kind: 'action', icon: '🏠', label: { ar: 'شغّل الـ Hub الأول', en: 'Start Hub first' }, code: 'turn on hub' },
    { id: 'g-lights', kind: 'action', icon: '💡', label: { ar: 'بعده النور', en: 'Turn on lights' }, code: 'turn on lamp' },
    { id: 'g-rest', kind: 'action', icon: '🛠️', label: { ar: 'بعده باقي الكامب', en: 'Start rest of camp' }, code: 'turn on camp' },
    {
      id: 'g-all-d',
      kind: 'action',
      icon: '💥',
      label: { ar: 'شغّل كله مرة واحدة', en: 'Start everything at once' },
      code: 'turn on all',
      distractor: true,
    },
  ],
  contractPills: [
    { ar: 'الـ Hub الأول', en: 'Hub first' },
    { ar: 'النور بعد الـ Hub', en: 'Lights after Hub' },
    { ar: 'ممنوع تشغيل الكل مرة واحدة', en: 'No simultaneous full load' },
  ],
  predictPrompt: {
    ar: 'لو شغّلنا كل الأحمال مرة واحدة، عدّاد الكهربا هيعمل إيه؟',
    en: 'If we switch on all loads at once, what happens to the power meter?',
  },
  predictChoices: [
    { id: 'trip', label: { ar: '🔴 هيعلى ويقع', en: '🔴 Spikes and trips' }, expected: 'TRIP' },
    { id: 'steady', label: { ar: '🟢 هيفضل ثابت', en: '🟢 Stays steady' }, expected: 'STEADY' },
  ],
  reward: {
    supplies: 4,
    upgradeLabel: { ar: 'عدّاد الكهربا ثابت 60 kW', en: 'Power grid stabilized at 60 kW' },
  },
  realWorld: {
    ar: 'زي إزاي البيت بيرجّع الكهربا بالتدريج بعد ما تقطع',
    en: 'Like restoring house breakers one by one after a blackout',
  },
  fallback: {
    kid: {
      ar: 'المولّد بيفصل! ⚡ لازم نشغّل الـ Hub الأول، وبعده النور، وبعده باقي الحاجات.',
      en: 'The generator keeps tripping! Start the Hub first, then the lights, then the rest.',
    },
    adult: {
      ar: 'طلب #0 · حمل المولّد: رتّب تشغيل الأحمال (المركز ← النور ← باقي المخيم) وماتشغّلش كله مرة واحدة.',
      en: 'Ticket #0 · Generator overload: sequence startup loads (Hub → lights → camp); avoid all-at-once.',
    },
  },
  celebration: {
    ar: 'الكهربا ثبتت أخضر! شغل عالي يا هندسة ⚡',
    en: 'Power is steady green at 60 kW! Nice sequencing.',
  },
  waitingForNight: { ar: 'بنراقب عدّاد الكهربا…', en: 'Monitoring power meter...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) =>
    w.buildings.some((b) => b.type === 'generator' && b.state === 'operational') &&
    !w.flags.has('generator_stabilized'),
  grade: (source) =>
    gradeScriptOrder('generator', source, [
      {
        id: 'no-all-at-once',
        label: { ar: 'مفيش "شغّل كله مرة واحدة"', en: 'Avoid "turn on all"' },
        test: (_p, s) => !/turn\s+on\s+all/i.test(s),
      },
      {
        id: 'hub-before-lights',
        label: { ar: 'الـ Hub قبل النور', en: 'Hub before lights' },
        test: (p, s) => {
          if (!hasCommand(p, 'turnOn')) return false;
          const lower = s.toLowerCase();
          const h = lower.indexOf('hub');
          const l = Math.min(
            lower.indexOf('lamp') >= 0 ? lower.indexOf('lamp') : Infinity,
            lower.indexOf('light') >= 0 ? lower.indexOf('light') : Infinity,
          );
          return h >= 0 && l < Infinity && h < l;
        },
      },
      {
        id: 'camp-last',
        label: { ar: 'باقي الكامب في الآخر', en: 'Rest of camp last' },
        test: (_p, s) => {
          const lower = s.toLowerCase();
          const l = Math.min(
            lower.indexOf('lamp') >= 0 ? lower.indexOf('lamp') : Infinity,
            lower.indexOf('light') >= 0 ? lower.indexOf('light') : Infinity,
          );
          const c = lower.indexOf('camp');
          return c >= 0 && l < Infinity && l < c;
        },
      },
    ]),
};

/** Ch 2 (mandatory): Ruth — "هنحتاج مية" (Pump site intro). */
export const PUMP_SITE_ORDER: WorkOrderTemplate = {
  id: 'pump-site',
  chapter: '2',
  mandatory: true,
  building: 'water',
  kind: 'intro',
  speaker: 'ruth',
  buildingType: 'water',
  concept: 'sequence',
  observationId: 'pump-site-needed',
  patterns: ['observe', 'compose'],
  blocks: [
    { id: 'ps-scrap', kind: 'sensor', icon: '🧱', label: { ar: 'روح للكومة', en: 'go to scrap pile' }, code: 'go to scrap pile' },
    { id: 'ps-pick', kind: 'action', icon: '📦', label: { ar: 'خد خامات', en: 'pick up materials' }, code: 'pick up materials' },
    { id: 'ps-site', kind: 'action', icon: '💧', label: { ar: 'روح لموقع البناء', en: 'go to building site' }, code: 'go to building site' },
    { id: 'ps-drop', kind: 'action', icon: '✅', label: { ar: 'نزّل الحمولة', en: 'drop all' }, code: 'drop all' },
    {
      id: 'ps-hub-d',
      kind: 'action',
      icon: '🏠',
      label: { ar: 'روح للـ Hub', en: 'go to hub' },
      code: 'go to hub',
      distractor: true,
    },
  ],
  contractPills: [
    { ar: 'كومة ← خامات ← موقع البناء ← نزّل', en: 'scrap pile → pick up → building site → drop all' },
    { ar: 'مبرمج: ارجع للـ Hub في الآخر', en: 'Coder: return to hub at end' },
  ],
  predictPrompt: {
    ar: 'لو العربية راحت للـ Hub بدل موقع البناء، الطلمبة هتتبني؟',
    en: 'If Cart-1 goes to the Hub instead of the building site, will the pump be built?',
  },
  predictChoices: [
    { id: 'no', label: { ar: '❌ لأ، الموقع هيفضل فاضي', en: '❌ No, site stays empty' }, expected: 'NO' },
    { id: 'yes', label: { ar: '✅ أيوه', en: '✅ Yes' }, expected: 'YES' },
  ],
  reward: {
    supplies: 6,
    upgradeLabel: { ar: 'الطلمبة جاهزة للمزرعة (+6 أكل)', en: 'Water Pump supplied (+6 supplies)' },
  },
  realWorld: {
    ar: 'زي طلمبة المية اللي فوق العمارة بتوصّل المية قبل ما نحتاجها',
    en: 'Like a rooftop water pump installed before the whole building depends on it',
  },
  fallback: {
    kid: {
      ar: 'قريب هنزرع والزرع محتاج مية! حطيت موقع طلمبة — وصّل له خامات بالترتيب 💧',
      en: 'Soon we will grow crops and they need water! Deliver materials to the Water Pump site.',
    },
    adult: {
      ar: 'طلب #2 · موقع مضخة المياه: انقل من كومة الخردة لموقع البناء (للمبرمج: ارجع لـ hub في الآخر).',
      en: 'Ticket #2 · Water Pump intro: haul from scrap pile to building site (coder: return to hub).',
    },
  },
  celebration: { ar: 'تسلم يا بطل! المية هتكون جاهزة قريب 💧', en: 'Thanks chief! Water will be ready soon.' },
  waitingForNight: { ar: 'مستنيين العربية توصل للموقع…', en: 'Waiting for delivery to site...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) => w.flags.has('machine_delivered_hub') && !w.workOrders.isSolved('pump-site'),
  grade: (source, difficulty) =>
    gradeScriptOrder('water', source, [
      { id: 'pickup', label: { ar: 'خد خامات', en: 'Pick up materials' }, test: (p) => hasCommand(p, 'pickUp') },
      {
        id: 'to-site',
        label: { ar: 'الوجهة building site', en: 'Target building site' },
        test: (p) =>
          hasStmt(
            p,
            (st) =>
              st.kind === 'command' &&
              st.command === 'goTo' &&
              Boolean(st.place && /building\s+site|water|site/i.test(st.place)),
          ),
      },
      { id: 'drop', label: { ar: 'نزّل الحمولة', en: 'Drop cargo' }, test: (p) => hasCommand(p, 'drop') },
      ...(difficulty === 'coder'
        ? [
            {
              id: 'return-hub',
              label: { ar: 'ارجع للـ Hub في الآخر', en: 'Return to hub' },
              test: (p: Program) =>
                hasStmt(
                  p,
                  (st) =>
                    st.kind === 'command' &&
                    st.command === 'goTo' &&
                    Boolean(st.place && st.place.toLowerCase() === 'hub'),
                ),
            },
          ]
        : []),
    ]),
};

/** Ch 2 (optional): Mara — "موقعين" (two building sites in sequence). */
export const TWO_SITES_ORDER: WorkOrderTemplate = {
  id: 'two-sites',
  chapter: '2',
  mandatory: false,
  building: 'water',
  kind: 'intro',
  speaker: 'mara',
  buildingType: 'water',
  concept: 'sequence',
  observationId: 'pump-site-needed',
  patterns: ['compose'],
  blocks: PUMP_SITE_ORDER.blocks,
  contractPills: [
    { ar: 'موقعين ورا بعض في نفس البرنامج', en: 'Two site deliveries in sequence' },
  ],
  predictPrompt: {
    ar: 'بعد أول drop all، العربية محتاجة إيه عشان توصل للتاني؟',
    en: 'After the first drop all, what does Cart-1 need to supply the second site?',
  },
  predictChoices: [
    { id: 'pickup', label: { ar: '📦 تاخد خامات تاني', en: '📦 Pick up materials again' }, expected: 'PICK' },
    { id: 'drop', label: { ar: '✅ تنزّل من غير ما تاخد', en: '✅ Drop with empty cargo' }, expected: 'DROP' },
  ],
  reward: {
    repairKits: 1,
    upgradeLabel: { ar: 'توصيل لموقعين (+1 عدة تصليح)', en: 'Two-site delivery (+1 repair kit)' },
  },
  realWorld: {
    ar: 'زي مندوب التوصيل اللي بيعدّي على عنوانين في رحلة واحدة',
    en: 'Like a courier dropping packages at two addresses in one run',
  },
  fallback: {
    kid: {
      ar: 'عندنا موقعين بناء! خلّي العربية توصّل للاتنين ورا بعض 🚚',
      en: 'We have two sites waiting! Have Cart-1 deliver to both in sequence.',
    },
    adult: {
      ar: 'اختياري · موقعين: وصّل مواد لموقعين بناء ورا بعض في نفس الترتيب.',
      en: 'Optional · Two Sites: deliver materials to two building sites in one sequence.',
    },
  },
  celebration: { ar: 'الموقعين اتبعتلهم خامات! 🚚', en: 'Both sites received materials!' },
  waitingForNight: { ar: 'مستنيين الموقعين…', en: 'Waiting for both sites...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) => w.workOrders.isSolved('pump-site'),
  grade: (source) =>
    gradeScriptOrder('water', source, [
      {
        id: 'two-drops',
        label: { ar: 'عمليتين drop على الأقل', en: 'At least 2 drops' },
        test: (p) => {
          let drops = 0;
          walkStmts(p.body, (st) => {
            if (st.kind === 'command' && st.command === 'drop') drops += 1;
          });
          return drops >= 2;
        },
      },
      {
        id: 'site-mentioned',
        label: { ar: 'ذكر موقع البناء', en: 'Mentions building site' },
        test: (p) =>
          hasStmt(
            p,
            (st) =>
              st.kind === 'command' &&
              st.command === 'goTo' &&
              Boolean(st.place && /building\s+site|site/i.test(st.place)),
          ),
      },
    ]),
};

/** Ch 3 (optional): Mara — ط5 "الـ Hub قرّب يتملي" (variable counter on real deliveries). */
export const TRIP_COUNTER_ORDER: WorkOrderTemplate = {
  id: 'trip-counter',
  chapter: '3',
  mandatory: false,
  building: 'hub',
  kind: 'explain',
  speaker: 'mara',
  buildingType: 'hub',
  concept: 'variables',
  observationId: 'dark-workshop',
  patterns: ['compose', 'observe'],
  blocks: [
    { id: 'tc-init', kind: 'action', icon: '0️⃣', label: { ar: 'set trips to 0', en: 'set trips to 0' }, code: 'set trips to 0' },
    { id: 'tc-inc', kind: 'action', icon: '➕', label: { ar: 'set trips to trips + 1', en: 'set trips to trips + 1' }, code: 'set trips to trips + 1' },
    { id: 'tc-say', kind: 'action', icon: '💬', label: { ar: 'say trips', en: 'say trips' }, code: 'say trips' },
    { id: 'tc-fake-d', kind: 'action', icon: '🚫', label: { ar: 'set trips to 99', en: 'set trips to 99' }, code: 'set trips to 99', distractor: true },
  ],
  contractPills: [
    { ar: 'عدّاد يبدأ 0 ويزيد +1', en: 'Counter starts at 0 and adds 1' },
    { ar: 'مبرمج: اقف لو الـ Hub مليان', en: 'Coder: stop if Hub is full' },
  ],
  predictPrompt: {
    ar: 'بعد توصيلتين حقيقيين، العربية هتقول كام؟',
    en: 'After two real deliveries, what will Cart-1 say?',
  },
  predictChoices: [
    { id: 'two', label: { ar: '2️⃣ هتقول 1 ثم 2', en: '2️⃣ Says 1 then 2' }, expected: 'COUNT' },
    { id: '99', label: { ar: '🚫 هتقول 99', en: '🚫 Says 99' }, expected: 'CONST' },
  ],
  reward: {
    supplies: 6,
    upgradeLabel: { ar: 'لوحة جرد الـ Hub (+6 أكل)', en: 'Hub inventory tracking (+6 supplies)' },
  },
  realWorld: {
    ar: 'زي عدّاد خطواتك أو عدّاد عربيات المصنع',
    en: 'Like a pedometer or factory conveyor counter',
  },
  fallback: {
    kid: {
      ar: 'مش عارفة العربية عملت كام رحلة! خلّيها تعدّ وتقولّي بعد كل توصيلة.',
      en: 'I lost track of Cart-1 trips! Make it count up and announce each delivery.',
    },
    adult: {
      ar: 'اختياري · عدّاد المشاوير: زوّد متغيّر مع كل توصيلة (من غير أرقام ثابتة)؛ المبرمج يراجع سعة المركز.',
      en: 'Optional · Trip Counter: increment a variable per delivery (no hardcoded constants); coder checks Hub capacity.',
    },
  },
  celebration: { ar: 'دلوقتي شايفين كل رحلة! 📋', en: 'Now we can count every real trip!' },
  waitingForNight: { ar: 'بنعد الرحلات…', en: 'Counting deliveries...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) => w.flags.has('used_variables') && !w.workOrders.isSolved('trip-counter'),
  grade: (source, difficulty) =>
    gradeScriptOrder('hub', source, [
      {
        id: 'var-init',
        label: { ar: 'بداية المتغير 0', en: 'Init variable to 0' },
        test: (p) =>
          hasStmt(p, (st) => st.kind === 'set' && st.value.kind === 'num' && st.value.value === 0),
      },
      {
        id: 'var-inc',
        label: { ar: 'زيادة المتغير +1', en: 'Increment variable +1' },
        test: (p) =>
          hasStmt(p, (st) => {
            if (st.kind !== 'set' || st.value.kind !== 'bin' || st.value.op !== '+') return false;
            const { left, right } = st.value;
            const name = st.name.toLowerCase();
            return (
              (left.kind === 'var' &&
                left.name.toLowerCase() === name &&
                right.kind === 'num' &&
                right.value === 1) ||
              (right.kind === 'var' &&
                right.name.toLowerCase() === name &&
                left.kind === 'num' &&
                left.value === 1)
            );
          }),
      },
      {
        id: 'var-say',
        label: { ar: 'طباعة المتغير', en: 'Say variable' },
        test: (p) =>
          hasStmt(p, (st) => st.kind === 'command' && st.command === 'say' && st.value?.kind === 'var'),
      },
      ...(difficulty === 'coder'
        ? [
            {
              id: 'hub-check',
              label: { ar: 'التأكد من سعة الـ Hub', en: 'Check if Hub is full' },
              test: (p: Program) =>
                hasStmt(p, (st) => {
                  if (st.kind !== 'if') return false;
                  let ok = false;
                  walkExprs(st.cond, (e: Expr) => {
                    if (e.kind === 'placeState' && e.place.toLowerCase() === 'hub' && e.state === 'full') ok = true;
                  });
                  return ok;
                }),
            },
          ]
        : []),
    ]),
};

/** Ch 4 (optional): Ruth — ط6 "الأكل بيروح فين" (Warehouse explain). */
export const FARM_ROUTE_ORDER: WorkOrderTemplate = {
  id: 'farm-route',
  chapter: '4',
  mandatory: false,
  building: 'warehouse',
  kind: 'explain',
  speaker: 'ruth',
  buildingType: 'farm',
  concept: 'conditions',
  observationId: 'dark-farm',
  patterns: ['observe', 'compose'],
  blocks: [
    { id: 'fr-cond', kind: 'sensor', icon: '🍎', label: { ar: 'supplies in hub < 10', en: 'supplies in hub < 10' }, code: 'supplies in hub < 10' },
    { id: 'fr-hub', kind: 'action', icon: '🏠', label: { ar: 'route output to hub', en: 'route output to hub' }, code: 'route output to hub' },
    { id: 'fr-wh', kind: 'action', icon: '📦', label: { ar: 'route output to warehouse', en: 'route output to warehouse' }, code: 'route output to warehouse' },
    { id: 'fr-d', kind: 'sensor', icon: '🌙', label: { ar: 'is_night', en: 'is_night' }, code: 'is_night', distractor: true },
  ],
  contractPills: [
    { ar: 'لو الأكل في الـ Hub < 10 ← Hub', en: 'If Hub supplies < 10 → hub' },
    { ar: 'غير كده ← المخزن', en: 'Else → warehouse' },
  ],
  predictPrompt: {
    ar: 'لو الأكل في الـ Hub 4، المزرعة هتودّي المحصول فين؟',
    en: 'If Hub supplies is 4, where will the Farm route its harvest?',
  },
  predictChoices: [
    { id: 'hub', label: { ar: '🏠 للـ Hub', en: '🏠 To the Hub' }, expected: 'HUB' },
    { id: 'wh', label: { ar: '📦 للمخزن', en: '📦 To the Warehouse' }, expected: 'WH' },
  ],
  reward: {
    supplies: 10,
    upgradeLabel: { ar: 'توزيع الأكل الذكي (+10 أكل)', en: 'Smart food routing (+10 supplies)' },
  },
  realWorld: {
    ar: 'زي التلاجة والمخزن: اللي هتاكله قريب منك والباقي في المخزن',
    en: 'Like a fridge vs pantry: keep what you need nearby, store the surplus',
  },
  fallback: {
    kid: {
      ar: 'الأكل كله في المخزن والناس عند الـ Hub جعانة! ودّي الأكل للـ Hub لو قليل وغير كده للمخزن.',
      en: 'Food piles up in the Warehouse while folks at the Hub are hungry! Route food smartly.',
    },
    adult: {
      ar: 'اختياري · توجيه المزرعة: لو supplies in hub < 10 وجّه لـ hub، وإلا لـ warehouse.',
      en: 'Optional · Farm Routing: if supplies in hub < 10 route to hub, else warehouse.',
    },
  },
  celebration: { ar: 'الناس عند الـ Hub شبعانين والمخزن منظم! 🍎', en: 'Hub is stocked and Warehouse holds surplus!' },
  waitingForNight: { ar: 'مستنيين الدورة الجاية…', en: 'Checking next delivery...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) =>
    w.buildings.some((b) => b.type === 'farm' && b.state === 'operational') &&
    w.buildings.some((b) => b.type === 'warehouse' && b.state === 'operational'),
  grade: (source) =>
    gradeScriptOrder('farm', source, [
      {
        id: 'cond-hub',
        label: { ar: 'شرط الأكل في الـ Hub', en: 'Check Hub supplies' },
        test: (p) =>
          hasStmt(p, (st) => {
            if (st.kind !== 'if') return false;
            let ok = false;
            walkExprs(st.cond, (e: Expr) => {
              if (e.kind === 'stock' && (e.resource === 'supplies' || e.place?.toLowerCase() === 'hub')) ok = true;
              if (e.kind === 'placeState' && e.place.toLowerCase() === 'hub') ok = true;
            });
            return ok;
          }),
      },
      {
        id: 'to-hub',
        label: { ar: 'توجيه للـ Hub', en: 'Route to hub' },
        test: (p) =>
          hasStmt(
            p,
            (st) =>
              st.kind === 'command' &&
              st.command === 'route' &&
              Boolean(st.place && st.place.toLowerCase() === 'hub'),
          ),
      },
      {
        id: 'to-wh',
        label: { ar: 'توجيه للمخزن', en: 'Route to warehouse' },
        test: (p) =>
          hasStmt(
            p,
            (st) =>
              st.kind === 'command' &&
              st.command === 'route' &&
              Boolean(st.place && st.place.toLowerCase() === 'warehouse'),
          ),
      },
    ]),
};

/** Ch 5 (mandatory): Mara — ط8 "عربيتين، شغل واحد" (Cart-2 + shared function). */
export const TWO_CARTS_ORDER: WorkOrderTemplate = {
  id: 'two-carts',
  chapter: '5',
  mandatory: true,
  building: 'workshop',
  kind: 'explain',
  speaker: 'mara',
  buildingType: 'workshop',
  concept: 'functions',
  observationId: 'workshop-debate',
  patterns: ['debug', 'compose'],
  blocks: [
    { id: 't8-fn', kind: 'action', icon: '📦', label: { ar: 'function haul(src, dst):', en: 'function haul(src, dst):' }, code: 'function haul(src, dst):' },
    { id: 't8-call', kind: 'action', icon: '🔁', label: { ar: 'haul("scrap pile", "warehouse")', en: 'haul("scrap pile", "warehouse")' }, code: 'haul("scrap pile", "warehouse")' },
    { id: 't8-d', kind: 'action', icon: '📋', label: { ar: 'انسخ الكود مرتين', en: 'Copy code twice' }, code: '# copy', distractor: true },
  ],
  contractPills: [
    { ar: 'دالة واحدة function ...():', en: 'One shared function' },
    { ar: 'مبرمج: بـ parameters للاتنين', en: 'Coder: parameters for both carts' },
  ],
  predictPrompt: {
    ar: 'لو صلّحنا خطوة جوه الدالة، هتتصلّح لكام عربية؟',
    en: 'If we fix a step inside the function, how many carts get fixed?',
  },
  predictChoices: [
    { id: 'both', label: { ar: '🚚🚚 الاتنين مع بعض', en: '🚚🚚 Both carts at once' }, expected: 'BOTH' },
    { id: 'one', label: { ar: '🚚 واحدة بس', en: '🚚 Only one' }, expected: 'ONE' },
  ],
  reward: {
    repairKits: 2,
    upgradeLabel: { ar: 'عربيتين بنفس الدالة (+2 عدة تصليح)', en: 'Two carts sharing one function (+2 kits)' },
  },
  realWorld: {
    ar: 'زي الوصفة اللي بتستخدمها كل مرة بدل ما تكتبها من الأول',
    en: 'Like reusing one recipe instead of rewriting steps for every meal',
  },
  fallback: {
    kid: {
      ar: 'كل عربية ليها كود وواحدة بتغلط! اعمل "صندوق خطوات" واحد يشغّل العربيتين 🚚🚚',
      en: 'Each cart has separate code and one keeps messing up! Make one shared function for both.',
    },
    adult: {
      ar: 'طلب #8 · عربيتين: عرّف دالة مشتركة (للمبرمج: بمعاملات) تشتغل للعربيتين.',
      en: 'Ticket #8 · Two Carts: define a shared function (coder: with parameters) used for both carts.',
    },
  },
  celebration: { ar: 'العربيتين شغالين بنفس الدالة! التوصيلات اتضاعفت!', en: 'Both carts share one function — output doubled!' },
  waitingForNight: { ar: 'مستنيين العربيتين يوصلوا…', en: 'Waiting for both carts...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) => w.machines.some((m) => m.name === 'Cart-2') && !w.workOrders.isSolved('two-carts'),
  grade: (source, difficulty) =>
    gradeScriptOrder('workshop', source, [
      {
        id: 'has-fn',
        label: { ar: 'تعريف function', en: 'Defines a function' },
        test: (p) => p.functions.size > 0,
      },
      {
        id: 'has-calls',
        label: { ar: 'استدعاء الدالة', en: 'Calls the function' },
        test: (p) => {
          for (const fn of p.functions.values()) {
            if (countCalls(p, fn.name) >= 2) return true;
          }
          return false;
        },
      },
      ...(difficulty === 'coder'
        ? [
            {
              id: 'has-params',
              label: { ar: 'دالة بـ parameters', en: 'Function takes parameters' },
              test: (p: Program) => [...p.functions.values()].some((fn) => fn.params.length >= 1),
            },
          ]
        : []),
    ]),
};

/** Ch 5 (optional): Teo — ط7 "الشمس بتغيب" (Solar explain; uses turn off on any building). */
export const PUMP_POWER_ORDER: WorkOrderTemplate = {
  id: 'pump-power',
  chapter: '5',
  mandatory: false,
  building: 'solar',
  kind: 'explain',
  speaker: 'teo',
  buildingType: 'water',
  concept: 'conditions',
  observationId: 'lamp-battery-low',
  patterns: ['decide', 'compose'],
  blocks: [
    { id: 'pp-day', kind: 'sensor', icon: '☀️', label: { ar: 'نهار (is_day)', en: 'is_day' }, code: 'is_day' },
    { id: 'pp-bat', kind: 'sensor', icon: '🔋', label: { ar: 'بطارية ≥ 30%', en: 'battery_percent >= 30' }, code: 'is_day or battery_percent >= 30' },
    { id: 'pp-on', kind: 'action', icon: '▶️', label: { ar: 'turn on', en: 'turn on' }, code: 'turn on' },
    { id: 'pp-off', kind: 'action', icon: '⏹️', label: { ar: 'turn off', en: 'turn off' }, code: 'turn off' },
  ],
  contractPills: [
    { ar: 'نهار ← turn on', en: 'Day → turn on' },
    { ar: 'ليل + بطارية 50% ← turn on', en: 'Night + 50% → turn on' },
    { ar: 'ليل + بطارية 10% ← turn off', en: 'Night + 10% → turn off' },
  ],
  predictPrompt: {
    ar: 'بالليل والبطارية 10%، الطلمبة هتعمل إيه؟',
    en: 'At night with 10% battery, what will the pump do?',
  },
  predictChoices: [
    { id: 'off', label: { ar: '⏹️ هتطفي لحماية البطارية', en: '⏹️ Turn off to save battery' }, expected: 'OFF' },
    { id: 'on', label: { ar: '▶️ هتفضل شغّالة', en: '▶️ Stay on' }, expected: 'ON' },
  ],
  reward: {
    batteryCapBonusPercent: 10,
    upgradeLabel: { ar: 'توفير كهربا الطلمبة (+10% بطارية)', en: 'Pump power saver (+10% battery)' },
  },
  realWorld: {
    ar: 'زي السخان أو الموتور اللي بيشتغل وقت ما الطاقة الشمسية متوفرة',
    en: 'Like smart appliances running when solar power is available',
  },
  fallback: {
    kid: {
      ar: 'الشمس غابت والموتور بيسحب البطارية! شغّله بالنهار أو لو البطارية فيها كهربا كفاية.',
      en: 'Solar drops at night and the pump drains power! Turn it off when battery is low.',
    },
    adult: {
      ar: 'اختياري · كهربا المضخة: شغّالة بالنهار أو لما البطارية >= 30%، ومطفية بالليل مع بطارية ضعيفة.',
      en: 'Optional · Pump Power: ON by day or battery >= 30%, OFF at night with low battery.',
    },
  },
  celebration: { ar: 'الطلمبة بقت ذكية والبطارية مبسوطة! ☀️', en: 'Pump saves power automatically!' },
  waitingForNight: { ar: 'مستنيين نشوفها بالليل…', en: 'Watching power at night...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) =>
    w.buildings.some((b) => b.type === 'solar' && b.state === 'operational') &&
    w.buildings.some((b) => b.type === 'water' && b.state === 'operational'),
  grade: (source) => gradePumpPowerProgram(source),
};

/** Ch 6 (mandatory): Mara — ط9 "مواقع البناء" (Battery Bank intro + list/for each). */
export const SITE_LIST_ORDER: WorkOrderTemplate = {
  id: 'site-list',
  chapter: '6',
  mandatory: true,
  building: 'substation',
  kind: 'intro',
  speaker: 'mara',
  buildingType: 'substation',
  concept: 'lists',
  observationId: 'workshop-debate',
  patterns: ['compose'],
  blocks: [
    { id: 'sl-list', kind: 'sensor', icon: '📋', label: { ar: 'set sites to [...]', en: 'set sites to [...]' }, code: 'set sites to ["shelter site", "battery bank site"]' },
    { id: 'sl-each', kind: 'action', icon: '🔁', label: { ar: 'for each site in sites:', en: 'for each site in sites:' }, code: 'for each site in sites:' },
    { id: 'sl-d', kind: 'action', icon: '🚫', label: { ar: 'go to hub', en: 'go to hub' }, code: 'go to hub', distractor: true },
  ],
  contractPills: [
    { ar: 'list بالمواقع + for each', en: 'List of sites + for each loop' },
    { ar: 'بنك البطارية بيخزّن كهربا النهار لليل', en: 'Battery Bank stores day power for night' },
  ],
  predictPrompt: {
    ar: 'لو ضفنا موقع تالت للـ list، الـ for each هيتغيّر؟',
    en: 'If we add a third site to the list, does the for each loop need to change?',
  },
  predictChoices: [
    { id: 'no', label: { ar: '✅ لأ، بيلف على الكل لوحده', en: '✅ No, it visits every item automatically' }, expected: 'NO' },
    { id: 'yes', label: { ar: '❌ أيوه لازم نكتب loop جديد', en: '❌ Yes, need a new loop' }, expected: 'YES' },
  ],
  reward: {
    supplies: 8,
    upgradeLabel: { ar: 'قايمة مواقع البناء (+8 أكل)', en: 'Site list automated (+8 supplies)' },
  },
  realWorld: {
    ar: 'زي قايمة المشتريات: بتعدّي على كل حاجة في القايمة مرة واحدة',
    en: 'Like a shopping list: one loop visits every item',
  },
  fallback: {
    kid: {
      ar: 'حطيت موقع شيلتر وموقع بنك بطارية! حطهم في قايمة وfor each عشان العربية تلف عليهم 📋',
      en: 'Placed a Shelter and a Battery Bank site! Put them in a list with for each.',
    },
    adult: {
      ar: 'طلب #9 · قائمة المواقع: خزّن المواقع في قائمة ولف عليها بـ for each (للمبرمج: تخطى المواقع اللي خلصت).',
      en: 'Ticket #9 · Site List: store sites in a list and loop with for each (coder: skip finished sites).',
    },
  },
  celebration: { ar: 'الموقعين اتوصّلهم خامات من قايمة واحدة! 🔋', en: 'Both sites supplied from a single list!' },
  waitingForNight: { ar: 'بنلف على المواقع…', en: 'Delivering to listed sites...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) => w.flags.has('used_functions') && !w.workOrders.isSolved('site-list'),
  grade: (source) =>
    gradeScriptOrder('substation', source, [
      {
        id: 'has-list',
        label: { ar: 'استخدام list [...]', en: 'Uses a list [...]' },
        test: (p) => hasExpr(p, (e) => e.kind === 'list' && e.items.length >= 1),
      },
      {
        id: 'has-foreach',
        label: { ar: 'استخدام for each', en: 'Uses for each' },
        test: (p) => hasStmt(p, (st) => st.kind === 'forEach'),
      },
    ]),
};

/** Ch 7 (mandatory): Teo — ط10 "المخزن اتملى" (Warehouse error → try / on error → hub). */
export const WAREHOUSE_FULL_ORDER: WorkOrderTemplate = {
  id: 'warehouse-full',
  chapter: '7',
  mandatory: true,
  building: 'warehouse',
  kind: 'explain',
  speaker: 'teo',
  buildingType: 'warehouse',
  concept: 'errors',
  observationId: 'warehouse-full-obs',
  patterns: ['observe', 'compose', 'debug'],
  blocks: [
    { id: 'wf-try', kind: 'sensor', icon: '🛡️', label: { ar: 'try:', en: 'try:' }, code: 'try:' },
    { id: 'wf-err', kind: 'action', icon: '↪️', label: { ar: 'on error: go to hub', en: 'on error: go to hub' }, code: 'on error:\n    go to hub\n    drop all' },
    { id: 'wf-d', kind: 'action', icon: '🛑', label: { ar: 'wait 99 seconds', en: 'wait 99 seconds' }, code: 'wait 99 seconds', distractor: true },
  ],
  contractPills: [
    { ar: 'try: وصّل للمخزن', en: 'try: drop at warehouse' },
    { ar: 'on error: روح للـ Hub', en: 'on error: fallback to hub' },
  ],
  predictPrompt: {
    ar: 'لما المخزن يبقى مليان والعربية جوه try، إيه اللي بيحصل؟',
    en: 'When the Warehouse is full inside try, what happens next?',
  },
  predictChoices: [
    { id: 'recover', label: { ar: '↪️ بتنفّذ on error وتروح للـ Hub', en: '↪️ Runs on error and goes to Hub' }, expected: 'RECOVER' },
    { id: 'crash', label: { ar: '🛑 بتقف خالص', en: '🛑 Crashes and stops' }, expected: 'CRASH' },
  ],
  reward: {
    repairKits: 2,
    upgradeLabel: { ar: 'العربية مابتقفش أبداً (+2 عدة تصليح)', en: 'Never-stop error recovery (+2 kits)' },
  },
  realWorld: {
    ar: 'زي الـ GPS لما يقولك "الطريق مقفول، هنحوّد"',
    en: 'Like GPS rerouting when a road is closed',
  },
  fallback: {
    kid: {
      ar: 'المخزن اتملى والعربية واقفة! استخدم try ولو حصل error حوّد على الـ Hub 🛡️',
      en: 'The Warehouse is full and Cart-1 crashed! Wrap delivery in try / on error and go to hub.',
    },
    adult: {
      ar: 'طلب #10 · المخزن مليان: حط التنزيل جوه try / on error وارجع لـ hub كبديل (للمبرمج: سجّل الغلط حصل فين).',
      en: 'Ticket #10 · Warehouse Full: wrap drop in try / on error and fall back to hub (coder: log where it failed).',
    },
  },
  celebration: { ar: 'العربية حوّدت لوحدها وكملت شغل! 🛡️', en: 'Cart-1 recovered cleanly and kept hauling!' },
  waitingForNight: { ar: 'مستنيين العربية تجرب التحويل…', en: 'Testing error recovery...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) => w.flags.has('used_lists') && !w.workOrders.isSolved('warehouse-full'),
  grade: (source) =>
    gradeScriptOrder('warehouse', source, [
      {
        id: 'has-try',
        label: { ar: 'استخدام try:', en: 'Uses try:' },
        test: (p) => hasStmt(p, (st) => st.kind === 'try' && st.body.length > 0),
      },
      {
        id: 'has-onerror',
        label: { ar: 'استخدام on error:', en: 'Uses on error:' },
        test: (p) => hasStmt(p, (st) => st.kind === 'try' && st.onError.length > 0),
      },
      {
        id: 'fallback-hub',
        label: { ar: 'التحويل للـ Hub', en: 'Fallback to hub' },
        test: (p) =>
          hasStmt(p, (st) => {
            if (st.kind !== 'try') return false;
            let toHub = false;
            walkStmts(st.onError, (inner) => {
              if (
                inner.kind === 'command' &&
                (inner.command === 'goTo' || inner.command === 'route') &&
                inner.place?.toLowerCase() === 'hub'
              ) {
                toHub = true;
              }
            });
            return toHub;
          }),
      },
    ]),
};

/** Ch 8 (optional): Nadia — ط11 "المخزن بينادي" (Programmable warehouse + send / when message). */
export const WAREHOUSE_CALL_ORDER: WorkOrderTemplate = {
  id: 'warehouse-call',
  chapter: '8',
  mandatory: false,
  building: 'comms',
  kind: 'explain',
  speaker: 'nadia',
  buildingType: 'warehouse',
  concept: 'messages',
  observationId: 'warehouse-low-obs',
  patterns: ['compose'],
  blocks: [
    { id: 'wc-send', kind: 'action', icon: '📡', label: { ar: 'send "low"', en: 'send "low"' }, code: 'send "low"' },
    { id: 'wc-when', kind: 'sensor', icon: '📥', label: { ar: 'when message "low":', en: 'when message "low":' }, code: 'when message "low":' },
    { id: 'wc-d', kind: 'action', icon: '💬', label: { ar: 'say "ok"', en: 'say "ok"' }, code: 'say "ok"', distractor: true },
  ],
  contractPills: [
    { ar: 'المخزن يبعت send لما الخامات تقل', en: 'Warehouse sends message when low' },
    { ar: 'مبرمج: ابعت مرة واحدة لحد ما التوريد يوصل', en: 'Coder: send once until restocked' },
  ],
  predictPrompt: {
    ar: 'مين اللي بيسمع رسالة المخزن؟',
    en: 'Who listens for the Warehouse message?',
  },
  predictChoices: [
    { id: 'when', label: { ar: '📥 العربية اللي فيها when message', en: '📥 Cart with when message' }, expected: 'WHEN' },
    { id: 'none', label: { ar: '💤 محدش', en: '💤 Nobody' }, expected: 'NONE' },
  ],
  reward: {
    supplies: 10,
    upgradeLabel: { ar: 'تواصل المخزن والعربية (+10 أكل)', en: 'Warehouse radio alert (+10 supplies)' },
  },
  realWorld: {
    ar: 'زي إنذار التلاجة الذكية اللي بتبعتلك إشعار لما اللبن يخلص',
    en: 'Like a smart pantry sending one alert when stock drops low',
  },
  fallback: {
    kid: {
      ar: 'المخزن بيفضى ومحدش واخد باله! خلّيه يبعت رسالة والعربية ترد لما الرسالة توصل 📡',
      en: 'The Warehouse runs empty silently! Make it send a message so Cart-1 hears and comes.',
    },
    adult: {
      ar: 'اختياري · نداء المخزن: ابعت رسالة تنبيه + when message (للمبرمج: مرة واحدة لكل إعادة تعبئة).',
      en: 'Optional · Warehouse Call: send alert message + when message handler (coder: guard once per refill).',
    },
  },
  celebration: { ar: 'حوّل! الرسالة وصلت والعربية اتحركت! 📡', en: 'Copy! Message received and Cart-1 responded!' },
  waitingForNight: { ar: 'بنستمع على الراديو…', en: 'Listening on radio...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) =>
    w.buildings.some((b) => b.type === 'comms' && b.state === 'operational') &&
    w.buildings.some((b) => b.type === 'warehouse' && b.state === 'operational'),
  grade: (source) =>
    gradeScriptOrder('warehouse', source, [
      { id: 'has-send', label: { ar: 'استخدام send', en: 'Uses send' }, test: (p) => hasCommand(p, 'send') },
      {
        id: 'has-when',
        label: { ar: 'استخدام when message', en: 'Uses when message' },
        test: (p) => hasStmt(p, (st) => st.kind === 'when' && st.message !== 'nadia returns'),
      },
    ]),
};

/** Ch 9 (mandatory): Nadia — "استكشاف" (Delegation + Garage intro). */
export const NADIA_EXPLORE_ORDER: WorkOrderTemplate = {
  id: 'nadia-explore',
  chapter: '9',
  mandatory: true,
  building: 'garage',
  kind: 'intro',
  speaker: 'nadia',
  buildingType: 'garage',
  concept: 'delegation',
  observationId: 'nadia-ready-obs',
  patterns: ['compose', 'observe'],
  blocks: [
    { id: 'ne-exp', kind: 'action', icon: '🧭', label: { ar: 'nadia.explore("far valley")', en: 'nadia.explore("far valley")' }, code: 'nadia.explore("far valley")' },
    { id: 'ne-when', kind: 'sensor', icon: '📬', label: { ar: 'when nadia returns:', en: 'when nadia returns:' }, code: 'when nadia returns:\n    say nadia.found' },
    { id: 'ne-d', kind: 'action', icon: '💤', label: { ar: 'wait 10 seconds', en: 'wait 10 seconds' }, code: 'wait 10 seconds', distractor: true },
  ],
  contractPills: [
    { ar: 'nadia.explore(...) + when nadia returns:', en: 'nadia.explore + when nadia returns' },
    { ar: 'تفتح ورشة الميكانيكي', en: 'Unlocks Mechanic Garage' },
  ],
  predictPrompt: {
    ar: 'لو كتبنا say nadia.found قبل when nadia returns، هتقول إيه؟',
    en: 'If we run say nadia.found before when nadia returns, what does it say?',
  },
  predictChoices: [
    { id: 'nothing', label: { ar: '⏳ nothing (لسه ما رجعتش)', en: '⏳ nothing (still away)' }, expected: 'NOTHING' },
    { id: 'all', label: { ar: '🗺️ كل الخريطة فوراً', en: '🗺️ Full map immediately' }, expected: 'ALL' },
  ],
  reward: {
    supplies: 12,
    repairKits: 2,
    upgradeLabel: { ar: 'الوادي البعيد منوّر وورشة الميكانيكي اتفتحت!', en: 'Outer Valley mapped & Garage unlocked!' },
  },
  realWorld: {
    ar: 'زي المدير اللي بيوزّع الشغل ويستنى التقارير لما ترجع',
    en: 'Like delegating a task and acting when the report comes back',
  },
  fallback: {
    kid: {
      ar: 'ابعتني أستكشف الوادي البعيد! واكتب "لما ترجع" تعمل إيه باللي جبته 🧭',
      en: 'Send me to explore the far valley, and decide what to do when I return!',
    },
    adult: {
      ar: 'طلب #12 · التفويض: ابعت نادية للوادي البعيد وتصرّف لما ترجع.',
      en: 'Ticket #12 · Delegation: dispatch Nadia to the far valley and handle her report on return.',
    },
  },
  celebration: { ar: 'الوادي كله على الخريطة وورشة الميكانيكي اتفتحت! 🗺️', en: 'Whole valley mapped — Garage unlocked!' },
  waitingForNight: { ar: 'نادية في رحلة الاستكشاف…', en: 'Nadia is out exploring...' },
  cooldownSeconds: BALANCE.dayNightSeconds,
  eligible: (w) => w.flags.has('done_far-valley') && !w.workOrders.isSolved('nadia-explore'),
  grade: (source) =>
    gradeScriptOrder('garage', source, [
      {
        id: 'has-explore',
        label: { ar: 'نداء nadia.explore("far valley")', en: 'Calls nadia.explore("far valley")' },
        test: (p) =>
          hasStmt(
            p,
            (st) =>
              st.kind === 'call' &&
              st.name.toLowerCase() === 'nadia.explore' &&
              st.args.some((a) => a.kind === 'str' && a.value.toLowerCase().includes('far valley')),
          ),
      },
      {
        id: 'has-when-ret',
        label: { ar: 'استخدام when nadia returns:', en: 'Handles when nadia returns:' },
        test: (p) => hasStmt(p, (st) => st.kind === 'when' && st.message === 'nadia returns'),
      },
    ]),
};

/** Helper re-exporting gradeLampProgram for quick tests. */
export { gradeLampProgram };
