/* eslint-disable no-restricted-syntax -- height/roughness map values and lamp light temperatures, not palette colours */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getPaletteHex } from '../../style/tokens';
import { ground, stage } from './director';
import { nightOf, rand } from './Metropolis';
import { GLYPHS, SIGN_AT, WORD } from './Sign';

type P = [number, number];
/** Where the bulbs run: along the middle of each stroke. */
const STROKES: Record<string, P[][]> = {
  R: [
    [
      [0.95, 0.7],
      [0.95, 7.15],
      [4.6, 7.15],
      [5.05, 6.7],
      [5.05, 4.4],
      [4.0, 3.45],
      [1.6, 3.45],
    ],
    [
      [3.75, 2.75],
      [4.95, 0.7],
    ],
  ],
  E: [
    [
      [4.8, 7.1],
      [0.95, 7.1],
      [0.95, 0.9],
      [4.8, 0.9],
    ],
    [
      [1.7, 4.05],
      [4.2, 4.05],
    ],
  ],
  B: [
    [
      [0.95, 0.85],
      [0.95, 7.15],
      [4.4, 7.15],
      [4.85, 6.7],
      [4.85, 4.9],
      [4.35, 4.05],
      [1.7, 4.05],
    ],
    [
      [1.7, 0.85],
      [4.6, 0.85],
      [5.05, 1.4],
      [5.05, 3.1],
      [4.6, 3.7],
    ],
  ],
  O: [
    [
      [1.4, 0.9],
      [4.6, 0.9],
      [5.05, 1.4],
      [5.05, 6.6],
      [4.6, 7.1],
      [1.4, 7.1],
      [0.95, 6.6],
      [0.95, 1.4],
      [1.4, 0.9],
    ],
  ],
  T: [
    [
      [0.7, 7.1],
      [5.4, 7.1],
    ],
    [
      [3.05, 6.3],
      [3.05, 0.7],
    ],
  ],
};
const DEPTH = 2.3;
const FACE = 0.42;

function dots(paths: P[][], step: number): P[] {
  const out: P[] = [];
  for (const path of paths) {
    let left = 0;
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1];
      const [bx, by] = path[i];
      const len = Math.hypot(bx - ax, by - ay);
      let d = left;
      for (; d <= len; d += step) out.push([ax + ((bx - ax) * d) / len, ay + ((by - ay) * d) / len]);
      left = d - len;
    }
  }
  return out;
}

