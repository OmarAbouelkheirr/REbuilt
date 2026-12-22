import { useEffect, useState } from 'react';
import { filmRuntime } from '../game/cinematic/runtime';
import { GameHud, useGameKeys } from '../game/GameApp';
import { GameCanvas } from '../game/scene/GameCanvas';
import { jumpToChapter, saveGame } from '../game/session';
import type { GameWorld } from '../game/sim/world';
import { useGame } from '../game/store';
import { openCode } from '../game/ui/actions';
import { JourneyScreen } from '../game/ui/journey/JourneyScreen';
import type { LearnerProfile } from '../game/assistant/profile';
import { FUNCTION, LOOP } from './content';
import { useDeck, type LiveId } from './deck';
import { stage } from './stage/director';

const AMR: LearnerProfile = { name: 'عمرو', age_band: 'under_10', experience: 'first_time' };
const NOUR: LearnerProfile = { name: 'نور', age_band: '18_plus', experience: 'programmer' };

/** Puts the real game in the exact state each live moment starts from. */
function prepare(id: LiveId): void {
  useGame.setState({ profile: id === 'cards' || id === 'hub' || id === 'journey' ? AMR : NOUR });
  if (id === 'cards' || id === 'hub') {
    jumpToChapter('3');
    const w = useGame.getState().world!;
    w.setClockTo(9);
    const cart = w.machines.find((m) => m.name === 'Cart-1');
    if (id === 'hub' && cart?.programId) {
      w.setProgramSource(cart.programId, LOOP.replace('4 times', '3 times'));
      w.runProgram(cart.programId);
    }
    if (cart) openCode(w, cart.id);
    if (id === 'hub') useGame.setState({ assistantOpen: true });
  } else if (id === 'ch5' || id === 'ch8' || id === 'ch9') {
    jumpToChapter(id[2] as '5' | '8' | '9');
    const w = useGame.getState().world!;
    w.setClockTo(id === 'ch8' ? 18.5 : 9);
    const cart = w.machines.find((m) => m.name === 'Cart-1');
    if (id === 'ch5' && cart?.programId) {
      w.setProgramSource(cart.programId, FUNCTION);
      openCode(w, cart.id);
    }
  } else {
    jumpToChapter('free');
    const w = useGame.getState().world!;
    if (id === 'lamp') {
      const lamp = w.buildings.find((b) => b.type === 'lamp' && b.x > 5);
      if (lamp) w.buildings.splice(w.buildings.indexOf(lamp), 1);
      const s = w.workOrders.serialize();
      const drop = (ids: string[] = []) => ids.filter((x) => x !== 'farm-night-light');
      w.workOrders.restore({
        ...s,
        active: null,
        completedIds: drop(s.completedIds),
        solvedIds: drop(s.solvedIds),
      });
      w.setClockTo(20);
      w.flags.add('done_night-lamp');
      w.workOrders.offer(w, 'farm-night-light');
      useGame.setState({ cameraFocus: { x: 14, z: 27, ts: performance.now() } });
    } else {
      w.setClockTo(10);
      saveGame(true);
      useGame.setState({ screen: 'journey' });
    }
  }
  useGame.setState({ toasts: [], cinematic: null });
}

/** The real game over the paused stage. The city behind the talk is put back on the way out. */
export function Live({ id, city }: { id: LiveId; city: GameWorld }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    filmRuntime.hour = null;
    prepare(id);
    const shown = window.requestAnimationFrame(() => setOn(true));
    // Arrival messages from the jump are not part of the moment.
    const began = Date.now();
    const quiet = window.setInterval(() => {
      if (Date.now() - began < 6000 && useGame.getState().toasts.length) useGame.setState({ toasts: [] });
    }, 120);
    return () => {
      window.cancelAnimationFrame(shown);
      window.clearInterval(quiet);
      useGame.setState({
        world: city,
        screen: 'title',
        cinematic: null,
        terminalMachineId: null,
        terminalBuildingId: null,
        assistantOpen: false,
        selection: null,
        panel: null,
        placing: null,
        toasts: [],
      });
      filmRuntime.hour = stage.hour;
      stage.snap = true;
    };
  }, [id, city]);
  const world = useGame((s) => s.world);
  const screen = useGame((s) => s.screen);
  useGameKeys(on ? world : null);
  // Leaving the game's own way (quit to title) also comes back to the talk.
  useEffect(() => {
    if (on && screen === 'title') useDeck.setState({ live: null });
  }, [on, screen]);
  if (!on || !world || world === city) return <div className="deck-wait" />;
  return (
    <div className="deck-live">
      <div className={`game-root screen-${screen}`}>
        <div className="canvas-wrap">
          <GameCanvas world={world} />
        </div>
        {screen === 'journey' ? <JourneyScreen /> : <GameHud world={world} />}
      </div>
      <button
        type="button"
        className="deck-return"
        title="Shift + Esc"
        onClick={() => useDeck.setState({ live: null })}
      >
        ارجع للعرض
      </button>
    </div>
  );
}
