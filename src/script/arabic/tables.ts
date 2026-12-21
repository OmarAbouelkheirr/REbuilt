/**
 * Bijective vocabulary tables for Arabic REBOOT Script:
 * - Places (canonical English <-> canonical Arabic + feminine flag + aliases)
 * - Known lesson/shipped variable & function names
 * - Shipped quoted messages (say / send / when message / nadia.bring)
 * - Keywords and command words (for collision checks & Arabic typo suggestions)
 *
 * Pure TypeScript: no React or Three.js (enforced by ESLint).
 */
import { isFeminineArabicWord, normalizeArabic, stripAl, stripDisplayAl } from './normalize';

export interface PlaceEntry {
  en: string;
  ar: string;
  /** True when `مليانة`/`فاضية` should be used instead of `مليان`/`فاضي`. */
  feminine: boolean;
  /** Optional extra Arabic aliases accepted as input (normalized automatically). */
  aliases?: string[];
}

/**
 * Every known world place, building, node, marker, and POI.
 * Rule: every English name has exactly one Arabic display form and no two English names share one.
 */
export const PLACE_ENTRIES: readonly PlaceEntry[] = [
  // Core buildings
  { en: 'hub', ar: 'المركز', feminine: false },
  { en: 'central hub', ar: 'المركز الرئيسي', feminine: false },
  { en: 'warehouse', ar: 'المخزن', feminine: false },
  { en: 'storage', ar: 'التخزين', feminine: false },
  { en: 'workshop', ar: 'الورشة', feminine: true },
  { en: 'generator', ar: 'المولّد', feminine: false },
  { en: 'shelter', ar: 'المأوى', feminine: false },
  { en: 'water pump', ar: 'مضخة المياه', feminine: true, aliases: ['المضخة', 'طلمبة المياه'] },
  { en: 'hydro farm', ar: 'المزرعة المائية', feminine: true },
  { en: 'farm', ar: 'المزرعة', feminine: true },
  { en: 'solar array', ar: 'الألواح الشمسية', feminine: true },
  { en: 'solar', ar: 'الألواح', feminine: true },
  { en: 'battery bank', ar: 'بنك البطاريات', feminine: false },
  { en: 'comm tower', ar: 'برج الاتصالات', feminine: false },
  { en: 'radio tower', ar: 'برج الراديو', feminine: false },
  { en: 'floodlight', ar: 'الكشّاف', feminine: false },
  { en: 'lamp', ar: 'كشّاف الإضاءة', feminine: false },
  { en: 'garage', ar: 'الجراج', feminine: false },

  // Scrap piles & caches
  { en: 'scrap pile', ar: 'كومة الخردة', feminine: true },
  { en: 'east scrap pile', ar: 'كومة الخردة الشرقية', feminine: true },
  { en: 'north scrap pile', ar: 'كومة الخردة الشمالية', feminine: true },
  { en: 'south scrap pile', ar: 'كومة الخردة الجنوبية', feminine: true },
  { en: 'west scrap pile', ar: 'كومة الخردة الغربية', feminine: true },
  { en: 'northeast scrap pile', ar: 'كومة الخردة الشمالية الشرقية', feminine: true },
  { en: 'roadside scrap', ar: 'خردة الطريق', feminine: true },
  { en: 'ridge scrap', ar: 'خردة التل', feminine: true },
  { en: 'scraps', ar: 'أقرب خردة', feminine: true },
  { en: 'distant scrap', ar: 'خردة بعيدة', feminine: true },
  { en: 'building site', ar: 'موقع البناء', feminine: false },
  { en: 'supply cache', ar: 'مخزن الإمدادات', feminine: false },
  { en: 'food cache', ar: 'مخزن الأكل المدفون', feminine: false },

  // Prologue markers
  { en: 'road east', ar: 'الطريق الشرقي', feminine: false },
  { en: 'road west', ar: 'الطريق الغربي', feminine: false },

  // Valley POIs (codes + full names)
  { en: 'rail yard', ar: 'ساحة القطر', feminine: true },
  { en: 'depot', ar: 'المستودع القديم', feminine: false },
  { en: 'convoy', ar: 'القافلة', feminine: true },
  { en: 'far valley', ar: 'الوادي البعيد', feminine: false },
  { en: 'derelict rail yard', ar: 'ساحة القطر المهجورة', feminine: true },
  { en: 'collapsed depot', ar: 'المستودع المنهار', feminine: false },
  { en: 'old roadside garage', ar: 'الجراج القديم', feminine: false },
  { en: 'sealed relief convoy', ar: 'قافلة الإغاثة', feminine: true },
  { en: 'far valley orchard', ar: 'بستان الوادي البعيد', feminine: false },
];