/** Painted sheet metal for one letter: panels, rivets, a pale edge, chipped paint and rain streaks. */
function paint(ch: string, seed: number) {
  const S = 128;
  const w = 6.4 * S;
  const h = 8.2 * S;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    // Canvas in letter units, y up.
    g.setTransform(S, 0, 0, -S, 0.1 * S, 8.1 * S);
    return { c, g };
  };
  const g0 = GLYPHS[ch];
  const path = new Path2D();
  g0.outline.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.closePath();
  for (const [x0, y0, x1, y1] of g0.holes ?? []) path.rect(x0, y0, x1 - x0, y1 - y0);

  const amber = getPaletteHex('safety-amber');
  const rust = getPaletteHex('accent-rust');
  const cream = getPaletteHex('concrete-light');
  const dark = getPaletteHex('steel-dark');
  const color = make();
  const bump = make();
  const rough = make();
  const r = (n: number) => rand(seed * 97 + n);
  {
    const { g } = color;
    const base = g.createLinearGradient(0, 8, 0, 0);
    base.addColorStop(0, amber);
    base.addColorStop(0.6, amber);
    base.addColorStop(1, rust);
    g.fillStyle = base;
    g.fillRect(-1, -1, 9, 10);
    // Each sheet faded a little differently.
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 3; x++) {
        g.fillStyle = r(x + y * 3) > 0.5 ? '#fff' : '#3a2408';
        g.globalAlpha = 0.03 + r(x * 5 + y) * 0.08;
        g.fillRect(x * 2.1, y * 2.05, 2.1, 2.05);
      }
    g.globalAlpha = 1;
    // Cloudy fading.
    for (let i = 0; i < 90; i++) {
      const x = r(i) * 6.2;
      const y = r(i + 200) * 8;
      const s = 0.3 + r(i + 400) * 1.1;
      const f = g.createRadialGradient(x, y, 0, x, y, s);
      f.addColorStop(0, i % 2 ? 'rgba(255,226,160,.13)' : 'rgba(70,34,8,.15)');
      f.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = f;
      g.fillRect(x - s, y - s, s * 2, s * 2);
    }
  }
  bump.g.fillStyle = '#999';
  bump.g.fillRect(-1, -1, 9, 10);
  rough.g.fillStyle = '#8c8c8c';
  rough.g.fillRect(-1, -1, 9, 10);
  const both = (fn: (g: CanvasRenderingContext2D, bump: boolean) => void) => {
    fn(color.g, false);
    fn(bump.g, true);
  };
  // Sheet joints and rivets.
  both((g, b) => {
    g.strokeStyle = b ? '#222' : 'rgba(40,22,8,.62)';
    g.lineWidth = 0.05;
    for (const y of [2.05, 4.1, 6.15]) {
      g.beginPath();
      g.moveTo(-1, y);
      g.lineTo(8, y);
      g.stroke();
    }
    for (const y of [2.05, 4.1, 6.15])
      for (let x = 0.2; x < 6.3; x += 0.42)
        for (const o of [-0.16, 0.16]) {
          g.fillStyle = b ? '#fff' : 'rgba(255,224,160,.55)';
          g.beginPath();
          g.arc(x, y + o, 0.045, 0, 7);
          g.fill();
        }
  });
  // The rim: a pale band inside every edge, with a dark line beside it.
  for (const [g, a, b2] of [
    [color.g, 'rgba(38,24,12,.75)', cream],
    [bump.g, '#111', '#fff'],
  ] as const) {
    g.lineJoin = 'miter';
    g.strokeStyle = a;
    g.lineWidth = 0.66;
    g.stroke(path);
    g.strokeStyle = b2;
    g.lineWidth = 0.52;
    g.stroke(path);
  }
  // Chips down to bare metal, mostly along the edges, and rain streaks under them.
  for (let i = 0; i < 260; i++) {
    const [ax, ay] = g0.outline[Math.floor(r(i + 700) * g0.outline.length)];
    const edge = i % 3 > 0;
    const x = edge ? ax + (r(i + 800) - 0.5) * 1.6 : r(i + 900) * 6.1;
    const y = edge ? ay + (r(i + 1000) - 0.5) * 1.6 : r(i + 1100) * 8;
    const s = 0.02 + r(i + 1200) ** 3 * 0.17;
    for (const [g, f] of [
      [color.g, r(i) > 0.45 ? dark : rust],
      [bump.g, '#444'],
      [rough.g, '#d8d8d8'],
    ] as const) {
      g.fillStyle = f;
      g.globalAlpha = 0.8;
      g.beginPath();
      for (let k = 0; k < 7; k++) {
        const t = (k / 7) * Math.PI * 2;
        const q = s * (0.5 + r(i * 7 + k) * 0.9);
        if (k) g.lineTo(x + Math.cos(t) * q * 1.4, y + Math.sin(t) * q);
        else g.moveTo(x + Math.cos(t) * q * 1.4, y + Math.sin(t) * q);
      }
      g.fill();
      g.globalAlpha = 1;
    }
    if (i % 5 === 0) {
      const len = 0.5 + r(i + 1300) * 1.8;
      const f = color.g.createLinearGradient(0, y, 0, y - len);
      f.addColorStop(0, 'rgba(70,34,16,.42)');
      f.addColorStop(1, 'rgba(70,34,16,0)');
      color.g.fillStyle = f;
      color.g.fillRect(x - 0.03, y - len, 0.05 + r(i) * 0.08, len);
    }
  }
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c);
    t.repeat.set(1 / 6.4, 1 / 8.2);
    t.offset.set(0.1 / 6.4, 0.1 / 8.2);
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return new THREE.MeshStandardMaterial({
    map: tex(color.c, true),
    bumpMap: tex(bump.c, false),
    bumpScale: 2.2,
    roughnessMap: tex(rough.c, false),
    roughness: 0.85,
    metalness: 0.18,
  });
}

