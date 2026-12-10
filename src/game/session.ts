import { startAmbience } from './audio/sfx';
import { startOpeningFilm } from './cinematic/runtime';
import {
  normalizeProfile,
  saveStoredProfile,
  type LearnerProfile,
} from './assistant/profile';
import { CampaignDirector, MISSIONS } from './content/missions';
import { CART1_SHUFFLED, createCampaignWorld } from './content/scenario';
import type { SaveData } from './sim/world';
import type { GameWorld } from './sim/world';
import { useGame, type GameStore } from './store';
import { maybeClearJournalForNewGame } from './report/learningJournal';
import { buildTerrainOracle } from './terrain';

export type ChapterId = '1' | '2' | '3' | '4' | '5' | '6' | 'logs' | '7' | '8' | 'radio' | 'explore' | 'free';

export const CHAPTER_PRESETS: Array<{ id: ChapterId; label: string; desc: string }> = [
  { id: '1', label: 'Ch 1 · Alone in the Dark', desc: 'Solo gather + Central Hub Binary puzzle' },
  { id: '2', label: 'Ch 2 · Power the Camp', desc: 'Generator Logic Gates puzzle + first settlers' },
  { id: '3', label: 'Ch 3 · Fix the Hauler', desc: 'Stop/repair Hauler + Sequence with Cards' },
  { id: '4', label: 'Ch 4 · Cards to Code', desc: 'Loops → Variables → Conditions on Cart-1' },
  {
    id: '5',
    label: 'Ch 5 · Solve Camp Problems',
    desc: 'Water → Hydro Farm → Warehouse → Shelter → Solar → Workshop → Floodlight',
  },
  {
    id: '6',
    label: 'Ch 6 · Buildings & Functions',
    desc: 'Program Workshop + Functions, Parameters & Return',
  },
  {
    id: 'logs',
    label: 'Ch 6B · Logs & Monitoring',
    desc: 'Camp Report (I) + Global Log Console (K) for trucks & buildings',
  },
  { id: '7', label: 'Ch 7 · Supply Network', desc: 'Lists & "for each" loops' },
  { id: '8', label: 'Ch 8 · Never Stop', desc: 'Error Handling (try / on error)' },
  { id: 'radio', label: 'Ch 10 · Radio Tower', desc: 'Night Radio Encoding puzzle → unlocks Scout' },
  { id: 'explore', label: 'Ch 11 · Outer Valley', desc: 'nadia.explore + when nadia returns → Mechanic, Scout Truck' },
  { id: 'free', label: 'Free Play · Full Valley', desc: 'All buildings, machines & concepts unlocked' },
];

/** v2: the reworked opening (Chapters 1–4). Saves from the old Prologue opening are not loaded. */
const SAVE_KEY = 'reboot-save-v2-slot-1';

function freshWorld(): { world: GameWorld; director: CampaignDirector } {
  const world = createCampaignWorld(buildTerrainOracle());
  const director = new CampaignDirector();
  world.director = director;
  return { world, director };
}

const RESET = (): Partial<GameStore> => ({
  selection: null,
  terminalMachineId: null,
  panel: null,
  libraryEntry: null,
  placing: null,
  buildHighlight: null,
  toasts: [],
  floaters: [],
  unlockBanner: null,
  rewindIndex: null,
  editorInsert: null,
  lastOrder: null,
  briefOpen: false,
  chapterComplete: null,
  offerDeferred: false,
  mapHint: null,
  objectiveTarget: null,
  skipTo: null,
  ordersOpen: false,
  assistantOpen: false,
  onboardingOpen: false,
  assistantHighlightLine: null,
  assistantCoachHighlight: null,
});

/** World shown behind the title screen (the simulation does not advance there). */
/** Hour shown behind the title screen: warm late-afternoon light over the dark camp. */
const TITLE_HOUR = 17.4;

function backdropWorld(): { world: GameWorld; director: CampaignDirector } {
  const fresh = freshWorld();
  fresh.world.setClockTo(TITLE_HOUR);
  return fresh;
}

export function ensureBackdropWorld(): void {
  if (useGame.getState().world) return;
  const { world, director } = backdropWorld();
  useGame.setState({ world, director });
}

export function newGame(): void {
  maybeClearJournalForNewGame();
  const { world, director } = freshWorld();
  useGame.setState({
    ...RESET(),
    world,
    director,
    screen: 'game',
    speed: 1,
    briefOpen: false,
    onboardingOpen: true,
  });
  startOpeningFilm();
  startAmbience();
}

