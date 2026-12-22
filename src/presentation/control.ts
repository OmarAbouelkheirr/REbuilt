import { BEATS, clearTimers, forgetProgram, LAST } from './beats';
import { useDeck, type LiveId } from './deck';
import { stage } from './stage/director';

/** Enters a beat: stops what the last one had scheduled and sets the stage for this one. */
export function goTo(index: number, replay = false): void {
  const i = Math.max(0, Math.min(BEATS.length - 1, index));
  const s = useDeck.getState();
  if (i === s.index && !replay && s.visit > 0) return;
  clearTimers();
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
  useDeck.setState({
    index: i,
    visit: s.visit + 1,
    forward: i >= s.index,
    stageOn: !onPaper,
    overview: false,
    startedAt: s.startedAt ?? (i > 0 ? Date.now() : null),
  });
}

export function next(): void {
  const { index } = useDeck.getState();
  if (index !== LAST && index < BEATS.length - 1) goTo(index + 1);
}

export function back(): void {
  const { index } = useDeck.getState();
  goTo(index > LAST ? LAST : index - 1);
}

export function openLive(id?: LiveId): void {
  const want = id ?? BEATS[useDeck.getState().index].live;
  if (want) useDeck.setState({ live: want, overview: false });
}

export type Remote = { type: 'next' | 'back' | 'hello' } | { type: 'go'; index: number };
export interface DeckNews {
  type: 'state';
  index: number;
  startedAt: number | null;
  live: LiveId | null;
}
export const CHANNEL = 'reboot-deck';
