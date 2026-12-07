import { startAmbience } from './audio/sfx';
import { CampaignDirector } from './content/missions';
import { createCampaignWorld } from './content/scenario';
import type { SaveData } from './sim/world';
import type { GameWorld, TerrainOracle } from './sim/world';
import { useGame, type GameStore } from './store';
import { buildTerrainOracle } from './terrain';

/** v2: the reworked opening (Chapters 1–4). Saves from the old Prologue opening are not loaded. */
const SAVE_KEY = 'reboot-save-v2-slot-1';

let oracle: TerrainOracle | null = null;
function terrain(): TerrainOracle {
  oracle ??= buildTerrainOracle();
  return oracle;
}

function freshWorld(): { world: GameWorld; director: CampaignDirector } {
  const world = createCampaignWorld(terrain());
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
  objectiveTarget: null,
});

/** World shown behind the title screen (the simulation does not advance there). */
export function ensureBackdropWorld(): void {
  if (useGame.getState().world) return;
  const { world, director } = freshWorld();
  useGame.setState({ world, director });
}

export function newGame(): void {
  const { world, director } = freshWorld();
  useGame.setState({
    ...RESET(),
    world,
    director,
    screen: 'game',
    speed: 1,
    cinematic: { kind: 'opening', started: performance.now(), duration: 3.5 },
  });
  startAmbience();
}

interface SaveFile {
  savedAt: number;
  label: string;
  data: SaveData;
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
  const { world, director } = useGame.getState();
  if (!world) return false;
  const view = director?.view(world);
  const label = view?.mission ? `${view.mission.number} · ${view.mission.title}` : `Day ${world.day}`;
  try {
    const file: SaveFile = { savedAt: Date.now(), label, data: world.serialize() };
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
    useGame.setState({ ...RESET(), world, director, screen: 'game', speed: 1, cinematic: null });
    useGame.getState().toast('Game loaded. Running machines restart their programs from line 1.', 'info');
    startAmbience();
    return true;
  } catch {
    useGame.getState().toast('That save could not be loaded.', 'warn');
    return false;
  }
}

export function quitToTitle(): void {
  const { world, director } = freshWorld();
  useGame.setState({ ...RESET(), world, director, screen: 'title', cinematic: null });
}
