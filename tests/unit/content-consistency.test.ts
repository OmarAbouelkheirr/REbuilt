import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LIBRARY } from '../../src/game/content/library';
import { MISSIONS } from '../../src/game/content/missions';
import { CHAPTER_PRESETS } from '../../src/game/session';

/** Matches chapter references >= 10 (e.g. "Chapter 10", "Chapter 11", "Ch 10", "Ch. 12"). */
const CHAPTER_OVER_9 = /\b(?:Chapter|Ch\.?)\s*(?:1\d|[2-9]\d)\b/i;

function collectPlayerVisibleTexts(): Array<{ source: string; text: string }> {
  const out: Array<{ source: string; text: string }> = [];

  for (const m of MISSIONS) {
    out.push({ source: `mission:${m.id}:act`, text: m.act });
    out.push({ source: `mission:${m.id}:title`, text: m.title });
    out.push({ source: `mission:${m.id}:pitch`, text: m.pitch });
    out.push({ source: `mission:${m.id}:brief`, text: `${m.brief.problem} ${m.brief.goal} ${m.brief.learn}` });
    for (const d of [...m.intro, ...m.outro]) out.push({ source: `mission:${m.id}:dialogue`, text: d.text });
    for (const o of m.objectives) {
      out.push({ source: `mission:${m.id}:${o.id}:text`, text: o.text });
      if (o.howTo) out.push({ source: `mission:${m.id}:${o.id}:howTo`, text: o.howTo });
      for (const h of o.hints) out.push({ source: `mission:${m.id}:${o.id}:hint`, text: h });
    }
  }

  for (const page of LIBRARY) {
    out.push({ source: `library:${page.id}:source`, text: page.source });
    out.push({ source: `library:${page.id}:title`, text: page.title });
    out.push({ source: `library:${page.id}:summary`, text: page.summary });
    for (const b of page.body) out.push({ source: `library:${page.id}:body`, text: b });
  }

  for (const preset of CHAPTER_PRESETS) {
    out.push({ source: `preset:${preset.id}:label`, text: preset.label });
    out.push({ source: `preset:${preset.id}:desc`, text: preset.desc });
  }

  const voiceDir = join(process.cwd(), 'src/game/content/voice');
  for (const file of readdirSync(voiceDir).filter((f) => f.endsWith('.json'))) {
    const raw = readFileSync(join(voiceDir, file), 'utf8');
    out.push({ source: `voice:${file}`, text: raw });
  }

  const panelsSrc = readFileSync(join(process.cwd(), 'src/game/ui/panels/Panels.tsx'), 'utf8');
  out.push({ source: 'Panels.tsx', text: panelsSrc });

  return out;
}

describe('content consistency (9-chapter campaign)', () => {
  it('has exactly 9 campaign chapters', () => {
    expect(MISSIONS.map((m) => m.id)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  });

  it('never mentions a chapter number above 9 in player-visible text', () => {
    const hits = collectPlayerVisibleTexts()
      .filter((entry) => CHAPTER_OVER_9.test(entry.text))
      .map((entry) => `${entry.source}: ${entry.text.match(CHAPTER_OVER_9)?.[0]}`);
    expect(hits).toEqual([]);
  });

  it('uses the clean Chapter 8 title without Messages', () => {
    const ch8 = MISSIONS.find((m) => m.id === '8');
    expect(ch8?.title).toBe('Radio Tower (Encoding)');
  });
});
