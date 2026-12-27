import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { curveOf, dirtTexture, ribbon, slab, type Ground, type P2 } from './ways';
/** Three roads understood by shape alone: playing cards, puzzle pieces, a lit screen of code. pts run from the viewer to the city. */
export type Trails = {
  dirt: { pts: P2[]; w: [number, number] }[];
  cards: { pts: P2[]; w: number }; blocks: { pts: P2[]; w: number }; code: { pts: P2[]; w: number };
  /** The HUB robot, where the roads meet, and the lit steps it lays to each road. */
  robot: { at: P2; scale: number }; guides: P2[][];
};
const ICONS = {
  none: '',
  go: 'M16 28V5M6 15 16 5l10 10', turn: 'M7 28V17a6 6 0 0 1 6-6h13M19 4l7 7-7 7', pick: 'M5 17h22v11H5zM16 13V2m-5 5 5-5 5 5',
  loop: 'M5 14v-1a5 5 0 0 1 5-5h16m-5-5 5 5-5 5M27 18v1a5 5 0 0 1-5 5H6m5 5-5-5 5-5', home: 'M4 27V15L16 5l12 10v12zM12 27v-8h8v8',
};
const PLAN = [['loop', '#8b6fd6'], ['none', '#17a08c'], ['turn', '#2f7fd6'], ['pick', '#f0a62a'], ['home', '#ea6a4b']] as const; // near to far; a player walks on the bare one
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.6, ...o });
const extrude = (s: THREE.Shape, h: number, bevel = 0.16) => new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20 }).rotateX(-Math.PI / 2);
function solid(geo: THREE.BufferGeometry, m: THREE.Material) { const x = new THREE.Mesh(geo, m); x.castShadow = x.receiveShadow = true; return x; }
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
/** An icon that reads undistorted from a low camera: squash is how flat the tile looks. */
function iconTex(icon: string, w: number, d: number, squash: number, back?: string) {
  const c = document.createElement('canvas'), W = (c.width = 900), H = (c.height = Math.round((900 * d) / w)), g = c.getContext('2d')!;
  if (back) { g.fillStyle = back; g.beginPath(); g.roundRect(0, 0, W, H, 90); g.fill(); }
  const k = Math.min(W * 0.62, H * squash * 0.72) / 32;
  g.translate(W / 2, H / 2); g.scale(k, k / squash); g.translate(-16, -16);
  g.strokeStyle = '#fff'; g.lineWidth = 4.4; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(icon)); return tex(c);
}
const face = (w: number, d: number, map: THREE.Texture, y: number, glow = 0.2) => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), std({ map, transparent: true, emissive: '#fff', emissiveMap: map, emissiveIntensity: glow }));
  m.position.y = y; m.renderOrder = 8; m.receiveShadow = true; return m;
};
/** A jigsaw piece bent along the road: round knob toward the city, socket toward the viewer. */
function piece(at: (s: number, o: number) => [number, number], s0: number, s1: number, w: number, first: boolean, last: boolean) {
  const pts: THREE.Vector2[] = [], push = (s: number, o: number) => { const [x, z] = at(s, o); pts.push(new THREE.Vector2(x, -z)); };
  const R = w * 0.17, g = 0.07, neck = 0.95, end = (s: number, dir: number, on: boolean, grow: number) => {
    push(s, (-w / 2) * dir);
    if (on) for (let i = 0; i <= 24; i++) { const a = -neck * Math.PI / 1.35 + (i / 24) * 2 * neck * Math.PI / 1.35; push(s + R * 0.75 + Math.cos(a) * (R + grow), Math.sin(a) * (R + grow) * dir); }
    push(s, (w / 2) * dir);
  };
  end(s0 + g, 1, !first, g);
  for (let i = 1; i < 14; i++) push(s0 + g + ((s1 - s0 - 2 * g) * i) / 14, w / 2);
  end(s1 - g, -1, !last, -g);
  for (let i = 1; i < 14; i++) push(s1 - g - ((s1 - s0 - 2 * g) * i) / 14, -w / 2);
  return new THREE.Shape(pts);
}
function codeTex(len: number, w: number, squash: number) {
  const c = document.createElement('canvas'), W = (c.width = 800), H = (c.height = Math.round((800 * len) / w)), g = c.getContext('2d')!;
  g.fillStyle = '#0b1b2a'; g.fillRect(0, 0, W, H);
  // Lines of code as coloured bars, indented like a real program.
  const P = '#ff8a6b', Y = '#ffd166', C = '#5fe0f0', G = '#7be3a5', V = '#b79cff';
  const L: [number, [number, string][]][] = [[0, [[2, V], [3, Y]]], [1, [[3, C], [2, P]]], [2, [[2, Y], [3, G]]], [2, [[4, C]]], [1, [[2, V], [2, C], [1, P]]], [2, [[3, G], [2, Y]]], [2, [[2, C], [2, P]]], [1, [[3, Y]]], [0, [[2, V]]]];
  const step = 78 / squash, h = 34 / squash, head = 360 / squash; let y = 70 / squash;
  for (let i = 0; y < H - head - 40 / squash; i++, y += step) { let x = 110 + L[i % 9][0] * 85; for (const [n, col] of L[i % 9][1]) { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, n * 62, h, [17]); g.fill(); x += n * 62 + 26; } }
  g.save(); g.translate(W / 2, H - head / 2); g.scale(1, 1 / squash); g.font = '800 270px BannerMono'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText('</>', 0, 0); g.restore();
  return tex(c);
}
export function robot() {
  const r = new THREE.Group(), cream = std({ color: '#fff3d6', roughness: 0.45 }), dark = std({ color: '#10222d', roughness: 0.25 }), orange = std({ color: '#ee7f35', roughness: 0.5 }), metal = std({ color: '#33424c' });
  const lit = new THREE.MeshBasicMaterial({ color: '#7cf0ff', toneMapped: false }), add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = solid(g, m); o.position.set(x, y, z); r.add(o); return o; };
  add(new RoundedBoxGeometry(5.6, 4.3, 3.8, 8, 1.35), cream, 0, 5.2, 0);
  add(new RoundedBoxGeometry(4.5, 2.9, 1.2, 8, 0.6), dark, 0, 5.1, 1.5);
  for (const s of [-1, 1]) {
    add(new THREE.CapsuleGeometry(0.33, 0.62, 8, 20), lit, s * 1.05, 5.45, 2.02).castShadow = false;
    add(new THREE.CylinderGeometry(1, 1, 0.75, 32).rotateZ(Math.PI / 2), orange, s * 2.95, 5.1, 0);
    const arm = add(new THREE.CapsuleGeometry(0.42, 1.3, 8, 16), cream, s * 2.1, s > 0 ? 2.6 : 1.7, 0.4); arm.rotation.z = s > 0 ? 2.3 : -0.45;
    add(new THREE.SphereGeometry(0.5, 20, 16), orange, s > 0 ? 2.85 : -2.5, s > 0 ? 3.25 : 0.85, 0.4);
  }
  add(new THREE.TorusGeometry(0.62, 0.13, 10, 28, Math.PI).rotateZ(Math.PI), lit, 0, 4.62, 2.08).castShadow = false;
  add(new RoundedBoxGeometry(2.9, 2.4, 2.3, 8, 0.85), cream, 0, 1.75, 0);
  add(new THREE.CylinderGeometry(0.5, 0.5, 0.2, 28).rotateX(Math.PI / 2), lit, 0, 1.85, 1.12).castShadow = false;
  add(new THREE.CylinderGeometry(0.12, 0.12, 1.2, 12), metal, 0, 7.8, 0); add(new THREE.SphereGeometry(0.42, 24, 18), lit, 0, 8.5, 0);
  return r;
}
function glow(radius: number, color: string, opacity: number) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!, l = g.createRadialGradient(64, 64, 0, 64, 64, 64); l.addColorStop(0, 'rgba(255,255,255,1)'); l.addColorStop(0.5, 'rgba(255,255,255,.4)'); l.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = l; g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex(c), color, transparent: true, opacity, depthWrite: false, toneMapped: false })); m.renderOrder = 7; return m;
}
export function trails(t: Trails, eye: [number, number, number], ground: Ground) {
  const root = new THREE.Group(), map = dirtTexture(), eyeY = ground(eye[0], eye[2]) + eye[1];
  t.dirt.forEach((p, i) => { const m = new THREE.Mesh(ribbon(p.pts, p.w, ground, 0.1 + i * 0.012), new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 1 })); m.receiveShadow = true; m.renderOrder = 1 + i; root.add(m); });
  const squashAt = (x: number, z: number) => { const y = ground(x, z); return (eyeY - y) / Math.hypot(eye[0] - x, eye[2] - z, eyeY - y); };
  { // Playing cards laid loosely, one after the other.
    const c = curveOf(t.cards.pts), len = c.getLength(), n = PLAN.length, w = t.cards.w, d = (len / n) * 0.8;
    PLAN.forEach(([icon, color], i) => {
      const p = c.getPointAt((i + 0.5) / n), tan = c.getTangentAt((i + 0.5) / n), g = new THREE.Group(), turn = Math.atan2(-tan.x, -tan.z), base = Math.atan2(eye[0] - p.x, 0);
      g.position.set(p.x, ground(p.x, p.z) + 0.2, p.z); g.rotation.y = base + Math.atan2(Math.sin(turn - base), Math.cos(turn - base)) * 0.4 + (i % 2 ? 0.05 : -0.05);
      g.add(solid(extrude(slab(w, d, 0.75), 0.34, 0.12), std({ color: '#fffaf0' })), face(w * 0.86, d * 0.88, iconTex(ICONS[icon], w * 0.86, d * 0.88, squashAt(p.x, p.z), color), 0.6)); root.add(g);
    });
  }
  { // Puzzle pieces locked together.
    const c = curveOf(t.blocks.pts), len = c.getLength(), n = PLAN.length, w = t.blocks.w;
    const at = (s: number, o: number): [number, number] => { const u = THREE.MathUtils.clamp(s / len, 0, 1), p = c.getPointAt(u), v = c.getTangentAt(u), over = s - u * len; return [p.x + v.x * over - v.z * o, p.z + v.z * over + v.x * o]; };
    const y = ground(c.getPointAt(0.5).x, c.getPointAt(0.5).z);
    PLAN.forEach(([icon, color], i) => {
      const s0 = (i * len) / n, s1 = ((i + 1) * len) / n, m = solid(extrude(piece(at, s0, s1, w, i === 0, i === n - 1), 0.75, 0.13), std({ color, roughness: 0.45 }));
      m.position.y = y + 0.2; root.add(m);
      const [x, z] = at((s0 + s1) / 2 + w * 0.1, 0), v = c.getTangentAt((i + 0.5) / n), f = face(w * 0.8, (len / n) * 0.66, iconTex(ICONS[icon], w * 0.8, (len / n) * 0.66, squashAt(x, z)), 0);
      f.position.set(x, y + 1.11, z); f.rotation.y = Math.atan2(-v.x, -v.z); root.add(f);
    });
  }
  { // A dark screen rolled out like a carpet, its code lit.
    const { pts, w } = t.code, c = curveOf(pts), len = c.getLength(), p = c.getPointAt(0.5), ws: [number, number] = [w, w];
    const add = (y: number, a: number, b: number, m: THREE.Material, order = 6) => { const g = ribbon(pts, ws, ground, y, a, b), o = new THREE.Mesh(g, m); o.renderOrder = order; root.add(o); return o; };
    for (let k = 0; k <= 10; k++) { const o = add(0.12 + k * 0.06, -1, 1, std({ color: '#17324a', side: THREE.DoubleSide })); o.castShadow = k === 10; }
    const ct = codeTex(len, w, squashAt(p.x, p.z)), top = add(0.76, -0.93, 0.93, std({ map: ct, emissive: '#fff', emissiveMap: ct, emissiveIntensity: 0.9, roughness: 0.4 }));
    const uv = top.geometry.getAttribute('uv'); for (let i = 0; i <= 140; i++) for (let j = 0; j <= 10; j++) uv.setXY(i * 11 + j, j / 10, i / 140);
    for (const s of [-1, 1]) { add(0.8, s * 0.965 - 0.035, s * 0.965 + 0.035, new THREE.MeshBasicMaterial({ color: '#6fe9fa', toneMapped: false }), 7); }
  }
  const [rx, rz] = t.robot.at, y = ground(rx, rz), bot = robot();
  bot.scale.setScalar(t.robot.scale); bot.position.set(rx, y + 1.1, rz); bot.rotation.y = Math.atan2(eye[0] - rx, eye[2] - rz); bot.rotation.order = 'YXZ'; bot.rotation.x = 0.16; root.add(bot);
  const pad = glow(6, '#8cf3ff', 0.95); pad.position.set(rx, y + 0.3, rz); root.add(pad);
  for (const pts of t.guides) { const c = curveOf(pts), n = Math.round(c.getLength() / 1.7); for (let i = 1; i <= n; i++) { const p = c.getPointAt(i / n), gy = ground(p.x, p.z);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.36, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#d5fcff', toneMapped: false, transparent: true })); dot.position.set(p.x, gy + 0.34, p.z); dot.renderOrder = 9;
    const halo = glow(1.1, '#4fe3f7', 0.9); halo.position.set(p.x, gy + 0.3, p.z); root.add(halo, dot); } }
  return root;
}
