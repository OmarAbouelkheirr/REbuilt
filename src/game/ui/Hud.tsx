import { useEffect, useState } from 'react';
import { play } from '../audio/sfx';
import { CAST } from '../content/cast';
import { libraryEntry } from '../content/library';
import type { DirectorView, HighlightId, ObjectiveAction } from '../content/missions';
import { BALANCE, BUILDING_DEFS, RESOURCE_LABEL, RESOURCES } from '../sim/defs';
import type { DialogueLine, EntityRef, SettlerJob } from '../sim/types';
import { GameWorld } from '../sim/world';
import { useGame, type Panel } from '../store';
import { useCoachHighlight } from './coach';
import { focusOn, openCode, openLibrary, openPanel, runObjectiveAction, togglePause } from './actions';
import { BUILDING_ICON, RESOURCE_ICON } from './iconMaps';
import { Icon, type IconName } from './Icons';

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

export function TopBar({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const speed = useGame((s) => s.speed);
  const used = world.storageUsed();
  const cap = world.storageCapacity();
  const power = world.power;
  const short = power.demand > power.produced;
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
                <>Hungry! 55% speed</>
              ) : k === 'supplies' && days !== null ? (
                <>
                  {farming && <span className="up">▲</span>}
                  {days >= 10 ? 'Food: plenty' : `Food: ${days.toFixed(1)} days`}
                </>
              ) : undefined
            }
          />
        ))}
        {world.hero.carrying && (
          <Stat
            icon={RESOURCE_ICON[world.hero.carrying.kind]}
            value={world.hero.carrying.amount}
            label="In hands"
            title={`You are carrying ${world.hero.carrying.amount} ${RESOURCE_LABEL[world.hero.carrying.kind]} — deliver to a building`}
            tone="good"
          />
        )}
        {cap > 0 && (
          <Stat
            icon="storage"
            value={`${used}/${cap}`}
            label="Storage"
            title="Storage used / space"
            tone={used >= cap ? 'warn' : undefined}
          />
        )}
      </div>
      <div className="tb-group">
        <div className={`stat stat-power ${short ? 'is-warn' : ''}`} title="Power used / made">
          <span className="stat-icon">
            <Icon name="power" size={30} />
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
        <Stat
          icon="people"
          value={world.settlers.length}
          label={`${workerCount} workers · ${housing} beds`}
          title={`${world.settlers.length} settlers (${workerCount} workers, ${world.settlers.length - workerCount} residents) · ${housing} beds`}
        />
        {morale !== null && (
          <Stat
            icon="mood"
            value={`${morale}%`}
            label="Mood"
            title="Average mood"
            tone={morale < 40 ? 'warn' : undefined}
          />
        )}
        <Stat icon="tier" value={TIER_LABEL[world.tier]} label="Tier" title="Settlement tier" />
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

/** A Build goal whose site is already placed only needs a look. */
function actionLabel(world: GameWorld, a: ObjectiveAction): string {
  if (a.kind === 'gather-deliver') return world.hero.carrying ? 'Deliver' : 'Gather';
  if (a.kind === 'build' && world.buildings.some((b) => b.type === a.building && b.state === 'construction'))
    return 'Show';
  return a.label;
}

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
      return 'repairKits';
    case 'open-code':
      return 'programs';
    case 'library':
      return 'library';
  }
}

