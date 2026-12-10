import { Suspense, useCallback, useMemo, useRef } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { OrthographicCamera } from '@react-three/drei';
import * as THREE from 'three';
import { RebootLightingRig } from '../../render/lighting';
import { GRAPHICS_PRESETS } from '../../style/graphicsPresets';
import { getPaletteHex } from '../../style/tokens';
import { STYLE_TOKENS } from '../../style/tokens';
import { RebootWorldMap, type GroundEvents } from '../../world/RebootWorldMap';
import { play, updateAmbience } from '../audio/sfx';
import { handleGameEvents } from '../events';
import { PROFESSION_TOOL } from '../sim/defs';
import type { EntityRef } from '../sim/types';
import { TICK_SECONDS, type GameWorld } from '../sim/world';
import { useGame } from '../store';
import { closeTerminal } from '../ui/actions';
import { BuildingView } from './Buildings';
import { CharacterAgent } from './Characters';
import { MachineView } from './Machines';
import { ASSETS } from './models';
import { NodeView } from './Nodes';
import { RoverView, ScoutTruckView } from './Rover';
import {
  DependencyLinks,
  EnableClipping,
  ExplorationBeacons,
  FogOfWar,
  LabelTap,
  MachinePath,
  ObjectiveMarker,
  OrderMarker,
  PlacementGhost,
  RewindGhost,
  SelectionRing,
} from './Overlays';
import { RtsCamera } from './RtsCamera';
import { Vfx } from './Vfx';

/** Game-time multiplier while the ⏭ button fast-forwards to night or morning. */
const SKIP_SPEED = 60;

/**
 * Why fast-forward should stop now: '' when the target time is reached (no message),
 * a short message when something important happened, or null to keep going.
 */
function skipStopReason(world: GameWorld, target: 'night' | 'morning'): string | null {
  if (world.skipInterrupt !== null) {
    const r = world.skipInterrupt;
    world.skipInterrupt = null;
    return r;
  }
  const h = world.clockHours;
  if (target === 'night' && (h >= 20 || h < 5)) return '';
  if (target === 'morning' && h >= 6 && h < 17) return '';
  return null;
}

/** Advances the simulation at a fixed 20 Hz and pushes events and HUD refreshes to the UI. */
function SimDriver({ world }: { world: GameWorld }) {
  const acc = useRef(0);
  const hud = useRef(0);
  useFrame((_, rawDelta) => {
    const st = useGame.getState();
    const delta = Math.min(rawDelta, 0.1);
    const blocking = st.panel === 'pause' || st.screen !== 'game';
    let events: ReturnType<GameWorld['drainEvents']> = [];
    if (!blocking && !world.paused) {
      // "Skip to night / morning" runs the camp fast (everything keeps eating, growing and hauling) instead of jumping.
      const skipping = st.skipTo !== null;
      const speed = skipping ? SKIP_SPEED : st.speed;
      world.roverSpeedScale = 1 / Math.max(1, speed);
      acc.current += delta * speed;
      let n = 0;
      const cap = skipping ? 26 : 12;
      while (acc.current >= TICK_SECONDS && n < cap) {
        world.tick(TICK_SECONDS);
        acc.current -= TICK_SECONDS;
        n += 1;
        if (skipping) {
          const reason = skipStopReason(world, st.skipTo!);
          if (reason !== null) {
            acc.current = 0;
            useGame.setState({ skipTo: null });
            if (reason) st.toast(reason, 'warn');
            break;
          }
        }
      }
      if (n >= cap) acc.current = 0;
    }
    events = events.concat(world.drainEvents());
    if (events.length > 0) handleGameEvents(world, events);
    hud.current += delta;
    if (hud.current > 0.2 || events.length > 0) {
      hud.current = 0;
      const view = st.director?.view(world);
      useGame.setState({ version: st.version + 1, objectiveTarget: view?.target ?? null });
      const genOn = world.buildings.some((b) => b.type === 'generator' && b.state === 'operational');
      updateAmbience(world.clockHours, genOn);
    }
    if (st.cinematic && (performance.now() - st.cinematic.started) / 1000 > st.cinematic.duration) {
      useGame.setState({ cinematic: null });
    }
  });
  return null;
}

