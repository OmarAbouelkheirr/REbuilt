/**
 * Isolated building program validation and fixture grading.
 * Pure TypeScript: no React or Three.js (enforced by ESLint).
 */
import {
  hasErrors,
  parseProgram,
  ScriptRuntime,
  type CommandName,
  type Expr,
  type Program,
  type ScriptHost,
  type Stmt,
} from '../../script';
import type { BuildingType } from './defs';

/** Commands each programmable building type actually supports. */
export const BUILDING_ALLOWED_COMMANDS: Partial<Record<BuildingType, ReadonlySet<CommandName>>> = {
  lamp: new Set<CommandName>(['turnOn', 'turnOff', 'say']),
  workshop: new Set<CommandName>(['craft', 'route', 'turnOn', 'turnOff', 'say']),
  farm: new Set<CommandName>(['craft', 'route', 'turnOn', 'turnOff', 'say']),
  water: new Set<CommandName>(['craft', 'route', 'turnOn', 'turnOff', 'say']),
  warehouse: new Set<CommandName>(['send', 'say']),
  solar: new Set<CommandName>(['turnOn', 'turnOff', 'say']),
  substation: new Set<CommandName>(['turnOn', 'turnOff', 'say']),
};

const COMMAND_LABELS: Record<CommandName, string> = {
  goTo: 'go to',
  pickUp: 'pick up',
  drop: 'drop',
  wait: 'wait',
  say: 'say',
  craft: 'craft',
  route: 'route output to',
  send: 'send',
  turnOn: 'turn on',
  turnOff: 'turn off',
  explore: 'explore',
};

function collectCommands(stmts: ReadonlyArray<Stmt>, out: CommandName[]): void {
  for (const s of stmts) {
    if (s.kind === 'command') {
      out.push(s.command);
    } else if (s.kind === 'if') {
      collectCommands(s.then, out);
      collectCommands(s.otherwise, out);
    } else if (s.kind === 'repeat' || s.kind === 'forever' || s.kind === 'while' || s.kind === 'forEach') {
      collectCommands(s.body, out);
    } else if (s.kind === 'try') {
      collectCommands(s.body, out);
      collectCommands(s.onError, out);
    } else if (s.kind === 'when' || s.kind === 'funcDef') {
      collectCommands(s.body, out);
    }
  }
}

/** Returns human-readable labels for commands used in `program` that `type` does not support. */
export function findUnsupportedBuildingCommands(type: BuildingType, program: Program): string[] {
  const allowed = BUILDING_ALLOWED_COMMANDS[type];
  if (!allowed) return [];
  const used: CommandName[] = [];
  collectCommands(program.body, used);
  for (const fn of program.functions.values()) {
    collectCommands(fn.body, used);
  }
  const bad = new Set<string>();
  for (const cmd of used) {
    if (!allowed.has(cmd)) bad.add(COMMAND_LABELS[cmd] ?? cmd);
  }
  return [...bad];
}

export interface BuildingFixture {
  id: string;
  label: { ar: string; en: string };
  isNight: boolean;
  batteryPercent: number;
  materials?: number;
  repairKits?: number;
  supplies?: number;
  /** Initial lamp state before running the program (catches single-branch programs). */
  startOn?: boolean;
  /** Expected lamp state after running the program (for `lamp`). */
  expectedOn?: boolean;
  /** Expected craft flag after running the program (for `workshop` / `farm`). */
  expectedCrafted?: boolean;
  expertOnly?: boolean;
}

/** Backward-compatible alias for lamp fixtures. */
export interface LampFixture extends BuildingFixture {
  startOn: boolean;
  expectedOn: boolean;
}

/** Standard fixtures for ط1 (`lamp-night`): day/night starting both ON and OFF, plus coder battery edges. */
export const LAMP_NIGHT_FIXTURES: readonly LampFixture[] = [
  {
    id: 'day-on',
    label: { ar: 'نهار (كان منوّر)', en: 'Day (started ON)' },
    isNight: false,
    batteryPercent: 80,
    startOn: true,
    expectedOn: false,
  },
  {
    id: 'day-off',
    label: { ar: 'نهار (كان مطفي)', en: 'Day (started OFF)' },
    isNight: false,
    batteryPercent: 80,
    startOn: false,
    expectedOn: false,
  },
  {
    id: 'night-off',
    label: { ar: 'ليل (كان مطفي)', en: 'Night (started OFF)' },
    isNight: true,
    batteryPercent: 80,
    startOn: false,
    expectedOn: true,
  },
  {
    id: 'night-on',
    label: { ar: 'ليل (كان منوّر)', en: 'Night (started ON)' },
    isNight: true,
    batteryPercent: 80,
    startOn: true,
    expectedOn: true,
  },
  {
    id: 'night-bat-19',
    label: { ar: 'ليل · بطارية 19%', en: 'Night · Battery 19%' },
    isNight: true,
    batteryPercent: 19,
    startOn: true,
    expectedOn: false,
    expertOnly: true,
  },
  {
    id: 'night-bat-20',
    label: { ar: 'ليل · بطارية 20%', en: 'Night · Battery 20%' },
    isNight: true,
    batteryPercent: 20,
    startOn: false,
    expectedOn: true,
    expertOnly: true,
  },
] as const;

