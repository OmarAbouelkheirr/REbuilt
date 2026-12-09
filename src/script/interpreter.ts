import type { CommandName, Expr, Program, ResourceKind, Stmt } from './ast';

export type Value = number | string | boolean | Value[];

/** A command with its arguments evaluated, handed to the world to perform over time. */
export interface ActionRequest {
  command: CommandName;
  line: number;
  place?: string;
  resource?: ResourceKind;
  amount?: number;
  seconds?: number;
  text?: string;
}

export type ActionStatus = 'running' | 'done' | { failed: string };

/** Object state recorded in the execution history (shown by Rewind as a ghost). */
export interface ObjectSnapshot {
  x: number;
  z: number;
  cargo: number;
  cargoKind: ResourceKind | null;
  target: string | null;
}

/** The world side of a running program (one per machine). */
export interface ScriptHost {
  startAction(req: ActionRequest): { ok: true } | { ok: false; message: string };
  actionStatus(): ActionStatus;
  /** Evaluates world sensors; throws ScriptRuntimeError for unknown names. */
  sense(
    expr: Extract<Expr, { kind: 'cargo' | 'batteryPercent' | 'isNight' | 'isDay' | 'stock' | 'placeState' }>,
  ): Value;
  snapshot(): ObjectSnapshot;
  /** Orders to a person ("nadia.explore", "nadia.found"). Only Nadia's orders program has this. */
  order?(name: string, args: Value[]): { ok: true; value: Value } | { ok: false; message: string };
}

export class ScriptRuntimeError extends Error {}

export interface HistoryEntry {
  /** Monotonic statement counter. */
  seq: number;
  line: number;
  vars: Record<string, Value>;
  object: ObjectSnapshot;
  result: string;
}

export type RuntimeStatus = 'ready' | 'running' | 'waiting' | 'done' | 'error';

interface Frame {
  stmts: Stmt[];
  index: number;
  loop?: { stmt: Stmt; remaining: number };
  forEach?: { item: string; list: Value[]; pos: number };
  errorHandler?: Stmt[];
  callFrame?: { name: string; savedVars: Map<string, Value | undefined> };
}

export const HISTORY_LIMIT = 200;
/** Pure-logic statements allowed per tick before the program yields (keeps `repeat forever` safe). */
export const LOGIC_BUDGET_PER_TICK = 200;

/**
 * Deterministic, statement-level REBOOT Script interpreter. Actions take world time; logic is instant
 * but capped per tick. Supports Step via `stepBudget` and keeps a bounded execution history for Rewind.
 */
export class ScriptRuntime {
  status: RuntimeStatus = 'ready';
  vars = new Map<string, Value>();
  history: HistoryEntry[] = [];
  error: { line: number; message: string } | null = null;
  /** Line of the statement being executed or about to run (1-based); 0 before start. */
  currentLine = 0;
  /** Number of statements started since the last restart. */
  statementsRun = 0;
  /** When not null, the number of further statements allowed to start (Step). */
  stepBudget: number | null = null;
  /** True when the runtime stopped at a statement boundary because stepBudget hit 0. */
  heldAtBoundary = false;
  /** Set when a loop spun through its logic budget without any action in one tick. */
  spinning = false;
  /** Number of runtime errors caught by `try / on error` since last restart. */
  errorsCaught = 0;
  /** Number of `return` statements actually executed inside a function call since last restart. */
  returnsExecuted = 0;
  /** True when currently running a `when message` handler triggered by another machine. */
  handlingMessage = false;
  private frames: Frame[] = [];
  private seq = 0;

  constructor(readonly program: Program) {
    this.restart();
  }

  restart(): void {
    this.status = 'ready';
    this.vars = new Map();
    this.history = [];
    this.error = null;
    this.currentLine = this.program.body[0]?.line ?? 0;
    this.statementsRun = 0;
    this.frames = [{ stmts: this.program.body, index: 0 }];
    this.heldAtBoundary = false;
    this.spinning = false;
    this.errorsCaught = 0;
    this.returnsExecuted = 0;
    this.handlingMessage = false;
  }

