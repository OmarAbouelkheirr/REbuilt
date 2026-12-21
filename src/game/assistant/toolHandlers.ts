import { visibleOrdersEditor } from '../ui/editors/ordersProgram';
import { visibleEditor } from '../ui/editors/pilot';
/**
 * Tool handlers for the AI assistant.
 * Read tools (GAME-1) and visual signal tools (GAME-3) from shared/assistant-tools.json.
 * Signal tools never mutate GameWorld — they only call AssistantUiActions.
 * Locked library pages are never opened or returned.
 */
import { allPages, pageOpen } from '../content/library';
import { useGame } from '../store';
import { sourceToCards } from '../ui/editors/cards';
import {
  buildTurnContext,
  buildingSource,
  visibleBuildingEditor,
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

export type ToolHandler = (state: AssistantGameState, args: Record<string, unknown>) => ToolResultPayload;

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

/** HUD controls the assistant is allowed to point at. Matches `HighlightId`. */
export const HUD_ELEMENTS = ['build', 'library', 'code', 'goal'] as const;
export type HudElement = (typeof HUD_ELEMENTS)[number];

/** How long `point_at_hud` keeps the coach pulse visible. */
export const ASSISTANT_COACH_PULSE_MS = 5000;

export interface CodeLineHighlight {
  line: number;
  machineId: string | null;
  buildingId: string | null;
  orders: boolean;
}

/**
 * Visual side effects for the four signal tools.
 * The default implementation writes Zustand UI state. Tests inject a fake
 * so handlers stay free of React and the DOM.
 */
export interface AssistantUiActions {
  highlightCodeLine(spec: CodeLineHighlight): void;
  focusCamera(pos: { x: number; z: number }): void;
  openLibraryPage(pageId: string): void;
  pointAtHud(element: HudElement): void;
}

type SignalToolHandler = (
  state: AssistantGameState,
  args: Record<string, unknown>,
  ui: AssistantUiActions,
) => ToolResultPayload;

type IdArg = string | undefined | 'invalid';

function readId(value: unknown): IdArg {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') return 'invalid';
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function parseLine(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null;
  return value;
}

/** CodeMirror treats an empty document as one line, and a trailing newline as an extra line. */
function editorLineCount(source: string): number {
  return source.split('\n').length;
}

function findMachine(world: AssistantGameState['world'], raw: string) {
  return (
    world.machine(raw) ?? world.machines.find((machine) => machine.name.toLowerCase() === raw.toLowerCase())
  );
}

function findBuilding(world: AssistantGameState['world'], raw: string) {
  return (
    world.building(raw) ??
    world.buildings.find((building) => building.name.toLowerCase() === raw.toLowerCase())
  );
}

/** True when the machine terminal is showing the CodeMirror line editor, not the card editor. */
function machineShowsCodeMirror(
  state: AssistantGameState,
  program: { readOnly?: boolean; source: string },
): boolean {
  const editor = visibleEditor.get(state.world);
  if (editor && editor.machine === state.terminalMachineId) return editor.mode === 'Code';
  if (program.readOnly) return true;
  if (sourceToCards(program.source) === null) return true;
  return state.world.flags.has('text_editing') && state.codeTextMode === true;
}

function machineEditor(state: AssistantGameState, machineId: string): { lineCount: number } | null {
  if (state.terminalMachineId !== machineId) return null;
  const machine = state.world.machine(machineId);
  if (!machine?.programId) return null;
  const program = state.world.program(machine.programId);
  if (!program || !machineShowsCodeMirror(state, program)) return null;
  return { lineCount: editorLineCount(program.source) };
}

function buildingEditor(state: AssistantGameState, buildingId: string): { lineCount: number } | null {
  if (state.terminalBuildingId !== buildingId) return null;
  const visible = visibleBuildingEditor.get(state.world);
  if (visible?.id === buildingId && visible.mode === 'Cards') return null;
  const building = state.world.building(buildingId);
  if (!building) return null;
  const source = buildingSource(state.world, building);
  return { lineCount: editorLineCount(source) };
}

function resolveLineEditor(
  state: AssistantGameState,
  machine: { id: string } | null,
  building: { id: string } | null,
): (CodeLineHighlight & { lineCount: number }) | null {
  if (machine) {
    const editor = machineEditor(state, machine.id);
    if (!editor) return null;
    return { line: 0, lineCount: editor.lineCount, machineId: machine.id, buildingId: null, orders: false };
  }
  if (building) {
    const editor = buildingEditor(state, building.id);
    if (!editor) return null;
    return { line: 0, lineCount: editor.lineCount, machineId: null, buildingId: building.id, orders: false };
  }
  if (state.terminalMachineId) {
    const editor = machineEditor(state, state.terminalMachineId);
    if (!editor) return null;
    return {
      line: 0,
      lineCount: editor.lineCount,
      machineId: state.terminalMachineId,
      buildingId: null,
      orders: false,
    };
  }
  if (state.terminalBuildingId) {
    const editor = buildingEditor(state, state.terminalBuildingId);
    if (!editor) return null;
    return {
      line: 0,
      lineCount: editor.lineCount,
      machineId: null,
      buildingId: state.terminalBuildingId,
      orders: false,
    };
  }
  if (state.ordersOpen) {
    const visible = visibleOrdersEditor.get(state.world);
    if (visible && visible.mode !== 'Code') return null;
    return {
      line: 0,
      lineCount: editorLineCount(state.world.ordersSource),
      machineId: null,
      buildingId: null,
      orders: true,
    };
  }
  return null;
}

function parseFocusKind(value: unknown): 'building' | 'machine' | undefined | 'invalid' {
  if (value === undefined || value === null) return undefined;
  if (value === 'building' || value === 'machine') return value;
  return 'invalid';
}

function resolveCameraTarget(
  world: AssistantGameState['world'],
  targetId: string,
  kind: 'building' | 'machine' | undefined,
): { id: string; kind: 'building' | 'machine' } | null {
  const searchBuildings = kind !== 'machine';
  const searchMachines = kind !== 'building';
  if (searchBuildings) {
    const byId = world.building(targetId);
    if (byId) return { id: byId.id, kind: 'building' };
  }
  if (searchMachines) {
    const byId = world.machine(targetId);
    if (byId) return { id: byId.id, kind: 'machine' };
  }
  const folded = targetId.toLowerCase();
  if (searchBuildings) {
    const byName = world.buildings.find((building) => building.name.toLowerCase() === folded);
    if (byName) return { id: byName.id, kind: 'building' };
  }
  if (searchMachines) {
    const byName = world.machines.find((machine) => machine.name.toLowerCase() === folded);
    if (byName) return { id: byName.id, kind: 'machine' };
  }
  return null;
}

function isHudElement(value: unknown): value is HudElement {
  return typeof value === 'string' && (HUD_ELEMENTS as readonly string[]).includes(value);
}

export const SIGNAL_TOOL_HANDLERS: Record<string, SignalToolHandler> = {
  highlight_code_line(state, args, ui) {
    const machineRaw = readId(args.machine_id);
    if (machineRaw === 'invalid') return { ok: false, error: 'target_not_found' };
    const buildingRaw = readId(args.building_id);
    if (buildingRaw === 'invalid') return { ok: false, error: 'target_not_found' };

    const machine = machineRaw ? (findMachine(state.world, machineRaw) ?? null) : null;
    if (machineRaw && !machine) return { ok: false, error: 'target_not_found' };
    const building = buildingRaw ? (findBuilding(state.world, buildingRaw) ?? null) : null;
    if (buildingRaw && !building) return { ok: false, error: 'target_not_found' };

    const editor = resolveLineEditor(state, machine, building);
    if (!editor) return { ok: false, error: 'editor_closed' };

    const line = parseLine(args.line);
    if (line === null || line < 1 || line > editor.lineCount) {
      return { ok: false, error: 'line_out_of_range' };
    }

    ui.highlightCodeLine({
      line,
      machineId: editor.machineId,
      buildingId: editor.buildingId,
      orders: editor.orders,
    });
    return { ok: true, result: { highlighted: true, line } };
  },

  focus_camera(state, args, ui) {
    const targetRaw = readId(args.target_id);
    if (!targetRaw || targetRaw === 'invalid') return { ok: false, error: 'target_not_found' };
    const kind = parseFocusKind(args.kind);
    if (kind === 'invalid') return { ok: false, error: 'target_not_found' };
    const target = resolveCameraTarget(state.world, targetRaw, kind);
    if (!target) return { ok: false, error: 'target_not_found' };
    const pos =
      target.kind === 'building'
        ? state.world.entityPosition({ kind: 'building', id: target.id })
        : state.world.entityPosition({ kind: 'machine', id: target.id });
    if (!pos) return { ok: false, error: 'target_not_found' };
    ui.focusCamera({ x: pos.x, z: pos.z });
    return { ok: true, result: { focused: true, target_id: target.id } };
  },

  open_library_page(state, args, ui) {
    const pageRaw = readId(args.page_id);
    if (!pageRaw || pageRaw === 'invalid') return { ok: false, error: 'page_not_found' };
    const page = allPages().find((entry) => entry.id === pageRaw);
    if (!page) return { ok: false, error: 'page_not_found' };
    if (!pageOpen(state.world, page.id)) return { ok: false, error: 'page_locked' };
    ui.openLibraryPage(page.id);
    return { ok: true, result: { opened: true, page_id: page.id } };
  },

  point_at_hud(state, args, ui) {
    void state;
    if (!isHudElement(args.element)) return { ok: false, error: 'unknown_hud_element' };
    ui.pointAtHud(args.element);
    return { ok: true, result: { pointed: true, element: args.element } };
  },
};

/** Phase-3 signal tool names. Handlers live in SIGNAL_TOOL_HANDLERS. */
export const PHASE_3_SIGNAL_TOOLS = new Set<string>(Object.keys(SIGNAL_TOOL_HANDLERS));

/** Writes the visual store fields the terminals, camera, library, and coach mark already read. */
export const defaultAssistantUiActions: AssistantUiActions = {
  highlightCodeLine(spec) {
    useGame.setState({
      assistantHighlightLine: {
        line: spec.line,
        ts: performance.now(),
        machineId: spec.machineId,
        buildingId: spec.buildingId,
        orders: spec.orders,
      },
    });
  },
  focusCamera(pos) {
    useGame.setState({ cameraFocus: { x: pos.x, z: pos.z, ts: performance.now() } });
  },
  openLibraryPage(pageId) {
    useGame.setState({ panel: 'library', libraryEntry: pageId });
  },
  pointAtHud(element) {
    useGame.setState({
      assistantCoachHighlight: {
        element,
        until: performance.now() + ASSISTANT_COACH_PULSE_MS,
      },
    });
  },
};

/** Dispatches a server `tool_request` to the corresponding game handler. */
export function executeAssistantTool(
  state: AssistantGameState,
  name: string,
  args: Record<string, unknown> = {},
  ui: AssistantUiActions = defaultAssistantUiActions,
): ToolResultPayload {
  const safeArgs = args ?? {};
  try {
    const read = READ_TOOL_HANDLERS[name];
    if (read) return read(state, safeArgs);
    const signal = SIGNAL_TOOL_HANDLERS[name];
    if (signal) return signal(state, safeArgs, ui);
    return { ok: false, error: `unknown_tool:${name}` };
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
