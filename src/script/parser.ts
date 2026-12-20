import type {
  BinaryOp,
  CommandName,
  CommandStmt,
  ConceptId,
  Diagnostic,
  Expr,
  FuncDefStmt,
  Program,
  ResourceKind,
  Stmt,
} from './ast';
import { lexSource, type SourceLine, type Token } from './lexer';

/** Verb phrases per command, longest first when matching. Synonyms are forgiving by design (§6.1). */
export const COMMAND_PHRASES: Record<CommandName, string[]> = {
  goTo: ['go back to', 'go to', 'move to', 'drive to', 'travel to', 'head to', 'return to', 'walk to'],
  pickUp: ['pick up', 'load', 'take', 'collect', 'grab', 'get'],
  drop: ['drop off', 'put down', 'drop', 'unload', 'deliver'],
  wait: ['wait for', 'wait', 'sleep'],
  say: ['say', 'print', 'show'],
  craft: ['craft', 'produce', 'grow', 'pump', 'make'],
  route: ['route output to', 'send output to', 'output to', 'route to'],
  send: ['send message', 'broadcast', 'send'],
  turnOn: ['turn on', 'switch on'],
  turnOff: ['turn off', 'switch off'],
  explore: ['explore next', 'explore'],
};

/** Canonical form shown in docs, autocomplete and quick fixes. */
export const COMMAND_CANONICAL: Record<CommandName, string> = {
  goTo: 'go to',
  pickUp: 'pick up',
  drop: 'drop all',
  wait: 'wait',
  say: 'say',
  craft: 'craft',
  route: 'route output to',
  send: 'send',
  turnOn: 'turn on',
  turnOff: 'turn off',
  explore: 'explore next',
};

/** Orders people take (Chapter 11 delegation): "nadia.explore(...)", "nadia.bring(...)", "nadia.found". */
export const PERSON_ORDERS = ['nadia.explore', 'nadia.bring', 'nadia.found'];

/** Adds a diagnostic when a "person.order" name is not one the game knows. */
function checkOrder(name: string, from: number, to: number, ctx: Ctx, line: number): void {
  ctx.orders.push({ name, line, from, to });
  if (PERSON_ORDERS.includes(name)) return;
  const [who, what] = name.split('.');
  if (who !== 'nadia') {
    const near = closestMatch(who, ['nadia']);
    const fixed = `nadia.${what ?? 'explore'}`;
    ctx.diags.push({
      severity: 'error',
      line,
      from,
      to,
      message: near
        ? `There's nobody called "${who}". Did you mean "nadia"?`
        : `Only Nadia takes orders. Write "${fixed}".`,
      fix: { label: `Change to "${fixed}"`, replacement: fixed },
    });
    return;
  }
  const guess = closestMatch(what ?? '', PERSON_ORDERS.map((o) => o.split('.')[1]));
  ctx.diags.push({
    severity: 'error',
    line,
    from,
    to,
    message: guess
      ? `Nadia doesn't know "${what}". Did you mean "nadia.${guess}"?`
      : 'Nadia knows: nadia.explore("place"), nadia.bring("scrap") and nadia.found.',
    fix: guess ? { label: `Change to "nadia.${guess}"`, replacement: `nadia.${guess}` } : undefined,
  });
}

const BLOCK_KEYWORDS = ['repeat', 'while', 'if', 'else', 'set', 'stop', 'when', 'function', 'return', 'for', 'try'];
const EXPR_KEYWORDS = new Set(['and', 'or', 'not', 'is', 'in', 'times', 'to', 'than', 'of']);
const ARTICLES = new Set(['the', 'a', 'an']);

const COMMON_TYPOS: Record<string, string> = {
  pickup: 'pick up',
  goto: 'go to',
  dropall: 'drop all',
  moveto: 'move to',
  repeate: 'repeat',
  untill: 'while',
  until: 'while',
  loop: 'repeat',
  elif: 'else if',
  elseif: 'else if',
};

const RESOURCE_WORDS: Record<string, ResourceKind> = {
  material: 'materials',
  materials: 'materials',
  scrap: 'materials',
  metal: 'materials',
  part: 'materials',
  parts: 'materials',
  supply: 'supplies',
  supplies: 'supplies',
  food: 'supplies',
  water: 'supplies',
  crate: 'supplies',
  crates: 'supplies',
  kit: 'repairKits',
  kits: 'repairKits',
  repairkit: 'repairKits',
  repairkits: 'repairKits',
};

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

