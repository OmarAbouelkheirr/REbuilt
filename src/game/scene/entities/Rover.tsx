import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { getPaletteHex, STYLE_TOKENS } from '../../../style/tokens';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import type { GameWorld } from '../../sim/world';
import { buildScoutBuggyScene } from '../meshes/scoutBuggyMesh';
import { burst } from '../effects/vfxQueue';
import { PooledLight, type LightHandle } from '../effects/lightPool';
import { mergeInPlace, setOutlinesVisible } from '../mergedModel';

const HEADLIGHT_COLOR = new THREE.Color(STYLE_TOKENS.lighting.key.color).lerp(
  new THREE.Color(getPaletteHex('safety-amber')),
  0.22,
);
const RING_AMBER = new THREE.Color(getPaletteHex('safety-amber'));
const SCAN_CYAN = new THREE.Color(getPaletteHex('tech-cyan'));
const RADAR_STEEL = new THREE.Color(getPaletteHex('steel-dark'));

let cachedBeamTex: THREE.CanvasTexture | null = null;
function getSoftBeamTexture(): THREE.CanvasTexture | null {
  if (cachedBeamTex) return cachedBeamTex;
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 245, 210, 0.72)');
  g.addColorStop(0.45, 'rgba(255, 232, 175, 0.26)');
  g.addColorStop(1, 'rgba(255, 220, 150, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  cachedBeamTex = tex;
  return tex;
}

function roverNightFactor(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 18.5 || h <= 5.75) return 1;
  if (h > 16.5 && h < 18.5) return (h - 16.5) / 2;
  if (h > 5.75 && h < 7.5) return 1 - (h - 5.75) / 1.75;
  return 0;
}

