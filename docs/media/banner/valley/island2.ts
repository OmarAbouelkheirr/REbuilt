import * as THREE from 'three';
import type { Ground } from './ways';
/** A chunky floating rock: broken rim, stacked ledges, boulders clinging to its sides, golden sand on top. Centre x, z, half depth, half width. */
export function island2([cx, cz, rx, rz]: [number, number, number, number], ground: Ground) {
  let seed = 29; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), V = THREE.Vector3;
  const root = new THREE.Group(), n = 40, y0 = ground(cx, cz), T = Math.PI * 2;
  const rim = (a: number) => 0.95 + 0.045 * Math.sin(a * 3 + 0.8) + 0.035 * Math.sin(a * 7 + 2) + 0.02 * Math.sin(a * 11);
  const jag = Array.from({ length: n }, () => (rnd() - 0.5) * 0.09);
  // [size, depth]: a wall, a ledge going in, a wall again, and so on down to the tip.
  const prof = [[1, 0.25], [1.03, 2.6], [0.96, 4.6], [0.95, 6.8], [0.85, 8.2], [0.8, 10.8], [0.66, 12.4], [0.57, 15], [0.4, 17], [0.2, 20.2]];
  const grid = prof.map(([k, d], j) => Array.from({ length: n }, (_, i) => {
    const a = ((i + (j % 2) / 2) / n) * T, r = (rim(a) + (jag[i] + (j % 2 ? jag[(i + 1) % n] : jag[i])) / 2) * k * (j ? 1 + (rnd() - 0.5) * 0.13 : 1);
    const x = cx + Math.cos(a) * rx * r, z = cz + Math.sin(a) * rz * r;
    return new V(x, (j ? y0 : ground(x, z)) - d + (j ? (rnd() - 0.5) * 2 : 0), z);
  }));
  const paint = (tris: THREE.Vector3[], tones: string[]) => {
    const pos: number[] = [], col: number[] = [], c = new THREE.Color();
    for (let i = 0; i < tris.length; i += 3) { const mid = (tris[i].y + tris[i + 1].y + tris[i + 2].y) / 3; c.set(tones[Math.floor(rnd() * tones.length)]).multiplyScalar(1 - 0.5 * THREE.MathUtils.clamp((y0 - mid - 5) / 19, 0, 1)); for (let k = 0; k < 3; k++) { pos.push(tris[i + k].x, tris[i + k].y, tris[i + k].z); col.push(c.r, c.g, c.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; root.add(m);
  };
  const ROCK = ['#a55f35', '#8f4c2a', '#b87342', '#7d4022', '#a9683c', '#9a5530'], side: THREE.Vector3[] = [], tip = new V(cx, y0 - 24.5, cz);
  for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const q = (i + 1) % n, A = grid[j], B = grid[j + 1]; if (j % 2 === 0) side.push(A[i], A[q], B[i], A[q], B[q], B[i]); else side.push(A[i], A[q], B[q], A[i], B[q], B[i]); }
  const last = grid[prof.length - 1]; for (let i = 0; i < n; i++) side.push(last[i], last[(i + 1) % n], tip);
  paint(side, ROCK);
  // Boulders: crumpled balls half sunk in the walls, and a few lying on the sand.
  const lump = (x: number, y: number, z: number, s: number, flat = 1) => { const g = new THREE.IcosahedronGeometry(s, 1), p = g.getAttribute('position'), seen = new Map<string, number>(), out: THREE.Vector3[] = [];
    for (let i = 0; i < p.count; i++) { const v = new V().fromBufferAttribute(p, i), key = v.toArray().map((q) => q.toFixed(2)).join(), k = seen.get(key) ?? 0.78 + rnd() * 0.42; seen.set(key, k); out.push(v.multiplyScalar(k).multiply(new V(1, flat, 1)).add(new V(x, y, z))); } paint(out, ROCK); };
  for (const [a, k, d, s] of [[-2.2, 0.88, 6.6, 3.1], [-2.42, 0.86, 8.4, 2.5], [-2.62, 0.68, 13, 2.6], [2.05, 0.9, 6.4, 2.6], [2.45, 0.74, 11, 2.5]]) lump(cx + Math.cos(a) * rx * k, y0 - d, cz + Math.sin(a) * rz * k, s, 0.68);
  for (const [a, k, s] of [[-1.95, 0.86, 0.95], [-2.75, 0.82, 0.75], [2.0, 0.86, 0.85], [2.55, 0.84, 0.5], [-1.2, 0.84, 0.8], [1.1, 0.86, 0.8]]) { const x = cx + Math.cos(a) * rx * k, z = cz + Math.sin(a) * rz * k; lump(x, ground(x, z) + s * 0.25, z, s, 0.7); }
  // Sand: rings that follow the ground, with fine grains and soft patches.
  const c = document.createElement('canvas'), S = 2048; c.width = c.height = S; const g = c.getContext('2d')!; g.fillStyle = '#d6a343'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 70; i++) { const x = rnd() * S, y = rnd() * S, r = 80 + rnd() * 240, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, i % 2 ? '#e6bb6038' : '#bd862e30'); q.addColorStop(1, '#d6a34300'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  for (let i = 0; i < 5200; i++) { g.fillStyle = i % 3 ? '#f0cd80a0' : '#a9742aa0'; g.beginPath(); g.arc(rnd() * S, rnd() * S, 1 + rnd() * 2.6, 0, T); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], K = 14;
  for (let j = 0; j <= K; j++) for (let i = 0; i <= n; i++) { const e = grid[0][i % n], x = cx + ((e.x - cx) * j) / K, z = cz + ((e.z - cz) * j) / K; pos.push(x, j === K ? e.y : ground(x, z) + 0.02, z); uv.push(0.5 + (x - cx) / (2.3 * rz), 0.5 + (z - cz) / (2.3 * rz)); if (j < K && i < n) { const a = j * (n + 1) + i, b = a + n + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
  const top = new THREE.BufferGeometry(); top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); top.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); top.setIndex(idx); top.computeVertexNormals();
  if (top.getAttribute('normal').getY(n * 6) < 0) { top.setIndex(idx.reverse()); top.computeVertexNormals(); }
  const sand = new THREE.Mesh(top, new THREE.MeshStandardMaterial({ map, roughness: 1 })); sand.receiveShadow = true; root.add(sand);
  return root;
}