export function closestMatch(word: string, options: string[], maxDistance = 2): string | null {
  let best: string | null = null;
  let bestD = Infinity;
  for (const o of options) {
    const d = levenshtein(word, o);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return bestD <= Math.min(maxDistance, Math.max(1, Math.floor(word.length / 3))) ? best : null;
}

/** Normalises a resource phrase ("the repair kits", "materials") to a resource kind. */
export function parseResourceWords(words: string[]): ResourceKind | null {
  const w = words.filter((x) => !ARTICLES.has(x));
  if (w.length === 0) return null;
  if (w.length === 2 && w[0] === 'repair' && (w[1] === 'kit' || w[1] === 'kits')) return 'repairKits';
  if (w.length === 1) return RESOURCE_WORDS[w[0]] ?? null;
  return null;
}

export function normalizePlaceName(words: string[]): string {
  return words
    .filter((w) => !ARTICLES.has(w))
    .join(' ')
    .trim();
}

export interface ParseResult {
  program: Program;
  diagnostics: Diagnostic[];
}

interface Ctx {
  diags: Diagnostic[];
  concepts: Set<ConceptId>;
  variables: Set<string>;
  functions: Map<string, FuncDefStmt>;
  places: Program['places'];
  orders: Program['orders'];
}

class TokenCursor {
  pos = 0;
  constructor(
    readonly tokens: Token[],
    readonly line: SourceLine,
  ) {}
  peek(offset = 0): Token | undefined {
    return this.tokens[this.pos + offset];
  }
  next(): Token | undefined {
    const t = this.tokens[this.pos];
    this.pos += 1;
    return t;
  }
  atEnd(): boolean {
    return this.pos >= this.tokens.length;
  }
  isWord(value: string, offset = 0): boolean {
    const t = this.peek(offset);
    return t?.type === 'word' && t.value === value;
  }
  endCol(): number {
    const last = this.tokens[this.tokens.length - 1];
    return last ? last.to : this.line.raw.length;
  }
}

class ExprError extends Error {
  constructor(
    message: string,
    readonly from: number,
    readonly to: number,
  ) {
    super(message);
  }
}

/** Parses an expression from the cursor until `stopWords` or the end of the token list. */
function parseExpr(cur: TokenCursor, ctx: Ctx, stopWords: Set<string> = new Set()): Expr {
  const parseOr = (): Expr => {
    let left = parseAnd();
    while (cur.isWord('or')) {
      cur.next();
      left = { kind: 'bin', op: 'or', left, right: parseAnd() };
    }
    return left;
  };
  const parseAnd = (): Expr => {
    let left = parseNot();
    while (cur.isWord('and')) {
      cur.next();
      left = { kind: 'bin', op: 'and', left, right: parseNot() };
    }
    return left;
  };
  const parseNot = (): Expr => {
    if (cur.isWord('not')) {
      cur.next();
      return { kind: 'not', operand: parseNot() };
    }
    return parseComparison();
  };
  const parseComparison = (): Expr => {
    const startTok = cur.peek();
    const left = parseAdditive();
    const t = cur.peek();
    if (t?.type === 'word' && t.value === 'is') {
      cur.next();
      let negate = false;
      if (cur.isWord('not')) {
        cur.next();
        negate = true;
      }
      const stateTok = cur.peek();
      if (stateTok?.type === 'word' && (stateTok.value === 'full' || stateTok.value === 'empty')) {
        cur.next();
        const state = stateTok.value as 'full' | 'empty';
        let target: Expr;
        if (left.kind === 'cargo') {
          target = { kind: 'placeState', place: '__cargo__', state };
        } else if (left.kind === 'var' && !ctx.variables.has(left.name)) {
          target = { kind: 'placeState', place: left.name, state };
          const loc = left as Expr & { __from?: number; __to?: number };
          ctx.places.push({ name: left.name, line: cur.line.line, from: loc.__from ?? 0, to: loc.__to ?? 0 });
        } else if (left.kind === 'stock' && !left.place) {
          throw new ExprError(
            `"${left.resource}" is a resource. Ask about a place instead, like "storage is full".`,
            startTok?.from ?? 0,
            stateTok.to,
          );
        } else if (left.kind === 'var') {
          target = { kind: 'placeState', place: left.name, state };
        } else {
          throw new ExprError(
            'Only a place or the cargo can be full or empty.',
            startTok?.from ?? 0,
            stateTok.to,
          );
        }
        return negate ? { kind: 'not', operand: target } : target;
      }
      // "x is 3" / "x is greater than 3" / "x is less than 3"
      let op: BinaryOp = negate ? '!=' : '=';
      if (cur.isWord('greater') || cur.isWord('more') || cur.isWord('bigger')) {
        cur.next();
        if (cur.isWord('than')) cur.next();
        op = negate ? '<=' : '>';
      } else if (cur.isWord('less') || cur.isWord('fewer') || cur.isWord('smaller')) {
        cur.next();
        if (cur.isWord('than')) cur.next();
        op = negate ? '>=' : '<';
      }
      return finishVarRefs({ kind: 'bin', op, left, right: parseAdditive() });
    }
    if (t?.type === 'op' && ['>', '<', '>=', '<=', '=', '!='].includes(t.value)) {
      cur.next();
      return finishVarRefs({ kind: 'bin', op: t.value as BinaryOp, left, right: parseAdditive() });
    }
    return finishVarRefs(left);
  };
  const parseAdditive = (): Expr => {
    let left = parseMul();
    for (;;) {
      const t = cur.peek();
      if (t?.type === 'op' && (t.value === '+' || t.value === '-')) {
        cur.next();
        left = { kind: 'bin', op: t.value as BinaryOp, left, right: parseMul() };
      } else return left;
    }
  };
  const parseMul = (): Expr => {
    let left = parseUnary();
    for (;;) {
      const t = cur.peek();
      if (t?.type === 'op' && (t.value === '*' || t.value === '/')) {
        cur.next();
        left = { kind: 'bin', op: t.value as BinaryOp, left, right: parseUnary() };
      } else return left;
    }
  };
  const parseUnary = (): Expr => {
    const t = cur.peek();
    if (t?.type === 'op' && t.value === '-') {
      cur.next();
      return { kind: 'neg', operand: parseUnary() };
    }
    return parsePrimary();
  };
  const parsePrimary = (): Expr => {
    const t = cur.peek();
    if (!t) {
      throw new ExprError('A value is missing here.', cur.endCol(), cur.endCol() + 1);
    }
    if (t.type === 'num') {
      cur.next();
      const value = Number(t.text);
      if (Number.isNaN(value)) throw new ExprError(`"${t.text}" isn't a number.`, t.from, t.to);
      return { kind: 'num', value };
    }
    if (t.type === 'str') {
      cur.next();
      return { kind: 'str', value: t.value };
    }
    if (t.type === 'lparen') {
      cur.next();
      const inner = parseOr();
      const close = cur.next();
      if (close?.type !== 'rparen') throw new ExprError('A closing ")" is missing.', t.from, cur.endCol());
      return inner;
    }
    if (t.type === 'lbracket') {
      cur.next();
      const items: Expr[] = [];
      if (cur.peek()?.type !== 'rbracket') {
        for (;;) {
          items.push(parseOr());
          if (cur.peek()?.type === 'comma') {
            cur.next();
            continue;
          }
          break;
        }
      }
      const close = cur.next();
      if (close?.type !== 'rbracket') throw new ExprError('A closing "]" is missing for this list.', t.from, cur.endCol());
      ctx.concepts.add('lists');
      return { kind: 'list', items };
    }
    if (t.type === 'word') {
      if (t.value === 'is') {
        throw new ExprError(
          'What are you checking before "is"? Name a place or "cargo" first — for example: "if hub is not full:" or "if cargo is empty:".',
          t.from,
          t.to,
        );
      }
      if (t.value === 'true' || t.value === 'false') {
        cur.next();
        return { kind: 'bool', value: t.value === 'true' };
      }
      // Function call expression: name(arg1, arg2)
      if (cur.peek(1)?.type === 'lparen') {
        cur.next(); // name
        cur.next(); // (
        const args: Expr[] = [];
        if (cur.peek()?.type !== 'rparen') {
          for (;;) {
            args.push(parseOr());
            if (cur.peek()?.type === 'comma') {
              cur.next();
              continue;
            }
            break;
          }
        }
        const close = cur.next();
        if (close?.type !== 'rparen') {
          throw new ExprError(`Missing ")" after "${t.text}(..."`, t.from, cur.endCol());
        }
        if (t.value.includes('.')) checkOrder(t.value, t.from, t.to, ctx, cur.line.line);
        else ctx.concepts.add('functions');
        return { kind: 'call', name: t.value, args };
      }
      const words: Token[] = [];
      while (
        cur.peek()?.type === 'word' &&
        !EXPR_KEYWORDS.has(cur.peek()!.value) &&
        !stopWords.has(cur.peek()!.value)
      ) {
        words.push(cur.next()!);
      }
      if (words.length === 0) {
        throw new ExprError(`"${t.text}" can't start a value here.`, t.from, t.to);
      }
      const phrase = words.map((w) => w.value).filter((w) => !ARTICLES.has(w));
      const from = words[0].from;
      const to = words[words.length - 1].to;
      if (phrase.length === 1 && phrase[0].includes('.')) {
        checkOrder(phrase[0], from, to, ctx, cur.line.line);
        return { kind: 'call', name: phrase[0], args: [] };
      }
      if (phrase.length === 1 && (phrase[0] === 'cargo' || phrase[0] === 'load')) return { kind: 'cargo' };
      if (phrase.length === 2 && phrase[0] === 'my' && phrase[1] === 'cargo') return { kind: 'cargo' };
      if (
        (phrase.length === 1 && phrase[0] === 'battery_percent') ||
        (phrase.length === 2 && phrase[0] === 'battery' && phrase[1] === 'percent')
      ) {
        return { kind: 'batteryPercent' };
      }
      if (
        (phrase.length === 1 && phrase[0] === 'is_night') ||
        (phrase.length === 2 && phrase[0] === 'is' && phrase[1] === 'night')
      ) {
        return { kind: 'isNight' };
      }
      if (
        (phrase.length === 1 && phrase[0] === 'is_day') ||
        (phrase.length === 2 && phrase[0] === 'is' && phrase[1] === 'day')
      ) {
        return { kind: 'isDay' };
      }
      const resource = parseResourceWords(phrase);
      if (resource && cur.isWord('in')) {
        cur.next();
        const placeWords: Token[] = [];
        while (cur.peek()?.type === 'word' && !EXPR_KEYWORDS.has(cur.peek()!.value))
          placeWords.push(cur.next()!);
        if (placeWords.length === 0)
          throw new ExprError('Which place? For example "materials in storage".', from, to);
        const place = normalizePlaceName(placeWords.map((w) => w.value));
        ctx.places.push({
          name: place,
          line: cur.line.line,
          from: placeWords[0].from,
          to: placeWords[placeWords.length - 1].to,
        });
        return { kind: 'stock', resource, place };
      }
      if (resource) return { kind: 'stock', resource };
      // Variables are single words; anything else is a place name (validated when used as one).
      return { kind: 'var', name: phrase.join(' '), ...{ __from: from, __to: to } } as Expr;
    }
    throw new ExprError(`"${t.text}" can't start a value here.`, t.from, t.to);
  };
  /** Checks that bare names used as values are known variables. */
  const finishVarRefs = (e: Expr): Expr => {
    const visit = (x: Expr): void => {
      if (x.kind === 'var') {
        const loc = x as Expr & { __from?: number; __to?: number };
        if (!ctx.variables.has(x.name)) {
          const suggestion = closestMatch(x.name, [...ctx.variables]);
          throw new ExprError(
            suggestion
              ? `I don't know "${x.name}". Did you mean the variable "${suggestion}"?`
              : `I don't know "${x.name}". Create it first with "set ${x.name.split(' ')[0]} to 0", or check the spelling.`,
            loc.__from ?? 0,
            loc.__to ?? 0,
          );
        }
      } else if (x.kind === 'bin') {
        visit(x.left);
        visit(x.right);
      } else if (x.kind === 'not' || x.kind === 'neg') {
        visit(x.operand);
      }
    };
    visit(e);
    return e;
  };
  return parseOr();
}

function stripColon(tokens: Token[]): { tokens: Token[]; hadColon: boolean } {
  const last = tokens[tokens.length - 1];
  if (last?.type === 'colon') return { tokens: tokens.slice(0, -1), hadColon: true };
  return { tokens, hadColon: false };
}

function matchVerb(tokens: Token[]): { command: CommandName; consumed: number } | null {
  let best: { command: CommandName; consumed: number } | null = null;
  for (const [command, phrases] of Object.entries(COMMAND_PHRASES) as Array<[CommandName, string[]]>) {
    for (const phrase of phrases) {
      const parts = phrase.split(' ');
      if (parts.every((p, i) => tokens[i]?.type === 'word' && tokens[i].value === p)) {
        if (!best || parts.length > best.consumed) best = { command, consumed: parts.length };
      }
    }
  }
  return best;
}

function allVerbPhrases(): string[] {
  return Object.values(COMMAND_PHRASES).flat();
}

function parseCommand(line: SourceLine, tokens: Token[], ctx: Ctx): CommandStmt | null {
  const err = (from: number, to: number, message: string, fix?: Diagnostic['fix']) => {
    ctx.diags.push({ severity: 'error', line: line.line, from, to, message, fix });
    return null;
  };
  const verb = matchVerb(tokens);
  if (!verb) {
    const first = tokens[0];
    if (first.type !== 'word')
      return err(first.from, first.to, `A line should start with a command or a keyword.`);
    const two = tokens[1]?.type === 'word' ? `${first.value}${tokens[1].value}` : '';
    const typo = COMMON_TYPOS[first.value] ?? (two ? COMMON_TYPOS[two] : undefined);
    if (typo) {
      const end = COMMON_TYPOS[first.value] ? first.to : tokens[1].to;
      return err(
        first.from,
        end,
        `"${line.raw.slice(first.from, end)}" is not a command. Did you mean "${typo}"?`,
        {
          label: `Change to "${typo}"`,
          replacement: typo,
        },
      );
    }
    const candidates = [...allVerbPhrases(), ...BLOCK_KEYWORDS];
    const oneWord = closestMatch(
      first.value,
      candidates.map((c) => c.split(' ')[0]),
    );
    if (oneWord) {
      const full = candidates.find((c) => c.split(' ')[0] === oneWord) ?? oneWord;
      return err(first.from, first.to, `"${first.text}" is not a command. Did you mean "${full}"?`, {
        label: `Change to "${oneWord}"`,
        replacement: oneWord,
      });
    }
    return err(
      first.from,
      first.to,
      `"${first.text}" is not a command this machine knows. Check the Library for commands.`,
    );
  }
  ctx.concepts.add('sequence');
  const rest = tokens.slice(verb.consumed);
  const verbEnd = tokens[verb.consumed - 1].to;
  const restFrom = rest[0]?.from ?? verbEnd;
  const restTo = rest[rest.length - 1]?.to ?? verbEnd;
  const stmt: CommandStmt = { kind: 'command', line: line.line, command: verb.command };
  const exprFrom = (toks: Token[]): Expr | null => {
    const cur = new TokenCursor(toks, line);
    try {
      const e = parseExpr(cur, ctx);
      if (!cur.atEnd()) {
        const t = cur.peek()!;
        err(t.from, cur.endCol(), `I didn't understand "${line.raw.slice(t.from, cur.endCol())}".`);
        return null;
      }
      return e;
    } catch (e) {
      if (e instanceof ExprError) err(e.from, Math.max(e.to, e.from + 1), e.message);
      else throw e;
      return null;
    }
  };
  switch (verb.command) {
    case 'goTo': {
      if (rest.length === 1 && rest[0].type === 'str') {
        const place = rest[0].value.trim().toLowerCase();
        stmt.place = place;
        ctx.places.push({ name: place, line: line.line, from: rest[0].from, to: rest[0].to });
        return stmt;
      }
      if (rest.length === 1 && rest[0].type === 'word' && ctx.variables.has(rest[0].value)) {
        stmt.placeExpr = { kind: 'var', name: rest[0].value };
        return stmt;
      }
      const words = rest.filter((t) => t.type === 'word').map((t) => t.value);
      if (rest.length === 0 || words.length === 0) {
        return err(tokens[0].from, verbEnd, 'Go where? Add a place, for example "go to scrap pile".');
      }
      if (rest.some((t) => t.type !== 'word' && t.type !== 'num')) {
        return err(restFrom, restTo, 'A place name is made of words, like "scrap pile" or "warehouse 2".');
      }
      const place = normalizePlaceName(rest.map((t) => t.value));
      stmt.place = place;
      ctx.places.push({ name: place, line: line.line, from: restFrom, to: restTo });
      return stmt;
    }
    case 'craft': {
      if (rest.length > 0) {
        const res = parseResourceWords(rest.map((t) => t.value));
        if (res) stmt.resource = res;
      }
      return stmt;
    }
    case 'route': {
      if (rest.length === 1 && rest[0].type === 'str') {
        const place = rest[0].value.trim().toLowerCase();
        stmt.place = place;
        ctx.places.push({ name: place, line: line.line, from: rest[0].from, to: rest[0].to });
        return stmt;
      }
      if (rest.length === 1 && rest[0].type === 'word' && ctx.variables.has(rest[0].value)) {
        stmt.placeExpr = { kind: 'var', name: rest[0].value };
        return stmt;
      }
      const words = rest.filter((t) => t.type === 'word').map((t) => t.value);
      if (rest.length === 0 || words.length === 0) {
        return err(tokens[0].from, verbEnd, 'Route output where? Add a store, e.g. "route output to warehouse".');
      }
      const place = normalizePlaceName(rest.map((t) => t.value));
      stmt.place = place;
      ctx.places.push({ name: place, line: line.line, from: restFrom, to: restTo });
      return stmt;
    }
    case 'send': {
      ctx.concepts.add('messages');
      if (rest.length === 0) {
        return err(tokens[0].from, verbEnd, 'Send what? Add a message, e.g. send "need food".');
      }
      const value = exprFrom(rest);
      if (!value) return null;
      stmt.value = value;
      return stmt;
    }
    case 'pickUp':
    case 'drop': {
      let toks = rest;
      if (
        verb.command === 'drop' &&
        toks.length === 1 &&
        toks[0].type === 'word' &&
        toks[0].value === 'all'
      ) {
        return stmt;
      }
      if (toks[0]?.type === 'word' && toks[0].value === 'all') toks = toks.slice(1);
      if (toks.length === 0) return stmt;
      if (toks.some((t) => t.type === 'word' && (t.value === 'to' || t.value === 'at'))) {
        const idx = toks.findIndex((t) => t.type === 'word' && (t.value === 'to' || t.value === 'at'));
        const placeText = line.raw.slice(toks[idx + 1]?.from ?? toks[idx].to, restTo).trim() || 'hub';
        return err(
          toks[idx].from,
          restTo,
          verb.command === 'drop'
            ? `"drop" puts the cargo down where the machine is. Add "go to ${placeText}" on the line above first.`
            : `"pick up" takes from where the machine is. Add "go to ${placeText}" on the line above first.`,
        );
      }
      if (
        toks[0].type === 'num' ||
        (toks[0].type === 'word' && toks.length > 1 && !parseResourceWords(toks.map((t) => t.value)))
      ) {
        // amount then resource
        const amountToks: Token[] = [];
        while (toks.length > 0 && !parseResourceWords(toks.map((t) => t.value))) {
          amountToks.push(toks[0]);
          toks = toks.slice(1);
        }
        if (amountToks.length > 0) {
          const amount = exprFrom(amountToks);
          if (!amount) return null;
          stmt.amount = amount;
        }
      }
      if (toks.length > 0) {
        const res = parseResourceWords(toks.map((t) => t.value));
        if (!res) {
          const word = toks[toks.length - 1];
          const guess = closestMatch(word.value, Object.keys(RESOURCE_WORDS));
          return err(
            toks[0].from,
            word.to,
            guess
              ? `"${line.raw.slice(toks[0].from, word.to)}" isn't a resource. Did you mean "${RESOURCE_WORDS[guess]}"?`
              : `"${line.raw.slice(toks[0].from, word.to)}" isn't a resource. Use materials, supplies or repair kits.`,
            guess ? { label: `Change to "${guess}"`, replacement: guess } : undefined,
          );
        }
        stmt.resource = res;
      }
      return stmt;
    }
    case 'wait': {
      let toks = rest;
      const last = toks[toks.length - 1];
      if (last?.type === 'word' && ['second', 'seconds', 'sec', 'secs', 's'].includes(last.value)) {
        toks = toks.slice(0, -1);
      }
      if (toks.length === 0)
        return err(tokens[0].from, restTo, 'Wait how long? For example "wait 3 seconds".');
      const value = exprFrom(toks);
      if (!value) return null;
      stmt.value = value;
      return stmt;
    }
    case 'say': {
      if (rest.length === 0)
        return err(tokens[0].from, verbEnd, 'Say what? For example: say "Delivery done!"');
      const value = exprFrom(rest);
      if (!value) return null;
      stmt.value = value;
      return stmt;
    }
    case 'turnOn':
    case 'turnOff':
    case 'explore': {
      return stmt;
    }
  }
}

interface BlockLine {
  src: SourceLine;
  children: BlockLine[];
}

/** Groups non-empty lines into an indentation tree. */
function buildTree(lines: SourceLine[], ctx: Ctx): BlockLine[] {
  const root: BlockLine[] = [];
  const stack: Array<{ indent: number; children: BlockLine[]; opener: BlockLine | null }> = [
    { indent: -1, children: root, opener: null },
  ];
  for (const src of lines) {
    if (src.error) {
      ctx.diags.push({ severity: 'error', line: src.line, ...src.error });
    }
    if (src.tokens.length === 0) continue;
    while (stack.length > 1 && src.indent <= stack[stack.length - 1].indent) stack.pop();
    const parent = stack[stack.length - 1];
    const prevSibling = parent.children[parent.children.length - 1];
    const node: BlockLine = { src, children: [] };
    const opensBlock = src.tokens[src.tokens.length - 1]?.type === 'colon';
    if (parent.opener && parent.children.length === 0) {
      // first child sets the block's indent
    } else if (stack.length === 1 && src.indent > 0 && !prevSibling) {
      ctx.diags.push({
        severity: 'error',
        line: src.line,
        from: 0,
        to: src.indent,
        message: 'This line is indented, but nothing above it opens a block. Remove the spaces at the start.',
        fix: { label: 'Remove indent', replacement: '' },
      });
    }
    parent.children.push(node);
    if (opensBlock || isBlockHeaderWithoutColon(src)) {
      stack.push({ indent: src.indent, children: node.children, opener: node });
    }
    // Lines indented deeper than their siblings without an opener are reported by parseBlock.
  }
  return root;
}

function isBlockHeaderWithoutColon(src: SourceLine): boolean {
  const first = src.tokens[0];
  return first?.type === 'word' && ['repeat', 'while', 'if', 'else'].includes(first.value);
}

function parseBlock(nodes: BlockLine[], ctx: Ctx): Stmt[] {
  const out: Stmt[] = [];
  let baseIndent: number | null = null;
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const src = node.src;
    if (baseIndent === null) baseIndent = src.indent;
    else if (src.indent !== baseIndent) {
      ctx.diags.push({
        severity: 'error',
        line: src.line,
        from: 0,
        to: Math.max(1, src.indent),
        message:
          "This line's indent doesn't match the lines around it. Line up the start of each line in a block.",
      });
    }
    const first = src.tokens[0];
    if (first.type === 'word' && first.value === 'else') {
      ctx.diags.push({
        severity: 'error',
        line: src.line,
        from: first.from,
        to: first.to,
        message: '"else" must come right after an "if" block, at the same indent.',
      });
      continue;
    }
    const stmt = parseStatement(node, ctx);
    if (stmt?.kind === 'if') {
      // Attach following else / else if chains.
      let tail = stmt;
      while (i + 1 < nodes.length) {
        const nxt = nodes[i + 1];
        const t0 = nxt.src.tokens[0];
        if (!(t0.type === 'word' && t0.value === 'else' && nxt.src.indent === src.indent)) break;
        i += 1;
        const { tokens, hadColon } = stripColon(nxt.src.tokens);
        if (!hadColon) missingColon(nxt.src, ctx);
        if (tokens[1]?.type === 'word' && tokens[1].value === 'if') {
          const inner = parseIfHeader(nxt, tokens.slice(1), ctx);
          if (inner) {
            tail.otherwise = [inner];
            tail = inner;
          }
        } else {
          if (tokens.length > 1) {
            ctx.diags.push({
              severity: 'error',
              line: nxt.src.line,
              from: tokens[1].from,
              to: tokens[tokens.length - 1].to,
              message: 'Nothing goes after "else" except ":". For another check, write "else if ...:".',
            });
          }
          tail.otherwise = parseBody(nxt, ctx, 'else');
        }
      }
    }
    if (stmt?.kind === 'try') {
      const nxt = nodes[i + 1];
      if (
        nxt &&
        nxt.src.indent === src.indent &&
        nxt.src.tokens[0]?.type === 'word' &&
        nxt.src.tokens[0].value === 'on' &&
        nxt.src.tokens[1]?.type === 'word' &&
        nxt.src.tokens[1].value === 'error'
      ) {
        i += 1;
        const { hadColon } = stripColon(nxt.src.tokens);
        if (!hadColon) missingColon(nxt.src, ctx);
        stmt.onError = parseBody(nxt, ctx, 'on error');
      }
    }
    if (stmt) out.push(stmt);
  }
  return out;
}

