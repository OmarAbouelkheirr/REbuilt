import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { TEXT_LESSONS } from '../ui/lessons';
import { getProactiveCoach } from './proactiveCoach';

export interface SimpleDiagnostic {
  severity: string;
  message: string;
  line?: number;
}

export function getObjectiveSnapshot(world: GameWorld): { objectiveKey: string | null; inCodeLesson: boolean } {
  const st = useGame.getState();
  const view = st.director ? st.director.view(world) : null;
  const currentObj =
    view?.objectives.find((o) => o.current) ??
    view?.objectives.find((o) => !o.done) ??
    null;
  const objectiveKey = currentObj ? currentObj.id : null;
  const inCodeLesson = currentObj ? currentObj.id in TEXT_LESSONS : false;
  return { objectiveKey, inCodeLesson };
}

/** Reports a local code run to the ProactiveCoach (0 API calls). */
export function notifyProactiveRun(
  world: GameWorld,
  owner: string,
  source: string,
  diagnostics: ReadonlyArray<SimpleDiagnostic>,
): void {
  const firstErr = diagnostics.find((d) => d.severity === 'error');
  const { objectiveKey } = getObjectiveSnapshot(world);
  getProactiveCoach().recordProgramRun({
    objectiveKey,
    owner,
    source,
    errorKey: firstErr ? `${firstErr.line ?? 0}:${firstErr.message}` : null,
    errorLine: firstErr?.line ?? null,
    assistantOpen: useGame.getState().assistantOpen,
  });
}
