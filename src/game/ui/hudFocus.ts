import type { Panel } from '../store';

/**
 * Single source of truth for HUD focus & panel exclusion.
 * When a large panel, terminal, or modal opens, background HUD regions hide (staying mounted
 * with `inert` + CSS edge-slide transitions) instead of unmounting, so collapsed/expanded state
 * and selected buildings restore cleanly when the overlay closes.
 */
export type HudFocusMode = 'none' | 'terminal' | 'panel' | 'modal';

export type HudSlot =
  | 'topbar'
  | 'goals'
  | 'inspector'
  | 'bcard'
  | 'req-banner'
  | 'commandbar'
  | 'hub'
  | 'paused-chip'
  | 'world-labels'
  | 'console'
  | 'terminal'
  | 'placing';

export interface HudFocusInput {
  panel: Panel;
  hasTerminal: boolean;
  minigame: 'hub' | 'generator' | 'radio' | null;
  conceptCardOpen: boolean;
  onboardingOpen: boolean;
}

export function getHudFocusMode(input: HudFocusInput): HudFocusMode {
  if (input.minigame || input.conceptCardOpen || input.onboardingOpen || input.panel === 'parent-report') {
    return 'modal';
  }
  if (input.panel) {
    return 'panel';
  }
  if (input.hasTerminal) {
    return 'terminal';
  }
  return 'none';
}

export function isHudSlotHidden(
  mode: HudFocusMode,
  slot: HudSlot,
  opts?: { hasSelection?: boolean; briefActive?: boolean },
): boolean {
  if (mode === 'modal') {
    return true;
  }
  if (mode === 'panel') {
    return slot !== 'topbar';
  }
  if (mode === 'terminal') {
    switch (slot) {
      case 'topbar':
      case 'goals':
      case 'terminal':
      case 'world-labels':
      case 'paused-chip':
      case 'console':
        return false;
      case 'inspector':
      case 'bcard':
      case 'req-banner':
      case 'commandbar':
      case 'hub':
      case 'placing':
        return true;
    }
  }
  // mode === 'none'
  if (slot === 'req-banner') {
    return Boolean(opts?.hasSelection || opts?.briefActive);
  }
  if (slot === 'inspector' || slot === 'bcard') {
    return Boolean(opts?.briefActive);
  }
  return false;
}
