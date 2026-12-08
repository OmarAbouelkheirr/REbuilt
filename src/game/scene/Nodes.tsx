import { useEffect, useMemo } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { applyRebootSurfaceStyle } from '../../render/outlines';
import { sampleWorldHeight } from '../../world/mapTerrain';
import type { ResourceNode } from '../sim/types';
import { ASSETS, clonePart, useModel } from './models';

const MATERIAL_PARTS: Array<['res' | 'ind', string, number]> = [
  ['ind', 'Prop_Crate_Steel_A', 0.8],
  ['res', 'res_scrap_metal', 2.2],
  ['res', 'res_steel_ingots', 1.9],
  ['ind', 'Prop_Barrel_Rust', 0.9],
  ['res', 'res_timber_bundle', 1.8],
  ['res', 'res_scrap_metal', 2.0],
  ['res', 'res_electronics_pcb', 1.8],
  ['ind', 'Prop_Cable_Coil', 0.9],
  ['res', 'res_scrap_metal', 1.6],
];

const SUPPLY_PARTS: Array<['res' | 'ind', string, number]> = [
  ['ind', 'Prop_Crate_Wood_A', 0.85],
  ['res', 'res_supply_crate', 2.0],
  ['ind', 'Prop_Barrel_Slate', 0.85],
  ['ind', 'Prop_Crate_Wood_B', 0.8],
  ['res', 'res_supply_crate', 1.8],
  ['ind', 'Prop_Tank_Small', 0.6],
  ['res', 'res_fuel_canister', 1.8],
  ['res', 'res_supply_crate', 1.7],
];

/** A salvage pile or supply cache; pieces disappear as it is used up. */
export function NodeView({
  n,
  onPointerDown,
  onClick,
  onContextMenu,
}: {
  n: ResourceNode;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onContextMenu: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const res = useModel(ASSETS.props.resources);
  const ind = useModel(ASSETS.props.industrial);
  const pile = useMemo(() => {
    const group = new THREE.Group();
    const parts = n.kind === 'supplies' ? SUPPLY_PARTS : MATERIAL_PARTS;
    let seed = n.x * 13.1 + n.z * 7.7;
    const rnd = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    parts.forEach(([kit, name, scale], i) => {
      const p = clonePart(kit === 'res' ? res.scene : ind.scene, name);
      const a = (i / parts.length) * Math.PI * 2 + rnd() * 0.6;
      const r = i === 0 ? 0 : 0.9 + rnd() * 1.3;
      p.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      p.rotation.y = rnd() * Math.PI * 2;
      p.scale.setScalar(scale);
      group.add(p);
    });
    return group;
  }, [n.kind, n.x, n.z, res.scene, ind.scene]);

  useEffect(
    () =>
      applyRebootSurfaceStyle(pile, true, {
        outlineThickness: 0.06,
        shadowMinRadius: 0.2,
      }),
    [pile],
  );

  useFrame(() => {
    const visible =
      n.amount <= 0 ? 0 : Math.max(1, Math.ceil((n.amount / Math.max(1, n.max)) * pile.children.length));
    pile.children.forEach((c, i) => {
      c.visible = i < visible;
    });
  });

  return (
    <group
      position={[n.x, sampleWorldHeight(n.x, n.z) + 0.02, n.z]}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      <primitive object={pile} />
      {/* Generous invisible hit area so piles are easy to click. */}
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[2.6, 2.6, 1.6, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}
