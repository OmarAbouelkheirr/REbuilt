/**
 * REBOOT Script v0.1 — abstract syntax tree.
 * Pure TypeScript: no React or Three.js (enforced by ESLint).
 */

export type ConceptId =
  | 'sequence'
  | 'loops'
  | 'conditionals'
  | 'events'
  | 'variables'
  | 'functions'
  | 'lists'
  | 'errors'
  | 'messages';

export type ResourceKind = 'materials' | 'supplies' | 'repairKits';

export type Expr =
  | { kind: 'num'; value: number }
  | { kind: 'str'; value: string }
  | { kind: 'bool'; value: boolean }
  | { kind: 'var'; name: string }
  | { kind: 'cargo' }
  | { kind: 'batteryPercent' }
  | { kind: 'isNight' }
  | { kind: 'isDay' }
  /** Total stock of a resource, or the amount held by one place when `place` is set. */
  | { kind: 'stock'; resource: ResourceKind; place?: string }
  | { kind: 'placeState'; place: string; state: 'full' | 'empty' }
  | { kind: 'not'; operand: Expr }
  | { kind: 'neg'; operand: Expr }
  | { kind: 'bin'; op: BinaryOp; left: Expr; right: Expr }
  | { kind: 'list'; items: Expr[] }
  | { kind: 'call'; name: string; args: Expr[] };

export type BinaryOp = '+' | '-' | '*' | '/' | '>' | '<' | '>=' | '<=' | '=' | '!=' | 'and' | 'or';

export type CommandName =
  | 'goTo'
  | 'pickUp'
  | 'drop'
  | 'wait'
  | 'say'
  | 'craft'
  | 'route'
  | 'send'
  | 'turnOn'
  | 'turnOff'
  | 'explore';

export interface CommandStmt {
  kind: 'command';
  line: number;
  command: CommandName;
  /** Place name for goTo / route. */
  place?: string;
  /** Dynamic place expression (e.g. a variable or function parameter). */
  placeExpr?: Expr;
  resource?: ResourceKind;
  /** Amount for pickUp/drop; undefined means "as many as possible" / "all". */
  amount?: Expr;
  /** Seconds for wait, message for say. */
  value?: Expr;
}

export interface FuncDefStmt {
  kind: 'funcDef';
  line: number;
  name: string;
  params: string[];
  body: Stmt[];
}

export type Stmt =
  | CommandStmt
  | FuncDefStmt
  | { kind: 'call'; line: number; name: string; args: Expr[] }
  | { kind: 'return'; line: number; value?: Expr }
  | { kind: 'repeat'; line: number; count: Expr; body: Stmt[] }
  | { kind: 'forever'; line: number; body: Stmt[] }
  | { kind: 'while'; line: number; cond: Expr; body: Stmt[] }
  | { kind: 'forEach'; line: number; item: string; list: Expr; body: Stmt[] }
  | { kind: 'try'; line: number; body: Stmt[]; onError: Stmt[] }
  | { kind: 'when'; line: number; message: string; body: Stmt[] }
  | { kind: 'if'; line: number; cond: Expr; then: Stmt[]; otherwise: Stmt[] }
  | { kind: 'set'; line: number; name: string; value: Expr }
  | { kind: 'stop'; line: number };

export interface Program {
  body: Stmt[];
  /** Concepts used by this program (for Library progress and gentle gating). */
  concepts: Set<ConceptId>;
  /** Variables assigned anywhere in the program. */
  variables: Set<string>;
  /** Functions defined in the program (by lowercase name). */
  functions: Map<string, FuncDefStmt>;
  /** Places referenced anywhere in the program (validated against the world). */
  places: Array<{ name: string; line: number; from: number; to: number }>;
  /** Orders to people ("nadia.explore", "when nadia returns"): only valid in Nadia's own orders. */
  orders: Array<{ name: string; line: number; from: number; to: number }>;
}

export type Severity = 'error' | 'warning' | 'info';

export interface Diagnostic {
  severity: Severity;
  /** 1-based line number. */
  line: number;
  /** 0-based column range within the line (end exclusive). */
  from: number;
  to: number;
  message: string;
  /** Optional quick fix: replace [from, to) on the line with `replacement`. */
  fix?: { label: string; replacement: string };
}
