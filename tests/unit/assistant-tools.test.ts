import { readFileSync } from 'node:fs';
import { parseProgram, ScriptRuntime } from '../../src/script';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildTurnContext,
  visibleBuildingEditor,
  type AssistantGameState,
} from '../../src/game/assistant/summarize';
import {
  ASSISTANT_COACH_PULSE_MS,
  captureEvalSnapshot,
  executeAssistantTool,
  PHASE_3_SIGNAL_TOOLS,
  READ_TOOL_HANDLERS,
  SIGNAL_TOOL_HANDLERS,
  type AssistantUiActions,
} from '../../src/game/assistant/toolHandlers';
import { useGame } from '../../src/game/store';
import { allPages, LIBRARY, pageOpen } from '../../src/game/content/library';
import { CampaignDirector, MISSIONS } from '../../src/game/content/missions';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { buildTerrainOracle } from '../../src/game/terrain';
import { commandBarAvailability } from '../../src/game/commandBar';
import { BUILDING_DEFS } from '../../src/game/sim/defs';

interface ToolContract {
  protocol_version: number;
  tools: Array<{
    name: string;
    output_schema: {
      required?: string[];
      properties?: Record<string, { type?: string | string[]; enum?: string[] }>;
    };
  }>;
}

const contractPath = resolve(process.cwd(), 'shared/assistant-tools.json');
const contract = JSON.parse(readFileSync(contractPath, 'utf-8')) as ToolContract;

function setupState(): AssistantGameState {
  const world = createCampaignWorld(buildTerrainOracle());
  const director = new CampaignDirector();
  world.director = director;
  world.tick(); // starts mission 0
  return { world, director, terminalMachineId: null, terminalBuildingId: null, ordersOpen: false };
}

interface RecordedCall {
  op: string;
  payload: unknown;
}

function recordingUi(): { ui: AssistantUiActions; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const ui: AssistantUiActions = {
    highlightCodeLine(spec) {
      calls.push({ op: 'highlightCodeLine', payload: spec });
    },
    focusCamera(pos) {
      calls.push({ op: 'focusCamera', payload: pos });
    },
    openLibraryPage(pageId) {
      calls.push({ op: 'openLibraryPage', payload: pageId });
    },
    pointAtHud(element) {
      calls.push({ op: 'pointAtHud', payload: element });
    },
  };
  return { ui, calls };
}

function worldFingerprint(world: AssistantGameState['world']): string {
  return JSON.stringify({
    time: world.time,
    paused: world.paused,
    flags: [...world.flags].sort(),
    library: [...world.library].sort(),
    dialogue: world.dialogue.map((line) => ({ speaker: line.speaker, text: line.text })),
    missionDialogue: world.missionDialogueLog.length,
    orders: world.ordersSource,
    hero: {
      x: world.hero.x,
      z: world.hero.z,
      status: world.hero.status,
      task: world.hero.task,
      carrying: world.hero.carrying,
    },
    programs: world.programs.map((program) => ({
      id: program.id,
      name: program.name,
      source: program.source,
      machineIds: program.machineIds,
      readOnly: program.readOnly,
    })),
    machines: world.machines.map((machine) => ({
      id: machine.id,
      name: machine.name,
      x: machine.x,
      z: machine.z,
      state: machine.state,
      programId: machine.programId,
      cargo: machine.cargo,
    })),
    buildings: world.buildings.map((building) => ({
      id: building.id,
      name: building.name,
      type: building.type,
      x: building.x,
      z: building.z,
      accessX: building.accessX,
      accessZ: building.accessZ,
      state: building.state,
      codeSource: building.codeSource ?? null,
      codeDraft: building.codeDraft ?? null,
      stock: building.stock,
    })),
  });
}

function expectStableWorld(state: AssistantGameState, run: () => void): void {
  const before = worldFingerprint(state.world);
  run();
  expect(worldFingerprint(state.world)).toBe(before);
}

