import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { getPaletteHex, STYLE_TOKENS } from '../../../style/tokens';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import type { Machine } from '../../sim/types';
import { ASSETS, clonePart, cloneScene, useModel } from '../models';
import { burst } from '../effects/vfxQueue';
import { PooledLight, type LightHandle } from '../effects/lightPool';
import { mergedTemplate } from '../mergedModel';
import { applyRebootSurfaceStyle } from '../../../render/outlines';

const STATE_COLORS: Record<Machine['state'], THREE.Color> = {
  running: new THREE.Color(getPaletteHex('tech-cyan')),
  idle: new THREE.Color(getPaletteHex('steel-slate')),
  error: new THREE.Color(getPaletteHex('accent-rust')),
  malfunction: new THREE.Color(getPaletteHex('safety-amber')),
  broken: new THREE.Color(getPaletteHex('ruin-concrete')),
};

const WHEEL_RADIUS = 0.42;
const HEADLIGHT_COLOR = new THREE.Color(STYLE_TOKENS.lighting.key.color).lerp(
  new THREE.Color(getPaletteHex('safety-amber')),
  0.28,
);

function truckNightFactor(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 18.75 || h <= 5.5) return 1;
  if (h > 16.75 && h < 18.75) return (h - 16.75) / 2;
  if (h > 5.5 && h < 7.5) return 1 - (h - 5.5) / 2;
  return 0;
}

/** A programmable utility pickup truck: rolling wheels, visible cargo bed, headlights at night and cab roof beacon. */
const MACHINE_SURFACE = { outlineThickness: 0.065, shadowMinRadius: 0.2 };

export function MachineView({
  m,
  getHour,
  onPointerDown,
  onClick,
  onContextMenu,
}: {
  m: Machine;
  getHour?: () => number;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onContextMenu: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const gltf = useModel(ASSETS.props.cart);
  const res = useModel(ASSETS.props.resources);
  const group = useRef<THREE.Group>(null);
  const beaconMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: STATE_COLORS.idle,
        emissive: STATE_COLORS.idle,
        emissiveIntensity: 1.2,
      }),
    [],
  );

  const rig = useMemo(() => {
    // Merged once per model (same look, far fewer draw calls); wheels and cargo sockets stay
    // separate because the game moves and fills them.
    const template = mergedTemplate(
      gltf.scene,
      () => {
        const s = cloneScene(gltf.scene);
        s.scale.setScalar(0.9);
        return s;
      },
      [],
      MACHINE_SURFACE,
      (o) => /^wheel_(fl|fr|bl|br)$/.test(o.name) || o.name.startsWith('socket_cargo'),
    );
    const scene = cloneScene(template);
    const wheels: THREE.Object3D[] = [];
    scene.traverse((o) => {
      if (/^wheel_(fl|fr|bl|br)$/.test(o.name)) wheels.push(o);
    });
    const cargo: Array<{ materials: THREE.Object3D; supplies: THREE.Object3D; repairKits: THREE.Object3D }> =
      [];
    for (const sock of ['socket_cargo_1', 'socket_cargo_2']) {
      const s = scene.getObjectByName(sock);
      if (!s) continue;
      const slot = {
        materials: clonePart(res.scene, 'res_scrap_metal'),
        supplies: clonePart(res.scene, 'res_supply_crate'),
        repairKits: clonePart(res.scene, 'res_repair_kit'),
      };
      for (const o of Object.values(slot)) {
        o.visible = false;
        s.add(o);
        // Cargo is not part of the merged body: give it the same outline and shadow style.
        applyRebootSurfaceStyle(o, true, MACHINE_SURFACE);
      }
      cargo.push(slot);
    }
    return { scene, wheels, cargo };
  }, [gltf.scene, res.scene]);

  const lastOdo = useRef(m.odometer);
  const dustTimer = useRef(0);
  const hovered = useRef(false);
  const headLightRef = useRef<LightHandle | null>(null);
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
        color: HEADLIGHT_COLOR,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  useFrame(({ clock }, delta) => {
    const g = group.current;
    if (!g) return;
    const moving = Math.abs(m.odometer - lastOdo.current) > 0.002;
    lastOdo.current = m.odometer;
    const bounce = moving ? Math.abs(Math.sin(m.odometer * 3.8)) * 0.05 : 0;
    g.position.set(m.x, sampleWorldHeight(m.x, m.z) + 0.02 + bounce, m.z);
    g.rotation.y = m.yaw;
    g.scale.setScalar(hovered.current ? 1.05 : 1);
    if (moving) {
      dustTimer.current += Math.min(delta, 0.05);
      if (dustTimer.current >= 0.32) {
        dustTimer.current = 0;
        burst('dust', m.x - Math.sin(m.yaw) * 1.7, m.z - Math.cos(m.yaw) * 1.7);
      }
    }
    const spin = m.odometer / WHEEL_RADIUS;
    for (const w of rig.wheels) w.rotation.x = spin;
    rig.cargo.forEach((slot, i) => {
      const show = m.cargo > i;
      slot.materials.visible = show && m.cargoKind === 'materials';
      slot.supplies.visible = show && m.cargoKind === 'supplies';
      slot.repairKits.visible = show && m.cargoKind === 'repairKits';
    });
    const c = STATE_COLORS[m.state];
    beaconMat.color.copy(c);
    beaconMat.emissive.copy(c);
    const blink =
      m.state === 'malfunction' || m.state === 'error' ? 0.6 + 0.6 * Math.sin(clock.elapsedTime * 8) : 1;
    beaconMat.emissiveIntensity = m.state === 'broken' ? 0.1 : 1.4 * blink;

    // Nighttime truck headlights + forward road glow
    const night = getHour && m.state !== 'broken' ? truckNightFactor(getHour()) : 0;
    headLampMat.emissiveIntensity = 0.15 + night * 3.2;
    beamMat.opacity = night * 0.24;
    if (headLightRef.current) headLightRef.current.intensity = night * 24;
  });

  return (
    <group
      ref={group}
      onPointerDown={onPointerDown}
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
      <mesh position={[0, 2.35, 0.35]} material={beaconMat}>
        <sphereGeometry args={[0.16, 12, 8]} />
      </mesh>
      {/* Front headlights & subtle forward road beam at night */}
      <mesh position={[-0.62, 0.92, 1.88]} material={headLampMat}>
        <boxGeometry args={[0.24, 0.16, 0.08]} />
      </mesh>
      <mesh position={[0.62, 0.92, 1.88]} material={headLampMat}>
        <boxGeometry args={[0.24, 0.16, 0.08]} />
      </mesh>
      <mesh
        position={[0, 0.12, 4.1]}
        rotation={[-Math.PI / 2, 0, 0]}
        material={beamMat}
        raycast={() => undefined}
      >
        <circleGeometry args={[2.6, 16]} />
      </mesh>
      <PooledLight
        ref={headLightRef}
        position={[0, 1.25, 3.2]}
        color={HEADLIGHT_COLOR}
        intensity={0}
        distance={14}
        decay={1.5}
      />
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[2.4, 2.3, 4.2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}
