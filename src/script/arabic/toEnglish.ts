/**
 * Translates Arabic REBOOT Script back into canonical English REBOOT Script
 * with exact 1:1 line count, per-line column mapping, typing forgiveness,
 * and verbatim preservation of unedited lines via `previousEnglish`.
 *
 * Pure TypeScript: no React or Three.js (enforced by ESLint).
 */
import { translateCommentToEnglish } from './comments';
import { IDENT_CONT_RE, IDENT_START_RE } from '../lexer';
import { normalizeArabic, normalizeArabicDigits } from './normalize';
import {
  isKnownArabicPlace,
  translateNameToEnglish,
  translatePlaceToEnglish,
  translateQuotedTextToEnglish,
} from './tables';
import { toArabicWithMap } from './toArabic';
import type { ColumnSpan, LineMapping, TranslationResult } from './types';

interface ArTok {
  type: 'word' | 'num' | 'str' | 'op' | 'colon' | 'lparen' | 'rparen' | 'lbracket' | 'rbracket' | 'comma' | 'raw';
  text: string;
  norm: string;
  from: number;
  to: number;
}

const OPS = ['>=', '<=', '!=', '==', '≠', '≥', '≤', '>', '<', '=', '+', '-', '*', '/'];

function splitIndentAndComment(raw: string): { indent: string; codeStart: number; comment: string; commentStart: number } {
  let i = 0;
  while (i < raw.length && (raw[i] === ' ' || raw[i] === '\t')) i += 1;
  const indent = raw.slice(0, i);
  let quote: string | null = null;
  let commentStart = raw.length;
  for (let j = i; j < raw.length; j++) {
    const ch = raw[j];
    if (quote) {
      if (
        ch === quote ||
        (quote === '“' && ch === '”') ||
        (quote === '«' && ch === '»') ||
        (quote === '"' && ch === '”')
      ) {
        quote = null;
      }
    } else if (ch === '"' || ch === "'" || ch === '“' || ch === '«') {
      quote = ch;
    } else if (ch === '#') {
      let ws = j;
      while (ws > i && (raw[ws - 1] === ' ' || raw[ws - 1] === '\t')) ws -= 1;
      commentStart = ws;
      break;
    }
  }
  return {
    indent,
    codeStart: i,
    comment: raw.slice(commentStart),
    commentStart,
  };
}

const DIGIT_RE = /[0-9\u0660-\u0669\u06F0-\u06F9]/;
const DECIMAL_RE = /[0-9\u0660-\u0669\u06F0-\u06F9.\u066B]/;

function tokenizeAr(raw: string, start: number, end: number): ArTok[] {
  const tokens: ArTok[] = [];
  let i = start;
  while (i < end) {
    const ch = raw[i];
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === '"' || ch === '“' || ch === '”' || ch === '«' || ch === "'") {
      const close = ch === '“' ? '”' : ch === '«' ? '»' : ch;
      let j = i + 1;
      while (j < end && raw[j] !== close && !(close === '"' && raw[j] === '”')) j += 1;
      const tokEnd = j < end ? j + 1 : end;
      const inner = raw.slice(i + 1, j < end ? j : end);
      tokens.push({
        type: 'str',
        text: raw.slice(i, tokEnd),
        norm: inner,
        from: i,
        to: tokEnd,
      });
      i = tokEnd;
      continue;
    }
    if (DIGIT_RE.test(ch) || ((ch === '.' || ch === '\u066B') && DIGIT_RE.test(raw[i + 1] ?? ''))) {
      let j = i;
      while (j < end && DECIMAL_RE.test(raw[j])) j += 1;
      const text = raw.slice(i, j);
      tokens.push({ type: 'num', text, norm: normalizeArabicDigits(text), from: i, to: j });
      i = j;
      continue;
    }
    // Arabic or Latin identifier (also allow tatweel inside words like `لـ` and dots for `نادية.استكشفي`)
    if (IDENT_START_RE.test(ch)) {
      let j = i;
      while (
        j < end &&
        (IDENT_CONT_RE.test(raw[j]) ||
          raw[j] === '\u0640' ||
          (raw[j] === '.' && IDENT_START_RE.test(raw[j + 1] ?? '')))
      ) {
        j += 1;
      }
      const text = raw.slice(i, j);
      tokens.push({ type: 'word', text, norm: normalizeArabic(text), from: i, to: j });
      i = j;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'colon', text: ':', norm: ':', from: i, to: i + 1 });
      i += 1;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: ch === '(' ? 'lparen' : 'rparen', text: ch, norm: ch, from: i, to: i + 1 });
      i += 1;
      continue;
    }
    if (ch === '[' || ch === ']') {
      tokens.push({ type: ch === '[' ? 'lbracket' : 'rbracket', text: ch, norm: ch, from: i, to: i + 1 });
      i += 1;
      continue;
    }
    if (ch === ',' || ch === '،') {
      tokens.push({ type: 'comma', text: ch, norm: ',', from: i, to: i + 1 });
      i += 1;
      continue;
    }
    // Note: Arabic semicolon `؛` intentionally stays 'raw' so the English lexer flags it as an error!
    const op = OPS.find((o) => raw.startsWith(o, i));
    if (op && i + op.length <= end) {
      tokens.push({ type: 'op', text: op, norm: op, from: i, to: i + op.length });
      i += op.length;
      continue;
    }
    tokens.push({ type: 'raw', text: ch, norm: ch, from: i, to: i + 1 });
    i += 1;
  }
  return tokens;
}

