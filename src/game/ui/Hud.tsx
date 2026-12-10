import { useEffect, useState } from 'react';
import { castName, interpolateHero } from '../assistant/profile';
import { play } from '../audio/sfx';
import { CAST } from '../content/cast';
import type { DirectorView, HighlightId, ObjectiveAction } from '../content/missions';
import { BALANCE, BUILDING_DEFS, PROFESSION_META, RESOURCE_LABEL, RESOURCES } from '../sim/defs';
import type { DialogueLine, EntityRef, Profession, SettlerJob } from '../sim/types';
import { GameWorld } from '../sim/world';
import { useGame, type Panel } from '../store';
import { useCoachHighlight } from './coach';
import { focusOn, openCode, openLibrary, openPanel, showObjectiveOnMap, togglePause } from './actions';
import { BUILDING_ICON, PROFESSION_ICON, RESOURCE_ICON } from './iconMaps';
import { Icon, type IconName } from './Icons';
import { doneFlag, LEARNED, seenFlag } from './lessons';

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
  const skipTo = useGame((s) => s.skipTo);
  const director = useGame((s) => s.director);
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
        title="Stop fast-forward"
      >
        ⏩ {skipTo === 'night' ? '🌙' : '☀️'} <small>Stop</small>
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
      title={night ? 'Skip to morning (the camp keeps working)' : 'Skip to night (the camp keeps working)'}
      aria-label={night ? 'Skip to morning' : 'Skip to night'}
    >
      ⏭ {night ? '☀️' : '🌙'}
    </button>
  );
}