  get finished(): boolean {
    return this.status === 'done' || this.status === 'error';
  }

  /** Advances the program by one world tick. */
  tick(host: ScriptHost): void {
    if (this.finished) return;
    if (this.status === 'waiting') {
      const st = host.actionStatus();
      if (st === 'running') return;
      const last = this.history[this.history.length - 1];
      if (st === 'done') {
        if (last) last.result = 'done';
        this.status = 'running';
      } else {
        if (last) last.result = `failed: ${st.failed}`;
        if (this.catchError(this.currentLine, st.failed, host)) {
          this.status = 'running';
        } else {
          this.fail(this.currentLine, st.failed);
          return;
        }
      }
    }
    if (this.status === 'ready') this.status = 'running';
    let budget = LOGIC_BUDGET_PER_TICK;
    this.spinning = false;
    while (budget > 0) {
      const next = this.peekNext();
      if (!next) {
        this.status = 'done';
        this.currentLine = 0;
        return;
      }
      this.currentLine = next.line;
      if (this.stepBudget !== null) {
        if (this.stepBudget <= 0) {
          this.heldAtBoundary = true;
          return;
        }
        this.stepBudget -= 1;
      }
      this.heldAtBoundary = false;
      this.advancePointer();
      try {
        const yielded = this.execute(next, host);
        if (yielded || this.finished) return;
      } catch (e) {
        if (e instanceof ScriptRuntimeError) {
          this.fail(next.line, e.message);
          return;
        }
        throw e;
      }
      budget -= 1;
    }
    this.spinning = true;
  }

  /** Returns the next statement to run, unwinding finished blocks and loops. Mutates loop state. */
  private peekNext(): Stmt | null {
    for (;;) {
      const top = this.frames[this.frames.length - 1];
      if (!top) return null;
      if (top.index < top.stmts.length) return top.stmts[top.index];
      // Block finished.
      if (top.loop) {
        const s = top.loop.stmt;
        if (s.kind === 'repeat') {
          top.loop.remaining -= 1;
          if (top.loop.remaining > 0) {
            top.index = 0;
            continue;
          }
        } else if (s.kind === 'forever') {
          top.index = 0;
          // Each pass through the loop header is a boundary: re-run the header so stepping shows it.
          this.frames.pop();
          this.frames[this.frames.length - 1].index -= 1;
          continue;
        } else if (s.kind === 'while') {
          // Re-check the condition by returning to the header statement.
          this.frames.pop();
          this.frames[this.frames.length - 1].index -= 1;
          continue;
        }
      }
      if (top.forEach) {
        top.forEach.pos += 1;
        if (top.forEach.pos < top.forEach.list.length) {
          this.vars.set(top.forEach.item, top.forEach.list[top.forEach.pos]);
          top.index = 0;
          continue;
        }
      }
      if (top.callFrame) {
        for (const [k, prev] of top.callFrame.savedVars) {
          if (prev === undefined) this.vars.delete(k);
          else this.vars.set(k, prev);
        }
      }
      this.frames.pop();
    }
  }

  private advancePointer(): void {
    this.frames[this.frames.length - 1].index += 1;
  }

  private record(line: number, host: ScriptHost, result: string): void {
    this.seq += 1;
    this.statementsRun += 1;
    this.history.push({
      seq: this.seq,
      line,
      vars: Object.fromEntries(this.vars),
      object: host.snapshot(),
      result,
    });
    if (this.history.length > HISTORY_LIMIT) this.history.shift();
  }