export interface NameEntry {
  en: string;
  ar: string;
  /** True when `تبقى` should be used in `خلّي <name> تبقى <value>`. */
  feminine?: boolean;
}

/**
 * Known variable, parameter, and function names used across shipped lessons, toolbox, and blocks.
 * Rule: bijective, compound names use `_`, never collides with any keyword or place.
 */
export const NAME_ENTRIES: readonly NameEntry[] = [
  { en: 'trips', ar: 'المشاوير', feminine: true },
  { en: 'trip_count', ar: 'عدد_المشاوير', feminine: false },
  { en: 'done', ar: 'الخلصان', feminine: false },
  { en: 'pile', ar: 'كومة', feminine: true },
  { en: 'piles', ar: 'الأكوام', feminine: true },
  { en: 'site', ar: 'موقع', feminine: false },
  { en: 'sites', ar: 'المواقع', feminine: true },
  { en: 'source', ar: 'من_فين', feminine: false },
  { en: 'dest', ar: 'على_فين', feminine: false },
  { en: 'src', ar: 'المصدر', feminine: false },
  { en: 'dst', ar: 'الوجهة', feminine: true },
  { en: 'target', ar: 'الهدف', feminine: false },
  { en: 'store', ar: 'مكان_التخزين', feminine: false },
  { en: 'count', ar: 'العدّاد', feminine: false },
  { en: 'bring_scrap', ar: 'هات_الخردة' },
  { en: 'bring_east', ar: 'هات_الشرقية' },
  { en: 'haul', ar: 'انقل' },
  { en: 'pick_dest', ar: 'اختار_المكان' },
  { en: 'pick_store', ar: 'اختار_المخزن' },
  { en: 'pick', ar: 'اختار' },
];

export interface MessageEntry {
  en: string;
  ar: string;
}

/**
 * Fixed two-way table for shipped quoted strings (say / send / when message / nadia.bring).
 * Arbitrary player-typed text stays as typed.
 */
export const QUOTED_MESSAGE_ENTRIES: readonly MessageEntry[] = [
  { en: 'Trip done!', ar: 'المشوار خلص!' },
  { en: 'Trip complete', ar: 'المشوار تم' },
  { en: 'Delivery done!', ar: 'التوصيلة خلصت!' },
  { en: 'Haul done', ar: 'النقل خلص' },
  { en: 'On my way', ar: 'في الطريق' },
  { en: 'need food', ar: 'محتاجين أكل' },
  { en: 'Kit ready', ar: 'الطقم جاهز' },
  { en: 'Warehouse ready', ar: 'المخزن جاهز' },
  { en: 'Warehouse stock check', ar: 'فحص مخزون المخزن' },
  { en: 'Checking camp', ar: 'بافحص المخيم' },
  { en: 'Hello', ar: 'أهلاً' },
  { en: 'Skipping empty pile', ar: 'بفوّت كومة فاضية' },
  { en: 'Pile empty, skipping!', ar: 'الكومة فاضية، بفوّتها!' },
  { en: 'Harvest ready', ar: 'الحصاد جاهز' },
  { en: 'Low on materials', ar: 'المواد قليلة' },
  { en: 'Next pile', ar: 'الكومة الجاية' },
  { en: 'Pump OK', ar: 'المضخة تمام' },
  { en: 'Pump nominal', ar: 'المضخة شغالة تمام' },
  { en: 'Water pressure nominal', ar: 'ضغط المياه تمام' },
  { en: 'Solar online', ar: 'الألواح شغالة' },
  { en: 'Status OK', ar: 'الحالة تمام' },
  { en: 'Stock check', ar: 'فحص المخزون' },
  { en: 'low', ar: 'قليل' },
  { en: 'ok', ar: 'تمام' },
  { en: 'scrap', ar: 'خردة' },
  { en: 'food', ar: 'أكل' },
  { en: 'supplies', ar: 'إمدادات' },
  { en: 'materials', ar: 'مواد' },
  // What Nadia reports (nadia.found)
  { en: 'nothing', ar: 'ولا حاجة' },
  { en: 'a mechanic', ar: 'ميكانيكي' },
  { en: 'an orchard full of food', ar: 'بستان مليان أكل' },
  { en: 'too far on foot', ar: 'بعيد أوي على المشي' },
  { en: 'a', ar: 'أ' },
  { en: 'b', ar: 'ب' },
];

