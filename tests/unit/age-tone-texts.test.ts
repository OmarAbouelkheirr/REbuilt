import { afterEach, describe, expect, it } from 'vitest';
import { MISSIONS } from '../../src/game/content/missions';
import { WORK_ORDER_AGE_TONES } from '../../src/game/content/workOrderAgeTones';
import {
  getWorkOrderFallbackText,
  LAMP_NIGHT_ORDER,
  WORK_ORDER_TEMPLATES,
} from '../../src/game/content/workOrders';
import {
  AGE_BANDS,
  setAgeBand,
  setLocale,
  translateMessage,
} from '../../src/game/i18n';
import {
  missionBriefGoal,
  missionBriefProblem,
  missionIntroText,
  objectiveText,
  requestText,
} from '../../src/game/i18n/content';

afterEach(() => {
  setAgeBand(null);
  setLocale('en');
});

describe('age-adapted in-game texts (missions, objectives, work orders)', () => {
  it('provides distinct phrasing across all 4 age bands for every chapter brief and intro in EN and AR', () => {
    for (const locale of ['en', 'ar-EG'] as const) {
      setLocale(locale);
      for (const m of MISSIONS) {
        const problems = new Set<string>();
        const goals = new Set<string>();
        const intros = new Set<string>();

        for (const band of AGE_BANDS) {
          setAgeBand(band);
          const p = missionBriefProblem(m.id, m.brief.problem);
          const g = missionBriefGoal(m.id, m.brief.goal);
          const intro = missionIntroText(m.id, 0, m.intro[0]?.text ?? '');

          expect(p.trim().length, `${locale} mission.${m.id}.brief.problem@${band}`).toBeGreaterThan(0);
          expect(g.trim().length, `${locale} mission.${m.id}.brief.goal@${band}`).toBeGreaterThan(0);
          expect(intro.trim().length, `${locale} mission.${m.id}.intro.0@${band}`).toBeGreaterThan(0);

          problems.add(p);
          goals.add(g);
          intros.add(intro);
        }

        expect(problems.size, `${locale} mission.${m.id}.brief.problem should differ by age`).toBe(4);
        expect(goals.size, `${locale} mission.${m.id}.brief.goal should differ by age`).toBe(4);
        expect(intros.size, `${locale} mission.${m.id}.intro.0 should differ by age`).toBe(4);
      }
    }
  });

  it('provides distinct phrasing across all 4 age bands for every campaign objective in EN and AR', () => {
    for (const locale of ['en', 'ar-EG'] as const) {
      setLocale(locale);
      for (const m of MISSIONS) {
        for (const obj of m.objectives) {
          const texts = new Set<string>();
          for (const band of AGE_BANDS) {
            setAgeBand(band);
            const txt = objectiveText(obj.id, obj.text);
            expect(txt.trim().length, `${locale} obj.${obj.id}@${band}`).toBeGreaterThan(0);
            texts.add(txt);
          }
          expect(texts.size, `${locale} objective ${obj.id} should have 4 distinct age phrasings`).toBe(4);
        }
      }
    }
  });

  it('adapts side requests and translateMessage when age band changes and falls back cleanly when null', () => {
    setLocale('ar-EG');
    setAgeBand(null);
    const defaultCart2 = requestText('cart2', 'fallback');
    setAgeBand('under_10');
    const kidCart2 = requestText('cart2', 'fallback');
    setAgeBand('18_plus');
    const adultCart2 = requestText('cart2', 'fallback');

    expect(kidCart2).not.toBe(adultCart2);
    expect(defaultCart2.length).toBeGreaterThan(0);

    setLocale('en');
    setAgeBand('under_10');
    const kidIntro = translateMessage('fallback', 'mission.1.intro.0');
    setAgeBand('18_plus');
    const adultIntro = translateMessage('fallback', 'mission.1.intro.0');
    expect(kidIntro).not.toBe(adultIntro);
    expect(kidIntro).not.toBe('fallback');
    expect(adultIntro).not.toBe('fallback');

    setAgeBand(null);
    expect(translateMessage('fallback', 'mission.1.intro.0')).toBe('fallback');
  });

  it('covers every work-order template with 4 distinct age phrasings in both AR and EN', () => {
    for (const tpl of WORK_ORDER_TEMPLATES) {
      expect(WORK_ORDER_AGE_TONES[tpl.id], `WORK_ORDER_AGE_TONES missing ${tpl.id}`).toBeDefined();
      for (const locale of ['ar', 'en'] as const) {
        const seen = new Set<string>();
        for (const band of AGE_BANDS) {
          const line = getWorkOrderFallbackText(tpl, 'blocks', locale, band);
          expect(line.trim().length, `workOrder ${tpl.id} ${locale}@${band}`).toBeGreaterThan(0);
          seen.add(line);
        }
        expect(seen.size, `workOrder ${tpl.id} (${locale}) should have 4 distinct age phrasings`).toBe(4);
      }
    }

    // Legacy fallback when ageBand is null/omitted remains intact.
    expect(getWorkOrderFallbackText(LAMP_NIGHT_ORDER, 'kid', 'en', null)).toBe(LAMP_NIGHT_ORDER.fallback.kid.en);
    expect(getWorkOrderFallbackText(LAMP_NIGHT_ORDER, 'coder', 'ar', null)).toBe(LAMP_NIGHT_ORDER.fallback.adult.ar);
  });
});
