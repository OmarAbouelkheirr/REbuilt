import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { applyRebootSurfaceStyle } from '../../render/outlines';
import { getPaletteHex } from '../../style/tokens';
import { sampleWorldHeight } from '../../world/mapTerrain';
import type { Machine } from '../sim/types';
import { ASSETS, clonePart, cloneScene, useModel } from './models';
import { burst } from './vfxQueue';

const STATE_COLORS: Record<Machine['state'], THREE.Color> = {
  running: new THREE.Color(getPaletteHex('tech-cyan')),
  idle: new THREE.Color(getPaletteHex('steel-slate')),
  error: new THREE.Color(getPaletteHex('accent-rust')),
  malfunction: new THREE.Color(getPaletteHex('safety-amber')),
  broken: new THREE.Color(getPaletteHex('ruin-concrete')),
};

const WHEEL_RADIUS = 0.42;

/** A programmable utility pickup truck: rolling wheels, visible cargo bed and a cab roof status beacon. */
export function MachineView({
  m,
  onPointerDown,
  onClick,
  onContextMenu,
}: {
  m: Machine;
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
    const scene = cloneScene(gltf.scene);
    scene.scale.setScalar(0.9);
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
      }
      cargo.push(slot);
    }
    return { scene, wheels, cargo };
  }, [gltf.scene, res.scene]);

  useEffect(
    () =>
      applyRebootSurfaceStyle(rig.scene, true, {
        outlineThickness: 0.065,
        shadowMinRadius: 0.2,
      }),
    [rig],
  );

  const lastOdo = useRef(m.odometer);
  const dustTimer = useRef(0);
  const hovered = useRef(false);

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
      <mesh position={[0, 1.15, 0]}>
        <boxGeometry args={[2.4, 2.3, 4.2]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}
