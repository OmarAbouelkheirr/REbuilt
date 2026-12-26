import { getLocale, t } from './i18n';
import { missionTitle } from './i18n/content';
import { startAmbience } from './audio/sfx';
import { startOpeningFilm } from './cinematic/runtime';
import {
  normalizeProfile,
  saveStoredProfile,
  type LearnerProfile,
} from './assistant/profile';
import { CampaignDirector, MISSIONS } from './content/missions';
import { CART1_SHUFFLED, createCampaignWorld } from './content/scenario';
import { dayFromTime, type SaveData, type GameWorld } from './sim/world';
import { useGame, type GameStore } from './store';
import { maybeClearJournalForNewGame } from './report/learningJournal';
import { buildTerrainOracle } from './terrain';

export type ChapterId = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'free';

export const CHAPTER_PRESETS: Array<{ id: ChapterId; label: string; desc: string }> = [
  { id: '1', label: 'Ch 1 · Wake up the Camp', desc: 'Hub Binary + Generator Logic Gates' },
  { id: '2', label: 'Ch 2 · Fix the Hauler', desc: 'Stop/repair Hauler + Sequence with Cart-1 + Pump site' },
  { id: '3', label: 'Ch 3 · Routes & Decisions', desc: 'Loops → Variables → Conditions + Floodlight' },
  {
    id: '4',
    label: 'Ch 4 · Solve Camp Problems',
    desc: 'Water → Farm → Warehouse → Shelter → Solar → Workshop + Farm light',
  },
  {
    id: '5',
    label: 'Ch 5 · Buildings, Functions & Logs',
    desc: 'Workshop + Functions + Logs & Monitoring + Two Carts',
  },
  { id: '6', label: 'Ch 6 · Supply Network', desc: 'Lists & "for each" loops + Site list' },
  { id: '7', label: 'Ch 7 · Never Stop', desc: 'Error Handling (try / on error) + Warehouse full' },
  { id: '8', label: 'Ch 8 · Radio Tower', desc: 'Night Radio Encoding + Battery guard' },
  { id: '9', label: 'Ch 9 · Outer Valley', desc: 'nadia.explore + when nadia returns → Mechanic, Scout Truck' },
  { id: 'free', label: 'Free Play · Full Valley', desc: 'All buildings, machines & concepts unlocked' },
];

/** v2: the reworked opening (Chapters 1–4). Saves from the old Prologue opening are not loaded. */
const SAVE_KEY = 'reboot-save-v2-slot-1';

function freshWorld(): { world: GameWorld; director: CampaignDirector } {
  const world = createCampaignWorld(buildTerrainOracle());
  world.voiceContext.locale = getLocale() === 'ar-EG' ? 'ar' : 'en';
  world.voiceContext.ageBand = useGame.getState().profile.age_band;
  const director = new CampaignDirector();
  world.director = director;
  return { world, director };
}

const RESET = (): Partial<GameStore> => ({
  selection: null,
  terminalMachineId: null,
  terminalBuildingId: null,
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
    demoMode: false,
    screen: 'game',
    speed: 1,
    briefOpen: false,
    onboardingOpen: true,
  });
  startOpeningFilm();
  startAmbience();
}

/** Starts or resets the 5–6 minute Hackathon Playtest Demo without touching campaign saves. */
export function startDemo(): void {
  const { world: w, director: d } = freshWorld();
  w.flags.add('demo_mode');
  w.flags.add('library_open');
  w.roverDamaged = true;

  // Keep Central Hub (Binary Decoder) and Generator (Logic Gates) intact; place a damaged Battery Bank (substation) for Power Path.
  const hub = w.buildings.find((b) => b.type === 'hub');
  if (hub) {
    hub.delivered = hub.required;
    hub.storageCap = 0;
  }
  const gen = w.buildings.find((b) => b.type === 'generator');
  if (gen) gen.delivered = gen.required;
  if (!w.buildings.some((b) => b.type === 'substation')) {
    const sub = w.addBuilding('substation', -18, 22, 0, 'damaged');
    sub.delivered = sub.required;
  }

  // Place separate Materials (320) and Food (320) storage crates near the starting area.
  if (!w.buildings.some((b) => b.type === 'warehouse')) {
    const matCrate = w.addBuilding('warehouse', -54, 8, 0, 'operational');
    matCrate.name = 'materials crate';
    matCrate.storageKind = 'materials';
    matCrate.storageCap = 320;

    const foodCrate = w.addBuilding('warehouse', -42, -10, 0, 'operational');
    foodCrate.name = 'food crate';
    foodCrate.storageKind = 'supplies';
    foodCrate.storageCap = 320;
  }

  // Ensure Cart-1 is ready for Step 6 programming.
  const hauler = w.machines.find((m) => m.name === 'Hauler' || m.name === 'Cart-1');
  if (hauler) {
    hauler.state = 'idle';
    hauler.name = 'Cart-1';
    w.flags.add('shutdown_hauler');
    w.flags.add('repaired_hauler');
  }

  w.say([
    {
      speaker: 'hub',
      text: 'Welcome to Home Valley! Right-click a glowing scrap pile to gather 4 items, deliver them to the Camp Supply Crate, then repair the Scout Buggy.',
    },
  ]);

  useGame.setState({
    ...RESET(),
    world: w,
    director: d,
    demoMode: true,
    screen: 'game',
    speed: 1,
    briefOpen: false,
    onboardingOpen: false,
    cinematic: null,
  });
  startAmbience();
}