function shapeOf(ch: string): THREE.Shape {
  const s = new THREE.Shape(GLYPHS[ch].outline.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const [x0, y0, x1, y1] of GLYPHS[ch].holes ?? [])
    s.holes.push(
      new THREE.Path([
        new THREE.Vector2(x0, y0),
        new THREE.Vector2(x0, y1),
        new THREE.Vector2(x1, y1),
        new THREE.Vector2(x1, y0),
      ]),
    );
  return s;
}

function bar(a: THREE.Vector3, b: THREE.Vector3, r: number): THREE.BufferGeometry {
  const d = b.clone().sub(a);
  const g = new THREE.BoxGeometry(r, d.length(), r);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

const STEP = 7.0;
const LEGS = 11;
/** Scaffold behind and under the letters: posts, cross braces and a walkway. */
function frame(): THREE.BufferGeometry {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const out: THREE.BufferGeometry[] = [];
  const xs = Array.from({ length: 7 }, (_, i) => (i - 3) * STEP);
  const [front, back] = [-0.9, -3.4];
  for (const x of xs) {
    out.push(
      bar(v(x, -LEGS - 3, front), v(x, 7.4, front), 0.34),
      bar(v(x, -LEGS - 3, back), v(x, 5.6, back), 0.3),
    );
    for (const y of [-LEGS + 1, -4.5, -0.5, 3.4]) out.push(bar(v(x, y, front), v(x, y, back), 0.18));
    out.push(bar(v(x, -4.5, front), v(x, -0.5, back), 0.14), bar(v(x, -0.5, front), v(x, 3.4, back), 0.14));
  }
  for (const y of [-LEGS + 1, -4.5, -0.6, 3.4, 7.2])
    out.push(bar(v(xs[0], y, front), v(xs[6], y, front), 0.24));
  for (const y of [-4.5, -0.6, 3.4]) out.push(bar(v(xs[0], y, back), v(xs[6], y, back), 0.2));
  for (let i = 0; i < 6; i++) {
    out.push(
      bar(v(xs[i], -LEGS + 1, front), v(xs[i + 1], -4.5, front), 0.16),
      bar(v(xs[i + 1], -LEGS + 1, front), v(xs[i], -4.5, front), 0.16),
    );
    out.push(
      bar(v(xs[i], -4.5, back), v(xs[i + 1], -0.6, back), 0.14),
      bar(v(xs[i + 1], -4.5, back), v(xs[i], -0.6, back), 0.14),
    );
  }
  // Walkway with a rail, in front of the letters' feet.
  out.push(new THREE.BoxGeometry(STEP * 6 + 2, 0.18, 2).translate(0, -0.75, 1.9));
  for (const y of [0.05, 0.6])
    out.push(bar(v(-STEP * 3 - 1, y - 0.5, 2.85), v(STEP * 3 + 1, y - 0.5, 2.85), 0.08));
  for (let x = -STEP * 3 - 1; x <= STEP * 3 + 1.01; x += 2.2)
    out.push(bar(v(x, -0.75, 2.85), v(x, 0.1, 2.85), 0.08));
  return mergeGeometries(out.map((g) => g.toNonIndexed()));
}

/** The name for the trailer: weathered sheet-metal letters on a scaffold, with bulbs that come on one letter at a time. */
export function CineSign() {
  const root = useRef<THREE.Group>(null);
  const kit = useMemo(() => {
    const side = new THREE.MeshStandardMaterial({
      color: getPaletteHex('steel-dark'),
      roughness: 0.55,
      metalness: 0.45,
    });
    const steel = new THREE.MeshStandardMaterial({
      color: getPaletteHex('steel-slate'),
      roughness: 0.62,
      metalness: 0.4,
    });
    const group = new THREE.Group();
    const scaffold = new THREE.Mesh(frame(), steel);
    scaffold.castShadow = scaffold.receiveShadow = true;
    group.add(scaffold);
    const letters = WORD.map((ch, i) => {
      const n = new THREE.Group();
      const shape = shapeOf(ch);
      const body = new THREE.ExtrudeGeometry(shape, {
        depth: DEPTH,
        bevelEnabled: true,
        bevelSize: 0.1,
        bevelThickness: 0.14,
        bevelSegments: 3,
      });
      const mesh = new THREE.Mesh(body, [paint(ch, i + 1), side]);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.set(-3, 0, -DEPTH / 2 + FACE);
      n.add(mesh);
      const at = dots(STROKES[ch], 0.62);
      const z = DEPTH / 2 + FACE + 0.14;
      const bulbMat = new THREE.MeshStandardMaterial({
        color: '#fff3d6',
        emissive: '#ffc067',
        emissiveIntensity: 0,
        roughness: 0.3,
      });
      const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.155, 12, 8), bulbMat, at.length);
      const cups = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.2, 0.24, 0.12, 12).rotateX(Math.PI / 2),
        side,
        at.length,
      );
      const m = new THREE.Matrix4();
      at.forEach(([x, y], k) => {
        bulbs.setMatrixAt(k, m.makeTranslation(x - 3, y, z + 0.13));
        cups.setMatrixAt(k, m.makeTranslation(x - 3, y, z + 0.03));
      });
      n.add(bulbs, cups);
      n.position.x = (i - 2.5) * STEP;
      group.add(n);
      return { n, bulbMat, on: 0 };
    });
    // Work lights on the walkway that wash the letters from below.
    const washes = [-13, -4.5, 4.5, 13].map((x) => {
      const l = new THREE.SpotLight('#ffb765', 0, 46, 0.95, 0.9, 1.5);
      l.position.set(x, -1.4, 7.5);
      l.target.position.set(x * 0.94, 5, 0);
      group.add(l, l.target);
      return l;
    });
    return { group, letters, washes, scaffold };
  }, []);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const g = root.current;
    if (!g) return;
    stage.sign +=
      Math.sign(stage.signGoal - stage.sign) * Math.min(Math.abs(stage.signGoal - stage.sign), dt * 0.62);
    g.visible = stage.sign > 0.001;
    const night = nightOf(stage.hour);
    // The scaffold is up before the first letter arrives.
    kit.scaffold.position.y = -26 * (1 - THREE.MathUtils.smoothstep(stage.sign, 0, 0.1));
    let lit = 0;
    kit.letters.forEach((l, i) => {
      const t = THREE.MathUtils.clamp(stage.sign * 2.4 - 0.2 - i * 0.24, 0, 1);
      // Lowered into place, not dropped: a short overshoot, then still.
      const e = 1 - (1 - Math.min(1, t / 0.7)) ** 3;
      l.n.position.y = (1 - e) * 34;
      l.n.visible = t > 0;
      const want = t > 0.7 ? 1 : 0;
      l.on += (want - l.on) * Math.min(1, dt * 7);
      // A bulb string stutters when it is switched on.
      const stutter = want && l.on < 0.85 ? (Math.sin(l.on * 60) > -0.2 ? 1 : 0.15) : 1;
      l.bulbMat.emissiveIntensity = l.on * stutter * (1.2 + night * 3);
      lit += l.on / kit.letters.length;
    });
    for (const w of kit.washes) w.intensity = lit * night * 95;
  });

  const y = Math.max(
    ground(SIGN_AT.x, SIGN_AT.z),
    ground(SIGN_AT.x - 18, SIGN_AT.z),
    ground(SIGN_AT.x + 18, SIGN_AT.z),
  );
  return (
    <group
      ref={root}
      position={[SIGN_AT.x, y + 13, SIGN_AT.z]}
      rotation={[0, SIGN_AT.yaw, 0]}
      scale={1.5}
      visible={false}
    >
      <primitive object={kit.group} />
    </group>
  );
}
