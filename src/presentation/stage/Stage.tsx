import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { filmRuntime } from '../../game/cinematic/runtime';
import { projectToScreen } from '../../game/scene/labelProjection';
import { FilmSky } from '../../game/scene/city/FilmSky';
import { FilmValley } from '../../game/scene/city/FilmValley';
import { LightPool } from '../../game/scene/effects/lightPool';
import { EnableClipping, LabelTap } from '../../game/scene/effects/Overlays';
import { Vfx } from '../../game/scene/effects/Vfx';
import { BuildingView } from '../../game/scene/entities/Buildings';
import { CharacterAgent } from '../../game/scene/entities/Characters';
import { MachineView } from '../../game/scene/entities/Machines';
import { NodeView } from '../../game/scene/entities/Nodes';
import { ASSETS } from '../../game/scene/models';
import { PROFESSION_TOOL } from '../../game/sim/defs';
import type { Building } from '../../game/sim/types';
import { TICK_SECONDS, type GameWorld } from '../../game/sim/world';
import { useGame } from '../../game/store';
import { RebootLightingRig } from '../../render/lighting';
import { GRAPHICS_PRESETS } from '../../style/graphicsPresets';
import { UI_THEME } from '../../style/uiTheme';
import { STYLE_TOKENS } from '../../style/tokens';
import { RebootWorldMap } from '../../world/RebootWorldMap';
import { CHAPTER_PINS } from '../content';
import { useDeck } from '../deck';
import { cartDelivered, cartOf, ground, stage } from './director';
import { CINE } from './cine';
import { CineCity } from './CineCity';
import { CineLight } from './CineLight';
import { CinePass } from './CinePass';
import { ToonName } from './ToonName';
import { InkPass } from './InkPass';
import { Metropolis } from './Metropolis';
import { Flows, GHOST_SITES, Ghosts, Pins, Spread } from './Marks';
import { Sign } from './Sign';
import { StageCamera } from './StageCamera';

const nothing = () => undefined;

/** Eases every stage value toward its goal and runs the city at the chosen speed. */
function StageDriver({ world }: { world: GameWorld }) {
  const acc = useRef(0);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    const toward = (cur: number, goal: number, speed: number) =>
      cur + Math.sign(goal - cur) * Math.min(Math.abs(goal - cur), speed * dt);
    stage.hour = toward(stage.hour, stage.hourGoal, stage.hourSpeed);
    if (stage.hour >= 24) {
      stage.hour -= 24;
      stage.hourGoal -= 24;
    } else if (stage.hour < 0) {
      stage.hour += 24;
      stage.hourGoal += 24;
    }
    filmRuntime.hour = stage.hour;
    stage.pen = toward(stage.pen, stage.penGoal, stage.penSpeed);
    stage.rise = toward(stage.rise, stage.riseGoal, stage.riseSpeed);
    stage.flows = toward(stage.flows, stage.flowsGoal, 0.8);
    stage.pins = toward(stage.pins, stage.pinsGoal, 0.7);
    stage.ghosts = toward(stage.ghosts, stage.ghostsGoal, 0.8);
    // Shrinking back to the first camp is a scene change, not something to watch.
    stage.metro = toward(stage.metro, stage.metroGoal, stage.metroGoal ? stage.metroSpeed : 1.6);
    if (stage.radius !== stage.radiusGoal) {
      const t = Math.min(1, (performance.now() - stage.radiusStart) / stage.radiusTime);
      // Growing: slow bloom, then it runs to the horizon. Shrinking: the reverse.
      const e = stage.radiusGoal > stage.radiusFrom ? t ** 3.1 : 1 - (1 - t) ** 3.1;
      stage.radius = t >= 1 ? stage.radiusGoal : stage.radiusFrom + (stage.radiusGoal - stage.radiusFrom) * e;
    }
    // The simulated clock follows the light, so lamps and solar panels agree with the sky.
    if (Math.abs(world.clockHours - (stage.hour % 24)) > 0.05) world.setClockTo(stage.hour % 24);
    if (stage.running && CINE) {
      // Filmed at 120 steps a second: the usual 20 ticks would show as doubled images.
      world.paused = false;
      world.tick(dt * stage.speed);
      stage.delivered = cartDelivered();
    } else if (stage.running) {
      world.paused = false;
      acc.current += dt * stage.speed;
      let n = 0;
      while (acc.current >= TICK_SECONDS && n < 12) {
        world.tick(TICK_SECONDS);
        acc.current -= TICK_SECONDS;
        n += 1;
      }
      if (n >= 12) acc.current = 0;
      stage.delivered = cartDelivered();
    }
    world.drainEvents();
    world.dialogue = [];
    for (const b of world.buildings) track(`b:${b.type}`, b.x, ground(b.x, b.z) + 7, b.z);
    for (const m of world.machines) track(m.name, m.x, ground(m.x, m.z) + 3, m.z);
    for (const s of world.settlers) track(`s:${s.name}`, s.x, ground(s.x, s.z) + 2.6, s.z);
    for (const p of CHAPTER_PINS) track(`p:${p.n}`, p.x, ground(p.x, p.z) + 14, p.z);
    GHOST_SITES.forEach((g, i) => track(`g:${i}`, g.x, ground(g.x, g.z) + g.h + 2, g.z));
    for (const n of world.nodes) track(`n:${n.name}`, n.x, ground(n.x, n.z) + 2.5, n.z);
  });
  return null;
}

