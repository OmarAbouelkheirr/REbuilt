import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RebootGameSim } from '../sim/game/gameEngine';
import type { BuildingBlueprintId } from '../sim/game/types';
import { resolveInitialGraphicsPreset, type GraphicsQualityPreset } from '../style/graphicsPresets';
import { sampleWorldHeight } from '../world/mapTerrain';
import { GameHud } from './GameHud';
import { GameScene, type GameSelection } from './GameScene';
import { buildGameWorldContext } from './worldAdapter';
import './game.css';

export function GameApp({ onExitToPreviewer }: { onExitToPreviewer?: () => void }) {
  const [runSeed, setRunSeed] = useState(1);
  const sim = useMemo(() => {
    void runSeed;
    const { walkGrid, query, initialNatureNodes } = buildGameWorldContext();
    return new RebootGameSim(walkGrid, query, initialNatureNodes);
  }, [runSeed]);

  const [, setUiTick] = useState(0);
  const refreshUi = useCallback(() => setUiTick((t) => t + 1), []);

  const [buildMode, setBuildMode] = useState<BuildingBlueprintId | null>(null);
  const [hoverGround, setHoverGround] = useState<{ x: number; z: number } | null>(null);
  const [selection, setSelection] = useState<GameSelection>({ kind: 'unit', id: 'hero-1' });
  const [focusTarget, setFocusTarget] = useState<{ x: number; z: number; zoom?: number; ts: number } | null>(
    null,
  );
  const [victoryDismissed, setVictoryDismissed] = useState(false);
  const [qualityPreset, setQualityPreset] = useState<GraphicsQualityPreset>(resolveInitialGraphicsPreset);
  const pulsesRef = useRef<Array<{ x: number; y: number; z: number; createdAt: number; color: string }>>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        setBuildMode(null);
      } else if (e.key === ' ') {
        e.preventDefault();
        sim.paused = !sim.paused;
        refreshUi();
      } else if (e.key === '1') {
        sim.simSpeed = 1;
        refreshUi();
      } else if (e.key === '2') {
        sim.simSpeed = 2;
        refreshUi();
      } else if (e.key === '3') {
        sim.simSpeed = 3;
        refreshUi();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sim, refreshUi]);

  const snap = sim.getSnapshot();

  const hoverValidation = useMemo(() => {
    if (!buildMode || !hoverGround) return null;
    return sim.validatePlacement(buildMode, hoverGround.x, hoverGround.z);
  }, [sim, buildMode, hoverGround]);

  const addPulse = useCallback((x: number, z: number, color: string) => {
    pulsesRef.current.push({
      x,
      y: sampleWorldHeight(x, z),
      z,
      createdAt: performance.now() / 1000,
      color,
    });
    if (pulsesRef.current.length > 10) pulsesRef.current.shift();
  }, []);

  const handlePlaceAt = useCallback(
    (x: number, z: number) => {
      if (!buildMode) return;
      const placed = sim.placeBuilding(buildMode, x, z);
      if (placed) {
        addPulse(placed.x, placed.z, '#4FB373');
        setSelection({ kind: 'building', id: placed.id });
        setBuildMode(null);
        refreshUi();
      } else {
        addPulse(x, z, '#D94A4A');
      }
    },
    [buildMode, sim, addPulse, refreshUi],
  );

  const activeUnitId = selection?.kind === 'unit' ? selection.id : 'hero-1';

  const handleContextGround = useCallback(
    (x: number, z: number, shift: boolean) => {
      if (buildMode) {
        setBuildMode(null);
        return;
      }
      if (sim.commandMove(activeUnitId, x, z, shift)) {
        addPulse(x, z, '#4FD1E5');
        refreshUi();
      }
    },
    [buildMode, sim, activeUnitId, addPulse, refreshUi],
  );

  const handleContextBuilding = useCallback(
    (buildingId: string) => {
      if (buildMode) {
        setBuildMode(null);
        return;
      }
      const b = sim.getBuilding(buildingId);
      if (!b) return;
      if (sim.commandInteractBuilding(activeUnitId, buildingId)) {
        addPulse(b.x, b.z, '#E09F2D');
        refreshUi();
      }
    },
    [buildMode, sim, activeUnitId, addPulse, refreshUi],
  );

  const handleContextNode = useCallback(
    (nodeId: string) => {
      if (buildMode) {
        setBuildMode(null);
        return;
      }
      const n = sim.getSalvageNode(nodeId);
      if (!n) return;
      if (sim.commandSalvage(activeUnitId, nodeId)) {
        addPulse(n.x, n.z, '#4FB373');
        refreshUi();
      }
    },
    [buildMode, sim, activeUnitId, addPulse, refreshUi],
  );

  const handleSetQuality = useCallback((q: GraphicsQualityPreset) => {
    setQualityPreset(q);
    try {
      window.localStorage.setItem('reboot-quality-preset', q);
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleExit = useCallback(() => {
    if (onExitToPreviewer) {
      onExitToPreviewer();
    } else {
      window.location.search = '';
    }
  }, [onExitToPreviewer]);

  return (
    <div className="reboot-game-root">
      <div className="game-canvas-wrap">
        <GameScene
          sim={sim}
          qualityPreset={qualityPreset}
          showOutline
          buildMode={buildMode}
          hoverGround={hoverGround}
          hoverValidation={hoverValidation}
          selection={selection}
          broadcastActive={snap.phase === 4}
          focusTarget={focusTarget}
          pulsesRef={pulsesRef}
          onHoverGround={setHoverGround}
          onPlaceAt={handlePlaceAt}
          onSelect={setSelection}
          onContextGround={handleContextGround}
          onContextBuilding={handleContextBuilding}
          onContextNode={handleContextNode}
          onTickUi={refreshUi}
        />
      </div>

      <GameHud
        sim={sim}
        snap={snap}
        buildMode={buildMode}
        hoverValidation={hoverValidation}
        selection={selection}
        qualityPreset={qualityPreset}
        victoryDismissed={victoryDismissed}
        onSelectBuildMode={setBuildMode}
        onFocusCoords={(x, z, zoom) => setFocusTarget({ x, z, zoom, ts: Date.now() })}
        onSetQuality={handleSetQuality}
        onDismissVictory={() => setVictoryDismissed(true)}
        onRestart={() => {
          setVictoryDismissed(false);
          setBuildMode(null);
          setSelection({ kind: 'unit', id: 'hero-1' });
          setRunSeed((s) => s + 1);
        }}
        onExitToPreviewer={handleExit}
        onTriggerUiRefresh={refreshUi}
      />
    </div>
  );
}
