import { useEffect, useState } from 'react';
import { getAssistantBridge } from './assistant/assistantBridge';
import { play, setVolume } from './audio/sfx';
import { BUILDING_DEFS } from './sim/defs';
import type { GameWorld } from './sim/world';
import { ensureBackdropWorld, loadGame, newGame, saveInfo } from './session';
import { GameCanvas } from './scene/GameCanvas';
import { isTypingTarget } from './scene/sceneUtils';
import { preloadGameModels } from './scene/models';
import { useGame } from './store';
import { focusOn, openCode, openPanel, togglePause } from './ui/actions';
import {
  ChapterBriefCard,
  ChapterCompleteCard,
  CommandBar,
  Inspector,
  Letterbox,
  MissionTracker,
  SpeechCard,
  Toasts,
  TopBar,
} from './ui/Hud';
import {
  BuildMenu,
  ChapterSelectPanel,
  LibraryPanel,
  PauseMenu,
  ProgramsPanel,
  RosterPanel,
  SettingsPanel,
} from './ui/Panels';
import { BuildingCard } from './ui/BuildingCard';
import { RecipeStrip } from './ui/RecipeStrip';
import { LogConsole } from './ui/LogConsole';
import { AssistantPanel } from './ui/AssistantPanel';
import { Onboarding } from './ui/Onboarding';
import { ReportPanel } from './ui/ReportPanel';
import { BuildingTerminal } from './ui/BuildingTerminal';
import { OrdersTerminal } from './ui/OrdersTerminal';
import { DiscoveryToast } from './ui/LearnedPopup';
import { MiniGameModal } from './ui/MiniGame';
import { Terminal } from './ui/Terminal';
import { WorldLabels } from './ui/WorldLabels';
import './ui/game.css';

preloadGameModels();

export function GameApp() {
  const world = useGame((s) => s.world);
  const screen = useGame((s) => s.screen);
  const settings = useGame((s) => s.settings);

  useEffect(() => {
    ensureBackdropWorld();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--ui-scale', String(settings.textScale));
    root.classList.toggle('easy-read', settings.dyslexicFont);
    root.classList.toggle('reduced-motion', settings.reducedMotion);
    setVolume(settings.volume);
  }, [settings]);

  useGameKeys(world);

  if (!world) return <div className="boot">Loading the valley…</div>;
  return (
    <div className={`game-root screen-${screen}`}>
      <div className="canvas-wrap">
        <GameCanvas key={worldKey(world)} world={world} />
      </div>
      {screen === 'title' ? <TitleScreen /> : <GameHud world={world} />}
    </div>
  );
}

const keys = new WeakMap<GameWorld, number>();
let keyCounter = 0;
function worldKey(w: GameWorld): number {
  if (!keys.has(w)) keys.set(w, ++keyCounter);
  return keys.get(w)!;
}

function GameHud({ world }: { world: GameWorld }) {
  const panel = useGame((s) => s.panel);
  const terminal = useGame((s) => s.terminalMachineId || s.terminalBuildingId || s.ordersOpen);
  const placing = useGame((s) => s.placing);
  const pointer = useGame((s) => s.pointer);
  const placingCheck =
    placing && pointer
      ? world.canPlace(
          placing.type,
          Math.round(pointer.x),
          Math.round(pointer.z),
          placing.rot,
          placing.moveId,
        )
      : null;
  const cinematic = useGame((s) => s.cinematic);
  const selection = useGame((s) => s.selection);
  const briefOpen = useGame((s) => s.briefOpen);
  const onboardingOpen = useGame((s) => s.onboardingOpen);
  const chapterComplete = useGame((s) => s.chapterComplete);
  const offerDeferred = useGame((s) => s.offerDeferred);
  const inOffer = useGame((s) => s.director?.s.phase === 'offer');
  const briefActive =
    onboardingOpen || briefOpen || Boolean(chapterComplete) || (inOffer && !offerDeferred);
  useGame((s) => s.version);
  return (
    <div className={`hud ${cinematic ? 'is-cinematic' : ''} ${terminal ? 'has-terminal' : ''}`}>
      <WorldLabels world={world} />
      <Letterbox />
      <TopBar world={world} />
      <div className="hud-left">
        <MissionTracker world={world} />
        {!terminal && !briefActive && !panel && <Inspector world={world} />}
      </div>
      {!terminal && !panel && !briefActive && selection?.kind === 'building' && (
        <div className="hud-right">
          <BuildingCard world={world} id={selection.id} />
        </div>
      )}
      <Terminal world={world} />
      <BuildingTerminal world={world} />
      <OrdersTerminal world={world} />
      <Toasts />
      <SpeechCard world={world} />
      {placing && (
        <div className={`placing-hint ${placingCheck && !placingCheck.ok ? 'is-bad' : ''}`}>
          <span className="placing-line">
            <b>
              {placing.moveId ? 'Move ' : 'Place '}
              {BUILDING_DEFS[placing.type].label}
            </b>{' '}
            {placingCheck && !placingCheck.ok ? (
              <>· {placingCheck.reason}</>
            ) : (
              <>
                · click flat ground · <kbd>R</kbd> rotate · <kbd>Esc</kbd> cancel
              </>
            )}
          </span>
          {!placing.moveId && <RecipeStrip type={placing.type} size="sm" />}
        </div>
      )}
      {world.paused && panel !== 'pause' && <div className="paused-chip">Paused</div>}
      <CommandBar world={world} />
      {panel === 'build' && <BuildMenu world={world} />}
      {panel === 'programs' && <ProgramsPanel world={world} />}
      {panel === 'roster' && <RosterPanel world={world} />}
      {panel === 'library' && <LibraryPanel world={world} />}
      {panel === 'report' && <ReportPanel world={world} />}
      <LogConsole world={world} />
      <AssistantPanel world={world} />
      {panel === 'settings' && <SettingsPanel />}
      {panel === 'pause' && <PauseMenu />}
      <MiniGameModal world={world} />
      <ChapterCompleteCard world={world} />
      <Onboarding />
      <ChapterBriefCard world={world} />
      <DiscoveryToast world={world} />
    </div>
  );
}