  /** Executes one statement. Returns true if the program must wait (an action started). */
  private execute(s: Stmt, host: ScriptHost): boolean {
    switch (s.kind) {
      case 'command': {
        let place = s.place;
        if (s.placeExpr) {
          place = formatValue(this.eval(s.placeExpr, host)).trim().toLowerCase();
        }
        const req: ActionRequest = { command: s.command, line: s.line, place, resource: s.resource };
        if (s.amount) {
          const n = this.num(s.amount, host, 'The amount');
          if (n < 0 || !Number.isInteger(n))
            throw new ScriptRuntimeError(`The amount must be a whole number, not ${n}.`);
          req.amount = n;
        }
        if (s.command === 'wait' && s.value) {
          const secs = this.num(s.value, host, 'The wait time');
          if (secs < 0) throw new ScriptRuntimeError('A wait time can’t be negative.');
          req.seconds = secs;
        }
        if ((s.command === 'say' || s.command === 'send') && s.value) req.text = formatValue(this.eval(s.value, host));
        this.record(s.line, host, 'running');
        const started = host.startAction(req);
        if (!started.ok) {
          this.history[this.history.length - 1].result = `failed: ${started.message}`;
          if (this.catchError(s.line, started.message, host)) return false;
          this.fail(s.line, started.message);
          return true;
        }
        this.status = 'waiting';
        return true;
      }
      case 'set': {
        const v = this.eval(s.value, host);
        this.vars.set(s.name, v);
        this.record(s.line, host, `${s.name} = ${formatValue(v)}`);
        return false;
      }
      case 'stop':
        this.record(s.line, host, 'stopped');
        this.status = 'done';
        return false;
      case 'if': {
        const c = this.truthy(this.eval(s.cond, host));
        this.record(s.line, host, c ? 'true' : 'false');
        const branch = c ? s.then : s.otherwise;
        if (branch.length > 0) this.frames.push({ stmts: branch, index: 0 });
        return false;
      }
      case 'repeat': {
        const n = this.num(s.count, host, 'The repeat count');
        if (!Number.isInteger(n) || n < 0)
          throw new ScriptRuntimeError(`"repeat" needs a whole number of times, not ${n}.`);
        this.record(s.line, host, `${n} times`);
        if (n > 0) this.frames.push({ stmts: s.body, index: 0, loop: { stmt: s, remaining: n } });
        return false;
      }
      case 'forever':
        this.record(s.line, host, 'loop');
        this.frames.push({ stmts: s.body, index: 0, loop: { stmt: s, remaining: Infinity } });
        return false;
      case 'funcDef':
        this.record(s.line, host, `defined ${s.name}(${s.params.join(', ')})`);
        return false;
      case 'call': {
        if (s.name.includes('.')) {
          const argVals = s.args.map((a) => this.eval(a, host));
          const res = this.order(s.name, argVals, host);
          this.record(s.line, host, `${s.name}(${argVals.map(formatValue).join(', ')}) → ${formatValue(res)}`);
          return false;
        }
        const fn = this.program.functions.get(s.name);
        if (!fn) throw new ScriptRuntimeError(`Unknown function "${s.name}()". Define it with "function ${s.name}():" first.`);
        if (s.args.length !== fn.params.length) {
          throw new ScriptRuntimeError(
            `"${s.name}()" expects ${fn.params.length} input(s) (${fn.params.join(', ')}), but got ${s.args.length}.`,
          );
        }
        const callDepth = this.frames.filter((f) => f.callFrame).length;
        if (callDepth >= 16) throw new ScriptRuntimeError(`"${s.name}()" called itself too many times.`);
        const argVals = s.args.map((a) => this.eval(a, host));
        const savedVars = new Map<string, Value | undefined>();
        for (let i = 0; i < fn.params.length; i++) {
          const p = fn.params[i];
          savedVars.set(p, this.vars.get(p));
          this.vars.set(p, argVals[i]);
        }
        this.record(s.line, host, `call ${s.name}(${argVals.map(formatValue).join(', ')})`);
        this.frames.push({ stmts: fn.body, index: 0, callFrame: { name: s.name, savedVars } });
        return false;
      }
      case 'return': {
        const val = s.value ? this.eval(s.value, host) : undefined;
        this.record(s.line, host, val !== undefined ? `return ${formatValue(val)}` : 'return');
        // Unwind back to the nearest callFrame.
        while (this.frames.length > 1) {
          const popped = this.frames.pop()!;
          if (popped.callFrame) {
            this.returnsExecuted += 1;
            for (const [k, prev] of popped.callFrame.savedVars) {
              if (prev === undefined) this.vars.delete(k);
              else this.vars.set(k, prev);
            }
            return false;
          }
        }
        this.status = 'done';
        return false;
      }
      case 'forEach': {
        const listVal = this.eval(s.list, host);
        if (!Array.isArray(listVal))
          throw new ScriptRuntimeError(`"for each" needs a list like ["a", "b"], not ${formatValue(listVal)}.`);
        this.record(s.line, host, `${listVal.length} items`);
        if (listVal.length > 0) {
          this.vars.set(s.item, listVal[0]);
          this.frames.push({ stmts: s.body, index: 0, forEach: { item: s.item, list: listVal, pos: 0 } });
        }
        return false;
      }
      case 'try': {
        this.record(s.line, host, 'try');
        this.frames.push({ stmts: s.body, index: 0, errorHandler: s.onError });
        return false;
      }
      case 'when':
        this.record(s.line, host, `listening for "${s.message}"`);
        return false;
      case 'while': {
        const c = this.truthy(this.eval(s.cond, host));
        this.record(s.line, host, c ? 'true: loop again' : 'false: loop ends');
        if (c) this.frames.push({ stmts: s.body, index: 0, loop: { stmt: s, remaining: Infinity } });
        return false;
      }
    }
  }