const seen = new Set<string>();
function track(key: string, x: number, y: number, z: number): void {
  const s = projectToScreen(x, y, z);
  const t = stage.track.get(key);
  // Several buildings share a type: the first one owns the label.
  if (key.startsWith('b:')) {
    if (seen.has(key)) return;
    seen.add(key);
    queueMicrotask(() => seen.delete(key));
  }
  if (t) {
    t.on = Boolean(s);
    if (s) {
      t.x = s.x;
      t.y = s.y;
    }
  } else stage.track.set(key, { x: s?.x ?? 0, y: s?.y ?? 0, on: Boolean(s) });
}

const ORDER = [
  'hub',
  'generator',
  'water',
  'farm',
  'warehouse',
  'shelter',
  'workshop',
  'solar',
  'substation',
  'lamp',
  'comms',
  'garage',
];

/** How much of a building stands between the camera and the followed cart (1 = in the way). */
function blocks(b: Building): boolean {
  if (!stage.clear || !stage.world) return false;
  const cart = cartOf(stage.world);
  const dx = cart.x - stage.eye.x;
  const dz = cart.z - stage.eye.z;
  const len = dx * dx + dz * dz || 1;
  const t = ((b.x - stage.eye.x) * dx + (b.z - stage.eye.z) * dz) / len;
  if (t < 0 || t > 1.02) return false;
  // High above the roof the sight line is free even when it passes over the building.
  const sight = stage.eye.y + (ground(cart.x, cart.z) + 1.5 - stage.eye.y) * t;
  if (sight > ground(b.x, b.z) + (b.type === 'hub' || b.type === 'comms' ? 15 : 9)) return false;
  return Math.hypot(stage.eye.x + dx * t - b.x, stage.eye.z + dz * t - b.z) < (b.type === 'hub' ? 9 : 6.5);
}