export function resetDemo(): void {
  startDemo();
}

/** Jumps directly into any chapter (1–9 or Free Play) with a ready-to-test world state. */
export function jumpToChapter(target: ChapterId): void {
  if (target === '1') {
    newGame();
    return;
  }
  const { world: w, director: d } = freshWorld();
  const order: ChapterId[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'free'];
  const idx = order.indexOf(target);

  const priorOrders: string[] = [];

  // Ch 2+: Hub & Generator are operational (stabilized) + first 3 survivors arrived
  if (idx >= 1) {
    w.completeMinigame('hub');
    w.flags.add('library_open');
    w.completeMinigame('generator');
    w.stabilizeGenerator();
    w.unlock('guide-power');
    w.unlock('construction');
    w.flags.add('hero_auto_deliver');
    const hub = w.buildings.find((b) => b.type === 'hub');
    if (hub) {
      hub.stock.materials += 24;
      // Ch 2–3 keep the tuned 16: Ch3's Conditions step is where the Hub is meant to fill up.
      hub.stock.supplies += 16;
    }
    w.addSettler('Mara', 'mara', 'p3-worker-builder-female', 2, 12);
    w.addSettler('Teo', 'teo', 'p3-worker-technician', 6, 14);
    w.addSettler('Ruth', 'ruth', 'p3-survivor-elder', 10, 12.5);
  }
  // Ch 3+: Cart-1 repaired, sequence learned, Water Pump built (Ch 2 request solved)
  const hauler = w.machines.find((m) => m.name === 'Hauler' || m.name === 'Cart-1');
  if (idx >= 2 && hauler) {
    hauler.state = 'idle';
    hauler.name = 'Cart-1';
    w.flags.add('shutdown_hauler');
    w.flags.add('repaired_hauler');
    w.flags.add('machine_delivered_hub');
    w.unlock('infinite-loop');
    w.unlock('sequence');
    w.unlock('commands');
    w.unlock('loops');
    w.unlock('bp-water');
    w.flags.add('bp-water');
    if (!w.buildings.some((b) => b.type === 'water')) {
      w.addBuilding('water', 4, 26, 0, 'operational');
    }
    priorOrders.push('pump-site');
    const p = w.addProgram('Cart-1 program', 'go to scrap pile\npick up materials\ngo to hub\ndrop all', [
      hauler.id,
    ]);
    w.assignProgram(hauler.id, p.id);
  }
  // Ch 4+: Loops/Variables/Conditions learned + Ch 3 Floodlight built & programmed (lamp-night solved)
  if (idx >= 3) {
    w.flags.add('used_loops');
    w.flags.add('text_editing');
    w.flags.add('typed_program');
    w.flags.add('used_variables');
    w.flags.add('machine_said_number');
    w.flags.add('machine_counted_deliveries');
    w.flags.add('used_conditionals');
    w.flags.add('cond_handled_full_hub');
    w.unlock('text-code');
    w.unlock('variables');
    w.unlock('conditionals');
    w.flags.add('bp-water');
    w.flags.add('bp-farm');
    if (!w.buildings.some((b) => b.type === 'lamp')) {
      const lamp = w.addBuilding('lamp', -4, 8, 0, 'operational');
      w.runBuildingCode(lamp.id, 'if is_night:\n    turn on\nelse:\n    turn off');
    }
    priorOrders.push('lamp-night');
    const hub = w.buildings.find((b) => b.type === 'hub');
    if (hub) {
      hub.stock.materials = 40;
      // Ch 4+ jumps start with enough food for the farm lessons (F2).
      hub.stock.supplies += 20;
    }
  }
  // Ch 5+: All core camp buildings operational + Farm Floodlight lit (farm-night-light solved)
  if (idx >= 4) {
    for (const bp of ['bp-water', 'bp-farm', 'bp-warehouse', 'bp-shelter', 'bp-solar', 'bp-workshop'])
      w.flags.add(bp);
    w.unlock('dependency');
    w.unlock('guide-food');
    w.unlock('guide-homes');
    const waterB =
      w.buildings.find((b) => b.type === 'water') ?? w.addBuilding('water', 4, 26, 0, 'operational');
    if (!waterB.codeSource) w.runBuildingCode(waterB.id, 'pump water');
    const farmB = w.addBuilding('farm', 16, 30, 0, 'operational');
    w.runBuildingCode(farmB.id, 'route output to hub');
    const whB = w.addBuilding('warehouse', -8, 26, 0, 'operational');
    w.runBuildingCode(whB.id, 'say "Warehouse ready"');
    w.addBuilding('shelter', 26, 20, 0, 'operational');
    w.addBuilding('solar', 26, 4, 0, 'operational');
    w.addBuilding('workshop', -20, 10, 0, 'operational');
    if (!w.buildings.some((b) => b.type === 'lamp')) {
      const lamp = w.addBuilding('lamp', -4, 8, 0, 'operational');
      w.runBuildingCode(lamp.id, 'if is_night:\n    turn on\nelse:\n    turn off');
    }
    const farmLamp = w.addBuilding('lamp', 12, 22, 0, 'operational');
    w.runBuildingCode(farmLamp.id, 'if is_night:\n    turn on\nelse:\n    turn off');
    priorOrders.push('farm-night-light');
    const wh = w.buildings.find((b) => b.type === 'warehouse');
    if (wh) {
      wh.stock.materials = 40;
      wh.stock.supplies = 24;
    }
    d.arriveAs(w, ['worker', 'worker']);
    w.updatePower();
    w.assignHomes();
  }
  // Ch 6+: Functions, Parameters, Return & Logs unlocked + Cart-2 repaired (two-carts solved)
  if (idx >= 5) {
    w.flags.add('programmed_workshop');
    w.flags.add('logs_unlocked');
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
    priorOrders.push('two-carts');
  }
  // Chapter Select skips the player's Ch 6 route. Supply a working list with empty roadside scrap first (F23).
  if (target === '7' && hauler?.programId) {
    w.setProgramSource(
      hauler.programId,
      'set piles to ["roadside scrap", "scrap pile", "east scrap pile"]\nfor each pile in piles:\n    go to pile\n    pick up materials\n    go to hub\n    drop all',
    );
  }
  // Ch 7+: Lists completed + Battery Bank built in Ch 6 (site-list solved), Error Handling unlocked
  if (idx >= 6) {
    w.flags.add('used_lists');
    w.unlock('errors');
    if (!w.buildings.some((b) => b.type === 'substation')) {
      w.addBuilding('substation', 26, -4, 0, 'operational');
    }
    w.power.batteryStored = 80;
    w.updatePower();
    priorOrders.push('site-list');
  }
  // Ch 8 (Radio): Error Handling done (warehouse-full solved) + Comm Tower blueprint unlocked
  if (idx >= 7) {
    w.flags.add('used_errors');
    w.flags.add('bp-comms');
    priorOrders.push('warehouse-full');
    w.updatePower();
  }
  // Ch 9 (Explore): Comm Tower built + Radio decoded + Floodlight battery rule (lamp-battery solved) + Nadia arrived
  if (idx >= 8) {
    w.addBuilding('comms', -14, -10, 0, 'operational');
    w.flags.add('radio_decoded');
    w.unlock('encoding');
    w.flags.add('scout_unlocked');
    for (const lamp of w.buildings.filter((b) => b.type === 'lamp' && b.state === 'operational')) {
      w.runBuildingCode(lamp.id, 'if is_night and battery_percent >= 20:\n    turn on\nelse:\n    turn off');
    }
    w.addSettler('Nadia', 'settler', 'p3-scout-female', 4, 10, true, 'scout');
    priorOrders.push('lamp-battery');
    w.updatePower();
  }
  // Free Play: all concepts, Nadia explored (nadia-explore solved), Garage, 2nd Shelter, food & Cart-2 operational (F36, G10)
  if (target === 'free') {
    w.flags.add('bp-garage');
    w.flags.add('mechanic_unlocked');
    w.unlock('messages');
    if (!w.buildings.some((b) => b.type === 'garage')) {
      w.addBuilding('garage', 36, 20, 0, 'operational');
    }
    if (w.buildings.filter((b) => b.type === 'shelter').length < 2) {
      w.addBuilding('shelter', 26, 28, 0, 'operational');
    }
    if (w.buildings.filter((b) => b.type === 'water').length < 2) {
      w.addBuilding('water', 4, 36, 0, 'operational');
    }
    for (const pump of w.buildings.filter((b) => b.type === 'water' && b.state === 'operational')) {
      w.runBuildingCode(pump.id, 'pump water');
    }
    const hub = w.buildings.find((b) => b.type === 'hub');
    if (hub) hub.stock.supplies = Math.max(hub.stock.supplies, 40);
    const wh = w.buildings.find((b) => b.type === 'warehouse');
    if (wh) wh.stock.supplies = Math.max(wh.stock.supplies, 40);
    w.assignHomes();
    priorOrders.push('nadia-explore');
    const c2 = w.machines.find((m) => m.name === 'Cart-2');
    if (c2) c2.state = 'idle';
    w.updatePower();
  }

  // Close optional work orders from earlier chapters so stale optional requests never appear after a jump (F16, F24, F26, F37).
  const optionalByMinChapter: ReadonlyArray<[number, string]> = [
    [1, 'gen-startup'],
    [2, 'two-sites'],
    [3, 'trip-counter'],
    [4, 'workshop-materials'],
    [4, 'farm-route'],
    [5, 'pump-power'],
    [8, 'warehouse-call'],
  ];
  for (const [chIdx, id] of optionalByMinChapter) {
    if (idx >= chIdx || target === 'free') priorOrders.push(id);
  }

  // Mark all earlier chapters' mandatory settler requests solved so they never re-trigger or block later requests.
  w.workOrders.restore({
    active: null,
    cooldowns: {},
    completedIds: priorOrders,
    solvedIds: priorOrders,
  });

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
    // Same opening line as a normal chapter start (CampaignDirector.startMission).
    w.dialogue = m.intro.slice(0, 1).map((line, i) => ({ ...line, key: `mission.${m.id}.intro.${i}` }));
    w.resetMissionDialogueLog(w.dialogue);
    m.onStart?.(w, d);
    if (m.id === '2' && hauler && !hauler.programId) {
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
    briefOpen: false,
    cinematic: null,
  });
  const preset = CHAPTER_PRESETS.find((c) => c.id === target);
  const presetLabel = preset?.label ?? target;
  useGame
    .getState()
    .toast(
      `Jumped to ${presetLabel}`,
      'good',
      'session.toast.jumpedTo',
      preset ? { label: presetLabel, labelKey: `chapterPreset.${preset.id}.label` } : { label: presetLabel },
    );
  startAmbience();
}

