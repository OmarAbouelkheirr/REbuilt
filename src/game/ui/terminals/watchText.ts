/** Watch panel wording for Arabic code: variable values and the result of each line that ran. */
import { formatValue, translateNameToArabic, type Value } from '../../../script';
import { displayQuotedText, type CodeLanguage } from '../../i18n';
import { translateSimText } from '../../i18n/content';

export function watchName(name: string, lang: CodeLanguage): string {
  return lang === 'ar' ? translateNameToArabic(name) : name;
}

export function watchValue(value: Value, lang: CodeLanguage): string {
  if (lang !== 'ar') return formatValue(value);
  if (Array.isArray(value)) return `[${value.map((v) => watchValue(v, lang)).join('، ')}]`;
  if (typeof value === 'boolean') return value ? 'صح' : 'غلط';
  return typeof value === 'string' ? displayQuotedText(value, true, lang) : formatValue(value);
}

const FIXED: Record<string, string> = {
  running: 'شغّال',
  stopped: 'وقف',
  true: 'صح',
  false: 'غلط',
  loop: 'تكرار',
  try: 'بيجرّب',
  return: 'رجوع',
  'true: loop again': 'صح: هيكرّر تاني',
  'false: loop ends': 'غلط: التكرار خلص',
};

/** Values as `formatValue` printed them: "scrap pile", "3", "[a, b]" or a list of arguments. */
const printed = (text: string) =>
  text
    .split(/(\[|\]|, )/)
    .map((part) => (part === ', ' ? '، ' : FIXED[part] && /^(true|false)$/.test(part) ? FIXED[part] : displayQuotedText(part, true, 'ar')))
    .join('');
const names = (text: string) => text.split(', ').map(translateNameToArabic).join('، ');

const PATTERNS: ReadonlyArray<[RegExp, (...m: string[]) => string]> = [
  [/^(\d+) times$/, (n) => `${n} ${Number(n) >= 3 && Number(n) <= 10 ? 'مرات' : 'مرة'}`],
  [/^(\d+) items$/, (n) => `عدد العناصر: ${n}`],
  [/^defined ([^(]+)\((.*)\)$/, (f, a) => `اتعرّفت ${translateNameToArabic(f)}(${names(a)})`],
  [/^call ([^(]+)\((.*)\)$/, (f, a) => `نداء ${translateNameToArabic(f)}(${printed(a)})`],
  [/^return (.*)$/s, (v) => `رجّع ${printed(v)}`],
  [/^listening for "(.*)"$/s, (m) => `مستني رسالة "${displayQuotedText(m, false, 'ar')}"`],
  [/^(?:failed|caught error): (.*)$/s, (m) => `مشكلة: ${translateSimText(m)}`],
  [/^([^\s(]+)\((.*)\) → (.*)$/s, (f, a, v) => `${translateNameToArabic(f)}(${printed(a)}) ← ${printed(v)}`],
  [/^(\S+) = (.*)$/s, (n, v) => `${translateNameToArabic(n)} = ${printed(v)}`],
];

export function watchResult(result: string, lang: CodeLanguage): string {
  if (lang !== 'ar') return result;
  if (FIXED[result]) return FIXED[result];
  for (const [re, say] of PATTERNS) {
    const m = re.exec(result);
    if (m) return say(...m.slice(1));
  }
  return result;
}
