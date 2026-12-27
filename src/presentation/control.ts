import { BEATS, clearTimers, forgetProgram, LAST } from './beats';
import { useDeck, type LiveId } from './deck';
import { SHORT } from './short';
import { stage } from './stage/director';
import { resetTools } from './tools';

let enteredAt = 0;
/** The slide a backup slide was opened from. */
let left = LAST;

/** Enters a beat: stops what the last one had scheduled and sets the stage for this one. */
export function goTo(index: number, replay = false): void {
  const i = Math.max(0, Math.min(BEATS.length - 1, index));
  const s = useDeck.getState();
  if (i === s.index && !replay && s.visit > 0) return;
  if (i > LAST && s.index <= LAST) left = s.index;
  clearTimers();
  resetTools();
  if (replay) forgetProgram();
  const beat = BEATS[i];
  const onPaper = beat.scene === 'day' || beat.scene === 'problem';
  const fromPaper = ['day', 'problem'].includes(BEATS[s.index].scene);
  // Coming from the notebook to anywhere but the entrance: start settled instead of mid-drawing.
  if (!onPaper && beat.scene !== 'entrance' && (fromPaper || s.visit === 0)) {
    stage.rise = stage.pen = 1;
    stage.snap = true;
  }
  if (beat.scene !== 'entrance') stage.running = !onPaper;
  beat.cue?.();
  if (beat.scene === 'closing' && beat.step === 2 && s.visit === 0) stage.sign = 0;
  enteredAt = Date.now();
  // A refresh in the middle of the talk comes back to the same slide.
  const url = new URL(window.location.href);
  url.searchParams.set('beat', String(i));
  window.history.replaceState(null, '', url);
  useDeck.setState({
    index: i,
    visit: s.visit + 1,
    forward: i >= s.index,
    stageOn: !onPaper,
    overview: false,
    live: null,
  });
  if (s.startedAt === null && i > 0) startClock(Date.now());
}

export function startClock(startedAt: number | null): void {
  if (startedAt === null) sessionStorage.removeItem('reboot-deck-clock');
  else sessionStorage.setItem('reboot-deck-clock', String(startedAt));
  useDeck.setState({ startedAt });
}

export function next(): void {
  const { index, live } = useDeck.getState();
  if (live) return;
  // The way in plays by itself; an early press must not cut it before the name lands.
  if (BEATS[index].scene === 'entrance' && Date.now() - enteredAt < 8000) return;
  if (index !== LAST && index < BEATS.length - 1) goTo(index + 1);
}

export function back(): void {
  const { index, live } = useDeck.getState();
  if (live) return;
  // In the short talk the parts of the system are backup slides, opened from its map: back returns to it.
  goTo(index > LAST ? (SHORT ? left : LAST) : index - 1);
}

export function openLive(id?: LiveId): void {
  const want = id ?? BEATS[useDeck.getState().index].live;
  resetTools();
  if (want) useDeck.setState({ live: want, overview: false });
}

export type Remote =
  { type: 'next' | 'back' | 'hello' | 'live' | 'reset' | 'black' | 'replay' } | { type: 'go'; index: number };
export interface DeckNews {
  type: 'state';
  index: number;
  startedAt: number | null;
  live: LiveId | null;
}
/** Each talk has its own channel, so a notes window never follows the other one. */
export const CHANNEL = SHORT ? 'reboot-deck-short' : 'reboot-deck';