class EnLineOut {
  text = '';
  readonly spans: ColumnSpan[] = [];

  appendRaw(arFrom: number, arTo: number, enText: string): void {
    const enFrom = this.text.length;
    this.text += enText;
    const enTo = this.text.length;
    this.spans.push({ enFrom, enTo, arFrom, arTo });
  }

  appendPiece(arFrom: number, arTo: number, enText: string, spaceBefore = true): void {
    if (spaceBefore && this.needsSpaceBefore(enText)) {
      this.text += ' ';
    }
    this.appendRaw(arFrom, arTo, enText);
  }

  private needsSpaceBefore(next: string): boolean {
    if (this.text.length === 0) return false;
    const last = this.text[this.text.length - 1];
    if (last === ' ' || last === '\t' || last === '(' || last === '[') return false;
    if (next === ')' || next === ']' || next === ':' || next === ',') return false;
    return true;
  }
}

function matchNorm(toks: ArTok[], pos: number, words: string[]): boolean {
  for (let k = 0; k < words.length; k++) {
    const t = toks[pos + k];
    if (!t || t.type !== 'word' || t.norm !== words[k]) return false;
  }
  return true;
}

function matchAnyNorm(toks: ArTok[], phrases: string[][]): number {
  for (const p of phrases) {
    if (matchNorm(toks, 0, p)) return p.length;
  }
  return 0;
}

function formatQuotedToEn(tok: ArTok, expectPlace = false): string {
  const closed =
    tok.text.length >= 2 &&
    (tok.text.endsWith('"') || tok.text.endsWith('”') || tok.text.endsWith('»') || tok.text.endsWith("'"));
  const inner = translateQuotedTextToEnglish(tok.norm, expectPlace);
  return closed ? `"${inner}"` : `"${inner}`;
}

function translateArResource(toks: ArTok[]): { en: string; consumed: number } | null {
  if (toks.length === 0 || toks[0].type !== 'word') return null;
  const w0 = toks[0].norm;
  const w1 = toks[1]?.type === 'word' ? toks[1].norm : '';
  if ((w0 === 'طقم' || w0 === 'الطقم') && (w1 === 'تصليح' || w1 === 'التصليح')) {
    return { en: 'repair kit', consumed: 2 };
  }
  if ((w0 === 'اطقم' || w0 === 'الاطقم') && (w1 === 'تصليح' || w1 === 'التصليح')) {
    return { en: 'repair kits', consumed: 2 };
  }
  // Everyday words children use for the same thing.
  if (['مواد', 'المواد', 'خامات', 'الخامات'].includes(w0)) return { en: 'materials', consumed: 1 };
  // "خردة الطريق" is a place, "خردة" alone is what a cart carries.
  if ((w0 === 'خرده' || w0 === 'الخرده') && !isKnownArabicPlace(`${w0} ${w1}`.trim())) return { en: 'materials', consumed: 1 };
  if (w0 === 'اكل' || w0 === 'الاكل' || w0 === 'طعام' || w0 === 'الطعام') return { en: 'food', consumed: 1 };
  if (w0 === 'امدادات' || w0 === 'الامدادات') return { en: 'supplies', consumed: 1 };
  return null;
}

