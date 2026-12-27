import * as THREE from 'three';
import type { Ground } from './ways';
/** v37's golden sand laid over the valley floor, just above the grass; trees and rocks stand through it. */
export function sand(ground: Ground) {
  let seed = 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const c = document.createElement('canvas'), S = 2048; c.width = c.height = S; const g = c.getContext('2d')!; g.fillStyle = '#d0a05c'; g.fillRect(0, 0, S, S);
  const wrap = (x: number, y: number, r: number, f: (x: number, y: number) => void) => { for (const a of [-S, 0, S]) for (const b of [-S, 0, S]) if (x + a > -r && x + a < S + r && y + b > -r && y + b < S + r) f(x + a, y + b); };
  for (let i = 0; i < 60; i++) { const r = 120 + rnd() * 260, col = i % 2 ? '#e3b96a' : '#bd8638'; wrap(rnd() * S, rnd() * S, r, (x, y) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col + '40'); q.addColorStop(1, col + '00'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }); }
  for (let i = 0; i < 2600; i++) { g.fillStyle = i % 3 ? '#efcf8a90' : '#a8752e90'; g.beginPath(); g.arc(rnd() * S, rnd() * S, 1.2 + rnd() * 2.6, 0, 7); g.fill(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16; map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const N = 260, W = 340, pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = -90 + (W * i) / N, z = -W / 2 + (W * j) / N; pos.push(x, ground(x, z) + 0.07, z); uv.push(x / 46, z / 46); if (i < N && j < N) { const a = j * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); m.setIndex(idx); m.computeVertexNormals();
  const o = new THREE.Mesh(m, new THREE.MeshStandardMaterial({ map, roughness: 1 })); o.receiveShadow = true; return o;
}
