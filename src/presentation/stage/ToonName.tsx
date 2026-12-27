/* eslint-disable no-restricted-syntax -- highlight tints of the painted letters, mixed from the palette amber */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { getPaletteHex } from '../../style/tokens';
import { ground, stage } from './director';
import { nightOf } from './Metropolis';
import { SIGN_AT, WORD } from './Sign';
import outlines from './toonLetters.json';

type Loop = number[][];
const LETTERS = outlines as Record<string, { width: number; face: Loop[]; plate: Loop[] }>;
/** Letters stand a little crooked, like toy blocks. */
const TILT = [0.05, -0.035, 0.04, -0.05, 0.045, -0.04];
const LIFT = [0, 0.35, 0.05, 0.4, 0.1, 0.3];

function shapeOf(loops: Loop[]): THREE.Shape {
  const points = (l: Loop) => l.map(([x, y]) => new THREE.Vector2(x, y));
  const s = new THREE.Shape(points(loops[0]));
  for (const h of loops.slice(1)) s.holes.push(new THREE.Path(points(h)));
  return s;
}

function solid(loops: Loop[], depth: number, round: number, thick: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shapeOf(loops), {
    depth,
    bevelEnabled: true,
    bevelSize: round,
    bevelOffset: -round,
    bevelThickness: thick,
    bevelSegments: 10,
  });
  const out = toCreasedNormals(g, 0.9);
  // Slivers in the outline have no direction of their own.
  const n = out.attributes.normal;
  for (let i = 0; i < n.count; i++)
    if (!(Math.hypot(n.getX(i), n.getY(i), n.getZ(i)) > 0.5)) n.setXYZ(i, 0, 0, 1);
  return out;
}

/** Bright flat paint: light at the top, orange at the feet, and a cartoon shine drawn along the upper left edge. */
function paint(loops: Loop[]) {
  const S = 96;
  const c = document.createElement('canvas');
  c.width = c.height = 9 * S;
  const g = c.getContext('2d')!;
  g.setTransform(S, 0, 0, -S, 0.5 * S, 8.5 * S);
  const amber = new THREE.Color(getPaletteHex('safety-amber'));
  const mix = (to: string, k: number) => `#${amber.clone().lerp(new THREE.Color(to), k).getHexString()}`;
  const fill = g.createLinearGradient(0, 8, 0, 0);
  fill.addColorStop(0, mix('#ffe27a', 0.75));
  fill.addColorStop(0.5, mix('#ffc531', 0.6));
  fill.addColorStop(1, mix('#ff8a1e', 0.65));
  g.fillStyle = fill;
  g.fillRect(-1, -1, 10, 10);
  const path = new Path2D();
  for (const l of loops) {
    l.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
    path.closePath();
  }
  // The shine: what is left of the letter's inner edge when the letter is moved down and right.
  const s = document.createElement('canvas');
  s.width = s.height = c.width;
  const h = s.getContext('2d')!;
  const at = (dx: number, dy: number) => h.setTransform(S, 0, 0, -S, (0.5 + dx) * S, (8.5 + dy) * S);
  at(0, 0);
  h.fillStyle = '#fff6d0';
  h.fill(path, 'evenodd');
  h.globalCompositeOperation = 'destination-out';
  h.lineWidth = 1;
  h.lineJoin = 'round';
  h.stroke(path);
  h.globalCompositeOperation = 'destination-out';
  at(0.17, 0.17);
  h.fill(path, 'evenodd');
  at(0, 0);
  // Only near the top, so it reads as light and not as an outline.
  const cut = h.createLinearGradient(0, 3.4, 0, 5.4);
  cut.addColorStop(0, 'rgba(0,0,0,1)');
  cut.addColorStop(1, 'rgba(0,0,0,0)');
  h.fillStyle = cut;
  h.fillRect(-1, -1, 10, 10);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = 0.9;
  g.drawImage(s, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.repeat.set(1 / 9, 1 / 9);
  t.offset.set(0.5 / 9, 0.5 / 9);
  t.anisotropy = 16;
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: t,
    emissiveMap: t,
    emissive: '#ffffff',
    emissiveIntensity: 0.3,
    roughness: 0.55,
  });
}

const GAP = 0.1;
const HALF = (WORD.reduce((n, ch) => n + LETTERS[ch].width + GAP, 0) - GAP) / 2;