describe('assistant tool contract and handlers (GAME-1)', () => {
  it('covers every tool in shared/assistant-tools.json with a real handler', () => {
    const contractNames = new Set(contract.tools.map((t) => t.name));
    const readNames = new Set(Object.keys(READ_TOOL_HANDLERS));
    const signalNames = new Set(Object.keys(SIGNAL_TOOL_HANDLERS));

    expect(readNames.size).toBe(8);
    expect(signalNames.size).toBe(4);
    expect(PHASE_3_SIGNAL_TOOLS).toEqual(signalNames);
    for (const name of contractNames) {
      const covered = readNames.has(name) || signalNames.has(name);
      expect(covered, `Tool ${name} has no handler`).toBe(true);
    }
    expect(contractNames.size).toBe(readNames.size + signalNames.size);
  });

  it('does not leave Phase-3 signal tools as not_implemented stubs', () => {
    const state = setupState();
    const recorded = recordingUi();
    for (const name of PHASE_3_SIGNAL_TOOLS) {
      const before = worldFingerprint(state.world);
      const res = executeAssistantTool(state, name, {}, recorded.ui);
      expect(res.error).not.toBe('not_implemented');
      expect(res.ok).toBe(false);
      expect(worldFingerprint(state.world)).toBe(before);
    }
    expect(recorded.calls).toEqual([]);
  });

  it('every read handler matches required keys in shared/assistant-tools.json', () => {
    const state = setupState();
    // Unlock a library page so get_library_entry can be tested as ok: true
    const firstLibPage = LIBRARY[0];
    state.world.unlock(firstLibPage.id);

    for (const tool of contract.tools) {
      if (!READ_TOOL_HANDLERS[tool.name]) continue;
      const args = tool.name === 'get_library_entry' ? { page_id: firstLibPage.id } : {};
      const res = executeAssistantTool(state, tool.name, args);
      expect(res.ok, `${tool.name} failed: ${res.error}`).toBe(true);
      const data = res.result as Record<string, unknown>;
      for (const reqKey of tool.output_schema.required ?? []) {
        expect(data, `${tool.name} missing required key "${reqKey}"`).toHaveProperty(reqKey);
      }
    }
  });

  it('refuses locked library pages and unknown library pages', () => {
    const state = setupState();
    const lockedLibPage = LIBRARY.find((p) => !pageOpen(state.world, p.id));
    expect(lockedLibPage).toBeDefined();

    const lockedRes = executeAssistantTool(state, 'get_library_entry', { page_id: lockedLibPage!.id });
    expect(lockedRes).toEqual({ ok: false, error: 'page_locked' });

    const lockedCampPage = allPages().find((p) => p.category === 'camp' && !pageOpen(state.world, p.id));
    if (lockedCampPage) {
      expect(executeAssistantTool(state, 'get_library_entry', { page_id: lockedCampPage.id })).toEqual({
        ok: false,
        error: 'page_locked',
      });
    }

    const missingRes = executeAssistantTool(state, 'get_library_entry', { page_id: 'does-not-exist' });
    expect(missingRes).toEqual({ ok: false, error: 'page_not_found' });

    // Once unlocked, it succeeds and appears in get_player_progress
    state.world.unlock(lockedLibPage!.id);
    const openRes = executeAssistantTool(state, 'get_library_entry', { page_id: lockedLibPage!.id });
    expect(openRes.ok).toBe(true);
    const body = (openRes.result as { body: string }).body;
    expect(body.length).toBeGreaterThan(0);

    const progressRes = executeAssistantTool(state, 'get_player_progress', {});
    const pages = (progressRes.result as { library_pages: Array<{ id: string }> }).library_pages;
    expect(pages.some((p) => p.id === lockedLibPage!.id)).toBe(true);
  });

  it('only exposes unlocked hints in get_objective_hints', () => {
    const state = setupState();
    const before = executeAssistantTool(state, 'get_objective_hints', {});
    expect(before.ok).toBe(true);
    expect(before.result).toEqual({ hints: [], has_more_hints: true });

    state.director!.requestHint();
    const after = executeAssistantTool(state, 'get_objective_hints', {});
    expect(after.ok).toBe(true);
    const res = after.result as { hints: string[]; has_more_hints: boolean };
    expect(res.hints).toHaveLength(1);
    expect(typeof res.has_more_hints).toBe('boolean');
  });

  it('parses chapter 5 (functions + logs) as integer 5 in get_player_progress', () => {
    const state = setupState();
    const ch5Idx = MISSIONS.findIndex((m) => m.id === '5');
    expect(ch5Idx).toBeGreaterThanOrEqual(0);
    state.director!.s.missionIndex = ch5Idx;
    state.director!.s.phase = 'active';

    const res = executeAssistantTool(state, 'get_player_progress', {});
    expect(res.ok).toBe(true);
    const data = res.result as { chapter: number; completed_missions: string[] };
    expect(Number.isInteger(data.chapter)).toBe(true);
    expect(data.chapter).toBe(5);
    expect(data.completed_missions).toHaveLength(ch5Idx);
  });

  it('returns diagnostics for broken player code', () => {
    const state = setupState();
    const machine = state.world.addMachine('Cart-Test', 0, 0, 'idle');
    const prog = { id: 'p-test', name: 'Broken', source: 'go to nowhere_land\n???bad', machineIds: [machine.id] };
    state.world.programs.push(prog);
    machine.programId = prog.id;
    state.terminalMachineId = machine.id;

    const codeRes = executeAssistantTool(state, 'get_player_code', {});
    expect(codeRes.ok).toBe(true);
    expect(codeRes.result).toEqual({ owner: `machine:${machine.id}`, source: prog.source });

    const diagRes = executeAssistantTool(state, 'get_code_diagnostics', {});
    expect(diagRes.ok).toBe(true);
    const diags = (diagRes.result as { diagnostics: Array<{ severity: string; line: number; message: string }> })
      .diagnostics;
    expect(diags.length).toBeGreaterThan(0);
    expect(diags[0].line).toBeGreaterThanOrEqual(1);
  });

  it('buildTurnContext matches ai-server TurnContext exact keys (extra="forbid") and omits diagnostics when no editor is open', () => {
    const state = setupState();
    const ctx = buildTurnContext(state);
    expect(Object.keys(ctx).sort()).toEqual([
      'available',
      'diagnostics',
      'has_more_hints',
      'hints',
      'in_code_lesson',
      'mission_id',
      'objective',
      'objective_id',
      'open_editor',
      'player',
      'progress',
    ]);
    // Same keys as ai-server AvailableNow (extra="forbid").
    expect(Object.keys(ctx.available ?? {}).sort()).toEqual(['buildings', 'chapter', 'hud']);
    expect(typeof ctx.in_code_lesson).toBe('boolean');
    expect(Array.isArray(ctx.hints)).toBe(true);
    expect(ctx.diagnostics).toEqual([]);
    expect(ctx.open_editor).toBeNull();

    const codeRes = executeAssistantTool(state, 'get_player_code', {});
    expect(codeRes).toEqual({ ok: true, result: { owner: 'none', source: '' } });
  });

  it('follows the director through every chapter, live progress and free play', () => {
    const state = setupState();
    const director = state.director!;
    const hub = state.world.buildings.find((b) => b.type === 'hub')!;
    hub.delivered = 2;
    expect(buildTurnContext(state).progress).toEqual([2, hub.required]);
    for (const [index, mission] of MISSIONS.entries()) {
      director.s.missionIndex = index;
      for (const [step, objective] of mission.objectives.entries()) {
        director.s.objectiveIndex = step;
        director.s.done = mission.objectives.slice(0, step).map((o) => o.id);
        expect(buildTurnContext(state)).toMatchObject({
          mission_id: mission.id, objective_id: objective.id, available: { chapter: index + 1 },
        });
      }
    }
    director.s.phase = 'free';
    director.s.missionIndex = MISSIONS.length;
    const free = buildTurnContext(state);
    expect(free.available?.chapter).toBe(MISSIONS.length);
    expect(free.objective_id).toBeUndefined();
    expect(free.progress).toBeUndefined();
  });

  it('never attributes a running machine trace to Nadia or a building', () => {
    const state = setupState();
    const world = state.world;
    const program = parseProgram('wait 2').program;
    const machine = world.machines[0]!;
    machine.runtime = new ScriptRuntime(program);
    machine.runtime.status = 'running';
    world.ordersRuntime = new ScriptRuntime(program);
    world.ordersRuntime.status = 'waiting';
    const trace = () => executeAssistantTool(state, 'get_runtime_trace', {}).result;
    state.terminalMachineId = machine.id;
    expect(trace()).toMatchObject({ status: 'running' });
    state.terminalMachineId = null;
    state.ordersOpen = true;
    expect(trace()).toMatchObject({ status: 'waiting' });
    state.ordersOpen = false;
    state.terminalBuildingId = world.buildings[0]!.id;
    expect(trace()).toEqual({ status: 'ready', last_error: null, recent_steps: [] });
  });

  it('reads the actual draft, respects Cards and clears diagnostics on close', () => {
    const state = setupState();
    const b = state.world.addBuilding('lamp', 14, 20, 0, 'operational');
    state.terminalBuildingId = b.id;
    b.codeSource = 'turn on';
    b.codeDraft = 'if ???';
    visibleBuildingEditor.set(state.world, { id: b.id, mode: 'Cards' });
    expect(buildTurnContext(state).open_editor).toContain('Cards editor');
    expect(executeAssistantTool(state, 'highlight_code_line', { line: 1 }, recordingUi().ui).ok).toBe(false);
    for (const args of [{}, { building_id: b.id }]) {
      expect(executeAssistantTool(state, 'get_player_code', args)).toMatchObject({ result: { source: b.codeDraft } });
    }
    expect(buildTurnContext(state).diagnostics.length).toBeGreaterThan(0);
    b.codeDraft = '';
    expect(buildTurnContext(state).diagnostics).toEqual([]);
    state.terminalBuildingId = null;
    expect(buildTurnContext(state).open_editor).toBeNull();
  });

  it('keeps request code separate from unrelated editors and reports preview success', () => {
    const state = setupState();
    const w = state.world;
    const lamp = w.addBuilding('lamp', 14, 20, 0, 'operational');
    lamp.codeDraft = 'turn on';
    state.terminalBuildingId = w.buildings[0]!.id;
    w.buildings[0]!.codeDraft = 'wait 99';
    w.workOrders.active = {
      id: 'lamp-night', status: 'active', difficulty: 'blocks', startedAt: 0,
      rewarded: false, failedFixtureIds: [], reminderCount: 0,
    };
    expect(buildTurnContext(state)).toMatchObject({
      in_code_lesson: false, active_work_order: { current_code: 'turn on' },
    });
    const cart = w.machines.find((m) => m.name === 'Hauler' || m.name === 'Cart-1')!;
    cart.programId = w.addProgram('Cart test', 'wait 3', []).id;
    w.workOrders.active.id = 'pump-site';
    expect(buildTurnContext(state).active_work_order).toMatchObject({ target: 'machine:Cart-1', current_code: 'wait 3' });
    w.workOrders.active.id = 'nadia-explore';
    w.ordersSource = 'wait 2';
    state.terminalBuildingId = null;
    state.ordersOpen = true;
    expect(buildTurnContext(state)).toMatchObject({
      in_code_lesson: true, active_work_order: { target: 'orders', current_code: 'wait 2' },
    });
    w.workOrders.active.status = 'solved-preview';
    expect(buildTurnContext(state)).toMatchObject({
      in_code_lesson: false, active_work_order: { status: 'solved-preview' },
    });
    w.workOrders.active.status = 'completed';
    expect(buildTurnContext(state).active_work_order).toBeUndefined();
  });

  it('available matches the command bar: only unlocked buttons and buildings, goal always', () => {
    const state = setupState();
    const before = buildTurnContext(state).available!;
    const bar = commandBarAvailability(state.world, state.director);
    expect(before.chapter).toBe(1);
    expect(before.hud[0]).toBe('goal');
    expect(before.hud.includes('build')).toBe(bar.build);
    expect(before.hud.includes('library')).toBe(bar.library);
    expect(before.hud.includes('code')).toBe(bar.programs);
    expect(before.buildings).toEqual(bar.unlockedBuildings.map((t) => BUILDING_DEFS[t].label));

    state.world.flags.add('library_open');
    expect(buildTurnContext(state).available!.hud).toContain('library');
  });

  it('captureEvalSnapshot produces context and all 7 parameterless read tools', () => {
    const state = setupState();
    const snap = captureEvalSnapshot(state);
    expect(snap.context).toBeDefined();
    expect(Object.keys(snap.tools).sort()).toEqual([
      'get_code_diagnostics',
      'get_current_objective',
      'get_objective_hints',
      'get_player_code',
      'get_player_progress',
      'get_runtime_trace',
      'get_world_summary',
    ]);
  });
});

