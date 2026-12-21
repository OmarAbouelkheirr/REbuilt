import { describe, expect, it } from 'vitest';
import { MISSIONS } from '../../src/game/content/missions';
import {
  FARM_NIGHT_LIGHT_ORDER,
  NADIA_EXPLORE_ORDER,
} from '../../src/game/content/workOrders';
import { jumpToChapter, type ChapterId } from '../../src/game/session';
import { GameWorld } from '../../src/game/sim/world';
import { useGame } from '../../src/game/store';
import { buildTerrainOracle } from '../../src/game/terrain';

function setupJump(target: ChapterId) {
  jumpToChapter(target);
  const { world, director } = useGame.getState();
  return { w: world!, d: director! };
}

describe('Phase 6 — Chapter Select jumps & request timing', () => {
  it('starts every chapter jump (1..9) on its first objective with nothing auto-completing', () => {
    for (let ch = 1; ch <= 9; ch++) {
      const id = String(ch) as ChapterId;
      const { w, d } = setupJump(id);
      const mission = MISSIONS.find((m) => m.id === id)!;
      expect(d.s.phase, `ch ${id} phase`).toBe('active');
      expect(d.s.missionIndex, `ch ${id} index`).toBe(ch - 1);
      expect(d.s.objectiveIndex, `ch ${id} objectiveIndex`).toBe(0);
      expect(d.s.done, `ch ${id} done`).toEqual([]);
      const first = mission.objectives[0];
      expect(first.done(w, d.s.counters), `ch ${id} first objective "${first.id}" auto-completed`).toBe(false);
    }
  });

  it('gives Ch4 enough food, keeps Ch5 workshop unprogrammed, and puts roadside scrap first in Ch7', () => {
    const ch4 = setupJump('4');
    expect(ch4.w.totalStock('supplies')).toBeGreaterThanOrEqual(30);

    const ch5 = setupJump('5');
    const ws = ch5.w.buildings.find((b) => b.type === 'workshop' && b.state === 'operational');
    expect(ws).toBeDefined();
    expect(ws?.codeSource ?? '').toBe('');
    expect(ch5.w.workOrders.isSolved('workshop-materials')).toBe(true);

    const ch7 = setupJump('7');
    const hauler = ch7.w.machines.find((m) => m.name === 'Cart-1');
    const prog = hauler?.programId ? ch7.w.program(hauler.programId) : undefined;
    expect(prog?.source).toContain('["roadside scrap"');
  });

  it('sets up Free Play with a Garage, a second shelter, enough food, and no stale optional orders', () => {
    const { w, d } = setupJump('free');
    expect(d.s.phase).toBe('free');
    expect(w.buildings.some((b) => b.type === 'garage' && b.state === 'operational')).toBe(true);
    expect(w.buildings.filter((b) => b.type === 'shelter' && b.state === 'operational').length).toBeGreaterThanOrEqual(2);
    expect(w.totalStock('supplies')).toBeGreaterThanOrEqual(40);
    expect(w.workOrders.isSolved('workshop-materials')).toBe(true);
    expect(w.workOrders.isSolved('nadia-explore')).toBe(true);
    for (let i = 0; i < 10; i++) w.tick();
    expect(w.water.produced).toBeGreaterThanOrEqual(w.water.demand);
  });

  it('puts every jump building where the player could have placed it: off roads, piles and other buildings', () => {
    const wrong: string[] = [];
    for (const target of ['3', '4', '5', '7', '9', 'free'] as ChapterId[]) {
      const { w } = setupJump(target);
      for (const b of w.buildings) {
        if (b.type === 'hub' || b.type === 'generator') continue;
        const check = w.canPlace(b.type, b.x, b.z, b.rotDeg, b.id);
        if (!check.ok) wrong.push(`${target}: ${b.name} — ${check.reason}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it('gates farm-night-light until done_night-lamp and nadia-explore until done_far-valley', () => {
    const w = new GameWorld(buildTerrainOracle());
    w.workOrders.restore({ active: null, cooldowns: {}, solvedIds: ['lamp-night'], completedIds: [] });
    w.addBuilding('farm', 4, 32, 0, 'operational');
    expect(FARM_NIGHT_LIGHT_ORDER.eligible(w)).toBe(false);
    w.flags.add('done_night-lamp');
    expect(FARM_NIGHT_LIGHT_ORDER.eligible(w)).toBe(true);

    w.flags.add('scout_unlocked');
    expect(NADIA_EXPLORE_ORDER.eligible(w)).toBe(false);
    w.flags.add('done_far-valley');
    expect(NADIA_EXPLORE_ORDER.eligible(w)).toBe(true);
    useGame.setState({ director: null });
  });
});
