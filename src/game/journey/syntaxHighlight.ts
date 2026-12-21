/**
 * Lightweight read-only REBOOT Script syntax tokenizer for My Journey code views.
 * Produces colored tokens matching rebootEditor.ts without mounting an editable terminal.
 */
import { IDENT_CONT_RE, IDENT_START_RE, normalizeArabic } from '../../script';
import { displayCode, type CodeLanguage } from '../i18n';
import { explainCodeLine } from '../ui/editors/codeExplainer';

export type SyntaxTokenKind =
  | 'plain'
  | 'keyword'
  | 'command'
  | 'number'
  | 'string'
  | 'comment'
  | 'atom'
  | 'variable'
  | 'operator';

export interface SyntaxToken {
  kind: SyntaxTokenKind;
  text: string;
}

export interface HighlightedCodeLine {
  lineNumber: number;
  rawEnglish: string;
  displayedText: string;
  tokens: SyntaxToken[];
  explanation: string;
}

export interface StrippedCodeResult {
  /** Lines with full-line and trailing comments removed, preserving indentation. */
  lines: string[];
  /** True when the original source contained at least one non-whitespace character. */
  hadAnySource: boolean;
  /** True when the original source contained comments only (zero executable lines). */
  hadOnlyComments: boolean;
  /** Count of full-line or trailing comments hidden from display. */
  hiddenCommentCount: number;
}

export interface PreparedJourneyCode {
  lines: HighlightedCodeLine[];
  hadAnySource: boolean;
  hadOnlyComments: boolean;
  hiddenCommentCount: number;
}

/**
 * Strips a trailing `#` comment from a single REBOOT Script line (English or Arabic),
 * preserving leading indentation and respecting `#` inside quoted strings (`"`, `'`, `“...”`, `«...»`).
 */
export function stripCommentFromLine(line: string): {
  code: string;
  hadComment: boolean;
  isFullLineComment: boolean;
} {
  let quote: string | null = null;
  let commentIndex = -1;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === '\\' && i + 1 < line.length) {
        i += 1;
        continue;
      }
      if (
        ch === quote ||
        (quote === '“' && ch === '”') ||
        (quote === '"' && ch === '”') ||
        (quote === '«' && ch === '»')
      ) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '“' || ch === '«') {
      quote = ch;
      continue;
    }

    if (ch === '#') {
      commentIndex = i;
      break;
    }
  }

  if (commentIndex === -1) {
    return { code: line, hadComment: false, isFullLineComment: false };
  }

  const before = line.slice(0, commentIndex);
  if (before.trim().length === 0) {
    return { code: '', hadComment: true, isFullLineComment: true };
  }

  // Preserve leading indentation exactly; trim only trailing whitespace before `#`.
  const code = before.replace(/[ \t]+$/, '');
  return { code, hadComment: true, isFullLineComment: false };
}

/**
 * Presentation-only comment stripper for REBOOT Script (English & Arabic).
 * Never mutates the caller's source string; drops full-line comments, trims trailing comments,
 * preserves indentation, and identifies comment-only programs cleanly.
 */
export function stripCommentsForDisplay(source: string): StrippedCodeResult {
  const normalized = source.replace(/\r\n/g, '\n');
  const hadAnySource = normalized.trim().length > 0;
  if (!hadAnySource) {
    return { lines: [], hadAnySource: false, hadOnlyComments: false, hiddenCommentCount: 0 };
  }

  const rawLines = normalized.split('\n');
  const kept: string[] = [];
  let hiddenCommentCount = 0;

  for (const rawLine of rawLines) {
    const { code, hadComment, isFullLineComment } = stripCommentFromLine(rawLine);
    if (hadComment) hiddenCommentCount += 1;
    if (isFullLineComment) continue;
    kept.push(code);
  }

  // Trim leading/trailing blank lines left behind after dropping header/footer comments,
  // and collapse consecutive blank lines to at most one.
  const compacted: string[] = [];
  for (const line of kept) {
    const isBlank = line.trim().length === 0;
    if (isBlank && (compacted.length === 0 || compacted[compacted.length - 1].trim().length === 0)) {
      continue;
    }
    compacted.push(line);
  }
  while (compacted.length > 0 && compacted[compacted.length - 1].trim().length === 0) {
    compacted.pop();
  }

  return {
    lines: compacted,
    hadAnySource,
    hadOnlyComments: compacted.length === 0 && hiddenCommentCount > 0,
    hiddenCommentCount,
  };
}