/** Jumps directly into any chapter (1–9 or Free Play) with a ready-to-test world state. */
export function jumpToChapter(target: ChapterId): void {
  if (target === '1') {
    newGame();
    return;
  }
  const { world: w, director: d } = freshWorld();
  const order: ChapterId[] = ['1', '2', '3', '4', '5', '6', 'logs', '7', '8', 'radio', 'explore', 'free'];
  const idx = order.indexOf(target);

  // Ch 2+: Hub is operational
  if (idx >= 1) {
    w.completeMinigame('hub');
    w.flags.add('library_open');
  }
  // Ch 3+: Generator is operational + first 3 survivors arrived
  if (idx >= 2) {
    w.completeMinigame('generator');
    w.unlock('guide-power');
    w.unlock('construction');
    w.flags.add('hero_auto_deliver');
    const hub = w.buildings.find((b) => b.type === 'hub');
    if (hub) {
      hub.stock.materials += 24;
      hub.stock.supplies += 16;
    }
    w.addSettler('Mara', 'mara', 'p3-worker-builder-female', 2, 12);
    w.addSettler('Teo', 'teo', 'p3-worker-technician', 6, 14);
    w.addSettler('Ruth', 'ruth', 'p3-survivor-elder', 10, 12.5);
  }
  // Ch 4+: Cart-1 repaired, sequence learned, ready for Loops -> Variables -> Conditions
  const hauler = w.machines.find((m) => m.name === 'Hauler' || m.name === 'Cart-1');
  if (idx >= 3 && hauler) {
    hauler.state = 'idle';
    hauler.name = 'Cart-1';
    w.flags.add('shutdown_hauler');
    w.flags.add('repaired_hauler');
    w.flags.add('machine_delivered_hub');
    w.unlock('infinite-loop');
    w.unlock('sequence');
    w.unlock('commands');
    w.unlock('loops');
    const p = w.addProgram('Cart-1 program', 'go to scrap pile\npick up materials\ngo to hub\ndrop all', [
      hauler.id,
    ]);
    w.assignProgram(hauler.id, p.id);
  }
  // Ch 5+: Real code, variables & conditions unlocked, ready for problem-first building
  if (idx >= 4) {
    w.flags.add('used_loops');
    w.flags.add('text_editing');
    w.flags.add('typed_program');
    w.flags.add('used_variables');
    w.flags.add('machine_said_number');
    w.flags.add('used_conditionals');
    w.unlock('text-code');
    w.unlock('variables');
    w.unlock('conditionals');
    w.flags.add('bp-water');
    const hub = w.buildings.find((b) => b.type === 'hub');
    if (hub) hub.stock.materials = 40;
  }
  // Ch 6+: All core camp buildings operational (Water, Hydro Farm, Warehouse, Shelter, Solar, Workshop)
  if (idx >= 5) {
    for (const bp of ['bp-water', 'bp-farm', 'bp-warehouse', 'bp-shelter', 'bp-solar', 'bp-workshop'])
      w.flags.add(bp);
    w.unlock('dependency');
    w.unlock('guide-food');
    w.unlock('guide-homes');
    w.addBuilding('water', 4, 24, 0, 'operational');
    w.addBuilding('farm', 16, 24, 0, 'operational');
    w.addBuilding('warehouse', -10, 24, 0, 'operational');
    w.addBuilding('shelter', 26, 16, 0, 'operational');
    w.addBuilding('solar', 26, 4, 0, 'operational');
    w.addBuilding('workshop', -10, 12, 0, 'operational');
    const wh = w.buildings.find((b) => b.type === 'warehouse');
    if (wh) {
      wh.stock.materials = 40;
      wh.stock.supplies = 24;
    }
    // Two Workers joined at the start of Chapter 5 (they carry goods between buildings).
    d.arriveAs(w, ['worker', 'worker']);
    w.updatePower();
    w.assignHomes();
  }
  // Ch 7+: Functions, Parameters, Return unlocked
  if (idx >= 6) {
    w.flags.add('programmed_workshop');
    const ws = w.buildings.find((b) => b.type === 'workshop');
    if (ws) w.runBuildingCode(ws.id, 'craft repair kit');
    const c2 = w.machines.find((m) => m.name === 'Cart-2');
    if (c2) c2.state = 'idle';
    w.flags.add('used_functions');
    w.unlock('building-code');
    w.unlock('functions');
    w.unlock('parameters');
    w.unlock('return-values');
    w.unlock('lists');
  }
  // Ch 8+: Lists completed, Error Handling unlocked
  if (idx >= 7) {
    w.flags.add('used_lists');
    w.unlock('errors');
  }
  // Ch 10 (Radio): Comm Tower blueprint unlocked + extra Solar for night power
  if (idx >= 9) {
    w.flags.add('used_errors');
    w.flags.add('bp-comms');
    w.unlock('messages');
    w.addBuilding('substation', 26, -4, 0, 'operational');
    w.power.batteryStored = 80;
    w.updatePower();
  }
  // Ch 11 (Explore): Comm Tower built + Radio decoded + Scout Nadia arrived
  if (idx >= 10) {
    w.addBuilding('comms', -14, -10, 0, 'operational');
    w.flags.add('radio_decoded');
    w.flags.add('scout_unlocked');
    w.addSettler('Nadia', 'settler', 'p3-scout-female', 4, 10, true, 'scout');
    w.updatePower();
  }
  // Free Play: all concepts, Garage & Cart-2 operational
  if (target === 'free') {
    w.flags.add('bp-garage');
    w.flags.add('mechanic_unlocked');
    const c2 = w.machines.find((m) => m.name === 'Cart-2');
    if (c2) c2.state = 'idle';
    w.updatePower();
  }

  // Position CampaignDirector directly on the requested chapter
  const mIdx = MISSIONS.findIndex((m) => m.id === target);
  if (target === 'free' || mIdx < 0) {
    d.s.missionIndex = MISSIONS.length;
    d.s.phase = 'free';
    d.s.objectiveIndex = 0;
  } else {
    d.s.missionIndex = mIdx;
    d.s.phase = 'active';
    d.s.objectiveIndex = 0;
    const m = MISSIONS[mIdx];
    m.onStart?.(w, d);
    if (m.id === '3' && hauler && !hauler.programId) {
      const p = w.addProgram('Cart-1 program', CART1_SHUFFLED, []);
      w.assignProgram(hauler.id, p.id);
    }
  }
  w.drainEvents();
  useGame.setState({
    ...RESET(),
    world: w,
    director: d,
    screen: 'game',
    speed: 1,
    briefOpen: target !== 'free',
    cinematic: null,
  });
  useGame
    .getState()
    .toast(`Jumped to ${CHAPTER_PRESETS.find((c) => c.id === target)?.label ?? target}`, 'good');
  startAmbience();
}