const AR_EXPR_STOP = new Set([
  'وكمان',
  'و',
  'او',
  'مش',
  'مليان',
  'مليانه',
  'فاضي',
  'فاضيه',
  'اكبر',
  'اقل',
  'اصغر',
  'هو',
  'هي',
  'في',
  'يبقي',
  'تبقي',
  'يساوي',
  'تساوي',
  'مرات',
  'مره',
  'ثواني',
  'ثانيه',
]);

function collectDeclaredVarsAr(lines: string[]): Set<string> {
  const vars = new Set<string>();
  for (const raw of lines) {
    const { codeStart, commentStart } = splitIndentAndComment(raw);
    const t = tokenizeAr(raw, codeStart, commentStart);
    if (t[0]?.type === 'word' && t[0].norm === 'خلي' && t[1]?.type === 'word') {
      vars.add(t[1].norm);
    }
    if (t[0]?.type === 'word' && t[0].norm === 'داله' && t[2]?.type === 'lparen') {
      const rp = t.findIndex((tok, idx) => idx > 2 && tok.type === 'rparen');
      if (rp > 2) {
        for (let i = 3; i < rp; i++) {
          if (t[i].type === 'word') vars.add(t[i].norm);
        }
      }
    }
    if (t[0]?.type === 'word' && t[0].norm === 'لكل' && t[1]?.type === 'word') {
      vars.add(t[1].norm);
    }
  }
  return vars;
}

function translatePlaceTokensToEn(toks: ArTok[], vars: Set<string>, out: EnLineOut): void {
  if (toks.length === 0) return;
  if (toks.length === 1 && toks[0].type === 'str') {
    out.appendPiece(toks[0].from, toks[0].to, formatQuotedToEn(toks[0], true));
    return;
  }
  if (toks.length === 1 && toks[0].type === 'word' && vars.has(toks[0].norm)) {
    out.appendPiece(toks[0].from, toks[0].to, translateNameToEnglish(toks[0].text));
    return;
  }
  if (toks.every((t) => t.type === 'word' || t.type === 'num')) {
    const phrase = toks.map((t) => (t.type === 'num' ? t.norm : t.text)).join(' ');
    const en = translatePlaceToEnglish(phrase);
    if (en !== phrase) {
      out.appendPiece(toks[0].from, toks[toks.length - 1].to, en);
      return;
    }
    if (toks.length === 1 && toks[0].type === 'word') {
      out.appendPiece(toks[0].from, toks[0].to, translateNameToEnglish(toks[0].text));
      return;
    }
  }
  translateExprTokensToEn(toks, vars, out);
}

