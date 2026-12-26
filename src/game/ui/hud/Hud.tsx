import { useEffect, useRef, useState } from 'react';
import { castName, interpolateHero } from '../../assistant/profile';
import { getHubVoice, voiceIdForText } from '../../audio/hubVoice';
import { displayPlace, t, tp, translateMessage, useLocale } from '../../i18n';
import {
  buildingTypeLabel,
  displayMachineName,
  missionAct,
  missionBriefGoal,
  missionBriefLearn,
  missionBriefProblem,
  missionOutroText,
  missionTitle,
  objectiveActionLabel,
  objectiveHint,
  objectiveHowTo,
  objectiveText,
  professionLabel,
  professionRoleDesc,
  resourceLabel,
  translateSimText,
} from '../../i18n/content';
import { editorPath, ordersTask } from '../../learningPath';
import { ordersHints, visibleOrdersEditor } from '../editors/ordersProgram';
import { play } from '../../audio/sfx';
import { useHubSpeech } from '../../audio/useHubSpeech';
import { CAST } from '../../content/cast';
import { MISSIONS, type DirectorView, type HighlightId, type ObjectiveAction } from '../../content/missions';
import { BALANCE, BUILDING_DEFS, RESOURCES } from '../../sim/defs';
import type { DialogueLine, EntityRef, Profession, SettlerJob } from '../../sim/types';
import { GameWorld } from '../../sim/world';
import { useGame, type Panel } from '../../store';
import { isTypingTarget } from '../../scene/sceneUtils';
import { commandBarAvailability } from '../../commandBar';
import { getHudFocusMode } from '../hudFocus';
import { useCoachHighlight } from '../editors/coach';
import {
  getWorkOrderFallbackText,
  getWorkOrderTemplate,
  resolveBuildingDifficulty,
} from '../../content/workOrders';
import {
  focusOn,
  isOpenOnlyAction,
  openCode,
  openLibrary,
  openPanel,
  openWorkOrderRequest,
  runObjectiveAction,
  showObjectiveOnMap,
  togglePause,
  workOrderActionLabel,
} from '../actions';
import { ModelThumb, type RoleThumbKind } from '../terminals/BuildingThumbnail';
import { BUILDING_ICON, PROFESSION_ICON, RESOURCE_ICON } from '../iconMaps';
import { Icon, type IconName } from '../Icons';
import { doneFlag, LEARNED, seenFlag } from '../concepts/lessons';

/** The AI Trace is for judges and developers: shown only when the URL has ?trace. */
const SHOW_AI_TRACE =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('trace');

const TIER_LABEL = { none: 'Ruins', camp: 'Camp', outpost: 'Outpost' } as const;

// ───────────────────────────── Top bar ─────────────────────────────

function Stat({
  icon,
  value,
  label,
  title,
  tone,
  sub,
}: {
  icon: IconName;
  value: React.ReactNode;
  label: string;
  title: string;
  tone?: 'warn' | 'good';
  sub?: React.ReactNode;
}) {
  return (
    <div className={`stat ${tone ? `is-${tone}` : ''}`} title={title}>
      <span className="stat-icon">
        <Icon name={icon} size={30} />
      </span>
      <span className="stat-body">
        <b>{value}</b>
        <small>{sub ?? label}</small>
      </span>
    </div>
  );
}

/** Days of Food left at the current rate, or null when nobody eats yet. */
function foodDays(world: GameWorld): number | null {
  const perDay = world.settlers.length * BALANCE.supplyPerSettlerPerDay;
  if (perDay <= 0) return null;
  return world.totalStock('supplies') / perDay;
}

/**
 * ⏭ Fast-forward to night (by day) or to morning (by night). The camp keeps running at high speed
 * and stops early when something important happens. Glows when the current step waits for that time.
 */
function SkipTimeButton({ world }: { world: GameWorld }) {
  useLocale();
  const skipTo = useGame((s) => s.skipTo);
  const director = useGame((s) => s.director);
  // Part 4: Hide time-skip buttons unless URL has ?trace (play-test / demo mode).
  const isTrace =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('trace');
  if (!isTrace) return null;
  const night = world.isNightNow();
  const target: 'night' | 'morning' = night ? 'morning' : 'night';
  const wanted = director?.view(world).objectives.some((o) => o.current && !o.done && o.waitFor === target);
  if (skipTo) {
    return (
      <button
        type="button"
        className="kit kit-amber skip-btn is-running"
        onClick={() => {
          useGame.setState({ skipTo: null });
          play('click');
        }}
        title={t('hud.stopSkip', undefined, 'Stop fast-forward')}
      >
        ⏩ {skipTo === 'night' ? '🌙' : '☀️'} <small>{t('hud.stop', undefined, 'Stop')}</small>
      </button>
    );
  }
  return (
    <button
      type="button"
      className={`kit ${wanted ? 'kit-amber bt-pulse' : 'kit-steel'} skip-btn`}
      onClick={() => {
        if (world.paused) world.resume();
        useGame.setState({ skipTo: target });
        play('click');
      }}
      title={
        night
          ? t('hud.skipToMorning', undefined, 'Skip to morning (the camp keeps working)')
          : t('hud.skipToNight', undefined, 'Skip to night (the camp keeps working)')
      }
      aria-label={
        night
          ? t('hud.skipToMorningAria', undefined, 'Skip to morning')
          : t('hud.skipToNightAria', undefined, 'Skip to night')
      }
    >
      ⏭ {night ? '☀️' : '🌙'}
    </button>
  );
}

/** Crew by fixed job with custom REBOOT role icons; a needed job with 0 crew turns red. Opens People panel. */
function CrewChips({ world }: { world: GameWorld }) {
  const locale = useLocale();
  const jobs: Profession[] = ['worker', 'engineer', 'farmer', 'scout', 'mechanic'];
  const working = world.settlers.filter((s) => s.canWork);
  if (working.length === 0) {
    return (
      <Stat
        icon="people"
        value={world.settlers.length}
        label={t('hud.crew', undefined, 'Crew')}
        title={
          locale === 'en'
            ? `${world.settlers.length} settlers`
            : tp('hud.settlersCount', world.settlers.length)
        }
      />
    );
  }
  const needed = (p: Profession) =>
    world.logisticsEnabled() &&
    (p === 'worker' ||
      (p === 'engineer' &&
        world.buildings.some((b) => b.state === 'construction' || b.type === 'workshop')) ||
      (p === 'farmer' && world.buildings.some((b) => b.type === 'farm' || b.type === 'water')));
  const visible = jobs
    .map((p) => ({ p, n: working.filter((s) => s.profession === p).length }))
    .filter(({ p, n }) => n > 0 || needed(p));
  const anyMissing = visible.some(({ n }) => n === 0);
  return (
    <button
      type="button"
      className={`stat crew-pill ${anyMissing ? 'is-warn' : ''}`}
      onClick={() => openPanel('report')}
      title={t('hud.crewTitle', undefined, 'Camp crew by role — click to open Camp Report (I)')}
      aria-label={t('hud.crewAria', undefined, 'Camp crew by role')}
    >
      {visible.map(({ p, n }) => (
        <span
          key={p}
          className={`crew-item ${n === 0 ? 'is-miss' : ''}`}
          title={t(
            'hud.crewItemTitle',
            { role: professionLabel(p), n, desc: professionRoleDesc(p) },
            '{role}: {n} in camp — {desc}',
          )}
        >
          <Icon name={PROFESSION_ICON[p]} size={20} />
          <b>{n}</b>
        </span>
      ))}
    </button>
  );
}

