import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const RTL_CSS_PATH = resolve(ROOT, 'src/game/ui/styles/rtl.css');
const GAME_APP_PATH = resolve(ROOT, 'src/game/GameApp.tsx');
const CAIRO_FONT_PATH = resolve(ROOT, 'src/game/ui/fonts/cairo-arabic.woff2');
const CAIRO_LICENSE_PATH = resolve(ROOT, 'src/game/ui/fonts/CAIRO_LICENSE.txt');

/** Split a selector list on top-level commas (ignoring commas inside :where(...), :is(...), [...]). */
function splitTopLevelCommas(input: string): string[] {
  const parts: string[] = [];
  let depthParen = 0;
  let depthBracket = 0;
  let start = 0;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === '(') depthParen++;
    else if (ch === ')') depthParen = Math.max(0, depthParen - 1);
    else if (ch === '[') depthBracket++;
    else if (ch === ']') depthBracket = Math.max(0, depthBracket - 1);
    else if (ch === ',' && depthParen === 0 && depthBracket === 0) {
      parts.push(input.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = input.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

/**
 * Recursively extract all style-rule selectors from a CSS block,
 * descending into conditional group rules (@media, @supports, @layer, @container)
 * and skipping @font-face declarations.
 */
function extractStyleSelectors(css: string): { selectors: string[]; disallowedAtRules: string[] } {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors: string[] = [];
  const disallowedAtRules: string[] = [];

  let i = 0;
  const n = clean.length;

  const findMatchingBrace = (openIdx: number): number => {
    let depth = 0;
    for (let j = openIdx; j < n; j++) {
      if (clean[j] === '{') depth++;
      else if (clean[j] === '}') {
        depth--;
        if (depth === 0) return j;
      }
    }
    return n - 1;
  };

  while (i < n) {
    while (i < n && /\s/.test(clean[i])) i++;
    if (i >= n) break;

    const nextBrace = clean.indexOf('{', i);
    const nextSemi = clean.indexOf(';', i);

    if (nextSemi !== -1 && (nextBrace === -1 || nextSemi < nextBrace)) {
      // Statement at-rule like @charset or @import
      const stmt = clean.slice(i, nextSemi).trim();
      if (stmt.startsWith('@')) disallowedAtRules.push(stmt);
      i = nextSemi + 1;
      continue;
    }

    if (nextBrace === -1) break;

    const prelude = clean.slice(i, nextBrace).trim();
    const closeBrace = findMatchingBrace(nextBrace);
    const body = clean.slice(nextBrace + 1, closeBrace);

    if (prelude.startsWith('@')) {
      const atName = prelude.slice(1).split(/[\s(]/)[0].toLowerCase();
      if (atName === 'font-face') {
        // Allowed outside html.is-rtl
      } else if (['media', 'supports', 'layer', 'container'].includes(atName)) {
        const inner = extractStyleSelectors(body);
        selectors.push(...inner.selectors);
        disallowedAtRules.push(...inner.disallowedAtRules);
      } else {
        disallowedAtRules.push(prelude);
      }
    } else if (prelude) {
      selectors.push(...splitTopLevelCommas(prelude));
    }

    i = closeBrace + 1;
  }

  return { selectors, disallowedAtRules };
}

describe('i18n rtl.css isolation & local Cairo font', () => {
  it('ships local Cairo Arabic variable woff2 font and OFL license', () => {
    expect(existsSync(CAIRO_FONT_PATH), 'cairo-arabic.woff2 must exist').toBe(true);
    expect(statSync(CAIRO_FONT_PATH).size).toBeGreaterThan(10_000);
    expect(existsSync(CAIRO_LICENSE_PATH), 'CAIRO_LICENSE.txt must exist').toBe(true);
    expect(readFileSync(CAIRO_LICENSE_PATH, 'utf8')).toContain('SIL OPEN FONT LICENSE');
  });

  it('resolves every @font-face url() in rtl.css to an existing local font file with no network URLs', () => {
    const css = readFileSync(RTL_CSS_PATH, 'utf8');
    const urlMatches = [...css.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)];
    expect(urlMatches.length).toBeGreaterThan(0);

    for (const [, rawUrl] of urlMatches) {
      expect(rawUrl).not.toMatch(/^https?:\/\//i);
      const resolved = resolve(dirname(RTL_CSS_PATH), rawUrl);
      expect(existsSync(resolved), `Font file referenced by rtl.css is missing: ${rawUrl}`).toBe(true);
    }
  });

  it('scopes every style rule in rtl.css (including inside @media) under html.is-rtl', () => {
    const css = readFileSync(RTL_CSS_PATH, 'utf8');
    const { selectors, disallowedAtRules } = extractStyleSelectors(css);

    expect(disallowedAtRules).toEqual([]);
    expect(selectors.length).toBeGreaterThan(0);

    const unscoped = selectors.filter((sel) => !/^html(?:\.is-rtl|:where\(\.is-rtl\))(?:[\s.:[>+~,#]|$)/.test(sel));
    expect(unscoped, `Unscoped selectors found in rtl.css:\n${unscoped.join('\n')}`).toEqual([]);
  });

  it('imports rtl.css once in GameApp.tsx after game.css', () => {
    const app = readFileSync(GAME_APP_PATH, 'utf8');
    const gameIdx = app.indexOf("import './ui/styles/game.css';");
    const rtlIdx = app.indexOf("import './ui/styles/rtl.css';");
    expect(gameIdx).toBeGreaterThan(-1);
    expect(rtlIdx).toBeGreaterThan(gameIdx);
    expect(app.match(/rtl\.css/g)?.length).toBe(1);
  });
});
