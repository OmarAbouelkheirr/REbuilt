import { Fragment, Suspense, useCallback, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrthographicCamera } from '@react-three/drei';
import * as THREE from 'three';
import { RebootLightingRig } from '../../render/lighting';
import { GRAPHICS_PRESETS } from '../../style/graphicsPresets';
import { getPaletteHex } from '../../style/tokens';
import { STYLE_TOKENS } from '../../style/tokens';
import { RebootWorldMap, type GroundEvents } from '../../world/RebootWorldMap';
import { play, updateAmbience } from '../audio/sfx';
import { t } from '../i18n';
import { translateSimText } from '../i18n/content';
import { renderHour } from '../cinematic/runtime';
import { handleGameEvents } from '../events';
import { PROFESSION_TOOL } from '../sim/defs';
import type { EntityRef } from '../sim/types';
import { TICK_SECONDS, type GameWorld } from '../sim/world';
import { useGame } from '../store';
import { closeTerminal } from '../ui/actions';
import { BuildingView } from './entities/Buildings';
import { CharacterAgent } from './entities/Characters';
import { LightPool } from './effects/lightPool';
import { MachineView } from './entities/Machines';
import { ASSETS } from './models';
import { NodeView } from './entities/Nodes';
import { RoverView, ScoutTruckView } from './entities/Rover';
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
} from './effects/Overlays';
import { CitySet } from './city/CitySet';
import { FilmSky } from './city/FilmSky';
import { FilmValley } from './city/FilmValley';
import { TitleCameraDriver } from './cameras/TitleCamera';
import { FilmClockStarter, FilmDriver } from './cameras/FilmCamera';
import { RtsCamera } from './cameras/RtsCamera';
import { Vfx } from './effects/Vfx';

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
    if (st.screen === 'journey') return;
    const delta = Math.min(rawDelta, 0.1);
    const blocking =
      st.panel === 'pause' ||
      st.panel === 'parent-report' ||
      st.screen !== 'game' ||
      st.cinematic?.kind === 'film';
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
            if (reason) st.toast(translateSimText(reason), 'warn');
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
    if (
      st.cinematic &&
      st.cinematic.kind !== 'film' &&
      (performance.now() - st.cinematic.started) / 1000 > st.cinematic.duration
    ) {
      useGame.setState({ cinematic: null });
    }
  });
  return null;
}

/** Everything GameEntities passes as props; a change here is the only reason to re-render it. */
function entityKey(world: GameWorld): string {
  const parts: string[] = [world.rover.mounted ? 'm' : 'w'];
  for (const b of world.buildings) parts.push(`b${b.id}:${b.type}:${b.state}:${b.x}:${b.z}:${b.rotDeg}`);
  for (const n of world.nodes) parts.push(`n${n.id}`);
  for (const m of world.machines) parts.push(`m${m.id}`);
  for (const st of world.settlers) parts.push(`s${st.id}:${st.model}:${st.profession}:${st.canWork ? 1 : 0}`);
  return parts.join('|');
}

function GameEntities({
  world,
  focusRef,
}: {
  world: GameWorld;
  focusRef: React.MutableRefObject<THREE.Vector3>;
}) {
  // Re-render only when the entity lists or their props change, not on every 5 Hz HUD refresh:
  // each view reads its live state in useFrame, so re-rendering hundreds of objects was wasted work.
  useGame(() => entityKey(world));
  const quality = useGame((s) => s.settings.quality);
  const set = useGame((s) => s.set);

  const select = useCallback(
    (ref: EntityRef) => (e: ThreeEvent<MouseEvent>) => {
      if (e.button !== 0 || e.delta > 6) return;
      e.stopPropagation();
      const st = useGame.getState();
      if (st.screen === 'journey') {
        set({ selection: ref });
        play('select');
        return;
      }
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
      const st = useGame.getState();
      if (st.screen === 'journey' || st.placing) return;
      world.heroInteract(ref);
      const p = world.entityPosition(ref);
      if (p)
        useGame.setState({
          lastOrder: { x: p.x, z: p.z, at: performance.now(), color: getPaletteHex('safety-amber') },
        });
    },
    [world],
  );

  void quality;
  return (
    <>
      {world.buildings.map((b) => (
        <Suspense key={b.id} fallback={null}>
          <BuildingView
            b={b}
            outline={useGame.getState().settings.quality !== 'low'}
            getHour={() => renderHour(world)}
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
          getHour={() => renderHour(world)}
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
          getHour={() => renderHour(world)}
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
            getHour={() => renderHour(world)}
            outline={useGame.getState().settings.quality !== 'low'}
            onClick={select({ kind: 'settler', id: s.id })}
            onContextMenu={order({ kind: 'settler', id: s.id })}
          />
        </Suspense>
      ))}
    </>
  );
}

/**
 * The title and film cameras take over as the default camera while they run; this hands the view
 * back to the game camera whenever neither owns it (the canvas now lives across screens).
 */
function GameCameraGuard({ cam }: { cam: React.RefObject<THREE.OrthographicCamera | null> }) {
  const set = useThree((s) => s.set);
  const get = useThree((s) => s.get);
  useFrame(() => {
    const st = useGame.getState();
    const owned = st.cinematic?.kind === 'film' || (st.screen === 'title' && !st.cinematic);
    if (!owned && cam.current && get().camera !== cam.current) set({ camera: cam.current });
  });
  return null;
}

