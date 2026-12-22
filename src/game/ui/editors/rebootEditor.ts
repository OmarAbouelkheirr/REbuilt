import { autocompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { HighlightStyle, indentUnit, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { linter, lintGutter, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import { EditorState, Prec, RangeSetBuilder, StateEffect, StateField, type Extension } from '@codemirror/state';
import {
  Decoration,
  Direction,
  EditorView,
  GutterMarker,
  ViewPlugin,
  gutter,
  keymap,
  lineNumbers,
  type DecorationSet,
  type ViewUpdate,
} from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { UI_THEME } from '../../../style/uiTheme';
import {
  IDENT_CONT_RE,
  IDENT_START_RE,
  mapEnRangeToAr,
  normalizeArabic,
  suggestArabicCommand,
  toArabic,
  toEnglishWithMap,
  translateInlineCodeToArabic,
  translatePlaceToArabic,
  type Diagnostic,
  type TranslationResult,
} from '../../../script';
import { t as tr, type CodeLanguage } from '../../i18n';
import {
  localizeQuickFixLabel,
  localizeQuickFixReplacement,
  localizeScriptError,
} from './scriptErrorI18n';

const KEYWORDS = new Set([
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
]);
const COMMAND_WORDS = new Set([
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
]);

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

const AR_COMMAND_WORDS = new Set(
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

const AR_ATOM_WORDS = new Set(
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

/** Line-based highlighter: keywords teal, commands amber, numbers coral, comments muted. */
const rebootLanguage = StreamLanguage.define<{ lineStart: boolean; firstWord: string }>({
  name: 'reboot-script',
  startState: () => ({ lineStart: true, firstWord: '' }),
  token(stream, state) {
    if (stream.sol()) {
      state.lineStart = true;
      state.firstWord = '';
    }
    if (stream.eatSpace()) return null;
    if (stream.peek() === '#') {
      stream.skipToEnd();
      return 'comment';
    }
    if (stream.match(/^"[^"]*"?/) || stream.match(/^'[^']*'?/)) return 'string';
    if (stream.match(/^[0-9]+(\.[0-9]+)?/)) return 'number';
    const ch = stream.peek();
    if (ch && IDENT_START_RE.test(ch)) {
      stream.next();
      while (
        !stream.eol() &&
        (IDENT_CONT_RE.test(stream.peek() ?? '') ||
          stream.peek() === '-' ||
          (stream.peek() === '.' && IDENT_START_RE.test(stream.string[stream.pos + 1] ?? '')))
      ) {
        stream.next();
      }
      const w = stream.current().toLowerCase();
      const first = state.lineStart;
      state.lineStart = false;
      if (first) state.firstWord = w;
      if (KEYWORDS.has(w)) return 'keyword';
      if (COMMAND_WORDS.has(w) && (first || COMMAND_WORDS.has(state.firstWord))) return 'operatorKeyword';
      const loading = [
        'pick',
        'load',
        'take',
        'collect',
        'grab',
        'get',
        'drop',
        'deliver',
        'unload',
      ].includes(state.firstWord);
      if (
        w === 'cargo' ||
        (loading && ['materials', 'supplies', 'repair', 'kits', 'kit', 'material', 'supply'].includes(w))
      )
        return 'atom';
      return 'variableName';
    }
    stream.next();
    state.lineStart = false;
    return 'operator';
  },
  languageData: { commentTokens: { line: '#' } },
});

/** Arabic-mode syntax highlighter: highlights Arabic keywords, commands, resources, and also English fallbacks. */
const rebootArabicLanguage = StreamLanguage.define<{ lineStart: boolean; firstWord: string }>({
  name: 'reboot-script-ar',
  startState: () => ({ lineStart: true, firstWord: '' }),
  token(stream, state) {
    if (stream.sol()) {
      state.lineStart = true;
      state.firstWord = '';
    }
    if (stream.eatSpace()) return null;
    if (stream.peek() === '#') {
      stream.skipToEnd();
      return 'comment';
    }
    if (stream.match(/^"[^"]*"?/) || stream.match(/^«[^»]*»?/) || stream.match(/^'[^']*'?/)) return 'string';
    if (stream.match(/^[0-9\u0660-\u0669]+([.\u066B][0-9\u0660-\u0669]+)?/)) return 'number';
    const ch = stream.peek();
    if (ch && IDENT_START_RE.test(ch)) {
      stream.next();
      while (
        !stream.eol() &&
        (IDENT_CONT_RE.test(stream.peek() ?? '') ||
          stream.peek() === '\u0640' ||
          (stream.peek() === '.' && IDENT_START_RE.test(stream.string[stream.pos + 1] ?? '')))
      ) {
        stream.next();
      }
      const raw = stream.current();
      const norm = normalizeArabic(raw);
      const lower = raw.toLowerCase();
      const first = state.lineStart;
      state.lineStart = false;
      if (first) state.firstWord = norm;
      if (AR_KEYWORDS.has(norm) || KEYWORDS.has(lower)) return 'keyword';
      if (
        (AR_COMMAND_WORDS.has(norm) && (first || AR_COMMAND_WORDS.has(state.firstWord))) ||
        (COMMAND_WORDS.has(lower) && (first || COMMAND_WORDS.has(state.firstWord)))
      ) {
        return 'operatorKeyword';
      }
      if (AR_ATOM_WORDS.has(norm) || lower === 'cargo') return 'atom';
      return 'variableName';
    }
    stream.next();
    state.lineStart = false;
    return 'operator';
  },
  languageData: { commentTokens: { line: '#' } },
});

const rebootHighlight = HighlightStyle.define([
  { tag: t.keyword, color: UI_THEME.synKeyword, fontWeight: '600' },
  { tag: t.operatorKeyword, color: UI_THEME.synCommand },
  { tag: t.number, color: UI_THEME.synNumber },
  { tag: t.string, color: UI_THEME.synString },
  { tag: t.comment, color: UI_THEME.synComment, fontStyle: 'italic' },
  { tag: t.atom, color: UI_THEME.wood },
  { tag: t.variableName, color: UI_THEME.codeText },
  { tag: t.operator, color: UI_THEME.codeMuted },
]);

// ───────────── Bidi isolation for Arabic code (no invisible chars in document) ─────────────

// `bidiIsolate` tells CodeMirror the same thing the CSS tells the browser, so the cursor and selection agree.
const bidiLtrMark = Decoration.mark({
  attributes: { dir: 'ltr', class: 'cm-bidi-ltr' },
  bidiIsolate: Direction.LTR,
});
const bidiRtlMark = Decoration.mark({
  attributes: { dir: 'rtl', class: 'cm-bidi-rtl' },
  bidiIsolate: Direction.RTL,
});
const bidiAutoMark = Decoration.mark({
  attributes: { dir: 'auto', class: 'cm-bidi-auto' },
  bidiIsolate: null,
});

function buildEnglishBidiDecos(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = view.state.doc.lineAt(pos);
      const text = line.text;
      // Isolate comments, quoted strings, and Arabic identifier tokens so RTL characters
      // inside LTR English code never reorder surrounding Latin keywords or punctuation.
      const re =
        /#.*$|"(?:[^"]*)"|«(?:[^»]*)»|[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF][\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF0-9_\u0640\u0660-\u0669]*/gu;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        const token = m[0];
        const start = line.from + m.index;
        const end = start + token.length;
        if (token.startsWith('#')) {
          if (end > start + 1) builder.add(start + 1, end, bidiAutoMark);
        } else if (token.startsWith('"') || token.startsWith('«')) {
          if (end > start + 2) builder.add(start + 1, end - 1, bidiAutoMark);
        } else {
          builder.add(start, end, bidiRtlMark);
        }
      }
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

const englishBidiIsolates = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildEnglishBidiDecos(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildEnglishBidiDecos(update.view);
      }
    }
  },
  {
    provide: (plugin) => {
      const decorations = (view: EditorView) => view.plugin(plugin)?.decorations ?? Decoration.none;
      return [
        Prec.lowest(EditorView.decorations.of(decorations)),
        EditorView.bidiIsolatedRanges.of(decorations),
      ];
    },
  },
);

function buildArabicBidiDecos(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (const { from, to } of view.visibleRanges) {
    let pos = from;
    while (pos <= to) {
      const line = view.state.doc.lineAt(pos);
      const text = line.text;
      // Match quoted strings, Latin identifiers, and number literals (excluding comments).
      const re = /#.*$|"(?:[^"]*)"|«(?:[^»]*)»|(?<![\p{L}\p{Mn}\d_])[A-Za-z_][A-Za-z0-9_.]*|\b[0-9\u0660-\u0669]+(?:\.[0-9\u0660-\u0669]+)?\b/gu;
      let m: RegExpExecArray | null;
      while ((m = re.exec(text)) !== null) {
        const token = m[0];
        const start = line.from + m.index;
        const end = start + token.length;
        if (token.startsWith('#')) {
          // The # stays at the start of the line; the note after it finds its own direction.
          if (end > start + 1) builder.add(start + 1, end, bidiAutoMark);
        } else if (token.startsWith('"') || token.startsWith('«')) {
          if (end > start + 2) builder.add(start + 1, end - 1, bidiAutoMark);
        } else {
          builder.add(start, end, bidiLtrMark);
        }
      }
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

const arabicBidiIsolates = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildArabicBidiDecos(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildArabicBidiDecos(update.view);
      }
    }
  },
  {
    provide: (plugin) => {
      const decorations = (view: EditorView) => view.plugin(plugin)?.decorations ?? Decoration.none;
      return [
        Prec.lowest(EditorView.decorations.of(decorations)),
        EditorView.bidiIsolatedRanges.of(decorations),
      ];
    },
  },
);

// ───────────── Execution line and error line decorations ─────────────

export const setExecLine = StateEffect.define<{ line: number; kind: 'exec' | 'error' | 'rewind' } | null>();

class ArrowMarker extends GutterMarker {
  constructor(readonly kind: 'exec' | 'error' | 'rewind') {
    super();
  }
  toDOM() {
    const el = document.createElement('span');
    el.className = `cm-exec-arrow cm-exec-arrow-${this.kind}`;
    el.textContent = this.kind === 'error' ? '?' : '▶';
    return el;
  }
  eq(other: GutterMarker) {
    return other instanceof ArrowMarker && other.kind === this.kind;
  }
}

interface ExecState {
  line: number;
  kind: 'exec' | 'error' | 'rewind';
}

const execField = StateField.define<{ deco: DecorationSet; exec: ExecState | null }>({
  create: () => ({ deco: Decoration.none, exec: null }),
  update(value, tr) {
    let exec = value.exec;
    for (const e of tr.effects) if (e.is(setExecLine)) exec = e.value;
    if (exec === value.exec && !tr.docChanged) return value;
    if (!exec || exec.line < 1 || exec.line > tr.state.doc.lines) return { deco: Decoration.none, exec };
    const line = tr.state.doc.line(exec.line);
    const deco = Decoration.set([
      Decoration.line({ class: `cm-exec-line cm-exec-${exec.kind}` }).range(line.from),
    ]);
    return { deco, exec };
  },
  provide: (f) => EditorView.decorations.from(f, (v) => v.deco),
});

const execGutter = gutter({
  class: 'cm-exec-gutter',
  lineMarker(view, line) {
    const st = view.state.field(execField).exec;
    if (!st || st.line < 1 || st.line > view.state.doc.lines) return null;
    return view.state.doc.line(st.line).from === line.from ? new ArrowMarker(st.kind) : null;
  },
  lineMarkerChange: (update) => update.transactions.some((tr) => tr.effects.some((e) => e.is(setExecLine))),
  initialSpacer: () => new ArrowMarker('exec'),
});

/** How long an assistant line highlight stays on screen. */
export const ASSISTANT_HIGHLIGHT_MS = 4500;

export const setAssistantHighlight = StateEffect.define<number | null>();

const assistantHighlightField = StateField.define<{ deco: DecorationSet; line: number | null }>({
  create: () => ({ deco: Decoration.none, line: null }),
  update(value, tr) {
    let line = value.line;
    for (const effect of tr.effects) {
      if (effect.is(setAssistantHighlight)) line = effect.value;
    }
    if (line === value.line && !tr.docChanged) return value;
    if (line === null || line < 1 || line > tr.state.doc.lines) {
      return { deco: Decoration.none, line: null };
    }
    const docLine = tr.state.doc.line(line);
    return {
      line,
      deco: Decoration.set([Decoration.line({ class: 'cm-assistant-line' }).range(docLine.from)]),
    };
  },
  provide: (field) => EditorView.decorations.from(field, (value) => value.deco),
});

// ───────────── Auto indent after ":" ─────────────

const indentAfterColon = EditorView.inputHandler.of((view, from, to, text) => {
  if (text !== '\n') return false;
  const line = view.state.doc.lineAt(from);
  const before = line.text.slice(0, from - line.from);
  const indent = /^\s*/.exec(before)?.[0] ?? '';
  const extra = /:\s*(#.*)?$/.test(before) ? '    ' : '';
  view.dispatch({
    changes: { from, to, insert: `\n${indent}${extra}` },
    selection: { anchor: from + 1 + indent.length + extra.length },
    userEvent: 'input',
  });
  return true;
});

export interface EditorCompletions {
  commands: string[];
  keywords: string[];
  places: string[];
  conditions?: string[];
  resources?: string[];
}

export interface EditorOptions {
  doc: string;
  readOnly: boolean;
  codeLanguage?: CodeLanguage;
  onChange: (doc: string) => void;
  analyze: (doc: string) => Diagnostic[];
  completions: () => EditorCompletions;
}

interface EditorMeta {
  codeLanguage: CodeLanguage;
  lastEnglish: string;
  lastMapping: TranslationResult | null;
}

const editorMeta = new WeakMap<EditorView, EditorMeta>();

function toCm(view: EditorView, d: Diagnostic, meta: EditorMeta): CmDiagnostic {
  const lineIdx = Math.min(Math.max(1, d.line), view.state.doc.lines);
  const line = view.state.doc.line(lineIdx);
  let colFrom = d.from;
  let colTo = d.to;

  if (meta.codeLanguage === 'ar' && meta.lastMapping) {
    const lm = meta.lastMapping.lines[lineIdx - 1];
    if (lm) {
      const mapped = mapEnRangeToAr(lm, d.from, d.to);
      colFrom = mapped.from;
      colTo = mapped.to;
    }
  }

  const from = Math.min(line.to, line.from + colFrom);
  const to = Math.min(line.to, Math.max(from + 1, line.from + colTo));

  // If an unknown command is a misspelled Arabic word, attach an Arabic quick fix too!
  let fix = d.fix;
  if (meta.codeLanguage === 'ar' && !fix) {
    const notCmd = /^"([^"]+)" is not a command/.exec(d.message);
    if (notCmd) {
      const suggestion = suggestArabicCommand(notCmd[1]);
      if (suggestion) {
        fix = { label: `Change to "${suggestion}"`, replacement: suggestion };
      }
    }
  }

  const arReplacement =
    fix && meta.codeLanguage === 'ar'
      ? localizeQuickFixReplacement(fix.replacement, line.text.slice(colFrom, colTo))
      : fix?.replacement;

  return {
    from,
    to: Math.max(from, to),
    severity: d.severity,
    message: localizeScriptError(d.message),
    actions:
      fix && arReplacement !== undefined
        ? [
            {
              name: localizeQuickFixLabel(fix.label),
              apply(v, f, t2) {
                v.dispatch({ changes: { from: f, to: t2, insert: arReplacement } });
              },
            },
          ]
        : undefined,
  };
}

/** Extracts variable & function names the player themselves defined in the current document (English or Arabic). */
function extractUserSymbols(doc: string, codeLanguage: CodeLanguage): { vars: string[]; funcs: string[] } {
  const vars = new Set<string>();
  const funcs = new Set<string>();
  const identPat = '[A-Za-z_\\u0621-\\u064A][A-Za-z0-9_\\u0621-\\u064A\\p{Mn}]*';
  for (const line of doc.split('\n')) {
    if (codeLanguage === 'ar') {
      const setAr = new RegExp(`^\\s*خلّ?ي\\s+(${identPat})\\s+(?:يبق[ىي]|تبق[ىي]|يساو[ىي]|تساو[ىي]|=)`, 'u').exec(line);
      if (setAr) vars.add(setAr[1]);
      const forAr = new RegExp(`^\\s*لكل\\s+(${identPat})\\s+في\\b`, 'u').exec(line);
      if (forAr) vars.add(forAr[1]);
      const fnAr = new RegExp(`^\\s*دال[ةه]\\s+(${identPat})\\s*\\(([^)]*)\\)`, 'u').exec(line);
      if (fnAr) {
        funcs.add(`${fnAr[1]}(${fnAr[2].trim()})`);
        for (const p of fnAr[2].split(/[,،]/)) {
          const pn = p.trim();
          if (pn) vars.add(pn);
        }
      }
    }
    const setM = new RegExp(`^\\s*set\\s+(${identPat})\\s+to\\b`, 'iu').exec(line);
    if (setM) vars.add(setM[1]);
    const forM = new RegExp(`^\\s*for\\s+each\\s+(${identPat})\\s+in\\b`, 'iu').exec(line);
    if (forM) vars.add(forM[1]);
    const fnM = new RegExp(`^\\s*function\\s+(${identPat})\\s*\\(([^)]*)\\)`, 'iu').exec(line);
    if (fnM) {
      funcs.add(`${fnM[1]}(${fnM[2].trim()})`);
      for (const p of fnM[2].split(',')) {
        const pn = p.trim();
        if (pn) vars.add(pn);
      }
    }
  }
  return { vars: [...vars], funcs: [...funcs] };
}

export function createRebootEditor(parent: HTMLElement, opts: EditorOptions): EditorView {
  const codeLang: CodeLanguage = opts.codeLanguage ?? 'en';
  const isAr = codeLang === 'ar';
  const initialDoc = isAr ? toArabic(opts.doc) : opts.doc;
  const meta: EditorMeta = {
    codeLanguage: codeLang,
    lastEnglish: opts.doc,
    lastMapping: isAr ? toEnglishWithMap(initialDoc, opts.doc) : null,
  };

  const complete = (ctx: CompletionContext): CompletionResult | null => {
    const word = ctx.matchBefore(
      isAr ? /[A-Za-z\u0621-\u064A][A-Za-z0-9 _\-\u0621-\u064A\p{Mn}]*/u : /[A-Za-z][A-Za-z0-9 _-]*/,
    );
    if (!word || (word.from === word.to && !ctx.explicit)) return null;
    const lineObj = ctx.state.doc.lineAt(ctx.pos);
    const trimmedBefore = lineObj.text.slice(0, ctx.pos - lineObj.from).trimStart();
    const c = opts.completions();
    const user = extractUserSymbols(ctx.state.doc.toString(), codeLang);

    const fmtPlace = (p: string) => (isAr ? translatePlaceToArabic(p) : p);
    const fmtCode = (s: string) => (isAr ? translateInlineCodeToArabic(s) : s);
    const validPlace = isAr ? /^[A-Za-z0-9 _\-\u0621-\u064A\p{Mn}]*$/u : /^[a-z0-9 _-]*$/i;

    // 1. After "go to " / "route output to " / "روح " / "ودّي الإنتاج إلى ": ONLY places and user's own variables.
    const afterPlaceVerb = isAr
      ? /^(?:روح(?:\s+إلى|\s+لـ?)?|ودّ?ي\s+الإنتاج(?:\s+إلى|\s+لـ?)?|go to|route output to)\s+/i.exec(trimmedBefore)
      : /^(go to|move to|drive to|route output to)\s+/i.exec(trimmedBefore);
    if (afterPlaceVerb) {
      const from = ctx.pos - (trimmedBefore.length - afterPlaceVerb[0].length);
      return {
        from,
        options: [
          ...c.places.map((p) => ({
            label: fmtPlace(p),
            type: 'text',
            detail: tr('editor.comp.place', undefined, 'place'),
            boost: 2,
          })),
          ...user.vars.map((v) => ({
            label: v,
            type: 'variable',
            detail: tr('editor.comp.yourVariable', undefined, 'your variable'),
            boost: 1,
          })),
        ],
        validFor: validPlace,
      };
    }

    // 2. After "pick up " / "شيل ": ONLY unlocked resources.
    const afterPick = isAr
      ? /^(?:شيل|خد|حمّ?ل|اجمع|pick up)\s+/i.exec(trimmedBefore)
      : /^pick up\s+/i.exec(trimmedBefore);
    if (afterPick) {
      const from = ctx.pos - (trimmedBefore.length - afterPick[0].length);
      const resources = c.resources ?? ['materials'];
      return {
        from,
        options: resources.map((r) => ({
          label: isAr ? translateInlineCodeToArabic(`pick up ${r}`).replace(/^شيل\s+/, '') : r,
          type: 'constant',
          detail: tr('editor.comp.resource', undefined, 'resource'),
        })),
        validFor: validPlace,
      };
    }

    // 3. After "if " / "لو " / "طول ما ": ONLY condition templates.
    const afterIf = isAr
      ? /^(?:لو|إذا|طول\s+ما|غير\s+كده\s+لو|if)\s+/i.exec(trimmedBefore)
      : /^if\s+/i.exec(trimmedBefore);
    if (afterIf && c.conditions && c.conditions.length > 0) {
      const from = ctx.pos - (trimmedBefore.length - afterIf[0].length);
      return {
        from,
        options: c.conditions.map((cond) => ({
          label: fmtCode(cond),
          type: 'keyword',
          detail: tr('editor.comp.condition', undefined, 'condition'),
        })),
        validFor: isAr ? /^[A-Za-z0-9 ><=!:_\-\u0621-\u064A\p{Mn}]*$/u : /^[a-z0-9 ><=!:_-]*$/i,
      };
    }

    // 4. Inside quotes "...": ONLY places.
    const quoteBefore = /["«]([^"«]*)$/.exec(trimmedBefore);
    if (quoteBefore) {
      const from = ctx.pos - quoteBefore[1].length;
      return {
        from,
        options: c.places.map((p) => ({
          label: fmtPlace(p),
          type: 'text',
          detail: tr('editor.comp.place', undefined, 'place'),
        })),
        validFor: validPlace,
      };
    }

    // 5. Start of line: ONLY unlocked commands, unlocked keywords, and user's own functions.
    const options = [
      ...c.commands.map((cmd) => ({
        label: fmtCode(cmd),
        type: 'function',
        detail: tr('editor.comp.command', undefined, 'command'),
        boost: 3,
      })),
      ...c.keywords.map((k) => ({
        label: fmtCode(k),
        type: 'keyword',
        detail: tr('editor.comp.keyword', undefined, 'keyword'),
        boost: 2,
      })),
      ...user.funcs.map((fn) => ({
        label: fn,
        type: 'function',
        detail: tr('editor.comp.yourFunction', undefined, 'your function'),
        boost: 4,
      })),
    ];
    const tailRe = isAr ? /[A-Za-z0-9_\-\u0621-\u064A\p{Mn}]*$/u : /[A-Za-z0-9_-]*$/;
    const from = ctx.pos - (tailRe.exec(trimmedBefore)?.[0].length ?? 0);
    return { from, options, validFor: tailRe };
  };

  const extensions: Extension[] = [
    lineNumbers(),
    EditorView.lineWrapping,
    execGutter,
    lintGutter(),
    history(),
    indentUnit.of('    '),
    EditorState.tabSize.of(4),
    isAr ? rebootArabicLanguage : rebootLanguage,
    syntaxHighlighting(rebootHighlight),
    execField,
    assistantHighlightField,
    indentAfterColon,
    keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
    autocompletion({ override: [complete], icons: false }),
    linter(
      (view) => {
        const rawDoc = view.state.doc.toString();
        let enDoc = rawDoc;
        if (meta.codeLanguage === 'ar') {
          const res = toEnglishWithMap(rawDoc, meta.lastEnglish);
          meta.lastMapping = res;
          enDoc = res.text;
        }
        return opts.analyze(enDoc).map((d) => toCm(view, d, meta));
      },
      { delay: 350 },
    ),
    EditorView.updateListener.of((u) => {
      if (!u.docChanged) return;
      const rawDoc = u.state.doc.toString();
      if (meta.codeLanguage === 'ar') {
        const res = toEnglishWithMap(rawDoc, meta.lastEnglish);
        meta.lastMapping = res;
        meta.lastEnglish = res.text;
        opts.onChange(res.text);
      } else {
        meta.lastEnglish = rawDoc;
        opts.onChange(rawDoc);
      }
    }),
    EditorState.readOnly.of(opts.readOnly),
    EditorView.editable.of(!opts.readOnly),
    EditorView.contentAttributes.of({
      'aria-label': tr('editor.ariaLabel', undefined, 'Program editor'),
      spellcheck: 'false',
    }),
  ];

  if (isAr) {
    extensions.push(EditorView.editorAttributes.of({ dir: 'rtl' }), arabicBidiIsolates);
  } else {
    extensions.push(EditorView.editorAttributes.of({ dir: 'ltr' }), englishBidiIsolates);
  }

  const view = new EditorView({ state: EditorState.create({ doc: initialDoc, extensions }), parent });
  editorMeta.set(view, meta);
  return view;
}

/** Syncs an external English source update into the CodeMirror view without losing Arabic translation. */
export function syncEditorDoc(view: EditorView, englishSource: string): void {
  const meta = editorMeta.get(view);
  if (!meta) {
    if (view.state.doc.toString() !== englishSource) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: englishSource } });
    }
    return;
  }
  if (meta.lastEnglish === englishSource) return;
  meta.lastEnglish = englishSource;
  const display = meta.codeLanguage === 'ar' ? toArabic(englishSource) : englishSource;
  if (meta.codeLanguage === 'ar') {
    meta.lastMapping = toEnglishWithMap(display, englishSource);
  }
  if (view.state.doc.toString() !== display) {
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: display } });
  }
}

