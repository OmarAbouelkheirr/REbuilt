import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { curveOf, dirtTexture, ribbon, type Ground, type P2 } from './ways';
import { robot } from './ways2';
import { helper } from './helper';
import { boardEn } from './boardEn';
/** Real roads (dirt, concrete plates, asphalt), each starting at a sign that shows that level's editor from the game. */
export type Signs = {
  dirt: { pts: P2[]; w: [number, number] }[]; /** One road for all three, and where its surface changes, 0 to 1. */ one?: { pts: P2[]; cut: [number, number] };
  /** The round square where they meet: x, z, radius. */ plaza?: [number, number, number]; plates: P2[]; asphalt: P2[]; w: number;
  signs: { kind: 'cards' | 'blocks' | 'code'; at: P2; turn: number; scale?: number }[]; size: [number, number];
  robot?: { at: P2; scale: number };
  /** Colour over the dirt road. */ tint?: string;
  /** The dirt road starts softly over this length. */ fade?: number;
  /** Commands in English on the signs, and the full-body robot. */ english?: boolean;
};
const INK = '#24272B', CREAM = '#F3ECDD', PANEL = '#3B4148';
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; return o; };
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const PIN = 'M16 29C9 20 6 16 6 12a10 10 0 0 1 20 0c0 4-3 8-10 17zM16 9a3 3 0 1 0 .01 0', UP = 'M5 17h22v11H5zM16 13V3m-5 5 5-5 5 5', DOWN = 'M5 17h22v11H5zM16 3v10m-5-5 5 5 5-5', LOOP = 'M5 14v-1a5 5 0 0 1 5-5h16m-5-5 5 5-5 5M27 18v1a5 5 0 0 1-5 5H6m5 5-5-5 5-5';
type G = CanvasRenderingContext2D;
const icon = (g: G, d: string, x: number, y: number, size: number, line: string, fill?: string) => { g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 32, size / 32); const p = new Path2D(d); if (fill) { g.fillStyle = fill; g.fill(p, 'evenodd'); } g.strokeStyle = line; g.lineWidth = 2.8; g.lineCap = g.lineJoin = 'round'; g.stroke(p); g.restore(); };
const box = (g: G, x: number, y: number, w: number, h: number, r: number | number[], fill: string, line?: string, lw = 7) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
const say = (g: G, t: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = 'right') => { g.font = `800 ${size}px BannerArabic`; g.direction = 'rtl'; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(t, x, y); };
/** Blockly's own outline: notch on top, tab below, right-to-left like the game. */
function blockly(g: G, right: number, y: number, w: number, h: number, color: string, arm = 0, foot = 0) {
  const x = right - w, r = 12, n = right - 60, inner = right - 46, hh = arm || h;
  const notch = (px: number, py: number, dir: 1 | -1) => { if (dir === 1) { g.lineTo(px - 62, py); g.lineTo(px - 48, py + 16); g.lineTo(px - 14, py + 16); g.lineTo(px, py); } else { g.lineTo(px, py); g.lineTo(px - 14, py + 16); g.lineTo(px - 48, py + 16); g.lineTo(px - 62, py); } };
  g.beginPath(); g.moveTo(x + r, y); notch(n, y, 1); g.lineTo(right - r, y); g.quadraticCurveTo(right, y, right, y + r); g.lineTo(right, y + h - r); g.quadraticCurveTo(right, y + h, right - r, y + h); notch(n, y + h, -1); g.lineTo(x + r, y + h);
  if (arm) { g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + h - foot + r); g.quadraticCurveTo(x, y + h - foot, x + r, y + h - foot); g.lineTo(inner, y + h - foot); g.lineTo(inner, y + hh); g.lineTo(x + r, y + hh); }
  g.quadraticCurveTo(x, y + hh, x, y + hh - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  g.fillStyle = color; g.fill(); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 5; g.stroke();
}
const LEVEL = { cards: 'مبتدئ', blocks: 'متوسط', code: 'محترف' };
function board(kind: keyof typeof LEVEL, W: number, H: number) {
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = PANEL; g.fillRect(0, 0, W, H);
  g.fillStyle = '#E09F2D'; g.fillRect(0, 0, W, 210); g.fillStyle = INK; g.fillRect(0, 206, W, 9);
  say(g, LEVEL[kind], W / 2, 100, 150, INK, 'center');
  const top = 250, m = 44, short = H < W;
  if (kind === 'cards') {
    const rows: string[][] = [[PIN, 'روح للخردة', '#B85D3B'], [UP, 'شيل مواد', '#C98A2B'], [PIN, 'روح للمركز', '#B85D3B'], [DOWN, 'نزّل كله', '#C98A2B']], n = short ? 3 : 4, h = (H - top - m + 14) / n; rows.length = n;
    rows.forEach(([d, t, col], i) => { const y = top + i * h, hh = h - 26, x = m, w = W - 2 * m;
      box(g, x, y + 9, w, hh, 26, INK); box(g, x, y, w, hh, 26, i === 0 ? '#FBE3A2' : CREAM); g.save(); g.beginPath(); g.roundRect(x, y, w, hh, 26); g.clip(); g.fillStyle = col; g.fillRect(x + w - 26, y, 26, hh); g.restore(); g.beginPath(); g.roundRect(x, y, w, hh, 26); g.strokeStyle = INK; g.lineWidth = 8; g.stroke();
      icon(g, d, x + w - 118, y + hh / 2, 100, INK, col); say(g, t, x + w - 200, y + hh / 2 - 4, 92, INK); });
  } else if (kind === 'blocks') {
    box(g, 28, top - 12, W - 56, H - top - 16, 22, '#F7F5EF'); g.fillStyle = '#d5d0c4'; for (let x = 60; x < W - 40; x += 44) for (let y = top + 16; y < H - 40; y += 44) g.fillRect(x, y, 5, 5);
    const R = W - 62, h = short ? 113 : 134, y0 = top + (short ? 8 : 24), n = short ? 3 : 4, foot = short ? 62 : 78; blockly(g, R, y0, 700, (n + 1) * h + foot, '#BE6610', h, foot);
    say(g, 'كرّر', R - 34, y0 + h / 2 + 4, 78, '#fff'); box(g, R - 262, y0 + h / 2 - 37, 84, 74, 12, '#fff'); g.font = '800 64px BannerMono'; g.textAlign = 'center'; g.fillStyle = INK; g.fillText('4', R - 220, y0 + h / 2 + 2); say(g, 'مرات', R - 288, y0 + h / 2 + 4, 78, '#fff');
    ([['روح للخردة', '#3378C6', 500], ['شيل مواد', '#008778', 420], ['روح للمركز', '#3378C6', 530], ['نزّل كله', '#008778', 400]] as const).slice(0, n).forEach(([t, col, w], i) => { const y = y0 + h * (i + 1); blockly(g, R - 46, y, w, h, col); say(g, t, R - 82, y + h / 2 + 4, 76, '#fff'); });
  } else {
    box(g, 28, top - 12, W - 56, H - top - 16, 22, '#1B2026'); const lh = short ? 128 : 152; g.textBaseline = 'middle'; g.direction = 'ltr'; g.textAlign = 'left';
    ([[['repeat ', '#7FD6C8'], ['4', '#F29A78'], [' times:', '#7FD6C8']], [['  go to ', '#F2C66A'], ['pile', '#EDE8DC']], [['  pick up', '#F2C66A']], [['  go to ', '#F2C66A'], ['hub', '#EDE8DC']], [['  drop ', '#F2C66A'], ['all', '#EDE8DC']]] as [string, string][][]).slice(0, short ? 4 : 5).forEach((l, i) => {
      const y = top + 76 + i * lh; g.font = '700 54px BannerMono'; g.fillStyle = '#69747E'; g.fillText(String(i + 1), 56, y); g.font = '800 84px BannerMono'; let x = 112; for (const [t, col] of l) { g.fillStyle = col; g.fillText(t, x, y); x += g.measureText(t).width; } });
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
}
function asphalt() {
  const W = 256, H = 1024, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d')!;
  g.fillStyle = '#5b5f62'; g.fillRect(0, 0, W, H); for (let i = 0; i < 9000; i++) { const v = 70 + rnd() * 50; g.fillStyle = `rgba(${v},${v},${v},.35)`; g.fillRect(rnd() * W, rnd() * H, 2, 5); }
  g.fillStyle = '#d9d2c0'; g.fillRect(14, 0, 7, H); g.fillRect(W - 21, 0, 7, H); for (let y = 0; y < H; y += 256) g.fillRect(W / 2 - 5, y, 10, 140);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; return t;
}
export function signs(t: Signs, eye: [number, number, number], ground: Ground) {
  const root = new THREE.Group(), map = dirtTexture();
  if (t.one) {
    const c = curveOf(t.one.pts), part = (a: number, b: number): P2[] => Array.from({ length: 40 }, (_, i) => { const p = c.getPointAt(a + ((b - a) * i) / 39); return [p.x, p.z]; }), [a, b] = t.one.cut;
    t = { ...t, dirt: [{ pts: part(0, 1), w: [t.w * 1.55, t.w * 1.55] }], plates: part(a, b), asphalt: part(b, 1) };
  }
  t.dirt.forEach((p, i) => { const g = ribbon(p.pts, p.w, ground, (t.tint ? 0.15 : 0.1) + i * 0.012);
    if (t.fade) { const uv = g.getAttribute('uv'), col = new Float32Array(uv.count * 4).fill(1); for (let k = 0; k < uv.count; k++) { const side = uv.getX(k) * 2 - 1; col[k * 4 + 3] = THREE.MathUtils.smoothstep(uv.getY(k) * 24 - 2.5 * side * side, 0, t.fade); } g.setAttribute('color', new THREE.BufferAttribute(col, 4)); }
    const m = new THREE.Mesh(g, std({ map, transparent: true, depthWrite: false, roughness: 1, vertexColors: !!t.fade, color: t.tint ?? '#ffffff' })); m.receiveShadow = true; m.renderOrder = 1 + i; root.add(m); });
  const road = new THREE.Mesh(ribbon(t.asphalt, [t.w, t.w], ground, 0.2), std({ map: asphalt(), roughness: 0.95 })); road.receiveShadow = true; road.renderOrder = 5; root.add(road);
  { const c = curveOf(t.plates), len = c.getLength(), n = Math.round(len / 2.7), tones = ['#aba391', '#a29a89', '#b2aa98', '#a69f90'];
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const u = (i + 0.5) / n, p = c.getPointAt(u), v = c.getTangentAt(u), o = (s * t.w) / 4, x = p.x - v.z * o, z = p.z + v.x * o;
      const edge = (k: number) => { const q = c.getPointAt(k), d = c.getTangentAt(k); return new THREE.Vector2(q.x - d.z * o, q.z + d.x * o); }, long = edge(i / n).distanceTo(edge((i + 1) / n));
      const m = mesh(new RoundedBoxGeometry(t.w / 2 - 0.05, 0.3, long * 1.06 - 0.08, 3, 0.07), std({ color: tones[Math.floor(rnd() * 4)], roughness: 0.95 })); m.position.set(x, ground(x, z) + 0.08 + rnd() * 0.05, z); m.rotation.set((rnd() - 0.5) * 0.02, Math.atan2(-v.x, -v.z) + (rnd() - 0.5) * 0.03, (rnd() - 0.5) * 0.02); root.add(m); } }
  if (t.plaza) { const [x, z, r] = t.plaza, y = ground(x, z), disc = (rad: number, top: number, color: string) => { const m = mesh(new THREE.CylinderGeometry(rad, rad + 0.1, 0.4, 72), std({ color, roughness: 0.95 })); m.position.set(x, y + top - 0.2, z); root.add(m); };
    disc(r, 0.44, '#8d8778'); disc(r - 0.5, 0.5, '#b9b19f'); disc(r * 0.52, 0.53, '#69747E'); disc(r * 0.52 - 0.35, 0.56, '#c6beac'); }
  const [w, h] = t.size, steel = std({ color: '#69747E', roughness: 0.6 }), slate = std({ color: INK, roughness: 0.7 }), stone = std({ color: '#B5AEA0', roughness: 1 });
  for (const s of t.signs) {
    const [x, z] = s.at, g = new THREE.Group(), W = 960; g.position.set(x, ground(x, z), z); g.rotation.y = Math.atan2(eye[0] - x, 0) + s.turn; g.scale.setScalar(s.scale ?? 1); root.add(g);
    const head = new THREE.Group(); head.position.y = 1.3 + h / 2; head.rotation.x = -0.16; g.add(head);
    head.add(mesh(new RoundedBoxGeometry(w + 0.5, h + 0.5, 0.5, 5, 0.22), slate));
    const map = (t.english ? boardEn : board)(s.kind, W, Math.round((W * h) / w)), f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.22, roughness: 0.7 })); f.position.z = 0.265; f.receiveShadow = true; head.add(f);
    for (const k of [-1, 1]) { const post = mesh(new THREE.BoxGeometry(0.42, h + 1.6, 0.42), steel); post.position.set(k * w * 0.34, (h + 1.6) / 2, -0.75); g.add(post); const foot = mesh(new RoundedBoxGeometry(1.5, 0.6, 1.5, 3, 0.12), stone); foot.position.set(k * w * 0.34, 0.25, -0.6); g.add(foot); }
  }
  if (!t.robot) return root;
  const [rx, rz] = t.robot.at, bot = t.english ? helper() : robot(); bot.scale.setScalar(t.robot.scale); bot.position.set(rx, ground(rx, rz) + (t.english ? 0.05 : 0.75), rz); bot.rotation.y = Math.atan2(eye[0] - rx, eye[2] - rz); if (t.english) bot.rotation.set(0, bot.rotation.y, rz < -5 ? (t.robot.at[0] < -40 ? -0.15 : -0.04) : 0, 'YXZ'); root.add(bot);
  return root;
}
