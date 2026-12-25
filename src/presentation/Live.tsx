import { useEffect, useState } from 'react';
import { filmRuntime } from '../game/cinematic/runtime';
import { GameHud, useGameKeys } from '../game/GameApp';
import { GameCanvas } from '../game/scene/GameCanvas';
import { MISSIONS } from '../game/content/missions';
import { jumpToChapter, saveGame } from '../game/session';
import type { GameWorld } from '../game/sim/world';
import { useGame } from '../game/store';
import { openCode } from '../game/ui/actions';
import { doneFlag, LEARNED, seenFlag } from '../game/ui/concepts/lessons';
import { JourneyScreen } from '../game/ui/journey/JourneyScreen';
import type { LearnerProfile } from '../game/assistant/profile';
import { FUNCTION, LIST, LOOP_FOREVER, TRY } from './content';
import { useDeck, type LiveId } from './deck';
import { stage } from './stage/director';

const AMR: LearnerProfile = { name: 'عمرو', age_band: 'under_10', experience: 'first_time' };
const AHMED: LearnerProfile = { name: 'أحمد', age_band: '18_plus', experience: 'programmer' };

/** The program each chapter opens with: the same one as in its recording. */
const CHAPTER_CODE = { ch5: FUNCTION, ch6: LIST, ch7: TRY };

/** Puts the real game in the exact state each live moment starts from. */
function prepare(id: LiveId): void {
  useGame.setState({ profile: id === 'if' || id === 'hub' || id === 'journey' ? AMR : AHMED });
  if (id === 'if' || id === 'hub') {
    jumpToChapter('3');
    const { world: w, director } = useGame.getState();
    if (!w || !director) return;
    w.setClockTo(9);
    // The third task of the chapter: loops are known, and the Hub has no room left.
    const m = MISSIONS.find((x) => x.id === '3');
    const at = m?.objectives.findIndex((o) => o.id === 'conditions') ?? -1;
    if (m && at > 0) {
      const before = m.objectives.slice(0, at);
      for (const f of ['used_loops', 'used_variables', 'text_editing']) w.flags.add(f);
      for (const o of before) w.flags.add(`done_${o.id}`);
      director.s.done = before.map((o) => o.id);
      director.s.objectiveIndex = at;
      before[at - 1].onDone?.(w);
    }
    const hub = w.buildings.find((x) => x.type === 'hub');
    if (hub) hub.stock.materials += w.freeSpace(hub);
    const cart = w.machines.find((x) => x.name === 'Cart-1');
    if (cart?.programId) {
      w.setProgramSource(cart.programId, LOOP_FOREVER);
      if (id === 'hub') w.runProgram(cart.programId);
    }
    if (cart) openCode(w, cart.id);
    if (id === 'hub') useGame.setState({ assistantOpen: true });
  } else if (id === 'ch5' || id === 'ch6' || id === 'ch7') {
    jumpToChapter(id[2] as '5' | '6' | '7');
    const w = useGame.getState().world!;
    w.setClockTo(9);
    if (id === 'ch7') {
      // No room in the warehouse: the first plan fails, and the second one has to work.
      const store = w.buildings.find((x) => x.type === 'warehouse');
      if (store) store.stock.materials += w.freeSpace(store);
      // Room in the Hub for several runs in a row.
      const hub = w.buildings.find((x) => x.type === 'hub');
      if (hub) hub.stock.materials = Math.max(0, hub.stock.materials - 40);
    }
    const cart = w.machines.find((m) => m.name === 'Cart-1');
    if (cart?.programId) {
      w.setProgramSource(cart.programId, CHAPTER_CODE[id]);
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
  // Lessons the jump skipped over must not open their cards on top of the moment.
  const flags = useGame.getState().world?.flags;
  flags?.add('cart_block_intro');
  if (flags) for (const k of Object.keys(LEARNED)) if (flags.has(doneFlag(k))) flags.add(seenFlag(k));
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