/** Inserts an English snippet or place name at the editor cursor, translating to Arabic when needed. */
export function insertEditorSnippet(view: EditorView, englishSnippet: string): void {
  const meta = editorMeta.get(view);
  let text = englishSnippet;
  if (meta?.codeLanguage === 'ar') {
    // Check if it's a bare place name first, otherwise translate as REBOOT Script code.
    const trimmed = englishSnippet.trim();
    const asPlace = translatePlaceToArabic(trimmed);
    if (asPlace !== trimmed) {
      text = englishSnippet.replace(trimmed, asPlace);
    } else {
      text = toArabic(englishSnippet);
    }
  }
  const sel = view.state.selection.main;
  view.dispatch({
    changes: { from: sel.from, to: sel.to, insert: text },
    selection: { anchor: sel.from + text.length },
  });
  view.focus();
}

/** Applies a diagnostic quick fix (computed on English source) to the right columns in English or Arabic. */
export function applyEditorQuickFix(view: EditorView, d: Diagnostic): void {
  if (!d.fix) return;
  const meta = editorMeta.get(view);
  const lineIdx = Math.max(1, Math.min(d.line, view.state.doc.lines));
  const lineObj = view.state.doc.line(lineIdx);
  let colFrom = d.from;
  let colTo = d.to;
  let replacement = d.fix.replacement;

  if (meta?.codeLanguage === 'ar') {
    const res = meta.lastMapping ?? toEnglishWithMap(view.state.doc.toString(), meta.lastEnglish);
    const lm = res.lines[lineIdx - 1];
    if (lm) {
      const mapped = mapEnRangeToAr(lm, d.from, d.to);
      colFrom = mapped.from;
      colTo = mapped.to;
    }
    replacement = localizeQuickFixReplacement(d.fix.replacement, lineObj.text.slice(colFrom, colTo));
  }

  const from = lineObj.from + Math.min(colFrom, lineObj.length);
  const to = lineObj.from + Math.min(colTo, lineObj.length);
  view.dispatch({
    changes: { from, to, insert: replacement },
    selection: { anchor: from + replacement.length },
  });
  view.focus();
}

