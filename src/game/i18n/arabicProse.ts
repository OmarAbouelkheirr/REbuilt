/**
 * Translates English REBOOT Script code fragments embedded in Arabic UI prose
 * when Arabic programming mode is active (`locale === 'ar-EG' && codeLanguage === 'ar'`).
 * Never called when English UI or Arabic-UI-with-English-code is active.
 */
import { translateInlineCodeToArabic, translateQuotedTextToArabic } from '../../script/arabic';

const KEEP_EXACT = new Set([
  'HUB',
  'REBOOT',
  'REBOOT Script',
  'MERIDIAN',
  'Cart-1',
  'Cart-2',
  'R-7',
  'AI',
  'kW',
  'kWh',
  'OFF',
  'ON',
  'English',
  'JSON',
  'PDF',
  'GPS',
]);

/** Parenthetical dual-language English glosses after Arabic text to drop in Arabic code mode.
 *  The space is required: `haul(source, dest)` is a call, not a gloss. */
const DUAL_GLOSS_RE = /\s+\(([A-Za-z][A-Za-z0-9 _/:.,<>'"-]{1,40})\)/g;

const KEEP_PAREN =
  /^(?:[A-Z]|kW|kWh|Ctrl|Alt|Shift|Tab|Esc|Space|Enter|WASD|AI|HUB|MERIDIAN|REBOOT|Cart-\d|R-\d|AND|OR|NOT|\d+[ms]?|[\d–: ]+)$/;

type CodeRule = [RegExp, string | ((...args: string[]) => string)];

/** Ordered multi-word & single-word REBOOT Script terms that appear unquoted in Arabic prose. */
const RULES: readonly CodeRule[] = [
  [/\bwhen nadia returns:?/gi, 'لما نادية ترجع:'],
  [/\bwhen returns\b/gi, 'لما نادية ترجع'],
  [/(بمدخلات)\s+parameters\b/gi, '$1'],
  [/\bHello\b/g, 'أهلاً'],
  [/\bnadia\.explore\(([^)]*)\)/g, (_m, a: string) => `نادية.استكشفي(${a ? translateInlineCodeToArabic(a) : ''})`],
  [/\bnadia\.bring\(([^)]*)\)/g, (_m, a: string) => `نادية.هاتي(${a ? translateInlineCodeToArabic(a) : ''})`],
  [/\bnadia\.explore\b/g, 'نادية.استكشفي'],
  [/\bnadia\.bring\b/g, 'نادية.هاتي'],
  [/\bnadia\.found\b/g, 'نادية.لقت_إيه'],
  [/\btry\s*\/\s*on error\b/gi, 'جرّب / لو حصلت مشكلة'],
  [/\bif\s*\/\s*else\b/gi, 'لو / غير كده'],
  [/\belse if\b/gi, 'غير كده لو'],
  [/\bon error:?\b/gi, 'لو حصلت مشكلة'],
  [/\bfor each\s+pile\s+in\s+piles:?\b/gi, 'لكل كومة في الأكوام'],
  [/\bfor each\s+site\s+in\s+sites:?\b/gi, 'لكل موقع في المواقع'],
  [/\bfor each\s+pile\s+in\b/gi, 'لكل كومة في'],
  [/\bfor each\s+site\s+in\b/gi, 'لكل موقع في'],
  [/\bfor each\b/gi, 'لكل'],
  [/\bFor-Each\b/g, 'لكل'],
  [/\brepeat forever:?\b/gi, 'كرّر على طول'],
  [/\bRepeat\s*×(\d+)/g, 'كرّر ×$1'],
  [/\bif\s+hub\s+is\s+not\s+full:?\b/gi, 'لو المركز مش مليان'],
  [/\bif\s+hub\s+is\s+full:?\b/gi, 'لو المركز مليان'],
  [/\bhub\s+is\s+not\s+full\b/gi, 'المركز مش مليان'],
  [/\bhub\s+is\s+full\b/gi, 'المركز مليان'],
  [/\bset\s+trips\s+to\b/gi, 'خلّي المشاوير تبقى'],
  [/\bset\s+dest\s+to\b/gi, 'خلّي على_فين يبقى'],
  [/\bset\s+piles\s+to\b/gi, 'خلّي الأكوام تبقى'],
  [/\bset\s+sites\s+to\b/gi, 'خلّي المواقع تبقى'],
  [/\bset\s+done\s+to\b/gi, 'خلّي الخلصان يبقى'],
  [/\broute output to\b/gi, 'ودّي الإنتاج إلى'],
  [/\bcraft repair kit\b/gi, 'اصنع طقم تصليح'],
  [/\bpick up materials\b/gi, 'شيل مواد'],
  [/\bpick up food\b/gi, 'شيل أكل'],
  [/\bpick up\b/gi, 'شيل'],
  [/\bdrop all\b/gi, 'نزّل الكل'],
  [/\bgo to\b/gi, 'روح'],
  [/\bturn on\b/gi, 'شغّل'],
  [/\bturn off\b/gi, 'اطفي'],
  [/\bwait 2 seconds\b/gi, 'استنى 2 ثانية'],
  [/\bwait 2s\b/gi, 'استنى 2 ثانية'],
  [/\bwhen message\b/gi, 'لما توصل رسالة'],
  [/\bexplore next\b/gi, 'استكشف المكان الجاي'],
  [/\bsay-found\b/gi, 'قول نادية لقت إيه'],
  [/\bbattery_percent\b/g, 'نسبة البطارية'],
  [/\bis_night\b/g, 'الدنيا ليل'],
  [/\bis_day\b/g, 'الدنيا نهار'],
  [/\bbring_scrap\(([^)]*)\)/g, (_m, a: string) => `هات_الخردة(${a ? translateInlineCodeToArabic(a) : ''})`],
  [/\bbring_scrap\b/g, 'هات_الخردة'],
  [/\bpick_dest\(([^)]*)\)/g, (_m, a: string) => `اختار_المكان(${a ? translateInlineCodeToArabic(a) : ''})`],
  [/\bpick_dest\b/g, 'اختار_المكان'],
  [/\bpick_store\(([^)]*)\)/g, (_m, a: string) => `اختار_المخزن(${a ? translateInlineCodeToArabic(a) : ''})`],
  [/\bpick_store\b/g, 'اختار_المخزن'],
  [/\bhaul\(([^)]*)\)/g, (_m, a: string) => `انقل(${a ? translateInlineCodeToArabic(a) : ''})`],
  [/\bhaul\b/g, 'انقل'],
  [/\beast scrap pile\b/gi, 'كومة الخردة الشرقية'],
  [/\bnorth scrap pile\b/gi, 'كومة الخردة الشمالية'],
  [/\bsouth scrap pile\b/gi, 'كومة الخردة الجنوبية'],
  [/\bwest scrap pile\b/gi, 'كومة الخردة الغربية'],
  [/\bscrap pile\b/gi, 'كومة الخردة'],
  [/\broadside scrap\b/gi, 'خردة الطريق'],
  [/\bsupply cache\b/gi, 'مخزن الإمدادات'],
  [/\bbuilding site\b/gi, 'موقع البناء'],
  [/\brail yard\b/gi, 'ساحة القطر'],
  [/\bfar valley\b/gi, 'الوادي البعيد'],
  [/\bwater pump\b/gi, 'مضخة المياه'],
  [/\bhydro farm\b/gi, 'المزرعة المائية'],
  [/\bnorth farm\b/gi, 'المزرعة الشمالية'],
  [/\bset trips\b/gi, 'خلّي المشاوير'],
  [/\btrips\b/g, 'المشاوير'],
  [/\bpiles\b/g, 'الأكوام'],
  [/\bpile\b/g, 'كومة'],
  [/\bsites\b/g, 'المواقع'],
  [/\bsite\b/g, 'موقع'],
  [/\bsource\b/g, 'من_فين'],
  [/\bdest\b/g, 'على_فين'],
  [/\breturn\b/gi, 'رجّع'],
  [/\bfunction\b/gi, 'دالة'],
  [/\brepeat\b/gi, 'كرّر'],
  [/\bwhile\b/gi, 'طول ما'],
  [/\belse\b/gi, 'غير كده'],
  [/\btry\b/gi, 'جرّب'],
  [/\bstop\b/gi, 'اقف'],
  [/\bsay\b/gi, 'قول'],
  [/\bsend\b/gi, 'ابعت'],
  [/\bcraft\b/gi, 'اصنع'],
  [/\bwait\b/gi, 'استنى'],
  [/\bdrop\b/gi, 'نزّل'],
  [/\bif\b/gi, 'لو'],
  [/\bset\b/gi, 'خلّي'],
  [/\bexplore\b/gi, 'استكشفي'],
  [/\bbring\b/gi, 'هاتي'],
  [/\band\b/g, 'وكمان'],
  [/\bor\b/g, 'أو'],
  [/\bnot\b/g, 'مش'],
  [/\bcargo\b/gi, 'الحمولة'],
  [/\bmaterials\b/gi, 'المواد'],
  [/\bsupplies\b/gi, 'الإمدادات'],
  [/\bfood\b/gi, 'الأكل'],
  [/\bscraps\b/gi, 'أقرب خردة'],
  [/\bwarehouse\b/gi, 'المخزن'],
  [/\bworkshop\b/gi, 'الورشة'],
  // Lowercase `hub` is the Central Hub building in code; keep uppercase `HUB` for the AI assistant.
  [/\bhub\b/g, 'المركز'],
  [/\bdefine\b/gi, 'دالة'],
  [/\bWhen Run\b/g, 'عند التشغيل'],
  [/\bloop\b/gi, 'تكرار'],
  [/\bfull\b/gi, 'مليان'],
  [/\bempty\b/gi, 'فاضي'],
  [/\blist\b/gi, 'قائمة'],
  [/\bnothing\b/gi, 'ولا حاجة'],
  [/\bdo\b/g, 'نفّذ'],
  [/\bto\b/g, 'يبقى'],
  [/\bin\b/g, 'في'],
  [/\bis\b/g, 'هو'],
];