/** Fixtures for ط2 (`lamp-battery`): any threshold in 10–40% passes. */
export const LAMP_BATTERY_FIXTURES: readonly LampFixture[] = [
  {
    id: 'night-bat-50',
    label: { ar: 'ليل · بطارية 50%', en: 'Night · Battery 50%' },
    isNight: true,
    batteryPercent: 50,
    startOn: false,
    expectedOn: true,
  },
  {
    id: 'night-bat-5',
    label: { ar: 'ليل · بطارية 5%', en: 'Night · Battery 5%' },
    isNight: true,
    batteryPercent: 5,
    startOn: true,
    expectedOn: false,
  },
  {
    id: 'day-bat-80',
    label: { ar: 'نهار · بطارية 80%', en: 'Day · Battery 80%' },
    isNight: false,
    batteryPercent: 80,
    startOn: true,
    expectedOn: false,
  },
] as const;

/** Fixtures for ط4 (`workshop-materials`): craft only when materials > threshold (coder: also kits < 4). */
export const WORKSHOP_MATERIALS_FIXTURES: readonly BuildingFixture[] = [
  {
    id: 'mat-30',
    label: { ar: 'خامات 30 · عُدد 1', en: 'Materials 30 · Kits 1' },
    isNight: false,
    batteryPercent: 80,
    materials: 30,
    repairKits: 1,
    expectedCrafted: true,
  },
  {
    id: 'mat-5',
    label: { ar: 'خامات 5 · عُدد 1', en: 'Materials 5 · Kits 1' },
    isNight: false,
    batteryPercent: 80,
    materials: 5,
    repairKits: 1,
    expectedCrafted: false,
  },
  {
    id: 'kits-6',
    label: { ar: 'خامات 30 · عُدد 6', en: 'Materials 30 · Kits 6' },
    isNight: false,
    batteryPercent: 80,
    materials: 30,
    repairKits: 6,
    expectedCrafted: false,
    expertOnly: true,
  },
] as const;

export interface FixtureResult {
  id: string;
  label: { ar: string; en: string };
  isNight: boolean;
  batteryPercent: number;
  materials?: number;
  repairKits?: number;
  startOn: boolean;
  expectedOn: boolean;
  actualOn: boolean | null;
  expectedCrafted?: boolean;
  actualCrafted?: boolean | null;
  pass: boolean;
  expertOnly?: boolean;
}

export interface BuildingGradeResult {
  ok: boolean;
  buildingType: BuildingType;
  syntaxError?: string;
  unsupportedCommands: string[];
  fixtures: FixtureResult[];
  failedIds: string[];
}

/** Backward-compatible alias. */
export type LampGradeResult = BuildingGradeResult;

export interface FixtureRunOutcome {
  ok: boolean;
  actualOn: boolean | null;
  actualCrafted: boolean | null;
  error?: string;
  unsupportedCommands: string[];
}

