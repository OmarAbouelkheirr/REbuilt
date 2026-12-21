/**
 * Arabic typing forgiveness & normalization helpers.
 * Pure TypeScript: no React or Three.js (enforced by ESLint).
 */

const TASHKEEL_TATWEEL = /[\u064B-\u065F\u0670\u0640]/g;

/**
 * Normalizes an Arabic word or phrase for tolerant matching:
 * - strips tashkeel (diacritics) and tatweel (kashida)
 * - folds أ إ آ ٱ → ا
 * - folds ى → ي
 * - folds ة → ه
 * - lowercases any ASCII letters
 * - collapses internal whitespace
 */
export function normalizeArabic(text: string): string {
  return text
    .replace(TASHKEEL_TATWEEL, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Strips a leading definite article "ال" (or normalized "ال") from an Arabic word. */
export function stripAl(word: string): string {
  const n = normalizeArabic(word);
  if (n.startsWith('ال') && n.length > 2) return n.slice(2);
  return n;
}

/** Strips leading "ال" from the first word of a display string (for "<place> 2" or "موقع <place>"). */
export function stripDisplayAl(phrase: string): string {
  if (phrase.startsWith('ال') && phrase.length > 2) return phrase.slice(2);
  return phrase;
}

/** Converts Arabic-Indic (٠-٩) and Extended Arabic-Indic (۰-۹) digits and Arabic decimal/percent signs to ASCII. */
export function normalizeArabicDigits(text: string): string {
  return text
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066B/g, '.')
    .replace(/\u066A/g, '%');
}

/** True if a string contains at least one Arabic letter. */
export function hasArabicLetters(text: string): boolean {
  return /[\u0621-\u064A\u066E-\u066F\u0671-\u06D3\u06FA-\u06FC]/.test(text);
}

/** True if an Arabic noun/name should take feminine agreement (تبقى / مليانة / فاضية). */
export function isFeminineArabicWord(word: string): boolean {
  const clean = word.replace(TASHKEEL_TATWEEL, '').trim();
  if (!clean) return false;
  return clean.endsWith('ة') || clean.endsWith('ات');
}

/**
 * Arabic count agreement for REBOOT Script:
 * - 3 to 10 (inclusive) → plural (`مرات`, `ثواني`)
 * - Variable or non-numeric expression → plural
 * - Every other number (0, 1, 2, 11, 20, ...) → singular (`مرة`, `ثانية`)
 */
export function shouldUseArabicPlural(countText: string): boolean {
  const n = Number(normalizeArabicDigits(countText.trim()));
  if (Number.isNaN(n)) return true; // variable or expression
  return Number.isInteger(n) && n >= 3 && n <= 10;
}
