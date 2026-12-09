import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildTurnContext,
  type AssistantGameState,
} from '../../src/game/assistant/summarize';
import {
  captureEvalSnapshot,
  executeAssistantTool,
  PHASE_3_SIGNAL_TOOLS,
  READ_TOOL_HANDLERS,
} from '../../src/game/assistant/toolHandlers';
import { allPages, LIBRARY, pageOpen } from '../../src/game/content/library';
import { CampaignDirector, MISSIONS } from '../../src/game/content/missions';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { buildTerrainOracle } from '../../src/game/terrain';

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

describe('assistant tool contract and handlers (GAME-1)', () => {
  it('covers every tool in shared/assistant-tools.json (8 read handlers + 4 Phase-3 stubs)', () => {
    const contractNames = new Set(contract.tools.map((t) => t.name));
    const readNames = new Set(Object.keys(READ_TOOL_HANDLERS));

    expect(readNames.size).toBe(8);
    for (const name of readNames) {
      expect(contractNames.has(name)).toBe(true);
    }
    for (const name of contractNames) {
      const covered = readNames.has(name) || PHASE_3_SIGNAL_TOOLS.has(name);
      expect(covered, `Tool ${name} is neither implemented nor tracked as Phase-3`).toBe(true);
    }
  });

  it('returns clean not_implemented error for Phase-3 signal tools in GAME-1', () => {
    const state = setupState();
    for (const name of PHASE_3_SIGNAL_TOOLS) {
      const res = executeAssistantTool(state, name, {});
      expect(res).toEqual({ ok: false, error: 'not_implemented' });
    }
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

  it('parses chapter 6B (logs) as integer 6 in get_player_progress', () => {
    const state = setupState();
    const logsIdx = MISSIONS.findIndex((m) => m.id === 'logs');
    expect(logsIdx).toBeGreaterThanOrEqual(0);
    state.director!.s.missionIndex = logsIdx;
    state.director!.s.phase = 'active';

    const res = executeAssistantTool(state, 'get_player_progress', {});
    expect(res.ok).toBe(true);
    const data = res.result as { chapter: number; completed_missions: string[] };
    expect(Number.isInteger(data.chapter)).toBe(true);
    expect(data.chapter).toBe(6);
    expect(data.completed_missions).toHaveLength(logsIdx);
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
      'diagnostics',
      'has_more_hints',
      'hints',
      'in_code_lesson',
      'objective',
    ]);
    expect(typeof ctx.in_code_lesson).toBe('boolean');
    expect(Array.isArray(ctx.hints)).toBe(true);
    expect(ctx.diagnostics).toEqual([]);

    const codeRes = executeAssistantTool(state, 'get_player_code', {});
    expect(codeRes).toEqual({ ok: true, result: { owner: 'none', source: '' } });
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
