import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { applyRebootSurfaceStyle } from '../../render/outlines';
import { getPaletteHex } from '../../style/tokens';
import { sampleWorldHeight } from '../../world/mapTerrain';
import type { Machine } from '../sim/types';
import { ASSETS, clonePart, cloneScene, useModel } from './models';

const STATE_COLORS: Record<Machine['state'], THREE.Color> = {
  running: new THREE.Color(getPaletteHex('tech-cyan')),
  idle: new THREE.Color(getPaletteHex('steel-slate')),
  error: new THREE.Color(getPaletteHex('accent-rust')),
  malfunction: new THREE.Color(getPaletteHex('safety-amber')),
  broken: new THREE.Color(getPaletteHex('ruin-concrete')),
};

const WHEEL_RADIUS = 0.32;

/** A hauler cart: rolling wheels, visible cargo and a status beacon. */
export function MachineView({
  m,
  onPointerDown,
  onContextMenu,
}: {
  m: Machine;
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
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
    scene.scale.setScalar(1.25);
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

  useEffect(() => applyRebootSurfaceStyle(rig.scene, true, { shadowMinRadius: 0.2 }), [rig]);

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    g.position.set(m.x, sampleWorldHeight(m.x, m.z) + 0.02, m.z);
    g.rotation.y = m.yaw;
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
    <group ref={group} onPointerDown={onPointerDown} onContextMenu={onContextMenu}>
      <primitive object={rig.scene} />
      <mesh position={[0, 1.25, -0.3]} material={beaconMat}>
        <sphereGeometry args={[0.13, 12, 8]} />
      </mesh>
      <mesh position={[0, 0.7, 0]}>
        <boxGeometry args={[1.8, 1.4, 2.4]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}