function GameEntities({
  world,
  focusRef,
}: {
  world: GameWorld;
  focusRef: React.MutableRefObject<THREE.Vector3>;
}) {
  const version = useGame((s) => s.version);
  const set = useGame((s) => s.set);
  // Re-render lists when entity counts change (cheap: counts only).
  const key = `${world.buildings.length}:${world.settlers.length}:${world.machines.length}:${world.nodes.length}`;
  void key;

  const select = useCallback(
    (ref: EntityRef) => (e: ThreeEvent<MouseEvent>) => {
      if (e.button !== 0 || e.delta > 6) return;
      e.stopPropagation();
      const st = useGame.getState();
      if (st.placing) return;
      const openSameMachine = ref.kind === 'machine' && st.terminalMachineId === ref.id;
      const openSameBuilding = ref.kind === 'building' && st.terminalBuildingId === ref.id;
      if ((st.terminalMachineId || st.terminalBuildingId) && !openSameMachine && !openSameBuilding) {
        closeTerminal(ref);
      } else {
        set({ selection: ref });
      }
      play('select');
    },
    [set],
  );
  const order = useCallback(
    (ref: EntityRef) => (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      e.nativeEvent.preventDefault();
      if (useGame.getState().placing) return;
      world.heroInteract(ref);
      const p = world.entityPosition(ref);
      if (p)
        useGame.setState({
          lastOrder: { x: p.x, z: p.z, at: performance.now(), color: getPaletteHex('safety-amber') },
        });
    },
    [world],
  );

  void version;
  return (
    <>
      {world.buildings.map((b) => (
        <Suspense key={b.id} fallback={null}>
          <BuildingView
            b={b}
            outline={useGame.getState().settings.quality !== 'low'}
            getHour={() => world.clockHours}
            focusRef={focusRef}
            onClick={select({ kind: 'building', id: b.id })}
            onContextMenu={order({ kind: 'building', id: b.id })}
          />
        </Suspense>
      ))}
      {world.nodes.map((n) => (
        <NodeView
          key={n.id}
          n={n}
          onClick={select({ kind: 'node', id: n.id })}
          onContextMenu={order({ kind: 'node', id: n.id })}
        />
      ))}
      {world.machines.map((m) => (
        <MachineView
          key={m.id}
          m={m}
          getHour={() => world.clockHours}
          onClick={select({ kind: 'machine', id: m.id })}
          onContextMenu={order({ kind: 'machine', id: m.id })}
        />
      ))}
      <Suspense fallback={null}>
        <RoverView
          world={world}
          outline={useGame.getState().settings.quality !== 'low'}
          onClick={select({ kind: 'rover', id: 'rover' })}
          onContextMenu={order({ kind: 'rover', id: 'rover' })}
        />
      </Suspense>
      {!world.rover.mounted && (
        <CharacterAgent
          entity={world.hero}
          modelId="p3-programmer-hero"
          outline
          isHero
          getHour={() => world.clockHours}
          onClick={select({ kind: 'hero', id: 'hero' })}
        />
      )}
      <ScoutTruckView world={world} />
      {world.settlers.map((s) => (
        <Suspense key={s.id} fallback={null}>
          <CharacterAgent
            entity={s}
            modelId={s.model}
            toolPart={s.canWork ? PROFESSION_TOOL[s.profession] : null}
            torch={s.profession === 'scout'}
            hidden={
              s.profession === 'scout'
                ? () => world.scoutVehicle && world.scoutTrip?.settlerId === s.id
                : undefined
            }
            getHour={() => world.clockHours}
            outline={useGame.getState().settings.quality !== 'low'}
            onClick={select({ kind: 'settler', id: s.id })}
            onContextMenu={order({ kind: 'settler', id: s.id })}
          />
        </Suspense>
      ))}
    </>
  );
}

