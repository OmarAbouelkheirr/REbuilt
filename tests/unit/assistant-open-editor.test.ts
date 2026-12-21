import { describe, expect, it } from 'vitest';
import { buildTurnContext, visibleBuildingEditor } from '../../src/game/assistant/summarize';
import { CampaignDirector } from '../../src/game/content/missions';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { visibleOrdersEditor } from '../../src/game/ui/editors/ordersProgram';
import { visibleEditor } from '../../src/game/ui/editors/pilot';
import { buildTerrainOracle } from '../../src/game/terrain';
import type { Mode } from '../../src/game/learningPath';

function makeFixture() {
  const world = createCampaignWorld(buildTerrainOracle());
  const director = new CampaignDirector();
  world.director = director;
  const cart1 = world.machines.find((m) => m.name === 'Cart-1' || m.name === 'Hauler')!;
  const cart2 = world.machines.find((m) => m.name === 'Cart-2')!;
  const workshop = world.addBuilding('workshop', -10, 12, 0, 'operational');
  return { world, director, cart1, cart2, workshop };
}

describe('HUB open_editor snapshot', () => {
  it.each<Mode>(['Cards', 'Blocks', 'Guided', 'Code'])(
    'reports %s editor on Cart-1 for request-* objectives',
    (mode) => {
      const { world, director, cart1 } = makeFixture();
      visibleEditor.set(world, { machine: cart1.id, task: 'request-pump-site', mode });
      const ctx = buildTurnContext({ world, director, terminalMachineId: cart1.id });
      expect(ctx.open_editor).toBe(`machine:${cart1.name} (${mode} editor)`);
    },
  );

  it.each<Mode>(['Cards', 'Blocks', 'Guided', 'Code'])(
    'reports %s editor on Cart-1 for log-* objectives',
    (mode) => {
      const { world, director, cart1 } = makeFixture();
      visibleEditor.set(world, { machine: cart1.id, task: 'log-machine', mode });
      const ctx = buildTurnContext({ world, director, terminalMachineId: cart1.id });
      expect(ctx.open_editor).toBe(`machine:${cart1.name} (${mode} editor)`);
    },
  );

  it('reports visible editor mode on Cart-2', () => {
    const { world, director, cart2 } = makeFixture();
    visibleEditor.set(world, { machine: cart2.id, task: 'request-two-carts', mode: 'Blocks' });
    const ctx = buildTurnContext({ world, director, terminalMachineId: cart2.id });
    expect(ctx.open_editor).toBe(`machine:${cart2.name} (Blocks editor)`);
  });

  it.each<'Cards' | 'Code'>(['Cards', 'Code'])(
    'reports %s editor on programmable buildings',
    (mode) => {
      const { world, director, workshop } = makeFixture();
      visibleBuildingEditor.set(world, { id: workshop.id, mode });
      const ctx = buildTurnContext({ world, director, terminalBuildingId: workshop.id });
      expect(ctx.open_editor).toBe(`building:${workshop.name} (${mode} editor)`);
    },
  );

  it.each<Mode>(['Cards', 'Blocks', 'Guided', 'Code'])(
    'reports %s editor for Nadia orders even outside matching objective',
    (mode) => {
      const { world, director } = makeFixture();
      director.s.phase = 'free';
      visibleOrdersEditor.set(world, { task: 'order-explore', mode });
      const ctx = buildTurnContext({ world, director, ordersOpen: true });
      expect(ctx.open_editor).toBe(`orders (${mode} editor)`);
    },
  );

  it('reports visible editor mode on machines in Free Play', () => {
    const { world, director, cart1 } = makeFixture();
    director.s.phase = 'free';
    visibleEditor.set(world, { machine: cart1.id, task: 'free-play', mode: 'Guided' });
    const ctx = buildTurnContext({ world, director, terminalMachineId: cart1.id });
    expect(ctx.open_editor).toBe(`machine:${cart1.name} (Guided editor)`);
  });
});
