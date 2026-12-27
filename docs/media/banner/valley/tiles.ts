import * as THREE from 'three';
type P2 = [number, number];
export type Road = { kind: 'cards' | 'blocks' | 'code'; near: P2; mid: P2; far: P2; w: [number, number] };
// ── The same three steps, as cards, blocks and code. Far to near reads top to bottom. ──
const STEPS = [
  { word: 'روح الخردة', card: '#e2704f', block: '#3378c6', code: [['go to ', '#f2c66a'], ['pile', '#ede8dc']], icon: 'M16 29C9 20 6 16 6 12a10 10 0 0 1 20 0c0 4-3 8-10 17zM16 9a3 3 0 1 0 .01 0' },
  { word: 'شيل مواد', card: '#e9a93a', block: '#0a8f80', code: [['pick up', '#f2c66a']], icon: 'M5 17h22v11H5zM16 13V3m-5 5 5-5 5 5' },
  { word: 'روح المركز', card: '#3f9d92', block: '#3378c6', code: [['go to ', '#f2c66a'], ['hub', '#ede8dc']], icon: 'M4 27V15L16 5l12 10v12zM12 27v-8h8v8' },
] as const;
const slab = (w: number, d: number, h: number, r: number) => {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 }).rotateX(-Math.PI / 2);
};
const block = (w: number, d: number, h: number) => {
  const a = -w / 2, n = w * 0.12, k = d * 0.13, s = new THREE.Shape();
  // Notch on the far edge, tab on the near one, like the game's blocks.
  const top = d / 2, low = -d / 2;
  s.moveTo(a, low); s.lineTo(a + n, low); s.lineTo(a + n * 1.4, low - k); s.lineTo(a + n * 2.6, low - k); s.lineTo(a + n * 3, low); s.lineTo(w / 2, low);
  s.lineTo(w / 2, top); s.lineTo(a + n * 3, top); s.lineTo(a + n * 2.6, top - k); s.lineTo(a + n * 1.4, top - k); s.lineTo(a + n, top); s.lineTo(a, top); s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3 }).rotateX(-Math.PI / 2);
};
/** Drawn on a flatter canvas than the tile, so the camera's low angle makes the letters look right. */
function face(kind: string, i: number, ratio: number) {
  const W = 1600, H = Math.round(W * ratio * 0.47), c = document.createElement('canvas'), g = c.getContext('2d')!, s = STEPS[i];
  c.width = W; c.height = H; g.textBaseline = 'middle';
  if (kind === 'code') {
    let size = H * 0.6; g.font = `800 ${size}px BannerMono`;
    const wide = g.measureText('go to pile').width; size *= Math.min(1.7, (W * 0.88) / wide); g.font = `800 ${size}px BannerMono`;
    let x = W * 0.06;
    for (const [t, color] of s.code) { g.fillStyle = color; g.fillText(t, x, H * 0.5); x += g.measureText(t).width; }
  } else {
    const cards = kind === 'cards', k = (H * (cards ? 0.6 : 0.68)) / 32, ix = W * (cards ? 0.845 : 0.86);
    if (cards) { g.fillStyle = s.card; g.beginPath(); g.roundRect(W * 0.715, H * 0.07, W * 0.26, H * 0.86, H * 0.12); g.fill(); }
    g.save(); g.translate(ix - 16 * k, H / 2 - 16 * k); g.scale(k, k * 0.86); g.translate(0, 2.6); g.strokeStyle = '#fff'; g.lineWidth = 3.4; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(s.icon)); g.restore();
    g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = cards ? '#24272b' : '#fff';
    let size = H * 0.95; g.font = `900 ${size}px BannerArabic`; size *= Math.min(1, (W * 0.6) / g.measureText(s.word).width); g.font = `900 ${size}px BannerArabic`;
    g.fillText(s.word, W * 0.36, H * 0.47);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

/** Four tiles from far to near: the first is bare, for the person walking on it, the other three are the program. */
export function road(r: Road, ground: (x: number, z: number) => number): THREE.Group {
  const root = new THREE.Group(), n = 4;
  const curve = new THREE.CatmullRomCurve3([r.far, r.mid, r.near].map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const len = curve.getLength(), mean = (r.w[0] + r.w[1]) / 2, ratio = len / (n * mean);
  let s = 0;
  for (let i = 0; i < n; i++) {
    const w = r.w[1] + ((r.w[0] - r.w[1]) * (i + 0.5)) / n, d = w * ratio, u = (s + d / 2) / len, p = curve.getPointAt(u), t = curve.getTangentAt(u), g = new THREE.Group();
    g.position.set(p.x, ground(p.x, p.z) + 0.12, p.z); g.rotation.y = Math.atan2(t.x, t.z); s += d;
    const step = i - 1;
    const geo = r.kind === 'blocks' ? block(w, d * 0.985, 0.75) : slab(w, d * (r.kind === 'cards' ? 0.87 : 1), r.kind === 'cards' ? 0.4 : 0.35, r.kind === 'cards' ? 0.55 : 0.12);
    const color = r.kind === 'blocks' ? (step < 0 ? '#e9a32e' : STEPS[step].block) : r.kind === 'cards' ? '#fbf6ea' : '#24394a';
    const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.65 }));
    body.castShadow = body.receiveShadow = true; g.add(body);
    if (step >= 0) {
      const map = face(r.kind, step, ratio * 0.86);
      const top = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, d * 0.8).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.8, emissive: '#fff', emissiveMap: map, emissiveIntensity: r.kind === 'code' ? 0.7 : 0.15 }));
      top.position.set(0, r.kind === 'blocks' ? 0.83 : r.kind === 'cards' ? 0.48 : 0.43, r.kind === 'blocks' ? d * 0.05 : 0); top.receiveShadow = true; g.add(top);
    }
    if (r.kind === 'code') for (const side of [-1, 1]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, d), new THREE.MeshBasicMaterial({ color: '#6fe3f2', toneMapped: false }));
      edge.position.set(side * (w / 2 - 0.2), 0.45, 0); g.add(edge);
    }
    root.add(g);
  }
  return root;
}
