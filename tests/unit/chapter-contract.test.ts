import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../../src/game/content/missions';
import { LIBRARY } from '../../src/game/content/library';
import { getMandatoryOrderForChapter } from '../../src/game/content/workOrders';
import { OBJECTIVE_SPECS, objectiveSpec, ordersTask, pilotTask } from '../../src/game/learningPath';

// Explicitly account for world interactions, even when the HUD has no highlight.
const worldOnly: Record<string, string> = {
  '1/gather-hub': 'Collect resources',
  '1/boot-hub': 'Boot sequence mini-game',
  '1/gather-gen': 'Collect resources',
  '1/start-gen': 'Generator mini-game',
  '2/stop': 'Stop the runaway hauler',
  '2/repair': 'Repair the hauler',
  '5/fix-cart2': 'Use the repair kit',
  '5/open-report': 'Inspect the report',
  '8/build-comms': 'Build the tower',
  '8/nadia-dawn': 'Wait for arrival',
  '9/build-truck': 'Build the scout vehicle',
};

// Existing gaps only. Remove these as the corresponding editors ship.
const pendingEditors = new Set(['5/program-workshop']);
const presentationOnly = new Set([
  '4/night-lamp',
  '4/water',
  '4/farm',
  '4/warehouse',
  '4/shelter',
  '4/solar',
  '4/workshop',
  '5/log-building',
  '8/decode-radio',
]);
const mandatoryRequests = new Set(
  MISSIONS.map((m) => {
    const tpl = getMandatoryOrderForChapter(m.id);
    return tpl ? `${m.id}/request-${tpl.id}` : '';
  }).filter(Boolean),
);

describe('campaign learning contract (see docs/chapter-authoring.md)', () => {
  it('points library lessons to the chapter that teaches each objective', () => {
    for (const [page, objective] of Object.entries({
      functions: 'func-define',
      parameters: 'func-params',
      'return-values': 'func-return',
      lists: 'use-lists',
      errors: 'catch-error',
      delegation: 'order-explore',
    })) {
      const lesson = LIBRARY.find((entry) => entry.id === page);
      expect(lesson?.source, page).toMatch(new RegExp(`^Chapter ${objectiveSpec(objective)!.chapter}\\b`));
    }
  });

  it('keeps mission, objective and learning registry IDs unambiguous', () => {
    const chapters = MISSIONS.map((m) => m.id);
    expect(new Set(chapters).size).toBe(chapters.length);
    const ids = MISSIONS.flatMap((m) => m.objectives.map((o) => o.id));
    expect(new Set(ids).size).toBe(ids.length);
    const specs = OBJECTIVE_SPECS.map((s) => s.id);
    expect(new Set(specs).size).toBe(specs.length);
    const keys = MISSIONS.flatMap((m) => m.objectives.map((o) => m.id + '/' + o.id));
    for (const key of [
      ...OBJECTIVE_SPECS.map((s) => s.chapter + '/' + s.id),
      ...Object.keys(worldOnly),
      ...pendingEditors,
      ...presentationOnly,
      ...mandatoryRequests,
    ]) {
      expect(keys, 'Stale chapter registration: ' + key).toContain(key);
    }
  });

  it('has no mandatory request in Chapter 1 and ends chapters 2..9 with their mandatory settler request objective', () => {
    for (const mission of MISSIONS) {
      const tpl = getMandatoryOrderForChapter(mission.id);
      if (mission.id === '1') {
        expect(tpl, 'Chapter 1 has no mandatory programming request (Cart-1 in Ch2 is first)').toBeUndefined();
        const last = mission.objectives[mission.objectives.length - 1];
        expect(last.id).toBe('start-gen');
        continue;
      }
      expect(tpl, `Chapter ${mission.id} mandatory work order`).toBeDefined();
      const last = mission.objectives[mission.objectives.length - 1];
      expect(last.id, `Chapter ${mission.id} final objective`).toBe(`request-${tpl!.id}`);
      expect(last.text.toLowerCase()).toContain(tpl!.speaker);
      expect(typeof last.target).toBe('function');
    }
  });

  for (const mission of MISSIONS) {
    it('classifies every objective in ' + mission.id + ' and routes programming tasks', () => {
      expect(mission.objectives.length).toBeGreaterThan(0);
      for (const obj of mission.objectives) {
        const key = mission.id + '/' + obj.id;
        const spec = objectiveSpec(obj.id);
        if (mandatoryRequests.has(key)) {
          expect(spec, key + ' must be registered in OBJECTIVE_SPECS so every learner gets their ladder editor').toBeDefined();
          expect(spec?.chapter, key).toBe(mission.id);
          continue;
        }
        if (worldOnly[key] || pendingEditors.has(key)) {
          expect(spec, key + ' now has a spec, remove the old classification').toBeUndefined();
          if (worldOnly[key]) expect(obj.highlight, key).not.toBe('code');
          continue;
        }
        expect(spec, key + ' needs a learning route. See docs/chapter-authoring.md').toBeDefined();
        expect(spec?.chapter, key).toBe(mission.id);
        if (presentationOnly.has(key)) continue;
        const routes = [pilotTask(mission.id, obj.id), ordersTask(mission.id, obj.id)];
        expect(routes.filter(Boolean), key + ' needs exactly one active editor route').toEqual([obj.id]);
      }
    });
  }
});
