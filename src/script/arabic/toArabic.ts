/**
 * Translates English REBOOT Script into natural Egyptian Arabic REBOOT Script
 * with exact 1:1 line count and per-line column mapping.
 *
 * Pure TypeScript: no React or Three.js (enforced by ESLint).
 */
import { translateCommentToArabic } from './comments';
import { IDENT_CONT_RE, IDENT_START_RE } from '../lexer';
import { shouldUseArabicPlural } from './normalize';
import {
  isKnownEnglishPlace,
  isPlaceFeminine,
  setVerbForName,
  translateNameToArabic,
  translatePlaceToArabic,
  translateQuotedTextToArabic,
} from './tables';
import type { ColumnSpan, LineMapping, TranslationResult } from './types';

interface RawTok {
  type: 'word' | 'num' | 'str' | 'op' | 'colon' | 'lparen' | 'rparen' | 'lbracket' | 'rbracket' | 'comma' | 'raw';
  text: string;
  value: string;
  from: number;
  to: number;
}

const OPS = ['>=', '<=', '!=', '==', '≠', '≥', '≤', '>', '<', '=', '+', '-', '*', '/'];

function splitIndentAndComment(raw: string): { indent: string; code: string; codeStart: number; comment: string; commentStart: number } {
  let i = 0;
  while (i < raw.length && (raw[i] === ' ' || raw[i] === '\t')) i += 1;
  const indent = raw.slice(0, i);
  let quote: string | null = null;
  let commentStart = raw.length;
  for (let j = i; j < raw.length; j++) {
    const ch = raw[j];
    if (quote) {
      if (ch === quote || (quote === '“' && ch === '”') || (quote === '«' && ch === '»')) quote = null;
    } else if (ch === '"' || ch === "'" || ch === '“' || ch === '«') {
      quote = ch;
    } else if (ch === '#') {
      // Include spaces right before `#` in the comment tail so formatting stays intact.
      let ws = j;
      while (ws > i && (raw[ws - 1] === ' ' || raw[ws - 1] === '\t')) ws -= 1;
      commentStart = ws;
      break;
    }
  }
  return {
    indent,
    code: raw.slice(i, commentStart),
    codeStart: i,
    comment: raw.slice(commentStart),
    commentStart,
  };
}

function tokenizeEn(raw: string, start: number, end: number): RawTok[] {
  const tokens: RawTok[] = [];
  let i = start;
  while (i < end) {
    const ch = raw[i];
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === '"' || ch === '“' || ch === '”' || ch === "'") {
      const close = ch === '“' ? '”' : ch;
      let j = i + 1;
      while (j < end && raw[j] !== close && !(close === '"' && raw[j] === '”')) j += 1;
      const tokEnd = j < end ? j + 1 : end;
      tokens.push({
        type: 'str',
        text: raw.slice(i, tokEnd),
        value: raw.slice(i + 1, j < end ? j : end),
        from: i,
        to: tokEnd,
      });
      i = tokEnd;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(raw[i + 1] ?? ''))) {
      let j = i;
      while (j < end && /[0-9.]/.test(raw[j])) j += 1;
      const text = raw.slice(i, j);
      tokens.push({ type: 'num', text, value: text, from: i, to: j });
      i = j;
      continue;
    }
    if (IDENT_START_RE.test(ch)) {
      let j = i;
      while (j < end && (IDENT_CONT_RE.test(raw[j]) || (raw[j] === '.' && IDENT_START_RE.test(raw[j + 1] ?? '')))) {
        j += 1;
      }
      const text = raw.slice(i, j);
      tokens.push({ type: 'word', text, value: text.toLowerCase(), from: i, to: j });
      i = j;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'colon', text: ':', value: ':', from: i, to: i + 1 });
      i += 1;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: ch === '(' ? 'lparen' : 'rparen', text: ch, value: ch, from: i, to: i + 1 });
      i += 1;
      continue;
    }
    if (ch === '[' || ch === ']') {
      tokens.push({ type: ch === '[' ? 'lbracket' : 'rbracket', text: ch, value: ch, from: i, to: i + 1 });
      i += 1;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', text: ',', value: ',', from: i, to: i + 1 });
      i += 1;
      continue;
    }
    const op = OPS.find((o) => raw.startsWith(o, i));
    if (op && i + op.length <= end) {
      tokens.push({ type: 'op', text: op, value: op, from: i, to: i + op.length });
      i += op.length;
      continue;
    }
    tokens.push({ type: 'raw', text: ch, value: ch, from: i, to: i + 1 });
    i += 1;
  }
  return tokens;
}

