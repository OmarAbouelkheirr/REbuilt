import { visibleEditor, instructions, lessonGoal } from '../ui/editors/pilot';
import { ordersGoal, ordersInstructions, visibleOrdersEditor } from '../ui/editors/ordersProgram';
/**
 * Pure summarizers that convert live REBOOT game state into the compact JSON shapes
 * required by the AI assistant protocol (ai-server/app/protocol.py) and
 * shared/assistant-tools.json.
 */
import { analyzeProgram, type Diagnostic, type RuntimeStatus } from '../../script';
import { allPages, pageOpen, type LibraryEntry } from '../content/library';
import { isCartWorkOrder } from '../content/workOrders';
import { MISSIONS, type CampaignDirector } from '../content/missions';
import type { GameWorld } from '../sim/world';
import type { Building } from '../sim/types';
import { BUILDING_DEFS } from '../sim/defs';
import { commandBarAvailability } from '../commandBar';
import { TEXT_LESSONS } from '../ui/concepts/lessons';

export const visibleBuildingEditor = new WeakMap<GameWorld, { id: string; mode: 'Cards' | 'Code' }>();

export interface AssistantGameState {
  world: GameWorld;
  director: CampaignDirector | null;
  terminalMachineId?: string | null;
  terminalBuildingId?: string | null;
  ordersOpen?: boolean;
  /** Mirrors the store flag: card-legal programs stay on the card editor until this is on. */
  codeTextMode?: boolean;
}

/** Matches ai-server/app/protocol.py `ActiveWorkOrderContext` (extra="forbid"). */
export interface ActiveWorkOrderContext {
  id: string;
  goal: string;
  status: 'active' | 'solved-preview';
  target: string;
  failed_fixtures: string[];
  current_code: string;
}

/** Matches ai-server/app/protocol.py `TurnContext` (extra="forbid"). */
export interface TurnContext {
  objective: string | null;
  objective_id?: string;
  mission_id?: string;
  progress?: [number, number];
  player: {
    day: number;
    night: boolean;
    action: string;
    carrying: GameWorld['hero']['carrying'];
  };
  hints: string[];
  has_more_hints: boolean;
  diagnostics: CompactDiagnostic[];
  in_code_lesson: boolean;
  open_editor?: string | null;
  /** What the player can use right now, so HUB never sends them to something still locked. */
  available?: AvailableNow;
  active_work_order?: ActiveWorkOrderContext | null;
}

export interface AvailableNow {
  chapter: number;
  /** Command-bar buttons that show: `goal` always, plus build/code/library/report/logs once unlocked. */
  hud: string[];
  /** Shop labels of the buildings the player can place. */
  buildings: string[];
}

export function availableNow(state: AssistantGameState): AvailableNow {
  const a = commandBarAvailability(state.world, state.director);
  const hud = ['goal'];
  if (a.build) hud.push('build');
  if (a.programs) hud.push('code');
  if (a.library) hud.push('library');
  if (a.report) hud.push('report');
  if (a.logs) hud.push('logs');
  return {
    chapter: currentChapter(state.director),
    hud,
    buildings: a.unlockedBuildings.map((t) => BUILDING_DEFS[t].label),
  };
}

