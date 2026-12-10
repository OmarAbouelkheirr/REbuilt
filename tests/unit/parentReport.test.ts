import { beforeEach, describe, expect, it } from 'vitest';
import { CampaignDirector } from '../../src/game/content/missions';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { explainCodeLineAr } from '../../src/game/report/arabicContent';
import {
  clearLearningJournal,
  emptyJournal,
  setLearningJournalStorage,
  type LearningJournal,
} from '../../src/game/report/learningJournal';
import { buildParentReport, pickProudScript } from '../../src/game/report/parentReport';
import { buildTerrainOracle } from '../../src/game/terrain';
import type { Program } from '../../src/game/sim/types';

function journalWith(patch: Partial<LearningJournal>): LearningJournal {
  return {
    ...emptyJournal(1_700_000_000_000),
    firstPlayedAt: 1_700_000_000_000,
    lastPlayedAt: 1_700_000_100_000,
    totalPlaySeconds: 25 * 60,
    ...patch,
  };
}

describe('parent report', () => {
  beforeEach(() => {
    clearLearningJournal();
    setLearningJournalStorage(null);
  });

  it('explains a line in everyday Arabic', () => {
    expect(explainCodeLineAr('repeat 3 times:')).toContain('يكرّر');
    expect(explainCodeLineAr('if hub is full:')).toContain('لو');
    expect(explainCodeLineAr('set trips to 0')).toContain('يحفظ');
    expect(explainCodeLineAr('go to hub')).toContain('يروح');
  });

  it('builds a local report from a real valley and keeps the offline paragraph', () => {
    const world = createCampaignWorld(buildTerrainOracle());
    const director = new CampaignDirector();
    world.director = director;
    for (const program of world.programs) program.isTemplate = true;
    const source = 'function haul():\n    go to scrap pile\n    pick up materials\n    go to hub\n    drop all\nhaul()';
    world.addProgram('Haul', source, [], false, { isTemplate: false });
    world.flags.add('used_loops');
    world.flags.add('caught_runtime_error');
    world.flags.add('recovered_delivery');
    const journal = journalWith({
      errorStats: {
        fixedSolo: 3,
        fixedWithHub: 1,
        byCategory: { indentation: 4, syntax: 0, unknown_place: 0, storage_full: 0, runtime: 0 },
      },
      conceptUsage: {
        loops: { learnedAt: 10, usedInChapters: ['4', '5'] },
        sequence: { learnedAt: 10, usedInChapters: ['3'] },
      },
      chapters: {
        '3': {
          startedAt: 1,
          completedAt: 2,
          hintsUsed: 1,
          codeRuns: 2,
          failedRuns: 1,
          runtimeErrors: 0,
          assistantQuestions: 0,
          attemptsBeforePass: 2,
        },
        '4': {
          startedAt: 3,
          hintsUsed: 4,
          codeRuns: 5,
          failedRuns: 3,
          runtimeErrors: 0,
          assistantQuestions: 1,
          attemptsBeforePass: 4,
        },
      },
    });

    const report = buildParentReport(
      world,
      director,
      { name: 'سلمى', age_band: '10_13', experience: 'first_time' },
      journal,
      null,
    );

    expect(report.heroName).toBe('سلمى');
    expect(report.ageBandAr).toContain('10');
    expect(report.progressAr).toContain('من 11');
    expect(report.playTimeAr).toBe('25 دقيقة');
    expect(report.skills.find((s) => s.id === 'loops')?.badge).toBe('🟢');
    expect(report.skills.find((s) => s.id === 'sequence')?.badge).toBe('🟡');
    expect(report.skills.find((s) => s.id === 'lists')?.badge).toBe('⚪');
    expect(report.skills.find((s) => s.id === 'errors')?.badge).toBe('🟢');
    expect(report.skills.find((s) => s.id === 'debugging')?.badge).toBe('🟢');
    expect(report.independenceAr).toBe('صلّح 3 أخطاء لوحده، و1 بمساعدة HUB.');
    expect(report.persistenceAr).toContain('4');
    expect(report.persistenceAr).toContain('ماستسلمش');
    expect(report.confusionTitleAr).toContain('المسافات');
    expect(report.homeActivityAr).toContain('سندوتش');
    expect(report.proud?.source).toContain('function haul');
    expect(report.proud?.explanationAr.some((line) => line.includes('أمر جديد'))).toBe(true);
    expect(report.hubSource).toBe('local');
    expect(report.hubParagraphAr).toContain('سلمى');
    expect(report.hubParagraphAr).toContain('3');
    expect(report.privacyAr).toContain('مفيش أي محادثة');
    expect(report.hintsByChapter.map((bar) => bar.hints)).toEqual([1, 4]);
    expect(report.perseveranceMarks.length).toBe(2);
  });

  it('uses an Arabic AI paragraph and a server mistake for the home activity', () => {
    const world = createCampaignWorld(buildTerrainOracle());
    const report = buildParentReport(world, null, { name: null, age_band: null, experience: null }, emptyJournal(), {
      paragraph_ar: 'سلمى بتسأل وبتكمّل لحد ما العربة تمشي صح.',
      recurring_mistakes: ['forgetting if conditions'],
      understood_concepts: ['loops'],
    });
    expect(report.hubSource).toBe('ai');
    expect(report.hubParagraphAr).toContain('بتكمّل');
    expect(report.homeActivityAr).toContain('أحمر');
    expect(report.heroName).toBe('البطل');
  });

  it('ignores a non-Arabic model reply and keeps the offline template', () => {
    const world = createCampaignWorld(buildTerrainOracle());
    const report = buildParentReport(world, null, { name: 'Nour', age_band: null, experience: null }, emptyJournal(), {
      paragraph_ar: '(fake model) Hello from HUB.',
    });
    expect(report.hubSource).toBe('local');
    expect(report.hubParagraphAr).toContain('Nour');
    expect(report.hubParagraphAr).not.toContain('fake model');
  });

  it('skips templates and read-only samples when choosing code to be proud of', () => {
    const programs: Program[] = [
      {
        id: 'a',
        name: 'Legacy',
        source: 'go to hub\ndrop all\nwait 1 seconds',
        machineIds: [],
        readOnly: true,
      },
      {
        id: 'b',
        name: 'Sample',
        source: 'go to hub\ndrop all',
        machineIds: [],
        isTemplate: true,
      },
      {
        id: 'c',
        name: 'Mine',
        source: 'set trips to 1\nrepeat trips times:\n    go to hub\n    drop all',
        machineIds: [],
      },
    ];
    const proud = pickProudScript(programs, [], []);
    expect(proud?.name).toBe('Mine');
    expect(proud?.explanationAr.join(' ')).toContain('يكرّر');
  });

  it('adapts report title and phrasing by age band (14-17 and 18+)', () => {
    const world = createCampaignWorld(buildTerrainOracle());
    const teenReport = buildParentReport(
      world,
      null,
      { name: 'يوسف', age_band: '14_17', experience: 'blocks' },
      emptyJournal(),
      null,
    );
    expect(teenReport.audience).toBe('teen');
    expect(teenReport.labels.kickerAr).toContain('تقرير التقدّم');
    expect(teenReport.independenceAr).toContain('صلّحت');
    expect(teenReport.hubParagraphAr).toContain('تقرير تقدّمك');

    const adultReport = buildParentReport(
      world,
      null,
      { name: 'Omar', age_band: '18_plus', experience: 'programmer' },
      emptyJournal(),
      null,
    );
    expect(adultReport.audience).toBe('adult');
    expect(adultReport.labels.kickerAr).toContain('تقرير المتابعة');
    expect(adultReport.labels.buttonAr).toBe('تقرير المتابعة');
    expect(adultReport.independenceAr).toContain('لوحدك');
    expect(adultReport.hubParagraphAr).toContain('ملخص متابعتك');
    expect(adultReport.homeActivityAr).not.toContain('في البيت');
  });
});