/** A building that grows out of the ground when its beat arrives. */
function Rising({ b, children }: { b: Building; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  const amount = useRef(1);
  const wait = useRef(0);
  const glass = useRef(0);
  const y = ground(b.x, b.z);
  useFrame((_, raw) => {
    const n = g.current;
    if (!n) return;
    const dt = Math.min(raw, 0.05);
    const isFarmLamp = b.type === 'lamp' && b.x > 5;
    const want = (stage.only === null || stage.only.has(b.type)) && (!isFarmLamp || stage.farmLamp) ? 1 : 0;
    if (want === 1 && amount.current === 0) {
      wait.current += dt;
      if (wait.current < 0.1 + (ORDER.indexOf(b.type) % 6) * 0.16) return;
    } else if (want === 0) wait.current = 0;
    amount.current = want ? Math.min(1, amount.current + dt * 1.5) : Math.max(0, amount.current - dt * 2.4);
    const t = amount.current;
    const spring = t >= 1 ? 1 : t <= 0 ? 0 : 1 - Math.cos(t * Math.PI * 2.2) * Math.exp(-t * 4.6);
    const s = Math.max(0.0001, spring * stage.rise);
    n.visible = t > 0;
    n.scale.set(0.55 + 0.45 * Math.min(1, spring), s, 0.55 + 0.45 * Math.min(1, spring));
    const goal = blocks(b) ? 1 : 0;
    if (glass.current === goal) return;
    glass.current += Math.sign(goal - glass.current) * Math.min(Math.abs(goal - glass.current), dt * 4);
    const g0 = glass.current;
    n.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      // Only the model's own surfaces (cloned per building); glows and beacons keep their look.
      if (!m || Array.isArray(m) || !(m instanceof THREE.MeshStandardMaterial)) return;
      m.userData.solid ??= { opacity: m.opacity, transparent: m.transparent };
      const solid = m.userData.solid as { opacity: number; transparent: boolean };
      if (m.transparent !== (g0 > 0 || solid.transparent)) {
        m.transparent = g0 > 0 || solid.transparent;
        m.needsUpdate = true;
      }
      m.opacity = solid.opacity * (1 - g0 * 0.86);
      m.depthWrite = g0 < 0.5;
    });
  });
  return (
    <group ref={g} position={[b.x, y, b.z]}>
      <group position={[-b.x, -y, -b.z]}>{children}</group>
    </group>
  );
}

function Shown({ when, children }: { when: () => boolean; children: React.ReactNode }) {
  const g = useRef<THREE.Group>(null);
  useFrame(() => {
    if (g.current) g.current.visible = when();
  });
  return <group ref={g}>{children}</group>;
}

function City({ world, focusRef }: { world: GameWorld; focusRef: React.MutableRefObject<THREE.Vector3> }) {
  const hour = () => stage.hour;
  const root = useRef<THREE.Group>(null);
  // After the game's own frame work, which switches its beacons back on.
  useFrame(() => {
    if (root.current) hideMarkers(root.current);
  });
  return (
    <group ref={root}>
      {world.buildings.map((b) => (
        <Suspense key={b.id} fallback={null}>
          <Rising b={b}>
            <BuildingView b={b} outline={false} getHour={hour} focusRef={focusRef} onContextMenu={nothing} />
          </Rising>
        </Suspense>
      ))}
      {world.nodes.map((n) => (
        <NodeView key={n.id} n={n} onClick={nothing} onContextMenu={nothing} />
      ))}
      {world.machines.map((m) => (
        <Shown key={m.id} when={() => stage.rise > 0.3 && (stage.carts || m.name === 'Cart-1')}>
          <MachineView m={m} getHour={hour} onContextMenu={nothing} />
        </Shown>
      ))}
      <Shown when={() => stage.settlers && stage.rise > 0.6}>
        {world.settlers.map((s) => (
          <Suspense key={s.id} fallback={null}>
            <CharacterAgent
              entity={s}
              modelId={s.model}
              toolPart={s.canWork ? PROFESSION_TOOL[s.profession] : null}
              torch={s.profession === 'scout'}
              getHour={hour}
              outline={false}
            />
          </Suspense>
        ))}
      </Shown>
    </group>
  );
}

/** The game marks working buildings with rings and beacons; a film of the city goes without them. */
function hideMarkers(root: THREE.Object3D): void {
  root.traverse((o) => {
    const geo = (o as THREE.Mesh).geometry as
      (THREE.BufferGeometry & { parameters?: { radius?: number } }) | undefined;
    if (
      geo?.type === 'RingGeometry' ||
      (geo?.type === 'SphereGeometry' && (geo.parameters?.radius ?? 1) < 0.3)
    )
      o.visible = false;
  });
}

/** The floodlight Ruth asked for, bright enough to read from the back of a hall. */
function FarmLight() {
  const ref = useRef<THREE.PointLight>(null);
  useFrame((_, dt) => {
    if (!ref.current) return;
    const night = stage.hour > 18.5 || stage.hour < 5.5;
    const goal = night && stage.farmLamp ? 420 : 0;
    ref.current.intensity += (goal - ref.current.intensity) * Math.min(1, dt * 2.2);
  });
  return (
    <pointLight
      ref={ref}
      position={[14, ground(14, 25) + 9, 25]}
      color={UI_THEME.amberLight}
      intensity={0}
      distance={34}
      decay={1.7}
    />
  );
}

