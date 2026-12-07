import { useState } from 'react';
import { BUILDABLE_BLUEPRINTS } from '../sim/game/buildingCatalog';
import type { RebootGameSim } from '../sim/game/gameEngine';
import type {
  BuildingBlueprintId,
  GameSnapshot,
  PlacementValidation,
} from '../sim/game/types';
import { REGION_METADATA } from '../sim/game/worldBlueprint';
import type { GraphicsQualityPreset } from '../style/graphicsPresets';
import type { GameSelection } from './GameScene';
import {
  Button,
  getAudioSettings,
  getBuildingCopy,
  IconElectronics,
  IconFood,
  IconGear,
  IconPower,
  IconScrap,
  IconShop,
  IconStar,
  IconStone,
  IconTimber,
  IconWater,
  Panel,
  Popup,
  ResourceBar,
  setAudioSettings,
  ShopCard,
  UI_STRINGS,
} from './ui';

/**
 * Redesigned REbuilt Main HUD + Build Shop Popup + Settings Popup + Object Floating Bar
 * built on the reusable 9-slice mobile-strategy UI kit in `src/game/ui/`.
 */
export function GameHud({
  sim,
  snap,
  buildMode,
  hoverValidation,
  selection,
  qualityPreset,
  victoryDismissed,
  onSelectBuildMode,
  onFocusCoords,
  onSetQuality,
  onDismissVictory,
  onRestart,
  onExitToPreviewer,
  onTriggerUiRefresh,
}: {
  sim: RebootGameSim;
  snap: GameSnapshot;
  buildMode: BuildingBlueprintId | null;
  hoverValidation: PlacementValidation | null;
  selection: GameSelection;
  qualityPreset: GraphicsQualityPreset;
  victoryDismissed: boolean;
  onSelectBuildMode: (id: BuildingBlueprintId | null) => void;
  onFocusCoords: (x: number, z: number, zoom?: number) => void;
  onSetQuality: (q: GraphicsQualityPreset) => void;
  onDismissVictory: () => void;
  onRestart: () => void;
  onExitToPreviewer: () => void;
  onTriggerUiRefresh: () => void;
}) {
  const [shopOpen, setShopOpen] = useState(false);
  const [tasksOpen, setTasksOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [audioCfg, setAudioCfg] = useState(getAudioSettings);

  const hub = sim.getBuilding('bld-hub');
  const damagedCount = sim.buildings.filter((b) => b.state === 'damaged').length;
  const selUnit = selection?.kind === 'unit' ? sim.getUnit(selection.id) : undefined;
  const selBuilding = selection?.kind === 'building' ? sim.getBuilding(selection.id) : undefined;
  const selNode = selection?.kind === 'node' ? sim.getSalvageNode(selection.id) : undefined;

  // Player Level & XP derived directly from Phase progress + CS Modularity Score
  const completedInPhase = snap.objectives.filter((o) => o.done).length;
  const pendingTasksCount = snap.objectives.filter((o) => !o.done).length;
  const xpPercent =
    snap.phase === 4
      ? 100
      : Math.min(99, Math.round((completedInPhase / Math.max(1, snap.objectives.length)) * 75 + snap.metrics.modularityScore * 0.25));
  const playerLevel = snap.phase;

  // Count affordable unlocked buildings for Shop notification badge
  const affordableCount = BUILDABLE_BLUEPRINTS.filter(
    (bp) => bp.unlockedAtPhase <= snap.phase && sim.canAfford(bp.cost),
  ).length;

  const redundancyLabel =
    snap.metrics.redundancyState === 'redundant'
      ? UI_STRINGS.status.backupReady
      : snap.metrics.redundancyState === 'spof'
        ? UI_STRINGS.status.onePowerSource
        : UI_STRINGS.status.noPower;

  const redundancyTooltip =
    snap.metrics.redundancyState === 'redundant'
      ? UI_STRINGS.tooltips.backupReady
      : snap.metrics.redundancyState === 'spof'
        ? UI_STRINGS.tooltips.onePowerSource
        : UI_STRINGS.tooltips.noPowerGrid;

  const netPower = snap.powerProducedKw - snap.powerConsumedKw;

  return (
    <div className="game-hud-layer">
      {/* ==================== TOP BAR: PLAYER XP LEFT + RESOURCE PILLS RIGHT ==================== */}
      <header className="hud-top-row">
        <div className="hud-top-left">
          <Panel tone="wood">
            <div className="player-badge-card">
              <div className="player-level-star" title={`Town ${UI_STRINGS.profile.stagePrefix} ${playerLevel}`}>
                <IconStar />
                <span className="player-level-num">{playerLevel}</span>
              </div>
              <div className="player-meta">
                <div className="player-name-row">
                  <span>{UI_STRINGS.profile.campName}</span>
                  <span style={{ color: '#FFE474', fontSize: 12 }}>
                    {snap.phase === 4 ? UI_STRINGS.profile.maxStage : `${UI_STRINGS.profile.stagePrefix} ${snap.phase}/3`}
                  </span>
                </div>
                <div className="xp-track" title={UI_STRINGS.profile.xpTooltip}>
                  <div className="xp-fill" style={{ width: `${xpPercent}%` }} />
                  <span className="xp-label">
                    {UI_STRINGS.profile.scorePrefix} {snap.metrics.modularityScore}% · {UI_STRINGS.profile.peoplePrefix}{' '}
                    {snap.crewCount}/{snap.housingCapacity}
                  </span>
                </div>
              </div>
            </div>
          </Panel>

          <div className="tasks-btn-row">
            <Button
              variant="gold"
              size="md"
              sound="open"
              title={UI_STRINGS.tooltips.goals}
              badge={pendingTasksCount > 0 ? pendingTasksCount : null}
              onClick={() => setTasksOpen(true)}
            >
              {UI_STRINGS.buttons.goals}
            </Button>

            {hub?.state === 'dormant' && (
              <Button
                variant="green"
                size="md"
                badge="!"
                title={UI_STRINGS.tooltips.startHub}
                onClick={() => {
                  sim.bootCentralHubInstantOrCommand(true);
                  onFocusCoords(hub.x, hub.z, 17);
                  onTriggerUiRefresh();
                }}
              >
                {UI_STRINGS.buttons.startHub}
              </Button>
            )}

            {damagedCount > 0 && (
              <Button
                variant="red"
                size="md"
                badge={damagedCount}
                title={UI_STRINGS.tooltips.fix}
                onClick={() => {
                  sim.repairAllWithCrew();
                  onTriggerUiRefresh();
                }}
              >
                {UI_STRINGS.buttons.fix}
              </Button>
            )}

            {snap.broadcastReady && (
              <Button
                variant="green"
                size="md"
                badge="★"
                title={UI_STRINGS.tooltips.sendSignal}
                onClick={() => {
                  sim.triggerRebootBroadcast();
                  onFocusCoords(-6, -98, 13);
                  onTriggerUiRefresh();
                }}
              >
                {UI_STRINGS.buttons.sendSignal}
              </Button>
            )}
          </div>
        </div>

        <div className="hud-top-right">
          <div className="resource-bars-grid">
            <ResourceBar
              icon={<IconScrap />}
              value={snap.resources.scrap}
              capacity={snap.storageCapacity}
              label={UI_STRINGS.resources.scrap.tooltip ?? UI_STRINGS.resources.scrap.label}
              onAddClick={() => {
                sim.assignIdleToSalvage('scrap');
                onTriggerUiRefresh();
              }}
            />
            <ResourceBar
              icon={<IconTimber />}
              value={snap.resources.timber}
              label={UI_STRINGS.resources.timber.tooltip ?? UI_STRINGS.resources.timber.label}
              onAddClick={() => {
                sim.assignIdleToSalvage('timber');
                onTriggerUiRefresh();
              }}
            />
            <ResourceBar
              icon={<IconStone />}
              value={snap.resources.stone}
              label={UI_STRINGS.resources.stone.tooltip ?? UI_STRINGS.resources.stone.label}
              onAddClick={() => {
                sim.assignIdleToSalvage('stone');
                onTriggerUiRefresh();
              }}
            />
            <ResourceBar
              icon={<IconElectronics />}
              value={snap.resources.electronics}
              label={UI_STRINGS.resources.electronics.tooltip ?? UI_STRINGS.resources.electronics.label}
              onAddClick={() => {
                sim.assignIdleToSalvage('electronics');
                onTriggerUiRefresh();
              }}
            />
            <ResourceBar
              icon={<IconFood />}
              value={snap.resources.food}
              capacity={snap.foodCapacity}
              label={`${UI_STRINGS.resources.food.tooltipPrefix} (+${snap.foodProducedPerMin}/min made vs -${snap.foodConsumedPerMin}/min eaten${
                snap.foodWasted > 0 ? `, ${snap.foodWasted} wasted` : ''
              })${UI_STRINGS.resources.food.tooltipSuffix}`}
              onAddClick={() => {
                if (sim.assignIdleToHarvestFarm() === 0) setShopOpen(true);
                onTriggerUiRefresh();
              }}
            />
            <ResourceBar
              icon={<IconPower />}
              value={netPower}
              label={`${UI_STRINGS.resources.power.tooltipPrefix} (+${snap.powerProducedKw} / -${snap.powerConsumedKw})${UI_STRINGS.resources.power.tooltipSuffix}`}
              onAddClick={() => setShopOpen(true)}
            />
            <ResourceBar
              icon={<IconWater />}
              value={snap.waterProduced - snap.waterConsumed}
              label={`${UI_STRINGS.resources.water.tooltipPrefix} (+${snap.waterProduced} / -${snap.waterConsumed})${UI_STRINGS.resources.water.tooltipSuffix}`}
              onAddClick={() => setShopOpen(true)}
            />
          </div>

          <div className="hud-status-pills">
            <span
              title={redundancyTooltip}
              className={`status-chip ${
                snap.metrics.redundancyState === 'redundant'
                  ? 'ok'
                  : snap.metrics.redundancyState === 'spof'
                    ? 'warn'
                    : ''
              }`}
            >
              {redundancyLabel} · {UI_STRINGS.status.storageEff} {snap.metrics.cacheHitRatio}%
            </span>
            <span className="status-chip" title={UI_STRINGS.tooltips.moodChip}>
              {UI_STRINGS.status.mood} {snap.morale}%
            </span>
            {snap.isHungry && (
              <span className="status-chip danger" title="Food ran out! Build a Farm near water right away.">
                {UI_STRINGS.status.hungry}
              </span>
            )}
            {snap.foodWasted > 0 && (
              <span className="status-chip warn" title="Food storage overflowed! Build a Granary to save surplus.">
                {UI_STRINGS.status.spoiled} {snap.foodWasted}
              </span>
            )}
            {snap.phase >= 2 && snap.phase < 4 && (
              <span
                title={UI_STRINGS.tooltips.stormChip}
                className={`status-chip ${
                  snap.surgeState === 'active'
                    ? 'danger'
                    : snap.surgeState === 'warning'
                      ? 'warn'
                      : ''
                }`}
              >
                {snap.surgeState === 'active'
                  ? `${UI_STRINGS.status.stormNow} ${snap.surgeCountdownSeconds}s`
                  : snap.surgeState === 'warning'
                    ? `${UI_STRINGS.status.stormSoon} ${snap.surgeCountdownSeconds}s!`
                    : `${UI_STRINGS.status.stormCalm} ${snap.surgeCountdownSeconds}s`}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* ==================== MIDDLE ROW: COMPACT TOASTS ONLY (OPEN VIEWPORT) ==================== */}
      <div className="hud-mid-row">
        <div className="hud-left-stack">
          <div className="hud-toasts">
            {sim.toasts.slice(0, 2).map((t) => (
              <div key={t.id} className={`hud-toast ${t.tone}`}>
                <strong>{t.title}</strong> — {t.detail}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ==================== BOTTOM: FLOATING OBJECT ACTION ROW + THUMB CORNERS ==================== */}
      <div className="hud-bottom-area">
        {/* Live Placement Ghost Banner */}
        {buildMode && (
          <div className={`placement-banner ${hoverValidation && !hoverValidation.valid ? 'invalid' : ''}`}>
            <span>
              <strong>{getBuildingCopy(buildMode).shortName}</strong>
              {hoverValidation
                ? ` · ${UI_STRINGS.regions[hoverValidation.region].name} (${hoverValidation.elevation}m) — ${
                    hoverValidation.valid
                      ? hoverValidation.terrainBonuses.length > 0
                        ? hoverValidation.terrainBonuses.join(' · ')
                        : UI_STRINGS.placement.tapToPlace
                      : hoverValidation.reasons.join(' · ')
                  }`
                : ` · ${UI_STRINGS.placement.hoverPrompt}`}
            </span>
            <Button
              variant="red"
              size="sm"
              title={UI_STRINGS.tooltips.cancel}
              onClick={() => onSelectBuildMode(null)}
            >
              {UI_STRINGS.buttons.cancel}
            </Button>
          </div>
        )}

        {/* Floating Row of Icon Buttons Next to Selected Object */}
        {!buildMode && (selBuilding || selUnit || selNode) && (
          <Panel tone="stone" className="floating-object-bar">
            <div className="floating-object-bar">
              <span className="floating-object-label">
                {selBuilding ? getBuildingCopy(selBuilding.blueprintId).name : selUnit?.name ?? selNode?.name}
              </span>

              {selBuilding && (
                <>
                  <Button
                    variant={selBuilding.state === 'damaged' ? 'red' : 'green'}
                    size="sm"
                    badge={selBuilding.state === 'damaged' || selBuilding.state === 'dormant' ? '!' : null}
                    title={
                      selBuilding.state === 'dormant'
                        ? UI_STRINGS.tooltips.startObject
                        : selBuilding.state === 'damaged'
                          ? UI_STRINGS.tooltips.fixObject
                          : selBuilding.state === 'constructing'
                            ? UI_STRINGS.tooltips.helpBuild
                            : UI_STRINGS.tooltips.goHere
                    }
                    onClick={() => {
                      sim.commandInteractBuilding('hero-1', selBuilding.id);
                      onTriggerUiRefresh();
                    }}
                  >
                    {selBuilding.state === 'dormant'
                      ? UI_STRINGS.buttons.start
                      : selBuilding.state === 'damaged'
                        ? UI_STRINGS.buttons.fix
                        : selBuilding.state === 'constructing'
                          ? UI_STRINGS.buttons.helpBuild
                          : UI_STRINGS.buttons.goHere}
                  </Button>
                  <Button
                    variant="blue"
                    size="sm"
                    title={UI_STRINGS.tooltips.details}
                    onClick={() => setInfoOpen(true)}
                  >
                    {UI_STRINGS.buttons.details}
                  </Button>
                </>
              )}

              {selUnit && (
                <>
                  <Button
                    variant="green"
                    size="sm"
                    title={UI_STRINGS.tooltips.find}
                    onClick={() => onFocusCoords(selUnit.x, selUnit.z, 19)}
                  >
                    {UI_STRINGS.buttons.find}
                  </Button>
                  {!selUnit.isHero && (
                    <Button
                      variant="blue"
                      size="sm"
                      title={UI_STRINGS.tooltips.autoWork}
                      onClick={() => {
                        selUnit.autoAssign = true;
                        selUnit.task = 'idle';
                        onTriggerUiRefresh();
                      }}
                    >
                      {UI_STRINGS.buttons.autoWork}
                    </Button>
                  )}
                  <Button
                    variant="blue"
                    size="sm"
                    title={UI_STRINGS.tooltips.details}
                    onClick={() => setInfoOpen(true)}
                  >
                    {UI_STRINGS.buttons.details}
                  </Button>
                </>
              )}

              {selNode && (
                <>
                  {selNode.amount > 0 && (
                    <>
                      <Button
                        variant="green"
                        size="sm"
                        title={UI_STRINGS.tooltips.gather}
                        onClick={() => {
                          sim.commandSalvage('hero-1', selNode.id);
                          onTriggerUiRefresh();
                        }}
                      >
                        {UI_STRINGS.buttons.gather}
                      </Button>
                      <Button
                        variant="gold"
                        size="sm"
                        title={UI_STRINGS.tooltips.sendCrew}
                        onClick={() => {
                          sim.assignIdleToSalvage(selNode.kind);
                          onTriggerUiRefresh();
                        }}
                      >
                        {UI_STRINGS.buttons.sendCrew}
                      </Button>
                    </>
                  )}
                  <Button
                    variant="blue"
                    size="sm"
                    title={UI_STRINGS.tooltips.details}
                    onClick={() => setInfoOpen(true)}
                  >
                    {UI_STRINGS.buttons.details}
                  </Button>
                </>
              )}
            </div>
          </Panel>
        )}

        {/* Bottom Thumb-Sized Corner Action Clusters */}
        <div className="hud-bottom-corners">
          {/* Bottom-Left: Simulation Speed & Pause */}
          <div className="corner-actions">
            <Button
              variant={snap.paused ? 'gold' : 'blue'}
              size="md"
              title={UI_STRINGS.tooltips.pauseToggle}
              onClick={() => {
                sim.paused = !sim.paused;
                onTriggerUiRefresh();
              }}
            >
              {snap.paused ? UI_STRINGS.buttons.play : UI_STRINGS.buttons.pause}
            </Button>
            <Button
              variant="blue"
              size="md"
              title={UI_STRINGS.tooltips.speedToggle}
              onClick={() => {
                const next = snap.simSpeed === 1 ? 2 : snap.simSpeed === 2 ? 3 : 1;
                sim.simSpeed = next;
                onTriggerUiRefresh();
              }}
            >
              {`${snap.simSpeed}${UI_STRINGS.buttons.speedSuffix}`}
            </Button>
          </div>

          {/* Bottom-Right: Shop (Gold + Red Badge) & Settings (Blue) */}
          <div className="corner-actions">
            <Button
              variant="gold"
              size="lg"
              sound="open"
              title={UI_STRINGS.tooltips.buildShop}
              badge={affordableCount > 0 ? affordableCount : null}
              onClick={() => setShopOpen(true)}
            >
              <IconShop />
              <span>{UI_STRINGS.buttons.build}</span>
            </Button>
            <Button
              variant="blue"
              size="icon"
              sound="open"
              aria-label={UI_STRINGS.popups.settingsTitle}
              title={UI_STRINGS.tooltips.settings}
              onClick={() => setSettingsOpen(true)}
            >
              <IconGear />
            </Button>
          </div>
        </div>
      </div>

      {/* ==================== GOALS & MAP JUMPS POPUP ==================== */}
      <Popup open={tasksOpen} title={UI_STRINGS.popups.goalsTitle} tone="wood" onClose={() => setTasksOpen(false)}>
        <Panel tone="parchment">
          <div className="settings-stack">
            <div className="shop-item-title">{snap.phaseTitle}</div>
            <div className="shop-item-desc">{snap.phaseSubtitle}</div>

            <div className="obj-list">
              {snap.objectives.map((o) => (
                <div
                  key={o.id}
                  className={`obj-row ${o.done ? 'done' : ''}`}
                  style={{
                    background: o.done ? 'rgba(53, 162, 27, 0.16)' : 'rgba(89, 53, 32, 0.12)',
                    color: '#3A2214',
                    borderColor: o.done ? '#35A21B' : '#967042',
                  }}
                >
                  <span>
                    {o.done ? '✓' : '○'} {o.label}
                  </span>
                  <strong>{o.progressText}</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {hub?.state === 'dormant' && (
                <Button
                  variant="green"
                  size="sm"
                  badge="!"
                  title={UI_STRINGS.tooltips.startHub}
                  onClick={() => {
                    sim.bootCentralHubInstantOrCommand(true);
                    setTasksOpen(false);
                    onFocusCoords(hub.x, hub.z, 17);
                    onTriggerUiRefresh();
                  }}
                >
                  {UI_STRINGS.buttons.startHub}
                </Button>
              )}

              {damagedCount > 0 && (
                <Button
                  variant="red"
                  size="sm"
                  badge={damagedCount}
                  title={UI_STRINGS.tooltips.fixAll}
                  onClick={() => {
                    sim.repairAllWithCrew();
                    setTasksOpen(false);
                    onTriggerUiRefresh();
                  }}
                >
                  {UI_STRINGS.buttons.fixAll}
                </Button>
              )}

              {snap.broadcastReady && (
                <Button
                  variant="gold"
                  size="sm"
                  badge="★"
                  title={UI_STRINGS.tooltips.sendSignal}
                  onClick={() => {
                    sim.triggerRebootBroadcast();
                    setTasksOpen(false);
                    onFocusCoords(-6, -98, 13);
                    onTriggerUiRefresh();
                  }}
                >
                  {UI_STRINGS.buttons.sendSignal}
                </Button>
              )}
            </div>

            <div className="shop-item-desc" style={{ paddingTop: 4 }}>
              <strong>{UI_STRINGS.details.jumpHeading}</strong>
            </div>
            <div className="region-chips-row">
              {(
                [
                  'central-valley',
                  'old-city',
                  'industrial-basin',
                  'dry-gorge',
                  'south-frontier',
                  'north-plateau',
                ] as const
              ).map((id) => {
                const meta = REGION_METADATA[id];
                const regLabel = UI_STRINGS.regions[id];
                return (
                  <Button
                    key={id}
                    variant="blue"
                    size="sm"
                    title={`Move camera to ${regLabel.name}.`}
                    onClick={() => {
                      setTasksOpen(false);
                      onFocusCoords(meta.centerX, meta.centerZ, 13);
                    }}
                  >
                    {regLabel.chip}
                  </Button>
                );
              })}
            </div>
          </div>
        </Panel>
      </Popup>

      {/* ==================== BUILD POPUP ==================== */}
      <Popup open={shopOpen} title={UI_STRINGS.popups.buildTitle} tone="wood" onClose={() => setShopOpen(false)}>
        <div className="shop-grid">
          {BUILDABLE_BLUEPRINTS.map((bp) => {
            const locked = bp.unlockedAtPhase > snap.phase;
            const affordable = sim.canAfford(bp.cost);
            const builtCount = sim.buildings.filter((b) => b.blueprintId === bp.id).length;
            return (
              <ShopCard
                key={bp.id}
                blueprint={bp}
                builtCount={builtCount}
                locked={locked}
                affordable={affordable}
                onBuild={() => {
                  onSelectBuildMode(bp.id);
                  setShopOpen(false);
                }}
              />
            );
          })}
        </div>
      </Popup>

      {/* ==================== OBJECT DETAILS POPUP ==================== */}
      <Popup
        open={infoOpen && Boolean(selBuilding || selUnit || selNode)}
        title={
          selBuilding
            ? getBuildingCopy(selBuilding.blueprintId).name
            : selUnit?.name ?? selNode?.name ?? UI_STRINGS.popups.detailsFallbackTitle
        }
        tone="wood"
        onClose={() => setInfoOpen(false)}
      >
        <Panel tone="parchment">
          {selBuilding && (
            <div className="settings-stack">
              <div className="shop-item-desc">
                <strong>{UI_STRINGS.details.area}:</strong> {UI_STRINGS.regions[selBuilding.region].name} ({UI_STRINGS.details.height}{' '}
                {selBuilding.elevation.toFixed(1)} m)
              </div>
              <div className="shop-item-desc">
                <strong>{UI_STRINGS.details.state}:</strong> {selBuilding.statusReason}
              </div>
              <div className="shop-item-desc">
                <strong>{UI_STRINGS.details.health}:</strong> {Math.round(selBuilding.integrity)}% ·{' '}
                <strong>{UI_STRINGS.details.type}:</strong> {getBuildingCopy(selBuilding.blueprintId).tag}
              </div>
              <div className="shop-item-desc">{getBuildingCopy(selBuilding.blueprintId).description}</div>
              {selBuilding.synergyTags.length > 0 && (
                <div className="shop-item-desc">
                  <strong>{UI_STRINGS.details.bonuses}:</strong> {selBuilding.synergyTags.join(' · ')}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <Button
                  variant="green"
                  size="sm"
                  title={UI_STRINGS.tooltips.goHere}
                  onClick={() => {
                    sim.commandInteractBuilding('hero-1', selBuilding.id);
                    setInfoOpen(false);
                    onTriggerUiRefresh();
                  }}
                >
                  {UI_STRINGS.buttons.goHere}
                </Button>
              </div>
            </div>
          )}

          {selUnit && (
            <div className="settings-stack">
              <div className="shop-item-desc">
                <strong>{UI_STRINGS.details.type}:</strong> {selUnit.role}
              </div>
              <div className="shop-item-desc">
                <strong>{UI_STRINGS.details.task}:</strong> {selUnit.statusText}
              </div>
              {selUnit.carriedKind && (
                <div className="shop-item-desc">
                  <strong>{UI_STRINGS.details.carrying}:</strong> {selUnit.carriedAmount} {selUnit.carriedKind}
                </div>
              )}
              <div className="shop-item-desc">{UI_STRINGS.details.unitControls}</div>
            </div>
          )}

          {selNode && (
            <div className="settings-stack">
              <div className="shop-item-desc">
                <strong>{UI_STRINGS.details.supply}:</strong> {selNode.kind.toUpperCase()} ({selNode.amount}/
                {selNode.maxAmount})
              </div>
              {selNode.growthStage && (
                <div className="shop-item-desc">
                  <strong>{UI_STRINGS.details.stageLabel}:</strong>{' '}
                  {UI_STRINGS.details.treeStages[selNode.growthStage]}
                  {selNode.regrowProgress !== undefined
                    ? ` (${Math.round(selNode.regrowProgress * 100)}%)`
                    : ''}
                </div>
              )}
              <div className="shop-item-desc">
                <strong>{UI_STRINGS.details.area}:</strong> {UI_STRINGS.regions[selNode.region].name}
              </div>
              <div className="shop-item-desc">{selNode.storyNote}</div>
            </div>
          )}
        </Panel>
      </Popup>

      {/* ==================== SETTINGS & AUDIO POPUP ==================== */}
      <Popup open={settingsOpen} title={UI_STRINGS.popups.settingsTitle} tone="wood" onClose={() => setSettingsOpen(false)}>
        <Panel tone="parchment">
          <div className="settings-stack">
            <div className="settings-row">
              <span>{UI_STRINGS.settings.soundEffects}</span>
              <Button
                variant={audioCfg.sfxEnabled ? 'green' : 'red'}
                size="sm"
                title="Turn button and world sound effects on or off."
                onClick={() => setAudioCfg(setAudioSettings({ sfxEnabled: !audioCfg.sfxEnabled }))}
              >
                {audioCfg.sfxEnabled ? UI_STRINGS.buttons.on : UI_STRINGS.buttons.muted}
              </Button>
            </div>

            <div className="settings-row">
              <span>
                {UI_STRINGS.settings.volume} ({Math.round(audioCfg.sfxVolume * 100)}%)
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(audioCfg.sfxVolume * 100)}
                className="settings-slider"
                onChange={(e) =>
                  setAudioCfg(setAudioSettings({ sfxVolume: Number(e.target.value) / 100 }))
                }
              />
            </div>

            <div className="settings-row">
              <span>{UI_STRINGS.settings.graphics}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {(['low', 'medium', 'high'] as const).map((q) => (
                  <Button
                    key={q}
                    variant={qualityPreset === q ? 'gold' : 'blue'}
                    size="sm"
                    title={`Use ${q} visual detail settings.`}
                    onClick={() => onSetQuality(q)}
                  >
                    {q.toUpperCase()}
                  </Button>
                ))}
              </div>
            </div>

            <div className="settings-row" style={{ paddingTop: 6 }}>
              <Button
                variant="red"
                size="sm"
                title="Reset the town and start a brand new game."
                onClick={() => {
                  setSettingsOpen(false);
                  onRestart();
                }}
              >
                {UI_STRINGS.buttons.startOver}
              </Button>
              <Button
                variant="blue"
                size="sm"
                title="Switch to the 3D model and asset viewer."
                onClick={onExitToPreviewer}
              >
                {UI_STRINGS.buttons.modelViewer}
              </Button>
            </div>
          </div>
        </Panel>
      </Popup>

      {/* ==================== VICTORY POPUP ==================== */}
      <Popup
        open={snap.phase === 4 && !victoryDismissed}
        title={UI_STRINGS.popups.victoryTitle}
        tone="wood"
        onClose={onDismissVictory}
      >
        <Panel tone="parchment">
          <div className="shop-item-desc">{UI_STRINGS.victory.summary}</div>
          <div className="victory-stats-grid">
            <div className="victory-stat-box">
              {UI_STRINGS.victory.cityScore}: <strong>{snap.metrics.modularityScore} / 100</strong>
            </div>
            <div className="victory-stat-box">
              {UI_STRINGS.victory.powerSafety}: <strong>{redundancyLabel}</strong>
            </div>
            <div className="victory-stat-box">
              {UI_STRINGS.victory.storageEfficiency}: <strong>{snap.metrics.cacheHitRatio}%</strong>
            </div>
            <div className="victory-stat-box">
              {UI_STRINGS.victory.areasLinked}: <strong>{snap.metrics.regionsConnected.length} / 5</strong>
            </div>
            <div className="victory-stat-box">
              {UI_STRINGS.victory.stormsSurvived}: <strong>{snap.surgesSurvived}</strong>
            </div>
            <div className="victory-stat-box">
              {UI_STRINGS.victory.powerOutages}: <strong>{snap.blackoutCount}</strong>
            </div>
          </div>

          {notesOpen && (
            <div
              className="shop-item-desc"
              style={{
                background: 'rgba(89, 53, 32, 0.12)',
                border: '1px solid #967042',
                borderRadius: 10,
                padding: '8px 10px',
                marginBottom: 8,
              }}
            >
              <strong>{UI_STRINGS.victory.engineerNotesTitle}:</strong> {UI_STRINGS.victory.engineerNotesBody}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Button
              variant="gold"
              size="sm"
              title="Optional engineering terms behind how the town systems work."
              onClick={() => setNotesOpen((prev) => !prev)}
            >
              {UI_STRINGS.buttons.engineerNotes}
            </Button>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button variant="blue" size="sm" onClick={onRestart}>
                {UI_STRINGS.buttons.playAgain}
              </Button>
              <Button variant="green" size="sm" onClick={onDismissVictory}>
                {UI_STRINGS.buttons.keepPlaying}
              </Button>
            </div>
          </div>
        </Panel>
      </Popup>
    </div>
  );
}
