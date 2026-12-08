import { describe, expect, it } from 'vitest';
import { parseProgram } from '../../src/script';
import { libraryEntry } from '../../src/game/content/library';
import { TOOLBOX, toolExample } from '../../src/game/content/toolbox';

describe('code toolbox', () => {
  it.each(TOOLBOX.map((t) => [t.id, t] as const))('%s parses without errors', (_id, item) => {
    const { diagnostics } = parseProgram(toolExample(item));
    expect(diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
  });

  it('only links to Library pages and unlocks that exist', () => {
    for (const t of TOOLBOX) {
      if (t.page) expect(libraryEntry(t.page), `${t.id} page`).toBeTruthy();
      if (t.unlock) expect(libraryEntry(t.unlock), `${t.id} unlock`).toBeTruthy();
    }
  });
});