interface SaveFile {
  savedAt: number;
  label: string;
  data: SaveData;
  profile?: LearnerProfile;
}

export function saveInfo(): { savedAt: number; label: string } | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const f = JSON.parse(raw) as SaveFile;
    return { savedAt: f.savedAt, label: f.label };
  } catch {
    return null;
  }
}

export function saveGame(silent = false): boolean {
  const { world, director, profile } = useGame.getState();
  if (!world) return false;
  const view = director?.view(world);
  const label = view?.mission ? `${view.mission.number} · ${view.mission.title}` : `Day ${world.day}`;
  try {
    const file: SaveFile = {
      savedAt: Date.now(),
      label,
      data: world.serialize(),
      profile: normalizeProfile(profile),
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(file));
    if (!silent) useGame.getState().toast('Game saved.', 'good');
    return true;
  } catch {
    useGame.getState().toast('Could not save: browser storage is unavailable.', 'warn');
    return false;
  }
}

export function loadGame(): boolean {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const f = JSON.parse(raw) as SaveFile;
    const { world, director } = freshWorld();
    world.restore(f.data);
    const restoredProfile = f.profile ? saveStoredProfile(f.profile) : useGame.getState().profile;
    useGame.setState({
      ...RESET(),
      world,
      director,
      profile: restoredProfile,
      screen: 'game',
      speed: 1,
      cinematic: null,
    });
    useGame.getState().toast('Game loaded. Running machines restart their programs from line 1.', 'info');
    startAmbience();
    return true;
  } catch {
    useGame.getState().toast('That save could not be loaded.', 'warn');
    return false;
  }
}

export function quitToTitle(): void {
  const { world, director } = backdropWorld();
  useGame.setState({ ...RESET(), world, director, screen: 'title', cinematic: null });
}