function missingColon(src: SourceLine, ctx: Ctx): void {
  const end = src.tokens[src.tokens.length - 1]?.to ?? src.raw.length;
  ctx.diags.push({
    severity: 'error',
    line: src.line,
    from: Math.max(0, end - 1),
    to: end,
    message: `Add a ":" at the end of this line to open its block.`,
    fix: { label: 'Add ":"', replacement: `${src.raw.slice(Math.max(0, end - 1), end)}:` },
  });
}

function parseBody(node: BlockLine, ctx: Ctx, what: string): Stmt[] {
  if (node.children.length === 0) {
    ctx.diags.push({
      severity: 'error',
      line: node.src.line,
      from: node.src.tokens[0].from,
      to: node.src.tokens[node.src.tokens.length - 1].to,
      message: `"${what}" needs at least one indented line under it.`,
    });
    return [];
  }
  return parseBlock(node.children, ctx);
}

function parseIfHeader(node: BlockLine, tokens: Token[], ctx: Ctx): (Stmt & { kind: 'if' }) | null {
  ctx.concepts.add('conditionals');
  const cur = new TokenCursor(tokens.slice(1), node.src);
  if (cur.atEnd()) {
    ctx.diags.push({
      severity: 'error',
      line: node.src.line,
      from: tokens[0].from,
      to: tokens[0].to,
      message: 'If what? Add a check, for example "if storage is full:".',
    });
    return null;
  }
  const cond = exprOrDiag(cur, node.src, ctx);
  const body = parseBody(node, ctx, 'if');
  if (!cond) return null;
  return { kind: 'if', line: node.src.line, cond, then: body, otherwise: [] };
}

