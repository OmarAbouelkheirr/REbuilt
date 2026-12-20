import { describe, expect, it } from 'vitest';
import { OPENING_FILM } from '../../src/game/cinematic/opening';
import { MISSIONS } from '../../src/game/content/missions';
import catalog from '../../src/game/content/voice/hubVoiceLines.json';

type VoiceLine = { id: string; en: string; ar: string; enSpeech?: string; arSpeech?: string };
const lines = catalog.lines as VoiceLine[];
const byId = new Map(lines.map((l) => [l.id, l]));

/** Every HUB line the game shows, under the id its voice clip uses. */
function gameHubLines(): Array<{ id: string; text: string }> {
  const out: Array<{ id: string; text: string }> = [];
  OPENING_FILM.captions
    .filter((c) => c.speaker === 'hub')
    .forEach((c, i) => out.push({ id: `opening.${i + 1}`, text: c.text }));
  for (const mission of MISSIONS) {
    for (const section of ['intro', 'outro'] as const) {
      mission[section]
        .filter((d) => d.speaker === 'hub')
        .forEach((d, i) => out.push({ id: `${mission.id}.${section}.${i + 1}`, text: d.text }));
    }
  }
  return out;
}

describe('HUB voice line catalog', () => {
  it('has a unique id per line', () => {
    expect(byId.size).toBe(lines.length);
  });

  it('covers every HUB line in the story with the same English text', () => {
    const game = gameHubLines();
    expect(game.length).toBeGreaterThan(0);
    for (const { id, text } of game) {
      expect(byId.get(id)?.en, `catalog entry ${id}`).toBe(text);
    }
  });

  it('has no story entries the game no longer shows', () => {
    const gameIds = new Set(gameHubLines().map((l) => l.id));
    const stale = lines.filter((l) => !l.id.startsWith('nudge.') && !gameIds.has(l.id)).map((l) => l.id);
    expect(stale).toEqual([]);
  });

  it('has Arabic text for every line, and speech overrides only where text differs', () => {
    for (const line of lines) {
      expect(line.ar.trim(), `${line.id} ar`).not.toBe('');
      expect(line.ar, `${line.id} ar is Arabic`).toMatch(/[\u0600-\u06FF]/);
      if (line.enSpeech !== undefined) expect(line.enSpeech).not.toBe(line.en);
      if (line.arSpeech !== undefined) expect(line.arSpeech).not.toBe(line.ar);
    }
  });

  it('keeps symbols that TTS reads badly out of the spoken text', () => {
    for (const line of lines) {
      for (const lang of ['en', 'ar'] as const) {
        const spoken = line[`${lang}Speech`] ?? line[lang];
        expect(spoken, `${lang}:${line.id}`).not.toMatch(/[→←[\]]|\([A-Z]\)/);
      }
    }
  });

  it('has one entry per proactive nudge reason', () => {
    const nudges = lines.filter((l) => l.id.startsWith('nudge.')).map((l) => l.id.slice('nudge.'.length));
    expect(nudges.sort()).toEqual([
      'idle_in_lesson',
      'no_progress_runs',
      'repeated_error',
      'unchanged_failed_run',
    ]);
  });
});
