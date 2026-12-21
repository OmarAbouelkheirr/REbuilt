/**
 * Pure Arabic programming mode translator for REBOOT Script.
 * Pure TypeScript: no React or Three.js (enforced by ESLint).
 */
import { levenshtein } from '../parser';
import { hasArabicLetters, normalizeArabic } from './normalize';
import {
  ARABIC_KEYWORDS_DISPLAY,
  ARABIC_KEYWORDS_NORM,
  NAME_ENTRIES,
  PLACE_ENTRIES,
  QUOTED_MESSAGE_ENTRIES,
  isKnownArabicPlace,
  isKnownEnglishPlace,
  isPlaceFeminine,
  translateNameToArabic,
  translateNameToEnglish,
  translatePlaceToArabic,
  translatePlaceToEnglish,
  translateQuotedTextToArabic,
  translateQuotedTextToEnglish,
} from './tables';
import { toArabic, toArabicWithMap } from './toArabic';
import { toEnglish, toEnglishWithMap } from './toEnglish';
import { mapArColToEn, mapArRangeToEn, mapEnColToAr, mapEnRangeToAr } from './types';

export type { ColumnSpan, LineMapping, TranslationResult } from './types';
export type { MessageEntry, NameEntry, PlaceEntry } from './tables';
export {
  ARABIC_KEYWORDS_DISPLAY,
  ARABIC_KEYWORDS_NORM,
  NAME_ENTRIES,
  PLACE_ENTRIES,
  QUOTED_MESSAGE_ENTRIES,
  hasArabicLetters,
  isKnownArabicPlace,
  isKnownEnglishPlace,
  isPlaceFeminine,
  mapArColToEn,
  mapArRangeToEn,
  mapEnColToAr,
  mapEnRangeToAr,
  normalizeArabic,
  toArabic,
  toArabicWithMap,
  toEnglish,
  toEnglishWithMap,
  translateNameToArabic,
  translateNameToEnglish,
  translatePlaceToArabic,
  translatePlaceToEnglish,
  translateQuotedTextToArabic,
  translateQuotedTextToEnglish,
};

/**
 * Translates an inline English REBOOT Script fragment (such as a toolbox label,
 * quoted code in a hint/error, or snippet) into Arabic.
 * Handles placeholder angle-brackets like `<place>`, `<check>`, `<name>`, `<value>`, `<store>`, `<list>`, `<x>`
 * and ellipses `...` cleanly.
 */
const PLACEHOLDER_MAP: Record<string, string> = {
  '<place>': '<مكان>',
  '<store>': '<مخزن>',
  '<check>': '<شرط>',
  '<name>': '<اسم>',
  '<value>': '<قيمة>',
  '<list>': '<قائمة>',
  '<x>': '<عنصر>',
  'N': 'ن',
};