const SEEN_EN = ' (seen before)';
const SEEN_AR = ' (شفناه قبل كده)';
const STATUS_SUFFIXES: ReadonlyArray<readonly [en: string, ar: string]> = [
  [' OK', ' تمام'],
  [' ready', ' جاهز للشغل'],
  [' updated', ' اتحدّث'],
];
const titleCase = (s: string) => s.replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** Canonical single-word Arabic keywords/commands (normalized) for collision checks & typo suggestions. */
export const ARABIC_KEYWORDS_DISPLAY: readonly string[] = [
  'روح',
  'شيل',
  'نزّل',
  'استنى',
  'قول',
  'ابعت',
  'اصنع',
  'ازرع',
  'ضخ',
  'أنتج',
  'اعمل',
  'ودّي',
  'شغّل',
  'اطفي',
  'استكشف',
  'كرّر',
  'طول',
  'لو',
  'غير',
  'خلّي',
  'اقف',
  'دالة',
  'رجّع',
  'لكل',
  'جرّب',
  'لما',
  'وكمان',
  'أو',
  'مش',
  'صح',
  'غلط',
  'مليان',
  'مليانة',
  'فاضي',
  'فاضية',
  'يبقى',
  'تبقى',
  'هو',
  'في',
];

export const ARABIC_KEYWORDS_NORM = new Set(ARABIC_KEYWORDS_DISPLAY.map(normalizeArabic));

// ─── Lookup maps built once from the canonical tables ─────────────────────────

const placeEnToEntry = new Map<string, PlaceEntry>();
const placeArNormToEntry = new Map<string, PlaceEntry>();

for (const entry of PLACE_ENTRIES) {
  placeEnToEntry.set(entry.en.toLowerCase(), entry);
  const norm = normalizeArabic(entry.ar);
  placeArNormToEntry.set(norm, entry);
  // Also accept without leading ال on the first word (e.g. مركز -> hub, مخزن -> warehouse).
  const words = norm.split(' ');
  const withoutAl = [stripAl(words[0]), ...words.slice(1)].join(' ');
  if (withoutAl !== norm && !placeArNormToEntry.has(withoutAl)) {
    placeArNormToEntry.set(withoutAl, entry);
  }
  if (entry.aliases) {
    for (const a of entry.aliases) {
      const an = normalizeArabic(a);
      if (!placeArNormToEntry.has(an)) placeArNormToEntry.set(an, entry);
      const aw = an.split(' ');
      const aNoAl = [stripAl(aw[0]), ...aw.slice(1)].join(' ');
      if (aNoAl !== an && !placeArNormToEntry.has(aNoAl)) placeArNormToEntry.set(aNoAl, entry);
    }
  }
}

const nameEnToEntry = new Map<string, NameEntry>();
const nameArNormToEntry = new Map<string, NameEntry>();
for (const entry of NAME_ENTRIES) {
  nameEnToEntry.set(entry.en.toLowerCase(), entry);
  nameArNormToEntry.set(normalizeArabic(entry.ar), entry);
}

