import { hasErrors, parseProgram, type Expr, type Stmt } from '../../../script';
import { t, tp } from '../../i18n';
import type { Mode, Task } from '../../learningPath';

/**
 * "What will the cart do?" before Run (Phase 3 Part 2). The answer is worked out by following the
 * learner's own program. When it depends on the world, there is no question: a wrong "right answer"
 * would teach the opposite of the lesson.
 */
export const PREDICT_TASKS: ReadonlySet<Task> = new Set<Task>([
  'func-define',
  'func-params',
  'func-return',
  'use-lists',
  'grow-list',
  'list-sites',
  'catch-error',
]);

export function shouldPredictBeforeRun(task: Task | null, mode: Mode | null, isExpert: boolean): boolean {
  if (!task || isExpert) return false;
  return (mode === 'Blocks' || mode === 'Guided') && PREDICT_TASKS.has(task);
}

export interface CartPredictOption {
  id: string;
  label: string;
  correct: boolean;
}

export interface CartPrediction {
  prompt: string;
  options: CartPredictOption[];
}

type Program = ReturnType<typeof parseProgram>['program'];
type Value = string | number | boolean | Value[];
type Env = Map<string, Value>;

/** Thrown when the next step depends on the world (or the program is too long to follow). */
class Unknown extends Error {}
class Returned extends Error {
  constructor(readonly value: Value | undefined) {
    super();
  }
}
class Stopped extends Error {}

interface Trace {
  /** Places in driving order. Always right as far as it goes. */
  visits: string[];
  calls: Map<string, number>;
  /** False when following the program stopped early, so totals are not known. */
  complete: boolean;
}

function traceCart(program: Program): Trace {
  const trace: Trace = { visits: [], calls: new Map(), complete: true };
  const globals: Env = new Map();
  let budget = 2000;

  const evaluate = (e: Expr, env: Env): Value => {
    if (e.kind === 'num' || e.kind === 'str' || e.kind === 'bool') return e.value;
    if (e.kind === 'list') return e.items.map((i) => evaluate(i, env));
    if (e.kind === 'var') {
      const v = env.get(e.name) ?? globals.get(e.name);
      if (v === undefined) throw new Unknown();
      return v;
    }
    if (e.kind === 'call') {
      const v = call(e.name, e.args, env);
      if (v === undefined) throw new Unknown();
      return v;
    }
    throw new Unknown();
  };
  const call = (name: string, args: Expr[], env: Env): Value | undefined => {
    const fn = program.functions.get(name.toLowerCase());
    if (!fn) throw new Unknown();
    const local: Env = new Map(fn.params.map((p, i) => [p, evaluate(args[i], env)]));
    trace.calls.set(fn.name, (trace.calls.get(fn.name) ?? 0) + 1);
    try {
      run(fn.body, local);
    } catch (e) {
      if (e instanceof Returned) return e.value;
      throw e;
    }
    return undefined;
  };
  const run = (body: Stmt[], env: Env): void => {
    for (const s of body) {
      if (--budget < 0) throw new Unknown();
      if (s.kind === 'command') {
        if (s.command !== 'goTo') continue;
        const place = s.placeExpr ? evaluate(s.placeExpr, env) : s.place;
        if (typeof place !== 'string') throw new Unknown();
        trace.visits.push(place);
      } else if (s.kind === 'set') {
        // Counters like "set trips to trips + 1" are not followed; using one later ends the trace.
        try {
          env.set(s.name, evaluate(s.value, env));
        } catch (e) {
          if (!(e instanceof Unknown) || s.value.kind === 'call') throw e;
          env.delete(s.name);
          globals.delete(s.name);
        }
      } else if (s.kind === 'call') call(s.name, s.args, env);
      else if (s.kind === 'repeat') {
        const n = evaluate(s.count, env);
        if (typeof n !== 'number') throw new Unknown();
        for (let i = 0; i < n; i++) run(s.body, env);
      } else if (s.kind === 'forEach') {
        const list = evaluate(s.list, env);
        if (!Array.isArray(list)) throw new Unknown();
        for (const item of list) {
          env.set(s.item, item);
          run(s.body, env);
        }
      } else if (s.kind === 'try') run(s.body, env);
      else if (s.kind === 'return') throw new Returned(s.value && evaluate(s.value, env));
      else if (s.kind === 'stop') throw new Stopped();
      else if (s.kind !== 'funcDef') {
        // "forever" never ends, but its first round is still certain.
        if (s.kind === 'forever') run(s.body, env);
        throw new Unknown();
      }
    }
  };

  try {
    run(program.body, globals);
  } catch (e) {
    if (e instanceof Unknown) trace.complete = false;
    else if (!(e instanceof Stopped) && !(e instanceof Returned)) throw e;
  }
  return trace;
}

function childBodies(s: Stmt): Stmt[][] {
  if (s.kind === 'if') return [s.then, s.otherwise];
  if (s.kind === 'try') return [s.body, s.onError];
  return 'body' in s ? [s.body] : [];
}
const some = (body: Stmt[], test: (s: Stmt) => boolean): boolean =>
  body.some((s) => test(s) || childBodies(s).some((b) => some(b, test)));