/** Runs a building program once on an isolated fixture world (zero side effects on the real sim). */
export function runBuildingProgramOnFixture(
  type: BuildingType,
  source: string,
  fixture: Pick<
    BuildingFixture,
    'isNight' | 'batteryPercent' | 'startOn' | 'materials' | 'repairKits' | 'supplies'
  >,
): FixtureRunOutcome {
  const parsed = parseProgram(source);
  if (hasErrors(parsed.diagnostics)) {
    const first = parsed.diagnostics.find((d) => d.severity === 'error');
    return {
      ok: false,
      actualOn: null,
      actualCrafted: null,
      error: first ? `Line ${first.line}: ${first.message}` : 'Syntax error',
      unsupportedCommands: [],
    };
  }
  const unsupported = findUnsupportedBuildingCommands(type, parsed.program);
  if (unsupported.length > 0) {
    return {
      ok: false,
      actualOn: null,
      actualCrafted: null,
      error: `Unsupported command(s) for ${type}: ${unsupported.join(', ')}`,
      unsupportedCommands: unsupported,
    };
  }
  let isOn = fixture.startOn ?? false;
  let crafted = false;
  const rt = new ScriptRuntime(parsed.program);
  const host: ScriptHost = {
    startAction: (req) => {
      if (req.command === 'turnOn') isOn = true;
      if (req.command === 'turnOff') isOn = false;
      if (req.command === 'craft') crafted = true;
      return { ok: true };
    },
    actionStatus: () => 'done',
    sense: (e) => {
      if (e.kind === 'isNight') return fixture.isNight;
      if (e.kind === 'isDay') return !fixture.isNight;
      if (e.kind === 'batteryPercent') return fixture.batteryPercent;
      if (e.kind === 'stock') {
        if (e.resource === 'materials') return fixture.materials ?? 20;
        if (e.resource === 'repairKits') return fixture.repairKits ?? 0;
        if (e.resource === 'supplies') return fixture.supplies ?? 10;
        return 0;
      }
      return 0;
    },
    snapshot: () => ({ x: 0, z: 0, cargo: 0, cargoKind: null, target: null }),
  };
  for (let i = 0; i < 40 && !rt.finished; i++) rt.tick(host);
  if (rt.error) {
    return {
      ok: false,
      actualOn: null,
      actualCrafted: null,
      error: `Line ${rt.error.line}: ${rt.error.message}`,
      unsupportedCommands: [],
    };
  }
  return { ok: true, actualOn: isOn, actualCrafted: crafted, unsupportedCommands: [] };
}

/** Runs a lamp program once on an isolated fixture world (zero side effects on the real sim). */
export function evalLampProgramOnFixture(
  source: string,
  fixture: Pick<LampFixture, 'isNight' | 'batteryPercent' | 'startOn' | 'materials'>,
): { ok: boolean; actualOn: boolean | null; error?: string; unsupportedCommands: string[] } {
  const res = runBuildingProgramOnFixture('lamp', source, fixture);
  return {
    ok: res.ok,
    actualOn: res.actualOn,
    error: res.error,
    unsupportedCommands: res.unsupportedCommands,
  };
}

function emptyFixtureResult(f: BuildingFixture): FixtureResult {
  return {
    id: f.id,
    label: f.label,
    isNight: f.isNight,
    batteryPercent: f.batteryPercent,
    materials: f.materials,
    repairKits: f.repairKits,
    startOn: f.startOn ?? false,
    expectedOn: f.expectedOn ?? false,
    actualOn: null,
    expectedCrafted: f.expectedCrafted,
    actualCrafted: null,
    pass: false,
    expertOnly: f.expertOnly,
  };
}

/**
 * Generalized fixture grader for any programmable building type.
 * Returns `ok: true` only when syntax is valid, no unsupported commands are used,
 * and every active fixture matches its expected outcome.
 */
export function gradeBuildingProgram(
  type: BuildingType,
  source: string,
  fixtures: readonly BuildingFixture[],
  opts: { includeExpert?: boolean } = {},
): BuildingGradeResult {
  const activeFixtures = fixtures.filter((f) => opts.includeExpert || !f.expertOnly);
  if (!source.trim()) {
    return {
      ok: false,
      buildingType: type,
      unsupportedCommands: [],
      fixtures: activeFixtures.map(emptyFixtureResult),
      failedIds: activeFixtures.map((f) => f.id),
    };
  }
  const parsed = parseProgram(source);
  if (hasErrors(parsed.diagnostics)) {
    const first = parsed.diagnostics.find((d) => d.severity === 'error');
    return {
      ok: false,
      buildingType: type,
      syntaxError: first ? `Line ${first.line}: ${first.message}` : 'Syntax error',
      unsupportedCommands: [],
      fixtures: activeFixtures.map(emptyFixtureResult),
      failedIds: activeFixtures.map((f) => f.id),
    };
  }
  const unsupported = findUnsupportedBuildingCommands(type, parsed.program);
  if (unsupported.length > 0) {
    return {
      ok: false,
      buildingType: type,
      syntaxError: `Unsupported command(s) for ${type}: ${unsupported.join(', ')}`,
      unsupportedCommands: unsupported,
      fixtures: activeFixtures.map(emptyFixtureResult),
      failedIds: activeFixtures.map((f) => f.id),
    };
  }
  const results: FixtureResult[] = activeFixtures.map((f) => {
    const run = runBuildingProgramOnFixture(type, source, f);
    let pass = run.ok;
    if (f.expectedOn !== undefined) pass = pass && run.actualOn === f.expectedOn;
    if (f.expectedCrafted !== undefined) pass = pass && run.actualCrafted === f.expectedCrafted;
    return {
      id: f.id,
      label: f.label,
      isNight: f.isNight,
      batteryPercent: f.batteryPercent,
      materials: f.materials,
      repairKits: f.repairKits,
      startOn: f.startOn ?? false,
      expectedOn: f.expectedOn ?? false,
      actualOn: run.actualOn,
      expectedCrafted: f.expectedCrafted,
      actualCrafted: run.actualCrafted,
      pass,
      expertOnly: f.expertOnly,
    };
  });
  const failedIds = results.filter((r) => !r.pass).map((r) => r.id);
  return {
    ok: failedIds.length === 0,
    buildingType: type,
    unsupportedCommands: [],
    fixtures: results,
    failedIds,
  };
}

