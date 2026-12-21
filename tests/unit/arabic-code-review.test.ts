import { describe, expect, it } from 'vitest';
import {
  parseProgram,
  toArabic,
  toEnglish,
  translatePlaceToArabic,
  translatePlaceToEnglish,
} from '../../src/script';
import { SHIPPED_COMMENTS } from '../../src/script/arabic/comments';
import { localizeArabicCodeProse } from '../../src/game/i18n/arabicProse';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { buildTerrainOracle } from '../../src/game/terrain';
import { watchResult, watchValue } from '../../src/game/ui/terminals/watchText';

describe('Arabic code: found in the visual review', () => {
  it('names a numbered building site naturally, both ways', () => {
    expect(translatePlaceToArabic('solar 2 site')).toBe('موقع ألواح 2');
    expect(translatePlaceToEnglish('موقع ألواح 2')).toBe('solar 2 site');
  });

  it('accepts the everyday words for materials without breaking scrap places', () => {
    expect(toEnglish('شيل خردة')).toBe('pick up materials');
    expect(toEnglish('روح خردة الطريق')).toBe('go to roadside scrap');
    expect(toEnglish('لو كومة الخردة فاضية:')).toBe('if scrap pile is empty:');
    expect(toEnglish('لو خردة الطريق فاضية:')).toBe('if roadside scrap is empty:');
  });

  it('shows shipped comments in Arabic and restores them exactly', () => {
    for (const [en] of SHIPPED_COMMENTS) {
      const ar = toArabic(`    ${en}`);
      expect(ar, en).not.toMatch(/[A-Za-z]/);
      expect(toEnglish(ar)).toBe(`    ${en}`);
    }
    expect(toArabic('# Shelter control')).toBe('# التحكم في المأوى');
    expect(toEnglish('# التحكم في المأوى')).toBe('# Shelter control');
    expect(toEnglish(toArabic('# my own note'))).toBe('# my own note');
  });

  it('keeps the inputs of a call quoted in prose', () => {
    expect(localizeArabicCodeProse('طوّر الدالة لـ haul(source, dest) عشان')).toContain('انقل(من_فين، على_فين)');
    expect(localizeArabicCodeProse('نزّل كله (drop all)')).toBe('نزّل كله');
  });

  it('translates building status text only when it is one the game writes', () => {
    expect(toArabic('say "Water Pump OK"')).toBe('قول "مضخة المياه تمام"');
    expect(toEnglish('قول "مضخة المياه تمام"')).toBe('say "Water Pump OK"');
    expect(toArabic('say "We are OK"')).toBe('say "We are OK"'.replace('say', 'قول'));
  });

  it('shows values and results in the watch panel in Arabic', () => {
    expect(watchValue(['scrap pile', 'hub'], 'ar')).toBe('[كومة الخردة، المركز]');
    expect(watchValue(['scrap pile', 'hub'], 'en')).toBe('[scrap pile, hub]');
    expect(watchResult('call haul(scrap pile, hub)', 'ar')).toBe('نداء انقل(كومة الخردة، المركز)');
    expect(watchResult('piles = [scrap pile, hub]', 'ar')).toBe('الأكوام = [كومة الخردة، المركز]');
    expect(watchResult('defined haul(source, dest)', 'ar')).toBe('اتعرّفت انقل(من_فين، على_فين)');
    expect(watchResult('false: loop ends', 'en')).toBe('false: loop ends');
  });

  it('lets a building have an Arabic name that code can use', () => {
    const w = createCampaignWorld(buildTerrainOracle());
    const b = w.buildings[0];
    b.type = 'warehouse';
    expect(w.renameBuilding(b.id, 'بيت عليّ').name).toBe('بيت علي');
    const { program, diagnostics } = parseProgram(toEnglish('روح بيت علي'));
    expect(diagnostics).toEqual([]);
    expect(program.places[0].name).toBe('بيت علي');
  });
});