function openTextMachine(state: AssistantGameState, source: string, name = 'Cart-Test') {
  const machine = state.world.addMachine(name, 4, 6, 'idle');
  state.world.addProgram(`${name} program`, source, [machine.id]);
  state.terminalMachineId = machine.id;
  state.terminalBuildingId = null;
  state.ordersOpen = false;
  return machine;
}

describe('visual signal tools (GAME-3)', () => {
  afterEach(() => {
    useGame.setState({
      panel: null,
      libraryEntry: null,
      cameraFocus: null,
      assistantHighlightLine: null,
      assistantCoachHighlight: null,
    });
  });

  it('matches output_schema.required for every signal tool and leaves the world unchanged', () => {
    const state = setupState();
    openTextMachine(state, 'set speed to 1\nset cargo to 0');
    const building = state.world.buildings[0]!;
    const page = allPages().find((entry) => pageOpen(state.world, entry.id));
    expect(page).toBeDefined();
    const recorded = recordingUi();

    expectStableWorld(state, () => {
      const highlighted = executeAssistantTool(state, 'highlight_code_line', { line: 1 }, recorded.ui);
      const focused = executeAssistantTool(
        state,
        'focus_camera',
        { target_id: building.id, kind: 'building' },
        recorded.ui,
      );
      const opened = executeAssistantTool(state, 'open_library_page', { page_id: page!.id }, recorded.ui);
      const pointed = executeAssistantTool(state, 'point_at_hud', { element: 'goal' }, recorded.ui);

      for (const [name, res] of [
        ['highlight_code_line', highlighted],
        ['focus_camera', focused],
        ['open_library_page', opened],
        ['point_at_hud', pointed],
      ] as const) {
        expect(res.ok, `${name} failed: ${res.error}`).toBe(true);
        const tool = contract.tools.find((entry) => entry.name === name);
        const data = res.result as Record<string, unknown>;
        expect(Object.keys(data).sort()).toEqual([...(tool?.output_schema.required ?? [])].sort());
      }
    });

    expect(recorded.calls.map((call) => call.op)).toEqual([
      'highlightCodeLine',
      'focusCamera',
      'openLibraryPage',
      'pointAtHud',
    ]);
  });

  it('highlight_code_line reports editor_closed, target_not_found, and line_out_of_range', () => {
    const state = setupState();
    const recorded = recordingUi();
    const closed = executeAssistantTool(state, 'highlight_code_line', { line: 1 }, recorded.ui);
    expect(closed).toEqual({ ok: false, error: 'editor_closed' });

    const missing = executeAssistantTool(
      state,
      'highlight_code_line',
      { line: 1, machine_id: 'no-such-machine' },
      recorded.ui,
    );
    expect(missing).toEqual({ ok: false, error: 'target_not_found' });

    const machine = openTextMachine(state, 'set speed to 1\nset cargo to 0');
    const other = state.world.addMachine('Other-Cart', 8, 8, 'idle');
    state.world.addProgram('Other', 'set speed to 2', [other.id]);

    expectStableWorld(state, () => {
      expect(
        executeAssistantTool(state, 'highlight_code_line', { line: 1, machine_id: other.id }, recorded.ui),
      ).toEqual({ ok: false, error: 'editor_closed' });
      expect(
        executeAssistantTool(state, 'highlight_code_line', { line: 0 }, recorded.ui),
      ).toEqual({ ok: false, error: 'line_out_of_range' });
      expect(
        executeAssistantTool(state, 'highlight_code_line', { line: 1.5 }, recorded.ui),
      ).toEqual({ ok: false, error: 'line_out_of_range' });
      expect(
        executeAssistantTool(state, 'highlight_code_line', { line: 3 }, recorded.ui),
      ).toEqual({ ok: false, error: 'line_out_of_range' });
      expect(
        executeAssistantTool(state, 'highlight_code_line', { line: '2' }, recorded.ui),
      ).toEqual({ ok: false, error: 'line_out_of_range' });

      const ok = executeAssistantTool(
        state,
        'highlight_code_line',
        { line: 2, machine_id: 'cart-test' },
        recorded.ui,
      );
      expect(ok).toEqual({ ok: true, result: { highlighted: true, line: 2 } });
    });

    expect(recorded.calls).toEqual([
      {
        op: 'highlightCodeLine',
        payload: { line: 2, machineId: machine.id, buildingId: null, orders: false },
      },
    ]);
  });

  it('treats a card editor as closed until the text editor is showing', () => {
    const state = setupState();
    const machine = openTextMachine(state, 'go to hub\npick up materials');
    const recorded = recordingUi();
    expect(
      executeAssistantTool(state, 'highlight_code_line', { line: 1, machine_id: machine.id }, recorded.ui),
    ).toEqual({ ok: false, error: 'editor_closed' });

    state.world.flags.add('text_editing');
    state.codeTextMode = true;
    const before = worldFingerprint(state.world);
    const ok = executeAssistantTool(state, 'highlight_code_line', { line: 2 }, recorded.ui);
    expect(ok).toEqual({ ok: true, result: { highlighted: true, line: 2 } });
    expect(worldFingerprint(state.world)).toBe(before);
    expect(recorded.calls).toEqual([
      {
        op: 'highlightCodeLine',
        payload: { line: 2, machineId: machine.id, buildingId: null, orders: false },
      },
    ]);
  });

  it('highlights the open building editor or orders editor without writing code', () => {
    const state = setupState();
    const building = state.world.buildings[0]!;
    building.codeSource = 'pump water';
    building.codeDraft = 'pump water\nsay "hi"\nsay "ok"';
    state.terminalBuildingId = building.id;
    const recorded = recordingUi();

    expectStableWorld(state, () => {
      expect(
        executeAssistantTool(state, 'highlight_code_line', { line: 4, building_id: building.name.toUpperCase() }, recorded.ui),
      ).toEqual({ ok: false, error: 'line_out_of_range' });
      expect(
        executeAssistantTool(state, 'highlight_code_line', { line: 3, building_id: building.id }, recorded.ui),
      ).toEqual({ ok: true, result: { highlighted: true, line: 3 } });
    });

    state.terminalBuildingId = null;
    state.ordersOpen = true;
    state.world.ordersSource = 'wait 1\nwait 2';
    expectStableWorld(state, () => {
      expect(executeAssistantTool(state, 'highlight_code_line', { line: 2 }, recorded.ui)).toEqual({
        ok: true,
        result: { highlighted: true, line: 2 },
      });
    });
    expect(recorded.calls[1]).toEqual({
      op: 'highlightCodeLine',
      payload: { line: 2, machineId: null, buildingId: null, orders: true },
    });
  });

  it('focus_camera resolves id then name and rejects unknown targets', () => {
    const state = setupState();
    const building = state.world.buildings[0]!;
    const machine = openTextMachine(state, 'set speed to 1');
    const recorded = recordingUi();
    const buildingPos = state.world.entityPosition({ kind: 'building', id: building.id });
    const machinePos = state.world.entityPosition({ kind: 'machine', id: machine.id });

    expectStableWorld(state, () => {
      expect(executeAssistantTool(state, 'focus_camera', { target_id: 'missing' }, recorded.ui)).toEqual({
        ok: false,
        error: 'target_not_found',
      });
      expect(
        executeAssistantTool(state, 'focus_camera', { target_id: building.id, kind: 'machine' }, recorded.ui),
      ).toEqual({ ok: false, error: 'target_not_found' });
      expect(
        executeAssistantTool(state, 'focus_camera', { target_id: machine.id, kind: 'node' }, recorded.ui),
      ).toEqual({ ok: false, error: 'target_not_found' });

      expect(
        executeAssistantTool(state, 'focus_camera', { target_id: building.name.toUpperCase() }, recorded.ui),
      ).toEqual({ ok: true, result: { focused: true, target_id: building.id } });
      expect(
        executeAssistantTool(state, 'focus_camera', { target_id: machine.name, kind: 'machine' }, recorded.ui),
      ).toEqual({ ok: true, result: { focused: true, target_id: machine.id } });
    });

    expect(recorded.calls).toEqual([
      { op: 'focusCamera', payload: { x: buildingPos!.x, z: buildingPos!.z } },
      { op: 'focusCamera', payload: { x: machinePos!.x, z: machinePos!.z } },
    ]);
  });

  it('open_library_page refuses missing and locked pages and opens an unlocked page', () => {
    const state = setupState();
    const recorded = recordingUi();
    const locked = LIBRARY.find((page) => !pageOpen(state.world, page.id));
    const open = allPages().find((page) => pageOpen(state.world, page.id));
    expect(locked).toBeDefined();
    expect(open).toBeDefined();

    expectStableWorld(state, () => {
      expect(executeAssistantTool(state, 'open_library_page', { page_id: 'nope' }, recorded.ui)).toEqual({
        ok: false,
        error: 'page_not_found',
      });
      expect(executeAssistantTool(state, 'open_library_page', {}, recorded.ui)).toEqual({
        ok: false,
        error: 'page_not_found',
      });
      expect(
        executeAssistantTool(state, 'open_library_page', { page_id: locked!.id }, recorded.ui),
      ).toEqual({ ok: false, error: 'page_locked' });
      expect(executeAssistantTool(state, 'open_library_page', { page_id: open!.id }, recorded.ui)).toEqual({
        ok: true,
        result: { opened: true, page_id: open!.id },
      });
    });
    expect(recorded.calls).toEqual([{ op: 'openLibraryPage', payload: open!.id }]);
  });

  it('point_at_hud accepts only the four coach elements', () => {
    const state = setupState();
    const recorded = recordingUi();
    expectStableWorld(state, () => {
      for (const element of ['build', 'library', 'code', 'goal'] as const) {
        expect(executeAssistantTool(state, 'point_at_hud', { element }, recorded.ui)).toEqual({
          ok: true,
          result: { pointed: true, element },
        });
      }
      expect(executeAssistantTool(state, 'point_at_hud', { element: 'map' }, recorded.ui)).toEqual({
        ok: false,
        error: 'unknown_hud_element',
      });
      expect(executeAssistantTool(state, 'point_at_hud', { element: 'Goal' }, recorded.ui)).toEqual({
        ok: false,
        error: 'unknown_hud_element',
      });
      expect(executeAssistantTool(state, 'point_at_hud', {}, recorded.ui)).toEqual({
        ok: false,
        error: 'unknown_hud_element',
      });
    });
    expect(recorded.calls.map((call) => call.payload)).toEqual(['build', 'library', 'code', 'goal']);
  });

  it('default UI actions write only visual store fields', () => {
    const state = setupState();
    const machine = openTextMachine(state, 'set speed to 1\nset cargo to 0');
    const building = state.world.buildings[0]!;
    const page = allPages().find((entry) => pageOpen(state.world, entry.id))!;
    const before = worldFingerprint(state.world);
    const started = performance.now();

    const focused = executeAssistantTool(state, 'focus_camera', { target_id: building.id });
    const pos = state.world.entityPosition({ kind: 'building', id: building.id })!;
    expect(focused).toEqual({ ok: true, result: { focused: true, target_id: building.id } });
    const camera = useGame.getState().cameraFocus;
    expect(camera?.x).toBe(pos.x);
    expect(camera?.z).toBe(pos.z);
    expect(camera!.ts).toBeGreaterThanOrEqual(started);

    const locked = LIBRARY.find((entry) => !pageOpen(state.world, entry.id));
    expect(locked).toBeDefined();
    expect(executeAssistantTool(state, 'open_library_page', { page_id: locked!.id }).ok).toBe(false);
    expect(useGame.getState().panel).toBeNull();
    expect(executeAssistantTool(state, 'open_library_page', { page_id: page.id })).toEqual({
      ok: true,
      result: { opened: true, page_id: page.id },
    });
    expect(useGame.getState().panel).toBe('library');
    expect(useGame.getState().libraryEntry).toBe(page.id);

    const pointedAt = performance.now();
    expect(executeAssistantTool(state, 'point_at_hud', { element: 'library' })).toEqual({
      ok: true,
      result: { pointed: true, element: 'library' },
    });
    const coach = useGame.getState().assistantCoachHighlight;
    expect(coach?.element).toBe('library');
    expect(coach!.until).toBeGreaterThanOrEqual(pointedAt + ASSISTANT_COACH_PULSE_MS - 5);
    expect(coach!.until).toBeLessThanOrEqual(performance.now() + ASSISTANT_COACH_PULSE_MS);
    expect(ASSISTANT_COACH_PULSE_MS).toBe(5000);

    expect(executeAssistantTool(state, 'highlight_code_line', { line: 1 })).toEqual({
      ok: true,
      result: { highlighted: true, line: 1 },
    });
    expect(useGame.getState().assistantHighlightLine).toMatchObject({
      line: 1,
      machineId: machine.id,
      buildingId: null,
      orders: false,
    });
    expect(worldFingerprint(state.world)).toBe(before);
  });
});
