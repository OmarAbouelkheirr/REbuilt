import { play } from '../audio/sfx';
import type { ObjectiveAction } from '../content/missions';
import { getWorkOrderFallbackText, isCartWorkOrder, type WorkOrderTemplate } from '../content/workOrders';
import { getLocale, t } from '../i18n';
import { buildingTypeLabel } from '../i18n/content';
import { BUILDING_DEFS } from '../sim/defs';
import type { EntityRef } from '../sim/types';
import type { GameWorld } from '../sim/world';
import { useGame, type Panel } from '../store';

/** UI actions shared by the HUD, panels and keyboard shortcuts. */

export function openPanel(panel: Panel): void {
  const cur = useGame.getState().panel;
  const next = cur === panel ? null : panel;
  useGame.setState({
    panel: next,
    briefOpen: false,
    ...(next ? { terminalMachineId: null, terminalBuildingId: null, rewindIndex: null, ordersOpen: false } : {}),
  });
  play('click');
}

export function focusOn(world: GameWorld, ref: EntityRef | null): void {
  if (!ref) return;
  const p = world.entityPosition(ref);
  if (p) useGame.setState({ cameraFocus: { x: p.x, z: p.z, ts: performance.now() } });
}

/** Moves the camera to the objective target, highlights it in 3D, and shows a one-line hint. */
export function showObjectiveOnMap(world: GameWorld, target: EntityRef | null, hint: string): void {
  if (target) {
    focusOn(world, target);
    useGame.setState({
      objectiveTarget: target,
      mapHint: hint ? { text: hint, at: performance.now() } : null,
    });
  } else if (hint) {
    useGame.setState({ mapHint: { text: hint, at: performance.now() } });
  }
  play('click');
}

export function closeTerminal(nextSelection?: EntityRef | null): void {
  const st = useGame.getState();
  const patch: Partial<ReturnType<typeof useGame.getState>> = {
    terminalMachineId: null,
    terminalBuildingId: null,
    rewindIndex: null,
    editorInsert: null,
  };
  if (nextSelection !== undefined) patch.selection = nextSelection;
  if (st.terminalMachineId || st.terminalBuildingId || nextSelection !== undefined) {
    useGame.setState(patch);
  }
}

export function openCode(world: GameWorld, machineId: string): void {
  const m = world.machine(machineId);
  if (!m) return;
  const prog = m.programId ? world.program(m.programId) : undefined;
  if (prog?.readOnly) world.flags.add('viewed_hauler_code');
  if (m.name === 'Cart-1' && prog && !prog.readOnly) world.flags.add('opened_cart1_code');
  useGame.setState({
    panel: null,
    briefOpen: false,
    terminalBuildingId: null,
    terminalMachineId: m.id,
    ordersOpen: false,
    rewindIndex: null,
    selection: { kind: 'machine', id: m.id },
  });
  play('click');
}

/** Opens the Field Manual. keepCode leaves the code panel open so examples can be inserted. */
export function openLibrary(entryId?: string, keepCode = false): void {
  useGame.setState({
    panel: 'library',
    briefOpen: false,
    ...(keepCode ? {} : { terminalMachineId: null, terminalBuildingId: null, ordersOpen: false }),
    libraryEntry: entryId ?? useGame.getState().libraryEntry,
  });
  play('click');
}

export function togglePause(world: GameWorld): void {
  if (world.paused) world.resume();
  else world.paused = true;
  useGame.getState().bump();
  play('click');
}

/** The first hauler (the runaway, later Cart-1). */
function firstHauler(world: GameWorld) {
  return world.machines.find((m) => m.name === 'Cart-1' || m.name === 'Hauler');
}

