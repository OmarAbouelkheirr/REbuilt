import { autocompletion, type CompletionContext, type CompletionResult } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { HighlightStyle, indentUnit, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { linter, lintGutter, type Diagnostic as CmDiagnostic } from '@codemirror/lint';
import { EditorState, StateEffect, StateField, type Extension } from '@codemirror/state';
import {
  Decoration,
  EditorView,
  GutterMarker,
  gutter,
  keymap,
  lineNumbers,
  type DecorationSet,
} from '@codemirror/view';
import { tags as t } from '@lezer/highlight';
import { UI_THEME } from '../../../style/uiTheme';
import type { Diagnostic } from '../../../script';
import { t as tr } from '../../i18n';
import { localizeQuickFixLabel, localizeScriptError } from './scriptErrorI18n';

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
    if (stream.match(/^[A-Za-z_][A-Za-z0-9_'-]*/)) {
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
  onChange: (doc: string) => void;
  analyze: (doc: string) => Diagnostic[];
  completions: () => EditorCompletions;
}

function toCm(view: EditorView, d: Diagnostic): CmDiagnostic {
  const line = view.state.doc.line(Math.min(Math.max(1, d.line), view.state.doc.lines));
  const from = Math.min(line.to, line.from + d.from);
  const to = Math.min(line.to, Math.max(from + 1, line.from + d.to));
  const fix = d.fix;
  return {
    from,
    to: Math.max(from, to),
    severity: d.severity,
    message: localizeScriptError(d.message),
    actions: fix
      ? [
          {
            name: localizeQuickFixLabel(fix.label),
            apply(v, f, t2) {
              v.dispatch({ changes: { from: f, to: t2, insert: fix.replacement } });
            },
          },
        ]
      : undefined,
  };
}

/** Extracts variable & function names the player themselves defined in the current document. */
function extractUserSymbols(doc: string): { vars: string[]; funcs: string[] } {
  const vars = new Set<string>();
  const funcs = new Set<string>();
  for (const line of doc.split('\n')) {
    const setM = /^\s*set\s+([A-Za-z_][A-Za-z0-9_]*)\s+to\b/i.exec(line);
    if (setM) vars.add(setM[1]);
    const forM = /^\s*for\s+each\s+([A-Za-z_][A-Za-z0-9_]*)\s+in\b/i.exec(line);
    if (forM) vars.add(forM[1]);
    const fnM = /^\s*function\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/i.exec(line);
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
  const complete = (ctx: CompletionContext): CompletionResult | null => {
    const word = ctx.matchBefore(/[A-Za-z][A-Za-z0-9 _-]*/);
    if (!word || (word.from === word.to && !ctx.explicit)) return null;
    const lineObj = ctx.state.doc.lineAt(ctx.pos);
    const trimmedBefore = lineObj.text.slice(0, ctx.pos - lineObj.from).trimStart();
    const c = opts.completions();
    const user = extractUserSymbols(ctx.state.doc.toString());

    // 1. After "go to " or "route output to ": ONLY places and user's own variables.
    const afterPlaceVerb = /^(go to|move to|drive to|route output to)\s+/i.exec(trimmedBefore);
    if (afterPlaceVerb) {
      const from = ctx.pos - (trimmedBefore.length - afterPlaceVerb[0].length);
      return {
        from,
        options: [
          ...c.places.map((p) => ({ label: p, type: 'text', detail: tr('editor.comp.place', undefined, 'place'), boost: 2 })),
          ...user.vars.map((v) => ({
            label: v,
            type: 'variable',
            detail: tr('editor.comp.yourVariable', undefined, 'your variable'),
            boost: 1,
          })),
        ],
        validFor: /^[a-z0-9 _-]*$/i,
      };
    }

    // 2. After "pick up ": ONLY unlocked resources.
    const afterPick = /^pick up\s+/i.exec(trimmedBefore);
    if (afterPick) {
      const from = ctx.pos - (trimmedBefore.length - afterPick[0].length);
      const resources = c.resources ?? ['materials'];
      return {
        from,
        options: resources.map((r) => ({
          label: r,
          type: 'constant',
          detail: tr('editor.comp.resource', undefined, 'resource'),
        })),
        validFor: /^[a-z ]*$/i,
      };
    }

    // 3. After "if ": ONLY condition templates.
    const afterIf = /^if\s+/i.exec(trimmedBefore);
    if (afterIf && c.conditions && c.conditions.length > 0) {
      const from = ctx.pos - (trimmedBefore.length - afterIf[0].length);
      return {
        from,
        options: c.conditions.map((cond) => ({
          label: cond,
          type: 'keyword',
          detail: tr('editor.comp.condition', undefined, 'condition'),
        })),
        validFor: /^[a-z0-9 ><=!:_-]*$/i,
      };
    }

    // 4. Inside quotes "...": ONLY places (e.g. haul("scrap pile", "warehouse")).
    const quoteBefore = /"([^"]*)$/.exec(trimmedBefore);
    if (quoteBefore) {
      const from = ctx.pos - quoteBefore[1].length;
      return {
        from,
        options: c.places.map((p) => ({
          label: p,
          type: 'text',
          detail: tr('editor.comp.place', undefined, 'place'),
        })),
        validFor: /^[a-z0-9 _-]*$/i,
      };
    }

    // 5. Start of line: ONLY unlocked commands, unlocked keywords, and user's own functions!
    // Never dump 15+ place names as "variables" at the start of a line.
    const options = [
      ...c.commands.map((cmd) => ({
        label: cmd,
        type: 'function',
        detail: tr('editor.comp.command', undefined, 'command'),
        boost: 3,
      })),
      ...c.keywords.map((k) => ({
        label: k,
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
    const from = ctx.pos - (/[A-Za-z0-9_-]*$/.exec(trimmedBefore)?.[0].length ?? 0);
    return { from, options, validFor: /^[A-Za-z0-9_-]*$/ };
  };

  const extensions: Extension[] = [
    lineNumbers(),
    EditorView.lineWrapping,
    execGutter,
    lintGutter(),
    history(),
    indentUnit.of('    '),
    EditorState.tabSize.of(4),
    rebootLanguage,
    syntaxHighlighting(rebootHighlight),
    execField,
    assistantHighlightField,
    indentAfterColon,
    keymap.of([indentWithTab, ...defaultKeymap, ...historyKeymap]),
    autocompletion({ override: [complete], icons: false }),
    linter((view) => opts.analyze(view.state.doc.toString()).map((d) => toCm(view, d)), { delay: 350 }),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) opts.onChange(u.state.doc.toString());
    }),
    EditorState.readOnly.of(opts.readOnly),
    EditorView.editable.of(!opts.readOnly),
    EditorView.contentAttributes.of({
      'aria-label': tr('editor.ariaLabel', undefined, 'Program editor'),
      spellcheck: 'false',
    }),
  ];
  return new EditorView({ state: EditorState.create({ doc: opts.doc, extensions }), parent });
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
