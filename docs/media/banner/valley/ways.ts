import * as THREE from 'three';
export type P2 = [number, number];
export type Ground = (x: number, z: number) => number;
/** Three curved roads of commands on one natural dirt track. pts run from the viewer to the city. */
export type Ways = { eye: [number, number, number]; dirt: { pts: P2[]; w: [number, number] }[]; roads: { kind: 'cards' | 'blocks' | 'code'; pts: P2[]; w: [number, number] }[] };

// Near to far on screen is bottom to top, so the first step is the far one.
const STEPS = [
  { word: 'روح المركز', color: '#2f9e8f', block: '#2f78cf', code: [['go to ', '#ffd27a'], ['hub', '#ffffff']], icon: 'M4 27V15L16 5l12 10v12zM12 27v-8h8v8' },
  { word: 'شيل مواد', color: '#eda52b', block: '#0d9684', code: [['pick up', '#ffd27a']], icon: 'M5 17h22v11H5zM16 13V3m-5 5 5-5 5 5' },
  { word: 'روح الخردة', color: '#e2704f', block: '#e39a1f', code: [['go to ', '#ffd27a'], ['pile', '#ffffff']], icon: 'M16 29C9 20 6 16 6 12a10 10 0 0 1 20 0c0 4-3 8-10 17zM16 9a3 3 0 1 0 .01 0' },
] as const;