function currentChapter(director: AssistantGameState['director']): number {
  if (director?.s?.phase === 'free') return MISSIONS.length;
  const parsed = Number.parseInt(director?.mission?.number ?? '1', 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

export interface CompactDiagnostic {
  severity: string;
  line: number;
  from: number;
  to: number;
  message: string;
}

export interface CurrentObjectiveSummary {
  mission_id: string;
  mission_title: string;
  objective_id: string;
  objective_text: string;
  progress?: string;
  giver: string;
  dialogue: Array<{ speaker: string; text: string }>;
  lesson: { watch?: string; fix: string; why: string } | null;
}

export interface WorldSummary {
  buildings: Array<{ id: string; kind: string }>;
  inventory: Record<string, number>;
  machines: Array<{ id: string; kind: string; state: string }>;
}

export interface RuntimeTraceSummary {
  status: RuntimeStatus;
  last_error: { line: number; message: string } | null;
  recent_steps: Array<{ line: number; summary: string }>;
}

export interface ResolvedCode {
  owner: string;
  source: string;
  isOrders: boolean;
}

function compactDiagnostics(diags: Diagnostic[]): CompactDiagnostic[] {
  return diags.map((d) => ({
    severity: d.severity,
    line: Math.max(1, d.line),
    from: Math.max(0, d.from),
    to: Math.max(0, d.to),
    message: d.message,
  }));
}

export function buildingSource(world: GameWorld, building: Building): string {
  return building.codeDraft ?? building.codeSource ?? world.defaultBuildingCode(building);
}

/** Resolves the player's currently open program or an explicitly requested machine/building program. */
export function resolvePlayerCode(
  state: AssistantGameState,
  opts?: { machine_id?: string; building_id?: string },
): { ok: true; data: ResolvedCode } | { ok: false; error: string } {
  const { world } = state;

  if (opts?.machine_id) {
    const target = opts.machine_id.trim();
    const m =
      world.machine(target) ?? world.machines.find((x) => x.name.toLowerCase() === target.toLowerCase());
    if (!m) return { ok: false, error: 'machine_not_found' };
    const prog = m.programId ? world.programs.find((p) => p.id === m.programId) : undefined;
    return { ok: true, data: { owner: `machine:${m.id}`, source: prog?.source ?? '', isOrders: false } };
  }

  if (opts?.building_id) {
    const target = opts.building_id.trim();
    const b =
      world.building(target) ?? world.buildings.find((x) => x.name.toLowerCase() === target.toLowerCase());
    if (!b) return { ok: false, error: 'building_not_found' };
    return { ok: true, data: { owner: `building:${b.id}`, source: buildingSource(world, b), isOrders: false } };
  }

  if (state.terminalMachineId) {
    const m = world.machine(state.terminalMachineId);
    if (m) {
      const prog = m.programId ? world.programs.find((p) => p.id === m.programId) : undefined;
      return { ok: true, data: { owner: `machine:${m.id}`, source: prog?.source ?? '', isOrders: false } };
    }
  }

  if (state.terminalBuildingId) {
    const b = world.building(state.terminalBuildingId);
    if (b) {
      return { ok: true, data: { owner: `building:${b.id}`, source: buildingSource(world, b), isOrders: false } };
    }
  }

  if (state.ordersOpen) {
    return { ok: true, data: { owner: 'orders', source: world.ordersSource, isOrders: true } };
  }

  return { ok: true, data: { owner: 'none', source: '', isOrders: false } };
}

export function summarizeDiagnostics(
  state: AssistantGameState,
  opts?: { machine_id?: string; building_id?: string },
): { ok: true; diagnostics: CompactDiagnostic[] } | { ok: false; error: string } {
  const resolved = resolvePlayerCode(state, opts);
  if (!resolved.ok) return resolved;
  const { source, isOrders } = resolved.data;
  if (!source.trim()) return { ok: true, diagnostics: [] };
  const diags = isOrders ? analyzeProgram(source).diagnostics : state.world.analyze(source);
  return { ok: true, diagnostics: compactDiagnostics(diags) };
}

export function summarizeCurrentObjective(state: AssistantGameState): CurrentObjectiveSummary {
  const { world, director } = state;
  const dialogue = world.missionDialogueLog.slice(-20).map((d) => ({ speaker: d.speaker, text: d.text }));

  if (!director) {
    return {
      mission_id: 'none',
      mission_title: '',
      objective_id: 'none',
      objective_text: 'No active mission.',
      giver: 'hub',
      dialogue,
      lesson: null,
    };
  }

  const view = director.view(world);
  const m = director.mission;

  if (view.mission && m) {
    const currentObj =
      view.objectives.find((o) => o.current) ?? view.objectives.find((o) => !o.done) ?? view.objectives[0];

    const objectiveId = currentObj?.id ?? 'none';
    const rawText = currentObj?.text ?? m.brief.goal;
    const howTo = currentObj?.howTo?.trim();
    const objectiveText = howTo && howTo !== rawText ? `${rawText} — ${howTo}` : rawText;

    const lessonDef = objectiveId in TEXT_LESSONS ? TEXT_LESSONS[objectiveId] : undefined;
    const lesson = lessonDef
      ? {
          ...(lessonDef.watch ? { watch: lessonDef.watch } : {}),
          fix: lessonDef.fix,
          why: lessonDef.why,
        }
      : null;

    const out: CurrentObjectiveSummary = {
      mission_id: m.id,
      mission_title: m.title,
      objective_id: objectiveId,
      objective_text: objectiveText,
      giver: m.giver,
      dialogue,
      lesson,
    };
    if (currentObj?.progress) {
      out.progress = `${currentObj.progress[0]} of ${currentObj.progress[1]} done`;
    }
    return out;
  }

  if (view.offer) {
    return {
      mission_id: view.offer.missionId,
      mission_title: view.offer.title,
      objective_id: 'offer',
      objective_text: `Accept mission: ${view.offer.title} — ${view.offer.pitch}`,
      giver: view.offer.giver,
      dialogue,
      lesson: null,
    };
  }

  if (view.freePlay) {
    return {
      mission_id: 'free',
      mission_title: 'Free Play',
      objective_id: 'free',
      objective_text: 'Free play: expand and automate the camp.',
      giver: 'hub',
      dialogue,
      lesson: null,
    };
  }

  return {
    mission_id: m?.id ?? 'none',
    mission_title: m?.title ?? '',
    objective_id: 'waiting',
    objective_text: 'Waiting for the next mission.',
    giver: m?.giver ?? 'hub',
    dialogue,
    lesson: null,
  };
}

export function summarizeRuntimeTrace(state: AssistantGameState, steps = 10): RuntimeTraceSummary {
  const { world, terminalMachineId } = state;
  const clamped = Math.max(1, Math.min(50, Math.floor(steps)));
  // Building scripts run once. No machine trace belongs to that editor.
  const rt = terminalMachineId
    ? world.machine(terminalMachineId)?.runtime
    : state.terminalBuildingId
      ? null
      : state.ordersOpen
        ? world.ordersRuntime
        : world.machines.find((m) => m.runtime)?.runtime;
  if (!rt) {
    return { status: 'ready', last_error: null, recent_steps: [] };
  }

  return {
    status: rt.status,
    last_error: rt.error ? { line: Math.max(1, rt.error.line), message: rt.error.message } : null,
    recent_steps: rt.history.slice(-clamped).map((h) => ({
      line: Math.max(1, h.line),
      summary: h.result,
    })),
  };
}

export function summarizeWorld(world: GameWorld): WorldSummary {
  return {
    buildings: world.buildings.map((b) => ({ id: b.id, kind: b.type })),
    inventory: {
      materials: Math.max(0, Math.floor(world.totalStock('materials'))),
      supplies: Math.max(0, Math.floor(world.totalStock('supplies'))),
      repairKits: Math.max(0, Math.floor(world.totalStock('repairKits'))),
    },
    machines: world.machines.map((m) => ({
      id: m.id,
      kind: m.kind,
      state: m.state,
    })),
  };
}

export function summarizePlayerProgress(state: AssistantGameState): {
  chapter: number;
  completed_missions: string[];
  library_pages: Array<{ id: string; title: string }>;
} {
  const { world, director } = state;
  const chapter = currentChapter(director);

  const completedMissions = director
    ? director.s.phase === 'free'
      ? MISSIONS.map((m) => m.id)
      : MISSIONS.slice(0, Math.max(0, director.s.missionIndex)).map((m) => m.id)
    : [];

  const libraryPages = allPages()
    .filter((p) => pageOpen(world, p.id))
    .map((p) => ({ id: p.id, title: p.title }));

  return {
    chapter,
    completed_missions: completedMissions,
    library_pages: libraryPages,
  };
}

export function formatLibraryPageBody(world: GameWorld, page: LibraryEntry): string {
  const sections: string[] = [];
  if (page.summary) sections.push(page.summary);
  if (page.when) sections.push(`When to build: ${page.when}`);
  if (page.body.length > 0) sections.push(page.body.join('\n\n'));
  if (page.examples.length > 0) {
    const ex = page.examples.map((e) => `${e.label}:\n${e.code}`).join('\n\n');
    sections.push(`Examples:\n${ex}`);
  }
  if (page.mistakes && page.mistakes.length > 0) {
    sections.push(`Common mistakes:\n- ${page.mistakes.join('\n- ')}`);
  }
  if (page.more && world.flags.has(page.more.unlockFlag)) {
    const moreParts = [page.more.title, ...page.more.body];
    if (page.more.examples.length > 0) {
      moreParts.push(page.more.examples.map((e) => `${e.label}:\n${e.code}`).join('\n\n'));
    }
    sections.push(moreParts.join('\n\n'));
  }
  return sections.join('\n\n');
}

/** Builds the small per-turn context attached to every `user_message`. */
export function buildTurnContext(state: AssistantGameState): TurnContext {
  const { world, director } = state;
  const view = director ? director.view(world) : null;
  const currentObj = view?.objectives.find((o) => o.current) ?? view?.objectives.find((o) => !o.done) ?? null;

  let objective: string | null = null;
  if (currentObj) {
    const howTo = currentObj.howTo?.trim();
    objective = howTo && howTo !== currentObj.text ? `${currentObj.text} — ${howTo}` : currentObj.text;
  } else if (view?.offer) {
    objective = `Accept mission: ${view.offer.title}`;
  } else if (view?.freePlay) {
    objective = 'Free play: expand and automate the camp.';
  }

  const editor = visibleEditor.get(world);
  const pilot =
    editor && editor.machine === state.terminalMachineId && editor.task === currentObj?.id ? editor : null;
  const ordersEd = visibleOrdersEditor.get(world);
  const ordersPilot =
    ordersEd &&
    state.ordersOpen &&
    !state.terminalMachineId &&
    !state.terminalBuildingId &&
    ordersEd.task === currentObj?.id
      ? ordersEd
      : null;
  if (pilot)
    objective =
      lessonGoal(pilot.task, pilot.mode) + ' Editor: ' + pilot.mode + '. ' + instructions[pilot.mode];
  else if (ordersPilot)
    objective =
      ordersGoal(ordersPilot.task, ordersPilot.mode) +
      ' Editor: ' +
      ordersPilot.mode +
      '. ' +
      ordersInstructions[ordersPilot.mode];
  const inCodeLesson = pilot || ordersPilot ? true : currentObj ? currentObj.id in TEXT_LESSONS : false;
  const hasOpenEditor = Boolean(state.terminalMachineId || state.terminalBuildingId || state.ordersOpen);
  const diagRes = hasOpenEditor ? summarizeDiagnostics(state) : { ok: true as const, diagnostics: [] };

  let openEditor: string | null = null;
  if (state.terminalMachineId) {
    const m = world.machine(state.terminalMachineId);
    openEditor = m ? `machine:${m.name}` : `machine:${state.terminalMachineId}`;
    // Say which editor so HUB talks about cards, blocks, guided or code lines — including Cart-2, requests, logs and Free Play.
    const visibleMachine = editor?.machine === state.terminalMachineId ? editor : null;
    if (visibleMachine) openEditor += ` (${visibleMachine.mode} editor)`;
  } else if (state.terminalBuildingId) {
    const b = world.building(state.terminalBuildingId);
    openEditor = b ? `building:${b.name}` : `building:${state.terminalBuildingId}`;
    const visible = visibleBuildingEditor.get(world);
    if (visible?.id === state.terminalBuildingId) openEditor += ` (${visible.mode} editor)`;
  } else if (state.ordersOpen) {
    openEditor = ordersEd ? `orders (${ordersEd.mode} editor)` : 'orders';
  }

  let editingRequest = false;
  let activeWorkOrder: ActiveWorkOrderContext | null = null;
  const activeWo = world.workOrders.active;
  if (activeWo && activeWo.status !== 'completed') {
    const tpl = world.workOrders.getTemplate();
    if (tpl) {
      let target: string;
      let source = '';
      if (tpl.id === 'nadia-explore') {
        target = 'orders';
        editingRequest = Boolean(state.ordersOpen && !state.terminalMachineId && !state.terminalBuildingId);
        source = world.ordersSource;
      } else if (isCartWorkOrder(tpl)) {
        const cart = world.machines.find((m) => m.name === 'Cart-1' || m.name === 'Hauler');
        target = 'machine:Cart-1';
        editingRequest = !!cart && cart.id === state.terminalMachineId;
        if (cart?.programId) source = world.program(cart.programId)?.source ?? '';
      } else {
        const open = state.terminalBuildingId ? world.building(state.terminalBuildingId) : undefined;
        editingRequest = !state.terminalMachineId && open?.type === tpl.buildingType;
        const building = editingRequest
          ? open
          : world.buildings.find((b) => b.type === tpl.buildingType && b.state === 'operational');
        target = `building:${building?.name ?? BUILDING_DEFS[tpl.buildingType].label}`;
        if (building) source = buildingSource(world, building);
      }
      const goal = tpl.contractPills.map((p) => p.en).join(' · ') || tpl.realWorld.en;
      activeWorkOrder = {
        id: tpl.id,
        goal: goal.slice(0, 400),
        failed_fixtures: [...activeWo.failedFixtureIds],
        current_code: source.slice(0, 2000),
        status: activeWo.status,
        target,
      };
    }
  }

  return {
    objective,
    ...(director?.mission && !view?.freePlay ? { mission_id: director.mission.id } : {}),
    ...(currentObj ? { objective_id: currentObj.id } : {}),
    ...(currentObj?.progress ? { progress: currentObj.progress } : {}),
    player: {
      day: world.day,
      night: world.isNightNow(),
      action: world.hero.task.kind,
      carrying: world.hero.carrying ? { ...world.hero.carrying } : null,
    },
    hints: view ? [...view.hints] : [],
    has_more_hints: view ? view.hasMoreHints : false,
    diagnostics: diagRes.ok ? diagRes.diagnostics : [],
    in_code_lesson: inCodeLesson || (activeWorkOrder?.status === 'active' &&
      (editingRequest || currentObj?.id === `request-${activeWorkOrder.id}`)),
    open_editor: openEditor,
    available: availableNow(state),
    ...(activeWorkOrder ? { active_work_order: activeWorkOrder } : {}),
  };
}