class LineOut {
  text = '';
  readonly spans: ColumnSpan[] = [];

  appendRaw(enFrom: number, enTo: number, arText: string): void {
    const arFrom = this.text.length;
    this.text += arText;
    const arTo = this.text.length;
    this.spans.push({ enFrom, enTo, arFrom, arTo });
  }

  appendPiece(enFrom: number, enTo: number, arText: string, spaceBefore = true): void {
    if (spaceBefore && this.needsSpaceBefore(arText)) {
      this.text += ' ';
    }
    this.appendRaw(enFrom, enTo, arText);
  }

  private needsSpaceBefore(next: string): boolean {
    if (this.text.length === 0) return false;
    const last = this.text[this.text.length - 1];
    if (last === ' ' || last === '\t' || last === '(' || last === '[') return false;
    if (next === ')' || next === ']' || next === ':' || next === '،' || next === ',') return false;
    return true;
  }
}

const EN_ARTICLES = new Set(['the', 'a', 'an']);
const EN_EXPR_STOP = new Set(['and', 'or', 'not', 'is', 'in', 'times', 'time', 'to', 'than', 'of']);

function matchWords(toks: RawTok[], pos: number, words: string[]): boolean {
  for (let k = 0; k < words.length; k++) {
    const t = toks[pos + k];
    if (!t || t.type !== 'word' || t.value !== words[k]) return false;
  }
  return true;
}

function translateEnResource(words: RawTok[], definite: boolean): { ar: string; consumed: number } | null {
  let idx = 0;
  while (idx < words.length && words[idx].type === 'word' && EN_ARTICLES.has(words[idx].value)) idx += 1;
  const t0 = words[idx];
  if (!t0 || t0.type !== 'word') return null;
  const w0 = t0.value;
  if (w0 === 'repair' && words[idx + 1]?.type === 'word' && (words[idx + 1].value === 'kit' || words[idx + 1].value === 'kits')) {
    const plural = words[idx + 1].value === 'kits';
    const ar = definite ? (plural ? 'أطقم التصليح' : 'طقم التصليح') : plural ? 'أطقم تصليح' : 'طقم تصليح';
    return { ar, consumed: idx + 2 };
  }
  if (w0 === 'materials' || w0 === 'material' || w0 === 'scrap' || w0 === 'metal' || w0 === 'parts' || w0 === 'part') {
    return { ar: definite ? 'المواد' : 'مواد', consumed: idx + 1 };
  }
  if (w0 === 'food' || w0 === 'water') {
    return { ar: definite ? 'الأكل' : 'أكل', consumed: idx + 1 };
  }
  if (w0 === 'supplies' || w0 === 'supply' || w0 === 'crates' || w0 === 'crate') {
    return { ar: definite ? 'الإمدادات' : 'إمدادات', consumed: idx + 1 };
  }
  if (w0 === 'kit' || w0 === 'kits' || w0 === 'repairkit' || w0 === 'repairkits') {
    const plural = w0.endsWith('s');
    const ar = definite ? (plural ? 'أطقم التصليح' : 'طقم التصليح') : plural ? 'أطقم تصليح' : 'طقم تصليح';
    return { ar, consumed: idx + 1 };
  }
  return null;
}

function formatQuotedToAr(tok: RawTok, expectPlace = false): string {
  const closed = tok.text.length >= 2 && (tok.text.endsWith('"') || tok.text.endsWith('”') || tok.text.endsWith("'"));
  const inner = translateQuotedTextToArabic(tok.value, expectPlace);
  return closed ? `"${inner}"` : `"${inner}`;
}