const EN_KEYWORDS = new Set([
  'repeat',
  'times',
  'time',
  'forever',
  'while',
  'if',
  'else',
  'set',
  'to',
  'stop',
  'and',
  'or',
  'not',
  'is',
  'in',
  'full',
  'empty',
  'true',
  'false',
  'function',
  'return',
  'for',
  'each',
  'try',
  'on',
  'error',
  'when',
  'message',
  'returns',
  'is_night',
  'is_day',
  'battery_percent',
]);

const EN_COMMANDS = new Set([
  'go',
  'move',
  'drive',
  'travel',
  'head',
  'walk',
  'back',
  'pick',
  'up',
  'load',
  'take',
  'collect',
  'grab',
  'get',
  'drop',
  'off',
  'put',
  'down',
  'unload',
  'deliver',
  'all',
  'wait',
  'sleep',
  'seconds',
  'second',
  'say',
  'print',
  'show',
  'craft',
  'grow',
  'pump',
  'route',
  'output',
  'turn',
  'send',
  'explore',
  'next',
]);

const EN_ATOMS = new Set(['cargo', 'materials', 'supplies', 'food', 'repair', 'kits', 'kit']);

const AR_KEYWORDS = new Set(
  [
    'كرر',
    'مرات',
    'مره',
    'علي',
    'طول',
    'للابد',
    'دايما',
    'ما',
    'طالما',
    'لو',
    'اذا',
    'غير',
    'كده',
    'والا',
    'خلي',
    'يبقي',
    'تبقي',
    'يساوي',
    'تساوي',
    'اقف',
    'وقف',
    'توقف',
    'قف',
    'وكمان',
    'و',
    'او',
    'مش',
    'هو',
    'هي',
    'في',
    'مليان',
    'مليانه',
    'فاضي',
    'فاضيه',
    'صح',
    'غلط',
    'داله',
    'رجع',
    'لكل',
    'جرب',
    'حاول',
    'حصلت',
    'مشكله',
    'عند',
    'الخطا',
    'لما',
    'توصل',
    'رساله',
    'ترجع',
    'اكبر',
    'اقل',
    'اصغر',
    'من',
    'الدنيا',
    'ليل',
    'نهار',
    'نسبه',
    'البطاريه',
  ].map(normalizeArabic),
);

const AR_COMMANDS = new Set(
  [
    'روح',
    'الي',
    'ل',
    'اذهب',
    'اتحرك',
    'سوق',
    'ارجع',
    'شيل',
    'خد',
    'حمل',
    'اجمع',
    'نزل',
    'الكل',
    'كله',
    'فرغ',
    'استني',
    'انتظر',
    'ثانيه',
    'ثواني',
    'قول',
    'اكتب',
    'اعرض',
    'ابعت',
    'ارسل',
    'اصنع',
    'صنع',
    'ازرع',
    'ضخ',
    'انتج',
    'اعمل',
    'ودي',
    'وجه',
    'الانتاج',
    'شغل',
    'نور',
    'اطفي',
    'اقفل',
    'استكشف',
    'المكان',
    'الجاي',
  ].map(normalizeArabic),
);

const AR_ATOMS = new Set(
  [
    'الحموله',
    'حموله',
    'المواد',
    'مواد',
    'الاكل',
    'اكل',
    'طعام',
    'الامدادات',
    'امدادات',
    'طقم',
    'اطقم',
    'تصليح',
    'التصليح',
  ].map(normalizeArabic),
);

