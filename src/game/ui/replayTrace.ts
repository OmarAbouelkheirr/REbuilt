export interface TraceStep {
  /** 1-based source line. */
  line: number;
  /** Place the machine is heading to after this line, if it moves. */
  place?: string;
  /** Jumped back to the top of a loop. */
  loopBack?: boolean;
}

/**
 * Line-by-line trace of a simple program (sequences and repeat blocks), for the Library replay.
 * It is a teaching animation, not the interpreter: it shows the order lines run in.
 */
export function traceProgram(code: string, maxSteps = 40): TraceStep[] {
  const lines = code.split('\n');
  const steps: TraceStep[] = [];
  const indentOf = (s: string) => s.length - s.trimStart().length;
  const isCode = (s: string) => s.trim() !== '' && !s.trim().startsWith('#');

  function runBlock(start: number, end: number): void {
    let i = start;
    while (i < end && steps.length < maxSteps) {
      const raw = lines[i];
      if (!isCode(raw)) {
        i++;
        continue;
      }
      const text = raw.trim();
      const rep = /^repeat\s+(forever|(\d+)\s+times?)\s*:$/i.exec(text);
      if (rep) {
        const ind = indentOf(raw);
        let bodyEnd = i + 1;
        while (bodyEnd < lines.length && (!isCode(lines[bodyEnd]) || indentOf(lines[bodyEnd]) > ind))
          bodyEnd++;
        const times = rep[1].toLowerCase() === 'forever' ? Infinity : Number(rep[2]);
        for (let n = 0; n < times && steps.length < maxSteps; n++) {
          steps.push({ line: i + 1, loopBack: n > 0 });
          runBlock(i + 1, bodyEnd);
        }
        i = bodyEnd;
        continue;
      }
      const go = /^(?:go|move|drive|travel|head|return|walk)\s+(?:back\s+)?to\s+(?:the\s+)?(.+)$/i.exec(text);
      steps.push({ line: i + 1, place: go?.[1] });
      i++;
    }
  }
  runBlock(0, lines.length);
  return steps;
}
