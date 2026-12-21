import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AGE_BAND_OPTIONS, EXPERIENCE_OPTIONS } from '../../src/game/assistant/profile';
import { CAST } from '../../src/game/content/cast';
import { BUILDING_DOES, BUILDING_IF_STOPPED, BUILDING_WHEN } from '../../src/game/content/campPages';
import { allPages, CATEGORY_LABEL } from '../../src/game/content/library';
import { MISSIONS, REQUESTS } from '../../src/game/content/missions';
import { TOOL_GROUP_LABEL, TOOLBOX } from '../../src/game/content/toolbox';
import { arEG } from '../../src/game/i18n/locales/ar-EG';
import { en } from '../../src/game/i18n/locales/en';
import type { TranslationValue } from '../../src/game/i18n/types';
import { CHAPTER_PRESETS } from '../../src/game/session';
import { BUILDING_DEFS, PROFESSION_META, RESOURCE_LABEL } from '../../src/game/sim/defs';
import { TEXT_LESSONS } from '../../src/game/ui/concepts/lessons';
import { BUILD_ON_EXAMPLES, SECOND_EXAMPLES } from '../../src/game/ui/editors/codeExplainer';

function placeholders(val: TranslationValue | undefined): string[] {
  if (!val) return [];
  const vars = new Set<string>();
  const scan = (s: string) => {
    for (const m of s.matchAll(/\{(\w+)\}/g)) vars.add(m[1]);
  };
  if (typeof val === 'string') scan(val);
  else {
    for (const s of Object.values(val)) {
      if (typeof s === 'string') scan(s);
    }
  }
  return [...vars].sort();
}

/**
 * The English in the game's code is the source of truth. An `en` entry that no longer matches it
 * means the Arabic next to it was translated from an old text, so it has to be reviewed.
 */