/** Returns the current English source for the editor (translating back if in Arabic code mode). */
export function getEditorEnglishDoc(view: EditorView): string {
  const meta = editorMeta.get(view);
  const raw = view.state.doc.toString();
  if (meta?.codeLanguage === 'ar') {
    const res = toEnglishWithMap(raw, meta.lastEnglish);
    meta.lastMapping = res;
    meta.lastEnglish = res.text;
    return res.text;
  }
  return raw;
}

/** Appends a line of English REBOOT Script at the end of the editor, translating to Arabic when needed. */
export function appendEditorLine(view: EditorView, englishLine: string): void {
  const meta = editorMeta.get(view);
  const translated = meta?.codeLanguage === 'ar' ? toArabic(englishLine) : englishLine;
  const text = view.state.doc.toString();
  const insert = (text.length > 0 && !text.endsWith('\n') ? '\n' : '') + translated + '\n';
  view.dispatch({
    changes: { from: text.length, insert },
    selection: { anchor: text.length + insert.length },
  });
  view.focus();
}

/** Paints or clears the assistant line decoration and drops it after ASSISTANT_HIGHLIGHT_MS. */
export function syncAssistantLineHighlight(
  view: EditorView,
  line: number | null,
  ts: number | null,
): () => void {
  const age = ts === null ? ASSISTANT_HIGHLIGHT_MS : performance.now() - ts;
  const live = line !== null && ts !== null && age >= 0 && age < ASSISTANT_HIGHLIGHT_MS;
  if (!live || line === null || line < 1 || line > view.state.doc.lines) {
    view.dispatch({ effects: setAssistantHighlight.of(null) });
    return () => {};
  }
  const pos = view.state.doc.line(line).from;
  view.dispatch({
    effects: [setAssistantHighlight.of(line), EditorView.scrollIntoView(pos, { y: 'center' })],
  });
  const timer = window.setTimeout(() => {
    if (view.dom.isConnected) view.dispatch({ effects: setAssistantHighlight.of(null) });
  }, ASSISTANT_HIGHLIGHT_MS - age);
  return () => window.clearTimeout(timer);
}