/** Grades a Floodlight program against night/day fixtures (and optional expert battery edges). */
export function gradeLampProgram(
  source: string,
  opts: { includeExpert?: boolean; fixtures?: readonly BuildingFixture[] } = {},
): LampGradeResult {
  return gradeBuildingProgram('lamp', source, opts.fixtures ?? LAMP_NIGHT_FIXTURES, opts);
}

export const PUMP_POWER_FIXTURES: readonly BuildingFixture[] = [
  {
    id: 'day-on',
    label: { ar: 'نهار · طلمبة شغالة', en: 'Day · Pump ON' },
    isNight: false,
    batteryPercent: 80,
    startOn: false,
    expectedOn: true,
  },
  {
    id: 'night-bat-50',
    label: { ar: 'ليل · بطارية 50%', en: 'Night · Battery 50%' },
    isNight: true,
    batteryPercent: 50,
    startOn: false,
    expectedOn: true,
  },
  {
    id: 'night-bat-10',
    label: { ar: 'ليل · بطارية 10%', en: 'Night · Battery 10%' },
    isNight: true,
    batteryPercent: 10,
    startOn: true,
    expectedOn: false,
  },
] as const;

/** Grades a Floodlight program for ط2 (`lamp-battery`): night+50%→on, night+5%→off, day→off. */
export function gradeLampBatteryProgram(source: string): LampGradeResult {
  return gradeBuildingProgram('lamp', source, LAMP_BATTERY_FIXTURES);
}

/** Grades a Workshop program for ط4 (`workshop-materials`): mat 30→crafts, mat 5→doesn't, coder kits 6→doesn't. */
export function gradeWorkshopProgram(
  source: string,
  opts: { includeExpert?: boolean; fixtures?: readonly BuildingFixture[] } = {},
): BuildingGradeResult {
  return gradeBuildingProgram('workshop', source, opts.fixtures ?? WORKSHOP_MATERIALS_FIXTURES, opts);
}

/** Grades a Pump power-saving program for ط7 (`pump-power`): ON by day or high battery, OFF at night with low battery. */
export function gradePumpPowerProgram(source: string): BuildingGradeResult {
  return gradeBuildingProgram('water', source, PUMP_POWER_FIXTURES);
}

/** Walks every statement in a statement list recursively. */
export function walkStmts(stmts: readonly Stmt[], fn: (stmt: Stmt) => void): void {
  for (const s of stmts) {
    fn(s);
    switch (s.kind) {
      case 'funcDef':
      case 'repeat':
      case 'forever':
      case 'while':
      case 'forEach':
      case 'when':
        walkStmts(s.body, fn);
        break;
      case 'try':
        walkStmts(s.body, fn);
        walkStmts(s.onError, fn);
        break;
      case 'if':
        walkStmts(s.then, fn);
        walkStmts(s.otherwise, fn);
        break;
    }
  }
}

/** Walks an expression tree recursively. */
export function walkExprs(expr: Expr | undefined, fn: (e: Expr) => void): void {
  if (!expr) return;
  fn(expr);
  switch (expr.kind) {
    case 'not':
    case 'neg':
      walkExprs(expr.operand, fn);
      break;
    case 'bin':
      walkExprs(expr.left, fn);
      walkExprs(expr.right, fn);
      break;
    case 'list':
      for (const item of expr.items) walkExprs(item, fn);
      break;
    case 'call':
      for (const arg of expr.args) walkExprs(arg, fn);
      break;
  }
}

