// Turns the spoken scripts into the presenter notes: node scripts/presentation-say.mjs
// Reads the full and the short script in docs/plans and writes say.ts and sayShort.ts in src/presentation.
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);

function convert(from, to, name) {
  const md = readFileSync(new URL(from, root), 'utf8').replace(/\r\n/g, '\n');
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
    .map(
      ([k, v]) => `  ${JSON.stringify(k)}: [\n${v.map((l) => `    ${JSON.stringify(l)},`).join('\n')}\n  ],`,
    )
    .join('\n');
  writeFileSync(
    new URL(to, root),
    `/** Generated from ${from} by scripts/presentation-say.mjs. Do not edit by hand. */\nexport const ${name}: Record<string, string[]> = {\n${body}\n};\n`,
  );
  console.log(`${to}: ${Object.keys(say).length} slides`);
}

convert('docs/plans/presentation-script.md', 'src/presentation/say.ts', 'SAY');
convert('docs/plans/presentation-script-short.md', 'src/presentation/sayShort.ts', 'SAY_SHORT');