interface SaveFile {
  savedAt: number;
  label: string;
  data: SaveData;
  profile?: LearnerProfile;
}

/** Saves keep their label in English; it is shown in the language the game is in now. */
function saveLabel(label: string): string {
  const day = /^Day (\d+)$/.exec(label);
  if (day) return t('hud.day', { day: day[1] }, 'Day {day}');
  const m = MISSIONS.find((x) => label === `${x.number} · ${x.title}`);
  return m ? `${m.number} · ${missionTitle(m.id, m.title)}` : label;
}

export function saveInfo(): { savedAt: number; label: string } | null {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const f = JSON.parse(raw) as SaveFile;
    const rawLabel =
      /^Day \d+$/.test(f.label) && typeof f.data?.time === 'number'
        ? `Day ${dayFromTime(f.data.time)}`
        : f.label;
    return { savedAt: f.savedAt, label: saveLabel(rawLabel) };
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
    if (!silent) useGame.getState().toast('Game saved.', 'good', 'session.toast.saved');
    return true;
  } catch {
    useGame.getState().toast('Could not save: browser storage is unavailable.', 'warn', 'session.toast.saveFailed');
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
    useGame
      .getState()
      .toast('Game loaded. Running machines restart their programs from line 1.', 'info', 'session.toast.loaded');
    startAmbience();
    return true;
  } catch {
    useGame.getState().toast('That save could not be loaded.', 'warn', 'session.toast.loadFailed');
    return false;
  }
}

export function quitToTitle(): void {
  const { world, director } = backdropWorld();
  useGame.setState({ ...RESET(), world, director, screen: 'title', cinematic: null });
}