/** Slides whose cards cover most of the valley: it keeps moving there, at a lower rate nobody sees. */
const COVERED = '.s-inside, .s-arch, .s-doors, .s-try, .s-backup, .pz-full';
const SLOW_FPS = 30;

/** Asks for each frame: every display frame normally, fewer while cards cover the valley. */
function Pace() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let checked = -Infinity;
    let covered = false;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - checked > 250) {
        checked = t;
        covered = document.querySelector(COVERED) !== null;
      }
      if (covered && t - last < 1000 / SLOW_FPS - 2) return;
      last = t;
      invalidate();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [invalidate]);
  return null;
}

/** Tells the deck once every model is in and its shaders are compiled. */
function Ready() {
  const frames = useRef(0);
  useFrame(({ gl, scene, camera }) => {
    frames.current += 1;
    if (frames.current === 2) {
      // The ink look draws into a texture, which needs its own version of every shader. Without this the
      // first blueprint slide stops for seconds in the middle of the talk.
      const ink = new THREE.WebGLRenderTarget(4, 4);
      gl.setRenderTarget(ink);
      gl.compile(scene, camera);
      gl.setRenderTarget(null);
      gl.compile(scene, camera);
      ink.dispose();
    }
    if (frames.current === 8) useDeck.setState({ ready: true });
  });
  return null;
}

const LOST = 'reboot-deck-lost';

/**
 * If the graphics card drops the page, reload it on the same beat. A second drop within two minutes means
 * the computer is out of memory: reloading again would only loop, so StageGuard takes over.
 */
function Recover() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const el = gl.domElement;
    const lost = () => {
      const last = Number(sessionStorage.getItem(LOST) ?? 0);
      sessionStorage.setItem(LOST, String(Date.now()));
      if (Date.now() - last < 120_000) {
        window.dispatchEvent(new Event('stage-lost'));
        return;
      }
      const url = new URL(window.location.href);
      url.searchParams.set('beat', String(useDeck.getState().index));
      window.location.replace(url);
    };
    el.addEventListener('webglcontextlost', lost);
    return () => el.removeEventListener('webglcontextlost', lost);
  }, [gl]);
  return null;
}

/** The game's valley under a film camera. Paused while the notebook or the live game covers it. */
export function Stage({ world }: { world: GameWorld }) {
  const running = useDeck((s) => !s.ready || (s.live === null && s.stageOn));
  const quality = useGame((s) => s.settings.quality);
  const q = GRAPHICS_PRESETS[quality];
  const focusRef = useRef(new THREE.Vector3(8, 0, 0));
  const dpr = useMemo<[number, number]>(() => [1, quality === 'high' ? 1.25 : 1], [quality]);
  return (
    <Canvas
      frameloop={running ? 'demand' : 'never'}
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={dpr}
      gl={{
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: STYLE_TOKENS.lighting.exposure,
      }}
    >
      <Recover />
      {running && <Pace />}
      <StageCamera focusRef={focusRef} />
      <StageDriver world={world} />
      {CINE ? <CineLight focusRef={focusRef} /> : <FilmSky />}
      <FilmValley />
      <EnableClipping />
      {!CINE && (
        <RebootLightingRig
          shadowExtent={q.shadowExtent}
          shadowMapSize={2048}
          enableHorizonFog
          shadowFocusRef={focusRef}
          getHour={() => stage.hour}
        />
      )}
      <LightPool focusRef={focusRef} />
      {CINE ? <CinePass /> : <InkPass />}
      <LabelTap />
      <Suspense fallback={null}>
        <RebootWorldMap
          showOutline={false}
          qualityConfig={q}
          focusPosRef={focusRef}
          natureTreesUrl={ASSETS.environment.natureTrees}
          natureRocksUrl={ASSETS.environment.natureRocks}
        />
        <City world={world} focusRef={focusRef} />
        {CINE ? <CineCity /> : <Metropolis />}
        {!CINE && <Vfx world={world} reducedMotion={false} />}
        <FarmLight />
        {CINE ? <ToonName /> : <Sign />}
        <Flows />
        <Pins />
        <Ghosts />
        <Spread />
        <Ready />
      </Suspense>
    </Canvas>
  );
}
