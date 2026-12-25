// Turns the spoken script into the presenter notes: node scripts/presentation-say.mjs
// Reads docs/plans/presentation-script.md and writes src/presentation/say.ts.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const md = readFileSync(new URL('docs/plans/presentation-script.md', root), 'utf8').replace(/\r\n/g, '\n');
const say = {};
let section = 0;
let key = null;
for (const raw of md.split('\n')) {
  const line = raw.trim();
  const h2 = /^## (?:(\d+)\.)?/.exec(line);
  if (h2) {
    section = Number(h2[1] ?? 0);
    key = null;
    continue;
  }
  if (!section || !line || line === '---') continue;
  const head = /^\*\*(.+?)\*\*$/.exec(line);
  if (head) say[(key = `${section}/${head[1].replace(/`/g, '')}`)] = [];
  else if (key) say[key].push(line.replace(/`/g, ''));
}
const body = Object.entries(say)
  .map(([k, v]) => `  ${JSON.stringify(k)}: [\n${v.map((l) => `    ${JSON.stringify(l)},`).join('\n')}\n  ],`)
  .join('\n');
writeFileSync(
  new URL('src/presentation/say.ts', root),
  `/** Generated from docs/plans/presentation-script.md by scripts/presentation-say.mjs. Do not edit by hand. */\nexport const SAY: Record<string, string[]> = {\n${body}\n};\n`,
);
console.log(`${Object.keys(say).length} slides`);