  /** Sends an order to a person through the host; fails with a clear message where nobody listens. */
  private order(name: string, args: Value[], host: ScriptHost): Value {
    if (!host.order) {
      throw new ScriptRuntimeError(
        `Only Nadia's orders can use "${name}". Click Nadia and press "Give orders".`,
      );
    }
    const res = host.order(name, args);
    if (!res.ok) throw new ScriptRuntimeError(res.message);
    return res.value;
  }

  /** Triggers a matching `when message "..."` block if present in this program. */
  triggerMessage(message: string): boolean {
    const norm = message.trim().toLowerCase();
    const handler = this.program.body.find((s) => s.kind === 'when' && s.message === norm);
    if (!handler || handler.kind !== 'when') return false;
    if (this.status === 'done') this.status = 'running';
    this.handlingMessage = true;
    this.frames.push({ stmts: handler.body, index: 0 });
    return true;
  }

  /** If an active `try` frame exists, unwind to it and run its `on error:` handler instead of stopping. */
  private catchError(line: number, message: string, host: ScriptHost): boolean {
    for (let i = this.frames.length - 1; i >= 0; i--) {
      const f = this.frames[i];
      if (f.errorHandler) {
        const handler = f.errorHandler;
        // Restore any callFrame variables between i+1 and top.
        while (this.frames.length > i) {
          const popped = this.frames.pop()!;
          if (popped.callFrame) {
            for (const [k, prev] of popped.callFrame.savedVars) {
              if (prev === undefined) this.vars.delete(k);
              else this.vars.set(k, prev);
            }
          }
        }
        this.errorsCaught += 1;
        this.record(line, host, `caught error: ${message}`);
        if (handler.length > 0) this.frames.push({ stmts: handler, index: 0 });
        return true;
      }
    }
    return false;
  }

  private fail(line: number, message: string): void {
    this.status = 'error';
    this.error = { line, message };
    this.currentLine = line;
  }

  private num(e: Expr, host: ScriptHost, what: string): number {
    const v = this.eval(e, host);
    if (typeof v !== 'number')
      throw new ScriptRuntimeError(`${what} must be a number, but it is ${formatValue(v)}.`);
    return v;
  }

  private truthy(v: Value): boolean {
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    return v.length > 0;
  }

