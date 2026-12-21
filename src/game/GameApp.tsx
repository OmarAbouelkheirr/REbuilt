import { useEffect } from 'react';
import { getLocaleOption, useI18n } from './i18n';
import { assistantEnabled, getAssistantBridge } from './assistant/assistantBridge';
import { play, setVolume } from './audio/sfx';
import { addPlaySeconds } from './report/learningJournal';
import { BUILDING_DEFS } from './sim/defs';
import type { GameWorld } from './sim/world';
import { ensureBackdropWorld } from './session';
import { GameCanvas } from './scene/GameCanvas';
import { isTypingTarget } from './scene/sceneUtils';
import { preloadGameModels } from './scene/models';
import { useGame } from './store';
import { focusOn, openCode, openPanel, togglePause } from './ui/actions';
import {
  // Removed unused ChapterBriefCard, ChapterCompleteCard, BeforeAfterCard imports (now ConceptCard).
  CommandBar,
  IncomingRequestBanner,
  Inspector,
  Letterbox,
  MissionTracker,
  StoryVoice,
  Toasts,
  TopBar,
} from './ui/hud/Hud';
import { BuildMenu, LibraryPanel, PauseMenu, ProgramsPanel, SettingsPanel } from './ui/panels/Panels';
import { BuildingCard } from './ui/terminals/BuildingCard';
import { RecipeStrip } from './ui/panels/RecipeStrip';
import { LogConsole } from './ui/hud/LogConsole';
import { AssistantPanel } from './ui/panels/AssistantPanel';
import { Onboarding } from './ui/hud/Onboarding';
import { FilmOverlay } from './ui/hud/FilmOverlay';
import { ReportPanel } from './ui/report/ReportPanel';
import { ParentReportModal } from './ui/report/ParentReportModal';
import { BuildingTerminal } from './ui/terminals/BuildingTerminal';
import { OrdersTerminal } from './ui/terminals/OrdersTerminal';
import { DiscoveryToast } from './ui/hud/LearnedPopup';
import { ConceptCard } from './ui/concepts/ConceptCard';
import { MiniGameModal } from './ui/panels/MiniGame';
import { Terminal } from './ui/terminals/Terminal';
import { AiTracePanel } from './ui/panels/AiTracePanel';
// BeforeAfterCard is now surfaced inside ConceptCard at chapter end.
import { WorldLabels } from './ui/hud/WorldLabels';
import { TitleScreen } from './ui/panels/TitleScreen';
import './ui/styles/game.css';
import './ui/styles/rtl.css';

preloadGameModels();

export function GameApp() {
  const world = useGame((s) => s.world);
  const screen = useGame((s) => s.screen);
  const panel = useGame((s) => s.panel);
  const settings = useGame((s) => s.settings);

  useEffect(() => {
    ensureBackdropWorld();
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const localeOpt = getLocaleOption(settings.locale);
    root.lang = localeOpt.htmlLang;
    root.classList.toggle('is-rtl', localeOpt.dir === 'rtl');
    root.style.setProperty('--ui-scale', String(settings.textScale));
    root.classList.toggle('easy-read', settings.dyslexicFont);
    root.classList.toggle('reduced-motion', settings.reducedMotion);
    setVolume(settings.volume);
  }, [settings]);

  // Settlers speak in the UI language (their lines already carry both).
  useEffect(() => {
    if (world) world.voiceContext.locale = settings.locale === 'ar-EG' ? 'ar' : 'en';
  }, [world, settings.locale]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const st = useGame.getState();
      if (st.screen !== 'game' || !st.world || st.world.paused) return;
      if (st.panel === 'pause' || st.panel === 'parent-report') return;
      addPlaySeconds(15);
    }, 15_000);
    return () => window.clearInterval(id);
  }, []);

  useGameKeys(world);

  if (!world) return <div className="boot">REBOOT</div>;
  return (
    <div className={`game-root screen-${screen}`}>
      <div className="canvas-wrap">
        <GameCanvas world={world} />
      </div>
      {screen === 'title' ? <TitleScreen /> : <GameHud world={world} />}
      {panel === 'parent-report' && <ParentReportModal world={world} />}
    </div>
  );
}

function GameHud({ world }: { world: GameWorld }) {
  const { t } = useI18n();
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
  const briefActive = onboardingOpen || briefOpen || Boolean(chapterComplete) || (inOffer && !offerDeferred);
  const hasBcard = Boolean(!terminal && !panel && !briefActive && selection?.kind === 'building');
  useGame((s) => s.version);
  return (
    <div
      className={`hud ${cinematic ? 'is-cinematic' : ''} ${terminal ? 'has-terminal' : ''} ${hasBcard ? 'has-bcard' : ''} ${world.paused && panel !== 'pause' ? 'is-paused' : ''}`}
    >
      <WorldLabels world={world} />
      <Letterbox />
      <TopBar world={world} />
      <IncomingRequestBanner world={world} />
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
      <AiTracePanel world={world} />
      {placing && (
        <div className={`placing-hint ${placingCheck && !placingCheck.ok ? 'is-bad' : ''}`}>
          <span className="placing-line">
            <b>
              {t(placing.moveId ? 'game.movePrefix' : 'game.placePrefix', {
                label: t(`building.${placing.type}.label`, undefined, BUILDING_DEFS[placing.type].label),
              })}
            </b>{' '}
            {placingCheck && !placingCheck.ok ? (
              <>· {placingCheck.reason}</>
            ) : (
              <>
                · {t('game.placeHintClick')} · <kbd>R</kbd> {t('game.placeHintRotate')} · <kbd>Esc</kbd>{' '}
                {t('game.placeHintCancel')}
              </>
            )}
          </span>
          {!placing.moveId && <RecipeStrip type={placing.type} size="sm" />}
        </div>
      )}
      {world.paused && panel !== 'pause' && (
        <button
          type="button"
          className="paused-chip"
          onClick={() => {
            world.resume();
            useGame.getState().bump();
            play('click');
          }}
          title={t('game.pausedTitle')}
        >
          {t('game.pausedChip')}
        </button>
      )}
      <CommandBar world={world} />
      {panel === 'build' && <BuildMenu world={world} />}
      {panel === 'programs' && <ProgramsPanel world={world} />}
      {panel === 'library' && <LibraryPanel world={world} />}
      {panel === 'report' && <ReportPanel world={world} />}
      <LogConsole world={world} />
      {assistantEnabled() && <AssistantPanel world={world} />}
      {panel === 'settings' && <SettingsPanel />}
      {panel === 'pause' && <PauseMenu />}
      <MiniGameModal world={world} />
      <ConceptCard world={world} />
      <StoryVoice world={world} />
      <Onboarding />
      <FilmOverlay />
      <DiscoveryToast world={world} />
    </div>
  );
}

/** Global keyboard shortcuts (ignored while typing in the editor or a field). */
function useGameKeys(world: GameWorld | null) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useGame.getState();
      if (!world || st.screen !== 'game' || st.cinematic?.kind === 'film') return;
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
        else if (st.ordersOpen) useGame.setState({ ordersOpen: false });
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
      if (
        st.panel === 'pause' ||
        st.panel === 'parent-report' ||
        st.onboardingOpen ||
        st.cinematic ||
        st.minigame ||
        st.chapterComplete
      ) {
        return;
      }
      const key = e.key.toLowerCase();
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
