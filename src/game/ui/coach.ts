import type { HighlightId } from '../content/missions';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';

/** The goal the coach marks point at right now (first open objective, unless its panel is already open). */
export function useCoachHighlight(world: GameWorld): HighlightId | null {
  useGame((s) => s.version);
  const director = useGame((s) => s.director);
  const panel = useGame((s) => s.panel);
  const terminal = useGame((s) => s.terminalMachineId);
  if (!director || world.dialogue.length > 0) return null;
  const first = director.view(world).objectives.find((o) => !o.done);
  const h = first?.highlight ?? null;
  if (h === 'build' && (panel === 'build' || useGame.getState().placing)) return null;
  // Once the site is placed, the job is the settlers' now: stop pointing at Build.
  const action = first?.action;
  if (
    h === 'build' &&
    action?.kind === 'build' &&
    world.buildings.some((b) => b.type === action.building && b.state === 'construction')
  )
    return null;
  if (h === 'library' && panel === 'library') return null;
  if (h === 'code' && terminal) return null;
  return h;
}