export function MissionTracker({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const director = useGame((s) => s.director);
  const [collapsed, setCollapsed] = useState(false);
  if (!director) return null;
  const v = director.view(world);
  return (
    <section className={`goal card ${collapsed ? 'is-collapsed' : ''}`} aria-label="Goals">
      {v.offer ? (
        <Offer world={world} v={v} />
      ) : v.mission ? (
        <>
          <button className="goal-ribbon" onClick={() => setCollapsed((c) => !c)} aria-expanded={!collapsed}>
            <small>{v.mission.act}</small>
            <b>{v.mission.title}</b>
            <span className="goal-fold" aria-hidden>
              {collapsed ? '▾' : '▴'}
            </span>
          </button>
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

function Offer({ world, v }: { world: GameWorld; v: DirectorView }) {
  const director = useGame((s) => s.director)!;
  const offer = v.offer!;
  return (
    <div className="offer">
      <div className="goal-ribbon goal-ribbon-offer">
        <small>New chapter · from {CAST[offer.giver].name}</small>
        <b>{offer.title}</b>
      </div>
      <div className="offer-body">
        <Badge speaker={offer.giver} />
        <p>{offer.pitch}</p>
      </div>
      <button
        className="kit kit-amber kit-wide"
        onClick={() => {
          director.accept(world);
          play('objective');
          useGame.getState().bump();
        }}
      >
        Let’s go
      </button>
    </div>
  );
}

function GoalList({ world, v }: { world: GameWorld; v: DirectorView }) {
  const director = useGame((s) => s.director)!;
  const open = v.objectives.filter((o) => !o.done);
  const done = v.objectives.filter((o) => o.done);
  return (
    <>
      <ul className="goal-open">
        {open.map((o, i) => (
          <li key={o.id} className={i === 0 ? 'is-first' : ''}>
            <span className="goal-icon">
              <Icon name={actionIcon(o.action)} size={i === 0 ? 34 : 26} />
            </span>
            <div className="goal-text">
              <p>{o.text}</p>
              {o.progress && (
                <span className="bar">
                  <i
                    style={{ width: `${Math.min(100, (o.progress[0] / Math.max(1, o.progress[1])) * 100)}%` }}
                  />
                  <em>{o.progress[1] === 100 ? `${o.progress[0]}%` : `${o.progress[0]}/${o.progress[1]}`}</em>
                </span>
              )}
            </div>
            {o.action && (
              <button
                className={`kit ${i === 0 ? 'kit-amber' : 'kit-cream'} goal-go`}
                onClick={() => runObjectiveAction(world, o.action!)}
              >
                {actionLabel(world, o.action)}
              </button>
            )}
          </li>
        ))}
      </ul>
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
            onClick={() => focusOn(world, v.target)}
            title="Show me where"
            aria-label="Show me where"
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
        {done.length > 0 && (
          <ul className="goal-done" aria-label="Done">
            {done.map((o) => (
              <li key={o.id} title={o.text}>
                <Icon name="check" size={14} />
                {o.text}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export function Badge({ speaker, small }: { speaker: DialogueLine['speaker']; small?: boolean }) {
  const c = CAST[speaker];
  const initials = speaker === 'hub' ? 'HUB' : c.name.slice(0, 1);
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
  if (!sel) return null;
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
  const interact = () => {
    world.heroInteract(sel);
    play('order');
  };
  if (sel.kind === 'hero') {
    const h = world.hero;
    return (
      <>
        <Title icon="hero" title="You" sub={CAST.hero.role} />
        <Row k="Doing" v={h.status} />
        <Row
          k="Carrying"
          v={h.carrying ? `${h.carrying.amount} ${RESOURCE_LABEL[h.carrying.kind]}` : 'Nothing'}
        />
        <p className="tip">Right-click the ground to walk, or right-click something to work with it.</p>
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
        {s.hungry && <p className="warn-line">Hungry: moving and working at 55% speed! The camp needs Food.</p>}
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
            Resident (non-worker). Eats Food and lives in Shelters — build more Shelters for a chance of new workers.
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
              Repair · {m.repairCost} <Icon name="materials" size={18} />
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
  const b = world.building(sel.id);
  if (!b) return null;
  const def = BUILDING_DEFS[b.type];
  const blocker = b.state === 'damaged' ? world.fixBlocker(b) : null;
  return (
    <>
      <Title
        icon={BUILDING_ICON[b.type] ?? 'build'}
        title={b.state === 'construction' ? `${def.label} (building)` : def.label}
        sub={b.state === 'damaged' ? 'Damaged' : `Code name: “${b.name}”`}
      />
      {b.state === 'construction' && (
        <>
          <Row k="Materials" v={`${b.delivered}/${b.required}`} />
          <Meter value={b.delivered} max={b.required} tone="wood" />
          <Row k="Built" v={`${Math.round(b.progress * 100)}%`} />
          <Meter value={b.progress * 100} max={100} tone="teal" />
          {b.delivered < b.required && world.machines.some((m) => m.state !== 'broken' && m.state !== 'malfunction') && (
            <p className="insp-blurb">
              <b>Faster building:</b> Program Cart-1 with <code>go to {b.name}</code> + <code>drop all</code>{' '}
              (4 Materials/trip) so builders stay on-site instead of hauling 1 by 1!
            </p>
          )}
        </>
      )}
      {b.state === 'damaged' && (
        <>
          <p className="insp-blurb">{def.blurb}</p>
          {(b.type === 'hub' || b.type === 'generator') && (
            <>
              <Row k="Materials delivered" v={`${b.delivered}/${b.required}`} />
              <Meter value={b.delivered} max={b.required} tone="wood" />
            </>
          )}
          {blocker ? (
            <p className="warn-line">{blocker}</p>
          ) : b.type === 'hub' || b.type === 'generator' ? (
            <p className="insp-blurb">Materials delivered! Ready to run the startup sequence.</p>
          ) : (
            <Row k="Repair" v={`${Math.max(0, b.required - b.delivered)} Materials from storage`} />
          )}
        </>
      )}
      {b.state === 'operational' && def.storage > 0 && (
        <>
          {RESOURCES.map((k) => (
            <Row key={k} k={RESOURCE_LABEL[k]} v={b.stock[k]} />
          ))}
          <Row k="Space left" v={world.freeSpace(b)} />
        </>
      )}
      {b.state === 'operational' && def.powerKw !== 0 && (
        <Row
          k="Power"
          v={def.powerKw < 0 ? `Makes ${-def.powerKw} kW` : b.powered ? `Uses ${def.powerKw} kW` : 'No power'}
        />
      )}
      {b.state === 'operational' && def.dependsOn && (
        world.dependencyMet(b) ? (
          <Row k="Dependency" v={`${BUILDING_DEFS[def.dependsOn].label} · Connected`} />
        ) : (
          <p className="warn-line">
            Dependency missing: Build and power a {BUILDING_DEFS[def.dependsOn].label} first!
          </p>
        )
      )}
      {b.state === 'operational' && (
        <div className="insp-io">
          <Row k="Inputs" v={def.io.inputs} />
          <Row k="Outputs" v={def.io.outputs} />
          <Row k="Routes to" v={b.outputTarget ?? def.io.routeTo} />
        </div>
      )}
      {def.jobs > 0 && b.state === 'operational' && <Row k="Workers" v={`${b.workers.length}/${def.jobs}`} />}
      {def.housing > 0 && b.state === 'operational' && <Row k="Beds" v={def.housing} />}
      <div className="actions">
        {b.state === 'operational' && def.programmable && (
          <button
            className="kit kit-teal"
            onClick={() => {
              useGame.setState({ terminalBuildingId: b.id, terminalMachineId: null });
              play('click');
            }}
          >
            Program {def.label}
          </button>
        )}
        {b.state === 'damaged' && world.hero.carrying && b.delivered < b.required && (
          <button className="kit kit-amber" onClick={interact}>
            Deliver Materials
          </button>
        )}
        {b.state === 'damaged' && (b.type === 'hub' || b.type === 'generator') && b.delivered >= b.required && (
          <button
            className="kit kit-teal"
            onClick={() => {
              useGame.setState({ minigame: b.type as 'hub' | 'generator' });
              play('click');
            }}
          >
            {b.type === 'hub' ? 'Boot Hub' : 'Start Generator'}
          </button>
        )}
        {b.state === 'damaged' && b.type !== 'hub' && b.type !== 'generator' && (
          <button
            className="kit kit-amber"
            disabled={Boolean(blocker)}
            onClick={() => {
              world.heroFix(b.id);
              play('order');
              useGame.getState().bump();
            }}
          >
            Fix it
          </button>
        )}
        {world.hero.carrying && b.state !== 'damaged' && (
          <button className="kit kit-cream" onClick={interact}>
            Deliver
          </button>
        )}
        {b.state === 'construction' &&
          b.delivered < b.required &&
          (() => {
            const hauler = world.machines.find((m) => m.state !== 'broken' && m.state !== 'malfunction');
            return hauler ? (
              <button className="kit kit-teal" onClick={() => openCode(world, hauler.id)}>
                Supply with {hauler.name}
              </button>
            ) : null;
          })()}
        {b.state === 'construction' && !world.hero.carrying && (
          <button className="kit kit-amber" onClick={interact}>
            Help build
          </button>
        )}
        {b.state === 'construction' && (
          <button
            className="kit kit-cream"
            onClick={() => {
              world.cancelConstruction(b.id);
              useGame.setState({ selection: null });
              play('click');
            }}
          >
            Cancel
          </button>
        )}
      </div>
    </>
  );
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
  const coach = useCoachHighlight(world);
  const freePlay = useGame((s) => s.director?.s.phase === 'free');
  const canBuild =
    freePlay ||
    (Object.keys(BUILDING_DEFS) as Array<keyof typeof BUILDING_DEFS>).some((t) => {
      const d = BUILDING_DEFS[t];
      return d.buildable && (!d.requires || world.flags.has(d.requires) || world.library.has(d.requires));
    });
  const hasLibrary = world.library.size > 0 || world.flags.has('library_open');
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
    { id: 'build', label: 'Build', key: 'B', show: canBuild, icon: 'build', coach: 'build' },
    { id: 'programs', label: 'Machines', key: 'P', show: hasPrograms, icon: 'programs', coach: 'code' },
    { id: 'library', label: 'Library', key: 'L', show: hasLibrary, icon: 'library', coach: 'library' },
    { id: 'roster', label: 'People', key: 'O', show: world.settlers.length > 0, icon: 'people' },
  ];
  return (
    <nav className="commandbar" aria-label="Commands">
      <button
        className="cmd"
        onClick={() => focusOn(world, { kind: 'hero', id: 'hero' })}
        title="Find yourself (F)"
      >
        <span className="cmd-tile kit-sq kit-cream">
          <Icon name="hero" size={34} />
        </span>
        <span className="cmd-label">You</span>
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
    </nav>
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
  const banner = useGame((s) => s.unlockBanner);
  useEffect(() => {
    if (!banner) return;
    const id = window.setTimeout(() => useGame.setState({ unlockBanner: null }), 6000);
    return () => window.clearTimeout(id);
  }, [banner]);
  if (!banner) return null;
  const entry = libraryEntry(banner.entryId);
  if (!entry) return null;
  return (
    <div className="unlock card" role="status">
      <span className="unlock-icon">
        <Icon name="library" size={36} />
      </span>
      <div>
        <small className="label">New in your Library</small>
        <b>{entry.title}</b>
      </div>
      <button
        className="kit kit-cream"
        onClick={() => {
          openLibrary(entry.id);
          useGame.setState({ unlockBanner: null });
        }}
      >
        Open
      </button>
    </div>
  );
}

/** Speech: one short line at a time, advancing by itself. Click to skip; it never blocks play. */
export function SpeechCard({ world }: { world: GameWorld }) {
  useGame((s) => s.version);
  const line = world.dialogue[0];
  if (!line) return null;
  const c = CAST[line.speaker];
  const left = Math.max(0, 1 - world.dialogueAge / GameWorld.lineSeconds(line));
  return (
    <button
      className="speech card"
      aria-label={`${c.name}: ${line.text} (click to skip)`}
      onClick={() => {
        world.skipLine();
        useGame.getState().bump();
        play('click');
      }}
    >
      <Badge speaker={line.speaker} />
      <span className="speech-body">
        <b style={{ color: `var(--ui-${c.color === 'cyan' ? 'blue' : c.color})` }}>{c.name}</b>
        <span>{line.text}</span>
      </span>
      <span className="speech-time" aria-hidden>
        <i style={{ width: `${left * 100}%` }} />
      </span>
    </button>
  );
}

export function Letterbox() {
  const cinematic = useGame((s) => s.cinematic);
  return <div className={`letterbox ${cinematic ? 'on' : ''}`} aria-hidden />;
}
