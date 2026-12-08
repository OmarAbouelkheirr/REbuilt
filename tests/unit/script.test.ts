import { describe, expect, it } from 'vitest';
import {
  analyzeProgram,
  parseProgram,
  ScriptRuntime,
  type ActionRequest,
  type ActionStatus,
  type ScriptHost,
} from '../../src/script';

class FakeHost implements ScriptHost {
  log: ActionRequest[] = [];
  cargo = 0;
  stock = 0;
  capacity = 6;
  pending: ActionRequest | null = null;
  startAction(req: ActionRequest) {
    if (req.command === 'goTo' && req.place === 'nowhere')
      return { ok: false as const, message: 'no such place' };
    this.log.push(req);
    this.pending = req;
    return { ok: true as const };
  }
  actionStatus(): ActionStatus {
    const r = this.pending;
    this.pending = null;
    if (r?.command === 'pickUp') this.cargo = 2;
    if (r?.command === 'drop') {
      if (this.stock + this.cargo > this.capacity) return { failed: 'storage is full' };
      this.stock += this.cargo;
      this.cargo = 0;
    }
    return 'done';
  }
  sense(e: Parameters<ScriptHost['sense']>[0]) {
    if (e.kind === 'cargo') return this.cargo;
    if (e.kind === 'stock') return this.stock;
    return e.state === 'full' ? this.stock >= this.capacity : this.stock === 0;
  }
  snapshot() {
    return { x: 0, z: 0, cargo: this.cargo, cargoKind: null, target: null };
  }
}

function run(source: string, host = new FakeHost(), ticks = 500) {
  const { program, diagnostics } = parseProgram(source);
  expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  const rt = new ScriptRuntime(program);
  for (let i = 0; i < ticks && !rt.finished; i++) rt.tick(host);
  return { rt, host };
}

describe('REBOOT Script parser', () => {
  it('parses a sequence with forgiving synonyms and articles', () => {
    const { program, diagnostics } = parseProgram(
      'go to the scrap pile\nload materials\nmove to Central Hub\ndrop all\nwait 2 seconds\nsay "done"',
    );
    expect(diagnostics).toEqual([]);
    expect(program.body.map((s) => (s.kind === 'command' ? s.command : s.kind))).toEqual([
      'goTo',
      'pickUp',
      'goTo',
      'drop',
      'wait',
      'say',
    ]);
    expect(program.places.map((p) => p.name)).toEqual(['scrap pile', 'central hub']);
    expect(program.concepts.has('sequence')).toBe(true);
  });

  it('suggests a quick fix for common typos', () => {
    const { diagnostics } = parseProgram('pickup materials');
    expect(diagnostics[0].message).toContain('Did you mean "pick up"');
    expect(diagnostics[0].fix?.replacement).toBe('pick up');
  });

  it('reports a missing colon with a fix and missing "times"', () => {
    const a = parseProgram('repeat 3 times\n    go to hub');
    expect(a.diagnostics[0].message).toContain('Add a ":"');
    const b = parseProgram('repeat 3:\n    go to hub');
    expect(b.diagnostics[0].message).toContain('"times"');
  });

  it('flags unknown places with a suggestion', () => {
    const { diagnostics } = analyzeProgram('go to scrap pil', { places: ['scrap pile', 'hub'] });
    expect(diagnostics[0].message).toContain('Did you mean "scrap pile"');
  });

  it('explains drop with a destination', () => {
    const { diagnostics } = parseProgram('drop materials at hub');
    expect(diagnostics[0].message).toContain('go to hub');
  });

  it('parses while with place state and if/else chains', () => {
    const { program, diagnostics } = parseProgram(
      'set trips to 0\nwhile storage is not full:\n    if cargo is empty:\n        pick up\n    else if trips > 3:\n        stop\n    else:\n        drop all\n    set trips to trips + 1',
    );
    expect(diagnostics).toEqual([]);
    expect(program.concepts).toEqual(new Set(['variables', 'loops', 'conditionals', 'sequence']));
  });

  it('rejects unknown variables used as values', () => {
    const { diagnostics } = parseProgram('wait tripz');
    expect(diagnostics[0].severity).toBe('error');
  });

  it('teaches that unknown commands report clear diagnostics', () => {
    const { diagnostics } = parseProgram('teleport hub');
    expect(diagnostics[0].severity).toBe('error');
  });

  it('parses and runs lists with for each loops', () => {
    const src =
      'set piles to ["scrap pile", "east scrap pile"]\nfor each p in piles:\n    go to p\n    pick up materials';
    const { program, diagnostics } = parseProgram(src);
    expect(diagnostics).toEqual([]);
    expect(program.concepts.has('lists')).toBe(true);
    const { rt, host } = run(src);
    expect(rt.status).toBe('done');
    expect(host.log.map((a) => `${a.command}:${a.place ?? ''}`)).toEqual([
      'goTo:scrap pile',
      'pickUp:',
      'goTo:east scrap pile',
      'pickUp:',
    ]);
  });

  it('catches runtime failures with try / on error without crashing', () => {
    const src = 'try:\n    go to nowhere\non error:\n    go to hub';
    const { program, diagnostics } = parseProgram(src);
    expect(diagnostics).toEqual([]);
    expect(program.concepts.has('errors')).toBe(true);
    const { rt, host } = run(src);
    expect(rt.status).toBe('done');
    expect(host.log.map((a) => `${a.command}:${a.place ?? ''}`)).toEqual(['goTo:hub']);
  });

  it('parses send and triggers when message handlers', () => {
    const src = 'send "need food"\nwhen message "need food":\n    go to supply cache';
    const { program, diagnostics } = parseProgram(src);
    expect(diagnostics).toEqual([]);
    expect(program.concepts.has('messages')).toBe(true);
    const { rt, host } = run(src);
    expect(rt.status).toBe('done');
    expect(rt.triggerMessage('need food')).toBe(true);
    for (let i = 0; i < 20 && !rt.finished; i++) rt.tick(host);
    expect(host.log.map((a) => `${a.command}:${a.place ?? ''}`)).toContain('goTo:supply cache');
  });

  it('parses and runs functions with parameters, variable places, and return values', () => {
    const src = [
      'function pick_store():',
      '    if storage is full:',
      '        return "warehouse"',
      '    else:',
      '        return "hub"',
      'function haul(source, dest):',
      '    go to source',
      '    pick up materials',
      '    go to dest',
      '    drop all',
      'set target to pick_store()',
      'haul("scrap pile", target)',
    ].join('\n');
    const { program, diagnostics } = parseProgram(src);
    expect(diagnostics).toEqual([]);
    expect(program.concepts.has('functions')).toBe(true);
    const { rt, host } = run(src);
    expect(rt.status).toBe('done');
    expect(rt.vars.get('target')).toBe('hub');
    expect(host.log.map((a) => `${a.command}:${a.place ?? ''}`)).toEqual([
      'goTo:scrap pile',
      'pickUp:',
      'goTo:hub',
      'drop:',
    ]);
  });

  it('parses building commands (craft and route output to)', () => {
    const { program, diagnostics } = parseProgram(
      'if materials > 5:\n    craft repair kit\n    route output to warehouse',
    );
    expect(diagnostics).toEqual([]);
    expect(program.body[0].kind).toBe('if');
  });
});