function exprOrDiag(cur: TokenCursor, src: SourceLine, ctx: Ctx, stop?: Set<string>): Expr | null {
  try {
    const e = parseExpr(cur, ctx, stop);
    return e;
  } catch (e) {
    if (e instanceof ExprError) {
      ctx.diags.push({
        severity: 'error',
        line: src.line,
        from: e.from,
        to: Math.max(e.to, e.from + 1),
        message: e.message,
      });
      return null;
    }
    throw e;
  }
}

function hasAction(body: Stmt[]): boolean {
  return body.some((s) => {
    if (s.kind === 'command' || s.kind === 'call') return true;
    if (s.kind === 'repeat' || s.kind === 'forever' || s.kind === 'while' || s.kind === 'forEach')
      return hasAction(s.body);
    if (s.kind === 'try') return hasAction(s.body) || hasAction(s.onError);
    if (s.kind === 'if') return hasAction(s.then) || hasAction(s.otherwise);
    return false;
  });
}

function parseStatement(node: BlockLine, ctx: Ctx): Stmt | null {
  const src = node.src;
  const { tokens, hadColon } = stripColon(src.tokens);
  const first = tokens[0];
  const kw = first?.type === 'word' ? first.value : '';
  const isBlock =
    kw === 'repeat' ||
    kw === 'while' ||
    kw === 'if' ||
    kw === 'function' ||
    kw === 'for' ||
    kw === 'try' ||
    kw === 'when';
  if (!first) {
    ctx.diags.push({
      severity: 'error',
      line: src.line,
      from: 0,
      to: src.raw.length,
      message: 'A ":" on its own does nothing.',
    });
    return null;
  }
  if (isBlock && !hadColon) missingColon(src, ctx);
  if (!isBlock && hadColon) {
    const colon = src.tokens[src.tokens.length - 1];
    ctx.diags.push({
      severity: 'error',
      line: src.line,
      from: colon.from,
      to: colon.to,
      message: 'Only block lines (repeat, while, if, else) end with ":". Remove it.',
      fix: { label: 'Remove ":"', replacement: '' },
    });
  }
  if (!isBlock && node.children.length > 0) {
    for (const child of node.children) {
      ctx.diags.push({
        severity: 'error',
        line: child.src.line,
        from: 0,
        to: Math.max(1, child.src.indent),
        message: 'This line is indented under a line that does not open a block. Remove the extra spaces.',
      });
    }
  }
  switch (kw) {
    case 'repeat': {
      ctx.concepts.add('loops');
      if (tokens[1]?.type === 'word' && tokens[1].value === 'forever') {
        const body = parseBody(node, ctx, 'repeat forever');
        if (!hasAction(body) && body.length > 0) {
          ctx.diags.push({
            severity: 'warning',
            line: src.line,
            from: first.from,
            to: tokens[1].to,
            message:
              'This loop never ends and has no actions in it, so the machine will just spin. Add an action or a "wait".',
          });
        }
        return { kind: 'forever', line: src.line, body };
      }
      if (tokens[1]?.type === 'word' && tokens[1].value === 'while') {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: first.from,
          to: tokens[1].to,
          message: 'Write "while ...:" on its own, without "repeat".',
          fix: { label: 'Change to "while"', replacement: 'while' },
        });
        return null;
      }
      const cur = new TokenCursor(tokens.slice(1), src);
      if (cur.atEnd()) {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: first.from,
          to: first.to,
          message: 'Repeat how many times? For example "repeat 5 times:" or "repeat forever:".',
        });
        parseBody(node, ctx, 'repeat');
        return null;
      }
      const count = exprOrDiag(cur, src, ctx, new Set(['times', 'time']));
      if (!cur.isWord('times') && !cur.isWord('time')) {
        const end = tokens[tokens.length - 1].to;
        if (count) {
          ctx.diags.push({
            severity: 'error',
            line: src.line,
            from: end,
            to: end + 1,
            message: 'Add "times" after the number, for example "repeat 5 times:".',
            fix: { label: 'Add "times"', replacement: `${src.raw.slice(end, end + 1)} times`.trimEnd() },
          });
        }
      } else {
        cur.next();
        if (!cur.atEnd()) {
          const t = cur.peek()!;
          ctx.diags.push({
            severity: 'error',
            line: src.line,
            from: t.from,
            to: cur.endCol(),
            message: 'Nothing should come after "times" except ":".',
          });
        }
      }
      const body = parseBody(node, ctx, 'repeat');
      if (count?.kind === 'num' && count.value > 500) {
        ctx.diags.push({
          severity: 'info',
          line: src.line,
          from: first.from,
          to: tokens[tokens.length - 1].to,
          message: `${count.value} times is a lot. "repeat forever:" might say what you mean.`,
        });
      }
      return count ? { kind: 'repeat', line: src.line, count, body } : null;
    }
    case 'while': {
      ctx.concepts.add('loops');
      const cur = new TokenCursor(tokens.slice(1), src);
      if (cur.atEnd()) {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: first.from,
          to: first.to,
          message: 'While what? Add a check, for example "while storage is not full:".',
        });
        parseBody(node, ctx, 'while');
        return null;
      }
      const cond = exprOrDiag(cur, src, ctx);
      const body = parseBody(node, ctx, 'while');
      if (cond && !hasAction(body) && body.length > 0) {
        ctx.diags.push({
          severity: 'warning',
          line: src.line,
          from: first.from,
          to: tokens[tokens.length - 1].to,
          message: 'This loop has no actions, so nothing will change while it checks. It may never end.',
        });
      }
      return cond ? { kind: 'while', line: src.line, cond, body } : null;
    }
    case 'if':
      return parseIfHeader(node, tokens, ctx);
    case 'set': {
      ctx.concepts.add('variables');
      const toIdx = tokens.findIndex((t, i) => i > 0 && t.type === 'word' && t.value === 'to');
      if (toIdx < 0) {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: first.from,
          to: tokens[tokens.length - 1].to,
          message: 'Write it as "set name to value", for example "set trips to 0".',
        });
        return null;
      }
      const nameToks = tokens.slice(1, toIdx);
      if (nameToks.length !== 1 || nameToks[0].type !== 'word') {
        const from = nameToks[0]?.from ?? first.to;
        const to = nameToks[nameToks.length - 1]?.to ?? first.to + 1;
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from,
          to,
          message: 'A variable name is one word, like "trips" or "trip_count".',
          fix:
            nameToks.length > 1
              ? { label: 'Join with "_"', replacement: nameToks.map((t) => t.value).join('_') }
              : undefined,
        });
        return null;
      }
      const name = nameToks[0].value;
      if (parseResourceWords([name]) || name === 'cargo') {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: nameToks[0].from,
          to: nameToks[0].to,
          message: `"${name}" is already a word the game uses. Pick another name, like "my_${name}".`,
        });
        return null;
      }
      const cur = new TokenCursor(tokens.slice(toIdx + 1), src);
      if (cur.atEnd()) {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: tokens[toIdx].from,
          to: tokens[toIdx].to,
          message: 'Set it to what? Add a value after "to".',
        });
        return null;
      }
      const value = exprOrDiag(cur, src, ctx);
      if (value && !cur.atEnd()) {
        const t = cur.peek()!;
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: t.from,
          to: cur.endCol(),
          message: `I didn't understand "${src.raw.slice(t.from, cur.endCol())}".`,
        });
      }
      return value ? { kind: 'set', line: src.line, name, value } : null;
    }
    case 'stop':
      if (tokens.length > 1) {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: tokens[1].from,
          to: tokens[tokens.length - 1].to,
          message: '"stop" works on its own.',
        });
      }
      return { kind: 'stop', line: src.line };
    case 'function': {
      ctx.concepts.add('functions');
      const nameTok = tokens[1];
      if (!nameTok || nameTok.type !== 'word') {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: first.from,
          to: first.to,
          message: 'Name your function, for example: "function haul(source, dest):".',
        });
        parseBody(node, ctx, 'function');
        return null;
      }
      const lp = tokens[2];
      if (!lp || lp.type !== 'lparen') {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: nameTok.from,
          to: nameTok.to,
          message: `Add "()" after "${nameTok.text}", for example: "function ${nameTok.text}():".`,
        });
        parseBody(node, ctx, 'function');
        return null;
      }
      const rpIdx = tokens.findIndex((t, idx) => idx > 2 && t.type === 'rparen');
      if (rpIdx < 0) {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: lp.from,
          to: tokens[tokens.length - 1].to,
          message: 'Missing closing ")" in function parameters.',
        });
        parseBody(node, ctx, 'function');
        return null;
      }
      const params: string[] = [];
      for (let i = 3; i < rpIdx; i++) {
        const pt = tokens[i];
        if (pt.type === 'comma') continue;
        if (pt.type !== 'word') {
          ctx.diags.push({
            severity: 'error',
            line: src.line,
            from: pt.from,
            to: pt.to,
            message: 'Parameter names must be simple words like "source" or "dest".',
          });
          continue;
        }
        params.push(pt.value);
        ctx.variables.add(pt.value);
      }
      const body = parseBody(node, ctx, 'function');
      const def: FuncDefStmt = { kind: 'funcDef', line: src.line, name: nameTok.value, params, body };
      ctx.functions.set(nameTok.value, def);
      return def;
    }
    case 'return': {
      ctx.concepts.add('functions');
      if (tokens.length === 1) return { kind: 'return', line: src.line };
      const cur = new TokenCursor(tokens.slice(1), src);
      const value = exprOrDiag(cur, src, ctx);
      return value ? { kind: 'return', line: src.line, value } : null;
    }
    case 'for': {
      ctx.concepts.add('lists');
      // Syntax: for each <item> in <list>:
      let idx = 1;
      if (tokens[idx]?.type === 'word' && tokens[idx].value === 'each') idx += 1;
      const itemTok = tokens[idx];
      const inTok = tokens[idx + 1];
      if (!itemTok || itemTok.type !== 'word' || !inTok || inTok.type !== 'word' || inTok.value !== 'in') {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: first.from,
          to: tokens[tokens.length - 1].to,
          message: 'Write "for each <name> in <list>:", e.g. "for each pile in piles:".',
        });
        parseBody(node, ctx, 'for');
        return null;
      }
      ctx.variables.add(itemTok.value);
      const cur = new TokenCursor(tokens.slice(idx + 2), src);
      const listExpr = exprOrDiag(cur, src, ctx);
      const body = parseBody(node, ctx, 'for');
      return listExpr ? { kind: 'forEach', line: src.line, item: itemTok.value, list: listExpr, body } : null;
    }
    case 'try': {
      ctx.concepts.add('errors');
      const body = parseBody(node, ctx, 'try');
      return { kind: 'try', line: src.line, body, onError: [] };
    }
    case 'when': {
      ctx.concepts.add('events');
      ctx.concepts.add('messages');
      // Delegation: "when nadia returns:" runs each time Nadia comes back from a trip.
      if (tokens[1]?.type === 'word' && tokens[1].value === 'nadia') {
        if (tokens[2]?.type === 'word' && tokens[2].value === 'returns' && tokens.length === 3) {
          ctx.orders.push({ name: 'when nadia returns', line: src.line, from: first.from, to: tokens[2].to });
          const body = parseBody(node, ctx, 'when');
          return { kind: 'when', line: src.line, message: 'nadia returns', body };
        }
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: first.from,
          to: tokens[tokens.length - 1].to,
          message: 'Write: when nadia returns:',
        });
        parseBody(node, ctx, 'when');
        return null;
      }
      // Syntax: when message "need food":
      const msgTok = tokens[1]?.type === 'word' && tokens[1].value === 'message' ? tokens[2] : tokens[1];
      if (!msgTok || msgTok.type !== 'str') {
        ctx.diags.push({
          severity: 'error',
          line: src.line,
          from: first.from,
          to: tokens[tokens.length - 1].to,
          message: 'Write: when message "need food":',
        });
        parseBody(node, ctx, 'when');
        return null;
      }
      const body = parseBody(node, ctx, 'when');
      return { kind: 'when', line: src.line, message: msgTok.value.trim().toLowerCase(), body };
    }
    default: {
      // Function call statement: name(arg1, arg2)
      if (first.type === 'word' && tokens[1]?.type === 'lparen') {
        const cur = new TokenCursor(tokens, src);
        const callExpr = exprOrDiag(cur, src, ctx);
        if (callExpr && callExpr.kind === 'call') {
          return { kind: 'call', line: src.line, name: callExpr.name, args: callExpr.args };
        }
        return null;
      }
      return parseCommand(src, tokens, ctx);
    }
  }
}

