/**
 * Line-oriented lexer for REBOOT Script. Each source line becomes one token list plus its indent.
 */

export type TokenType =
  | 'word'
  | 'num'
  | 'str'
  | 'op'
  | 'colon'
  | 'lparen'
  | 'rparen'
  | 'lbracket'
  | 'rbracket'
  | 'comma';

export interface Token {
  type: TokenType;
  /** Raw text as written. */
  text: string;
  /** Lower-cased text for words; operator text for operators. */
  value: string;
  /** 0-based column of the first character. */
  from: number;
  to: number;
}

export interface SourceLine {
  /** 1-based line number. */
  line: number;
  /** Indent width in columns (a tab counts as 4). */
  indent: number;
  tokens: Token[];
  raw: string;
  /** Lexing problem on this line, if any. */
  error?: { from: number; to: number; message: string };
}

const OPS = ['>=', '<=', '!=', '==', '≠', '≥', '≤', '>', '<', '=', '+', '-', '*', '/'];

/** Identifier start: ASCII letters, underscore, or Arabic letters (excluding digits and punctuation). */
export const IDENT_START_RE = /[A-Za-z_\u0621-\u064A\u066E-\u066F\u0671-\u06D3\u06FA-\u06FC]/;
/** Identifier continuation: start chars, ASCII digits, apostrophe, or Arabic combining marks. */
export const IDENT_CONT_RE = /[A-Za-z0-9_'\u0621-\u064A\u066E-\u066F\u0671-\u06D3\u06FA-\u06FC\p{Mn}]/u;
/** Full identifier pattern (anchored) for editors and validators. */
export const IDENT_RE = /^[A-Za-z_\u0621-\u064A\u066E-\u066F\u0671-\u06D3\u06FA-\u06FC][A-Za-z0-9_'\u0621-\u064A\u066E-\u066F\u0671-\u06D3\u06FA-\u06FC\p{Mn}]*$/u;

export function lexLine(raw: string, line: number): SourceLine {
  let indent = 0;
  let i = 0;
  while (i < raw.length && (raw[i] === ' ' || raw[i] === '\t')) {
    indent += raw[i] === '\t' ? 4 : 1;
    i += 1;
  }
  const tokens: Token[] = [];
  let error: SourceLine['error'];
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i += 1;
      continue;
    }
    if (ch === '#') break;
    if (ch === '"' || ch === '“' || ch === '”' || ch === "'") {
      const close = ch === '“' ? '”' : ch;
      let j = i + 1;
      while (j < raw.length && raw[j] !== close && !(close === '"' && raw[j] === '”')) j += 1;
      if (j >= raw.length) {
        error = { from: i, to: raw.length, message: 'This text is missing its closing quote mark (").' };
        tokens.push({ type: 'str', text: raw.slice(i), value: raw.slice(i + 1), from: i, to: raw.length });
        i = raw.length;
        break;
      }
      tokens.push({ type: 'str', text: raw.slice(i, j + 1), value: raw.slice(i + 1, j), from: i, to: j + 1 });
      i = j + 1;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(raw[i + 1] ?? ''))) {
      let j = i;
      while (j < raw.length && /[0-9.]/.test(raw[j])) j += 1;
      const text = raw.slice(i, j);
      tokens.push({ type: 'num', text, value: text, from: i, to: j });
      i = j;
      continue;
    }
    if (IDENT_START_RE.test(ch)) {
      let j = i;
      // "nadia.explore" is one word: a dot joins a person and an order.
      while (j < raw.length && (IDENT_CONT_RE.test(raw[j]) || (raw[j] === '.' && IDENT_START_RE.test(raw[j + 1] ?? ''))))
        j += 1;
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
    if (op) {
      const norm = op === '==' ? '=' : op === '≠' ? '!=' : op === '≥' ? '>=' : op === '≤' ? '<=' : op;
      tokens.push({ type: 'op', text: op, value: norm, from: i, to: i + op.length });
      i += op.length;
      continue;
    }
    error ??= { from: i, to: i + 1, message: `The character "${ch}" isn't part of REBOOT Script.` };
    i += 1;
  }
  return { line, indent, tokens, raw, error };
}

export function lexSource(source: string): SourceLine[] {
  return source.split('\n').map((raw, idx) => lexLine(raw, idx + 1));
}