export function tokenizeRebootLine(line: string, codeLang: CodeLanguage): SyntaxToken[] {
  const tokens: SyntaxToken[] = [];
  let i = 0;
  let lineStart = true;
  let firstWord = '';

  const push = (kind: SyntaxTokenKind, text: string) => {
    if (!text) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.kind === kind) prev.text += text;
    else tokens.push({ kind, text });
  };

  while (i < line.length) {
    const ch = line[i];

    // Whitespace
    if (ch === ' ' || ch === '\t') {
      let j = i + 1;
      while (j < line.length && (line[j] === ' ' || line[j] === '\t')) j++;
      push('plain', line.slice(i, j));
      i = j;
      continue;
    }

    // Comment
    if (ch === '#') {
      push('comment', line.slice(i));
      break;
    }

    // Quoted string
    if (ch === '"' || ch === "'" || ch === '“' || ch === '«') {
      const close = ch === '«' ? '»' : ch === '“' ? '”' : ch;
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\' && j + 1 < line.length) {
          j += 2;
          continue;
        }
        if (line[j] === close || (close === '"' && line[j] === '”')) {
          j += 1;
          break;
        }
        j += 1;
      }
      push('string', line.slice(i, j));
      lineStart = false;
      i = j;
      continue;
    }

    // Number (ASCII or Arabic-Indic digits)
    if (/[0-9\u0660-\u0669]/.test(ch)) {
      let j = i + 1;
      while (j < line.length && /[0-9\u0660-\u0669.\u066B]/.test(line[j])) j++;
      push('number', line.slice(i, j));
      lineStart = false;
      i = j;
      continue;
    }

    // Identifier / keyword / command
    if (IDENT_START_RE.test(ch)) {
      let j = i + 1;
      while (
        j < line.length &&
        (IDENT_CONT_RE.test(line[j]) ||
          line[j] === '-' ||
          line[j] === '\u0640' ||
          (line[j] === '.' && j + 1 < line.length && IDENT_START_RE.test(line[j + 1])))
      ) {
        j++;
      }
      const raw = line.slice(i, j);
      const lower = raw.toLowerCase();
      const norm = normalizeArabic(raw);
      const isFirst = lineStart;
      lineStart = false;
      if (isFirst) firstWord = codeLang === 'ar' ? norm : lower;

      let kind: SyntaxTokenKind = 'variable';
      if (codeLang === 'ar') {
        if (AR_KEYWORDS.has(norm) || EN_KEYWORDS.has(lower)) kind = 'keyword';
        else if (
          (AR_COMMANDS.has(norm) && (isFirst || AR_COMMANDS.has(firstWord))) ||
          (EN_COMMANDS.has(lower) && (isFirst || EN_COMMANDS.has(firstWord)))
        ) {
          kind = 'command';
        } else if (AR_ATOMS.has(norm) || EN_ATOMS.has(lower)) {
          kind = 'atom';
        }
      } else {
        if (EN_KEYWORDS.has(lower)) kind = 'keyword';
        else if (EN_COMMANDS.has(lower) && (isFirst || EN_COMMANDS.has(firstWord))) kind = 'command';
        else if (EN_ATOMS.has(lower)) kind = 'atom';
      }
      push(kind, raw);
      i = j;
      continue;
    }

    // Operator / punctuation
    push('operator', ch);
    lineStart = false;
    i++;
  }

  return tokens;
}

/**
 * Prepares REBOOT Script for read-only Journey presentation.
 * By default hides full-line and trailing comments in both English and Arabic without mutating source.
 */
export function prepareJourneyCodeDisplay(
  source: string,
  codeLang: CodeLanguage,
  opts?: { hideComments?: boolean },
): PreparedJourneyCode {
  const hideComments = opts?.hideComments ?? true;

  if (!hideComments) {
    const enLines = source.replace(/\r\n/g, '\n').split('\n');
    const shownLines = displayCode(source, codeLang).replace(/\r\n/g, '\n').split('\n');
    return {
      lines: enLines.map((enLine, idx) => {
        const displayedText = shownLines[idx] ?? enLine;
        return {
          lineNumber: idx + 1,
          rawEnglish: enLine,
          displayedText,
          tokens: tokenizeRebootLine(displayedText, codeLang),
          explanation: explainCodeLine(enLine),
        };
      }),
      hadAnySource: source.trim().length > 0,
      hadOnlyComments: false,
      hiddenCommentCount: 0,
    };
  }

  const stripped = stripCommentsForDisplay(source);
  if (stripped.lines.length === 0) {
    return {
      lines: [],
      hadAnySource: stripped.hadAnySource,
      hadOnlyComments: stripped.hadOnlyComments,
      hiddenCommentCount: stripped.hiddenCommentCount,
    };
  }

  const cleanedEn = stripped.lines.join('\n');
  const translatedLines = displayCode(cleanedEn, codeLang).replace(/\r\n/g, '\n').split('\n');

  const lines: HighlightedCodeLine[] = stripped.lines.map((enLine, idx) => {
    const rawShown = translatedLines[idx] ?? enLine;
    // Defensive pass in case source already contained Arabic comments or translated comment tokens.
    const displayedText = stripCommentFromLine(rawShown).code;
    return {
      lineNumber: idx + 1,
      rawEnglish: enLine,
      displayedText,
      tokens: tokenizeRebootLine(displayedText, codeLang),
      explanation: explainCodeLine(enLine),
    };
  });

  return {
    lines,
    hadAnySource: stripped.hadAnySource,
    hadOnlyComments: stripped.hadOnlyComments,
    hiddenCommentCount: stripped.hiddenCommentCount,
  };
}

/** Highlights canonical English REBOOT Script according to the active codeLanguage and pairs line explanations. */
export function highlightRebootSource(
  source: string,
  codeLang: CodeLanguage,
  opts?: { hideComments?: boolean },
): HighlightedCodeLine[] {
  return prepareJourneyCodeDisplay(source, codeLang, opts).lines;
}