/** Opens the Shop (if the needed building isn't placed yet), or the right terminal for an active settler request. */
export function openWorkOrderRequest(world: GameWorld, tpl: WorkOrderTemplate): void {
  if (tpl.id === 'nadia-explore') {
    useGame.setState({
      panel: null,
      briefOpen: false,
      terminalMachineId: null,
      terminalBuildingId: null,
      ordersOpen: true,
    });
    play('click');
    return;
  }
  if (tpl.id === 'pump-site' && !world.buildings.some((x) => x.type === 'water')) {
    openPanel('build');
    return;
  }
  if (isCartWorkOrder(tpl)) {
    const cart = firstHauler(world);
    if (cart) {
      openCode(world, cart.id);
      return;
    }
  }
  if (!isCartWorkOrder(tpl) && BUILDING_DEFS[tpl.buildingType].programmable) {
    const b =
      world.buildings.find((x) => x.type === tpl.buildingType && x.state === 'operational') ??
      world.buildings.find((x) => x.type === tpl.buildingType);
    if (!b) {
      openPanel('build');
      return;
    }
    if (b.state === 'operational') {
      useGame.setState({
        panel: null,
        briefOpen: false,
        ordersOpen: false,
        terminalMachineId: null,
        terminalBuildingId: b.id,
        selection: { kind: 'building', id: b.id },
      });
      focusOn(world, { kind: 'building', id: b.id });
      play('click');
      return;
    }
    const ageBand = useGame.getState().profile.age_band;
    const voiceLocale = getLocale() === 'ar-EG' ? 'ar' : 'en';
    const hintText = getWorkOrderFallbackText(tpl, ageBand === 'under_10' ? 'kid' : 'blocks', voiceLocale, ageBand);
    showObjectiveOnMap(world, { kind: 'building', id: b.id }, hintText);
    return;
  }
  const cart = firstHauler(world);
  if (cart) {
    openCode(world, cart.id);
    return;
  }
  const target = world.buildings.find((x) => x.type === tpl.building);
  if (target) {
    const ageBand = useGame.getState().profile.age_band;
    const voiceLocale = getLocale() === 'ar-EG' ? 'ar' : 'en';
    const hintText = getWorkOrderFallbackText(tpl, ageBand === 'under_10' ? 'kid' : 'blocks', voiceLocale, ageBand);
    showObjectiveOnMap(world, { kind: 'building', id: target.id }, hintText);
  }
}

/** Label for the primary action button on an incoming settler request. */
export function workOrderActionLabel(tpl: WorkOrderTemplate, world?: GameWorld): string {
  if (tpl.id === 'nadia-explore') return t('actions.openOrders', undefined, 'Open Orders');
  if (tpl.id === 'pump-site' && world && !world.buildings.some((x) => x.type === 'water')) {
    return t('actions.buildBuilding', { label: buildingTypeLabel('water') }, 'Build {label}');
  }
  if (isCartWorkOrder(tpl)) return t('actions.programCart1', undefined, 'Program Cart-1');
  if (BUILDING_DEFS[tpl.buildingType].programmable) {
    const label = buildingTypeLabel(tpl.buildingType);
    if (world) {
      const b =
        world.buildings.find((x) => x.type === tpl.buildingType && x.state === 'operational') ??
        world.buildings.find((x) => x.type === tpl.buildingType);
      if (!b) return t('actions.buildBuilding', { label }, 'Build {label}');
      if (b.state !== 'operational') return t('actions.showBuilding', { label }, 'Show {label}');
    }
    return t('actions.programBuilding', { label }, 'Program {label}');
  }
  return t('actions.openRequest', undefined, 'Open Request');
}

/** Debug-only auto-action shortcut (kept behind __REBOOT_DEBUG_AUTO_ACTION__ for tests). */
/** Actions that only open a screen (code, Shop, puzzle, report, Library). They never do the task for the player. */
const OPEN_ONLY = new Set<ObjectiveAction['kind']>([
  'minigame',
  'open-building-code',
  'build',
  'open-code',
  'open-cart2',
  'open-report',
  'library',
]);
export const isOpenOnlyAction = (action?: ObjectiveAction): action is ObjectiveAction =>
  !!action && OPEN_ONLY.has(action.kind);