function collectDeclaredVarsEn(lines: string[]): Set<string> {
  const vars = new Set<string>();
  for (const raw of lines) {
    const { codeStart, commentStart } = splitIndentAndComment(raw);
    const t = tokenizeEn(raw, codeStart, commentStart);
    if (t[0]?.type === 'word' && t[0].value === 'set' && t[1]?.type === 'word' && t[2]?.type === 'word' && t[2].value === 'to') {
      vars.add(t[1].value);
    }
    if (t[0]?.type === 'word' && t[0].value === 'function' && t[2]?.type === 'lparen') {
      const rp = t.findIndex((tok, idx) => idx > 2 && tok.type === 'rparen');
      if (rp > 2) {
        for (let i = 3; i < rp; i++) {
          if (t[i].type === 'word') vars.add(t[i].value);
        }
      }
    }
    if (t[0]?.type === 'word' && t[0].value === 'for') {
      const idx = t[1]?.type === 'word' && t[1].value === 'each' ? 2 : 1;
      if (t[idx]?.type === 'word') vars.add(t[idx].value);
    }
  }
  return vars;
}

function translatePlaceTokensToAr(toks: RawTok[], vars: Set<string>, out: LineOut): void {
  if (toks.length === 0) return;
  if (toks.length === 1 && toks[0].type === 'str') {
    out.appendPiece(toks[0].from, toks[0].to, formatQuotedToAr(toks[0], true));
    return;
  }
  if (toks.length === 1 && toks[0].type === 'word' && vars.has(toks[0].value)) {
    out.appendPiece(toks[0].from, toks[0].to, translateNameToArabic(toks[0].text));
    return;
  }
  // Drop leading articles ("the scrap pile" -> "كومة الخردة")
  const filtered = toks.filter((t) => !(t.type === 'word' && EN_ARTICLES.has(t.value)));
  if (filtered.length > 0 && filtered.every((t) => t.type === 'word' || t.type === 'num')) {
    const phrase = filtered.map((t) => t.value).join(' ');
    const ar = translatePlaceToArabic(phrase);
    if (ar !== phrase) {
      out.appendPiece(toks[0].from, toks[toks.length - 1].to, ar);
      return;
    }
    // Single word that might be a known variable name even if not declared in this snippet
    if (filtered.length === 1 && filtered[0].type === 'word') {
      const nameAr = translateNameToArabic(filtered[0].text);
      out.appendPiece(toks[0].from, toks[toks.length - 1].to, nameAr);
      return;
    }
  }
  // Fallback: translate as expression
  translateExprTokensToAr(toks, vars, out);
}