function lerpAngle(a: number, b: number, t: number): number {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

/**
 * Personal drivable 4x4 Expedition Scout Buggy (custom open roll-cage off-road rover):
 * 100% distinct silhouette from cargo pickup trucks, buttery 60fps interpolated movement,
 * Shift turbo boost glow, spinning cyan Field Radar Dish, soft night headlights, and dust trail VFX.
 */
const ROVER_SURFACE = { outlineThickness: 0.055, shadowMinRadius: 0.22 };

export function RoverView({
  world,
  outline,
  onClick,
  onContextMenu,
}: {
  world: GameWorld;
  outline: boolean;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onContextMenu?: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const radarRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const scanRingRef = useRef<THREE.Mesh>(null);
  const headLightRef = useRef<LightHandle | null>(null);
  const hovered = useRef(false);
  const lastOdo = useRef(world.rover.odometer);
  const dustTimer = useRef(0);
  const visPos = useRef({ x: world.rover.x, z: world.rover.z, yaw: world.rover.yaw });

  // Merged once (same look, a handful of draw calls); the wheels stay separate so they can spin.
  const rig = useMemo(() => {
    const r = buildScoutBuggyScene();
    const wheels = new Set(r.wheels);
    mergeInPlace(r.scene, ROVER_SURFACE, (o) => wheels.has(o));
    return r;
  }, []);

  const headLampMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: HEADLIGHT_COLOR,
        emissive: HEADLIGHT_COLOR,
        emissiveIntensity: 0.2,
        roughness: 0.2,
      }),
    [],
  );
  const beamMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: getSoftBeamTexture(),
        color: HEADLIGHT_COLOR,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  const scanMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: SCAN_CYAN,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  useEffect(() => setOutlinesVisible(rig.scene, outline), [rig, outline]);

  useFrame(({ clock }, rawDelta) => {
    const g = group.current;
    if (!g) return;
    const dt = Math.min(rawDelta, 0.05);
    const r = world.rover;
    const moving = Math.abs(r.odometer - lastOdo.current) > 0.002;
    lastOdo.current = r.odometer;

    // Buttery 60fps interpolation so 20Hz sim updates never judder
    const smooth = Math.min(1, dt * 22);
    visPos.current.x += (r.x - visPos.current.x) * smooth;
    visPos.current.z += (r.z - visPos.current.z) * smooth;
    visPos.current.yaw = lerpAngle(visPos.current.yaw, r.yaw, smooth);

    const cy = sampleWorldHeight(visPos.current.x, visPos.current.z);
    const bounce = moving ? Math.abs(Math.sin(r.odometer * 4.2)) * 0.045 : 0;
    g.position.set(visPos.current.x, cy + 0.03 + bounce, visPos.current.z);
    g.rotation.y = visPos.current.yaw;
    g.scale.setScalar(hovered.current ? 1.04 : 1);

    // Spin wheels, radar dish, and cyan turbo boost exhaust glow
    const spin = r.odometer / 0.46;
    for (const w of rig.wheels) w.rotation.x = spin;
    if (radarRef.current) {
      radarRef.current.rotation.y = clock.elapsedTime * (r.mounted ? 2.6 : 0.7);
    }
    const boosting = r.mounted && world.roverInput.boost && moving;
    rig.boostGlowMat.emissiveIntensity = boosting ? 3.2 : moving ? 0.8 : 0.15;

    if (moving) {
      dustTimer.current += dt;
      if (dustTimer.current >= (boosting ? 0.12 : 0.24)) {
        dustTimer.current = 0;
        burst(
          'dust',
          visPos.current.x - Math.sin(visPos.current.yaw) * 1.65,
          visPos.current.z - Math.cos(visPos.current.yaw) * 1.65,
        );
      }
    }

    // Pulsing amber locator ring when Hero is driving
    if (ringRef.current) {
      ringRef.current.visible = r.mounted;
      if (r.mounted) {
        const p = 1 + Math.sin(clock.elapsedTime * 3.6) * 0.06;
        ringRef.current.scale.set(p, p, 1);
      }
    }

    // Dual high-beam headlights (auto at night, or forced ON/OFF)
    const lampLevel =
      r.headlights === 'on' ? 1 : r.headlights === 'off' ? 0 : roverNightFactor(world.clockHours);
    const activeLamp = r.mounted ? lampLevel : lampLevel * 0.3;
    headLampMat.emissiveIntensity = 0.2 + activeLamp * 3.2;
    beamMat.opacity = activeLamp * 0.38;
    if (headLightRef.current) headLightRef.current.intensity = activeLamp * 40;

    // Expanding cyan Field Scanner radar ring VFX (lasts 2.2s after scan)
    if (scanRingRef.current) {
      const elapsed = world.time - r.scanAt;
      if (elapsed >= 0 && elapsed < 2.2) {
        const t = elapsed / 2.2;
        scanRingRef.current.visible = true;
        const radius = 2 + t * 44;
        scanRingRef.current.scale.set(radius, radius, 1);
        scanMat.opacity = (1 - t) * 0.78;
      } else {
        scanRingRef.current.visible = false;
        scanMat.opacity = 0;
      }
    }
  });

  return (
    <group
      ref={group}
      onClick={onClick}
      onContextMenu={onContextMenu}
      onPointerOver={(e) => {
        e.stopPropagation();
        hovered.current = true;
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        hovered.current = false;
        document.body.style.cursor = 'auto';
      }}
    >
      <primitive object={rig.scene} />
      {/* Spinning Field Scanner Radar Dish mounted on rear roll-cage */}
      <group ref={radarRef} position={[0, 2.02, -0.78]}>
        <mesh position={[0, -0.15, 0]}>
          <cylinderGeometry args={[0.07, 0.1, 0.3, 8]} />
          <meshStandardMaterial color={RADAR_STEEL} roughness={0.5} metalness={0.45} />
        </mesh>
        <mesh position={[0, 0.12, 0.08]} rotation={[0.45, 0, 0]}>
          <cylinderGeometry args={[0.38, 0.12, 0.14, 12]} />
          <meshStandardMaterial color={RADAR_STEEL} roughness={0.4} metalness={0.5} />
        </mesh>
        <mesh position={[0, 0.17, 0.17]}>
          <sphereGeometry args={[0.085, 10, 10]} />
          <meshStandardMaterial color={SCAN_CYAN} emissive={SCAN_CYAN} emissiveIntensity={2.0} />
        </mesh>
      </group>
      {/* Dual front headlights + soft radial beam */}
      <mesh position={[-0.48, 0.88, 1.56]} material={headLampMat}>
        <boxGeometry args={[0.24, 0.14, 0.08]} />
      </mesh>
      <mesh position={[0.48, 0.88, 1.56]} material={headLampMat}>
        <boxGeometry args={[0.24, 0.14, 0.08]} />
      </mesh>
      <mesh
        position={[0, 0.16, 5.2]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={beamMat}
        raycast={() => undefined}
      >
        <planeGeometry args={[8.2, 9.2]} />
      </mesh>
      <PooledLight
        ref={headLightRef}
        position={[0, 1.5, 4.2]}
        color={HEADLIGHT_COLOR}
        intensity={0}
        distance={26}
        decay={1.45}
      />
      {/* Mounted amber locator ring */}
      <mesh
        ref={ringRef}
        visible={false}
        position={[0, 0.08, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={() => undefined}
      >
        <ringGeometry args={[1.75, 2.1, 32]} />
        <meshBasicMaterial color={RING_AMBER} transparent opacity={0.88} depthWrite={false} />
      </mesh>
      {/* Expanding Field Scanner pulse ring */}
      <mesh
        ref={scanRingRef}
        visible={false}
        position={[0, 0.18, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={scanMat}
        raycast={() => undefined}
      >
        <ringGeometry args={[0.88, 1.0, 48]} />
      </mesh>
      {/* Clickable bounding box */}
      <mesh position={[0, 1.05, 0]}>
        <boxGeometry args={[2.3, 2.1, 3.6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}

const TRUCK_TEAL = new THREE.Color(getPaletteHex('accent-teal'));
const AMBER_HEX = new THREE.Color(getPaletteHex('safety-amber')).getHex();

/**
 * Nadia's Scout Truck (built at the Garage): the Scout Buggy shape in teal, shown while she drives a trip.
 * Placeholder until a Kiln model is approved.
 */
export function ScoutTruckView({ world }: { world: GameWorld }) {
  const group = useRef<THREE.Group>(null);
  const rig = useMemo(() => {
    const r = buildScoutBuggyScene();
    // Repaint the amber body teal so it never reads as the player's own buggy.
    r.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const mat = mesh.material as THREE.MeshStandardMaterial | undefined;
      if (mesh.isMesh && mat?.color && mat.color.getHex() === AMBER_HEX) {
        const teal = mat.clone();
        teal.color.copy(TRUCK_TEAL);
        mesh.material = teal;
      }
    });
    r.scene.scale.setScalar(0.92);
    return r;
  }, []);
  const vis = useRef({ x: 0, z: 0, yaw: 0, ready: false });
  const odo = useRef(0);

  useFrame((_, rawDelta) => {
    const g = group.current;
    if (!g) return;
    const trip = world.scoutTrip;
    const nadia = trip && world.scoutVehicle ? world.settler(trip.settlerId) : undefined;
    g.visible = !!nadia;
    if (!nadia) {
      vis.current.ready = false;
      return;
    }
    const dt = Math.min(rawDelta, 0.05);
    if (!vis.current.ready) {
      vis.current = { x: nadia.x, z: nadia.z, yaw: nadia.yaw, ready: true };
    }
    const smooth = Math.min(1, dt * 22);
    const dx = nadia.x - vis.current.x;
    const dz = nadia.z - vis.current.z;
    odo.current += Math.hypot(dx, dz);
    vis.current.x += dx * smooth;
    vis.current.z += dz * smooth;
    vis.current.yaw = lerpAngle(vis.current.yaw, nadia.yaw, smooth);
    g.position.set(vis.current.x, sampleWorldHeight(vis.current.x, vis.current.z) + 0.03, vis.current.z);
    g.rotation.y = vis.current.yaw;
    for (const w of rig.wheels) w.rotation.x = odo.current / 0.46;
  });

  return (
    <group ref={group} visible={false}>
      <primitive object={rig.scene} />
    </group>
  );
}