export function TopBar({ world }: { world: GameWorld }) {
  useLocale();
  useGame((s) => s.version);
  const speed = useGame((s) => s.speed);
  const [infoOpen, setInfoOpen] = useState(false);
  const topbarRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = topbarRef.current;
    if (!el) return;
    const syncHeight = () => {
      const bottom = Math.ceil(el.getBoundingClientRect().bottom);
      if (bottom > 0) {
        document.documentElement.style.setProperty('--topbar-h', `${bottom}px`);
      }
    };
    syncHeight();
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    window.addEventListener('resize', syncHeight);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', syncHeight);
      document.documentElement.style.removeProperty('--topbar-h');
    };
  }, []);
  const aiTraceOpen = useGame((s) => s.aiTraceOpen);
  const used = world.storageUsed();
  const cap = world.storageCapacity();
  const power = world.power;
  const short = power.demand > power.produced;
  const water = world.water;
  const waterShort = water.demand > water.produced;
  const hours = world.clockHours;
  const hh = Math.floor(hours);
  const mm = Math.floor((hours - hh) * 60);
  const housing = world.housingCapacity();
  const days = foodDays(world);
  const farming =
    world.hasWaterSupply() &&
    world.buildings.some((b) => b.type === 'farm' && b.state === 'operational' && b.powered);
  const hungryCount = world.settlers.filter((s) => s.hungry).length;
  const workerCount = world.settlers.filter((s) => s.canWork).length;
  const morale = world.settlers.length > 0 ? Math.round(world.averageMorale()) : null;
  const tierLabel = t(`hud.tier.${world.tier}`, undefined, TIER_LABEL[world.tier]);
  return (
    <header ref={topbarRef} className="topbar" role="status">
      <div className="tb-group">
        {RESOURCES.map((k) => {
          const rLabel = resourceLabel(k);
          const demoCap =
            useGame.getState().demoMode && (k === 'materials' || k === 'supplies')
              ? world.storageCapacityFor(k)
              : null;
          return (
            <Stat
              key={k}
              icon={RESOURCE_ICON[k]}
              value={demoCap !== null && demoCap > 0 ? `${world.totalStock(k)}/${demoCap}` : world.totalStock(k)}
              label={rLabel}
              title={
                k === 'repairKits'
                  ? t('hud.repairKitsTitle', undefined, 'Repair Kits (crafted in Workshop from Materials)')
                  : t('hud.resourceInStorage', { label: rLabel }, '{label} in storage')
              }
              tone={k === 'supplies' && (hungryCount > 0 || (days !== null && days < 0.6)) ? 'warn' : undefined}
              sub={
                k === 'supplies' && hungryCount > 0 ? (
                  <>{t('hud.hungry', undefined, 'Hungry!')}</>
                ) : k === 'supplies' && days !== null ? (
                  <>
                    {farming && <span className="up">▲</span>}
                    {days >= 10
                      ? t('hud.plenty', undefined, 'Plenty')
                      : t('hud.daysShort', { days: days.toFixed(1) }, '{days}d')}
                  </>
                ) : undefined
              }
            />
          );
        })}
        {cap > 0 && (
          <Stat
            icon="storage"
            value={`${used}/${cap}`}
            label={t('hud.store', undefined, 'Store')}
            title={t('hud.storeTitle', undefined, 'Storage used / capacity')}
            tone={used >= cap ? 'warn' : undefined}
          />
        )}
      </div>
      <div className="tb-group">
        <div
          className={`stat stat-power ${short ? 'is-warn' : ''}`}
          title={t('hud.powerTitle', undefined, 'Power used / made')}
        >
          <span className="stat-icon">
            <Icon name="power" size={28} />
          </span>
          <span className="stat-body">
            <b>
              {Math.round(power.demand)}/{Math.round(power.produced)} kW
            </b>
            <span className="power-bar">
              <i
                style={{
                  width: `${power.produced > 0 ? Math.min(100, (power.demand / power.produced) * 100) : 0}%`,
                }}
              />
            </span>
          </span>
        </div>
        {power.batteryCap > 0 &&
          (() => {
            const pct = Math.round((power.batteryStored / power.batteryCap) * 100);
            const arrow = power.batteryFlowKw > 0.5 ? ' ↑' : power.batteryFlowKw < -0.5 ? ' ↓' : '';
            const flow =
              power.batteryFlowKw > 0.5
                ? t('hud.batteryCharging', { kw: Math.round(power.batteryFlowKw) }, ' · Charging +{kw} kW')
                : power.batteryFlowKw < -0.5
                  ? t('hud.batteryDischarging', { kw: Math.round(power.batteryFlowKw) }, ' · Discharging {kw} kW')
                  : t('hud.batteryStandby', undefined, ' · Standby');
            return (
              <div
                className={`stat stat-power ${pct < 20 ? 'is-warn' : ''}`}
                title={t(
                  'hud.batteryTitle',
                  {
                    stored: Math.round(power.batteryStored),
                    cap: Math.round(power.batteryCap),
                    pct,
                    flow,
                  },
                  'Battery Bank: {stored}/{cap} kWh ({pct}%){flow}',
                )}
              >
                <span className="stat-icon">
                  <Icon name="power" size={24} />
                </span>
                <span className="stat-body">
                  <b>
                    {pct}%{arrow}
                  </b>
                  <span className="power-bar">
                    <i style={{ width: `${pct}%` }} />
                  </span>
                </span>
              </div>
            );
          })()}
        <div
          className={`stat stat-water ${waterShort ? 'is-warn' : ''}`}
          title={
            waterShort
              ? t(
                  'hud.waterShortTitle',
                  {
                    short: Math.round(water.demand - water.produced),
                    pct: Math.round(water.pressure * 100),
                  },
                  'Water needed / available: short by {short} L ({pct}% pressure). Keep a farmer at the pump or build another Water Pump.',
                )
              : t(
                  'hud.waterTitle',
                  { pct: Math.round(water.pressure * 100) },
                  'Water needed / available ({pct}% pressure)',
                )
          }
        >
          <span className="stat-icon">
            <Icon name="water" size={26} />
          </span>
          <span className="stat-body">
            <b>
              {Math.round(water.demand)}/{Math.round(water.produced)} L
            </b>
            <small className="stat-water-sub">{t('hud.waterNeedAvail', undefined, 'Need / Avail.')}</small>
            <span className="power-bar">
              <i
                style={{
                  width: `${water.produced > 0 ? Math.min(100, (water.demand / water.produced) * 100) : 0}%`,
                }}
              />
            </span>
          </span>
        </div>
        <CrewChips world={world} />
        <button
          type="button"
          className={`kit-sq ${infoOpen ? 'kit-amber' : 'kit-steel'} tb-more-btn`}
          onClick={() => setInfoOpen((o) => !o)}
          title={t(
            'hud.campDetailsTitle',
            { morale: morale ?? '—', tier: tierLabel, beds: housing },
            'Mood: {morale}% · Tier: {tier} · Beds: {beds}',
          )}
          aria-expanded={infoOpen}
          aria-label={t('hud.campDetailsAria', undefined, 'Camp details')}
        >
          <Icon name="tier" size={18} />
        </button>
        {SHOW_AI_TRACE && (
          <button
            type="button"
            className={`kit kit-sm ${aiTraceOpen ? 'kit-teal' : 'kit-steel'}`}
            onClick={() => {
              useGame.setState({ aiTraceOpen: !aiTraceOpen });
              play('click');
            }}
            title={t('hud.aiTraceTitle', undefined, 'Toggle AI Trace panel (for judges / dev)')}
            aria-label={t('hud.aiTrace', undefined, 'AI Trace')}
          >
            {t('hud.aiTrace', undefined, 'AI Trace')}
          </button>
        )}
        {infoOpen && (
          <div
            className="tb-popover card"
            role="region"
            aria-label={t('hud.campDetailsAria', undefined, 'Camp details')}
          >
            <div>
              <b>{t('hud.tierLabel', undefined, 'Tier:')}</b> {tierLabel}
            </div>
            <div>
              <b>{t('hud.workersBeds', undefined, 'Workers / Beds:')}</b> {workerCount} / {housing}
            </div>
            {morale !== null && (
              <div>
                <b>{t('hud.moodLabel', undefined, 'Mood:')}</b> {morale}%
              </div>
            )}
          </div>
        )}
      </div>
      <div className="tb-group">
        <div className="clock" title={t('hud.clockTitle', undefined, 'In-game day and time')}>
          <Icon name="clock" size={24} />
          <span>
            <b>{t('hud.day', { day: world.day }, 'Day {day}')}</b>
            <small>
              {String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')}
            </small>
          </span>
        </div>
        <div className="speed" role="group" aria-label={t('hud.speedAria', undefined, 'Game speed')}>
          <button
            className={`kit-sq ${world.paused ? 'kit-amber' : 'kit-steel'}`}
            onClick={() => togglePause(world)}
            title={t('hud.pauseTitle', undefined, 'Pause (Space)')}
            aria-label={t('hud.pauseAria', undefined, 'Pause')}
          >
            <Icon name="pause" size={20} />
          </button>
          {([1, 2, 3] as const).map((s) => (
            <button
              key={s}
              className={`kit-sq ${!world.paused && speed === s ? 'kit-amber' : 'kit-steel'}`}
              onClick={() => {
                useGame.setState({ speed: s });
                if (world.paused) world.resume();
                play('click');
              }}
              title={t('hud.speedTitle', { s }, 'Speed {s}× ({s})')}
              aria-label={t('hud.speedAriaItem', { s }, 'Speed {s}')}
            >
              <Icon name={s === 1 ? 'play' : 'fast'} size={20} />
              {s === 3 && <i className="speed-x">3</i>}
            </button>
          ))}
        </div>
        <SkipTimeButton world={world} />
        <button
          className="kit-sq kit-steel"
          onClick={() => openPanel('pause')}
          title={t('hud.menuTitle', undefined, 'Menu (Esc)')}
          aria-label={t('hud.menuAria', undefined, 'Menu')}
        >
          <Icon name="menu" size={20} />
        </button>
      </div>
    </header>
  );
}

// ───────────────────────────── Goal card ─────────────────────────────

function actionIcon(a: ObjectiveAction | undefined): IconName {
  if (!a) return 'star';
  switch (a.kind) {
    case 'gather-deliver':
      return 'materials';
    case 'open-building-code':
    case 'minigame':
    case 'fix':
    case 'build':
      return BUILDING_ICON[a.building] ?? 'build';
    case 'shutdown':
      return 'hauler';
    case 'repair-machine':
    case 'repair-cart2':
      return 'repairKits';
    case 'open-code':
    case 'open-cart2':
      return 'programs';
    case 'open-report':
      return 'storage';
    case 'library':
      return 'library';
  }
}

function QuestProgressRing({
  done,
  total,
  tone = 'amber',
}: {
  done: number;
  total: number;
  tone?: 'amber' | 'teal' | 'rust';
}) {
  const r = 23;
  const c = 2 * Math.PI * r;
  const ratio = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
  const offset = c * (1 - ratio);
  return (
    <svg className={`quest-orb-ring is-${tone}`} viewBox="0 0 52 52" aria-hidden>
      <circle className="quest-orb-ring-bg" cx="26" cy="26" r={r} />
      {ratio > 0 && (
        <circle
          className="quest-orb-ring-fg"
          cx="26"
          cy="26"
          r={r}
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      )}
    </svg>
  );
}

interface SettlerQuestData {
  kind: 'request' | 'incident';
  speakerName: string;
  speakerRole: string;
  speakerColor: string;
  charThumb: RoleThumbKind | null;
  body: string;
  steps: Array<{ label: string; done: boolean }>;
  cta: string;
  onCta: () => void;
}