/** True if any statement in `program` matches `pred`. */
export function hasStmt(program: Program, pred: (stmt: Stmt) => boolean): boolean {
  let found = false;
  walkStmts(program.body, (s) => {
    if (!found && pred(s)) found = true;
  });
  return found;
}

/** True if `program` contains any command matching `cmd`. */
export function hasCommand(program: Program, cmd: CommandName | readonly CommandName[]): boolean {
  const wanted = typeof cmd === 'string' ? [cmd] : cmd;
  return hasStmt(program, (s) => s.kind === 'command' && wanted.includes(s.command));
}

/** True if any expression inside `program` matches `pred`. */
export function hasExpr(program: Program, pred: (expr: Expr) => boolean): boolean {
  let found = false;
  const check = (e: Expr | undefined) => {
    if (found) return;
    walkExprs(e, (sub) => {
      if (!found && pred(sub)) found = true;
    });
  };
  walkStmts(program.body, (s) => {
    if (found) return;
    switch (s.kind) {
      case 'command':
        check(s.placeExpr);
        check(s.amount);
        check(s.value);
        break;
      case 'call':
        for (const a of s.args) check(a);
        break;
      case 'return':
        check(s.value);
        break;
      case 'repeat':
        check(s.count);
        break;
      case 'while':
        check(s.cond);
        break;
      case 'forEach':
        check(s.list);
        break;
      case 'if':
        check(s.cond);
        break;
      case 'set':
        check(s.value);
        break;
    }
  });
  return found;
}

/** Counts call sites (never the `function name(...)` definition header) for `funcName`. */
export function countCalls(program: Program, funcName: string): number {
  const target = funcName.toLowerCase();
  let count = 0;
  walkStmts(program.body, (s) => {
    if (s.kind === 'call' && s.name.toLowerCase() === target) {
      count += 1;
    }
    const checkExpr = (e: Expr | undefined) =>
      walkExprs(e, (sub) => {
        if (sub.kind === 'call' && sub.name.toLowerCase() === target) count += 1;
      });
    switch (s.kind) {
      case 'command':
        checkExpr(s.placeExpr);
        checkExpr(s.amount);
        checkExpr(s.value);
        break;
      case 'call':
        for (const a of s.args) checkExpr(a);
        break;
      case 'return':
        checkExpr(s.value);
        break;
      case 'repeat':
        checkExpr(s.count);
        break;
      case 'while':
        checkExpr(s.cond);
        break;
      case 'forEach':
        checkExpr(s.list);
        break;
      case 'if':
        checkExpr(s.cond);
        break;
      case 'set':
        checkExpr(s.value);
        break;
    }
  });
  return count;
}

/** Strips `# ...` line comments outside quotes (for non-AST target words like `gen-startup`). */
export function stripScriptComments(source: string): string {
  return source
    .split(/\r?\n/)
    .map((line) => {
      let quote: '"' | "'" | null = null;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (quote) {
          if (ch === '\\') i += 1;
          else if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '#') {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join('\n');
}

export interface AstScriptCheck {
  id: string;
  label: { ar: string; en: string };
  test: (program: Program, strippedSource: string) => boolean;
}

/** Grades a script-based work order via the parsed AST (comments are dropped by the lexer). */
export function gradeScriptOrder(
  buildingType: BuildingType,
  source: string,
  checks: ReadonlyArray<AstScriptCheck>,
): BuildingGradeResult {
  const stripped = stripScriptComments(source).trim();
  const parsed = stripped ? parseProgram(source) : null;
  const syntaxError =
    parsed && hasErrors(parsed.diagnostics)
      ? parsed.diagnostics.find((d) => d.severity === 'error')?.message ?? 'Syntax error'
      : undefined;
  const program = parsed?.program ?? null;
  const hasRealCode = Boolean(program && program.body.length > 0 && !syntaxError);
  const fixtures: FixtureResult[] = checks.map((c) => {
    const pass = Boolean(hasRealCode && program && c.test(program, stripped));
    return {
      id: c.id,
      label: c.label,
      isNight: false,
      batteryPercent: 80,
      startOn: false,
      expectedOn: true,
      actualOn: pass ? true : false,
      pass,
    };
  });
  const failedIds = fixtures.filter((f) => !f.pass).map((f) => f.id);
  return {
    ok: hasRealCode && !syntaxError && failedIds.length === 0,
    buildingType,
    syntaxError,
    unsupportedCommands: [],
    fixtures,
    failedIds,
  };
}