describe('REBOOT Script runtime', () => {
  it('runs repeat N times as a loop of actions', () => {
    const { rt, host } = run('repeat 3 times:\n    pick up materials\n    drop all');
    expect(rt.status).toBe('done');
    expect(host.log.map((a) => a.command)).toEqual(['pickUp', 'drop', 'pickUp', 'drop', 'pickUp', 'drop']);
    expect(host.stock).toBe(6);
  });

  it('stops with a readable error when an action fails', () => {
    const { rt } = run('repeat 5 times:\n    pick up materials\n    drop all');
    expect(rt.status).toBe('error');
    expect(rt.error).toEqual({ line: 3, message: 'storage is full' });
    expect(rt.history[rt.history.length - 1].result).toBe('failed: storage is full');
  });

  it('while loops re-check their condition', () => {
    const { rt, host } = run('while storage is not full:\n    pick up\n    drop all');
    expect(rt.status).toBe('done');
    expect(host.stock).toBe(6);
  });

  it('keeps repeat forever from freezing when it has no actions', () => {
    const { program } = parseProgram('set x to 0\nrepeat forever:\n    set x to x + 1');
    const rt = new ScriptRuntime(program);
    rt.tick(new FakeHost());
    expect(rt.spinning).toBe(true);
    expect(rt.status).toBe('running');
  });

  it('steps one statement at a time and keeps a bounded history', () => {
    const { program } = parseProgram('set n to 1\nset n to n + 1\nset n to n * 5');
    const rt = new ScriptRuntime(program);
    const host = new FakeHost();
    rt.stepBudget = 1;
    rt.tick(host);
    expect(rt.vars.get('n')).toBe(1);
    expect(rt.heldAtBoundary).toBe(true);
    expect(rt.currentLine).toBe(2);
    rt.stepBudget = 1;
    rt.tick(host);
    expect(rt.vars.get('n')).toBe(2);
    rt.stepBudget = null;
    rt.tick(host);
    expect(rt.vars.get('n')).toBe(10);
    expect(rt.history.map((h) => h.line)).toEqual([1, 2, 3]);
    expect(rt.history[1].vars).toEqual({ n: 2 });
  });

  it('reports runtime errors such as unknown places from the world', () => {
    const { rt } = run('go to nowhere');
    expect(rt.error?.message).toBe('no such place');
  });
});
