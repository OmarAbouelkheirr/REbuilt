import * as THREE from 'three';
import { getPaletteHex } from '../../../style/tokens';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import type { ResourceNode } from '../../sim/types';

const SIZE = 256;
const PATCH_RADIUS = 3.5;
/** Lifts the patch just clear of the ground so it never flickers against it. */
const PATCH_LIFT = 0.03;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Repeatable pseudo-random value for one lattice point. */
function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smooth(0, 1, x - xi);
  const v = smooth(0, 1, y - yi);
  const top = hash(xi, yi) * (1 - u) + hash(xi + 1, yi) * u;
  const bottom = hash(xi, yi + 1) * (1 - u) + hash(xi + 1, yi + 1) * u;
  return top * (1 - v) + bottom * v;
}

const fbm = (x: number, y: number) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;

let wornMaterial: THREE.MeshStandardMaterial | null = null;

/** Bare, trampled earth with ragged edges that fade into the grass. One texture serves every pile. */
function getWornMaterial(): THREE.MeshStandardMaterial {
  if (wornMaterial) return wornMaterial;
  const dirt = new THREE.Color(getPaletteHex('ground-dirt')).convertLinearToSRGB();
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      const x = (i / (SIZE - 1)) * 2 - 1;
      const y = (j / (SIZE - 1)) * 2 - 1;
      const ragged = Math.hypot(x, y) + (fbm(x * 3 + 9, y * 3 + 4) - 0.5) * 0.75;
      const grain = fbm(x * 16 + 31, y * 16 + 17);
      // Grass creeps back in from the edge in tufts instead of along a clean line.
      const cover = 1 - smooth(0.25, 0.88, ragged + (grain - 0.5) * 0.22);
      const rim = 1 - smooth(0.8, 0.98, Math.hypot(x, y));
      // The heap pressed and stained the middle, so it is darker there.
      const stain = 1 - smooth(0.05, 0.6, ragged);
      const shade = 0.96 + (grain - 0.5) * 0.24 - stain * 0.16;
      const o = (j * SIZE + i) * 4;
      data[o] = Math.min(255, dirt.r * 255 * shade);
      data[o + 1] = Math.min(255, dirt.g * 255 * shade);
      data[o + 2] = Math.min(255, dirt.b * 255 * shade);
      data[o + 3] = 255 * cover * rim * 0.88;
    }
  }
  const map = new THREE.DataTexture(data, SIZE, SIZE);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  wornMaterial = new THREE.MeshStandardMaterial({
    map,
    roughness: 1,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return wornMaterial;
}

/** The worn ground under a pile, draped over the terrain. `y` is the height of the parent group. */
export function buildWornGround(x: number, z: number, y: number, rnd: () => number): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(PATCH_RADIUS * 2, PATCH_RADIUS * 2, 14, 14).rotateX(-Math.PI / 2);
  // Turned and stretched per pile so neighbours never look like copies.
  geometry.scale(0.88 + rnd() * 0.24, 1, 0.88 + rnd() * 0.24);
  geometry.rotateY(rnd() * Math.PI * 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, sampleWorldHeight(x + pos.getX(i), z + pos.getZ(i)) - y + PATCH_LIFT);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, getWornMaterial());
  mesh.receiveShadow = true;
  mesh.raycast = () => undefined;
  return mesh;
}

/** Small leftovers nobody bothered to carry: what still shows once the pile is used up. */
export function buildLeftovers(
  kind: ResourceNode['kind'],
  x: number,
  z: number,
  y: number,
  rnd: () => number,
): THREE.Group {
  const mat = (token: Parameters<typeof getPaletteHex>[0]) =>
    new THREE.MeshStandardMaterial({ color: getPaletteHex(token), roughness: 0.9 });
  const stone = mat('concrete-mid');
  const [main, accent] =
    kind === 'supplies' ? [mat('wood-crate'), mat('wood-crate')] : [mat('steel-slate'), mat('accent-rust')];
  const group = new THREE.Group();
  const drop = (mesh: THREE.Mesh, minR: number, maxR: number, sink: number) => {
    const a = rnd() * Math.PI * 2;
    const r = minR + rnd() * (maxR - minR);
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    mesh.position.set(px, sampleWorldHeight(x + px, z + pz) - y + sink, pz);
    mesh.rotation.set((rnd() - 0.5) * 0.3, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.3);
    group.add(mesh);
  };
  // Torn plates or broken boards, lying flat and half sunk.
  for (let i = 0; i < 3; i++) {
    const size: [number, number, number] =
      kind === 'supplies' ? [0.75 + rnd() * 0.35, 0.06, 0.16] : [0.4 + rnd() * 0.3, 0.06, 0.28 + rnd() * 0.18];
    drop(new THREE.Mesh(new THREE.BoxGeometry(...size), i === 1 ? accent : main), 0.4, 1.7, 0.05);
  }
  // A rod or a slat.
  drop(new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.08), accent), 0.3, 1.3, 0.06);
  for (let i = 0; i < 7; i++) {
    drop(new THREE.Mesh(new THREE.DodecahedronGeometry(0.07 + rnd() * 0.1, 0), stone), 0.5, 2.3, 0.04);
  }
  return group;
}