function translateExprTokensToEn(toks: ArTok[], vars: Set<string>, out: EnLineOut): void {
  let i = 0;
  while (i < toks.length) {
    const t = toks[i];

    // الدنيا مش ليل / الدنيا مش نهار / الدنيا ليل / الدنيا نهار
    if (matchNorm(toks, i, ['الدنيا', 'مش', 'ليل'])) {
      out.appendPiece(t.from, toks[i + 2].to, 'not is_night');
      i += 3;
      continue;
    }
    if (matchNorm(toks, i, ['الدنيا', 'مش', 'نهار'])) {
      out.appendPiece(t.from, toks[i + 2].to, 'not is_day');
      i += 3;
      continue;
    }
    if (matchNorm(toks, i, ['الدنيا', 'ليل'])) {
      out.appendPiece(t.from, toks[i + 1].to, 'is_night');
      i += 2;
      continue;
    }
    if (matchNorm(toks, i, ['الدنيا', 'نهار'])) {
      out.appendPiece(t.from, toks[i + 1].to, 'is_day');
      i += 2;
      continue;
    }

    // نسبة البطارية
    if (matchNorm(toks, i, ['نسبه', 'البطاريه']) || matchNorm(toks, i, ['نسبه', 'بطاريه'])) {
      out.appendPiece(t.from, toks[i + 1].to, 'battery_percent');
      i += 2;
      continue;
    }

    // مش مليان(ة) / مش فاضي(ة)
    if (t.type === 'word' && t.norm === 'مش') {
      const next = toks[i + 1];
      if (next?.type === 'word' && (next.norm === 'مليان' || next.norm === 'مليانه')) {
        out.appendPiece(t.from, next.to, 'is not full');
        i += 2;
        continue;
      }
      if (next?.type === 'word' && (next.norm === 'فاضي' || next.norm === 'فاضيه')) {
        out.appendPiece(t.from, next.to, 'is not empty');
        i += 2;
        continue;
      }
      out.appendPiece(t.from, t.to, 'not');
      i += 1;
      continue;
    }

    // مليان(ة) / فاضي(ة)
    if (t.type === 'word' && (t.norm === 'مليان' || t.norm === 'مليانه')) {
      out.appendPiece(t.from, t.to, 'is full');
      i += 1;
      continue;
    }
    if (t.type === 'word' && (t.norm === 'فاضي' || t.norm === 'فاضيه')) {
      out.appendPiece(t.from, t.to, 'is empty');
      i += 1;
      continue;
    }

    // أكبر من / أقل من / أصغر من
    if (matchNorm(toks, i, ['اكبر', 'من'])) {
      out.appendPiece(t.from, toks[i + 1].to, 'is greater than');
      i += 2;
      continue;
    }
    if (matchNorm(toks, i, ['اقل', 'من']) || matchNorm(toks, i, ['اصغر', 'من'])) {
      out.appendPiece(t.from, toks[i + 1].to, 'is less than');
      i += 2;
      continue;
    }

    // هو / هي / يساوي / تساوي
    if (t.type === 'word' && (t.norm === 'هو' || t.norm === 'هي' || t.norm === 'يساوي' || t.norm === 'تساوي')) {
      out.appendPiece(t.from, t.to, 'is');
      i += 1;
      continue;
    }

    // وكمان / و / أو / صح / غلط
    if (t.type === 'word' && (t.norm === 'وكمان' || t.norm === 'و')) {
      out.appendPiece(t.from, t.to, 'and');
      i += 1;
      continue;
    }
    if (t.type === 'word' && t.norm === 'او') {
      out.appendPiece(t.from, t.to, 'or');
      i += 1;
      continue;
    }
    if (t.type === 'word' && t.norm === 'صح') {
      out.appendPiece(t.from, t.to, 'true');
      i += 1;
      continue;
    }
    if (t.type === 'word' && t.norm === 'غلط') {
      out.appendPiece(t.from, t.to, 'false');
      i += 1;
      continue;
    }

    // Person orders: نادية.استكشفي / نادية.هاتي / نادية.لقت_إيه
    if (t.type === 'word' && t.text.includes('.')) {
      if (t.norm === 'ناديه.استكشفي' || t.norm === 'ناديه.استكشف') {
        out.appendPiece(t.from, t.to, 'nadia.explore');
        i += 1;
        continue;
      }
      if (t.norm === 'ناديه.هاتي' || t.norm === 'ناديه.هات') {
        out.appendPiece(t.from, t.to, 'nadia.bring');
        i += 1;
        continue;
      }
      if (t.norm === 'ناديه.لقت_ايه') {
        out.appendPiece(t.from, t.to, 'nadia.found');
        i += 1;
        continue;
      }
      out.appendPiece(t.from, t.to, t.text);
      i += 1;
      continue;
    }

    // Function call name: انقل(...)
    if (t.type === 'word' && toks[i + 1]?.type === 'lparen') {
      out.appendPiece(t.from, t.to, translateNameToEnglish(t.text));
      i += 1;
      continue;
    }

    // الحمولة / حمولة
    if (t.type === 'word' && (t.norm === 'الحموله' || t.norm === 'حموله')) {
      out.appendPiece(t.from, t.to, 'cargo');
      i += 1;
      continue;
    }

    // Resource [في <place>]
    if (t.type === 'word') {
      const res = translateArResource(toks.slice(i));
      if (res) {
        const resEnd = toks[i + res.consumed - 1].to;
        out.appendPiece(t.from, resEnd, res.en);
        i += res.consumed;
        if (toks[i]?.type === 'word' && toks[i].norm === 'في') {
          out.appendPiece(toks[i].from, toks[i].to, 'in');
          i += 1;
          const placeStart = i;
          while (
            i < toks.length &&
            (toks[i].type === 'word' || toks[i].type === 'num') &&
            !(toks[i].type === 'word' && AR_EXPR_STOP.has(toks[i].norm))
          ) {
            i += 1;
          }
          if (i > placeStart) {
            translatePlaceTokensToEn(toks.slice(placeStart, i), vars, out);
          }
        }
        continue;
      }
    }

    // Multi-word Arabic place phrase (longest match first)
    if (t.type === 'word') {
      let endIdx = i;
      while (
        endIdx < toks.length &&
        (toks[endIdx].type === 'word' || toks[endIdx].type === 'num') &&
        !(toks[endIdx].type === 'word' && AR_EXPR_STOP.has(toks[endIdx].norm))
      ) {
        endIdx += 1;
      }
      let matchedPlace = false;
      for (let k = endIdx; k > i; k--) {
        if (k === i + 1 && toks[i].type === 'word' && vars.has(toks[i].norm)) continue;
        const phrase = toks
          .slice(i, k)
          .map((x) => (x.type === 'num' ? x.norm : x.text))
          .join(' ');
        if (isKnownArabicPlace(phrase)) {
          out.appendPiece(toks[i].from, toks[k - 1].to, translatePlaceToEnglish(phrase));
          i = k;
          matchedPlace = true;
          break;
        }
      }
      if (matchedPlace) continue;

      // Single word: known variable/function name or pass through verbatim (including Arabic player-typed vars!)
      out.appendPiece(t.from, t.to, translateNameToEnglish(t.text));
      i += 1;
      continue;
    }

    // Punctuation & literals
    if (t.type === 'str') {
      out.appendPiece(t.from, t.to, formatQuotedToEn(t, false));
      i += 1;
      continue;
    }
    if (t.type === 'num') {
      out.appendPiece(t.from, t.to, t.norm);
      i += 1;
      continue;
    }
    if (t.type === 'comma') {
      out.appendPiece(t.from, t.to, ',', false);
      i += 1;
      continue;
    }
    if (t.type === 'lparen') {
      const prev = toks[i - 1];
      const attach = prev?.type === 'word' && !AR_EXPR_STOP.has(prev.norm);
      out.appendPiece(t.from, t.to, '(', !attach);
      i += 1;
      continue;
    }
    if (t.type === 'rparen' || t.type === 'rbracket' || t.type === 'colon') {
      out.appendPiece(t.from, t.to, t.text, false);
      i += 1;
      continue;
    }
    if (t.type === 'lbracket') {
      out.appendPiece(t.from, t.to, '[');
      i += 1;
      continue;
    }
    // op, raw (including `؛`)
    out.appendPiece(t.from, t.to, t.text);
    i += 1;
  }
}

