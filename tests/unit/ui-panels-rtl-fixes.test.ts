import { afterEach, describe, expect, it } from 'vitest';
import { WORK_ORDER_TEMPLATES } from '../../src/game/content/workOrders';
import { setCodeLanguage, setLocale, t } from '../../src/game/i18n';
import {
  displayMachineName,
  formatDimensions,
  formatRepairedToast,
  translateSimText,
} from '../../src/game/i18n/content';
import { localizeArabicCodeProse } from '../../src/game/i18n/arabicProse';
import { ordersHints } from '../../src/game/ui/editors/ordersProgram';
import { getHudFocusMode, isHudSlotHidden, type HudSlot } from '../../src/game/ui/hudFocus';

afterEach(() => {
  setLocale('en');
  setCodeLanguage('en');
});

describe('Part 2: centralized HUD focus rules', () => {
  it('hides background HUD while keeping TopBar when a big panel is open', () => {
    const mode = getHudFocusMode({
      panel: 'build',
      hasTerminal: false,
      minigame: null,
      conceptCardOpen: false,
      onboardingOpen: false,
    });
    expect(mode).toBe('panel');
    expect(isHudSlotHidden(mode, 'topbar')).toBe(false);
    const hiddenSlots: HudSlot[] = [
      'goals',
      'inspector',
      'bcard',
      'req-banner',
      'commandbar',
      'hub',
      'paused-chip',
      'world-labels',
      'console',
    ];
    for (const slot of hiddenSlots) {
      expect(isHudSlotHidden(mode, slot)).toBe(true);
    }
  });

  it('keeps Goals visible while hiding request banner, bottom bar, and overlapping panels during terminal editing', () => {
    const mode = getHudFocusMode({
      panel: null,
      hasTerminal: true,
      minigame: null,
      conceptCardOpen: false,
      onboardingOpen: false,
    });
    expect(mode).toBe('terminal');
    expect(isHudSlotHidden(mode, 'goals')).toBe(false);
    expect(isHudSlotHidden(mode, 'topbar')).toBe(false);
    expect(isHudSlotHidden(mode, 'terminal')).toBe(false);
    expect(isHudSlotHidden(mode, 'req-banner')).toBe(true);
    expect(isHudSlotHidden(mode, 'commandbar')).toBe(true);
    expect(isHudSlotHidden(mode, 'bcard')).toBe(true);
    expect(isHudSlotHidden(mode, 'inspector')).toBe(true);
    expect(isHudSlotHidden(mode, 'hub')).toBe(true);
  });

  it('hides every background HUD slot when a puzzle or concept card modal is open', () => {
    for (const input of [
      { panel: null, hasTerminal: false, minigame: 'generator' as const, conceptCardOpen: false, onboardingOpen: false },
      { panel: null, hasTerminal: false, minigame: null, conceptCardOpen: true, onboardingOpen: false },
      { panel: 'parent-report' as const, hasTerminal: false, minigame: null, conceptCardOpen: false, onboardingOpen: false },
    ]) {
      const mode = getHudFocusMode(input);
      expect(mode).toBe('modal');
      expect(isHudSlotHidden(mode, 'topbar')).toBe(true);
      expect(isHudSlotHidden(mode, 'goals')).toBe(true);
      expect(isHudSlotHidden(mode, 'commandbar')).toBe(true);
      expect(isHudSlotHidden(mode, 'world-labels')).toBe(true);
    }
  });
});

describe('Part 3 & Arabic playtest fixes', () => {
  it('removes internal Ticket # / coder: / للمبرمج jargon from all work order texts', () => {
    for (const tpl of WORK_ORDER_TEMPLATES) {
      expect(tpl.fallback.adult.en).not.toMatch(/Ticket #|\(coder:|Optional ·/i);
      expect(tpl.fallback.adult.ar).not.toMatch(/طلب #|للمبرمج:|اختياري ·/);
      for (const pill of tpl.contractPills) {
        expect(pill.en).not.toMatch(/^Coder:/i);
        expect(pill.ar).not.toMatch(/^مبرمج:/);
      }
    }
    const pump = WORK_ORDER_TEMPLATES.find((w) => w.id === 'pump-site')!;
    expect(pump.fallback.adult.ar).toContain('وفي الآخر ارجع للمركز');
    expect(pump.fallback.adult.ar).not.toContain('hub');
  });

  it('provides mode-appropriate Chapter 9 hints for Blocks vs Code in EN and AR', () => {
    setLocale('en');
    const blockHintEn = ordersHints('order-explore', 'Blocks')[0];
    const codeHintEn = ordersHints('order-explore', 'Code')[0];
    expect(blockHintEn).toMatch(/block/i);
    expect(blockHintEn).not.toBe(codeHintEn);

    setLocale('ar-EG');
    const blockHintAr = ordersHints('order-when', 'Blocks')[1];
    expect(blockHintAr).toContain('بلوك');
    expect(blockHintAr).not.toContain('when nadia returns');
  });

  it('localizes default machine names in Arabic while preserving English and custom names', () => {
    setLocale('en');
    expect(displayMachineName('Hauler')).toBe('Hauler');
    expect(displayMachineName('Cart-2')).toBe('Cart-2');

    setLocale('ar-EG');
    expect(displayMachineName('Hauler')).toBe('الناقلة');
    expect(displayMachineName('Cart-1')).toBe('العربة 1');
    expect(displayMachineName('Cart-2')).toBe('العربة 2');
    expect(displayMachineName('MERIDIAN route R-7')).toBe('MERIDIAN route R-7');
    expect(displayMachineName('MyBot')).toBe('MyBot');
  });

  it('formats repair messages in natural Arabic with proper gender agreement', () => {
    setLocale('en');
    expect(formatRepairedToast('Generator')).toBe('Generator repaired');
    expect(formatRepairedToast('Hauler')).toBe('Hauler repaired');

    setLocale('ar-EG');
    expect(formatRepairedToast('Generator')).toBe('المولّد اتصلّح');
    expect(formatRepairedToast('Hauler')).toBe('الناقلة اتصلّحت');
    expect(formatRepairedToast('Cart-2')).toBe('العربة 2 اتصلّحت');
    expect(formatRepairedToast('Water Pump')).toBe('مضخة المياه اتصلّحت');
  });

  it('localizes build placement rejection reasons in Arabic', () => {
    setLocale('ar-EG');
    expect(
      translateSimText('The ground here is too steep, on a road, or blocked by terrain.'),
    ).toBe('الأرض هنا مايلة أوي، أو على طريق، أو فيها عائق.');
    expect(translateSimText('Too close to scrap pile.')).toContain('كومة الخردة');
    expect(translateSimText('Hauler is in the way.')).toContain('الناقلة');
  });

  it('keeps HUB assistant clearly named when offline even in Arabic code mode', () => {
    setLocale('ar-EG');
    setCodeLanguage('ar');
    const short = t('assistant.offlineShort');
    expect(short).toContain('HUB');
    expect(short).toContain('مساعد');
    expect(short).not.toContain('المركز');
    expect(localizeArabicCodeProse('مساعد HUB مش متصل')).toBe('مساعد HUB مش متصل');
    expect(localizeArabicCodeProse('ارجع لـ hub')).toContain('المركز');
  });

  it('formats building dimensions cleanly for Arabic kids and preserves English format', () => {
    setLocale('en');
    expect(formatDimensions(8, 8)).toBe('8×8m');

    setLocale('ar-EG');
    const arDim = formatDimensions(8, 8);
    expect(arDim).toContain('8 × 8');
    expect(arDim).toContain('متر');
  });
});
