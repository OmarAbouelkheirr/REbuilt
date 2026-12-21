import { useMemo } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeInPlace } from '../mergedModel';
import { getPaletteHex } from '../../../style/tokens';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import type { ResourceNode } from '../../sim/types';
import { buildLeftovers, buildWornGround } from '../meshes/salvageGround';
import { ASSETS, clonePart, useModel } from '../models';

/** Creates a rich, layered industrial scrap-salvage heap whose chunks vanish as it depletes. */
function buildScrapChunks(resScene: THREE.Object3D, rnd: () => number): THREE.Object3D[] {
  const steelDark = new THREE.MeshStandardMaterial({
    color: getPaletteHex('steel-dark'),
    roughness: 0.65,
    metalness: 0.35,
  });
  const steelSlate = new THREE.MeshStandardMaterial({
    color: getPaletteHex('steel-slate'),
    roughness: 0.7,
    metalness: 0.25,
  });
  const rust = new THREE.MeshStandardMaterial({
    color: getPaletteHex('accent-rust'),
    roughness: 0.85,
    metalness: 0.15,
  });
  const concrete = new THREE.MeshStandardMaterial({
    color: getPaletteHex('concrete-mid'),
    roughness: 0.92,
  });
  const amber = new THREE.MeshStandardMaterial({
    color: getPaletteHex('safety-amber'),
    roughness: 0.58,
  });
  const cyan = new THREE.MeshStandardMaterial({
    color: getPaletteHex('tech-cyan'),
    roughness: 0.45,
    metalness: 0.2,
  });

  const chunks: THREE.Object3D[] = [];

  // 1. Center heavy salvaged generator/machinery housing (tallest anchor piece)
  const core = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.05, 1.2), steelSlate);
  body.position.set(0, 0.52, 0);
  body.rotation.set(0.08, 0.35, -0.1);
  core.add(body);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 1.24), amber);
  stripe.position.set(0, 0.72, 0);
  stripe.rotation.set(0.08, 0.35, -0.1);
  core.add(stripe);
  const brokenPlate = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 1.45), rust);
  brokenPlate.position.set(0.35, 1.08, -0.12);
  brokenPlate.rotation.set(0.22, -0.4, 0.28);
  core.add(brokenPlate);
  chunks.push(core);

  // 2. Stacked steel I-beams / girders leaning over the core
  const girders = new THREE.Group();
  for (let i = 0; i < 3; i++) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.2, 0.22), i === 1 ? rust : steelDark);
    beam.position.set(-0.35 + i * 0.28, 0.58 + i * 0.2, 0.45 - i * 0.22);
    beam.rotation.set(0.18, 0.5 + i * 0.35, 0.34 - i * 0.12);
    girders.add(beam);
  }
  chunks.push(girders);

  // 3. Heavy bolted industrial steel crate (left-front)
  const crate = new THREE.Group();
  const cBox = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.88, 1.05), steelDark);
  cBox.position.set(-1.15, 0.44, 0.65);
  cBox.rotation.y = 0.42;
  crate.add(cBox);
  const cTrim = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.14, 1.1), amber);
  cTrim.position.set(-1.15, 0.78, 0.65);
  cTrim.rotation.y = 0.42;
  crate.add(cTrim);
  chunks.push(crate);

  // 4. Cluster of weathered rust oil drums (right-back)
  const drums = new THREE.Group();
  const d1 = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 1.05, 12), rust);
  d1.position.set(1.25, 0.52, -0.55);
  drums.add(d1);
  const d2 = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.0, 12), steelSlate);
  d2.position.set(1.65, 0.36, 0.25);
  d2.rotation.set(Math.PI / 2, 0.3, 0.6);
  drums.add(d2);
  chunks.push(drums);

  // 5. Salvage cable reel + cyan conduit pipes (front-right accent)
  const pipes = new THREE.Group();
  const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.42, 12), steelDark);
  spool.position.set(0.85, 0.45, 1.15);
  spool.rotation.set(Math.PI / 2, 0, 0.4);
  pipes.add(spool);
  const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.46, 12), cyan);
  coil.position.set(0.85, 0.45, 1.15);
  coil.rotation.set(Math.PI / 2, 0, 0.4);
  pipes.add(coil);
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.75, 10), cyan);
  pipe.position.set(0.25, 0.3, 1.35);
  pipe.rotation.set(0.1, 0.4, Math.PI / 2 - 0.15);
  pipes.add(pipe);
  chunks.push(pipes);

  // 6. Broken concrete slab + rebar rubble (back-left)
  const rubble = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.38, 1.1), concrete);
  slab.position.set(-1.1, 0.22, -0.95);
  slab.rotation.set(0.15, -0.5, -0.2);
  rubble.add(slab);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.9), rust);
  plate.position.set(-0.6, 0.55, -0.9);
  plate.rotation.set(-0.25, 0.3, 0.22);
  rubble.add(plate);
  chunks.push(rubble);

  // 7–9. Layered resource kit scrap/ingot/PCB accents
  const extraParts: Array<[string, number, number, number, number]> = [
    ['res_steel_ingots', 1.85, -0.15, 0.12, -1.25],
    ['res_scrap_metal', 2.0, 0.65, 0.95, 0.2],
    ['res_electronics_pcb', 1.7, -0.55, 0.88, 0.55],
  ];
  for (const [name, sc, x, y, z] of extraParts) {
    const p = clonePart(resScene, name);
    p.position.set(x, y, z);
    p.rotation.y = rnd() * Math.PI * 2;
    p.scale.setScalar(sc);
    chunks.push(p);
  }

  return chunks;
}