function resolveSettlerRequest(
  world: GameWorld,
  director: ReturnType<typeof useGame.getState>['director'],
  uiLocale: string,
  profile: ReturnType<typeof useGame.getState>['profile'],
  demoMode: boolean,
): SettlerQuestData | null {
  if (demoMode) {
    const activeIncident = useGame.getState().activeIncident;
    if (!activeIncident) return null;
    return {
      kind: 'incident',
      speakerName: t('inc.openBtn', undefined, 'Inspect Active Incident'),
      speakerRole: t('inc.kicker', undefined, 'WORLD INCIDENT'),
      speakerColor: 'rust',
      charThumb: null,
      body: t('inc.openBtn', undefined, 'Inspect Active Incident'),
      steps: [],
      cta: t('inc.openBtn', undefined, 'Inspect Active Incident'),
      onCta: () => {
        useGame.setState({ incidentOpen: true });
        play('click');
      },
    };
  }

  const active = world.workOrders.active;
  let tpl = active && active.status === 'active' ? world.workOrders.getTemplate() : undefined;
  const curObj = director?.view(world).objectives.find((o) => o.current);
  if (!tpl && curObj && curObj.id.startsWith('request-')) {
    const reqId = curObj.id.slice('request-'.length);
    if (!world.workOrders.isSolved(reqId)) {
      tpl = getWorkOrderTemplate(reqId);
    }
  }
  const buildObj = !tpl && curObj?.action?.kind === 'build' ? curObj : undefined;
  if (!tpl && !buildObj) return null;

  let speakerId: 'mara' | 'teo' | 'ruth' | 'nadia' | 'settler' = 'mara';
  let body = '';
  let cta = '';
  let onCta: () => void = () => {};
  const steps: Array<{ label: string; done: boolean }> = [];

  if (tpl) {
    speakerId = tpl.speaker;
    const dirState = world.director as { s?: { learningPath?: import('../../learningPath').LearningPath } } | null;
    const difficulty = resolveBuildingDifficulty(profile, dirState?.s?.learningPath);
    const voiceLocale = uiLocale === 'ar-EG' ? 'ar' : (world.voiceContext.locale ?? 'en');
    body = getWorkOrderFallbackText(tpl, difficulty, voiceLocale, profile.age_band);
    cta = workOrderActionLabel(tpl, world);
    onCta = () => openWorkOrderRequest(world, tpl);

    if (tpl.id === 'pump-site') {
      const hasPump = world.buildings.some((b) => b.type === 'water');
      steps.push({
        label: t('hud.req.placeWaterPump', undefined, 'Place Water Pump from Shop (B)'),
        done: hasPump,
      });
      steps.push({
        label: t('hud.req.programCart1Haul', undefined, 'Program Cart-1 to haul materials there'),
        done: false,
      });
    } else if (tpl.id === 'lamp-night' || tpl.id === 'lamp-battery') {
      const hasLamp = world.buildings.some((b) => b.type === 'lamp' && b.state === 'operational');
      steps.push({
        label: t('hud.req.buildFloodlight', undefined, 'Build Floodlight from Shop (B)'),
        done: hasLamp,
      });
      steps.push({
        label:
          tpl.id === 'lamp-battery'
            ? t('hud.req.programFloodlightBattery', undefined, 'Program Floodlight (low-battery rule)')
            : t('hud.req.programFloodlightNight', undefined, 'Program Floodlight (ON at night, OFF by day)'),
        done: false,
      });
    }
  } else if (buildObj && buildObj.action?.kind === 'build') {
    const bType = buildObj.action.building;
    const bDef = BUILDING_DEFS[bType];
    const bLabel = buildingTypeLabel(bType);
    const lowerText = buildObj.text.toLowerCase();
    speakerId = lowerText.startsWith('ruth')
      ? 'ruth'
      : lowerText.startsWith('teo')
        ? 'teo'
        : lowerText.startsWith('mara')
          ? 'mara'
          : bType === 'water' || bType === 'farm' || bType === 'lamp'
            ? 'ruth'
            : bType === 'solar' || bType === 'workshop' || bType === 'substation' || bType === 'comms'
              ? 'teo'
              : 'mara';
    body = objectiveText(buildObj.id, buildObj.text).replace(/^(Ruth|Mara|Teo|Nadia|روث|مارا|تيو|نادية):\s*/i, '');
    const placed = world.buildings.find((b) => b.type === bType);
    const operational = placed?.state === 'operational';
    const isProg = Boolean(bDef.programmable);
    steps.push({
      label: t('hud.req.placeFromShop', { label: bLabel }, 'Place {label} from Shop (B)'),
      done: Boolean(placed),
    });
    steps.push({
      label: t('hud.req.finishBuilding', { label: bLabel }, 'Finish building {label}'),
      done: Boolean(operational),
    });
    if (isProg) {
      steps.push({
        label:
          bType === 'lamp'
            ? t('hud.req.programFloodlightIfNight', undefined, 'Program Floodlight (if is_night:)')
            : t('hud.req.programAndRun', { label: bLabel }, 'Program {label} & press Run'),
        done: Boolean(operational && placed?.codeSource?.trim()),
      });
    }
    if (!placed) {
      cta = t('hud.req.buildCta', { label: bLabel }, 'Build {label}');
      onCta = () => openPanel('build');
    } else if (isProg && operational) {
      cta = t('hud.req.programCta', { label: bLabel }, 'Program {label}');
      onCta = () => {
        useGame.setState({
          panel: null,
          terminalMachineId: null,
          terminalBuildingId: placed.id,
          ordersOpen: false,
          selection: { kind: 'building', id: placed.id },
        });
        focusOn(world, { kind: 'building', id: placed.id });
        play('click');
      };
    } else {
      cta = t('hud.req.showSiteCta', { label: bLabel }, 'Show {label} Site');
      onCta = () =>
        showObjectiveOnMap(
          world,
          { kind: 'building', id: placed.id },
          objectiveHowTo(buildObj.id, buildObj.howTo),
        );
    }
  }

  const speakerName =
    speakerId === 'nadia'
      ? t('cast.nadia.name', undefined, 'Nadia')
      : t(`cast.${speakerId}.name`, undefined, CAST[speakerId]?.name ?? speakerId);
  const speakerRole =
    speakerId === 'nadia'
      ? t('cast.nadia.role', undefined, 'Valley Scout')
      : t(`cast.${speakerId}.role`, undefined, CAST[speakerId]?.role ?? 'Settler');
  const speakerColor = speakerId === 'nadia' ? 'teal' : (CAST[speakerId]?.color ?? 'amber');
  const charThumb: RoleThumbKind =
    speakerId === 'mara'
      ? 'char_mara'
      : speakerId === 'teo'
        ? 'char_teo'
        : speakerId === 'ruth'
          ? 'char_ruth'
          : speakerId === 'nadia'
            ? 'char_nadia'
            : 'role_worker';

  return {
    kind: 'request',
    speakerName,
    speakerRole,
    speakerColor,
    charThumb,
    body,
    steps,
    cta,
    onCta,
  };
}

