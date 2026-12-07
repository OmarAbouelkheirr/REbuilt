/**
 * Program cards: the first way the player writes code. Each card is exactly one line of REBOOT
 * Script, and a Repeat block is a `repeat …:` line with the cards indented under it, so cards and
 * text are always the same program. Sources that cards can't show (if, while, nesting) return null
 * and open in the text editor instead.
 */

export type CardVerb = 'go' | 'pick' | 'drop' | 'wait' | 'say';
export type CardResource = 'materials' | 'supplies';

export interface CardStep {
  verb: CardVerb;
  place?: string;
  resource?: CardResource;
  seconds?: number;
  text?: string;
}

export interface CardProgram {
  repeat: 'off' | 'times' | 'forever';
  times: number;
  steps: CardStep[];
}

export const VERB_LABEL: Record<CardVerb, string> = {
  go: 'Go to',
  pick: 'Pick up',
  drop: 'Drop all',
  wait: 'Wait',
  say: 'Say',
};

export function stepToLine(s: CardStep): string {
  switch (s.verb) {
    case 'go':
      return `go to ${s.place ?? 'hub'}`;
    case 'pick':
      return `pick up ${s.resource === 'supplies' ? 'food' : 'materials'}`;
    case 'drop':
      return 'drop all';
    case 'wait':
      return `wait ${s.seconds ?? 2} seconds`;
    case 'say':
      return `say "${(s.text ?? 'Hello').replace(/"/g, "'")}"`;
  }
}

export function cardsToSource(p: CardProgram): string {
  const body = p.steps.map(stepToLine);
  if (p.repeat === 'off') return body.join('\n');
  const head = p.repeat === 'forever' ? 'repeat forever:' : `repeat ${Math.max(1, p.times)} times:`;
  return [head, ...body.map((l) => `    ${l}`)].join('\n');
}

function lineToStep(line: string): CardStep | null {
  const t = line.trim().replace(/\s+/g, ' ');
  let m = /^go to (?:the )?(.+)$/i.exec(t);
  if (m) return { verb: 'go', place: m[1].toLowerCase() };
  m = /^pick up (materials|supplies|food)$/i.exec(t);
  if (m) return { verb: 'pick', resource: m[1].toLowerCase() === 'materials' ? 'materials' : 'supplies' };
  if (/^drop all$/i.test(t)) return { verb: 'drop' };
  m = /^wait (\d+) seconds?$/i.exec(t);
  if (m) return { verb: 'wait', seconds: Number(m[1]) };
  m = /^say "([^"]*)"$/i.exec(t);
  if (m) return { verb: 'say', text: m[1] };
  return null;
}

/** Reads source back into cards, or null when the program needs the text editor. */
export function sourceToCards(source: string): CardProgram | null {
  const lines = source.split('\n').filter((l) => l.trim() !== '' && !l.trim().startsWith('#'));
  const out: CardProgram = { repeat: 'off', times: 3, steps: [] };
  let body = lines;
  const head = lines[0] ? /^repeat\s+(forever|(\d+)\s+times?)\s*:$/i.exec(lines[0].trim()) : null;
  if (head) {
    if (lines[0].length - lines[0].trimStart().length !== 0) return null;
    out.repeat = head[1].toLowerCase() === 'forever' ? 'forever' : 'times';
    if (head[2]) out.times = Number(head[2]);
    body = lines.slice(1);
    if (body.some((l) => l.length - l.trimStart().length === 0)) return null;
  } else if (lines.some((l) => l.length - l.trimStart().length !== 0)) {
    return null;
  }
  for (const l of body) {
    const s = lineToStep(l);
    if (!s) return null;
    out.steps.push(s);
  }
  return out;
}

/** Which card a running line belongs to (1-based line in the generated source), or -1. */
export function lineToCardIndex(p: CardProgram, line: number): number {
  const i = p.repeat === 'off' ? line - 1 : line - 2;
  return i >= 0 && i < p.steps.length ? i : -1;
}
