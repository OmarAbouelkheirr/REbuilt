export * from './ast';
export * from './lexer';
export * from './parser';
export * from './interpreter';
export * from './arabic';

import type { Diagnostic } from './ast';
import { closestMatch, parseProgram, type ParseResult } from './parser';

export interface AnalyzeOptions {
  /** Place names this machine can reach (lower-case). */
  places?: string[];
  /**
   * Whether orders to people ("nadia.explore", "when nadia returns:") are allowed here.
   * false: machine and building code, where they are an error. Omitted: no check.
   */
  orders?: boolean;
}

/** Parses a program and checks place names against the world. */
export function analyzeProgram(source: string, opts: AnalyzeOptions = {}): ParseResult {
  const result = parseProgram(source);
  if (opts.orders === false && result.program.orders.length > 0) {
    for (const o of result.program.orders) {
      result.diagnostics.push({
        severity: 'error',
        line: o.line,
        from: o.from,
        to: Math.max(o.to, o.from + 1),
        message: `"${o.name}" is an order for Nadia. Write it in her orders: click Nadia, then "Give orders".`,
      });
    }
    result.diagnostics.sort((a, b) => a.line - b.line || a.from - b.from);
  }
  if (opts.places) {
    const known = new Set(opts.places);
    const extra: Diagnostic[] = [];
    for (const p of result.program.places) {
      if (p.name === '__cargo__' || known.has(p.name)) continue;
      const guess = closestMatch(p.name, opts.places, 3);
      extra.push({
        severity: 'error',
        line: p.line,
        from: p.from,
        to: Math.max(p.to, p.from + 1),
        message: guess
          ? `There's no place called "${p.name}". Did you mean "${guess}"?`
          : `There's no place called "${p.name}". Click a building or pile in the world to insert its name.`,
        fix: guess ? { label: `Change to "${guess}"`, replacement: guess } : undefined,
      });
    }
    result.diagnostics.push(...extra);
    result.diagnostics.sort((a, b) => a.line - b.line || a.from - b.from);
  }
  return result;
}

export function hasErrors(diags: Diagnostic[]): boolean {
  return diags.some((d) => d.severity === 'error');
}
