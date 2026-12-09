/**
 * Read-only tool handlers for the AI assistant (GAME-1).
 * Implements the 8 Phase-1 read tools defined in shared/assistant-tools.json.
 * Never mutates game state and never exposes locked library pages or unlocked-yet hints.
 */
import { allPages, pageOpen } from '../content/library';
import {
  buildTurnContext,
  formatLibraryPageBody,
  resolvePlayerCode,
  summarizeCurrentObjective,
  summarizeDiagnostics,
  summarizePlayerProgress,
  summarizeRuntimeTrace,
  summarizeWorld,
  type AssistantGameState,
  type TurnContext,
} from './summarize';

export interface ToolResultPayload {
  ok: boolean;
  result?: unknown;
  error?: string;
}

export type ToolHandler = (
  state: AssistantGameState,
  args: Record<string, unknown>,
) => ToolResultPayload;

function asOptionalString(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim().length > 0 ? v : undefined;
}

export const READ_TOOL_HANDLERS: Record<string, ToolHandler> = {
  get_current_objective(state) {
    return { ok: true, result: summarizeCurrentObjective(state) };
  },

  get_objective_hints(state) {
    if (!state.director) {
      return { ok: true, result: { hints: [], has_more_hints: false } };
    }
    const view = state.director.view(state.world);
    return {
      ok: true,
      result: {
        hints: [...view.hints],
        has_more_hints: view.hasMoreHints,
      },
    };
  },

  get_player_code(state, args) {
    const res = resolvePlayerCode(state, {
      machine_id: asOptionalString(args.machine_id),
      building_id: asOptionalString(args.building_id),
    });
    if (!res.ok) return { ok: false, error: res.error };
    return {
      ok: true,
      result: {
        owner: res.data.owner,
        source: res.data.source,
      },
    };
  },

  get_code_diagnostics(state, args) {
    const res = summarizeDiagnostics(state, {
      machine_id: asOptionalString(args.machine_id),
      building_id: asOptionalString(args.building_id),
    });
    if (!res.ok) return { ok: false, error: res.error };
    return {
      ok: true,
      result: {
        diagnostics: res.diagnostics,
      },
    };
  },

  get_runtime_trace(state, args) {
    const rawSteps = args.steps;
    const steps = typeof rawSteps === 'number' && Number.isFinite(rawSteps) ? rawSteps : 10;
    return {
      ok: true,
      result: summarizeRuntimeTrace(state, steps),
    };
  },

  get_world_summary(state) {
    return {
      ok: true,
      result: summarizeWorld(state.world),
    };
  },

  get_player_progress(state) {
    return {
      ok: true,
      result: summarizePlayerProgress(state),
    };
  },

  get_library_entry(state, args) {
    const pageId = asOptionalString(args.page_id);
    if (!pageId) return { ok: false, error: 'page_not_found' };
    const page = allPages().find((p) => p.id === pageId);
    if (!page) return { ok: false, error: 'page_not_found' };
    if (!pageOpen(state.world, page.id)) return { ok: false, error: 'page_locked' };
    return {
      ok: true,
      result: {
        page_id: page.id,
        title: page.title,
        body: formatLibraryPageBody(state.world, page),
      },
    };
  },
};

/** Phase-3 signal tools are declared in shared/assistant-tools.json and implemented in GAME-3. */
export const PHASE_3_SIGNAL_TOOLS = new Set<string>([
  'highlight_code_line',
  'focus_camera',
  'open_library_page',
  'point_at_hud',
]);

/** Dispatches a server `tool_request` to the corresponding game handler. */
export function executeAssistantTool(
  state: AssistantGameState,
  name: string,
  args: Record<string, unknown> = {},
): ToolResultPayload {
  const handler = READ_TOOL_HANDLERS[name];
  if (!handler) {
    if (PHASE_3_SIGNAL_TOOLS.has(name)) {
      return { ok: false, error: 'not_implemented' };
    }
    return { ok: false, error: `unknown_tool:${name}` };
  }
  try {
    return handler(state, args ?? {});
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'tool_execution_error',
    };
  }
}

export interface EvalSnapshot {
  captured_at: string;
  context: TurnContext;
  tools: Record<string, unknown>;
}

/** Captures all read tool outputs + turn context for ai-server evals (dev builds only). */
export function captureEvalSnapshot(state: AssistantGameState): EvalSnapshot {
  const tools: Record<string, unknown> = {};
  for (const name of Object.keys(READ_TOOL_HANDLERS)) {
    if (name === 'get_library_entry') continue;
    const res = executeAssistantTool(state, name, {});
    if (res.ok) tools[name] = res.result;
  }
  return {
    captured_at: new Date().toISOString(),
    context: buildTurnContext(state),
    tools,
  };
}