function shouldTranslateQuoted(inner: string): boolean {
  const t = inner.trim();
  if (!t || !/[A-Za-z]/.test(t)) return false;
  // Never alter template placeholders like "{name}" or "{code}"
  if (/^\{[A-Za-z0-9_]+\}$/.test(t)) return false;
  if (KEEP_EXACT.has(t)) return false;
  if (/^[A-Z0-9 -]+$/.test(t) && t.length <= 12) return false;
  return true;
}

function translateQuotedSegment(inner: string): string {
  const asMsg = translateQuotedTextToArabic(inner, false);
  if (asMsg !== inner) return asMsg;
  return translateInlineCodeToArabic(inner);
}

/**
 * Localizes English REBOOT Script code inside an Arabic UI string when Arabic code mode is on:
 * 1. Drops dual-language parenthetical English glosses like `(drop all)`, `(Loop)`.
 * 2. Translates quoted code segments (`"..."`, `«...»`, `` `...` ``).
 * 3. Translates unquoted REBOOT Script keywords/phrases/calls.
 */
export function localizeArabicCodeProse(text: string): string {
  if (!text || !/[A-Za-z]/.test(text)) return text;

  // Don't alter the Settings option "English (إنجليزي)"
  if (text === 'English (إنجليزي)') return text;

  let out = text;

  // 1. Drop dual-language parenthetical English glosses preceded by Arabic text
  if (/[\u0600-\u06FF]/.test(out)) {
    out = out.replace(DUAL_GLOSS_RE, (full, inner: string) => {
      if (KEEP_PAREN.test(inner.trim())) return full;
      return '';
    });
  }

  // 2. Translate quoted code segments ("...", `...`, «...»)
  out = out.replace(/"([^"\n]+)"/g, (full, inner: string) =>
    shouldTranslateQuoted(inner) ? `"${translateQuotedSegment(inner)}"` : full,
  );
  out = out.replace(/`([^`\n]+)`/g, (full, inner: string) =>
    shouldTranslateQuoted(inner) ? `\`${translateQuotedSegment(inner)}\`` : full,
  );
  out = out.replace(/«([^»\n]+)»/g, (full, inner: string) =>
    shouldTranslateQuoted(inner) ? `«${translateQuotedSegment(inner)}»` : full,
  );

  // 3. Translate remaining unquoted REBOOT Script keywords & calls
  for (const [re, rep] of RULES) {
    if (typeof rep === 'string') {
      out = out.replace(re, rep);
    } else {
      out = out.replace(re, rep);
    }
  }

  return out;
}