export function runObjectiveAction(world: GameWorld, action: ObjectiveAction): void {
  const debug = (window as { __REBOOT_DEBUG_AUTO_ACTION__?: boolean }).__REBOOT_DEBUG_AUTO_ACTION__;
  if (!debug && !OPEN_ONLY.has(action.kind)) return;
  const st = useGame.getState();
  switch (action.kind) {
    case 'gather-deliver': {
      const b = world.buildings.find((x) => x.type === action.building && x.state === 'damaged');
      if (world.hero.carrying && b) {
        useGame.setState({ selection: { kind: 'building', id: b.id } });
        focusOn(world, { kind: 'building', id: b.id });
        world.heroInteract({ kind: 'building', id: b.id });
      } else {
        const node = world.nodes.find((n) => n.name === 'scrap pile' && n.amount > 0) ?? world.nodes[0];
        if (!node) return;
        useGame.setState({ selection: { kind: 'node', id: node.id } });
        focusOn(world, { kind: 'node', id: node.id });
        world.heroInteract({ kind: 'node', id: node.id });
      }
      play('order');
      break;
    }
    case 'minigame': {
      const b = world.buildings.find((x) => x.type === action.building && x.state === 'damaged');
      if (b) {
        useGame.setState({ selection: { kind: 'building', id: b.id } });
        focusOn(world, { kind: 'building', id: b.id });
      }
      useGame.setState({ minigame: action.building });
      play('click');
      break;
    }
    case 'open-building-code': {
      const b = world.buildings.find((x) => x.type === action.building && x.state === 'operational');
      if (!b) return;
      useGame.setState({
        panel: null,
        selection: { kind: 'building', id: b.id },
        terminalBuildingId: b.id,
        ordersOpen: false,
        terminalMachineId: null,
      });
      focusOn(world, { kind: 'building', id: b.id });
      play('click');
      break;
    }
    case 'fix': {
      const b = world.buildings.find((x) => x.type === action.building && x.state === 'damaged');
      if (!b) return;
      useGame.setState({ selection: { kind: 'building', id: b.id } });
      focusOn(world, { kind: 'building', id: b.id });
      world.heroFix(b.id);
      play('order');
      break;
    }
    case 'build': {
      const site = world.buildings.find((x) => x.type === action.building && x.state === 'construction');
      if (site) {
        useGame.setState({ selection: { kind: 'building', id: site.id } });
        focusOn(world, { kind: 'building', id: site.id });
        play('click');
        return;
      }
      useGame.setState({
        panel: 'build',
        buildHighlight: action.building,
        terminalMachineId: null,
        terminalBuildingId: null,
      });
      play('click');
      break;
    }
    case 'shutdown':
    case 'repair-machine': {
      const m = firstHauler(world);
      if (!m) return;
      useGame.setState({ selection: { kind: 'machine', id: m.id } });
      focusOn(world, { kind: 'machine', id: m.id });
      if (action.kind === 'shutdown') world.heroShutDown(m.id);
      else world.heroInteract({ kind: 'machine', id: m.id });
      play('order');
      break;
    }
    case 'open-code': {
      const m = firstHauler(world);
      if (m) openCode(world, m.id);
      break;
    }
    case 'repair-cart2': {
      const c2 = world.machines.find((m) => m.name === 'Cart-2');
      if (!c2) return;
      useGame.setState({ selection: { kind: 'machine', id: c2.id } });
      focusOn(world, { kind: 'machine', id: c2.id });
      world.heroInteract({ kind: 'machine', id: c2.id });
      play('order');
      break;
    }
    case 'open-cart2': {
      const c2 = world.machines.find((m) => m.name === 'Cart-2');
      if (c2) openCode(world, c2.id);
      break;
    }
    case 'open-report':
      openPanel('report');
      break;
    case 'library':
      openLibrary(action.entry);
      break;
  }
  st.bump();
}