const msgEnToAr = new Map<string, string>();
const msgEnLowerToAr = new Map<string, string>();
const msgArNormToEn = new Map<string, string>();
for (const entry of QUOTED_MESSAGE_ENTRIES) {
  msgEnToAr.set(entry.en, entry.ar);
  msgEnLowerToAr.set(entry.en.toLowerCase(), entry.ar);
  msgArNormToEn.set(normalizeArabic(entry.ar), entry.en);
}

// ─── Public table helpers ─────────────────────────────────────────────────────

/** Translates an English place name to its canonical Arabic form (handles `<place> <N>` and `<place> site`). */
export function translatePlaceToArabic(enPlace: string): string {
  const trimmed = enPlace.trim();
  if (!trimmed) return trimmed;
  const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');

  const exact = placeEnToEntry.get(lower);
  if (exact) return exact.ar;

  // Numbered place: "warehouse 2", "distant scrap 3"
  const numMatch = /^(.+?)\s+(\d+)$/.exec(lower);
  if (numMatch) {
    const base = placeEnToEntry.get(numMatch[1]);
    if (base) return `${stripDisplayAl(base.ar)} ${numMatch[2]}`;
  }

  // Construction site: "<X> site" (except "building site" which matched exact above)
  const siteMatch = /^(.+?)\s+site$/.exec(lower);
  if (siteMatch) {
    // Recursive, so "solar 2 site" becomes "موقع ألواح 2".
    const base = translatePlaceToArabic(siteMatch[1]);
    if (base !== siteMatch[1]) return `موقع ${stripDisplayAl(base)}`;
  }

  return trimmed;
}

/** Translates an Arabic place name back to its canonical English form (handles `<place> <N>` and `موقع <place>`). */
export function translatePlaceToEnglish(arPlace: string): string {
  const trimmed = arPlace.trim();
  if (!trimmed) return trimmed;
  const norm = normalizeArabic(trimmed);

  const exact = placeArNormToEntry.get(norm);
  if (exact) return exact.en;

  // Numbered place: "مخزن 2" or "المخزن 2"
  const numMatch = /^(.+?)\s+(\d+)$/.exec(norm);
  if (numMatch) {
    const base = placeArNormToEntry.get(numMatch[1]);
    if (base) return `${base.en} ${numMatch[2]}`;
  }

  // Construction site: "موقع <X>" (except "موقع البناء" which matched exact above)
  if (norm.startsWith('موقع ')) {
    const rest = norm.slice('موقع '.length).trim();
    const base = translatePlaceToEnglish(rest);
    if (base !== rest) return `${base} site`;
  }

  return trimmed;
}

/** True if the English place name (or its Arabic equivalent) is feminine for `مليانة`/`فاضية`. */
export function isPlaceFeminine(enOrArPlace: string): boolean {
  const lower = enOrArPlace.trim().toLowerCase().replace(/\s+/g, ' ');
  if (lower === 'cargo' || lower === 'load' || lower === 'my cargo' || lower === '__cargo__') return true;
  const exact = placeEnToEntry.get(lower);
  if (exact) return exact.feminine;
  const numMatch = /^(.+?)\s+\d+$/.exec(lower);
  if (numMatch) {
    const base = placeEnToEntry.get(numMatch[1]);
    if (base) return base.feminine;
  }
  if (lower.endsWith(' site')) return false;
  const arNorm = normalizeArabic(enOrArPlace);
  const arExact = placeArNormToEntry.get(arNorm);
  if (arExact) return arExact.feminine;
  // Check first word for known feminine nouns (كومة، ورشة، مزرعة، مضخة، حمولة)
  const firstWord = stripAl(arNorm.split(' ')[0] ?? '');
  if (['كومه', 'ورشه', 'مزرعه', 'مضخه', 'حموله', 'خرده', 'قافله', 'ساحه', 'الواح'].includes(firstWord)) {
    return true;
  }
  return isFeminineArabicWord(enOrArPlace.split(/\s+/)[0] ?? '');
}