/** Parses a REBOOT Script source into a program and plain-English diagnostics. */
export function parseProgram(source: string): ParseResult {
  const lines = lexSource(source);
  // Pre-pass: collect variable names and function parameters so expressions can tell variables from places.
  const variables = new Set<string>();
  for (const l of lines) {
    const t = l.tokens;
    if (
      t[0]?.type === 'word' &&
      t[0].value === 'set' &&
      t[1]?.type === 'word' &&
      t[2]?.type === 'word' &&
      t[2].value === 'to'
    ) {
      variables.add(t[1].value);
    }
    if (t[0]?.type === 'word' && t[0].value === 'function' && t[2]?.type === 'lparen') {
      const rp = t.findIndex((tok, idx) => idx > 2 && tok.type === 'rparen');
      if (rp > 2) {
        for (let i = 3; i < rp; i++) {
          if (t[i].type === 'word') variables.add(t[i].value);
        }
      }
    }
    if (t[0]?.type === 'word' && t[0].value === 'for') {
      const idx = t[1]?.type === 'word' && t[1].value === 'each' ? 2 : 1;
      if (t[idx]?.type === 'word') variables.add(t[idx].value);
    }
  }
  const ctx: Ctx = { diags: [], concepts: new Set(), variables, functions: new Map(), places: [], orders: [] };
  const tree = buildTree(lines, ctx);
  const body = parseBlock(tree, ctx);
  ctx.diags.sort((a, b) => a.line - b.line || a.from - b.from);
  return {
    program: {
      body,
      concepts: ctx.concepts,
      variables,
      functions: ctx.functions,
      places: ctx.places,
      orders: ctx.orders,
    },
    diagnostics: ctx.diags,
  };
}
