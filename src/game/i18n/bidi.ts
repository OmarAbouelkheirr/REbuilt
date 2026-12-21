const LRM = '\u200e';
const RLM = '\u200f';
const ARABIC = /[\u0600-\u06ff]/;

/**
 * Keeps code and signed numbers readable inside a right-to-left Arabic sentence. Without invisible
 * direction marks the browser moves their outer punctuation, so `haul()` shows as `()haul`.
 */
export function fixBidi(text: string): string {
  if (!ARABIC.test(text) || text.startsWith(LRM) || text.startsWith(RLM)) return text;
  const fixed = text
    .replace(/"[A-Za-z_#][^"\u0600-\u06ff]*"/g, (m) => LRM + m + LRM)
    .replace(/[A-Za-z_][\w.]*\([^()\u0600-\u06ff]*\):?/g, (m) => m + LRM)
    .replace(/\b(?:try|error|else|returns|times|forever):/g, (m) => m + LRM)
    .replace(/(^|[\s(])([+\-−]\d)/g, (_, before: string, num: string) => before + LRM + num)
    .replace(/\d[\d.,/]* ?(?:kWh|kW|L)\b/g, (m) => LRM + m);
  const startsLatin = /^[^A-Za-z\u0600-\u06ff]*[A-Za-z]/.test(text);
  return fixed !== text || startsLatin ? RLM + fixed : text;
}