function translateExprTokensToAr(toks: RawTok[], vars: Set<string>, out: LineOut): void {
  let i = 0;
  let lastSubjectForAgreement = '';

  while (i < toks.length) {
    const t = toks[i];

    // not is_night / not is_day
    if (t.type === 'word' && t.value === 'not') {
      if (matchWords(toks, i + 1, ['is_night'])) {
        out.appendPiece(t.from, toks[i + 1].to, 'الدنيا مش ليل');
        i += 2;
        continue;
      }
      if (matchWords(toks, i + 1, ['is', 'night'])) {
        out.appendPiece(t.from, toks[i + 2].to, 'الدنيا مش ليل');
        i += 3;
        continue;
      }
      if (matchWords(toks, i + 1, ['is_day'])) {
        out.appendPiece(t.from, toks[i + 1].to, 'الدنيا مش نهار');
        i += 2;
        continue;
      }
      if (matchWords(toks, i + 1, ['is', 'day'])) {
        out.appendPiece(t.from, toks[i + 2].to, 'الدنيا مش نهار');
        i += 3;
        continue;
      }
      out.appendPiece(t.from, t.to, 'مش');
      i += 1;
      continue;
    }

    // is_night / is_day / battery_percent
    if (t.type === 'word' && t.value === 'is_night') {
      out.appendPiece(t.from, t.to, 'الدنيا ليل');
      i += 1;
      continue;
    }
    if (t.type === 'word' && t.value === 'is_day') {
      out.appendPiece(t.from, t.to, 'الدنيا نهار');
      i += 1;
      continue;
    }
    if (t.type === 'word' && t.value === 'battery_percent') {
      out.appendPiece(t.from, t.to, 'نسبة البطارية');
      i += 1;
      continue;
    }
    if (matchWords(toks, i, ['battery', 'percent'])) {
      out.appendPiece(t.from, toks[i + 1].to, 'نسبة البطارية');
      i += 2;
      continue;
    }

    // is [not] full / empty / greater than / less than / =
    if (t.type === 'word' && t.value === 'is') {
      if (matchWords(toks, i + 1, ['not', 'full'])) {
        const adj = isPlaceFeminine(lastSubjectForAgreement) ? 'مليانة' : 'مليان';
        out.appendPiece(t.from, toks[i + 2].to, `مش ${adj}`);
        i += 3;
        continue;
      }
      if (matchWords(toks, i + 1, ['not', 'empty'])) {
        const adj = isPlaceFeminine(lastSubjectForAgreement) ? 'فاضية' : 'فاضي';
        out.appendPiece(t.from, toks[i + 2].to, `مش ${adj}`);
        i += 3;
        continue;
      }
      if (matchWords(toks, i + 1, ['full'])) {
        const adj = isPlaceFeminine(lastSubjectForAgreement) ? 'مليانة' : 'مليان';
        out.appendPiece(t.from, toks[i + 1].to, adj);
        i += 2;
        continue;
      }
      if (matchWords(toks, i + 1, ['empty'])) {
        const adj = isPlaceFeminine(lastSubjectForAgreement) ? 'فاضية' : 'فاضي';
        out.appendPiece(t.from, toks[i + 1].to, adj);
        i += 2;
        continue;
      }
      if (
        toks[i + 1]?.type === 'word' &&
        (toks[i + 1].value === 'greater' || toks[i + 1].value === 'more' || toks[i + 1].value === 'bigger')
      ) {
        const hasThan = toks[i + 2]?.type === 'word' && toks[i + 2].value === 'than';
        const endIdx = hasThan ? i + 2 : i + 1;
        out.appendPiece(t.from, toks[endIdx].to, 'أكبر من');
        i = endIdx + 1;
        continue;
      }
      if (
        toks[i + 1]?.type === 'word' &&
        (toks[i + 1].value === 'less' || toks[i + 1].value === 'fewer' || toks[i + 1].value === 'smaller')
      ) {
        const hasThan = toks[i + 2]?.type === 'word' && toks[i + 2].value === 'than';
        const endIdx = hasThan ? i + 2 : i + 1;
        out.appendPiece(t.from, toks[endIdx].to, 'أقل من');
        i = endIdx + 1;
        continue;
      }
      if (matchWords(toks, i + 1, ['not'])) {
        out.appendPiece(t.from, toks[i + 1].to, 'مش');
        i += 2;
        continue;
      }
      out.appendPiece(t.from, t.to, 'هو');
      i += 1;
      continue;
    }

    // Logical keywords & booleans
    if (t.type === 'word' && t.value === 'and') {
      out.appendPiece(t.from, t.to, 'وكمان');
      i += 1;
      continue;
    }
    if (t.type === 'word' && t.value === 'or') {
      out.appendPiece(t.from, t.to, 'أو');
      i += 1;
      continue;
    }
    if (t.type === 'word' && t.value === 'true') {
      out.appendPiece(t.from, t.to, 'صح');
      i += 1;
      continue;
    }
    if (t.type === 'word' && t.value === 'false') {
      out.appendPiece(t.from, t.to, 'غلط');
      i += 1;
      continue;
    }

    // Person orders: nadia.explore / nadia.bring / nadia.found
    if (t.type === 'word' && t.value.includes('.')) {
      if (t.value === 'nadia.explore') {
        out.appendPiece(t.from, t.to, 'نادية.استكشفي');
        i += 1;
        continue;
      }
      if (t.value === 'nadia.bring') {
        out.appendPiece(t.from, t.to, 'نادية.هاتي');
        i += 1;
        continue;
      }
      if (t.value === 'nadia.found') {
        out.appendPiece(t.from, t.to, 'نادية.لقت_إيه');
        i += 1;
        continue;
      }
      out.appendPiece(t.from, t.to, t.text);
      i += 1;
      continue;
    }

    // Function call name: foo(...)
    if (t.type === 'word' && toks[i + 1]?.type === 'lparen') {
      out.appendPiece(t.from, t.to, translateNameToArabic(t.text));
      i += 1;
      continue;
    }

    // cargo / my cargo / load
    if (matchWords(toks, i, ['my', 'cargo'])) {
      lastSubjectForAgreement = 'cargo';
      out.appendPiece(t.from, toks[i + 1].to, 'الحمولة');
      i += 2;
      continue;
    }
    if (t.type === 'word' && (t.value === 'cargo' || t.value === 'load')) {
      lastSubjectForAgreement = 'cargo';
      out.appendPiece(t.from, t.to, 'الحمولة');
      i += 1;
      continue;
    }

    // Multi-word place phrase FIRST (e.g. "scrap pile", "supply cache", "food cache", "water pump")
    // so "scrap" in "scrap pile" or "water" in "water pump" is not eaten as a standalone resource!
    if (t.type === 'word') {
      let endIdx = i;
      while (
        endIdx < toks.length &&
        (toks[endIdx].type === 'word' || toks[endIdx].type === 'num') &&
        !(toks[endIdx].type === 'word' && EN_EXPR_STOP.has(toks[endIdx].value))
      ) {
        endIdx += 1;
      }
      let matchedPlace = false;
      for (let k = endIdx; k > i; k--) {
        const slice = toks.slice(i, k).filter((x) => !(x.type === 'word' && EN_ARTICLES.has(x.value)));
        if (slice.length === 0) continue;
        // Don't swallow a declared variable as a place
        if (slice.length === 1 && slice[0].type === 'word' && vars.has(slice[0].value)) continue;
        const phrase = slice.map((x) => x.value).join(' ');
        if (isKnownEnglishPlace(phrase)) {
          lastSubjectForAgreement = phrase;
          out.appendPiece(toks[i].from, toks[k - 1].to, translatePlaceToArabic(phrase));
          i = k;
          matchedPlace = true;
          break;
        }
      }
      if (matchedPlace) continue;

      // Resource [in <place>]
      const res = translateEnResource(toks.slice(i), true);
      if (res) {
        const resEnd = toks[i + res.consumed - 1].to;
        out.appendPiece(t.from, resEnd, res.ar);
        i += res.consumed;
        if (toks[i]?.type === 'word' && toks[i].value === 'in') {
          out.appendPiece(toks[i].from, toks[i].to, 'في');
          i += 1;
          const placeStart = i;
          while (
            i < toks.length &&
            (toks[i].type === 'word' || toks[i].type === 'num') &&
            !(toks[i].type === 'word' && EN_EXPR_STOP.has(toks[i].value))
          ) {
            i += 1;
          }
          if (i > placeStart) {
            translatePlaceTokensToAr(toks.slice(placeStart, i), vars, out);
          }
        }
        continue;
      }

      // Single identifier: translate known variable/function name or keep as-is
      lastSubjectForAgreement = t.value;
      out.appendPiece(t.from, t.to, translateNameToArabic(t.text));
      i += 1;
      continue;
    }

    // Punctuation & literals
    if (t.type === 'str') {
      out.appendPiece(t.from, t.to, formatQuotedToAr(t, false));
      i += 1;
      continue;
    }
    if (t.type === 'comma') {
      out.appendPiece(t.from, t.to, '،', false);
      i += 1;
      continue;
    }
    if (t.type === 'lparen') {
      // No space before '(' if immediately after a function name
      const prev = toks[i - 1];
      const attach = prev?.type === 'word' && !EN_EXPR_STOP.has(prev.value);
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
    // num, op, raw
    out.appendPiece(t.from, t.to, t.text);
    i += 1;
  }
}

const EN_GO_PHRASES = [
  ['go', 'back', 'to'],
  ['go', 'to'],
  ['move', 'to'],
  ['drive', 'to'],
  ['travel', 'to'],
  ['head', 'to'],
  ['return', 'to'],
  ['walk', 'to'],
];
const EN_PICK_PHRASES = [['pick', 'up'], ['load'], ['take'], ['collect'], ['grab'], ['get']];
const EN_DROP_PHRASES = [['drop', 'off'], ['put', 'down'], ['drop'], ['unload'], ['deliver']];
const EN_ROUTE_PHRASES = [['route', 'output', 'to'], ['send', 'output', 'to'], ['output', 'to'], ['route', 'to']];

function matchAnyPhrase(toks: RawTok[], phrases: string[][]): number {
  for (const p of phrases) {
    if (matchWords(toks, 0, p)) return p.length;
  }
  return 0;
}

export function translateLineToArabic(raw: string, lineNum: number, vars: Set<string>): LineMapping {
  const { indent, codeStart, comment, commentStart } = splitIndentAndComment(raw);
  const out = new LineOut();
  if (indent.length > 0) out.appendRaw(0, indent.length, indent);

  const allToks = tokenizeEn(raw, codeStart, commentStart);
  if (allToks.length === 0) {
    if (comment.length > 0) out.appendRaw(commentStart, raw.length, translateCommentToArabic(comment));
    return { line: lineNum, enText: raw, arText: out.text, spans: out.spans };
  }

  // Strip trailing colon so statement matchers don't have to repeat it.
  const lastTok = allToks[allToks.length - 1];
  const hasColon = lastTok.type === 'colon';
  const toks = hasColon ? allToks.slice(0, -1) : allToks;

  if (toks.length === 0 && hasColon) {
    out.appendPiece(lastTok.from, lastTok.to, ':', false);
    if (comment.length > 0) out.appendRaw(commentStart, raw.length, translateCommentToArabic(comment));
    return { line: lineNum, enText: raw, arText: out.text, spans: out.spans };
  }

  const t0 = toks[0];
  const kw = t0.type === 'word' ? t0.value : '';

  // ── Block headers & statements ──────────────────────────────────────────────
  if (kw === 'repeat') {
    if (toks[1]?.type === 'word' && toks[1].value === 'forever' && toks.length === 2) {
      out.appendPiece(t0.from, toks[1].to, 'كرّر على طول');
    } else {
      out.appendPiece(t0.from, t0.to, 'كرّر');
      const lastW = toks[toks.length - 1];
      const hasTimes = toks.length >= 2 && lastW.type === 'word' && (lastW.value === 'times' || lastW.value === 'time');
      const countToks = hasTimes ? toks.slice(1, -1) : toks.slice(1);
      if (countToks.length > 0) translateExprTokensToAr(countToks, vars, out);
      if (hasTimes) {
        const countStr = countToks.length === 1 ? countToks[0].text : '';
        const unit = shouldUseArabicPlural(countStr) ? 'مرات' : 'مرة';
        out.appendPiece(lastW.from, lastW.to, unit);
      }
    }
  } else if (kw === 'while') {
    out.appendPiece(t0.from, t0.to, 'طول ما');
    translateExprTokensToAr(toks.slice(1), vars, out);
  } else if (kw === 'else' && toks[1]?.type === 'word' && toks[1].value === 'if') {
    out.appendPiece(t0.from, toks[1].to, 'غير كده لو');
    translateExprTokensToAr(toks.slice(2), vars, out);
  } else if (kw === 'else' && toks.length === 1) {
    out.appendPiece(t0.from, t0.to, 'غير كده');
  } else if (kw === 'if') {
    out.appendPiece(t0.from, t0.to, 'لو');
    translateExprTokensToAr(toks.slice(1), vars, out);
  } else if (kw === 'try' && toks.length === 1) {
    out.appendPiece(t0.from, t0.to, 'جرّب');
  } else if (kw === 'on' && toks[1]?.type === 'word' && toks[1].value === 'error' && toks.length === 2) {
    out.appendPiece(t0.from, toks[1].to, 'لو حصلت مشكلة');
  } else if (kw === 'when') {
    if (matchWords(toks, 1, ['nadia', 'returns']) && toks.length === 3) {
      out.appendPiece(t0.from, toks[2].to, 'لما نادية ترجع');
    } else if (toks[1]?.type === 'word' && toks[1].value === 'message') {
      out.appendPiece(t0.from, toks[1].to, 'لما توصل رسالة');
      translateExprTokensToAr(toks.slice(2), vars, out);
    } else {
      out.appendPiece(t0.from, t0.to, 'لما توصل رسالة');
      translateExprTokensToAr(toks.slice(1), vars, out);
    }
  } else if (kw === 'set') {
    const toIdx = toks.findIndex((x, idx) => idx > 0 && x.type === 'word' && x.value === 'to');
    if (toIdx >= 2) {
      out.appendPiece(t0.from, t0.to, 'خلّي');
      const nameTok = toks[1];
      const arName = translateNameToArabic(nameTok.text);
      if (toIdx === 2) {
        out.appendPiece(nameTok.from, nameTok.to, arName);
      } else {
        translateExprTokensToAr(toks.slice(1, toIdx), vars, out);
      }
      out.appendPiece(toks[toIdx].from, toks[toIdx].to, setVerbForName(nameTok.text, arName));
      translateExprTokensToAr(toks.slice(toIdx + 1), vars, out);
    } else {
      out.appendPiece(t0.from, t0.to, 'خلّي');
      translateExprTokensToAr(toks.slice(1), vars, out);
    }
  } else if (kw === 'stop' && toks.length === 1) {
    out.appendPiece(t0.from, t0.to, 'اقف');
  } else if (kw === 'function') {
    out.appendPiece(t0.from, t0.to, 'دالة');
    translateExprTokensToAr(toks.slice(1), vars, out);
  } else if (kw === 'return') {
    out.appendPiece(t0.from, t0.to, 'رجّع');
    translateExprTokensToAr(toks.slice(1), vars, out);
  } else if (kw === 'for') {
    const hasEach = toks[1]?.type === 'word' && toks[1].value === 'each';
    const kwEnd = hasEach ? toks[1].to : t0.to;
    out.appendPiece(t0.from, kwEnd, 'لكل');
    const restStart = hasEach ? 2 : 1;
    const inIdx = toks.findIndex((x, idx) => idx >= restStart && x.type === 'word' && x.value === 'in');
    if (inIdx > restStart) {
      for (let k = restStart; k < inIdx; k++) {
        out.appendPiece(toks[k].from, toks[k].to, translateNameToArabic(toks[k].text));
      }
      out.appendPiece(toks[inIdx].from, toks[inIdx].to, 'في');
      translateExprTokensToAr(toks.slice(inIdx + 1), vars, out);
    } else {
      translateExprTokensToAr(toks.slice(restStart), vars, out);
    }
  } else if (matchAnyPhrase(toks, EN_GO_PHRASES) > 0) {
    const n = matchAnyPhrase(toks, EN_GO_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'روح');
    translatePlaceTokensToAr(toks.slice(n), vars, out);
  } else if (matchAnyPhrase(toks, EN_ROUTE_PHRASES) > 0) {
    const n = matchAnyPhrase(toks, EN_ROUTE_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'ودّي الإنتاج إلى');
    translatePlaceTokensToAr(toks.slice(n), vars, out);
  } else if (matchAnyPhrase(toks, EN_PICK_PHRASES) > 0) {
    const n = matchAnyPhrase(toks, EN_PICK_PHRASES);
    out.appendPiece(t0.from, toks[n - 1].to, 'شيل');
    translateAmountAndResourceToAr(toks.slice(n), vars, out);
  } else if (matchAnyPhrase(toks, EN_DROP_PHRASES) > 0) {
    const n = matchAnyPhrase(toks, EN_DROP_PHRASES);
    const rest = toks.slice(n);
    if (rest.length === 1 && rest[0].type === 'word' && rest[0].value === 'all') {
      out.appendPiece(t0.from, rest[0].to, 'نزّل الكل');
    } else {
      out.appendPiece(t0.from, toks[n - 1].to, 'نزّل');
      translateAmountAndResourceToAr(rest, vars, out);
    }
  } else if (kw === 'wait' || kw === 'sleep') {
    const hasFor = toks[1]?.type === 'word' && toks[1].value === 'for';
    const vEnd = hasFor ? toks[1].to : t0.to;
    out.appendPiece(t0.from, vEnd, 'استنى');
    const rest = toks.slice(hasFor ? 2 : 1);
    const last = rest[rest.length - 1];
    const hasUnit = last?.type === 'word' && ['second', 'seconds', 'sec', 'secs', 's'].includes(last.value);
    const valToks = hasUnit ? rest.slice(0, -1) : rest;
    if (valToks.length > 0) translateExprTokensToAr(valToks, vars, out);
    if (hasUnit) {
      const numStr = valToks.length === 1 ? valToks[0].text : '';
      const unit = shouldUseArabicPlural(numStr) ? 'ثواني' : 'ثانية';
      out.appendPiece(last.from, last.to, unit);
    }
  } else if (kw === 'say' || kw === 'print' || kw === 'show') {
    out.appendPiece(t0.from, t0.to, 'قول');
    translateExprTokensToAr(toks.slice(1), vars, out);
  } else if (kw === 'send' || kw === 'broadcast') {
    const hasMsg = kw === 'send' && toks[1]?.type === 'word' && toks[1].value === 'message';
    out.appendPiece(t0.from, hasMsg ? toks[1].to : t0.to, 'ابعت');
    translateExprTokensToAr(toks.slice(hasMsg ? 2 : 1), vars, out);
  } else if (kw === 'craft' || kw === 'grow' || kw === 'pump' || kw === 'produce' || kw === 'make') {
    const verbMap: Record<string, string> = {
      craft: 'اصنع',
      grow: 'ازرع',
      pump: 'ضخ',
      produce: 'أنتج',
      make: 'اعمل',
    };
    out.appendPiece(t0.from, t0.to, verbMap[kw]);
    translateAmountAndResourceToAr(toks.slice(1), vars, out);
  } else if ((kw === 'turn' || kw === 'switch') && toks[1]?.type === 'word' && toks[1].value === 'on') {
    out.appendPiece(t0.from, toks[1].to, 'شغّل');
    if (toks.length > 2) translateExprTokensToAr(toks.slice(2), vars, out);
  } else if ((kw === 'turn' || kw === 'switch') && toks[1]?.type === 'word' && toks[1].value === 'off') {
    out.appendPiece(t0.from, toks[1].to, 'اطفي');
    if (toks.length > 2) translateExprTokensToAr(toks.slice(2), vars, out);
  } else if (kw === 'explore') {
    if (toks[1]?.type === 'word' && toks[1].value === 'next') {
      out.appendPiece(t0.from, toks[1].to, 'استكشف المكان الجاي');
      if (toks.length > 2) translateExprTokensToAr(toks.slice(2), vars, out);
    } else {
      out.appendPiece(t0.from, t0.to, 'استكشف');
      if (toks.length > 1) translateExprTokensToAr(toks.slice(1), vars, out);
    }
  } else {
    translateExprTokensToAr(toks, vars, out);
  }

  if (hasColon) {
    out.appendPiece(lastTok.from, lastTok.to, ':', false);
  }
  if (comment.length > 0) {
    out.appendRaw(commentStart, raw.length, translateCommentToArabic(comment));
  }
  return { line: lineNum, enText: raw, arText: out.text, spans: out.spans };
}

function translateAmountAndResourceToAr(rest: RawTok[], vars: Set<string>, out: LineOut): void {
  if (rest.length === 0) return;
  // Check if the whole rest is a resource
  const wholeRes = translateEnResource(rest, false);
  if (wholeRes && wholeRes.consumed === rest.length) {
    out.appendPiece(rest[0].from, rest[rest.length - 1].to, wholeRes.ar);
    return;
  }
  // Check if rest ends with a resource (e.g. `4 materials`, `2 repair kits`)
  for (let split = 1; split < rest.length; split++) {
    const tail = rest.slice(split);
    const tailRes = translateEnResource(tail, false);
    if (tailRes && tailRes.consumed === tail.length) {
      translateExprTokensToAr(rest.slice(0, split), vars, out);
      out.appendPiece(tail[0].from, tail[tail.length - 1].to, tailRes.ar);
      return;
    }
  }
  translateExprTokensToAr(rest, vars, out);
}

/** Translates a full English REBOOT Script program into Arabic with per-line column maps. */
export function toArabicWithMap(source: string): TranslationResult {
  const rawLines = source.split('\n');
  const vars = collectDeclaredVarsEn(rawLines);
  const lines = rawLines.map((raw, idx) => translateLineToArabic(raw, idx + 1, vars));
  return {
    text: lines.map((l) => l.arText).join('\n'),
    lines,
  };
}

/** Translates a full English REBOOT Script program into Arabic. */
export function toArabic(source: string): string {
  return toArabicWithMap(source).text;
}
