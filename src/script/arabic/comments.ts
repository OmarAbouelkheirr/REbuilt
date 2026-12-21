/**
 * Fixed two-way table for the comments the game itself writes into programs (starter notes and the
 * "# Hint" lines). Comments the player types always stay as typed.
 */
import { translatePlaceToArabic, translatePlaceToEnglish } from './tables';

const COMMENT_ENTRIES: ReadonlyArray<readonly [en: string, ar: string]> = [
  // Starter notes
  ['# Workshop orders (none yet, so it makes nothing)', '# أوامر الورشة (لسه مفيش، عشان كده مش بتصنع حاجة)'],
  ['# Hydro Farm output routing', '# إنتاج المزرعة بيروح فين'],
  ['# TODO: grow food and route output to hub or warehouse', '# المطلوب: ازرع أكل وودّي الإنتاج إلى المركز أو المخزن'],
  ['# Floodlight rules (none yet, so it stays ON day and night)', '# قواعد الكشّاف (لسه مفيش، عشان كده منوّر ليل ونهار)'],
  ['# Water Pump control', '# التحكم في مضخة المياه'],
  ['# TODO: tell the pump what to do', '# المطلوب: قول للمضخة تعمل إيه'],
  ['# Warehouse status script', '# حالة المخزن'],
  ['# TODO: log stock updates with say', '# المطلوب: اعرض حالة المخزون بأمر قول'],
  ['# Orders for Nadia', '# أوامر لنادية'],
  ['# Ruth: "How many trips has Cart-1 made?"', '# روث: "العربية الأولى عملت كام مشوار؟"'],
  ['# Old route: the same trip, copied 3 times', '# الطريق القديم: نفس المشوار متكرر 3 مرات'],
  ['# MERIDIAN LOGISTICS 4.2 | route R-7', '# ميريديان للنقل 4.2 | طريق ر-7'],
  ['# auto-patched 3 weeks ago', '# اتحدّث لوحده من 3 أسابيع'],
  ['# MERIDIAN SUPPLY ROUTE 2.0 | written for a 3-trip shift', '# طريق إمداد ميريديان 2.0 | مكتوب لوردية من 3 مشاوير'],
  ['# note', '# ملاحظة'],

  // Building hints
  ['# Hint 1: Tell the Workshop to craft a kit:  craft repair kit', '# تلميح 1: قول للورشة تصنع طقم:  اصنع طقم تصليح'],
  ['# Hint 2: Send finished kits to storage:  route output to warehouse', '# تلميح 2: ابعت الأطقم الجاهزة للتخزين:  ودّي الإنتاج إلى المخزن'],
  ['# Hint 3: Optional safety check:  if materials > 10:  (then indent "craft repair kit" 4 spaces)', '# تلميح 3: للأمان لو حبيت:  لو المواد > 10:  (وابدأ سطر "اصنع طقم تصليح" بـ 4 مسافات)'],
  ['# Hint 1: Route Food output to storage:  route output to warehouse', '# تلميح 1: ابعت الأكل للتخزين:  ودّي الإنتاج إلى المخزن'],
  ['# Hint 2: Grow a batch on demand:  grow food', '# تلميح 2: ازرع دفعة وقت ما تحتاج:  ازرع أكل'],
  ['# Hint 3: Log to Console (K):  say "Harvest ready"', '# تلميح 3: اكتب في السجلات:  قول "الحصاد جاهز"'],
  ['# Hint 1: Check for night:  if is_night:', '# تلميح 1: اتأكد إن الدنيا ليل:  لو الدنيا ليل:'],
  ['# Hint 2: Indent 4 spaces and write:  turn on', '# تلميح 2: ابدأ بـ 4 مسافات واكتب:  شغّل'],
  ['# Hint 3: Add "else:" at 0 indent, then indent 4 spaces and write:  turn off', '# تلميح 3: زوّد "غير كده:" من أول السطر، وتحتها بـ 4 مسافات اكتب:  اطفي'],
  ['# Hint 1: Keep the pump active:  pump water', '# تلميح 1: خلّي المضخة شغالة:  ضخ مياه'],
  ['# Hint 2: Log water status:  say "Water pressure nominal"', '# تلميح 2: اعرض حالة المياه:  قول "ضغط المياه تمام"'],
  ['# Hint 1: Log stock status to Console (K):  say "Warehouse ready"', '# تلميح 1: اعرض حالة المخزون في السجلات:  قول "المخزن جاهز"'],
  ['# Hint 2: Warn when low:  if materials < 10:  then  say "Low on materials"', '# تلميح 2: نبّه لما المواد تقل:  لو المواد < 10:  وتحتها  قول "المواد قليلة"'],
  ['# Hint 1: Keep the array online:  turn on', '# تلميح 1: خلّي الألواح شغالة:  شغّل'],
  ['# Hint 2: Log power status:  say "Solar online"', '# تلميح 2: اعرض حالة الكهربا:  قول "الألواح شغالة"'],
  ['# Hint 1: Check charge:  if battery_percent >= 20:', '# تلميح 1: اتأكد من الشحن:  لو نسبة البطارية >= 20:'],

  // Cart hints
  ['# Hint 1: Before the loop, create a variable starting at 0:  set trips to 0', '# تلميح 1: قبل التكرار، اعمل متغيّر يبدأ من 0:  خلّي المشاوير تبقى 0'],
  ['# Hint 2: Inside the loop after "drop all", add 1:  set trips to trips + 1', '# تلميح 2: جوه التكرار بعد "نزّل الكل"، زوّد 1:  خلّي المشاوير تبقى المشاوير + 1'],
  ['# Hint 3: Right below that, print the count out loud:  say trips', '# تلميح 3: تحتها على طول، اعرض العدد:  قول المشاوير'],
  ['# Hint 1: Right before "drop all", check if the Hub is full:  if hub is full:', '# تلميح 1: قبل "نزّل الكل" على طول، شوف المركز مليان ولا لأ:  لو المركز مليان:'],
  ['# Hint 2: Indent 4 spaces under "if hub is full:" and write:  wait 2 seconds', '# تلميح 2: تحت "لو المركز مليان:" ابدأ بـ 4 مسافات واكتب:  استنى 2 ثانية'],
  ['# Hint 3: Add "else:" at the same indent as "if", then indent "drop all" under it', '# تلميح 3: زوّد "غير كده:" على نفس مستوى "لو"، وحط "نزّل الكل" تحتها بـ 4 مسافات'],
  ['# Hint 1: At the top of your script, define:  function bring_scrap():', '# تلميح 1: في أول الكود اكتب:  دالة هات_الخردة():'],
  ['# Hint 2: Indent your 4 haul steps (go to scrap pile / pick up materials / go to warehouse / drop all) by 4 spaces', '# تلميح 2: حط خطوات النقل الأربعة تحتها بـ 4 مسافات (روح كومة الخردة / شيل مواد / روح المخزن / نزّل الكل)'],
  ['# Hint 3: Below the function (0 indent), call it:  bring_scrap()  then  say "Trip complete"  then  bring_scrap()', '# تلميح 3: تحت الدالة ومن أول السطر ناديها:  هات_الخردة()  وبعدين  قول "المشوار تم"  وبعدين  هات_الخردة()'],
  ['# Hint 1: Rename your function to take 2 inputs:  function haul(source, dest):', '# تلميح 1: غيّر الدالة عشان تاخد قيمتين:  دالة انقل(من_فين، على_فين):'],
  ['# Hint 2: Inside it, replace hardcoded names with:  go to source  and  go to dest', '# تلميح 2: جواها، بدّل الأماكن الثابتة بـ:  روح من_فين  و  روح على_فين'],
  ['# Hint 3: Below it, call it twice:  haul("scrap pile", "warehouse")  and  haul("east scrap pile", "warehouse")', '# تلميح 3: تحتها، ناديها مرتين:  انقل("كومة الخردة"، "المخزن")  و  انقل("كومة الخردة الشرقية"، "المخزن")'],
  ['# Hint 1: Keep your haul(source, dest) function! Above it, add:  function pick_dest():', '# تلميح 1: سيب دالة انقل(من_فين، على_فين) زي ما هي! وفوقها زوّد:  دالة اختار_المكان():'],
  ['# Hint 2: Inside pick_dest():  if hub is full: -> return "warehouse"  else: -> return "hub"  (or "building site"!)', '# تلميح 2: جوه اختار_المكان():  لو المركز مليان: وتحتها رجّع "المخزن"  غير كده: وتحتها رجّع "المركز"  (أو "موقع البناء"!)'],
  ['# Hint 3: At the bottom:  set dest to pick_dest()  then  haul("scrap pile", dest)', '# تلميح 3: في الآخر:  خلّي على_فين يبقى اختار_المكان()  وبعدين  انقل("كومة الخردة"، على_فين)'],
  ['# Hint 1: Keep your haul(source, dest) and pick_dest() functions at the top — no need to erase them!', '# تلميح 1: سيب انقل(من_فين، على_فين) واختار_المكان() فوق زي ما هم، مش محتاج تمسحهم!'],
  ['# Hint 2: Below them, list your piles:  set piles to ["scrap pile", "east scrap pile"]', '# تلميح 2: تحتهم، اعمل قائمة بالأكوام:  خلّي الأكوام تبقى ["كومة الخردة"، "كومة الخردة الشرقية"]'],
  ['# Hint 3: Loop through them:  for each pile in piles:  ->  set dest to pick_dest()  ->  haul(pile, dest)', '# تلميح 3: عدّي عليهم:  لكل كومة في الأكوام:  وتحتها  خلّي على_فين يبقى اختار_المكان()  وبعدين  انقل(كومة، على_فين)'],
  ['# Hint 1: Keep your functions & list, and add empty "roadside scrap" first:  set piles to ["roadside scrap", "scrap pile", "east scrap pile"]', '# تلميح 1: سيب الدوال والقائمة، وزوّد "خردة الطريق" الفاضية في الأول:  خلّي الأكوام تبقى ["خردة الطريق"، "كومة الخردة"، "كومة الخردة الشرقية"]'],
  ['# Hint 2: Inside "for each pile in piles:", wrap your call in "try:" (indented) and add "on error:" -> say "Pile empty, skipping!"', '# تلميح 2: جوه "لكل كومة في الأكوام:"، حط النداء تحت "جرّب:"، وزوّد "لو حصلت مشكلة:" وتحتها قول "الكومة فاضية، بفوّتها!"'],
  ['# Hint 3: Bonus — wrap the whole "for each" inside "repeat forever:" and return "building site" in pick_dest() so Cart-1 serves the camp forever!', '# تلميح 3: زيادة: حط "لكل" كلها جوه "كرّر على طول:"، ورجّع "موقع البناء" من اختار_المكان()، والعربية هتخدم المخيم على طول!'],
];