export function GameCanvas({ world }: { world: GameWorld }) {
  const quality = useGame((s) => s.settings.quality);
  const reducedMotion = useGame((s) => s.settings.reducedMotion);
  // The title backdrop shows the valley itself: no fog of war or gameplay markers.
  const playing = useGame((s) => s.screen === 'game');
  const q = GRAPHICS_PRESETS[quality];
  const focusRef = useRef(new THREE.Vector3(world.hero.x, 0, world.hero.z));

  const groundEvents = useMemo<GroundEvents>(
    () => ({
      onPointerMove: (e) => {
        useGame.setState({ pointer: { x: e.point.x, z: e.point.z } });
      },
      onPointerDown: (e) => {
        const st = useGame.getState();
        if (e.button === 0) {
          if (st.placing) {
            e.stopPropagation();
            const x = Math.round(e.point.x);
            const z = Math.round(e.point.z);
            if (st.placing.moveId) {
              const moved = world.moveBuilding(st.placing.moveId, x, z, st.placing.rot);
              if (!moved.ok) {
                st.toast(moved.reason ?? "Can't move building here.", 'warn');
                play('error');
              } else {
                useGame.setState({ placing: null, selection: { kind: 'building', id: st.placing.moveId } });
                play('order');
              }
              return;
            }
            const placed = world.placeConstruction(st.placing.type, x, z, st.placing.rot);
            if (!placed) {
              const why = world.canPlace(st.placing.type, x, z, st.placing.rot).reason;
              st.toast(why ?? "Can't build here.", 'warn');
              play('error');
            } else if (!e.nativeEvent.shiftKey) {
              useGame.setState({ placing: null, selection: { kind: 'building', id: placed.id } });
            }
            return;
          }
        }
      },
      onClick: (e) => {
        if (e.button !== 0 || e.delta > 6) return;
        const st = useGame.getState();
        if (st.placing) return;
        closeTerminal(null);
      },
      onContextMenu: (e) => {
        e.nativeEvent.preventDefault();
        const st = useGame.getState();
        if (st.placing) {
          useGame.setState({ placing: null });
          return;
        }
        world.heroMoveTo(e.point.x, e.point.z);
        useGame.setState({
          lastOrder: { x: e.point.x, z: e.point.z, at: performance.now(), color: getPaletteHex('tech-cyan') },
        });
      },
    }),
    [world],
  );

  return (
    <Canvas
      shadows={{ type: q.softShadows ? THREE.PCFShadowMap : THREE.BasicShadowMap }}
      dpr={q.dpr}
      onContextMenu={(e) => e.preventDefault()}
      gl={{
        antialias: quality !== 'low',
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: STYLE_TOKENS.lighting.exposure,
      }}
    >
      <OrthographicCamera makeDefault position={[180, 180, 180]} zoom={20} near={0.1} far={1200} />
      <RtsCamera focusRef={focusRef} />
      <EnableClipping />
      <RebootLightingRig
        shadowExtent={q.shadowExtent}
        shadowMapSize={q.shadowMapSize}
        enableHorizonFog
        shadowFocusRef={focusRef}
        getHour={() => world.clockHours}
      />
      <SimDriver world={world} />
      <Suspense fallback={null}>
        <RebootWorldMap
          showOutline={q.outlineScope !== 'none'}
          qualityConfig={q}
          focusPosRef={focusRef}
          natureTreesUrl={ASSETS.environment.natureTrees}
          natureRocksUrl={ASSETS.environment.natureRocks}
          groundEvents={groundEvents}
        />
        <GameEntities world={world} focusRef={focusRef} />
        <SelectionRing world={world} />
        {playing && (
          <>
            <ObjectiveMarker world={world} />
            <OrderMarker />
            <MachinePath world={world} />
            <DependencyLinks world={world} />
            <ExplorationBeacons world={world} />
            <FogOfWar world={world} />
          </>
        )}
        <PlacementGhost world={world} />
        <RewindGhost world={world} />
        <LabelTap />
        <Vfx world={world} reducedMotion={reducedMotion} />
      </Suspense>
    </Canvas>
  );
}
