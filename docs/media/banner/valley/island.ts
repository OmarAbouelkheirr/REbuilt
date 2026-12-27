import * as THREE from 'three';
import type { Ground, P2 } from './ways';
/** A floating low-poly rock with a sandy top that follows the game's ground: centre x, z, then half depth and half width. */
export function island([cx, cz, rx, rz]: [number, number, number, number], ground: Ground) {
  let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const root = new THREE.Group(), n = 40, rim = Array.from({ length: n }, (_, i) => 0.95 + 0.05 * Math.sin(i * 0.9) + rnd() * 0.07);
  const at = (i: number, k: number): P2 => { const a = (i / n) * Math.PI * 2, r = rim[i % n] * k; return [cx + Math.cos(a) * rx * r, cz + Math.sin(a) * rz * r]; };
  const add = (tris: THREE.Vector3[], tones: string[], smooth = false) => {
    const pos: number[] = [], col: number[] = [], c = new THREE.Color();
    tris.forEach((v, i) => { if (i % 3 === 0) c.set(tones[Math.floor(rnd() * tones.length)]); pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: !smooth, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; root.add(m);
  };
  const ks = [0, 0.2, 0.4, 0.6, 0.8, 0.93, 1], top: THREE.Vector3[] = [], y0 = ground(cx, cz);
  const tp = (i: number, j: number) => { const [x, z] = at(i % n, ks[j]); return new THREE.Vector3(x, ground(x, z) + (j === 6 ? -0.35 : 0.02), z); };
  for (let j = 0; j < 6; j++) for (let i = 0; i < n; i++) { const a = tp(i, j), b = tp(i + 1, j), c = tp(i + 1, j + 1), d = tp(i, j + 1); if (j) top.push(a, b, c); top.push(a, c, d); }
  add(top, ['#dcb566'], true);
  // Rock: rings that shrink on the way down, each corner pushed about, three hanging tips.
  const rings = [[1, 0], [1.03, 2.2], [0.9, 5.4], [0.7, 9], [0.46, 12.6], [0.2, 16.4]], grid = rings.map(([k, d], j) => Array.from({ length: n }, (_, i) => {
    const [x, z] = at(i, k * (j ? 0.94 + rnd() * 0.12 : 1)), y = j ? y0 - d * (0.86 + rnd() * 0.28) - (j > 2 ? Math.max(0, Math.sin((i / n) * Math.PI * 6)) * 2.2 : 0) : ground(x, z) - 0.35;
    return new THREE.Vector3(x, y, z);
  }));
  const side: THREE.Vector3[] = [], tip = new THREE.Vector3(cx, y0 - 21, cz + 1.5);
  for (let j = 0; j < 5; j++) for (let i = j % 2; i < n + (j % 2); i += 2) { const a = grid[j][i % n], b = grid[j][(i + 2) % n], c = grid[j + 1][(i + 1) % n], d = grid[j + 1][(i + 3) % n]; side.push(a, b, c, b, d, c); }
  for (let i = 0; i < n; i += 2) side.push(grid[5][(i + 1) % n], grid[5][(i + 3) % n], tip);
  // Close the odd corners left between the smooth rim above and the coarser rock below.
  for (let i = 0; i < n; i += 2) side.push(grid[0][i], grid[0][i + 1], grid[0][(i + 2) % n]);
  add(side, ['#b85d3b', '#a9512f', '#c56b45', '#9c4a2c']);
  for (let i = 0; i < 15; i++) {
    const a = rnd() * Math.PI * 2, k = 0.86 + rnd() * 0.08, x = cx + Math.cos(a) * rx * k, z = cz + Math.sin(a) * rz * k, s = 0.35 + rnd() * 0.75;
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), new THREE.MeshStandardMaterial({ color: i % 2 ? '#b85d3b' : '#c98452', roughness: 1, flatShading: true })); m.position.set(x, ground(x, z) + s * 0.25, z); m.scale.y = 0.7; m.rotation.y = a * 3; m.castShadow = m.receiveShadow = true; root.add(m);
  }
  return root;
}