export function MissionTracker({ world }: { world: GameWorld }) {
  const uiLocale = useLocale();
  useGame((s) => s.version);
  const demoMode = useGame((s) => s.demoMode);
  const director = useGame((s) => s.director);
  const profile = useGame((s) => s.profile);
  const coach = useCoachHighlight(world);
  const panel = useGame((s) => s.panel);
  const minigame = useGame((s) => s.minigame);
  const briefOpen = useGame((s) => s.briefOpen);
  const onboardingOpen = useGame((s) => s.onboardingOpen);
  const cinematic = useGame((s) => s.cinematic);

  const [openQuest, setOpenQuest] = useState<'main' | 'settler' | null>(null);
  const dockRef = useRef<HTMLElement>(null);

  const settlerReq = resolveSettlerRequest(world, director, uiLocale, profile, demoMode);

  // Close popover when modals/panels open or settler request disappears.
  useEffect(() => {
    if (panel || minigame || briefOpen || onboardingOpen || cinematic) {
      setOpenQuest(null);
    }
  }, [panel, minigame, briefOpen, onboardingOpen, cinematic]);

  useEffect(() => {
    if (openQuest === 'settler' && !settlerReq) {
      setOpenQuest(null);
    }
  }, [openQuest, settlerReq]);

  // Close popover on outside click or Escape.
  useEffect(() => {
    if (!openQuest) return;
    const onPointerDown = (e: PointerEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpenQuest(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || isTypingTarget(e.target)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setOpenQuest(null);
      play('click');
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [openQuest]);

  if (!demoMode && !director) return null;

  const demoSteps = demoMode
    ? [
        { id: 'scrap', label: t('demo.step1', undefined, 'Gather 4 scrap items from a pile'), done: world.flags.has('hero_gathered_materials') },
        { id: 'crate', label: t('demo.step2', undefined, 'Deliver scrap to Camp Supply Crate'), done: world.totalStock('materials') >= 4 || world.flags.has('demo_rover_repaired') },
        { id: 'hub', label: t('demo.stepHub', undefined, 'Boot Central Hub (Binary Decoder)'), done: world.flags.has('hub_powered') },
        { id: 'buggy', label: t('demo.step3', undefined, 'Repair Scout Buggy (Signal Match)'), done: world.flags.has('demo_rover_repaired') },
        { id: 'power', label: t('demo.step5', undefined, 'Restore Generator (Logic Gates) & Battery Bank (Power Path)'), done: world.flags.has('generator_powered') && world.flags.has('demo_power_path_done') },
        { id: 'cart1', label: t('demo.step6', undefined, 'Program Cart-1 for its first delivery'), done: world.flags.has('machine_delivered_hub') },
      ]
    : [];

  const v = !demoMode && director ? director.view(world) : null;
  const total = demoMode ? demoSteps.length : (v?.objectives.length ?? 0);
  const doneCount = demoMode ? demoSteps.filter((s) => s.done).length : (v?.objectives.filter((o) => o.done).length ?? 0);
  const stepNum = total > 0 ? Math.min(doneCount + 1, total) : 0;
  const currentObj = v?.objectives.find((o) => o.current);
  const mainIcon: IconName = demoMode ? 'star' : v?.offer ? 'star' : actionIcon(currentObj?.action);
  const mainBadge = v?.offer
    ? '★'
    : total > 0
      ? doneCount >= total
        ? '✓'
        : `${doneCount}/${total}`
      : '★';

  const mainTitle = demoMode
    ? t('demo.title', undefined, 'Restore Home Valley')
    : v?.offer
      ? t('hud.chapterTitle', { number: v.offer.number, title: missionTitle(v.offer.missionId, v.offer.title) }, 'Chapter {number}: {title}')
      : v?.mission
        ? missionTitle(v.mission.number, v.mission.title)
        : v?.freePlay
          ? t('hud.growSettlement', undefined, 'Grow the settlement')
          : t('hud.catchBreath', undefined, 'Catch your breath');

  const mainKicker = demoMode
    ? t('demo.kicker', { done: doneCount, total }, 'HACKATHON DEMO · {done}/{total}')
    : v?.offer
      ? t('hud.nextChapterReady', undefined, 'Next Chapter Ready')
      : v?.mission
        ? `${missionAct(v.mission.number, v.mission.act)}${total > 0 ? t('hud.stepOf', { step: stepNum, total }, ' · Step {step} of {total}') : ''}`
        : t('title.subtitle', undefined, 'Home Valley');

  const reqDone = settlerReq ? settlerReq.steps.filter((s) => s.done).length : 0;
  const reqTotal = settlerReq ? settlerReq.steps.length : 0;

  return (
    <section
      ref={dockRef}
      className="quest-dock"
      aria-label={t('hud.goalsAria', undefined, 'Goals')}
    >
      {/* Quest 1: Main Chapter / Mission Quest */}
      <div className="quest-item">
        <button
          type="button"
          className={`quest-orb ${openQuest === 'main' ? 'is-open' : ''} ${v?.offer ? 'is-offer bt-pulse' : ''} ${coach === 'goal' ? 'is-coached' : ''}`}
          onClick={() => {
            setOpenQuest((q) => (q === 'main' ? null : 'main'));
            play('click');
          }}
          aria-expanded={openQuest === 'main'}
          aria-label={`${mainKicker}: ${mainTitle}`}
          title={`${mainTitle} (${mainBadge})`}
          data-testid="quest-orb-main"
        >
          <QuestProgressRing done={v?.offer ? 1 : doneCount} total={v?.offer ? 1 : Math.max(1, total)} tone={v?.offer ? 'teal' : 'amber'} />
          <span className="quest-orb-inner">
            <Icon name={mainIcon} size={22} />
          </span>
          <span className="quest-orb-badge">{mainBadge}</span>
        </button>

        {openQuest === 'main' && (
          <div
            className="quest-popover card"
            role="dialog"
            aria-label={mainTitle}
            data-testid="quest-popover-main"
          >
            <div className="quest-popover-head">
              <div className="quest-popover-titles">
                <small>{mainKicker}</small>
                <b>{mainTitle}</b>
                {!demoMode && v?.mission?.brief?.learn && (
                  <small className="goal-learn-line">
                    {t(
                      'hud.learnPrefix',
                      { learn: missionBriefLearn(v.mission.number, v.mission.brief.learn) },
                      'Learn: {learn}',
                    )}
                  </small>
                )}
              </div>
              <button
                type="button"
                className="quest-popover-close"
                onClick={() => {
                  setOpenQuest(null);
                  play('click');
                }}
                aria-label={t('common.close', undefined, 'Close')}
                title={t('common.close', undefined, 'Close')}
              >
                <Icon name="close" size={14} />
              </button>
            </div>
            <div className="quest-popover-body">
              {demoMode ? (
                <>
                  <ul className="goal-list">
                    {demoSteps.map((s) => (
                      <li key={s.id} className={`goal-item ${s.done ? 'is-done' : ''}`}>
                        <span className="goal-check" aria-hidden>{s.done ? '✓' : '○'}</span>
                        <span>{s.label}</span>
                      </li>
                    ))}
                  </ul>
                  {useGame.getState().activeIncident && (
                    <button
                      type="button"
                      className="kit kit-sm kit-rust kit-wide"
                      style={{ marginTop: '0.45rem' }}
                      onClick={() => {
                        useGame.setState({ incidentOpen: true });
                        setOpenQuest(null);
                      }}
                    >
                      {t('inc.openBtn', undefined, 'Inspect Active Incident')}
                    </button>
                  )}
                </>
              ) : v?.offer ? (
                <div className="goal-offer-box">
                  <button
                    type="button"
                    className="kit kit-amber kit-wide goal-offer-cta"
                    onClick={() => {
                      if (director && director.s.phase === 'offer') {
                        director.accept(world);
                      }
                      useGame.setState({
                        offerDeferred: false,
                        briefOpen: false,
                        panel: null,
                        terminalMachineId: null,
                        terminalBuildingId: null,
                        ordersOpen: false,
                      });
                      setOpenQuest(null);
                      useGame.getState().bump();
                      play('objective');
                    }}
                  >
                    {t('hud.startChapterArrow', { number: v.offer.number }, 'Start Chapter {number} →')}
                  </button>
                </div>
              ) : v?.mission ? (
                <GoalList world={world} v={v} />
              ) : (
                <p className="quest-popover-empty">
                  {v?.freePlay
                    ? t('hud.growSettlement', undefined, 'Grow the settlement')
                    : t('hud.catchBreath', undefined, 'Catch your breath')}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Quest 2: Active Settler Request / Side Quest */}
      {settlerReq && (
        <div className="quest-item">
          <button
            type="button"
            className={`quest-orb is-settler ${openQuest === 'settler' ? 'is-open' : ''}`}
            onClick={() => {
              setOpenQuest((q) => (q === 'settler' ? null : 'settler'));
              play('click');
            }}
            aria-expanded={openQuest === 'settler'}
            aria-label={`${settlerReq.speakerName}: ${settlerReq.speakerRole}`}
            title={`${settlerReq.speakerName} · ${settlerReq.speakerRole}`}
            data-testid="quest-orb-settler"
          >
            <QuestProgressRing
              done={reqTotal > 0 ? reqDone : 0}
              total={Math.max(1, reqTotal)}
              tone={settlerReq.kind === 'incident' ? 'rust' : 'teal'}
            />
            <span
              className={`quest-orb-inner ${settlerReq.charThumb ? 'is-portrait' : ''}`}
              style={
                settlerReq.charThumb
                  ? {
                      background: `color-mix(in srgb, var(--ui-${settlerReq.speakerColor}) 28%, var(--ui-card-deep))`,
                    }
                  : undefined
              }
            >
              {settlerReq.charThumb ? (
                <ModelThumb kind={settlerReq.charThumb} label={settlerReq.speakerName} className="quest-orb-thumb" />
              ) : (
                <Icon name="hint" size={22} />
              )}
            </span>
            <span className="quest-orb-badge is-settler">
              {reqTotal > 0 ? `${reqDone}/${reqTotal}` : '!'}
            </span>
          </button>

          {openQuest === 'settler' && (
            <div
              className="quest-popover card is-settler"
              role="dialog"
              aria-label={t('hud.req.aria', { speaker: settlerReq.speakerName }, 'Settler request from {speaker}')}
              data-testid="quest-popover-settler"
            >
              <div className="quest-popover-head is-settler">
                <div className="req-banner-main">
                  {settlerReq.charThumb && (
                    <span
                      className="req-portrait"
                      style={{
                        background: `color-mix(in srgb, var(--ui-${settlerReq.speakerColor}) 28%, var(--ui-card-deep))`,
                      }}
                      aria-hidden
                    >
                      <ModelThumb kind={settlerReq.charThumb} label={settlerReq.speakerName} className="req-portrait-img" />
                    </span>
                  )}
                  <div className="req-banner-copy">
                    <div className="req-speaker-row">
                      <strong className="req-speaker-name">{settlerReq.speakerName}</strong>
                      <span className="req-tag">{t('hud.req.tag', undefined, 'Request')}</span>
                    </div>
                    <small className="req-speaker-role">{settlerReq.speakerRole}</small>
                  </div>
                </div>
                <button
                  type="button"
                  className="quest-popover-close"
                  onClick={() => {
                    setOpenQuest(null);
                    play('click');
                  }}
                  aria-label={t('common.close', undefined, 'Close')}
                  title={t('common.close', undefined, 'Close')}
                >
                  <Icon name="close" size={14} />
                </button>
              </div>
              <div className="quest-popover-body">
                <p className="req-banner-body">{settlerReq.body}</p>
                {settlerReq.steps.length > 0 && (
                  <ul className="req-banner-steps">
                    {settlerReq.steps.map((s) => (
                      <li key={s.label} className={s.done ? 'is-done' : ''}>
                        <span>{s.done ? '✓' : '○'}</span> {s.label}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="req-banner-actions">
                  <button
                    type="button"
                    className="kit kit-amber kit-sm"
                    onClick={() => {
                      setOpenQuest(null);
                      settlerReq.onCta();
                    }}
                  >
                    {settlerReq.cta} {uiLocale === 'ar-EG' ? '←' : '→'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

export function ChapterCompleteCard({ world }: { world: GameWorld }) {
  useLocale();
  useGame((s) => s.version);
  const demoMode = useGame((s) => s.demoMode);
  const notice = useGame((s) => s.chapterComplete);
  const director = useGame((s) => s.director);
  const cinematic = useGame((s) => s.cinematic);
  const minigame = useGame((s) => s.minigame);
  const hasPendingLearned = Object.keys(LEARNED).some(
    (k) => world.flags.has(doneFlag(k)) && !world.flags.has(seenFlag(k)),
  );
  const cardVisible = Boolean(notice && !demoMode && !cinematic && !minigame && !hasPendingLearned);
  useHubSpeech(
    (notice?.outro ?? []).map((l) => voiceIdForText(l.text)),
    cardVisible && notice ? `${notice.missionId}@${notice.completedAt}` : null,
  );
  if (!notice || demoMode || cinematic || minigame || hasPendingLearned) return null;

  const stayInValley = () => {
    useGame.setState({ chapterComplete: null, offerDeferred: true, briefOpen: false });
    play('click');
  };

  const goNext = () => {
    if (director && director.s.phase === 'waiting') {
      director.s.offerTimer = 0;
      director.tick(world, 0);
    }
    useGame.setState({
      chapterComplete: null,
      offerDeferred: false,
      briefOpen: Boolean(notice.next),
      panel: null,
      terminalMachineId: null,
      terminalBuildingId: null,
      ordersOpen: false,
    });
    useGame.getState().bump();
    play('objective');
  };

  const completedMission = MISSIONS.find((m) => m.id === notice.missionId);
  const completedAct = missionAct(notice.missionId, notice.act);
  const completedTitle = missionTitle(notice.missionId, notice.title);
  const completedLearn = missionBriefLearn(notice.missionId, notice.learn);

  return (
    <div className="chapter-scrim">
      <section
        className="chapter-complete-card card"
        role="dialog"
        aria-label={t('hud.actCompleteAria', { act: completedAct }, '{act} Complete')}
      >
        <div className="cc-header">
          <span className="cc-check" aria-hidden>
            <Icon name="check" size={22} />
          </span>
          <div className="cc-title">
            <small>{t('hud.actComplete', { act: completedAct }, '{act} · Complete')}</small>
            <h3>{completedTitle}</h3>
          </div>
        </div>

        {notice.outro.length > 0 && (
          <div className="cc-outro">
            {notice.outro.map((line, i) => {
              const c = CAST[line.speaker];
              const profile = useGame.getState().profile;
              const speakerLabel = castName(line.speaker, profile);
              return (
                <div key={i} className="cc-quote">
                  <Badge speaker={line.speaker} small />
                  <div>
                    <b style={{ color: `var(--ui-${c.color === 'cyan' ? 'blue' : c.color})` }}>
                      {speakerLabel}
                    </b>
                    <p>{interpolateHero(missionOutroText(notice.missionId, i, line.text), profile)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="cc-learn">
          <span className="brief-label">{t('hud.whatMastered', undefined, 'What You Mastered')}</span>
          <p>{completedLearn}</p>
        </div>

        {notice.objectives.length > 0 && (
          <ul className="cc-list">
            {notice.objectives.map((text, i) => {
              const objId = completedMission?.objectives[i]?.id;
              return (
                <li key={i}>
                  <Icon name="check" size={14} />
                  <span>{objId ? objectiveText(objId, text) : text}</span>
                </li>
              );
            })}
          </ul>
        )}

        <div className="cc-next-preview">
          {notice.next ? (
            <>
              <small>{t('hud.upNext', undefined, 'Up Next')}</small>
              <b>
                {t(
                  'hud.chapterTitle',
                  { number: notice.next.number, title: missionTitle(notice.next.number, notice.next.title) },
                  'Chapter {number}: {title}',
                )}
              </b>
            </>
          ) : (
            <>
              <small>{t('hud.campaignComplete', undefined, 'Campaign Complete')}</small>
              <b>{t('hud.freePlayUnlocked', undefined, 'Free Play unlocked — the valley is yours!')}</b>
            </>
          )}
        </div>

        <div className="cc-actions">
          <button type="button" className="kit kit-cream" onClick={stayInValley}>
            {t('hud.stayInValley', undefined, 'Stay in Valley')}
          </button>
          <button type="button" className="kit kit-amber" onClick={goNext}>
            {notice.next
              ? t('hud.nextChapterBtn', { number: notice.next.number }, 'Next: Chapter {number} →')
              : t('hud.continueFreePlay', undefined, 'Continue to Free Play →')}
          </button>
        </div>
      </section>
    </div>
  );
}

export function ChapterBriefCard({ world }: { world: GameWorld }) {
  useLocale();
  useGame((s) => s.version);
  const director = useGame((s) => s.director);
  const briefOpen = useGame((s) => s.briefOpen);
  const chapterComplete = useGame((s) => s.chapterComplete);
  const offerDeferred = useGame((s) => s.offerDeferred);
  const cinematic = useGame((s) => s.cinematic);
  const minigame = useGame((s) => s.minigame);
  if (!director || cinematic || minigame || chapterComplete) return null;

  const v = director.view(world);
  const showOffer = Boolean(v.offer && (!offerDeferred || briefOpen));
  const data =
    showOffer && v.offer
      ? {
          missionId: v.offer.missionId,
          act: v.offer.act,
          title: v.offer.title,
          giver: v.offer.giver,
          brief: v.offer.brief,
          isOffer: true,
        }
      : briefOpen && v.mission
        ? {
            missionId: v.mission.number,
            act: v.mission.act,
            title: v.mission.title,
            giver: 'hub' as const,
            brief: v.mission.brief,
            isOffer: false,
          }
        : null;

  if (!data) return null;

  const briefAct = missionAct(data.missionId, data.act);
  const briefTitle = missionTitle(data.missionId, data.title);

  const onClose = () => {
    if (data.isOffer) {
      director.accept(world);
      play('objective');
    } else {
      play('click');
    }
    useGame.setState({ briefOpen: false, offerDeferred: false });
    useGame.getState().bump();
  };

  return (
    <div className="chapter-scrim">
      <section
        className="brief-card card"
        role="dialog"
        aria-label={t('hud.actBriefAria', { act: briefAct }, '{act} Brief')}
      >
        <div className="brief-head">
          <Badge speaker={data.giver} />
          <div>
            <small>{t('hud.actBrief', { act: briefAct }, '{act} · Brief')}</small>
            <h3>{briefTitle}</h3>
          </div>
        </div>
        <div className="brief-rows">
          <div className="brief-row">
            <span className="brief-label">{t('hud.briefProblem', undefined, 'The Problem')}</span>
            <p>{missionBriefProblem(data.missionId, data.brief.problem)}</p>
          </div>
          <div className="brief-row">
            <span className="brief-label">{t('hud.briefGoal', undefined, 'Chapter Goal')}</span>
            <p>{missionBriefGoal(data.missionId, data.brief.goal)}</p>
          </div>
          <div className="brief-row">
            <span className="brief-label">{t('hud.briefLearn', undefined, 'What You’ll Learn')}</span>
            <p>{missionBriefLearn(data.missionId, data.brief.learn)}</p>
          </div>
        </div>
        <button type="button" className="kit kit-amber kit-wide" onClick={onClose}>
          {data.isOffer ? t('hud.startChapter', undefined, 'Start Chapter') : t('learned.gotIt', undefined, 'Got it')}
        </button>
      </section>
    </div>
  );
}

export function IncomingRequestBanner({ world: _world }: { world: GameWorld }) {
  // Active settler/build requests are now presented as the second circular quest icon
  // in MissionTracker on the left edge of the game window.
  return null;
}

function GoalList({ world, v }: { world: GameWorld; v: DirectorView }) {
  useLocale();
  const director = useGame((s) => s.director)!;
  const mapHint = useGame((s) => s.mapHint);
  const currentObj = v.objectives.find((o) => o.current);
  useEffect(() => {
    if (!mapHint) return;
    const id = window.setTimeout(() => useGame.setState({ mapHint: null }), 12000);
    return () => window.clearTimeout(id);
  }, [mapHint]);
  return (
    <>
      <ul className="goal-checklist">
        {v.objectives.map((o) => {
          const cls = o.done ? 'is-done' : o.current ? 'is-current' : 'is-upcoming';
          return (
            <li key={o.id} className={cls}>
              <div className="goal-row-top">
                <span className="goal-step-icon" aria-hidden>
                  {o.done ? (
                    <Icon name="check" size={16} />
                  ) : (
                    <Icon name={actionIcon(o.action)} size={o.current ? 24 : 18} />
                  )}
                </span>
                <div className="goal-text">
                  <p>{objectiveText(o.id, o.text)}</p>
                  {o.current && o.howTo && <p className="goal-howto">{objectiveHowTo(o.id, o.howTo)}</p>}
                  {o.current && o.progress && (
                    <span className="bar">
                      <i
                        style={{
                          width: `${Math.min(100, (o.progress[0] / Math.max(1, o.progress[1])) * 100)}%`,
                        }}
                      />
                      <em>
                        {o.progress[1] === 100 ? `${o.progress[0]}%` : `${o.progress[0]}/${o.progress[1]}`}
                      </em>
                    </span>
                  )}
                </div>
              </div>
              {o.current &&
                (() => {
                  const isRequest = o.id.startsWith('request-');
                  const reqTpl = isRequest
                    ? (getWorkOrderTemplate(o.id.slice('request-'.length)) ??
                      world.workOrders.getTemplate())
                    : undefined;
                  if (isRequest && reqTpl) {
                    return (
                      <div className="goal-cta-stack">
                        <button
                          type="button"
                          className="kit kit-teal kit-sm goal-go"
                          onClick={() => openWorkOrderRequest(world, reqTpl)}
                        >
                          {workOrderActionLabel(reqTpl, world)}
                        </button>
                        {o.target && (
                          <button
                            type="button"
                            className="kit-sq kit-cream goal-map-btn"
                            title={t('hud.showOnMap', undefined, 'Show on Map')}
                            aria-label={t('hud.showOnMap', undefined, 'Show on Map')}
                            onClick={() => showObjectiveOnMap(world, o.target, objectiveHowTo(o.id, o.howTo))}
                          >
                            <Icon name="target" size={16} />
                          </button>
                        )}
                      </div>
                    );
                  }
                  // G2: a goal that opens a screen gets that as its main button; Show on Map stays beside it.
                  if (isOpenOnlyAction(o.action)) {
                    const action = o.action;
                    return (
                      <div className="goal-cta-stack">
                        <button
                          type="button"
                          className="kit kit-teal kit-sm goal-go"
                          onClick={() => runObjectiveAction(world, action)}
                        >
                          {objectiveActionLabel(o.id, action.label)}
                        </button>
                        {o.target && (
                          <button
                            type="button"
                            className="kit-sq kit-cream goal-map-btn"
                            title={t('hud.showOnMap', undefined, 'Show on Map')}
                            aria-label={t('hud.showOnMap', undefined, 'Show on Map')}
                            onClick={() => showObjectiveOnMap(world, o.target, objectiveHowTo(o.id, o.howTo))}
                          >
                            <Icon name="target" size={16} />
                          </button>
                        )}
                      </div>
                    );
                  }
                  return o.target ? (
                    <div className="goal-cta-stack">
                      <button
                        type="button"
                        className="kit kit-amber kit-sm goal-go"
                        onClick={() => showObjectiveOnMap(world, o.target, objectiveHowTo(o.id, o.howTo))}
                      >
                        {t('hud.showOnMap', undefined, 'Show on Map')}
                      </button>
                    </div>
                  ) : null;
                })()}
            </li>
          );
        })}
      </ul>
      {mapHint && (
        <div className="map-hint" role="status">
          <Icon name="target" size={16} />
          <span>{mapHint.text}</span>
        </div>
      )}
      {v.hints.length > 0 && (
        <div className="hint-bubble">
          <Icon name="hint" size={22} />
          <div>
            {v.hints.map((h, i) => {
              const ch9Task = currentObj ? ordersTask(v.mission?.number, currentObj.id) : null;
              if (ch9Task) {
                const profile = useGame.getState().profile;
                const activeMode =
                  visibleOrdersEditor.get(world)?.mode ??
                  editorPath(profile, ch9Task, director.s.learningPath).start;
                if (activeMode !== 'Code') {
                  const blockHints = ordersHints(ch9Task, activeMode);
                  if (blockHints[i]) return <p key={i}>{blockHints[i]}</p>;
                }
              }
              return <p key={i}>{currentObj ? objectiveHint(currentObj.id, i, h) : h}</p>;
            })}
          </div>
        </div>
      )}
      <div className="goal-tools">
        {v.target && (
          <button
            className="kit-sq kit-cream"
            onClick={() =>
              showObjectiveOnMap(
                world,
                v.target,
                currentObj ? objectiveHowTo(currentObj.id, currentObj.howTo) : '',
              )
            }
            title={t('hud.showOnMap', undefined, 'Show on Map')}
            aria-label={t('hud.showOnMap', undefined, 'Show on Map')}
          >
            <Icon name="target" size={20} />
          </button>
        )}
        {v.hasMoreHints && (
          <button
            className="kit-sq kit-cream"
            onClick={() => {
              director.requestHint();
              useGame.getState().bump();
              play('click');
            }}
            title={t('hud.hintTitle', undefined, 'Hint (H)')}
            aria-label={t('hud.hintAria', undefined, 'Hint')}
          >
            <Icon name="hint" size={20} />
          </button>
        )}
      </div>
    </>
  );
}

const SPEAKER_PORTRAIT: Partial<Record<DialogueLine['speaker'], RoleThumbKind>> = {
  hero: 'char_hero',
  mara: 'char_mara',
  teo: 'char_teo',
  ruth: 'char_ruth',
  settler: 'role_worker',
};

export function Badge({ speaker, small }: { speaker: DialogueLine['speaker']; small?: boolean }) {
  const profile = useGame((s) => s.profile);
  const c = CAST[speaker];
  const label = castName(speaker, profile);
  const portrait = SPEAKER_PORTRAIT[speaker];
  if (portrait) {
    return (
      <span
        className={`badge badge-portrait ${small ? 'badge-sm' : ''}`}
        style={{ background: `color-mix(in srgb, var(--ui-${c.color}) 30%, var(--ui-card-deep))` }}
        aria-hidden
      >
        <ModelThumb kind={portrait} label={label} className="badge-portrait-img" />
      </span>
    );
  }
  const initials = speaker === 'hub' ? 'HUB' : (Array.from(label)[0] ?? c.name.slice(0, 1));
  return (
    <span
      className={`badge ${small ? 'badge-sm' : ''}`}
      style={{ background: `var(--ui-${c.color})` }}
      aria-hidden
    >
      {initials}
    </span>
  );
}

// ───────────────────────────── Inspector ─────────────────────────────

const JOB_LABEL: Record<SettlerJob, string> = {
  builder: 'Builder',
  gatherer: 'Gatherer',
  water: 'Water pump',
  farm: 'Hydro Farm',
  workshop: 'Workshop',
  idle: 'Rest',
};

export function Inspector({ world }: { world: GameWorld }) {
  useLocale();
  useGame((s) => s.version);
  const sel = useGame((s) => s.selection);
  if (!sel || sel.kind === 'building') return null;
  return (
    <section className="inspector card" aria-label={t('hud.selectionAria', undefined, 'Selection')}>
      <button
        className="card-close"
        onClick={() => useGame.setState({ selection: null })}
        aria-label={t('common.close', undefined, 'Close')}
        title={t('common.close', undefined, 'Close')}
      >
        <Icon name="close" size={16} />
      </button>
      <InspectorBody world={world} sel={sel} />
    </section>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="kv">
      <span>{k}</span>
      <b>{v}</b>
    </div>
  );
}

function Title({ icon, title, sub }: { icon: IconName; title: string; sub?: string }) {
  return (
    <div className="insp-title">
      <span className="insp-icon">
        <Icon name={icon} size={34} />
      </span>
      <div>
        <h3>{title}</h3>
        {sub && <small>{sub}</small>}
      </div>
    </div>
  );
}

function InspectorBody({ world, sel }: { world: GameWorld; sel: EntityRef }) {
  const locale = useLocale();
  const profile = useGame((s) => s.profile);
  const interact = () => {
    world.heroInteract(sel);
    play('order');
  };
  if (sel.kind === 'hero') {
    const h = world.hero;
    return (
      <>
        <Title
          icon="hero"
          title={castName('hero', profile)}
          sub={t('cast.hero.role', undefined, CAST.hero.role)}
        />
        <Row k={t('hud.doing', undefined, 'Doing')} v={translateSimText(h.status)} />
        <Row
          k={t('hud.carrying', undefined, 'Carrying')}
          v={
            h.carrying
              ? `${h.carrying.amount} ${resourceLabel(h.carrying.kind)}`
              : t('hud.nothing', undefined, 'Nothing')
          }
        />
        <p className="tip">
          {t(
            'hud.heroTip',
            undefined,
            'Right-click the ground to walk, or press V to drive the Scout Buggy.',
          )}
        </p>
      </>
    );
  }
  if (sel.kind === 'rover') {
    const r = world.rover;
    const hlUpper = t(`hud.headlights.${r.headlights}`, undefined, r.headlights.toUpperCase());
    const hlBtnMode = locale === 'en' ? r.headlights : hlUpper;
    return (
      <>
        <Title
          icon="hauler"
          title={t('hud.scoutBuggy', undefined, 'Scout Buggy')}
          sub={t('hud.scoutSuvSub', undefined, 'Personal 4×4 · Fast exploration & scanner')}
        />
        <Row
          k={t('hud.status', undefined, 'Status')}
          v={
            world.roverDamaged
              ? t('hud.roverDamaged', undefined, 'Damaged · Needs 4 Materials')
              : r.mounted
                ? t('hud.drivingStatus', undefined, 'Driving (WASD / Right-Click)')
                : t('hud.parked', undefined, 'Parked')
          }
        />
        <Row
          k={t('hud.topSpeed', undefined, 'Top Speed')}
          v={t('hud.topSpeedVal', { speed: BALANCE.roverSpeed.toFixed(1) }, '{speed} m/s (2.4× walk)')}
        />
        <Row
          k={t('hud.trunk', undefined, 'Trunk')}
          v={`${world.hero.carrying?.amount ?? 0} / ${BALANCE.roverCapacity}`}
        />
        <Row k={t('hud.headlights', undefined, 'Headlights')} v={hlUpper} />
        <div className="insp-actions">
          <button
            className={`kit ${world.roverDamaged ? 'kit-amber' : r.mounted ? 'kit-amber' : 'kit-teal'}`}
            onClick={() => {
              const res = world.toggleRover();
              play(res === 'mounted' ? 'select' : 'click');
              if (res === 'mounted') focusOn(world, { kind: 'rover', id: 'rover' });
              useGame.getState().bump();
            }}
          >
            {world.roverDamaged
              ? t('hud.repairBuggy', undefined, 'Repair Buggy (Signal Match)')
              : r.mounted
                ? t('hud.exitSuv', undefined, 'Exit Buggy (V)')
                : t('hud.driveSuv', undefined, 'Drive Buggy (V)')}
          </button>
          <button
            className="kit kit-cream kit-sm"
            onClick={() => {
              world.roverScan();
              play('scan');
              useGame.getState().bump();
            }}
          >
            {t('hud.scanKey', undefined, 'Scan (G)')}
          </button>
          <button
            className="kit kit-cream kit-sm"
            onClick={() => {
              world.cycleRoverHeadlights();
              play('click');
              useGame.getState().bump();
            }}
          >
            {t('hud.lightsBtn', { mode: hlBtnMode }, 'Lights ({mode})')}
          </button>
          <button className="kit kit-cream kit-sm" onClick={() => play('horn')}>
            {t('hud.horn', undefined, 'Horn')}
          </button>
        </div>
      </>
    );
  }
  if (sel.kind === 'node') {
    const n = world.node(sel.id);
    if (!n) return null;
    const nodeTitle = locale === 'ar-EG' ? displayPlace(n.name, 'ar') : capitalize(n.name);
    return (
      <>
        <Title
          icon={RESOURCE_ICON[n.kind]}
          title={nodeTitle}
          sub={t('hud.codeName', { name: displayPlace(n.name) }, 'Code name: “{name}”')}
        />
        <Row k={t('hud.holds', undefined, 'Holds')} v={`${Math.floor(n.amount)} ${resourceLabel(n.kind)}`} />
        <Meter value={n.amount} max={n.max} tone={n.kind === 'supplies' ? 'teal' : 'wood'} />
        <div className="actions">
          <button className="kit kit-amber" onClick={interact} disabled={n.amount <= 0}>
            {t('hud.gather', undefined, 'Gather')}
          </button>
        </div>
      </>
    );
  }
  if (sel.kind === 'settler') {
    const s = world.settler(sel.id);
    if (!s) return null;
    const cast = s.role !== 'settler' ? CAST[s.role] : null;
    const settlerDisplayName = cast
      ? castName(s.role)
      : s.name === 'Nadia'
        ? t('cast.nadia.name', undefined, s.name)
        : s.name;
    const settlerRoleText = cast
      ? t(`cast.${s.role}.role`, undefined, cast.role)
      : t('cast.settler.role', undefined, 'Survivor');
    return (
      <>
        <div className="insp-title">
          <Badge speaker={s.role} />
          <div>
            <h3>{settlerDisplayName}</h3>
            <small>{settlerRoleText}</small>
          </div>
        </div>
        <Row
          k={t('hud.role', undefined, 'Role')}
          v={s.canWork ? t('hud.worker', undefined, 'Worker') : t('hud.residentNonWorker', undefined, 'Resident (non-worker)')}
        />
        <Row k={t('hud.doing', undefined, 'Doing')} v={translateSimText(s.status)} />
        <Row k={t('hud.mood', undefined, 'Mood')} v={`${Math.round(s.morale)}%`} />
        <Meter value={s.morale} max={100} tone={s.morale > 60 ? 'green' : s.morale > 35 ? 'amber' : 'rust'} />
        <Row
          k={t('hud.home', undefined, 'Home')}
          v={
            s.homeId
              ? buildingTypeLabel(world.building(s.homeId)?.type ?? 'shelter')
              : t('hud.noneYet', undefined, 'None yet')
          }
        />
        {s.hungry && (
          <p className="warn-line">
            {t('hud.hungryWarn', undefined, 'Hungry: moving and working at 55% speed! The camp needs Food.')}
          </p>
        )}
        {s.profession === 'scout' && (
          <div className="actions">
            <button
              className={`kit kit-amber ${world.flags.has('nadia_trip_done') ? '' : 'bt-pulse'}`}
              onClick={() => {
                useGame.setState({ ordersOpen: true, terminalMachineId: null, terminalBuildingId: null });
                play('click');
              }}
            >
              {t('hud.giveOrders', undefined, '🗣️ Give orders')}
            </button>
          </div>
        )}
        {s.canWork ? (
          <label className="field">
            <span>{t('hud.job', undefined, 'Job')}</span>
            <select
              value={s.job}
              onChange={(e) => {
                world.setSettlerJob(s.id, e.target.value as SettlerJob);
                useGame.getState().bump();
                play('click');
              }}
            >
              {(Object.keys(JOB_LABEL) as SettlerJob[]).map((j) => (
                <option key={j} value={j}>
                  {t(`hud.job.${j}`, undefined, JOB_LABEL[j])}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="insp-blurb">
            {t(
              'hud.residentBlurb',
              undefined,
              'Resident (non-worker). Eats Food and lives in Shelters — build more Shelters for a chance of new workers.',
            )}
          </p>
        )}
      </>
    );
  }
  if (sel.kind === 'machine') {
    const m = world.machine(sel.id);
    if (!m) return null;
    const prog = m.programId ? world.program(m.programId) : undefined;
    const stopping =
      world.hero.task.kind === 'interact' &&
      world.hero.task.target.kind === 'machine' &&
      world.hero.task.target.id === m.id &&
      world.hero.task.then === 'shutdown';
    return (
      <>
        <div className="insp-title">
          <span className="insp-icon">
            <Icon name="hauler" size={34} />
          </span>
          <div>
            <h3>{displayMachineName(m.name)}</h3>
            <small>
              <span className={`state-dot sd-${m.state}`} />{' '}
              {t('hud.haulerMeta', { cap: m.capacity }, 'Hauler · carries {cap}')}
            </small>
          </div>
        </div>
        <Row k={t('hud.program', undefined, 'Program')} v={prog ? prog.name : t('hud.none', undefined, 'None')} />
        <Row
          k={t('hud.cargo', undefined, 'Cargo')}
          v={
            m.cargo > 0 && m.cargoKind
              ? `${m.cargo} ${resourceLabel(m.cargoKind)}`
              : t('hud.empty', undefined, 'Empty')
          }
        />
        {m.stats.trips > 0 && (
          <Row
            k={t('hud.delivered', undefined, 'Delivered')}
            v={
              locale === 'en'
                ? `${m.stats.delivered} in ${m.stats.trips} trips`
                : tp('hud.deliveredVal', m.stats.trips, { delivered: m.stats.delivered, trips: m.stats.trips })
            }
          />
        )}
        {m.state === 'error' && m.runtime?.error && (
          <p className="warn-line">
            {t(
              'hud.stoppedOnLine',
              { line: m.runtime.error.line, msg: m.runtime.error.message },
              'Stopped on line {line}: {msg}',
            )}
          </p>
        )}
        <div className="actions">
          {m.state === 'malfunction' && (
            <button
              className={`kit ${stopping ? 'kit-amber' : 'kit-rust'}`}
              disabled={stopping}
              onClick={() => {
                if (world.paused) world.resume();
                world.heroShutDown(m.id);
                play('order');
                useGame.getState().bump();
              }}
            >
              {stopping
                ? t('hud.stoppingIt', undefined, 'Heading to stop it…')
                : t('hud.stopIt', undefined, 'Stop it')}
            </button>
          )}
          {m.state === 'broken' && (
            <button className="kit kit-amber" onClick={interact}>
              {m.repairKits > 0 ? (
                <>
                  {t('hud.repair', undefined, 'Repair')} · {m.repairKits} <Icon name="repairKits" size={18} />
                </>
              ) : (
                <>
                  {t('hud.repair', undefined, 'Repair')} · {m.repairCost} <Icon name="materials" size={18} />
                </>
              )}
            </button>
          )}
          {prog && m.state !== 'broken' && m.state !== 'malfunction' && (
            <button className="kit kit-teal" onClick={() => openCode(world, m.id)}>
              {prog.readOnly ? t('hud.readCode', undefined, 'Read code') : t('hud.programBtn', undefined, 'Program')}
            </button>
          )}
          {!prog && m.state !== 'broken' && m.state !== 'malfunction' && (
            <button className="kit kit-teal" onClick={() => openCode(world, m.id)}>
              {t('hud.programBtn', undefined, 'Program')}
            </button>
          )}
          {m.state === 'running' && (
            <button
              className="kit kit-cream"
              onClick={() => {
                world.stopMachine(m.id);
                useGame.getState().bump();
              }}
            >
              {t('hud.stop', undefined, 'Stop')}
            </button>
          )}
        </div>
      </>
    );
  }
  // Buildings have their own card (BuildingCard).
  return null;
}

function Meter({ value, max, tone }: { value: number; max: number; tone: string }) {
  return (
    <div className="meter" role="meter" aria-valuenow={Math.round(value)} aria-valuemax={max}>
      <i
        style={{
          width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%`,
          background: `var(--ui-${tone})`,
        }}
      />
    </div>
  );
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ───────────────────────────── Command bar ─────────────────────────────

export function CommandBar({ world }: { world: GameWorld }) {
  useLocale();
  useGame((s) => s.version);
  const panel = useGame((s) => s.panel);
  const profile = useGame((s) => s.profile);
  const coach = useCoachHighlight(world);
  const director = useGame((s) => s.director);
  const available = commandBarAvailability(world, director);
  const canBuild = available.build;
  const hasLibrary = available.library;
  const hasReport = available.report;
  const hasLogs = available.logs;
  const hasPrograms = available.programs;
  const items: Array<{
    id: Panel;
    label: string;
    key: string;
    show: boolean;
    icon: IconName;
    coach?: HighlightId;
    isNew?: boolean;
  }> = [
    { id: 'build', label: t('hud.cmd.shop', undefined, 'Shop'), key: 'B', show: canBuild, icon: 'shop', coach: 'build' },
    { id: 'programs', label: t('hud.cmd.machines', undefined, 'Machines'), key: 'P', show: hasPrograms, icon: 'programs', coach: 'code' },
    { id: 'library', label: t('hud.cmd.library', undefined, 'Library'), key: 'L', show: hasLibrary, icon: 'library', coach: 'library' },
    { id: 'report', label: t('hud.cmd.report', undefined, 'Report'), key: 'I', show: hasReport, icon: 'storage' },
  ];
  return (
    <>
      {world.rover.mounted && (
        <div
          className="rover-bar"
          role="region"
          aria-label={t('hud.roverControlsAria', undefined, 'Scout 4x4 Controls')}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="rover-bar-title">
            <Icon name="hauler" size={18} /> <b>{t('hud.scoutBuggy', undefined, 'Scout Buggy')}</b>
            <small>{t('hud.roverSub', undefined, 'WASD · Shift Boost')}</small>
          </span>
          <button
            type="button"
            className="rover-btn is-teal"
            onClick={(e) => {
              e.stopPropagation();
              world.roverScan();
              play('scan');
              useGame.getState().bump();
            }}
            title={t('hud.roverScanTitle', undefined, 'Pulse valley radar scanner (G)')}
          >
            {t('hud.scan', undefined, 'Scan')} <kbd>G</kbd>
          </button>
          <button
            type="button"
            className="rover-btn"
            onClick={(e) => {
              e.stopPropagation();
              world.cycleRoverHeadlights();
              play('click');
              useGame.getState().bump();
            }}
            title={t('hud.roverLightsTitle', undefined, 'Toggle headlights (N)')}
          >
            {t(
              'hud.lightsColon',
              { mode: t(`hud.headlights.${world.rover.headlights}`, undefined, world.rover.headlights.toUpperCase()) },
              'Lights: {mode}',
            )}{' '}
            <kbd>N</kbd>
          </button>
          <button
            type="button"
            className="rover-btn"
            onClick={(e) => {
              e.stopPropagation();
              play('horn');
            }}
            title={t('hud.roverHornTitle', undefined, 'Air Horn (X)')}
          >
            {t('hud.horn', undefined, 'Horn')} <kbd>X</kbd>
          </button>
          <button
            type="button"
            className="rover-btn is-amber"
            onClick={(e) => {
              e.stopPropagation();
              world.toggleRover();
              play('click');
              useGame.getState().bump();
            }}
            title={t('hud.roverExitTitle', undefined, 'Exit Scout Buggy (V)')}
          >
            {t('hud.exit', undefined, 'Exit')} <kbd>V</kbd>
          </button>
        </div>
      )}
      <nav className="commandbar" aria-label={t('hud.commandsAria', undefined, 'Commands')}>
        <button
          className="cmd"
          onClick={() => focusOn(world, { kind: 'hero', id: 'hero' })}
          title={t('hud.findYourselfTitle', undefined, 'Find yourself (F)')}
        >
          <span className="cmd-tile kit-sq kit-cream">
            <Icon name="hero" size={34} />
          </span>
          <span className="cmd-label" data-testid="hero-cmd-label">
            {castName('hero', profile)}
          </span>
          <kbd>F</kbd>
        </button>
        {items
          .filter((i) => i.show)
          .map((i) => {
            const coached = i.coach !== undefined && coach === i.coach;
            return (
              <button
                key={i.id}
                className={`cmd ${panel === i.id ? 'on' : ''} ${coached ? 'is-coached' : ''}`}
                onClick={() => {
                  if (i.id === 'programs' && coached) {
                    const m = world.machines.find((x) => x.name === 'Cart-1');
                    if (m) {
                      openCode(world, m.id);
                      return;
                    }
                  }
                  if (i.id === 'library') openLibrary();
                  else openPanel(i.id);
                }}
              >
                {coached && <span className="coach-arrow" aria-hidden />}
                <span className={`cmd-tile kit-sq ${panel === i.id ? 'kit-amber' : 'kit-cream'}`}>
                  <Icon name={i.icon} size={34} />
                </span>
                <span className="cmd-label">{i.label}</span>
                <kbd>{i.key}</kbd>
              </button>
            );
          })}
        {hasLogs && (
          <button
            className={`cmd ${useGame.getState().consoleOpen ? 'on' : ''}`}
            onClick={() => {
              useGame.setState((s) => ({ consoleOpen: !s.consoleOpen }));
              play('click');
            }}
            title={t('hud.logsTitle', undefined, 'Toggle Log Console (K)')}
          >
            <span className={`cmd-tile kit-sq ${useGame.getState().consoleOpen ? 'kit-amber' : 'kit-cream'}`}>
              <Icon name="text" size={32} />
            </span>
            <span className="cmd-label">
              {t('hud.cmd.logs', undefined, 'Logs')}
              {world.logs.length > 0 ? ` (${world.logs.length})` : ''}
            </span>
            <kbd>K</kbd>
          </button>
        )}
        {useGame.getState().demoMode && (
          <button
            className={`cmd ${useGame.getState().cyberOpen ? 'on' : ''}`}
            onClick={() => {
              useGame.setState((s) => ({ cyberOpen: !s.cyberOpen }));
              play('click');
            }}
            title={t('cyber.cmdTitle', undefined, 'Cyber Defense & Network Scanner')}
          >
            <span className={`cmd-tile kit-sq ${useGame.getState().cyberOpen ? 'kit-amber' : 'kit-cream'}`}>
              <Icon name="power" size={32} />
            </span>
            <span className="cmd-label">{t('cyber.cmdLabel', undefined, 'Shield')}</span>
          </button>
        )}
      </nav>
    </>
  );
}

// ───────────────────────────── Toasts, banner, speech, letterbox ─────────────────────────────

export function Toasts() {
  useLocale();
  const toasts = useGame((s) => s.toasts);
  const panel = useGame((s) => s.panel);
  const hasTerminal = useGame((s) => Boolean(s.terminalMachineId || s.terminalBuildingId || s.ordersOpen));
  const minigame = useGame((s) => s.minigame);
  const conceptCardOpen = useGame((s) => s.conceptCardOpen);
  const onboardingOpen = useGame((s) => s.onboardingOpen);
  const briefOpen = useGame((s) => s.briefOpen);
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  const focusMode = getHudFocusMode({
    panel,
    hasTerminal,
    minigame,
    conceptCardOpen,
    onboardingOpen,
  });
  // Never cover full-screen learning modals, minigames, onboarding, or chapter briefs.
  if (focusMode === 'modal' || briefOpen) return null;
  // Max 1 visible toast at a time, 3s duration.
  const live = toasts.filter((t) => now - t.at < 3000).slice(-1);
  const dockedBottom = focusMode === 'panel' || focusMode === 'terminal';
  return (
    <div className={`toasts ${dockedBottom ? 'is-bottom' : ''}`} role="log" aria-live="polite">
      {live.map((item) => (
        <div key={item.id} className={`toast toast-${item.tone}`}>
          {item.render ? item.render() : translateMessage(item.text, item.key, item.vars)}
        </div>
      ))}
    </div>
  );
}

export function UnlockBanner() {
  return null;
}

/**
 * Speaks the chapter's opening line (HUB, Mara, Teo or the hero voice clips). The text card
 * (SpeechCard) is no longer shown, since objectives and settler tickets carry the text, so this
 * keeps the voice on its own.
 */
export function StoryVoice({ world }: { world: GameWorld }) {
  const uiLocale = useLocale();
  useGame((s) => s.version);
  const briefOpen = useGame((s) => s.briefOpen);
  const onboardingOpen = useGame((s) => s.onboardingOpen);
  const cinematic = useGame((s) => s.cinematic);
  const director = useGame((s) => s.director);
  const volume = useGame((s) => s.settings.volume);
  const enabled = useGame((s) => s.settings.hubVoice);
  const line = world.dialogue[0];
  const visible = Boolean(line && !briefOpen && !onboardingOpen && !cinematic && director?.s.phase !== 'offer');

  const playedRef = useRef(new WeakSet<DialogueLine>());

  useEffect(() => {
    if (!visible || !line) return;
    if (playedRef.current.has(line)) return;
    const id = voiceIdForText(line.text);
    if (!id) return;
    playedRef.current.add(line);
    const { settings, profile } = useGame.getState();
    const voice = getHubVoice();
    const token = voice.speak([id], {
      lang: uiLocale === 'ar-EG' ? 'ar' : 'en',
      ageBand: profile?.age_band ?? null,
      volume: settings.volume,
      enabled: settings.hubVoice,
    });
    return () => voice.stop(token);
  }, [visible, line, uiLocale]);

  useEffect(() => {
    if (!enabled) getHubVoice().stop();
    else getHubVoice().setVolume(volume);
  }, [volume, enabled]);

  return null;
}

/** Speech: shown once at chapter start, closed only via its explicit button. */
export function SpeechCard({ world }: { world: GameWorld }) {
  useLocale();
  useGame((s) => s.version);
  const briefOpen = useGame((s) => s.briefOpen);
  const onboardingOpen = useGame((s) => s.onboardingOpen);
  const terminal = useGame((s) => Boolean(s.terminalMachineId || s.terminalBuildingId || s.ordersOpen));
  const selection = useGame((s) => s.selection);
  const panel = useGame((s) => s.panel);
  const director = useGame((s) => s.director);
  const profile = useGame((s) => s.profile);
  const line = world.dialogue[0];
  const visible = Boolean(line && !briefOpen && !onboardingOpen && director?.s.phase !== 'offer');
  const spokenLine = visible && line ? line.text : null;
  useHubSpeech([spokenLine && voiceIdForText(spokenLine)], spokenLine);
  if (!line || briefOpen || onboardingOpen || terminal || selection || panel || director?.s.phase === 'offer')
    return null;
  const c = CAST[line.speaker];
  const speakerLabel = castName(line.speaker, profile);
  return (
    <div
      className="speech card"
      role="region"
      aria-label={t('hud.speakerSays', { speaker: speakerLabel }, '{speaker} says')}
    >
      <Badge speaker={line.speaker} />
      <span className="speech-body">
        <b style={{ color: `var(--ui-${c.color === 'cyan' ? 'blue' : c.color})` }}>{speakerLabel}</b>
        <span>{interpolateHero(translateMessage(line.text, line.key, line.vars), profile)}</span>
      </span>
      <button
        type="button"
        className="kit kit-cream speech-close"
        aria-label={t('hud.closeDialogueAria', undefined, 'Close dialogue')}
        onClick={() => {
          world.skipLine();
          useGame.getState().bump();
          play('click');
        }}
      >
        {t('learned.gotIt', undefined, 'Got it')}
      </button>
    </div>
  );
}

export function Letterbox() {
  const cinematic = useGame((s) => s.cinematic);
  return <div className={`letterbox ${cinematic ? 'on' : ''}`} aria-hidden />;
}
