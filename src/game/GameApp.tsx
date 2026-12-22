import { useEffect, type ReactNode } from 'react';
import { getLocaleOption, t, useI18n } from './i18n';
import { translateSimText } from './i18n/content';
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
import { getHudFocusMode, isHudSlotHidden, type HudSlot } from './ui/hudFocus';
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
import { JourneyScreen } from './ui/journey/JourneyScreen';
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
    document.title = t('title.logo', undefined, 'REBOOT');
    root.classList.toggle('is-rtl', localeOpt.dir === 'rtl');
    root.classList.toggle('is-ar-code', settings.locale === 'ar-EG' && settings.codeLanguage === 'ar');
    root.style.setProperty('--ui-scale', String(settings.textScale));
    root.classList.toggle('easy-read', settings.dyslexicFont);
    root.classList.toggle('reduced-motion', settings.reducedMotion);
    setVolume(settings.volume);
  }, [settings]);

  // Settlers and the AI assistant follow the UI language and learner age band.
  const profileAgeBand = useGame((s) => s.profile.age_band);
  useEffect(() => {
    const shortLocale = settings.locale === 'ar-EG' ? 'ar' : 'en';
    if (world) {
      world.voiceContext.locale = shortLocale;
      world.voiceContext.ageBand = profileAgeBand;
    }
    getAssistantBridge().setLocale(shortLocale);
  }, [world, settings.locale, profileAgeBand]);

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

  if (!world) return <div className="boot">{t('title.logo', undefined, 'REBOOT')}</div>;
  return (
    <div className={`game-root screen-${screen}`}>
      <div className="canvas-wrap">
        <GameCanvas world={world} />
      </div>
      {screen === 'title' ? <TitleScreen /> : screen === 'journey' ? <JourneyScreen /> : <GameHud world={world} />}
      {panel === 'parent-report' && <ParentReportModal world={world} />}
    </div>
  );
}

function HudSlotLayer({
  slot,
  edge,
  hidden,
  className,
  children,
}: {
  slot: HudSlot;
  edge: 'left' | 'right' | 'top' | 'bottom' | 'fade';
  hidden: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`hud-slot hud-edge-${edge} ${hidden ? 'is-hud-hidden' : ''} ${className ?? ''}`}
      data-hud-slot={slot}
      inert={hidden || undefined}
      aria-hidden={hidden || undefined}
    >
      {children}
    </div>
  );
}