const AR_GO_PHRASES = [
  ['روح', 'الي'],
  ['روح', 'ل'],
  ['اذهب', 'الي'],
  ['اتحرك', 'الي'],
  ['سوق', 'ل'],
  ['ارجع', 'الي'],
  ['ارجع', 'ل'],
  ['روح'],
];
const AR_ROUTE_PHRASES = [
  ['ودي', 'الانتاج', 'الي'],
  ['وجه', 'الانتاج', 'الي'],
  ['ودي', 'الانتاج', 'ل'],
  ['وجه', 'الانتاج', 'ل'],
  ['ودي', 'الانتاج'],
  ['وجه', 'الانتاج'],
];
const AR_PICK_PHRASES = [['شيل'], ['خد'], ['حمل'], ['اجمع']];
const AR_DROP_ALL_PHRASES = [
  ['نزل', 'الكل'],
  ['نزل', 'كله'],
  ['فرغ', 'الكل'],
  ['فرغ', 'كله'],
];
const AR_DROP_PHRASES = [['نزل'], ['فرغ']];
const AR_ON_ERROR_PHRASES = [
  ['لو', 'حصلت', 'مشكله'],
  ['عند', 'الخطا'],
  ['لو', 'فيه', 'غلطه'],
];
const AR_ELSE_IF_PHRASES = [
  ['غير', 'كده', 'لو'],
  ['والا', 'لو'],
  ['والا', 'اذا'],
];
const AR_ELSE_PHRASES = [['غير', 'كده'], ['والا']];
const AR_FOREVER_PHRASES = [
  ['كرر', 'علي', 'طول'],
  ['كرر', 'للابد'],
  ['كرر', 'دايما'],
];
const AR_WHEN_NADIA_PHRASES = [
  ['لما', 'ناديه', 'ترجع'],
  ['عندما', 'ناديه', 'ترجع'],
];
const AR_WHEN_MSG_PHRASES = [
  ['لما', 'توصل', 'رساله'],
  ['عند', 'وصول', 'رساله'],
];