const EN_TO_AR = new Map(COMMENT_ENTRIES);
const AR_TO_EN = new Map(COMMENT_ENTRIES.map(([en, ar]) => [ar, en]));

/** `text` starts at the spaces before `#`; they are kept. */
function mapComment(text: string, lookup: (body: string) => string | undefined): string {
  const body = text.trim();
  const found = lookup(body);
  return found === undefined ? text : text.replace(body, () => found);
}

export function translateCommentToArabic(text: string): string {
  return mapComment(text, (body) => {
    const exact = EN_TO_AR.get(body);
    if (exact) return exact;
    const control = /^# (.+) control$/.exec(body);
    if (!control) return undefined;
    const place = translatePlaceToArabic(control[1]);
    return place === control[1] ? undefined : `# التحكم في ${place}`;
  });
}

export function translateCommentToEnglish(text: string): string {
  return mapComment(text, (body) => {
    const exact = AR_TO_EN.get(body);
    if (exact) return exact;
    const control = /^# التحكم في (.+)$/.exec(body);
    if (!control) return undefined;
    const place = translatePlaceToEnglish(control[1]);
    if (place === control[1]) return undefined;
    return `# ${place.replace(/\b[a-z]/g, (c) => c.toUpperCase())} control`;
  });
}

export const SHIPPED_COMMENTS = COMMENT_ENTRIES;