  eval(e: Expr, host: ScriptHost): Value {
    switch (e.kind) {
      case 'num':
      case 'str':
      case 'bool':
        return e.value;
      case 'var': {
        const v = this.vars.get(e.name);
        if (v === undefined)
          throw new ScriptRuntimeError(`"${e.name}" has no value yet. Set it before using it.`);
        return v;
      }
      case 'cargo':
      case 'batteryPercent':
      case 'isNight':
      case 'isDay':
      case 'stock':
      case 'placeState':
        return host.sense(e);
      case 'not':
        return !this.truthy(this.eval(e.operand, host));
      case 'neg':
        return -this.num(e.operand, host, 'The value');
      case 'list':
        return e.items.map((item) => this.eval(item, host));
      case 'call':
        return this.evalCall(e.name, e.args, host, 0);
      case 'bin': {
        if (e.op === 'and')
          return this.truthy(this.eval(e.left, host)) && this.truthy(this.eval(e.right, host));
        if (e.op === 'or')
          return this.truthy(this.eval(e.left, host)) || this.truthy(this.eval(e.right, host));
        const l = this.eval(e.left, host);
        const r = this.eval(e.right, host);
        if (e.op === '=') return l === r;
        if (e.op === '!=') return l !== r;
        if (e.op === '+' && (typeof l === 'string' || typeof r === 'string'))
          return formatValue(l) + formatValue(r);
        if (typeof l !== 'number' || typeof r !== 'number') {
          throw new ScriptRuntimeError(
            `"${e.op}" needs two numbers, but got ${formatValue(l)} and ${formatValue(r)}.`,
          );
        }
        switch (e.op) {
          case '+':
            return l + r;
          case '-':
            return l - r;
          case '*':
            return l * r;
          case '/':
            if (r === 0) throw new ScriptRuntimeError('You can’t divide by zero.');
            return l / r;
          case '>':
            return l > r;
          case '<':
            return l < r;
          case '>=':
            return l >= r;
          case '<=':
            return l <= r;
        }
      }
    }
    return false;
  }

  /** Evaluates a pure-logic function call expression (used for `return` values like `pick_store()`). */
  private evalCall(name: string, args: Expr[], host: ScriptHost, depth: number): Value {
    if (name.includes('.')) return this.order(name, args.map((a) => this.eval(a, host)), host);
    if (depth >= 12) throw new ScriptRuntimeError(`"${name}()" called itself too many times.`);
    const fn = this.program.functions.get(name);
    if (!fn) throw new ScriptRuntimeError(`Unknown function "${name}()". Define it with "function ${name}():" first.`);
    if (args.length !== fn.params.length) {
      throw new ScriptRuntimeError(
        `"${name}()" expects ${fn.params.length} input(s) (${fn.params.join(', ')}), but got ${args.length}.`,
      );
    }
    const argVals = args.map((a) => this.eval(a, host));
    const saved = new Map<string, Value | undefined>();
    for (let i = 0; i < fn.params.length; i++) {
      const p = fn.params[i];
      saved.set(p, this.vars.get(p));
      this.vars.set(p, argVals[i]);
    }
    try {
      const runBlock = (stmts: Stmt[]): { returned: boolean; value: Value } => {
        for (const s of stmts) {
          if (s.kind === 'return') {
            this.returnsExecuted += 1;
            return { returned: true, value: s.value ? this.eval(s.value, host) : false };
          }
          if (s.kind === 'set') {
            this.vars.set(s.name, this.eval(s.value, host));
          } else if (s.kind === 'if') {
            const branch = this.truthy(this.eval(s.cond, host)) ? s.then : s.otherwise;
            const res = runBlock(branch);
            if (res.returned) return res;
          } else {
            throw new ScriptRuntimeError(
              `"${name}()" runs world actions, so call it on its own line instead of inside an expression.`,
            );
          }
        }
        return { returned: false, value: false };
      };
      const out = runBlock(fn.body);
      return out.value;
    } finally {
      for (const [k, prev] of saved) {
        if (prev === undefined) this.vars.delete(k);
        else this.vars.set(k, prev);
      }
    }
  }
}

export function formatValue(v: Value): string {
  if (Array.isArray(v)) return `[${v.map(formatValue).join(', ')}]`;
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(2);
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return v;
}