function translateAmountAndResourceToEn(rest: ArTok[], vars: Set<string>, out: EnLineOut): void {
  if (rest.length === 0) return;
  const wholeRes = translateArResource(rest);
  if (wholeRes && wholeRes.consumed === rest.length) {
    out.appendPiece(rest[0].from, rest[rest.length - 1].to, wholeRes.en);
    return;
  }
  for (let split = 1; split < rest.length; split++) {
    const tail = rest.slice(split);
    const tailRes = translateArResource(tail);
    if (tailRes && tailRes.consumed === tail.length) {
      translateExprTokensToEn(rest.slice(0, split), vars, out);
      out.appendPiece(tail[0].from, tail[tail.length - 1].to, tailRes.en);
      return;
    }
  }
  translateExprTokensToEn(rest, vars, out);
}

function translateLineToEnglish(raw: string, lineNum: number, vars: Set<string>): LineMapping {
  const { indent, codeStart, comment, commentStart } = splitIndentAndComment(raw);
  const out = new EnLineOut();
  if (indent.length > 0) out.appendRaw(0, indent.length, indent);

  const allToks = tokenizeAr(raw, codeStart, commentStart);
  if (allToks.length === 0) {
    if (comment.length > 0) out.appendRaw(commentStart, raw.length, translateCommentToEnglish(comment));
    return { line: lineNum, enText: out.text, arText: raw, spans: out.spans };
  }

  const lastTok = allToks[allToks.length - 1];
  const hasColon = lastTok.type === 'colon';
  const toks = hasColon ? allToks.slice(0, -1) : allToks;

  if (toks.length === 0 && hasColon) {
    out.appendPiece(lastTok.from, lastTok.to, ':', false);
    if (comment.length > 0) out.appendRaw(commentStart, raw.length, translateCommentToEnglish(comment));
    return { line: lineNum, enText: out.text, arText: raw, spans: out.spans };
  }

  const t0 = toks[0];
  const kw = t0.type === 'word' ? t0.norm : '';

  // ── 1. Multi-word headers with priority (on error before if, else if before else, forever before repeat) ──
  if (matchAnyNorm(toks, AR_ON_ERROR_PHRASES) > 0 && matchAnyNorm(toks, AR_ON_ERROR_PHRASES) === toks.length) {
    const n = matchAnyNorm(toks, AR_ON_ERROR_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'on error');
  } else if (matchAnyNorm(toks, AR_ELSE_IF_PHRASES) > 0) {
    const n = matchAnyNorm(toks, AR_ELSE_IF_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'else if');
    translateExprTokensToEn(toks.slice(n), vars, out);
  } else if (matchAnyNorm(toks, AR_ELSE_PHRASES) > 0 && matchAnyNorm(toks, AR_ELSE_PHRASES) === toks.length) {
    const n = matchAnyNorm(toks, AR_ELSE_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'else');
  } else if (matchAnyNorm(toks, AR_FOREVER_PHRASES) > 0 && matchAnyNorm(toks, AR_FOREVER_PHRASES) === toks.length) {
    const n = matchAnyNorm(toks, AR_FOREVER_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'repeat forever');
  } else if (matchAnyNorm(toks, AR_WHEN_NADIA_PHRASES) > 0 && matchAnyNorm(toks, AR_WHEN_NADIA_PHRASES) === toks.length) {
    const n = matchAnyNorm(toks, AR_WHEN_NADIA_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'when nadia returns');
  } else if (matchAnyNorm(toks, AR_WHEN_MSG_PHRASES) > 0) {
    const n = matchAnyNorm(toks, AR_WHEN_MSG_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'when message');
    translateExprTokensToEn(toks.slice(n), vars, out);
  } else if (kw === 'كرر') {
    out.appendPiece(t0.from, t0.to, 'repeat');
    const lastW = toks[toks.length - 1];
    const hasTimes = toks.length >= 2 && lastW.type === 'word' && (lastW.norm === 'مرات' || lastW.norm === 'مره');
    const countToks = hasTimes ? toks.slice(1, -1) : toks.slice(1);
    if (countToks.length > 0) translateExprTokensToEn(countToks, vars, out);
    if (hasTimes) out.appendPiece(lastW.from, lastW.to, 'times');
  } else if (matchNorm(toks, 0, ['طول', 'ما'])) {
    out.appendPiece(t0.from, toks[1].to, 'while');
    translateExprTokensToEn(toks.slice(2), vars, out);
  } else if (kw === 'طالما') {
    out.appendPiece(t0.from, t0.to, 'while');
    translateExprTokensToEn(toks.slice(1), vars, out);
  } else if (kw === 'لو' || kw === 'اذا') {
    out.appendPiece(t0.from, t0.to, 'if');
    translateExprTokensToEn(toks.slice(1), vars, out);
  } else if ((kw === 'جرب' || kw === 'حاول') && toks.length === 1) {
    out.appendPiece(t0.from, t0.to, 'try');
  } else if (kw === 'خلي') {
    out.appendPiece(t0.from, t0.to, 'set');
    const sepIdx = toks.findIndex(
      (x, idx) =>
        idx > 1 &&
        ((x.type === 'word' && (x.norm === 'يبقي' || x.norm === 'تبقي' || x.norm === 'يساوي' || x.norm === 'تساوي')) ||
          (x.type === 'op' && x.norm === '=')),
    );
    if (sepIdx >= 2) {
      for (let k = 1; k < sepIdx; k++) {
        out.appendPiece(toks[k].from, toks[k].to, translateNameToEnglish(toks[k].text));
      }
      out.appendPiece(toks[sepIdx].from, toks[sepIdx].to, 'to');
      translateExprTokensToEn(toks.slice(sepIdx + 1), vars, out);
    } else {
      translateExprTokensToEn(toks.slice(1), vars, out);
    }
  } else if ((kw === 'اقف' || kw === 'وقف' || kw === 'توقف' || kw === 'قف') && toks.length === 1) {
    out.appendPiece(t0.from, t0.to, 'stop');
  } else if (kw === 'داله') {
    out.appendPiece(t0.from, t0.to, 'function');
    translateExprTokensToEn(toks.slice(1), vars, out);
  } else if (kw === 'رجع') {
    out.appendPiece(t0.from, t0.to, 'return');
    translateExprTokensToEn(toks.slice(1), vars, out);
  } else if (kw === 'لكل') {
    out.appendPiece(t0.from, t0.to, 'for each');
    const inIdx = toks.findIndex((x, idx) => idx > 1 && x.type === 'word' && x.norm === 'في');
    if (inIdx > 1) {
      for (let k = 1; k < inIdx; k++) {
        out.appendPiece(toks[k].from, toks[k].to, translateNameToEnglish(toks[k].text));
      }
      out.appendPiece(toks[inIdx].from, toks[inIdx].to, 'in');
      translateExprTokensToEn(toks.slice(inIdx + 1), vars, out);
    } else {
      translateExprTokensToEn(toks.slice(1), vars, out);
    }
  } else if (matchAnyNorm(toks, AR_ROUTE_PHRASES) > 0) {
    const n = matchAnyNorm(toks, AR_ROUTE_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'route output to');
    translatePlaceTokensToEn(toks.slice(n), vars, out);
  } else if (matchAnyNorm(toks, AR_GO_PHRASES) > 0) {
    const n = matchAnyNorm(toks, AR_GO_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'go to');
    translatePlaceTokensToEn(toks.slice(n), vars, out);
  } else if (matchAnyNorm(toks, AR_PICK_PHRASES) > 0) {
    const n = matchAnyNorm(toks, AR_PICK_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'pick up');
    translateAmountAndResourceToEn(toks.slice(n), vars, out);
  } else if (matchAnyNorm(toks, AR_DROP_ALL_PHRASES) > 0 && matchAnyNorm(toks, AR_DROP_ALL_PHRASES) === toks.length) {
    const n = matchAnyNorm(toks, AR_DROP_ALL_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'drop all');
  } else if (matchAnyNorm(toks, AR_DROP_PHRASES) > 0) {
    const n = matchAnyNorm(toks, AR_DROP_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'drop');
    translateAmountAndResourceToEn(toks.slice(n), vars, out);
  } else if (kw === 'استني' || kw === 'انتظر') {
    out.appendPiece(t0.from, t0.to, 'wait');
    const rest = toks.slice(1);
    const last = rest[rest.length - 1];
    const hasUnit = last?.type === 'word' && (last.norm === 'ثانيه' || last.norm === 'ثواني');
    const valToks = hasUnit ? rest.slice(0, -1) : rest;
    if (valToks.length > 0) translateExprTokensToEn(valToks, vars, out);
    if (hasUnit) out.appendPiece(last.from, last.to, 'seconds');
  } else if (kw === 'قول' || kw === 'اكتب' || kw === 'اعرض') {
    out.appendPiece(t0.from, t0.to, 'say');
    translateExprTokensToEn(toks.slice(1), vars, out);
  } else if (kw === 'ابعت' || kw === 'ارسل') {
    const hasMsg = toks[1]?.type === 'word' && toks[1].norm === 'رساله';
    out.appendPiece(t0.from, hasMsg ? toks[1].to : t0.to, 'send');
    translateExprTokensToEn(toks.slice(hasMsg ? 2 : 1), vars, out);
  } else if (kw === 'اصنع' || kw === 'صنع') {
    out.appendPiece(t0.from, t0.to, 'craft');
    translateAmountAndResourceToEn(toks.slice(1), vars, out);
  } else if (kw === 'ازرع') {
    out.appendPiece(t0.from, t0.to, 'grow');
    translateAmountAndResourceToEn(toks.slice(1), vars, out);
  } else if (kw === 'ضخ') {
    out.appendPiece(t0.from, t0.to, 'pump');
    translateAmountAndResourceToEn(toks.slice(1), vars, out);
  } else if (kw === 'انتج') {
    out.appendPiece(t0.from, t0.to, 'produce');
    translateAmountAndResourceToEn(toks.slice(1), vars, out);
  } else if (kw === 'اعمل') {
    out.appendPiece(t0.from, t0.to, 'make');
    translateAmountAndResourceToEn(toks.slice(1), vars, out);
  } else if ((kw === 'شغل' || kw === 'نور') && toks.length === 1) {
    out.appendPiece(t0.from, t0.to, 'turn on');
  } else if ((kw === 'اطفي' || kw === 'اقفل') && toks.length === 1) {
    out.appendPiece(t0.from, t0.to, 'turn off');
  } else if (matchNorm(toks, 0, ['استكشف', 'المكان', 'الجاي'])) {
    out.appendPiece(t0.from, toks[2].to, 'explore next');
    if (toks.length > 3) translateExprTokensToEn(toks.slice(3), vars, out);
  } else if (kw === 'استكشف') {
    out.appendPiece(t0.from, t0.to, 'explore next');
    if (toks.length > 1) translateExprTokensToEn(toks.slice(1), vars, out);
  } else {
    // Also supports English commands typed in Arabic mode (tokens pass through cleanly!)
    translateExprTokensToEn(toks, vars, out);
  }

  if (hasColon) {
    out.appendPiece(lastTok.from, lastTok.to, ':', false);
  }
  if (comment.length > 0) {
    out.appendRaw(commentStart, raw.length, translateCommentToEnglish(comment));
  }
  return { line: lineNum, enText: out.text, arText: raw, spans: out.spans };
}

/**
 * Translates an Arabic REBOOT Script document into English with per-line column maps.
 * When `previousEnglish` is provided, any line whose Arabic text matches `toArabic(prevLine)`
 * keeps its exact original English text (preserving spacing, synonyms, and comments).
 */
export function toEnglishWithMap(arabicDoc: string, previousEnglish?: string): TranslationResult {
  const arLines = arabicDoc.split('\n');
  const prevMapping = previousEnglish !== undefined ? toArabicWithMap(previousEnglish).lines : null;
  const vars = collectDeclaredVarsAr(arLines);

  const lines: LineMapping[] = arLines.map((arLine, idx) => {
    const prev = prevMapping?.[idx];
    if (prev && prev.arText === arLine) {
      return prev;
    }
    return translateLineToEnglish(arLine, idx + 1, vars);
  });

  return {
    text: lines.map((l) => l.enText).join('\n'),
    lines,
  };
}

/** Translates an Arabic REBOOT Script document into English. */
export function toEnglish(arabicDoc: string, previousEnglish?: string): string {
  return toEnglishWithMap(arabicDoc, previousEnglish).text;
}