/** Translates a known English identifier (variable/parameter/function) to Arabic, or returns it unchanged. */
export function translateNameToArabic(enName: string): string {
  const entry = nameEnToEntry.get(enName.toLowerCase());
  return entry ? entry.ar : enName;
}

/** Translates a known Arabic identifier back to English, or returns it unchanged. */
export function translateNameToEnglish(arName: string): string {
  const entry = nameArNormToEntry.get(normalizeArabic(arName));
  return entry ? entry.en : arName;
}

/** Returns `تبقى` or `يبقى` for `set <name> to <val>`. */
export function setVerbForName(enName: string, arName: string): 'تبقى' | 'يبقى' {
  const entry = nameEnToEntry.get(enName.toLowerCase());
  if (entry && entry.feminine !== undefined) return entry.feminine ? 'تبقى' : 'يبقى';
  return isFeminineArabicWord(arName) ? 'تبقى' : 'يبقى';
}

/**
 * Translates a quoted string literal (without outer quotes) from English to Arabic.
 * When `expectPlace` is true, also checks place names; otherwise checks shipped messages and exact place names.
 */
export function translateQuotedTextToArabic(enText: string, expectPlace = false): string {
  if (enText.endsWith(SEEN_EN)) {
    return translateQuotedTextToArabic(enText.slice(0, -SEEN_EN.length), expectPlace) + SEEN_AR;
  }
  const msg = msgEnToAr.get(enText) ?? msgEnLowerToAr.get(enText.toLowerCase());
  if (msg !== undefined) return msg;
  const place = translatePlaceToArabic(enText);
  if (place !== enText) return place;
  // Status lines the game builds from a building name, like "Water Pump OK".
  for (const [en, ar] of STATUS_SUFFIXES) {
    if (!enText.endsWith(en)) continue;
    const name = enText.slice(0, -en.length);
    const arName = translatePlaceToArabic(name);
    if (arName !== name && titleCase(name) === name) return arName + ar;
  }
  if (expectPlace) return enText;
  return enText;
}

/** Translates a quoted string literal (without outer quotes) from Arabic back to English. */
export function translateQuotedTextToEnglish(arText: string, expectPlace = false): string {
  if (arText.endsWith(SEEN_AR)) {
    return translateQuotedTextToEnglish(arText.slice(0, -SEEN_AR.length), expectPlace) + SEEN_EN;
  }
  const norm = normalizeArabic(arText);
  const msg = msgArNormToEn.get(norm);
  if (msg !== undefined) return msg;
  const place = translatePlaceToEnglish(arText);
  if (place !== arText) return place;
  for (const [en, ar] of STATUS_SUFFIXES) {
    if (!arText.endsWith(ar)) continue;
    const name = arText.slice(0, -ar.length);
    const enName = translatePlaceToEnglish(name);
    if (enName !== name) return titleCase(enName) + en;
  }
  if (expectPlace) return arText;
  return arText;
}

/** True if the normalized Arabic string is a known place name (exact, numbered, or `موقع X`). */
export function isKnownArabicPlace(arPhrase: string): boolean {
  const norm = normalizeArabic(arPhrase);
  if (placeArNormToEntry.has(norm)) return true;
  const numMatch = /^(.+?)\s+(\d+)$/.exec(norm);
  if (numMatch && placeArNormToEntry.has(numMatch[1])) return true;
  if (norm.startsWith('موقع ')) {
    const rest = norm.slice('موقع '.length).trim();
    if (isKnownArabicPlace(rest)) return true;
  }
  return false;
}

/** True if the English string is a known place name (exact, numbered, or `X site`). */
export function isKnownEnglishPlace(enPhrase: string): boolean {
  const lower = enPhrase.trim().toLowerCase().replace(/\s+/g, ' ');
  if (placeEnToEntry.has(lower)) return true;
  const numMatch = /^(.+?)\s+\d+$/.exec(lower);
  if (numMatch && placeEnToEntry.has(numMatch[1])) return true;
  const siteMatch = /^(.+?)\s+site$/.exec(lower);
  if (siteMatch && isKnownEnglishPlace(siteMatch[1])) return true;
  return false;
}
