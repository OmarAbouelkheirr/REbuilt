import { useState } from 'react';
import { play } from '../../audio/sfx';
import { displayInlineCode, displayPlace, isArabicCode, t, useLocale } from '../../i18n';
import { displayMachineName, formatDimensions } from '../../i18n/content';
import { translatePlaceToEnglish } from '../../../script';
import { campPageId } from '../../content/campPages';
import { pageOpen } from '../../content/library';
import { isCartWorkOrder } from '../../content/workOrders';
import { BUILDING_DEFS, RESOURCE_LABEL, RESOURCES, type BuildingType } from '../../sim/defs';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { openCode, openLibrary } from '../actions';
import { describeBuilding, type Need } from './buildingInfo';
import { BUILDING_ICON } from '../iconMaps';
import { Icon } from '../Icons';
import { RecipeStrip } from '../panels/RecipeStrip';
import { buildTowerPresentation } from './towerPresentation';

/** A building, explained: what it does, what it needs right now, what it makes, and why it stopped. */
export function BuildingCard({ world, id }: { world: GameWorld; id: string }) {
  useLocale();
  useGame((s) => s.version);
  const profile = useGame((s) => s.profile);
  const [renaming, setRenaming] = useState(false);
  const [renameVal, setRenameVal] = useState('');
  const b = world.building(id);
  if (!b) return null;
  const def = BUILDING_DEFS[b.type];
  const buildingLabel = t(`building.${b.type}.label`, undefined, def.label);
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
          who
            ? t('bcard.assignedToast', { who, label: buildingLabel }, `${who} now works at the ${def.label}.`)
            : t('bcard.noWorkerToast', undefined, 'Everyone who can work already has a building job.'),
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
    'assign-worker': t('bcard.fix.assign-worker', undefined, 'Add a worker'),
    'build-solar': t('bcard.fix.build-solar', undefined, 'Build Solar Array'),
    'build-water': t('bcard.fix.build-water', undefined, 'Build Water Pump'),
    'build-warehouse': t('bcard.fix.build-warehouse', undefined, 'Build Warehouse'),
    program: t('bcard.fix.program', undefined, 'Give it an order'),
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
    <section className={`bcard card is-${info.status}`} aria-label={buildingLabel}>
      <button
        className="card-close"
        onClick={close}
        aria-label={t('common.close', undefined, 'Close')}
        title={t('common.close', undefined, 'Close')}
      >
        <Icon name="close" size={16} />
      </button>
      <header className="bcard-head">
        <span className="insp-icon">
          <Icon name={BUILDING_ICON[b.type] ?? 'build'} size={38} />
        </span>
        <div>
          <h3>{buildingLabel}</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
            <span className={`bcard-pill pill-${info.status}`}>{info.statusLabel}</span>
            <span className="bstore-chip is-dim">{formatDimensions(def.padW, def.padD)}</span>
          </div>
          <div className="bcard-code" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
            {renaming ? (
              <form
                className="inline-rename-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const next = renameVal.trim();
                  if (!next) return;
                  const res = world.renameBuilding(b.id, isArabicCode() ? translatePlaceToEnglish(next) : next);
                  useGame
                    .getState()
                    .toast(
                      res.ok
                        ? t('bcard.renamedToast', { name: res.name }, `Renamed to "${res.name}"`)
                        : (res.reason ?? t('bcard.invalidName', undefined, 'Invalid name')),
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
                  placeholder={t('bcard.renamePlaceholder', undefined, 'e.g. "north farm"')}
                  autoFocus
                />
                <button type="submit" className="kit kit-teal kit-sm">
                  {t('common.save', undefined, 'Save')}
                </button>
                <button
                  type="button"
                  className="kit kit-cream kit-sm"
                  onClick={() => setRenaming(false)}
                >
                  {t('common.cancel', undefined, 'Cancel')}
                </button>
              </form>
            ) : (
              <>
                <span>
                  {t('bcard.name', undefined, 'Name:')} <code>{displayPlace(b.name)}</code>
                </span>
                {b.type !== 'hub' && b.type !== 'generator' && (
                  <button
                    type="button"
                    className="kit kit-cream kit-sm"
                    style={{ padding: '1px 7px', fontSize: '0.7rem' }}
                    onClick={() => {
                      setRenameVal(displayPlace(b.name));
                      setRenaming(true);
                      play('click');
                    }}
                  >
                    {t('bcard.rename', undefined, 'Rename')}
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
          <b>{t('bcard.whyStopped', undefined, 'Why it stopped')}</b>
          <p>{info.why.fix}</p>
          {info.why.action && (
            <button className="kit kit-amber kit-sm" onClick={() => runFix(info.why!)}>
              {FIX_LABEL[info.why.action]}
            </button>
          )}
        </div>
      )}

      {info.chain && (
        <div className="bcard-chain" aria-label={t('bcard.supplyChainAria', undefined, 'Supply chain')}>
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
          <h4>{t('bcard.needs', undefined, 'Needs')}</h4>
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
          <h4>{t('bcard.makes', undefined, 'Makes')}</h4>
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
              {b.stock[k]} {t(`resource.${k}`, undefined, RESOURCE_LABEL[k])}
            </span>
          ))}
        </div>
      )}

      {b.state === 'construction' && (
        <div className="bcard-block">
          <h4>{t('bcard.building', undefined, 'Building')}</h4>
          <Bar
            label={t(
              'bcard.materialsProgress',
              { delivered: b.delivered, required: b.required },
              `Materials ${b.delivered}/${b.required}`,
            )}
            value={b.delivered}
            max={b.required}
            tone="wood"
          />
          <Bar
            label={t('bcard.builtPct', { pct: Math.round(b.progress * 100) }, `Built ${Math.round(b.progress * 100)}%`)}
            value={b.progress}
            max={1}
            tone="teal"
          />
          {b.delivered < b.required && hauler && (
            <p className="insp-blurb">
              {(() => {
                const raw = t(
                  'bcard.fasterHint',
                  { hauler: displayMachineName(hauler.name), goCode: '\0GO\0', dropCode: '\0DROP\0' },
                  `Faster: program ${hauler.name} with \0GO\0 and \0DROP\0.`,
                );
                const [p1, rest = ''] = raw.split('\0GO\0');
                const [p2, p3 = ''] = rest.split('\0DROP\0');
                return (
                  <>
                    {p1}
                    <code>{displayInlineCode(`go to ${b.name}`)}</code>
                    {p2}
                    <code>{displayInlineCode('drop all')}</code>
                    {p3}
                  </>
                );
              })()}
            </p>
          )}
        </div>
      )}
      {b.state === 'damaged' && (
        <div className="bcard-block">
          {(b.type === 'hub' || b.type === 'generator') && (
            <Bar
              label={t(
                'bcard.materialsProgress',
                { delivered: b.delivered, required: b.required },
                `Materials ${b.delivered}/${b.required}`,
              )}
              value={b.delivered}
              max={b.required}
              tone="wood"
            />
          )}
          {blocker ? (
            <p className="warn-line">{blocker}</p>
          ) : b.type === 'hub' || b.type === 'generator' ? (
            <p className="insp-blurb">
              {t('bcard.readyStart', undefined, 'Materials delivered! Ready to start it up.')}
            </p>
          ) : (
            <p className="insp-blurb">
              {t(
                'bcard.repairNeeds',
                { count: Math.max(0, b.required - b.delivered) },
                `Repair needs ${Math.max(0, b.required - b.delivered)} Materials from storage.`,
              )}
            </p>
          )}
        </div>
      )}

      {tower && (
        <section
          className="tower-status"
          aria-label={t('bcard.towerStatusAria', undefined, 'Comm Tower status')}
          data-tower-state={tower.state}
          data-tower-audience={tower.audience}
        >
          <small className="tower-badge">{tower.badge}</small>
          <p className="tower-headline">
            <strong>{tower.headline}</strong>
          </p>
          <p className="tower-detail">{tower.detail}</p>
          <ol className="tower-steps" aria-label={t('bcard.towerStepsAria', undefined, 'Comm Tower steps')}>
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
          <h4>{t('bcard.scoutTruckTitle', undefined, 'Scout Truck for Nadia')}</h4>
          <div className="actions">
            <button
              className={`kit ${world.scoutVehicle ? 'kit-cream' : 'kit-amber'} kit-sm`}
              disabled={world.scoutVehicle}
              onClick={() => {
                const res = world.buildScoutVehicle();
                if (!res.ok)
                  useGame
                    .getState()
                    .toast(res.reason ?? t('bcard.cannotBuildYet', undefined, 'Cannot build it yet.'), 'warn');
                play(res.ok ? 'complete' : 'error');
                bump();
              }}
            >
              {world.scoutVehicle
                ? t('bcard.scoutTruckBuilt', undefined, '✓ Scout Truck built')
                : t('bcard.buildScoutTruck', undefined, '🚙 Build Scout Truck (30 🧱 + 4 🧰)')}
            </button>
          </div>
          <h4>{t('bcard.buggyUpgradesTitle', undefined, 'Scout Buggy Upgrades (12 Materials each)')}</h4>
          <div className="actions">
            {(
              [
                ['turbo', t('bcard.upgrade.turbo', undefined, 'Turbo Engine (+25% speed)')],
                ['trunk', t('bcard.upgrade.trunk', undefined, 'Expanded Trunk (+2 cargo)')],
                ['lights', t('bcard.upgrade.lights', undefined, 'Long-Range Headlights')],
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
                        ok
                          ? t('bcard.installedToast', { label }, `Installed ${label}!`)
                          : t('bcard.needMaterialsUpgrade', undefined, 'Need 12 Materials in storage.'),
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
          <b>{t('bcard.ifStops', undefined, 'If it stops:')}</b> {info.ifStopped}
        </p>
      )}

      <div className="actions">
        {b.state === 'operational' &&
          b.type === 'comms' &&
          b.powered &&
          (world.radioSignalReady() ? (
            <button
              className="kit kit-amber bt-pulse"
              aria-label={tower?.actionLabel ?? t('tower.teen.signal-ready.action', undefined, 'Decode signal')}
              onClick={() => {
                useGame.setState({ minigame: 'radio' });
                play('click');
              }}
            >
              📻 {tower?.actionLabel ?? t('tower.teen.signal-ready.action', undefined, 'Decode signal')}
            </button>
          ) : world.radioDoneTonight() ? (
            new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '').has('trace') && (
              <button
                className="kit kit-cream"
                aria-label={tower?.actionLabel ?? t('tower.teen.arrival-dawn.action', undefined, 'Newcomer at dawn')}
                onClick={() => {
                  if (world.paused) world.resume();
                  useGame.setState({ skipTo: 'morning' });
                  play('click');
                  bump();
                }}
                title={t(
                  'bcard.newcomerDawnTitle',
                  undefined,
                  "Tonight's signal is decoded. The newcomer walks in at dawn; the next signal comes tomorrow night.",
                )}
              >
                ⏭ ☀️ {tower?.actionLabel ?? t('tower.teen.arrival-dawn.action', undefined, 'Newcomer at dawn')}
              </button>
            )
          ) : (
            new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '').has('trace') && (
              <button
                className="kit kit-cream"
                aria-label={tower?.actionLabel ?? t('tower.teen.wait-night.action', undefined, 'Skip to night')}
                onClick={() => {
                  if (world.paused) world.resume();
                  useGame.setState({ skipTo: 'night' });
                  play('click');
                  bump();
                }}
              >
                ⏭ 🌙 {tower?.actionLabel ?? t('tower.teen.wait-night.action', undefined, 'Skip to night')}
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
              {t('bcard.program', undefined, 'Program')}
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
                    useGame
                      .getState()
                      .toast(
                        t('bcard.copiedCodeToast', { name: donor.name }, `Copied & ran code from ${donor.name}`),
                        'good',
                      );
                    play('run');
                    bump();
                  }}
                >
                  {t('bcard.reuseCodeBtn', { name: donor.name }, `Reuse ${donor.name} Code`)}
                </button>
              );
            })()}
          </>
        )}
        {b.state === 'damaged' && world.hero.carrying && b.delivered < b.required && (
          <button className="kit kit-amber" onClick={interact}>
            {t('bcard.deliverMaterials', undefined, 'Deliver Materials')}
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
              {b.type === 'hub'
                ? t('bcard.bootHub', undefined, 'Boot Hub')
                : t('bcard.startGenerator', undefined, 'Start Generator')}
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
            {t('bcard.fixIt', undefined, 'Fix it')}
          </button>
        )}
        {world.hero.carrying && b.state !== 'damaged' && (
          <button className="kit kit-cream" onClick={interact}>
            {t('bcard.deliver', undefined, 'Deliver')}
          </button>
        )}
        {b.state === 'construction' && b.delivered < b.required && hauler && (
          <button className="kit kit-teal" onClick={() => openCode(world, hauler.id)}>
            {t('bcard.supplyWith', { name: displayMachineName(hauler.name) }, `Supply with ${hauler.name}`)}
          </button>
        )}
        {b.state === 'construction' && !world.hero.carrying && (
          <button className="kit kit-amber" onClick={interact}>
            {t('bcard.helpBuild', undefined, 'Help build')}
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
            {t('bcard.move', undefined, 'Move')}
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
            {t('common.cancel', undefined, 'Cancel')}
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
            <Icon name="library" size={16} /> {t('bcard.learnMore', undefined, 'Learn more')}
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