/** One right answer and two different wrong ones; the right one moves around between programs. */
function question(prompt: string, right: string, wrong: string[], source: string): CartPrediction {
  const others = [...new Set(wrong)].filter((w) => w !== right).slice(0, 2);
  const labels = [...others];
  labels.splice(source.length % 3, 0, right);
  return { prompt, options: labels.map((label) => ({ id: label, label, correct: label === right })) };
}

function emptyPileQuestion(program: Program, source: string): CartPrediction | null {
  const prompt = t('predict.empty.prompt', undefined, 'When Cart-1 hits an empty pile, what will happen?');
  const recover = t('predict.empty.recover', undefined, 'Run "on error" and continue to the next pile');
  const crash = t('predict.empty.crash', undefined, 'Stop with an error at the empty pile');
  const refill = t('predict.empty.refill', undefined, 'Refill the empty pile');
  const everything = [program.body, ...[...program.functions.values()].map((f) => f.body)];
  const picksUp = (s: Stmt) => s.kind === 'command' && s.command === 'pickUp';
  if (!everything.some((b) => some(b, picksUp))) return null;
  if (!everything.some((b) => some(b, (s) => s.kind === 'try')))
    return question(prompt, crash, [recover, refill], source);

  // Only certain when every risky step of a loop sits in a "try" inside it, and "on error" is harmless.
  const loop = program.body.find((s) => s.kind === 'forEach');
  if (!loop || loop.kind !== 'forEach') return null;
  const risky = (s: Stmt) => picksUp(s) || s.kind === 'call';
  const safeHandler = (s: Stmt) => s.kind === 'command' && (s.command === 'say' || s.command === 'wait');
  const guarded = loop.body.some((s) => s.kind === 'try' && some(s.body, risky));
  const exposed = [...program.body.filter((s) => s !== loop && s.kind !== 'funcDef'), ...loop.body].some(
    (s) => (s.kind === 'try' ? !s.onError.every(safeHandler) : some([s], risky)),
  );
  return guarded && !exposed ? question(prompt, recover, [crash, refill], source) : null;
}

function pickDestQuestion(program: Program, source: string): CartPrediction | null {
  const first = program.functions.get('pick_dest')?.body[0];
  if (first?.kind !== 'if' || first.cond.kind !== 'placeState') return null;
  if (first.cond.state !== 'full' || !/^(central )?hub$/i.test(first.cond.place)) return null;
  const answer = first.then[0];
  if (answer?.kind !== 'return' || answer.value?.kind !== 'str') return null;
  return question(
    t('predict.pickDest.prompt', undefined, 'If the Hub is full, which place will pick_dest() give back?'),
    answer.value.value,
    ['hub', 'warehouse', 'scrap pile'],
    source,
  );
}

/** A question about this exact program, or null when its answer is not certain. */
export function buildCartPrediction(task: Task, source: string): CartPrediction | null {
  const { program, diagnostics } = parseProgram(source);
  if (hasErrors(diagnostics)) return null;
  if (task === 'catch-error') return emptyPileQuestion(program, source);
  if (task === 'func-return') {
    const q = pickDestQuestion(program, source);
    if (q) return q;
  }
  const trace = traceCart(program);

  if ((task === 'use-lists' || task === 'grow-list') && trace.complete) {
    const n = new Set(trace.visits.filter((p) => /scrap|pile/i.test(p))).size;
    const piles = (k: number) => tp('predict.piles.count', k);
    if (n > 0)
      return question(
        t('predict.piles.prompt', undefined, 'How many different piles does your code send Cart-1 to?'),
        piles(n),
        [piles(n + 1), piles(n === 1 ? 3 : n - 1)],
        source,
      );
  }

  const fn = [...program.functions.values()][0];
  if (task === 'func-define' && fn && trace.complete) {
    const n = trace.calls.get(fn.name) ?? 0;
    const times = (k: number) => tp('predict.calls.count', k);
    if (n > 0)
      return question(
        t('predict.calls.prompt', { fn: fn.name }, `How many times will Cart-1 run ${fn.name}()?`),
        times(n),
        [times(n + 1), times(0)],
        source,
      );
    if (trace.visits.length === 0)
      return question(
        t(
          'predict.defined.prompt',
          { fn: fn.name },
          `You defined ${fn.name}(). What will Cart-1 do when you press Run?`,
        ),
        t('predict.defined.nothing', undefined, 'Nothing yet: a function only runs when called'),
        [
          t('predict.defined.once', { fn: fn.name }, `Run ${fn.name}() once`),
          t('predict.defined.forever', { fn: fn.name }, `Run ${fn.name}() forever`),
        ],
        source,
      );
  }

  const [first, ...rest] = trace.visits;
  if (!first) return null;
  return question(
    t('predict.firstDrive.prompt', undefined, 'Where will Cart-1 drive first?'),
    first,
    [...rest, 'hub', 'scrap pile', 'warehouse'],
    source,
  );
}
