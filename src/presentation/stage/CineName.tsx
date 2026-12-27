/* eslint-disable no-restricted-syntax -- bump and roughness map values, not palette colours */
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { getPaletteHex } from '../../style/tokens';
import outlines from './cineLetters.json';
import { ground, stage } from './director';
import { nightOf, rand } from './Metropolis';
import { SIGN_AT, WORD } from './Sign';

type Loop = number[][];
const LETTERS = outlines as Record<string, { width: number; face: Loop[]; plate: Loop[] }>;

/** The first loop is the outside of the letter, the others are its holes. */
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
    bevelSegments: 7,
  });
  return toCreasedNormals(g, 0.7);
}

/** Enamel paint: lit from above like the logo, with brush marks, a panel joint and a little wear low down. */
function enamel() {
  const S = 96;
  const make = () => {
    const c = document.createElement('canvas');
    c.width = 9 * S;
    c.height = 9 * S;
    const g = c.getContext('2d')!;
    g.setTransform(S, 0, 0, -S, 0.5 * S, 8.5 * S);
    return { c, g };
  };
  const [color, bump, rough] = [make(), make(), make()];
  const amber = new THREE.Color(getPaletteHex('safety-amber'));
  const css = (k: number, to: string) => `#${amber.clone().lerp(new THREE.Color(to), k).getHexString()}`;
  const fill = color.g.createLinearGradient(0, 8, 0, 0);
  fill.addColorStop(0, css(0.3, '#ffd873'));
  fill.addColorStop(0.45, css(0.05, '#ffd873'));
  fill.addColorStop(1, css(0.34, getPaletteHex('accent-rust')));
  color.g.fillStyle = fill;
  color.g.fillRect(-1, -1, 10, 10);
  bump.g.fillStyle = '#808080';
  bump.g.fillRect(-1, -1, 10, 10);
  rough.g.fillStyle = '#5c5c5c';
  rough.g.fillRect(-1, -1, 10, 10);
  // Long soft brush marks, seen mostly where the light grazes them.
  for (let i = 0; i < 900; i++) {
    const y = rand(i) * 9 - 0.5;
    const x = rand(i + 3000) * 9 - 0.5;
    const len = 0.6 + rand(i + 6000) * 2.6;
    const lift = rand(i + 9000);
    bump.g.fillStyle = lift > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(0,0,0,.10)';
    bump.g.fillRect(x, y, len, 0.025);
    rough.g.fillStyle = lift > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.07)';
    rough.g.fillRect(x, y, len, 0.05);
    color.g.fillStyle = lift > 0.5 ? 'rgba(255,236,180,.035)' : 'rgba(96,44,8,.04)';
    color.g.fillRect(x, y, len, 0.04);
  }
  // Dust and scuffs gather at the feet.
  for (let i = 0; i < 160; i++) {
    const y = rand(i + 11000) ** 2.4 * 4 - 0.2;
    const x = rand(i + 12000) * 8.6 - 0.3;
    const s = 0.02 + rand(i + 13000) ** 3 * 0.13;
    color.g.fillStyle = `rgba(74,38,16,${0.12 + rand(i) * 0.25})`;
    color.g.beginPath();
    color.g.ellipse(x, y, s * 1.8, s, rand(i + 5) * 3, 0, 7);
    color.g.fill();
    rough.g.fillStyle = 'rgba(255,255,255,.35)';
    rough.g.fillRect(x - s, y - s, s * 3, s * 2);
  }
  const tex = (c: HTMLCanvasElement, srgb = false) => {
    const t = new THREE.CanvasTexture(c);
    t.repeat.set(1 / 9, 1 / 9);
    t.offset.set(0.5 / 9, 0.5 / 9);
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  return new THREE.MeshPhysicalMaterial({
    map: tex(color.c, true),
    bumpMap: tex(bump.c),
    bumpScale: 0.7,
    roughnessMap: tex(rough.c),
    roughness: 1,
    metalness: 0.05,
    clearcoat: 0.55,
    clearcoatRoughness: 0.3,
    emissive: getPaletteHex('safety-amber'),
    emissiveIntensity: 0,
  });
}

function bar(a: [number, number, number], b: [number, number, number], r: number): THREE.BufferGeometry {
  const [p, q] = [new THREE.Vector3(...a), new THREE.Vector3(...b)];
  const d = q.clone().sub(p);
  const g = new THREE.BoxGeometry(r, d.length(), r);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2).toNonIndexed();
}

const GAP = -0.12;
const HALF = (WORD.reduce((n, ch) => n + LETTERS[ch].width + GAP, 0) - GAP) / 2;

