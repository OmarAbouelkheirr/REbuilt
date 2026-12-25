import { create } from 'zustand';

export interface DeckState {
  index: number;
  /** Goes up on every move, so a repeated beat restarts its animation. */
  visit: number;
  forward: boolean;
  ready: boolean;
  /** The 3D stage renders only while something can be seen of it. */
  stageOn: boolean;
  live: LiveId | null;
  overview: boolean;
  /** How the 1920×1080 slide is fitted into the window. */
  fit: { k: number; x: number; y: number };
  sound: boolean;
  /** Goes up when a slide rewrites the program that is open in the editor. */
  edits: number;
  startedAt: number | null;
}

export type LiveId = 'if' | 'hub' | 'lamp' | 'journey' | 'ch5' | 'ch6' | 'ch7';

const saved =
  typeof window === 'undefined' ? 0 : Number(new URLSearchParams(window.location.search).get('beat') ?? 0);

export const useDeck = create<DeckState>()(() => ({
  index: Number.isFinite(saved) ? saved : 0,
  visit: 0,
  forward: true,
  ready: false,
  stageOn: false,
  live: null,
  overview: false,
  fit: { k: 1, x: 0, y: 0 },
  sound: true,
  edits: 0,
  startedAt:
    typeof window === 'undefined' ? null : Number(sessionStorage.getItem('reboot-deck-clock')) || null,
}));
