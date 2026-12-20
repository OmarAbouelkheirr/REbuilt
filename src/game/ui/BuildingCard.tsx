import { useState } from 'react';
import { play } from '../audio/sfx';
import { campPageId } from '../content/campPages';
import { pageOpen } from '../content/library';
import { isCartWorkOrder } from '../content/workOrders';
import { BUILDING_DEFS, RESOURCE_LABEL, RESOURCES, type BuildingType } from '../sim/defs';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { openCode, openLibrary } from './actions';
import { describeBuilding, type Need } from './buildingInfo';
import { BUILDING_ICON } from './iconMaps';
import { Icon } from './Icons';
import { RecipeStrip } from './RecipeStrip';
import { buildTowerPresentation } from './towerPresentation';

/** A building, explained: what it does, what it needs right now, what it makes, and why it stopped. */
export function BuildingCard({ world, id }: { world: GameWorld; id: string }) {
  useGame((s) => s.version);
  const profile = useGame((s) => s.profile);
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState('');
  const b = world.building(id);
  if (!b) return null;
  const def = BUILDING_DEFS[b.type];
  const info = describeBuilding(world, b);
  const close = () => useGame.setState({ selection: null });
  const bump = () => useGame.getState().bump();
  const interact = () => {
    world.heroInteract({ kind: 'building', id: b.id });
    play('order');
  };
  const startPlacing = (type: BuildingType) => {
    useGame.setState({ placing: { type, rot: 0 }, panel: null, selection: null });
    play('click');
  };
  const runFix = (n: Need) => {
    if (n.action === 'assign-worker') {
      const who = world.assignWorker(b.id);
      useGame
        .getState()
        .toast(
          who ? `${who} now works at the ${def.label}.` : 'Everyone who can work already has a building job.',
          who ? 'good' : 'warn',
        );
      play(who ? 'order' : 'error');
      bump();
    } else if (n.action === 'build-solar') startPlacing('solar');
    else if (n.action === 'build-water') startPlacing('water');
    else if (n.action === 'build-warehouse') startPlacing('warehouse');
    else if (n.action === 'program') {
      useGame.setState({ terminalBuildingId: b.id, terminalMachineId: null });
      play('click');
    }
  };
  const FIX_LABEL: Record<NonNullable<Need['action']>, string> = {
    'assign-worker': 'Add a worker',
    'build-solar': 'Build Solar Array',
    'build-water': 'Build Water Pump',
    'build-warehouse': 'Build Warehouse',
    program: 'Give it an order',
  };
  const page = campPageId(b.type);
  const hauler = world.machines.find((m) => m.state !== 'broken' && m.state !== 'malfunction');
  const blocker = b.state === 'damaged' ? world.fixBlocker(b) : null;
  const tower =
    b.type === 'comms'
      ? buildTowerPresentation(profile, {
          operational: b.state === 'operational',
          powered: b.powered,
          signalReady: b.state === 'operational' && b.powered && world.radioSignalReady(),
          doneTonight: b.state === 'operational' && b.powered && world.radioDoneTonight(),
        })
      : null;

  return (
    <section className={`bcard card is-${info.status}`} aria-label={def.label}>
      <button className="card-close" onClick={close} aria-label="Close" title="Close">
        <Icon name="close" size={16} />
      </button>
      <header className="bcard-head">
        <span className="insp-icon">
          <Icon name={BUILDING_ICON[b.type] ?? 'build'} size={38} />
        </span>
        <div>
          <h3>{def.label}</h3>
          <span className={`bcard-pill pill-${info.status}`}>{info.statusLabel}</span>
          <div className="bcard-code" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
            {renaming ? (
              <form
                className="inline-rename-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const next = renameVal.trim();
                  if (!next) return;
                  const res = world.renameBuilding(b.id, next);
                  useGame
                    .getState()
                    .toast(
                      res.ok ? `Renamed to "${res.name}"` : (res.reason ?? 'Invalid name'),
                      res.ok ? 'good' : 'warn',
                    );
                  play(res.ok ? 'click' : 'error');
                  if (res.ok) setRenaming(false);
                  bump();
                }}
              >
                <input
                  type="text"
                  className="inline-text-input"
                  value={renameVal}
                  onChange={(e) => setRenameVal(e.target.value)}
                  placeholder='e.g. "north farm"'
                  autoFocus
                />
                <button type="submit" className="kit kit-teal kit-sm">
                  Save
                </button>
                <button
                  type="button"
                  className="kit kit-cream kit-sm"
                  onClick={() => setRenaming(false)}
                >
                  Cancel
                </button>
              </form>
            ) : (
              <>
                <span>
                  Name: <code>{b.name}</code>
                </span>
                {b.type !== 'hub' && b.type !== 'generator' && (
                  <button
                    type="button"
                    className="kit kit-cream kit-sm"
                    style={{ padding: '1px 7px', fontSize: '0.7rem' }}
                    onClick={() => {
                      setRenameVal(b.name);
                      setRenaming(true);
                      play('click');
                    }}
                  >
                    Rename
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </header>
      <RecipeStrip type={b.type} missing={info.needs.flatMap((n) => (!n.ok && n.recipe ? [n.recipe] : []))} />

      {info.why && (
        <div className="bcard-why" role="alert">
          <b>Why it stopped</b>
          <p>{info.why.fix}</p>
          {info.why.action && (
            <button className="kit kit-amber kit-sm" onClick={() => runFix(info.why!)}>
              {FIX_LABEL[info.why.action]}
            </button>
          )}
        </div>
      )}

      {info.chain && (
        <div className="bcard-chain" aria-label="Supply chain">
          {info.chain.map((c, i) => (
            <span key={c.label} className="chain-step">
              {i > 0 && <span className="chain-arrow">→</span>}
              <span className={`chain-node ${c.ok ? 'ok' : 'off'} ${c.here ? 'here' : ''}`}>
                <Icon name={c.icon} size={18} />
                {c.label}
              </span>
            </span>
          ))}
        </div>
      )}

      {info.needs.length > 0 && (
        <div className="bcard-block">
          <h4>Needs</h4>
          <ul className="bcard-needs">
            {info.needs.map((n) => (
              <li key={n.label} className={n.ok ? 'ok' : 'off'}>
                <Icon name={n.icon} size={18} />
                <span>{n.label}</span>
                <b>{n.ok ? '✓' : '✗'}</b>
              </li>
            ))}
          </ul>
        </div>
      )}
      {info.makes.length > 0 && (
        <div className="bcard-block">
          <h4>Makes</h4>
          {info.makes.map((m) => (
            <p key={m} className="bcard-makes">
              {m}
              {b.outputTarget && (b.type === 'farm' || b.type === 'workshop') && <> → {b.outputTarget}</>}
            </p>
          ))}
        </div>
      )}
      {b.state === 'operational' && def.storage > 0 && (
        <div className="bcard-stock">
          {RESOURCES.filter((k) => b.stock[k] > 0).map((k) => (
            <span key={k}>
              {b.stock[k]} {RESOURCE_LABEL[k]}
            </span>
          ))}
        </div>
      )}

      {b.state === 'construction' && (
        <div className="bcard-block">
          <h4>Building</h4>
          <Bar
            label={`Materials ${b.delivered}/${b.required}`}
            value={b.delivered}
            max={b.required}
            tone="wood"
          />
          <Bar label={`Built ${Math.round(b.progress * 100)}%`} value={b.progress} max={1} tone="teal" />
          {b.delivered < b.required && hauler && (
            <p className="insp-blurb">
              Faster: program {hauler.name} with <code>go to {b.name}</code> and <code>drop all</code>.
            </p>
          )}
        </div>
      )}
      {b.state === 'damaged' && (
        <div className="bcard-block">
          {(b.type === 'hub' || b.type === 'generator') && (
            <Bar
              label={`Materials ${b.delivered}/${b.required}`}
              value={b.delivered}
              max={b.required}
              tone="wood"
            />
          )}
          {blocker ? (
            <p className="warn-line">{blocker}</p>
          ) : b.type === 'hub' || b.type === 'generator' ? (
            <p className="insp-blurb">Materials delivered! Ready to start it up.</p>
          ) : (
            <p className="insp-blurb">
              Repair needs {Math.max(0, b.required - b.delivered)} Materials from storage.
            </p>
          )}
        </div>
      )}

      {tower && (
        <section
          className="tower-status"
          aria-label="Comm Tower status"
          data-tower-state={tower.state}
          data-tower-audience={tower.audience}
        >
          <small className="tower-badge">{tower.badge}</small>
          <p className="tower-headline">
            <strong>{tower.headline}</strong>
          </p>
          <p className="tower-detail">{tower.detail}</p>
          <ol className="tower-steps" aria-label="Comm Tower steps">
            {tower.steps.map((step) => (
              <li
                key={step.state}
                className={step.current ? 'is-current' : step.done ? 'is-done' : ''}
                aria-current={step.current ? 'step' : undefined}
              >
                {step.done ? '✓ ' : ''}
                {step.label}
              </li>
            ))}
          </ol>
        </section>
      )}

      {b.state === 'operational' && b.type === 'garage' && (
        <div className="bcard-block">
          <h4>Scout Truck for Nadia</h4>
          <div className="actions">
            <button
              className={`kit ${world.scoutVehicle ? 'kit-cream' : 'kit-amber'} kit-sm`}
              disabled={world.scoutVehicle}
              onClick={() => {
                const res = world.buildScoutVehicle();
                if (!res.ok) useGame.getState().toast(res.reason ?? 'Cannot build it yet.', 'warn');
                play(res.ok ? 'complete' : 'error');
                bump();
              }}
            >
              {world.scoutVehicle ? '✓ Scout Truck built' : '🚙 Build Scout Truck (30 🧱 + 4 🧰)'}
            </button>
          </div>
          <h4>Scout Buggy Upgrades (12 Materials each)</h4>
          <div className="actions">
            {(
              [
                ['turbo', 'Turbo Engine (+25% speed)'],
                ['trunk', 'Expanded Trunk (+2 cargo)'],
                ['lights', 'Long-Range Headlights'],
              ] as const
            ).map(([key, label]) => {
              const owned = world.roverUpgrades[key];
              return (
                <button
                  key={key}
                  className={`kit ${owned ? 'kit-cream' : 'kit-teal'} kit-sm`}
                  disabled={owned}
                  onClick={() => {
                    const ok = world.buyRoverUpgrade(key);
                    useGame
                      .getState()
                      .toast(
                        ok ? `Installed ${label}!` : 'Need 12 Materials in storage.',
                        ok ? 'good' : 'warn',
                      );
                    play(ok ? 'complete' : 'error');
                    bump();
                  }}
                >
                  {owned ? `✓ ${label}` : label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {b.state === 'operational' && (
        <p className="bcard-if">
          <b>If it stops:</b> {info.ifStopped}
        </p>
      )}

      <div className="actions">
        {b.state === 'operational' &&
          b.type === 'comms' &&
          b.powered &&
          (world.radioSignalReady() ? (
            <button
              className="kit kit-amber bt-pulse"
              aria-label={tower?.actionLabel ?? 'Decode signal'}
              onClick={() => {
                useGame.setState({ minigame: 'radio' });
                play('click');
              }}
            >
              📻 {tower?.actionLabel ?? 'Decode signal'}
            </button>
          ) : world.radioDoneTonight() ? (
            new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '').has('trace') && (
              <button
                className="kit kit-cream"
                aria-label={tower?.actionLabel ?? 'Newcomer at dawn'}
                onClick={() => {
                  if (world.paused) world.resume();
                  useGame.setState({ skipTo: 'morning' });
                  play('click');
                  bump();
                }}
                title="Tonight's signal is decoded. The newcomer walks in at dawn; the next signal comes tomorrow night."
              >
                ⏭ ☀️ {tower?.actionLabel ?? 'Newcomer at dawn'}
              </button>
            )
          ) : (
            new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '').has('trace') && (
              <button
                className="kit kit-cream"
                aria-label={tower?.actionLabel ?? 'Skip to night'}
                onClick={() => {
                  if (world.paused) world.resume();
                  useGame.setState({ skipTo: 'night' });
                  play('click');
                  bump();
                }}
              >
                ⏭ 🌙 {tower?.actionLabel ?? 'Skip to night'}
              </button>
            )
          ))}
        {b.state === 'operational' &&
          (def.programmable ||
            (!isCartWorkOrder(world.workOrders.getTemplate()) &&
              world.workOrders.getTemplate()?.buildingType === b.type)) && (
          <>
            <button
              className="kit kit-teal"
              onClick={() => {
                useGame.setState({ terminalBuildingId: b.id, terminalMachineId: null });
                play('click');
              }}
            >
              Program
            </button>
            {(() => {
              const donor = !b.codeSource?.trim()
                ? world.buildings.find((o) => o.id !== b.id && o.type === b.type && Boolean(o.codeSource?.trim()))
                : undefined;
              if (!donor?.codeSource) return null;
              return (
                <button
                  type="button"
                  className="kit kit-amber kit-sm"
                  onClick={() => {
                    b.codeDraft = donor.codeSource;
                    world.runBuildingCode(b.id, donor.codeSource!);
                    useGame.getState().toast(`Copied & ran code from ${donor.name}`, 'good');
                    play('run');
                    bump();
                  }}
                >
                  Reuse {donor.name} Code
                </button>
              );
            })()}
          </>
        )}
        {b.state === 'damaged' && world.hero.carrying && b.delivered < b.required && (
          <button className="kit kit-amber" onClick={interact}>
            Deliver Materials
          </button>
        )}
        {b.state === 'damaged' &&
          (b.type === 'hub' || b.type === 'generator') &&
          b.delivered >= b.required && (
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
              bump();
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
        {b.state === 'construction' && b.delivered < b.required && hauler && (
          <button className="kit kit-teal" onClick={() => openCode(world, hauler.id)}>
            Supply with {hauler.name}
          </button>
        )}
        {b.state === 'construction' && !world.hero.carrying && (
          <button className="kit kit-amber" onClick={interact}>
            Help build
          </button>
        )}
        {b.type !== 'hub' && b.type !== 'generator' && (
          <button
            className="kit kit-cream"
            onClick={() => {
              useGame.setState({ placing: { type: b.type, rot: b.rotDeg, moveId: b.id }, panel: null });
              play('click');
            }}
          >
            Move
          </button>
        )}
        {b.state === 'construction' && (
          <button
            className="kit kit-cream"
            onClick={() => {
              world.cancelConstruction(b.id);
              close();
              play('click');
            }}
          >
            Cancel
          </button>
        )}
        {pageOpen(world, page) && (
          <button
            className="kit kit-cream"
            onClick={() => {
              openLibrary(page);
              play('click');
            }}
          >
            <Icon name="library" size={16} /> Learn more
          </button>
        )}
      </div>
    </section>
  );
}

function Bar({ label, value, max, tone }: { label: string; value: number; max: number; tone: string }) {
  return (
    <div className="bcard-bar">
      <span>{label}</span>
      <div className="meter">
        <i
          style={{
            width: `${Math.min(100, (value / Math.max(1, max)) * 100)}%`,
            background: `var(--ui-${tone})`,
          }}
        />
      </div>
    </div>
  );
}