/** The deck the name stands on, built like the Hub: pale panels, an orange edge, a teal strip, dark steel legs. */
function deck() {
  const w = HALF * 2 + 3.4;
  const box = (x: number, y: number, z: number, W: number, H: number, D: number) =>
    new THREE.BoxGeometry(W, H, D).translate(x, y, z).toNonIndexed();
  const pale: THREE.BufferGeometry[] = [];
  const n = 9;
  for (let i = 0; i < n; i++)
    pale.push(box(-w / 2 + (w / n) * (i + 0.5), -1.05, 0.2, w / n - 0.08, 1.5, 5.2));
  const steel: THREE.BufferGeometry[] = [box(0, -1.05, 0.2, w - 0.1, 1.35, 5)];
  for (let i = 0; i < 6; i++) {
    const x = -w / 2 + 2 + ((w - 4) / 5) * i;
    steel.push(
      bar([x, -20, 1.8], [x, -1.6, 1.8], 0.62),
      bar([x, -20, -1.6], [x, -1.6, -1.6], 0.62),
      bar([x, -7, 1.8], [x, -3, -1.6], 0.26),
    );
    if (i < 5) {
      const x2 = x + (w - 4) / 5;
      steel.push(
        bar([x, -9, 1.8], [x2, -2, 1.8], 0.24),
        bar([x2, -9, 1.8], [x, -2, 1.8], 0.24),
        bar([x, -9, 1.8], [x2, -9, 1.8], 0.3),
      );
    }
  }
  return {
    pale: mergeGeometries(pale),
    steel: mergeGeometries(steel),
    trim: box(0, -0.28, 0.2, w + 0.5, 0.36, 5.7),
    strip: box(0, -1.25, 2.83, w - 0.6, 0.12, 0.1),
  };
}

/** The name in the trailer: the logo's own letters as big enamelled blocks, with teal light spilling from behind each one. */
export function CineName() {
  const root = useRef<THREE.Group>(null);
  const kit = useMemo(() => {
    const group = new THREE.Group();
    const std = (color: string, roughness: number, metalness = 0) =>
      new THREE.MeshStandardMaterial({ color, roughness, metalness });
    const glow = () =>
      new THREE.MeshStandardMaterial({
        color: getPaletteHex('steel-dark'),
        emissive: getPaletteHex('tech-cyan'),
        emissiveIntensity: 0,
        roughness: 0.5,
      });
    const paint = enamel();
    const ink = std(getPaletteHex('steel-dark'), 0.45, 0.25);
    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, z = 0) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.z = z;
      parent.add(mesh);
      return mesh;
    };
    const base = new THREE.Group();
    const d = deck();
    const strip = glow();
    add(base, d.pale, std(getPaletteHex('concrete-light'), 0.8));
    add(base, d.steel, std(getPaletteHex('steel-slate'), 0.6, 0.35));
    add(base, d.trim, std(getPaletteHex('accent-rust'), 0.6));
    add(base, d.strip, strip);
    group.add(base);
    const cache = new Map<
      string,
      { face: THREE.BufferGeometry; plate: THREE.BufferGeometry; halo: THREE.BufferGeometry }
    >();
    let x = -HALF;
    const letters = WORD.map((ch) => {
      const { width, face, plate } = LETTERS[ch];
      if (!cache.has(ch))
        cache.set(ch, {
          face: solid(face, 1.9, 0.2, 0.26),
          plate: solid(plate, 1.1, 0.12, 0.14),
          halo: new THREE.ExtrudeGeometry(shapeOf(face), { depth: 0.3, bevelEnabled: false }),
        });
      const g = cache.get(ch)!;
      const n = new THREE.Group();
      const halo = glow();
      const front = paint.clone();
      add(n, g.plate, ink, -1.7);
      add(n, g.halo, halo, -0.42);
      add(n, g.face, front, 0.15);
      n.position.x = x;
      x += width + GAP;
      group.add(n);
      return { n, halo, front, on: 0 };
    });
    // Soft lights at the feet: warm on the paint, so the letters keep their depth at dusk.
    const washes = [-0.75, -0.25, 0.25, 0.75].map((k) => {
      const l = new THREE.SpotLight(getPaletteHex('safety-amber'), 0, 44, 0.9, 1, 1.4);
      l.position.set(k * HALF, -0.4, 9);
      l.target.position.set(k * HALF * 0.95, 4.6, 0);
      group.add(l, l.target);
      return l;
    });
    return { group, letters, washes, base, strip };
  }, []);

  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.05);
    const g = root.current;
    if (!g) return;
    stage.sign +=
      Math.sign(stage.signGoal - stage.sign) * Math.min(Math.abs(stage.signGoal - stage.sign), dt * 0.62);
    g.visible = stage.sign > 0.001;
    const night = nightOf(stage.hour);
    // The deck is up before the first letter arrives.
    kit.base.position.y = -24 * (1 - THREE.MathUtils.smoothstep(stage.sign, 0, 0.1));
    let lit = 0;
    for (const [i, l] of kit.letters.entries()) {
      const t = THREE.MathUtils.clamp(stage.sign * 2.4 - 0.2 - i * 0.24, 0, 1);
      const e = 1 - (1 - Math.min(1, t / 0.7)) ** 3;
      l.n.position.y = 0.05 + (1 - e) * 34;
      l.n.visible = t > 0;
      l.on += ((t > 0.7 ? 1 : 0) - l.on) * Math.min(1, dt * 7);
      l.halo.emissiveIntensity = l.on * (1.3 + night * 2.1);
      l.front.emissiveIntensity = l.on * (0.03 + night * 0.1);
      lit += l.on / kit.letters.length;
    }
    kit.strip.emissiveIntensity = lit * (0.5 + night * 0.9);
    for (const w of kit.washes) w.intensity = lit * (0.25 + night * 0.75) * 90;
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