export function translateInlineCodeToArabic(enFragment: string): string {
  const trimmed = enFragment.trim();
  if (!trimmed) return enFragment;

  // Preserve leading/trailing whitespace if any
  const lead = enFragment.slice(0, enFragment.length - enFragment.trimStart().length);
  const trail = enFragment.slice(enFragment.trimEnd().length);

  // Special multi-variant slash labels from toolbox / hints
  if (trimmed === 'is not full / is not empty') return `${lead}مش مليان / مش فاضي${trail}`;
  if (trimmed === 'and / or / not') return `${lead}وكمان / أو / مش${trail}`;
  if (trimmed === 'try: / on error:') return `${lead}جرّب: / لو حصلت مشكلة:${trail}`;
  if (trimmed === 'try / on error') return `${lead}جرّب / لو حصلت مشكلة${trail}`;
  if (trimmed === '# note') return `${lead}# ملاحظة${trail}`;
  if (trimmed === 'say "text"') return `${lead}قول "كلام"${trail}`;
  if (trimmed === 'send "message"') return `${lead}ابعت "رسالة"${trail}`;
  if (trimmed === 'when message "text":') return `${lead}لما توصل رسالة "كلام":${trail}`;
  if (trimmed === 'if ...:') return `${lead}لو ...:${trail}`;
  if (trimmed === 'else if ...:') return `${lead}غير كده لو ...:${trail}`;
  if (trimmed === 'while ...:') return `${lead}طول ما ...:${trail}`;
  if (trimmed === 'repeat N times:') return `${lead}كرّر ن مرات:${trail}`;
  if (trimmed === 'go to ...') return `${lead}روح ...${trail}`;
  if (trimmed === 'go to <name> site') return `${lead}روح موقع <اسم>${trail}`;
  if (trimmed === 'go to <site name>') return `${lead}روح <اسم الموقع>${trail}`;
  if (trimmed === 'set name to value') return `${lead}خلّي الاسم يبقى القيمة${trail}`;
  if (trimmed === 'function name():') return `${lead}دالة الاسم():${trail}`;
  if (trimmed === 'name()') return `${lead}الاسم()${trail}`;
  if (trimmed === 'north farm') return `${lead}المزرعة الشمالية${trail}`;
  if (trimmed === 'the') return `${lead}الـ${trail}`;
  if (trimmed === 'nadia.explore(...)') return `${lead}نادية.استكشفي(...)${trail}`;
  if (trimmed === 'nadia.explore("place")') return `${lead}نادية.استكشفي("مكان")${trail}`;

  const route = /^route → (.+)$/.exec(trimmed);
  if (route) return `${lead}ودّي الإنتاج ← ${translatePlaceToArabic(route[1])}${trail}`;

  // Temporarily replace {var} template placeholders, <placeholder>, and ... with safe tokens
  let work = trimmed;
  const restored: Array<[string, string]> = [];
  let idx = 0;
  work = work.replace(/\{[a-zA-Z0-9_]+\}/g, (m) => {
    const token = `__ph_${idx++}__`;
    restored.push([token, m]);
    return token;
  });
  work = work.replace(/<[a-z]+>/gi, (m) => {
    const token = `__ph_${idx++}__`;
    const ar = PLACEHOLDER_MAP[m.toLowerCase()] ?? m;
    restored.push([token, ar]);
    return token;
  });
  work = work.replace(/\.\.\./g, () => {
    const token = `__ph_${idx++}__`;
    restored.push([token, '...']);
    return token;
  });

  // Handle single-word keywords/commands that might appear standalone in error messages
  const singleMap: Record<string, string> = {
    if: 'لو',
    else: 'غير كده',
    'else if': 'غير كده لو',
    while: 'طول ما',
    repeat: 'كرّر',
    times: 'مرات',
    forever: 'على طول',
    set: 'خلّي',
    to: 'يبقى',
    stop: 'اقف',
    function: 'دالة',
    return: 'رجّع',
    for: 'لكل',
    'for each': 'لكل',
    try: 'جرّب',
    'on error': 'لو حصلت مشكلة',
    when: 'لما',
    'go to': 'روح',
    'pick up': 'شيل',
    drop: 'نزّل',
    'drop all': 'نزّل الكل',
    wait: 'استنى',
    say: 'قول',
    send: 'ابعت',
    craft: 'اصنع',
    'turn on': 'شغّل',
    'turn off': 'اطفي',
    'route output to': 'ودّي الإنتاج إلى',
    'explore next': 'استكشف المكان الجاي',
    is: 'هو',
    in: 'في',
    and: 'وكمان',
    or: 'أو',
    not: 'مش',
    cargo: 'الحمولة',
    materials: 'المواد',
    food: 'الأكل',
    supplies: 'الإمدادات',
    'repair kits': 'أطقم التصليح',
    'repair kit': 'طقم تصليح',
    is_night: 'الدنيا ليل',
    is_day: 'الدنيا نهار',
    battery_percent: 'نسبة البطارية',
  };
  const single = singleMap[work.toLowerCase()];
  let translated = single ?? toArabic(work);

  for (const [token, ar] of restored) {
    translated = translated.replaceAll(token, ar);
  }
  return `${lead}${translated}${trail}`;
}

/**
 * Suggests the closest canonical Arabic command/keyword for a misspelled Arabic word.
 * Returns null if the word is not Arabic or no candidate is within edit distance 2.
 */
export function suggestArabicCommand(word: string): string | null {
  if (!hasArabicLetters(word)) return null;
  const norm = normalizeArabic(word);
  if (!norm || ARABIC_KEYWORDS_NORM.has(norm)) return null;
  let best: string | null = null;
  let bestD = Infinity;
  for (const cand of ARABIC_KEYWORDS_DISPLAY) {
    const cn = normalizeArabic(cand);
    const d = levenshtein(norm, cn);
    if (d < bestD) {
      bestD = d;
      best = cand;
    }
  }
  const limit = Math.min(2, Math.max(1, Math.floor(norm.length / 2)));
  return bestD <= limit ? best : null;
}