function TitleScreen() {
  const [sub, setSub] = useState<'none' | 'settings' | 'chapters'>('none');
  const info = saveInfo();
  if (sub === 'settings') {
    return (
      <div className="title-screen">
        <SettingsPanel onClose={() => setSub('none')} />
      </div>
    );
  }
  if (sub === 'chapters') {
    return (
      <div className="title-screen">
        <ChapterSelectPanel onClose={() => setSub('none')} />
      </div>
    );
  }
  return (
    <div className="title-screen">
      <div className="title-card card">
        <h1>
          REBOOT<span>Home Valley</span>
        </h1>
        <p>
          The power is out and the machines run old code. Fix the camp, build a home, and teach the machines
          new jobs, with real code.
        </p>
        <div className="title-actions">
          <button
            className="kit kit-amber kit-lg"
            onClick={() => {
              play('boot');
              newGame();
            }}
          >
            New game
          </button>
          <button className="kit kit-teal kit-lg" onClick={() => setSub('chapters')}>
            Jump to Chapter (1–9)
          </button>
          <button className="kit kit-cream kit-lg" disabled={!info} onClick={() => loadGame()}>
            Continue{info ? ` · ${info.label}` : ''}
          </button>
          <button className="kit kit-steel kit-lg" onClick={() => setSub('settings')}>
            Settings
          </button>
        </div>
        <small className="muted">Vertical slice · prototype art · placeholder sound</small>
      </div>
    </div>
  );
}

/** Global keyboard shortcuts (ignored while typing in the editor or a field). */
function useGameKeys(world: GameWorld | null) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useGame.getState();
      if (!world || st.screen !== 'game') return;
      if (e.key === 'Escape') {
        // In the editor or a field, Escape first closes popups (handled there), then leaves the field.
        if (isTypingTarget(e.target)) {
          if (!e.defaultPrevented) (e.target as HTMLElement).blur();
          return;
        }
        e.preventDefault();
        if (st.minigame) useGame.setState({ minigame: null });
        else if (st.chapterComplete) useGame.setState({ chapterComplete: null, offerDeferred: true });
        else if (st.assistantOpen) useGame.setState({ assistantOpen: false });
        else if (st.placing) useGame.setState({ placing: null });
        else if (st.panel) useGame.setState({ panel: null });
        else if (st.terminalMachineId || st.terminalBuildingId)
          useGame.setState({
            terminalMachineId: null,
            terminalBuildingId: null,
            rewindIndex: null,
            editorInsert: null,
          });
        else if (st.selection) useGame.setState({ selection: null });
        else useGame.setState({ panel: 'pause' });
        return;
      }
      if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (st.panel === 'pause') return;
      const key = e.key.toLowerCase();
      if ((key === 'enter' || key === ' ') && world.dialogue.length > 0) {
        e.preventDefault();
        world.skipLine();
        st.bump();
        play('click');
        return;
      }
      if (e.code === 'KeyV') {
        const res = world.toggleRover();
        if (res === 'mounted') {
          play('select');
          focusOn(world, { kind: 'rover', id: 'rover' });
        } else if (res === 'dismounted') {
          play('click');
        } else {
          play('order');
        }
        st.bump();
        return;
      }
      if (e.code === 'KeyG' && world.rover.mounted) {
        world.roverScan();
        play('scan');
        st.bump();
        return;
      }
      if (e.code === 'KeyN' && world.rover.mounted) {
        world.cycleRoverHeadlights();
        play('click');
        st.bump();
        return;
      }
      if (e.code === 'KeyX' && world.rover.mounted) {
        play('horn');
        return;
      }
      switch (key) {
        case ' ':
          e.preventDefault();
          togglePause(world);
          break;
        case '1':
        case '2':
        case '3':
          useGame.setState({ speed: Number(key) as 1 | 2 | 3 });
          if (world.paused) world.resume();
          break;
        case 'b':
          if (world.library.has('construction')) openPanel('build');
          break;
        case 'p':
          openPanel('programs');
          break;
        case 'l':
          if (world.library.size > 0 || world.flags.has('library_open')) openPanel('library');
          break;
        case 'o':
          if (world.settlers.length > 0) openPanel('roster');
          break;
        case 'i':
          openPanel('report');
          break;
        case 'k':
          useGame.setState((s) => ({ consoleOpen: !s.consoleOpen }));
          play('click');
          break;
        case '?':
          if (getAssistantBridge().getSnapshot().status === 'connected') {
            useGame.setState((s) => ({ assistantOpen: !s.assistantOpen }));
            play('click');
          }
          break;
        case 'h':
          st.director?.requestHint();
          st.bump();
          break;
        case 'f':
          focusOn(world, { kind: 'hero', id: 'hero' });
          break;
        case 'c': {
          const sel = st.selection;
          if (sel?.kind === 'machine') openCode(world, sel.id);
          break;
        }
        case 'r':
          if (st.placing) useGame.setState({ placing: { ...st.placing, rot: (st.placing.rot + 90) % 360 } });
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [world]);
}