/** Creates a well-organized Food / Supply Cache on wooden pallets with crates & canisters. */
function buildSupplyChunks(resScene: THREE.Object3D, rnd: () => number): THREE.Object3D[] {
  const wood = new THREE.MeshStandardMaterial({
    color: getPaletteHex('wood-crate'),
    roughness: 0.85,
  });
  const teal = new THREE.MeshStandardMaterial({
    color: getPaletteHex('accent-teal'),
    roughness: 0.62,
  });
  const amber = new THREE.MeshStandardMaterial({
    color: getPaletteHex('safety-amber'),
    roughness: 0.55,
  });
  const concrete = new THREE.MeshStandardMaterial({
    color: getPaletteHex('concrete-light'),
    roughness: 0.82,
  });

  const chunks: THREE.Object3D[] = [];

  // 1. Stacked wooden supply crates on pallet (center)
  const stack = new THREE.Group();
  const pallet = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.18, 2.0), wood);
  pallet.position.set(0, 0.09, 0);
  stack.add(pallet);
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.82, 0.95), wood);
  c1.position.set(-0.45, 0.58, -0.2);
  stack.add(c1);
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(1.09, 0.16, 0.99), teal);
  b1.position.set(-0.45, 0.72, -0.2);
  stack.add(b1);
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.88), concrete);
  c2.position.set(0.58, 0.53, 0.15);
  c2.rotation.y = 0.25;
  stack.add(c2);
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.14, 0.92), amber);
  b2.position.set(0.58, 0.66, 0.15);
  b2.rotation.y = 0.25;
  stack.add(b2);
  chunks.push(stack);

  // 2. Top ration crate
  const topCrate = new THREE.Group();
  const tc = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.62, 0.76), wood);
  tc.position.set(-0.35, 1.3, -0.15);
  tc.rotation.y = -0.2;
  topCrate.add(tc);
  const tb = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.12, 0.8), amber);
  tb.position.set(-0.35, 1.42, -0.15);
  tb.rotation.y = -0.2;
  topCrate.add(tb);
  chunks.push(topCrate);

  // 3. Insulated water/ration barrels
  const barrels = new THREE.Group();
  const br1 = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.95, 12), teal);
  br1.position.set(-1.35, 0.48, 0.55);
  barrels.add(br1);
  const br2 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.88, 12), concrete);
  br2.position.set(1.25, 0.44, -0.65);
  barrels.add(br2);
  chunks.push(barrels);

  // 4–6. Resource kit supply crates & canisters
  const extraParts: Array<[string, number, number, number, number]> = [
    ['res_supply_crate', 2.0, 0.95, 0.1, 0.95],
    ['res_fuel_canister', 1.85, -0.85, 0.1, 1.05],
    ['res_supply_crate', 1.8, -0.1, 0.1, -1.15],
  ];
  for (const [name, sc, x, y, z] of extraParts) {
    const p = clonePart(resScene, name);
    p.position.set(x, y, z);
    p.rotation.y = rnd() * Math.PI * 2;
    p.scale.setScalar(sc);
    chunks.push(p);
  }

  return chunks;
}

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

  const y = sampleWorldHeight(n.x, n.z) + 0.02;

  const { pile, ground, leftovers } = useMemo(() => {
    const group = new THREE.Group();
    let seed = Math.abs(n.x * 13.1 + n.z * 7.7) + 1;
    const rnd = () => {
      seed = (seed * 9301 + 49297) % 233280;
      return seed / 233280;
    };
    const chunks =
      n.kind === 'supplies' ? buildSupplyChunks(res.scene, rnd) : buildScrapChunks(res.scene, rnd);
    for (const c of chunks) group.add(c);
    group.rotation.y = rnd() * Math.PI * 2;
    // Outlined and merged per chunk (same look, far fewer draw calls); chunks stay separate
    // because the pile hides them one by one as it is gathered.
    mergeInPlace(group, { outlineThickness: 0.06, shadowMinRadius: 0.2 }, (o) => o.parent === group);

    // Worn earth and a few leftovers keep the spot believable once the pile is used up.
    const wornGround = buildWornGround(n.x, n.z, y, rnd);
    const litter = buildLeftovers(n.kind, n.x, n.z, y, rnd);
    mergeInPlace(litter, { outlineThickness: 0.02, shadowMinRadius: 0.2 });

    return { pile: group, ground: wornGround, leftovers: litter };
  }, [n.kind, n.x, n.z, y, res.scene]);

  useFrame(() => {
    const visible =
      n.amount <= 0 ? 0 : Math.max(1, Math.ceil((n.amount / Math.max(1, n.max)) * pile.children.length));
    pile.children.forEach((c, i) => {
      c.visible = i < visible;
    });
  });

  return (
    <group
      position={[n.x, y, n.z]}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onContextMenu={onContextMenu}
    >
      <primitive object={ground} />
      <primitive object={leftovers} />
      <primitive object={pile} />
      {/* Generous invisible hit area so piles are easy to click. */}
      <mesh position={[0, 0.8, 0]}>
        <cylinderGeometry args={[2.6, 2.6, 1.6, 12]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}