const worldKeys = new WeakMap<GameWorld, number>();
let worldKeyCounter = 0;
/** A stable number per world, used to remount only the world's own objects when it changes. */
function worldKey(w: GameWorld): number {
  if (!worldKeys.has(w)) worldKeys.set(w, ++worldKeyCounter);
  return worldKeys.get(w)!;
}

/**
 * One canvas (and one WebGL context) for the whole session. A new world (New Game, Load, Chapter
 * select) remounts only the objects that belong to that world; terrain, sky, film set, lights and
 * every compiled shader stay, so starting a game no longer reloads the scene from scratch.
 */
export function GameCanvas({ world }: { world: GameWorld }) {
  const quality = useGame((s) => s.settings.quality);
  const reducedMotion = useGame((s) => s.settings.reducedMotion);
  // The title backdrop shows the valley itself: no fog of war or gameplay markers.
  const playing = useGame((s) => s.screen === 'game' && s.cinematic?.kind !== 'film');
  const inJourney = useGame((s) => s.screen === 'journey');
  // The opening film's city set is mounted only while the film runs (inside Suspense, so the film
  // clock waits for its models).
  const filmOn = useGame((s) => s.cinematic?.kind === 'film');
  // The title screen shows a cinematic shot of the valley at dawn (TitleCamera).
  const titleBackdrop = useGame((s) => s.screen === 'title' && !s.cinematic);
  const q = GRAPHICS_PRESETS[quality];
  const focusRef = useRef(new THREE.Vector3(world.hero.x, 0, world.hero.z));
  useEffect(() => {
    focusRef.current.set(world.hero.x, 0, world.hero.z);
  }, [world]);
  const wk = worldKey(world);
  const gameCam = useRef<THREE.OrthographicCamera>(null);

  const groundEvents = useMemo<GroundEvents>(
    () => ({
      onPointerMove: (e) => {
        useGame.setState({ pointer: { x: e.point.x, z: e.point.z } });
      },
      onPointerDown: (e) => {
        const st = useGame.getState();
        if (st.screen === 'journey') return;
        if (e.button === 0) {
          if (st.placing) {
            e.stopPropagation();
            const x = Math.round(e.point.x);
            const z = Math.round(e.point.z);
            if (st.placing.moveId) {
              const moved = world.moveBuilding(st.placing.moveId, x, z, st.placing.rot);
              if (!moved.ok) {
                st.toast(
                  moved.reason
                    ? translateSimText(moved.reason)
                    : t('scene.cantMoveHere', undefined, "Can't move building here."),
                  'warn',
                );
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
              st.toast(
                why ? translateSimText(why) : t('scene.cantBuildHere', undefined, "Can't build here."),
                'warn',
              );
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
        if (st.screen === 'journey') {
          useGame.setState({ selection: null });
          return;
        }
        if (st.placing) return;
        closeTerminal(null);
      },
      onContextMenu: (e) => {
        e.nativeEvent.preventDefault();
        const st = useGame.getState();
        if (st.screen === 'journey') return;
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
      <OrthographicCamera
        ref={gameCam}
        makeDefault
        position={[180, 180, 180]}
        zoom={18}
        near={0.1}
        far={1200}
      />
      <GameCameraGuard cam={gameCam} />
      <Fragment key={`cam-${wk}`}>
        <RtsCamera focusRef={focusRef} />
        <FilmDriver world={world} focusRef={focusRef} />
      </Fragment>
      {(filmOn || titleBackdrop) && <FilmSky />}
      {(filmOn || titleBackdrop) && <FilmValley />}
      <TitleCameraDriver />
      <EnableClipping />
      <RebootLightingRig
        shadowExtent={q.shadowExtent}
        shadowMapSize={q.shadowMapSize}
        enableHorizonFog
        shadowFocusRef={focusRef}
        getHour={() => renderHour(world)}
      />
      {/* The scene's only point lights: a fixed count, so no shader ever recompiles in play. */}
      <LightPool focusRef={focusRef} />
      <SimDriver key={`sim-${wk}`} world={world} />
      <Suspense fallback={null}>
        <RebootWorldMap
          showOutline={q.outlineScope !== 'none'}
          qualityConfig={q}
          focusPosRef={focusRef}
          natureTreesUrl={ASSETS.environment.natureTrees}
          natureRocksUrl={ASSETS.environment.natureRocks}
          groundEvents={groundEvents}
        />
        {(filmOn || titleBackdrop) && <CitySet />}
        <FilmClockStarter />
        <Fragment key={`world-${wk}`}>
          <GameEntities world={world} focusRef={focusRef} />
          <SelectionRing world={world} />
          {playing && (
            <>
              <ObjectiveMarker world={world} />
              <OrderMarker />
              <MachinePath world={world} />
              <DependencyLinks world={world} />
              <ExplorationBeacons world={world} />
            </>
          )}
          {(playing || inJourney) && <FogOfWar world={world} />}
          {!inJourney && <PlacementGhost world={world} />}
          {!inJourney && <RewindGhost world={world} />}
          <LabelTap />
          {!inJourney && <Vfx world={world} reducedMotion={reducedMotion} />}
        </Fragment>
      </Suspense>
    </Canvas>
  );
}