/** Crew by fixed job with custom REBOOT role icons; a needed job with 0 crew turns red. Opens People panel. */
function CrewChips({ world }: { world: GameWorld }) {
  const jobs: Profession[] = ['worker', 'engineer', 'farmer', 'scout', 'mechanic'];
  const working = world.settlers.filter((s) => s.canWork);
  if (working.length === 0) {
    return (
      <Stat
        icon="people"
        value={world.settlers.length}
        label="Crew"
        title={`${world.settlers.length} settlers`}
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
      title="Camp crew by role — click to open Camp Report (I)"
      aria-label="Camp crew by role"
    >
      {visible.map(({ p, n }) => (
        <span
          key={p}
          className={`crew-item ${n === 0 ? 'is-miss' : ''}`}
          title={`${PROFESSION_META[p].label}: ${n} in camp — ${PROFESSION_META[p].roleDesc}`}
        >
          <Icon name={PROFESSION_ICON[p]} size={20} />
          <b>{n}</b>
        </span>
      ))}
    </button>
  );
}

export function TopBar({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const speed = useGame((s) => s.speed);
  const [infoOpen, setInfoOpen] = useState(false);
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
  return (
    <header className="topbar" role="status">
      <div className="tb-group">
        {RESOURCES.map((k) => (
          <Stat
            key={k}
            icon={RESOURCE_ICON[k]}
            value={world.totalStock(k)}
            label={RESOURCE_LABEL[k]}
            title={
              k === 'repairKits'
                ? 'Repair Kits (crafted in Workshop from Materials)'
                : `${RESOURCE_LABEL[k]} in storage`
            }
            tone={k === 'supplies' && (hungryCount > 0 || (days !== null && days < 0.6)) ? 'warn' : undefined}
            sub={
              k === 'supplies' && hungryCount > 0 ? (
                <>Hungry!</>
              ) : k === 'supplies' && days !== null ? (
                <>
                  {farming && <span className="up">▲</span>}
                  {days >= 10 ? 'Plenty' : `${days.toFixed(1)}d`}
                </>
              ) : undefined
            }
          />
        ))}
        {cap > 0 && (
          <Stat
            icon="storage"
            value={`${used}/${cap}`}
            label="Store"
            title="Storage used / capacity"
            tone={used >= cap ? 'warn' : undefined}
          />
        )}
      </div>
      <div className="tb-group">
        <div className={`stat stat-power ${short ? 'is-warn' : ''}`} title="Power used / made">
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
            return (
              <div
                className={`stat stat-power ${pct < 20 ? 'is-warn' : ''}`}
                title={`Battery Bank: ${Math.round(power.batteryStored)}/${Math.round(power.batteryCap)} kWh (${pct}%)${
                  power.batteryFlowKw > 0.5
                    ? ` · Charging +${Math.round(power.batteryFlowKw)} kW`
                    : power.batteryFlowKw < -0.5
                      ? ` · Discharging ${Math.round(power.batteryFlowKw)} kW`
                      : ' · Standby'
                }`}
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
          title={`Water used / capacity (${Math.round(water.pressure * 100)}% pressure)`}
        >
          <span className="stat-icon">
            <Icon name="water" size={26} />
          </span>
          <span className="stat-body">
            <b>
              {Math.round(water.demand)}/{Math.round(water.produced)} L
            </b>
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
          title={`Mood: ${morale ?? '—'}% · Tier: ${TIER_LABEL[world.tier]} · Beds: ${housing}`}
          aria-expanded={infoOpen}
          aria-label="Camp details"
        >
          <Icon name="tier" size={18} />
        </button>
        {infoOpen && (
          <div className="tb-popover card" role="region" aria-label="Camp details">
            <div>
              <b>Tier:</b> {TIER_LABEL[world.tier]}
            </div>
            <div>
              <b>Workers / Beds:</b> {workerCount} / {housing}
            </div>
            {morale !== null && (
              <div>
                <b>Mood:</b> {morale}%
              </div>
            )}
          </div>
        )}
      </div>
      <div className="tb-group">
        <div className="clock" title="In-game day and time">
          <Icon name="clock" size={24} />
          <span>
            <b>Day {world.day}</b>
            <small>
              {String(hh).padStart(2, '0')}:{String(mm).padStart(2, '0')}
            </small>
          </span>
        </div>
        <div className="speed" role="group" aria-label="Game speed">
          <button
            className={`kit-sq ${world.paused ? 'kit-amber' : 'kit-steel'}`}
            onClick={() => togglePause(world)}
            title="Pause (Space)"
            aria-label="Pause"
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
              title={`Speed ${s}× (${s})`}
              aria-label={`Speed ${s}`}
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
          title="Menu (Esc)"
          aria-label="Menu"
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

export function MissionTracker({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const director = useGame((s) => s.director);
  const coach = useCoachHighlight(world);
  const [collapsed, setCollapsed] = useState(false);
  if (!director) return null;
  const v = director.view(world);
  const total = v.objectives.length;
  const doneCount = v.objectives.filter((o) => o.done).length;
  const stepNum = total > 0 ? Math.min(doneCount + 1, total) : 0;

  return (
    <section
      className={`goal card ${collapsed ? 'is-collapsed' : ''} ${coach === 'goal' ? 'is-coached' : ''}`}
      aria-label="Goals"
    >
      {v.offer ? (
        <div className="goal-offer-box">
          <div className="goal-ribbon goal-ribbon-offer">
            <div>
              <small>Next Chapter Ready</small>
              <b>
                Chapter {v.offer.number}: {v.offer.title}
              </b>
            </div>
          </div>
          <button
            type="button"
            className="kit kit-amber kit-wide goal-offer-cta"
            onClick={() => {
              useGame.setState({
                offerDeferred: false,
                briefOpen: true,
                panel: null,
                terminalMachineId: null,
                terminalBuildingId: null,
                ordersOpen: false,
              });
              play('click');
            }}
          >
            Start Chapter {v.offer.number} →
          </button>
        </div>
      ) : v.mission ? (
        <>
          <div className="goal-header-row">
            <button
              className="goal-ribbon"
              onClick={() => setCollapsed((c) => !c)}
              aria-expanded={!collapsed}
            >
              <small>
                {v.mission.act}
                {total > 0 ? ` · Step ${stepNum} of ${total}` : ''}
              </small>
              <b>{v.mission.title}</b>
              <span className="goal-fold" aria-hidden>
                {collapsed ? '▾' : '▴'}
              </span>
            </button>
            <button
              type="button"
              className="kit-sq kit-cream goal-brief-btn"
              onClick={() => {
                useGame.setState({
                  briefOpen: true,
                  panel: null,
                  terminalMachineId: null,
                  terminalBuildingId: null,
                });
                play('click');
              }}
              title="Open Chapter Brief"
              aria-label="Open Chapter Brief"
            >
              <Icon name="library" size={16} />
            </button>
          </div>
          {!collapsed && <GoalList world={world} v={v} />}
        </>
      ) : (
        <div className="goal-ribbon goal-ribbon-free">
          <small>Home Valley</small>
          <b>{v.freePlay ? 'Grow the settlement' : 'Catch your breath'}</b>
        </div>
      )}
      {!collapsed && v.requests.some((r) => !r.done) && (
        <div className="requests">
          <small className="label">Requests</small>
          {v.requests
            .filter((r) => !r.done)
            .map((r) => (
              <div key={r.id} className="request" title={r.text}>
                <Badge speaker={r.giver} small />
                <div>
                  <b>{r.title}</b>
                  <p>{r.text}</p>
                  <em>
                    <Icon name="star" size={14} /> {r.reward}
                  </em>
                </div>
              </div>
            ))}
        </div>
      )}
    </section>
  );
}

export function ChapterCompleteCard({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const notice = useGame((s) => s.chapterComplete);
  const director = useGame((s) => s.director);
  const cinematic = useGame((s) => s.cinematic);
  const minigame = useGame((s) => s.minigame);
  const hasPendingLearned = Object.keys(LEARNED).some(
    (k) => world.flags.has(doneFlag(k)) && !world.flags.has(seenFlag(k)),
  );
  if (!notice || cinematic || minigame || hasPendingLearned) return null;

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

  return (
    <div className="chapter-scrim">
      <section className="chapter-complete-card card" role="dialog" aria-label={`${notice.act} Complete`}>
        <div className="cc-header">
          <span className="cc-check" aria-hidden>
            <Icon name="check" size={22} />
          </span>
          <div className="cc-title">
            <small>{notice.act} · Complete</small>
            <h3>{notice.title}</h3>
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
                    <p>{interpolateHero(line.text, profile)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="cc-learn">
          <span className="brief-label">What You Mastered</span>
          <p>{notice.learn}</p>
        </div>

        {notice.objectives.length > 0 && (
          <ul className="cc-list">
            {notice.objectives.map((text, i) => (
              <li key={i}>
                <Icon name="check" size={14} />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="cc-next-preview">
          {notice.next ? (
            <>
              <small>Up Next</small>
              <b>
                Chapter {notice.next.number}: {notice.next.title}
              </b>
            </>
          ) : (
            <>
              <small>Campaign Complete</small>
              <b>Free Play unlocked — the valley is yours!</b>
            </>
          )}
        </div>

        <div className="cc-actions">
          <button type="button" className="kit kit-cream" onClick={stayInValley}>
            Stay in Valley
          </button>
          <button type="button" className="kit kit-amber" onClick={goNext}>
            {notice.next ? `Next: Chapter ${notice.next.number} →` : 'Continue to Free Play →'}
          </button>
        </div>
      </section>
    </div>
  );
}

export function ChapterBriefCard({ world }: { world: GameWorld }) {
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
          act: v.offer.act,
          title: v.offer.title,
          giver: v.offer.giver,
          brief: v.offer.brief,
          isOffer: true,
        }
      : briefOpen && v.mission
        ? {
            act: v.mission.act,
            title: v.mission.title,
            giver: 'hub' as const,
            brief: v.mission.brief,
            isOffer: false,
          }
        : null;

  if (!data) return null;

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
      <section className="brief-card card" role="dialog" aria-label={`${data.act} Brief`}>
        <div className="brief-head">
          <Badge speaker={data.giver} />
          <div>
            <small>{data.act} · Brief</small>
            <h3>{data.title}</h3>
          </div>
        </div>
        <div className="brief-rows">
          <div className="brief-row">
            <span className="brief-label">The Problem</span>
            <p>{data.brief.problem}</p>
          </div>
          <div className="brief-row">
            <span className="brief-label">Chapter Goal</span>
            <p>{data.brief.goal}</p>
          </div>
          <div className="brief-row">
            <span className="brief-label">What You’ll Learn</span>
            <p>{data.brief.learn}</p>
          </div>
        </div>
        <button type="button" className="kit kit-amber kit-wide" onClick={onClose}>
          {data.isOffer ? 'Start Chapter' : 'Got it'}
        </button>
      </section>
    </div>
  );
}

function GoalList({ world, v }: { world: GameWorld; v: DirectorView }) {
  const director = useGame((s) => s.director)!;
  const mapHint = useGame((s) => s.mapHint);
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
              <span className="goal-step-icon" aria-hidden>
                {o.done ? (
                  <Icon name="check" size={16} />
                ) : (
                  <Icon name={actionIcon(o.action)} size={o.current ? 24 : 18} />
                )}
              </span>
              <div className="goal-text">
                <p>{o.text}</p>
                {o.current && o.howTo && <p className="goal-howto">{o.howTo}</p>}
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
              {o.current && o.target && (
                <button
                  type="button"
                  className="kit kit-amber goal-go"
                  onClick={() => showObjectiveOnMap(world, o.target, o.howTo)}
                >
                  Show on Map
                </button>
              )}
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
            {v.hints.map((h, i) => (
              <p key={i}>{h}</p>
            ))}
          </div>
        </div>
      )}
      <div className="goal-tools">
        {v.target && (
          <button
            className="kit-sq kit-cream"
            onClick={() =>
              showObjectiveOnMap(world, v.target, v.objectives.find((x) => x.current)?.howTo ?? '')
            }
            title="Show on Map"
            aria-label="Show on Map"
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
            title="Hint (H)"
            aria-label="Hint"
          >
            <Icon name="hint" size={20} />
          </button>
        )}
      </div>
    </>
  );
}

export function Badge({ speaker, small }: { speaker: DialogueLine['speaker']; small?: boolean }) {
  const profile = useGame((s) => s.profile);
  const c = CAST[speaker];
  const label = castName(speaker, profile);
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
  useGame((s) => s.version);
  const sel = useGame((s) => s.selection);
  if (!sel || sel.kind === 'building') return null;
  return (
    <section className="inspector card" aria-label="Selection">
      <button
        className="card-close"
        onClick={() => useGame.setState({ selection: null })}
        aria-label="Close"
        title="Close"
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
  const profile = useGame((s) => s.profile);
  const interact = () => {
    world.heroInteract(sel);
    play('order');
  };
  if (sel.kind === 'hero') {
    const h = world.hero;
    return (
      <>
        <Title icon="hero" title={castName('hero', profile)} sub={CAST.hero.role} />
        <Row k="Doing" v={h.status} />
        <Row
          k="Carrying"
          v={h.carrying ? `${h.carrying.amount} ${RESOURCE_LABEL[h.carrying.kind]}` : 'Nothing'}
        />
        <p className="tip">Right-click the ground to walk, or press V to drive the Scout SUV.</p>
      </>
    );
  }
  if (sel.kind === 'rover') {
    const r = world.rover;
    return (
      <>
        <Title icon="hauler" title="Scout SUV" sub="Personal 4×4 · Fast exploration & scanner" />
        <Row k="Status" v={r.mounted ? 'Driving (WASD / Right-Click)' : 'Parked'} />
        <Row k="Top Speed" v={`${BALANCE.roverSpeed.toFixed(1)} m/s (2.4× walk)`} />
        <Row k="Trunk" v={`${world.hero.carrying?.amount ?? 0} / ${BALANCE.roverCapacity}`} />
        <Row k="Headlights" v={r.headlights.toUpperCase()} />
        <div className="insp-actions">
          <button
            className={`kit ${r.mounted ? 'kit-amber' : 'kit-teal'}`}
            onClick={() => {
              const res = world.toggleRover();
              play(res === 'mounted' ? 'select' : 'click');
              if (res === 'mounted') focusOn(world, { kind: 'rover', id: 'rover' });
              useGame.getState().bump();
            }}
          >
            {r.mounted ? 'Exit SUV (V)' : 'Drive SUV (V)'}
          </button>
          <button
            className="kit kit-cream kit-sm"
            onClick={() => {
              world.roverScan();
              play('scan');
              useGame.getState().bump();
            }}
          >
            Scan (G)
          </button>
          <button
            className="kit kit-cream kit-sm"
            onClick={() => {
              world.cycleRoverHeadlights();
              play('click');
              useGame.getState().bump();
            }}
          >
            Lights ({r.headlights})
          </button>
          <button className="kit kit-cream kit-sm" onClick={() => play('horn')}>
            Horn
          </button>
        </div>
      </>
    );
  }
  if (sel.kind === 'node') {
    const n = world.node(sel.id);
    if (!n) return null;
    return (
      <>
        <Title icon={RESOURCE_ICON[n.kind]} title={capitalize(n.name)} sub={`Code name: “${n.name}”`} />
        <Row k="Holds" v={`${Math.floor(n.amount)} ${RESOURCE_LABEL[n.kind]}`} />
        <Meter value={n.amount} max={n.max} tone={n.kind === 'supplies' ? 'teal' : 'wood'} />
        <div className="actions">
          <button className="kit kit-amber" onClick={interact} disabled={n.amount <= 0}>
            Gather
          </button>
        </div>
      </>
    );
  }
  if (sel.kind === 'settler') {
    const s = world.settler(sel.id);
    if (!s) return null;
    const cast = s.role !== 'settler' ? CAST[s.role] : null;
    return (
      <>
        <div className="insp-title">
          <Badge speaker={s.role} />
          <div>
            <h3>{s.name}</h3>
            <small>{cast?.role ?? 'Survivor'}</small>
          </div>
        </div>
        <Row k="Role" v={s.canWork ? 'Worker' : 'Resident (non-worker)'} />
        <Row k="Doing" v={s.status} />
        <Row k="Mood" v={`${Math.round(s.morale)}%`} />
        <Meter value={s.morale} max={100} tone={s.morale > 60 ? 'green' : s.morale > 35 ? 'amber' : 'rust'} />
        <Row
          k="Home"
          v={s.homeId ? BUILDING_DEFS[world.building(s.homeId)?.type ?? 'shelter'].label : 'None yet'}
        />
        {s.hungry && (
          <p className="warn-line">Hungry: moving and working at 55% speed! The camp needs Food.</p>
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
              🗣️ Give orders
            </button>
          </div>
        )}
        {s.canWork ? (
          <label className="field">
            <span>Job</span>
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
                  {JOB_LABEL[j]}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="insp-blurb">
            Resident (non-worker). Eats Food and lives in Shelters — build more Shelters for a chance of new
            workers.
          </p>
        )}
      </>
    );
  }
  if (sel.kind === 'machine') {
    const m = world.machine(sel.id);
    if (!m) return null;
    const prog = m.programId ? world.program(m.programId) : undefined;
    return (
      <>
        <div className="insp-title">
          <span className="insp-icon">
            <Icon name="hauler" size={34} />
          </span>
          <div>
            <h3>{m.name}</h3>
            <small>
              <span className={`state-dot sd-${m.state}`} /> Hauler · carries {m.capacity}
            </small>
          </div>
        </div>
        <Row k="Program" v={prog ? prog.name : 'None'} />
        <Row
          k="Cargo"
          v={m.cargo > 0 && m.cargoKind ? `${m.cargo} ${RESOURCE_LABEL[m.cargoKind]}` : 'Empty'}
        />
        {m.stats.trips > 0 && <Row k="Delivered" v={`${m.stats.delivered} in ${m.stats.trips} trips`} />}
        {m.state === 'error' && m.runtime?.error && (
          <p className="warn-line">
            Stopped on line {m.runtime.error.line}: {m.runtime.error.message}
          </p>
        )}
        <div className="actions">
          {m.state === 'malfunction' && (
            <button
              className="kit kit-rust"
              onClick={() => {
                world.heroShutDown(m.id);
                play('order');
                useGame.getState().bump();
              }}
            >
              Stop it
            </button>
          )}
          {m.state === 'broken' && (
            <button className="kit kit-amber" onClick={interact}>
              {m.repairKits > 0 ? (
                <>
                  Repair · {m.repairKits} <Icon name="repairKits" size={18} />
                </>
              ) : (
                <>
                  Repair · {m.repairCost} <Icon name="materials" size={18} />
                </>
              )}
            </button>
          )}
          {prog && m.state !== 'broken' && m.state !== 'malfunction' && (
            <button className="kit kit-teal" onClick={() => openCode(world, m.id)}>
              {prog.readOnly ? 'Read code' : 'Program'}
            </button>
          )}
          {!prog && m.state !== 'broken' && m.state !== 'malfunction' && (
            <button className="kit kit-teal" onClick={() => openCode(world, m.id)}>
              Program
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
              Stop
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
  useGame((s) => s.version);
  const panel = useGame((s) => s.panel);
  const profile = useGame((s) => s.profile);
  const coach = useCoachHighlight(world);
  const freePlay = useGame((s) => s.director?.s.phase === 'free');
  const canBuild =
    freePlay ||
    (Object.keys(BUILDING_DEFS) as Array<keyof typeof BUILDING_DEFS>).some((t) => {
      const d = BUILDING_DEFS[t];
      return d.buildable && (!d.requires || world.flags.has(d.requires) || world.library.has(d.requires));
    });
  const hasLibrary = world.library.size > 0 || world.flags.has('library_open');
  const director = useGame((s) => s.director);
  const missionIdx = director?.s.missionIndex ?? 0;
  const hasReport = freePlay || missionIdx >= 4 || world.flags.has('bp-water');
  const hasLogs = freePlay || missionIdx >= 6 || world.flags.has('logs_unlocked');
  const hasPrograms = world.programs.some((p) => !p.readOnly);
  const items: Array<{
    id: Panel;
    label: string;
    key: string;
    show: boolean;
    icon: IconName;
    coach?: HighlightId;
    isNew?: boolean;
  }> = [
    { id: 'build', label: 'Shop', key: 'B', show: canBuild, icon: 'shop', coach: 'build' },
    { id: 'programs', label: 'Machines', key: 'P', show: hasPrograms, icon: 'programs', coach: 'code' },
    { id: 'library', label: 'Library', key: 'L', show: hasLibrary, icon: 'library', coach: 'library' },
    { id: 'report', label: 'Report', key: 'I', show: hasReport, icon: 'storage' },
  ];
  return (
    <>
      {world.rover.mounted && !panel && (
        <div
          className="rover-bar"
          role="region"
          aria-label="Scout 4x4 Controls"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="rover-bar-title">
            <Icon name="hauler" size={18} /> <b>Scout Buggy</b>
            <small>WASD · Shift Boost</small>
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
            title="Pulse valley radar scanner (G)"
          >
            Scan <kbd>G</kbd>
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
            title="Toggle headlights (N)"
          >
            Lights: {world.rover.headlights.toUpperCase()} <kbd>N</kbd>
          </button>
          <button
            type="button"
            className="rover-btn"
            onClick={(e) => {
              e.stopPropagation();
              play('horn');
            }}
            title="Air Horn (X)"
          >
            Horn <kbd>X</kbd>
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
            title="Exit Scout Buggy (V)"
          >
            Exit <kbd>V</kbd>
          </button>
        </div>
      )}
      <nav className="commandbar" aria-label="Commands">
        <button
          className="cmd"
          onClick={() => focusOn(world, { kind: 'hero', id: 'hero' })}
          title="Find yourself (F)"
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
            title="Toggle Log Console (K)"
          >
            <span className={`cmd-tile kit-sq ${useGame.getState().consoleOpen ? 'kit-amber' : 'kit-cream'}`}>
              <Icon name="text" size={32} />
            </span>
            <span className="cmd-label">Logs{world.logs.length > 0 ? ` (${world.logs.length})` : ''}</span>
            <kbd>K</kbd>
          </button>
        )}
      </nav>
    </>
  );
}

// ───────────────────────────── Toasts, banner, speech, letterbox ─────────────────────────────

export function Toasts() {
  const toasts = useGame((s) => s.toasts);
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), 500);
    return () => window.clearInterval(id);
  }, []);
  const live = toasts.filter((t) => now - t.at < 5000);
  return (
    <div className="toasts" role="log" aria-live="polite">
      {live.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}

export function UnlockBanner() {
  return null;
}

/** Speech: shown once at chapter start, closed only via its explicit button. */
export function SpeechCard({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const briefOpen = useGame((s) => s.briefOpen);
  const onboardingOpen = useGame((s) => s.onboardingOpen);
  const director = useGame((s) => s.director);
  const profile = useGame((s) => s.profile);
  const line = world.dialogue[0];
  if (!line || briefOpen || onboardingOpen || director?.s.phase === 'offer') return null;
  const c = CAST[line.speaker];
  const speakerLabel = castName(line.speaker, profile);
  return (
    <div className="speech card" role="region" aria-label={`${speakerLabel} says`}>
      <Badge speaker={line.speaker} />
      <span className="speech-body">
        <b style={{ color: `var(--ui-${c.color === 'cyan' ? 'blue' : c.color})` }}>{speakerLabel}</b>
        <span>{interpolateHero(line.text, profile)}</span>
      </span>
      <button
        type="button"
        className="kit kit-cream speech-close"
        aria-label="Close dialogue"
        onClick={() => {
          world.skipLine();
          useGame.getState().bump();
          play('click');
        }}
      >
        Got it
      </button>
    </div>
  );
}

export function Letterbox() {
  const cinematic = useGame((s) => s.cinematic);
  return <div className={`letterbox ${cinematic ? 'on' : ''}`} aria-hidden />;
}