const extrude = (s: THREE.Shape, h: number) => new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 4, curveSegments: 16 }).rotateX(-Math.PI / 2);
export function slab(w: number, d: number, r: number) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** Tapers from the near width to the far one, tab toward the viewer, notch behind. */
function block(near: number, far: number, d: number, tab: boolean) {
  const s = new THREE.Shape(), k = 0.62, t = 0.9, y0 = -d / 2, y1 = d / 2;
  s.moveTo(-near / 2, y0);
  if (tab) { s.lineTo(-t - 0.35, y0); s.lineTo(-t, y0 - k); s.lineTo(t, y0 - k); s.lineTo(t + 0.35, y0); }
  s.lineTo(near / 2, y0); s.lineTo(far / 2, y1);
  s.lineTo(t + 0.45, y1); s.lineTo(t + 0.1, y1 - k); s.lineTo(-t - 0.1, y1 - k); s.lineTo(-t - 0.45, y1); s.lineTo(-far / 2, y1); s.closePath();
  return s;
}
/** squash: how flat the camera sees the tile, so the drawing looks undistorted from there. */
function face(kind: string, i: number, w: number, d: number, squash: number) {
  const W = 1200, H = Math.round((W * d * squash) / w), c = document.createElement('canvas'), g = c.getContext('2d')!, s = STEPS[i];
  c.width = W; c.height = H; g.textBaseline = 'middle'; g.textAlign = 'center';
  if (kind === 'code') {
    g.font = '800 100px BannerMono';
    g.font = `800 ${(100 * W * 0.99) / g.measureText('go to pile').width}px BannerMono`; g.textAlign = 'left';
    let x = W * 0.005; for (const [t, col] of s.code) { g.fillStyle = col; g.fillText(t, x, H / 2); x += g.measureText(t).width; }
  } else {
    const cards = kind === 'cards', band = H * 0.5;
    if (cards) { g.fillStyle = s.color; g.beginPath(); g.roundRect(W * 0.03, H * 0.045, W * 0.94, band, 70); g.fill(); }
    const k = (H * 0.4) / 32; g.save(); g.translate(W / 2 - 16 * k, (cards ? H * 0.045 + band / 2 : H * 0.36) - 16 * k); g.scale(k, k);
    g.strokeStyle = '#fff'; g.lineWidth = 3.6; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(s.icon)); g.restore();
    g.direction = 'rtl'; g.fillStyle = cards ? '#1d2a33' : '#fff';
    let size = H * (cards ? 0.33 : 0.36); g.font = `900 ${size}px BannerArabic`; size *= Math.min(1, (W * 0.9) / g.measureText(s.word).width); g.font = `900 ${size}px BannerArabic`;
    g.fillText(s.word, W / 2, H * (cards ? 0.76 : 0.755));
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
export const curveOf = (pts: P2[]) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
/** A strip that follows the ground. k: share of the width, y: height above ground. */
export function ribbon(pts: P2[], w: [number, number], ground: Ground, y: number, from = -1, to = 1) {
  const c = curveOf(pts), n = 140, m = 10, pos: number[] = [], uv: number[] = [], idx: number[] = [], len = c.getLength();
  for (let i = 0; i <= n; i++) {
    const u = i / n, v = c.getPointAt(u), t = c.getTangentAt(u), half = THREE.MathUtils.lerp(w[0], w[1], u) / 2;
    for (let j = 0; j <= m; j++) {
      const o = (from + ((to - from) * j) / m) * half, x = v.x - t.z * o, z = v.z + t.x * o;
      pos.push(x, ground(x, z) + y, z); uv.push(j / m, (u * len) / 24);
      if (i < n && j < m) { const a = i * (m + 1) + j, b = a + m + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (g.getAttribute('normal').getY(0) < 0) { g.setIndex(idx.reverse()); g.computeVertexNormals(); }
  return g;
}
export function dirtTexture() {
  const W = 256, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d')!, d = g.createImageData(W, H), T = Math.PI * 2;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = y / H, side = Math.abs(x / W - 0.5) * 2, s = x < W / 2 ? 0 : 2.1;
    const edge = 0.74 + 0.07 * Math.sin(v * T * 2 + s) + 0.05 * Math.sin(v * T * 5 + s * 2) + 0.025 * Math.sin(v * T * 13 + s);
    const a = 1 - THREE.MathUtils.smoothstep(side, edge - 0.2, edge + 0.2), tone = 1 + 0.03 * Math.sin(v * T * 3 + x / 40) - 0.05 * Math.exp(-(((side - 0.36) / 0.1) ** 2)), i = (y * W + x) * 4;
    d.data[i] = 196 * tone; d.data[i + 1] = 163 * tone; d.data[i + 2] = 118 * tone; d.data[i + 3] = 255 * a;
  }
  g.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t;
}
export function ways({ eye, dirt, roads }: Ways, ground: Ground): THREE.Group {
  const root = new THREE.Group(), map = dirtTexture(); root.userData.x = 8;
  dirt.forEach((p, i) => {
    const m = new THREE.Mesh(ribbon(p.pts, p.w, ground, 0.1 + i * 0.012), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1 }));
    m.receiveShadow = true; m.renderOrder = 1 + i; root.add(m);
  });
  const eyeY = ground(eye[0], eye[2]) + eye[1];
  for (const r of roads) {
    const c = curveOf(r.pts), len = c.getLength(), n = 3, gap = r.kind === 'cards' ? 0.13 : 0;
    // Tiles get shorter with their width.
    const wAt = (u: number) => THREE.MathUtils.lerp(r.w[0], r.w[1], u);
    if (r.kind === 'code') {
      const add = (y: number, a: number, b: number, mat: THREE.Material) => { const m = new THREE.Mesh(ribbon(r.pts, r.w, ground, y, a, b), mat); m.receiveShadow = true; m.renderOrder = 6; root.add(m); return m; };
      for (let k = 0; k <= 8; k++) add(0.12 + k * 0.05, -1, 1, new THREE.MeshStandardMaterial({ color: '#142634', roughness: 0.55, side: THREE.DoubleSide })).castShadow = k === 8;
      for (const s of [-1, 1]) add(0.55, s * 0.93 - 0.025, s * 0.93 + 0.025, new THREE.MeshBasicMaterial({ color: '#6fe3f2', toneMapped: false }));
    }
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u = u0 + 0.5 / n, d = len / n, w = wAt(u), p = c.getPointAt(u), g = new THREE.Group();
      const y = ground(p.x, p.z), dist = Math.hypot(eye[0] - p.x, eye[2] - p.z), squash = (eyeY - y) / Math.hypot(dist, eyeY - y);
      g.position.set(p.x, y + 0.14, p.z); const back = Math.atan2(eye[0] - root.userData.x, 0); g.rotation.y = back + (Math.atan2(eye[0] - p.x, eye[2] - p.z) - back) * 0.25;
      const h = r.kind === 'code' ? 0 : 0.42, dd = d * (1 - gap);
      if (r.kind !== 'code') {
        const body = new THREE.Mesh(extrude(r.kind === 'cards' ? slab(w, dd, 0.8) : block(wAt(u0), wAt(u0 + 1 / n), d - 0.26, true), h), new THREE.MeshStandardMaterial({ color: r.kind === 'cards' ? '#fffaf0' : STEPS[i].block, roughness: 0.6 }));
        body.castShadow = body.receiveShadow = true; g.add(body);
      }
      const fw = w * (r.kind === 'cards' ? 0.98 : r.kind === 'code' ? 0.8 : 0.84), fd = dd * (r.kind === 'cards' ? 0.98 : 0.84), t = face(r.kind, i, fw, fd, squash);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(fw, fd).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, emissive: '#fff', emissiveMap: t, emissiveIntensity: r.kind === 'code' ? 0.8 : 0.15 }));
      top.position.y = h + (r.kind === 'code' ? 0.5 : 0.15); top.renderOrder = 8; top.receiveShadow = true; g.add(top);
      root.add(g);
    }
  }
  return root;
}