/** A chunky toy deck in the Hub's colours. */
function deck() {
  const w = HALF * 2 + 3;
  const slab = (W: number, H: number, D: number, y: number) => {
    const r = Math.min(H, D) * 0.45;
    const s = new THREE.Shape();
    const [x0, x1, y0, y1] = [-W / 2, W / 2, -H / 2, H / 2];
    s.moveTo(x0 + r, y0);
    s.lineTo(x1 - r, y0);
    s.quadraticCurveTo(x1, y0, x1, y0 + r);
    s.quadraticCurveTo(x1, y1, x1 - r, y1);
    s.lineTo(x0 + r, y1);
    s.quadraticCurveTo(x0, y1, x0, y1 - r);
    s.quadraticCurveTo(x0, y0, x0 + r, y0);
    return new THREE.ExtrudeGeometry(s, {
      depth: D,
      bevelEnabled: true,
      bevelSize: 0.12,
      bevelThickness: 0.2,
      bevelSegments: 4,
    }).translate(0, y, -D / 2 + 0.1);
  };
  const legs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++)
    legs.push(
      new THREE.CylinderGeometry(0.75, 0.95, 20, 14)
        .translate(-w / 2 + 3.4 + ((w - 6.8) / 4) * i, -11.8, 0.1)
        .toNonIndexed(),
    );
  return { top: slab(w, 0.7, 5.4, -0.5), body: slab(w - 1.2, 1.3, 4.6, -1.6), legs: mergeGeometries(legs) };
}

/** The name in the trailer: the logo as big toy letters that bounce onto their deck. */
export function ToonName() {
  const root = useRef<THREE.Group>(null);
  const kit = useMemo(() => {
    const group = new THREE.Group();
    const flat = (color: string, glow = 0.12) =>
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.75 });
    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, z = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.z = z;
      parent.add(mesh);
    };
    const base = new THREE.Group();
    const d = deck();
    add(base, d.top, flat(getPaletteHex('accent-rust')));
    add(base, d.body, flat(getPaletteHex('concrete-light')));
    add(base, d.legs, flat(getPaletteHex('steel-dark')));
    group.add(base);
    const ink = flat(getPaletteHex('steel-dark'), 0.25);
    const cache = new Map<
      string,
      { face: THREE.BufferGeometry; plate: THREE.BufferGeometry; mat: THREE.Material }
    >();
    let x = -HALF;
    const letters = WORD.map((ch, i) => {
      const { width, face, plate } = LETTERS[ch];
      if (!cache.has(ch))
        cache.set(ch, {
          face: solid(face, 0.7, 0.44, 0.62),
          plate: solid(plate, 1.5, 0.3, 0.3),
          mat: paint(face),
        });
      const g = cache.get(ch)!;
      const n = new THREE.Group();
      // Turned and squashed about the middle of its feet.
      const inner = new THREE.Group();
      inner.position.x = -width / 2;
      add(inner, g.plate, ink, -1.5);
      add(inner, g.face, g.mat, 0.25);
      n.add(inner);
      n.position.x = x + width / 2;
      n.rotation.z = TILT[i];
      x += width + GAP;
      group.add(n);
      return n;
    });
    return { group, letters, base };
  }, []);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const g = root.current;
    if (!g) return;
    stage.sign +=
      Math.sign(stage.signGoal - stage.sign) * Math.min(Math.abs(stage.signGoal - stage.sign), dt * 0.62);
    g.visible = stage.sign > 0.001;
    const night = nightOf(stage.hour);
    const up = THREE.MathUtils.clamp(stage.sign / 0.12, 0, 1);
    kit.base.position.y = -24 * (1 - (1 - (1 - up) ** 3 + Math.sin(up * Math.PI) * 0.05));
    kit.letters.forEach((n, i) => {
      const t = THREE.MathUtils.clamp(stage.sign * 2.4 - 0.2 - i * 0.24, 0, 1);
      // Falls, squashes, hops once, settles.
      const fall = Math.min(1, t / 0.42);
      const after = THREE.MathUtils.clamp((t - 0.42) / 0.58, 0, 1);
      const hop = after < 0.55 ? Math.sin((after / 0.55) * Math.PI) * 1.9 : 0;
      n.position.y = 0.45 + LIFT[i] * 0.4 + (1 - fall * fall) * 32 + hop;
      const hit = (at: number, size: number) =>
        Math.max(0, 1 - Math.abs(after - at) / 0.16) * size * (t > 0.41 ? 1 : 0);
      const squash = hit(0.02, 0.26) + hit(0.6, 0.12) - (fall < 1 && t > 0 ? 0.12 : 0);
      n.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.4);
      n.rotation.z = TILT[i] * (0.2 + 0.8 * after) + (1 - fall) * (i % 2 ? 0.35 : -0.35);
      n.visible = t > 0;
    });
    for (const n of kit.letters) {
      const m = ((n.children[0] as THREE.Group).children[1] as THREE.Mesh)
        .material as THREE.MeshStandardMaterial;
      m.emissiveIntensity = 0.28 + night * 0.34;
    }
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
      scale={1.42}
      visible={false}
    >
      <primitive object={kit.group} />
    </group>
  );
}