describe('dictionary entries match the English in the code', () => {
  const missionPairs: Array<[string, string | undefined]> = [
    ...MISSIONS.flatMap((m): Array<[string, string | undefined]> => [
      [`mission.${m.id}.act`, m.act],
      [`mission.${m.id}.title`, m.title],
      [`mission.${m.id}.pitch`, m.pitch],
      [`mission.${m.id}.brief.problem`, m.brief.problem],
      [`mission.${m.id}.brief.goal`, m.brief.goal],
      [`mission.${m.id}.brief.learn`, m.brief.learn],
      ...m.intro.map((line, i): [string, string] => [`mission.${m.id}.intro.${i}`, line.text]),
      ...m.outro.map((line, i): [string, string] => [`mission.${m.id}.outro.${i}`, line.text]),
      ...m.objectives.flatMap((o): Array<[string, string | undefined]> => [
        [`mission.obj.${o.id}.text`, o.text],
        ...(o.howTo !== undefined ? [[`mission.obj.${o.id}.howTo`, o.howTo] as [string, string]] : []),
        ...(o.action?.label !== undefined
          ? [[`mission.obj.${o.id}.actionLabel`, o.action.label] as [string, string]]
          : []),
        ...o.hints.map((h, i): [string, string] => [`mission.obj.${o.id}.hint.${i}`, h]),
      ]),
    ]),
    ...REQUESTS.flatMap((r): Array<[string, string]> => [
      [`request.${r.id}.title`, r.title],
      [`request.${r.id}.text`, r.text],
      [`request.${r.id}.reward`, r.reward],
    ]),
  ];

  const libraryPairs: Array<[string, string | undefined]> = [
    ...Object.entries(CATEGORY_LABEL).map(([k, v]): [string, string] => [`library.category.${k}`, v]),
    ...Object.entries(BUILDING_DOES).map(([k, v]): [string, string] => [`library.camp-${k}.summary`, v]),
    ...Object.entries(BUILDING_WHEN).map(([k, v]): [string, string] => [`library.camp-${k}.when`, v]),
    ...allPages().flatMap((e): Array<[string, string | undefined]> => [
      [`library.${e.id}.title`, e.title],
      [`library.${e.id}.source`, e.source],
      [`library.${e.id}.summary`, e.summary],
      ...(e.when !== undefined ? [[`library.${e.id}.when`, e.when] as [string, string]] : []),
      ...(e.id.startsWith('camp-')
        ? []
        : e.body.map((p, i): [string, string] => [`library.${e.id}.body.${i}`, p])),
      ...e.examples.map((ex, i): [string, string] => [`library.${e.id}.ex.${i}`, ex.label]),
      ...(e.mistakes ?? []).map((m, i): [string, string] => [`library.${e.id}.mistake.${i}`, m]),
      ...(e.more
        ? [
            [`library.${e.id}.more.title`, e.more.title] as [string, string],
            ...e.more.body.map((p, i): [string, string] => [`library.${e.id}.more.body.${i}`, p]),
            ...e.more.examples.map((ex, i): [string, string] => [`library.${e.id}.more.ex.${i}`, ex.label]),
          ]
        : []),
    ]),
    ...Object.entries(SECOND_EXAMPLES).map(([id, ex]): [string, string] => [
      `codeExplainer.second.${id}.label`,
      ex.label,
    ]),
    ...Object.entries(BUILD_ON_EXAMPLES).flatMap(([id, b]): Array<[string, string | undefined]> => [
      [`codeExplainer.buildOn.${id}.fromLabel`, b.fromLabel],
      [`codeExplainer.buildOn.${id}.tip`, b.tip],
      ...(b.watchOut !== undefined
        ? [[`codeExplainer.buildOn.${id}.watchOut`, b.watchOut] as [string, string]]
        : []),
    ]),
  ];

  const presetPairs: Array<[string, string]> = CHAPTER_PRESETS.flatMap((p): Array<[string, string]> => [
    [`chapterPreset.${p.id}.label`, p.label],
    [`chapterPreset.${p.id}.desc`, p.desc],
  ]);

  const pairs: Array<[string, string | undefined]> = [
    ...Object.entries(CAST).flatMap(([k, c]): Array<[string, string]> => [
      [`cast.${k}.name`, c.name],
      [`cast.${k}.role`, c.role],
    ]),
    ...Object.entries(RESOURCE_LABEL).map(([k, v]): [string, string] => [`resource.${k}`, v]),
    ...AGE_BAND_OPTIONS.map((o): [string, string] => [`profile.age.${o.value}`, o.label]),
    ...EXPERIENCE_OPTIONS.map((o): [string, string] => [`profile.exp.${o.value}`, o.label]),
    ...Object.entries(BUILDING_DEFS).flatMap(([k, d]): Array<[string, string]> => [
      [`building.${k}.label`, d.label],
      [`building.${k}.io.inputs`, d.io.inputs],
      [`building.${k}.io.process`, d.io.process],
      [`building.${k}.io.outputs`, d.io.outputs],
      [`building.${k}.io.routeTo`, d.io.routeTo],
    ]),
    ...Object.entries(PROFESSION_META).flatMap(([k, m]): Array<[string, string]> => [
      [`profession.${k}.label`, m.label],
      [`profession.${k}.roleDesc`, m.roleDesc],
    ]),
    ...Object.entries(TOOL_GROUP_LABEL).map(([k, v]): [string, string] => [`toolbox.group.${k}`, v]),
    ...TOOLBOX.map((i): [string, string] => [`toolbox.item.${i.id}.meaning`, i.meaning]),
    ...Object.entries(BUILDING_IF_STOPPED).map(([k, v]): [string, string] => [`campPage.${k}.ifStopped`, v]),
    ...Object.entries(TEXT_LESSONS).flatMap(([k, l]): Array<[string, string | undefined]> => [
      [`lessons.text.${k}.why`, l.why],
      [`lessons.text.${k}.fix`, l.fix],
      [`lessons.text.${k}.watch`, l.watch],
      [`lessons.text.${k}.finishedQuote`, l.finishedQuote],
    ]),
    ...missionPairs,
    ...libraryPairs,
    ...presetPairs,
  ];

  it('has a matching en entry for every source text', () => {
    const wrong = pairs
      .filter(([, source]) => source !== undefined)
      .filter(([key, source]) => en[key] !== source)
      .map(([key, source]) => `${key}\n  code: ${source}\n  dict: ${String(en[key])}`);
    expect(wrong.join('\n')).toBe('');
  });

  it('has a matching ar-EG entry with identical placeholders for every source text', () => {
    const issues: string[] = [];
    for (const [key, source] of pairs) {
      if (source === undefined) continue;
      const ar = arEG[key];
      if (ar === undefined) {
        issues.push(`missing ar-EG:${key}`);
        continue;
      }
      if (source === '') {
        if (ar !== '') issues.push(`ar-EG:${key} should be empty to match en`);
      } else if (typeof ar === 'string' && ar.trim().length === 0) {
        issues.push(`ar-EG:${key} is blank`);
      }
      const enVars = placeholders(en[key]);
      const arVars = placeholders(ar);
      if (JSON.stringify(enVars) !== JSON.stringify(arVars)) {
        issues.push(`placeholders mismatch on ${key}: en=[${enVars.join(',')}] ar-EG=[${arVars.join(',')}]`);
      }
    }
    expect(issues.join('\n')).toBe('');
  });

  it('has no orphan mission, objective, request, library, campPage, or preset keys', () => {
    const validMissionIds = new Set(MISSIONS.map((m) => m.id));
    const validObjectiveIds = new Set(MISSIONS.flatMap((m) => m.objectives.map((o) => o.id)));
    const validRequestIds = new Set(REQUESTS.map((r) => r.id));
    const validLibraryIds = new Set(allPages().map((p) => p.id));
    const validCategories = new Set(Object.keys(CATEGORY_LABEL));
    const validBuildings = new Set(Object.keys(BUILDING_DEFS));
    const validPresets = new Set(CHAPTER_PRESETS.map((p) => p.id));
    const validSecond = new Set(Object.keys(SECOND_EXAMPLES));
    const validBuildOn = new Set(Object.keys(BUILD_ON_EXAMPLES));
    const allowedMissionStatic = new Set(['mission.newSettler', 'mission.tierCamp']);

    const orphans: string[] = [];
    for (const key of Object.keys(en)) {
      if (key.startsWith('mission.obj.')) {
        const objId = key.slice('mission.obj.'.length).split('.')[0];
        if (!validObjectiveIds.has(objId)) orphans.push(key);
      } else if (key.startsWith('mission.') && !allowedMissionStatic.has(key)) {
        const missionId = key.slice('mission.'.length).split('.')[0];
        if (!validMissionIds.has(missionId)) orphans.push(key);
      } else if (key.startsWith('request.')) {
        const reqId = key.slice('request.'.length).split('.')[0];
        if (!validRequestIds.has(reqId)) orphans.push(key);
      } else if (key.startsWith('library.category.')) {
        const cat = key.slice('library.category.'.length);
        if (!validCategories.has(cat)) orphans.push(key);
      } else if (key.startsWith('library.')) {
        const entryId = key.slice('library.'.length).split('.')[0];
        if (!validLibraryIds.has(entryId)) orphans.push(key);
      } else if (key.startsWith('campPage.')) {
        const btype = key.slice('campPage.'.length).split('.')[0];
        if (!validBuildings.has(btype)) orphans.push(key);
      } else if (key.startsWith('chapterPreset.')) {
        const presetId = key.slice('chapterPreset.'.length).split('.')[0];
        if (!validPresets.has(presetId as (typeof CHAPTER_PRESETS)[number]['id'])) orphans.push(key);
      } else if (key.startsWith('codeExplainer.second.')) {
        const id = key.slice('codeExplainer.second.'.length).split('.')[0];
        if (!validSecond.has(id)) orphans.push(key);
      } else if (key.startsWith('codeExplainer.buildOn.')) {
        const id = key.slice('codeExplainer.buildOn.'.length).split('.')[0];
        if (!validBuildOn.has(id)) orphans.push(key);
      }
    }
    expect(orphans).toEqual([]);
  });

  it('has every literal translation key used in src/ present in both en and ar-EG', () => {
    const srcRoot = join(process.cwd(), 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (full.endsWith(join('i18n', 'locales'))) continue;
          walk(full);
        } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
          files.push(full);
        }
      }
    };
    walk(srcRoot);

    const callRe = /\b(?:t|tp|tc|hasTranslation)\(\s*['"]([a-zA-Z0-9_.-]+)['"]/g;
    const missing: string[] = [];
    for (const file of files) {
      const content = readFileSync(file, 'utf8');
      for (const m of content.matchAll(callRe)) {
        const key = m[1];
        if (!key.includes('.')) continue;
        if (!(key in en)) missing.push(`missing en:${key} (${file})`);
        if (!(key in arEG)) missing.push(`missing ar-EG:${key} (${file})`);
      }
    }
    expect(missing).toEqual([]);
  });
});