export function GameHud({ world }: { world: GameWorld }) {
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
  const minigame = useGame((s) => s.minigame);
  const briefOpen = useGame((s) => s.briefOpen);
  const onboardingOpen = useGame((s) => s.onboardingOpen);
  const chapterComplete = useGame((s) => s.chapterComplete);
  const conceptCardOpen = useGame((s) => s.conceptCardOpen);
  const offerDeferred = useGame((s) => s.offerDeferred);
  const inOffer = useGame((s) => s.director?.s.phase === 'offer');
  const briefActive = onboardingOpen || briefOpen || Boolean(chapterComplete) || (inOffer && !offerDeferred);
  const focusMode = getHudFocusMode({
    panel,
    hasTerminal: Boolean(terminal),
    minigame,
    conceptCardOpen,
    onboardingOpen,
  });
  const slotOpts = { hasSelection: Boolean(selection), briefActive };
  const hide = (slot: HudSlot) => isHudSlotHidden(focusMode, slot, slotOpts);
  const hasBcard = Boolean(selection?.kind === 'building' && !hide('bcard'));
  useGame((s) => s.version);
  return (
    <div
      className={`hud ${cinematic ? 'is-cinematic' : ''} ${terminal ? 'has-terminal' : ''} ${hasBcard ? 'has-bcard' : ''} ${world.paused && panel !== 'pause' ? 'is-paused' : ''}`}
      data-hud-focus={focusMode}
    >
      <HudSlotLayer slot="world-labels" edge="fade" hidden={hide('world-labels')} className="hud-layer-labels">
        <WorldLabels world={world} />
      </HudSlotLayer>
      <Letterbox />
      <HudSlotLayer slot="topbar" edge="top" hidden={hide('topbar')} className="hud-layer-topbar">
        <TopBar world={world} />
      </HudSlotLayer>
      <HudSlotLayer slot="req-banner" edge="right" hidden={hide('req-banner')} className="hud-layer-req">
        <IncomingRequestBanner world={world} />
      </HudSlotLayer>
      <div
        className={`hud-left hud-slot hud-edge-left ${hide('goals') ? 'is-hud-hidden' : ''}`}
        data-hud-slot="goals"
        inert={hide('goals') || undefined}
        aria-hidden={hide('goals') || undefined}
      >
        <MissionTracker world={world} />
        <div
          className={`hud-slot-flow hud-edge-left ${hide('inspector') ? 'is-hud-hidden' : ''}`}
          data-hud-slot="inspector"
          inert={hide('inspector') || undefined}
          aria-hidden={hide('inspector') || undefined}
        >
          <Inspector world={world} />
        </div>
      </div>
      {selection?.kind === 'building' && (
        <div
          className={`hud-right hud-slot hud-edge-right ${hide('bcard') ? 'is-hud-hidden' : ''}`}
          data-hud-slot="bcard"
          inert={hide('bcard') || undefined}
          aria-hidden={hide('bcard') || undefined}
        >
          <BuildingCard world={world} id={selection.id} />
        </div>
      )}
      <HudSlotLayer slot="terminal" edge="right" hidden={hide('terminal')} className="hud-layer-terminal">
        <Terminal world={world} />
        <BuildingTerminal world={world} />
        <OrdersTerminal world={world} />
      </HudSlotLayer>
      <Toasts />
      <AiTracePanel world={world} />
      {placing && (
        <HudSlotLayer slot="placing" edge="bottom" hidden={hide('placing')} className="hud-layer-placing">
          <div className={`placing-hint ${placingCheck && !placingCheck.ok ? 'is-bad' : ''}`}>
            <span className="placing-line">
              <b>
                {t(placing.moveId ? 'game.movePrefix' : 'game.placePrefix', {
                  label: t(`building.${placing.type}.label`, undefined, BUILDING_DEFS[placing.type].label),
                })}
              </b>{' '}
              {placingCheck && !placingCheck.ok ? (
                <>· {translateSimText(placingCheck.reason ?? '')}</>
              ) : (
                <>
                  · {t('game.placeHintClick')} · <kbd>R</kbd> {t('game.placeHintRotate')} · <kbd>Esc</kbd>{' '}
                  {t('game.placeHintCancel')}
                </>
              )}
            </span>
            {!placing.moveId && <RecipeStrip type={placing.type} size="sm" />}
          </div>
        </HudSlotLayer>
      )}
      {world.paused && (
        <HudSlotLayer slot="paused-chip" edge="top" hidden={hide('paused-chip')} className="hud-layer-paused">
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
        </HudSlotLayer>
      )}
      <HudSlotLayer slot="commandbar" edge="bottom" hidden={hide('commandbar')} className="hud-layer-cmd">
        <CommandBar world={world} />
      </HudSlotLayer>
      {panel === 'build' && <BuildMenu world={world} />}
      {panel === 'programs' && <ProgramsPanel world={world} />}
      {panel === 'library' && <LibraryPanel world={world} />}
      {panel === 'report' && <ReportPanel world={world} />}
      <HudSlotLayer slot="console" edge="bottom" hidden={hide('console')} className="hud-layer-console">
        <LogConsole world={world} />
      </HudSlotLayer>
      {assistantEnabled() && (
        <HudSlotLayer slot="hub" edge="right" hidden={hide('hub')} className="hud-layer-hub">
          <AssistantPanel world={world} />
        </HudSlotLayer>
      )}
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
export function useGameKeys(world: GameWorld | null) {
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
