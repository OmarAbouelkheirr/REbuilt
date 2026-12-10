import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { OPENING_FILM } from './opening';
import { sampleCutscene } from './sample';

/** Per-frame film values read by the renderer (kept out of React state to avoid re-renders). */
export const filmRuntime: {
  hour: number | null;
  /** Cutscene timestamp sampled by CitySet while the Title Screen reel plays a city shot. */
  titleFilmTime: number | null;
  /** 0..1 black crossfade veil opacity between Title Screen reel shots. */
  titleCutFade: number;
} = { hour: null, titleFilmTime: null, titleCutFade: 0 };

const SEEN_KEY = 'reboot.openingSeen';

/** Length of the RTS camera's zoom-out that hands the film over to gameplay. */
const HANDOVER_SECONDS = 3;
const SKIP_HANDOVER_SECONDS = 1.2;

export function openingSeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen(): void {
  try {
    window.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Private mode or blocked storage: the skip prompt just waits a moment next time.
  }
}

/** Light hour for the renderer: the film's hour while it plays, otherwise the world clock. */
export function renderHour(world: GameWorld): number {
  return filmRuntime.hour ?? world.clockHours;
}

/**
 * Starts the film on black. Its clock stays at 0 (`started` = Infinity) until the scene has loaded
 * and compiled: see `FilmClockStarter`. Otherwise the loading stall eats the first seconds.
 */
export function startOpeningFilm(): void {
  filmRuntime.hour = sampleCutscene(OPENING_FILM, 0).hour;
  useGame.setState({
    cinematic: { kind: 'film', started: Number.POSITIVE_INFINITY, duration: OPENING_FILM.duration },
  });
}

export function filmWaitingToStart(): boolean {
  const c = useGame.getState().cinematic;
  return c?.kind === 'film' && !Number.isFinite(c.started);
}

export function beginFilmClock(): void {
  const c = useGame.getState().cinematic;
  if (c?.kind === 'film') useGame.setState({ cinematic: { ...c, started: performance.now() } });
}

/** Dev review only: when set, the film holds still at this time (seconds). */
let heldAt: number | null = null;

/** Seconds into the running film (from its start time, or the dev hold). */
export function filmElapsed(started: number, now = performance.now()): number {
  return heldAt ?? (now - started) / 1000;
}

/**
 * Dev builds only: window.__rebootFilmSeek(30) jumps the running film to 30 s;
 * window.__rebootFilmHold(30) freezes it there, __rebootFilmHold(null) lets it run on.
 */
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __rebootFilmHold?: (t: number | null) => void }).__rebootFilmHold = (t) => {
    const c = useGame.getState().cinematic;
    if (t === null && heldAt !== null && c?.kind === 'film') {
      useGame.setState({ cinematic: { ...c, started: performance.now() - heldAt * 1000 } });
    }
    heldAt = t;
  };
  (window as unknown as { __rebootFilmSeek?: (t: number) => void }).__rebootFilmSeek = (t: number) => {
    const c = useGame.getState().cinematic;
    if (c?.kind === 'film') useGame.setState({ cinematic: { ...c, started: performance.now() - t * 1000 } });
  };
}

/** Ends the film (watched to the end or skipped): the same end state either way. */
export function finishOpeningFilm(world: GameWorld, skipped = false): void {
  const end = sampleCutscene(OPENING_FILM, OPENING_FILM.duration);
  const h = world.hero;
  h.x = end.hero.x;
  h.z = end.hero.z;
  h.yaw = end.hero.yaw;
  h.clip = 'Idle_Loop';
  h.path = [];
  h.speed = 0;
  h.task = { kind: 'none' };
  filmRuntime.hour = null;
  markSeen();
  useGame.setState({
    cinematic: {
      kind: 'opening',
      started: performance.now(),
      duration: skipped ? SKIP_HANDOVER_SECONDS : HANDOVER_SECONDS,
    },
  });
}
