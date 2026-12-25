import { useMemo, useRef } from 'react';
import { useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getPaletteHex } from '../../style/tokens';
import { CHAPTER_PINS } from '../content';
import { buildingOf, ground, stage } from './director';

const FLOW_VERT = /* glsl */ `
varying float vU;
void main() { vU = uv.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const FLOW_FRAG = /* glsl */ `
uniform vec3 uColor; uniform float uTime; uniform float uOn; uniform float uGrow; uniform float uLen;
varying float vU;
void main() {
  float p = fract(vU * uLen / 5.0 - uTime * 0.9);
  float dash = smoothstep(0.0, 0.12, p) * (1.0 - smoothstep(0.42, 0.6, p));
  float grown = 1.0 - smoothstep(uGrow - 0.02, uGrow, vU);
  float a = (0.16 + dash * 0.95) * grown * uOn;
  gl_FragColor = vec4(uColor * (0.9 + dash * 1.1), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

interface Link {
  from: Parameters<typeof buildingOf>[0];
  to: Parameters<typeof buildingOf>[0];
  color: string;
  /** What must be working for this link to carry anything. */
  needs: 'power' | 'water' | 'food' | 'materials';
}

const LINKS: Link[] = [
  { from: 'generator', to: 'hub', color: getPaletteHex('safety-amber'), needs: 'power' },
  { from: 'generator', to: 'water', color: getPaletteHex('safety-amber'), needs: 'power' },
  { from: 'solar', to: 'substation', color: getPaletteHex('safety-amber'), needs: 'power' },
  { from: 'water', to: 'farm', color: getPaletteHex('tech-cyan'), needs: 'water' },
  { from: 'farm', to: 'hub', color: getPaletteHex('selection-green'), needs: 'food' },
  { from: 'hub', to: 'shelter', color: getPaletteHex('selection-green'), needs: 'food' },
  { from: 'hub', to: 'workshop', color: getPaletteHex('concrete-light'), needs: 'materials' },
];

/** Which parts of the economy the presenter has cut; everything downstream goes quiet with it. */
export const cuts = { power: false, water: false };

function carries(needs: Link['needs']): boolean {
  if (needs === 'power') return !cuts.power;
  if (needs === 'water') return !cuts.power && !cuts.water;
  if (needs === 'food') return !cuts.power && !cuts.water;
  return true;
}

/** The economy made visible: arcs of light from what is produced to what needs it. */
export function Flows() {
  const root = useRef<THREE.Group>(null);
  const items = useMemo(
    () =>
      LINKS.map((l) => {
        const a = buildingOf(l.from);
        const b = buildingOf(l.to);
        if (!a || !b) return null;
        const p0 = new THREE.Vector3(a.x, ground(a.x, a.z) + 5, a.z);
        const p1 = new THREE.Vector3(b.x, ground(b.x, b.z) + 5, b.z);
        const mid = p0.clone().lerp(p1, 0.5);
        mid.y += 4 + p0.distanceTo(p1) * 0.22;
        const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
        const mat = new THREE.ShaderMaterial({
          vertexShader: FLOW_VERT,
          fragmentShader: FLOW_FRAG,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: new THREE.Color(l.color) },
            uTime: { value: 0 },
            uOn: { value: 1 },
            uGrow: { value: 0 },
            uLen: { value: curve.getLength() },
          },
        });
        return { l, mat, geo: new THREE.TubeGeometry(curve, 48, 0.22, 8) };
      }).filter((x) => x !== null),
    [],
  );
  useFrame(({ clock }, dt) => {
    if (!root.current) return;
    root.current.visible = stage.flows > 0.001;
    items.forEach((it, i) => {
      const u = it.mat.uniforms;
      u.uTime.value = clock.elapsedTime;
      u.uGrow.value = THREE.MathUtils.clamp(stage.flows * 2 - i * 0.14, 0, 1.03);
      const on = carries(it.l.needs) ? 1 : 0;
      u.uOn.value += (on - u.uOn.value) * Math.min(1, dt * 5);
    });
  });
  return (
    <group ref={root} visible={false}>
      {items.map((it, i) => (
        <mesh key={i} geometry={it.geo} material={it.mat} frustumCulled={false} />
      ))}
    </group>
  );
}

/** Nine stops on one road of light across the valley, in the order the game teaches them. */
export function Pins() {
  const root = useRef<THREE.Group>(null);
  const heads = useRef<Array<THREE.Group | null>>([]);
  const road = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(
      CHAPTER_PINS.map((p) => new THREE.Vector3(p.x, ground(p.x, p.z) + 1.2, p.z)),
      false,
      'centripetal',
    );
    const mat = new THREE.ShaderMaterial({
      vertexShader: FLOW_VERT,
      fragmentShader: FLOW_FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(getPaletteHex('safety-amber')) },
        uTime: { value: 0 },
        uOn: { value: 1 },
        uGrow: { value: 0 },
        uLen: { value: curve.getLength() * 0.6 },
      },
    });
    return { geo: new THREE.TubeGeometry(curve, 260, 0.34, 8), mat };
  }, []);
  const mats = useMemo(() => {
    const on = new THREE.MeshStandardMaterial({
      color: getPaletteHex('safety-amber'),
      emissive: getPaletteHex('safety-amber'),
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });
    const pole = new THREE.MeshStandardMaterial({ color: getPaletteHex('steel-dark'), roughness: 0.6 });
    return { on, pole };
  }, []);
  useFrame(({ clock }) => {
    if (!root.current) return;
    root.current.visible = stage.pins > 0.001;
    road.mat.uniforms.uTime.value = clock.elapsedTime * 0.6;
    road.mat.uniforms.uGrow.value = Math.min(1.03, stage.pins * 1.05);
    CHAPTER_PINS.forEach((p, i) => {
      const n = heads.current[i];
      if (!n) return;
      const t = THREE.MathUtils.clamp(stage.pins * 9.6 - i, 0, 1);
      const pop = t * (1 + Math.sin(t * Math.PI) * 0.35);
      const focus = stage.pinFocus === p.n ? 1.35 + Math.sin(clock.elapsedTime * 4) * 0.08 : 1;
      n.scale.setScalar(Math.max(0.0001, pop * focus));
      n.rotation.y = clock.elapsedTime * 0.7 + i;
    });
  });
  return (
    <group ref={root} visible={false}>
      <mesh geometry={road.geo} material={road.mat} frustumCulled={false} renderOrder={5} />
      {CHAPTER_PINS.map((p, i) => (
        <group
          key={p.n}
          position={[p.x, ground(p.x, p.z), p.z]}
          ref={(n) => {
            heads.current[i] = n;
          }}
        >
          <mesh material={mats.pole} position={[0, 5, 0]}>
            <cylinderGeometry args={[0.18, 0.18, 10, 8]} />
          </mesh>
          <mesh material={mats.on} position={[0, 11, 0]}>
            <octahedronGeometry args={[1.7, 0]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Buildings that are not there yet: the next steps, as glass outlines on free ground. */
export const GHOST_SITES = [
  { x: -30, z: -20, w: 12, h: 8, d: 9 },
  { x: -44, z: 30, w: 10, h: 11, d: 10 },
  { x: 48, z: -8, w: 11, h: 9, d: 9 },
];

export function Ghosts() {
  const root = useRef<THREE.Group>(null);
  const { box, edges, fill, line } = useMemo(() => {
    const b = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    return {
      box: b,
      edges: new THREE.EdgesGeometry(b),
      fill: new THREE.MeshBasicMaterial({
        color: getPaletteHex('tech-cyan'),
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      }),
      line: new THREE.LineBasicMaterial({
        color: getPaletteHex('tech-cyan'),
        transparent: true,
        opacity: 0.95,
      }),
    };
  }, []);
  useFrame(({ clock }) => {
    if (!root.current) return;
    root.current.visible = stage.ghosts > 0.001;
    fill.opacity = 0.1 + Math.sin(clock.elapsedTime * 2) * 0.05;
    root.current.children.forEach((c, i) => {
      const t = THREE.MathUtils.clamp(stage.ghosts * 2 - i * 0.4, 0, 1);
      c.scale.y = Math.max(0.0001, 1 - (1 - t) ** 3);
    });
  });
  return (
    <group ref={root} visible={false}>
      {GHOST_SITES.map((g, i) => (
        <group key={i} position={[g.x, ground(g.x, g.z), g.z]}>
          <group scale={[g.w, g.h, g.d]}>
            <mesh geometry={box} material={fill} />
            <lineSegments geometry={edges} material={line} />
          </group>
        </group>
      ))}
    </group>
  );
}

/** Seconds into the slide at which the power goes and every building hears of it. */
const SIGNAL = 11.4;
const PER_SITE = 3;

/** The full Hub hands its work to the new ones, then one signal from the generator reaches every building. */
export function Spread() {
  const root = useRef<THREE.Group>(null);
  const ring = useRef<THREE.Mesh>(null);
  const texture = useTexture('/presentation/cart.png');
  const mats = useMemo(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    const back = texture.clone();
    back.wrapS = THREE.RepeatWrapping;
    back.repeat.x = -1;
    return [texture, back].map((map) => new THREE.SpriteMaterial({ map, transparent: true }));
  }, [texture]);
  const ringMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: getPaletteHex('safety-amber'),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );
  useFrame(() => {
    const n = root.current;
    if (!n) return;
    n.visible = stage.ghosts > 0.5;
    if (!n.visible) return;
    const t = (performance.now() - stage.nextAt) / 1000;
    const hub = buildingOf('hub');
    const gen = buildingOf('generator');
    n.children.forEach((c, i) => {
      if (!hub || !(c instanceof THREE.Sprite)) return;
      const g = GHOST_SITES[Math.floor(i / PER_SITE)];
      const p = (t - 2.4 - (i % PER_SITE) * 2) / 6;
      const u = p < 0 ? 0 : p % 1;
      c.visible = u > 0;
      const x = hub.x + (g.x - hub.x) * (0.18 + u * 0.7);
      const z = hub.z + (g.z - hub.z) * (0.18 + u * 0.7);
      c.position.set(x, ground(x, z) + 1.6, z);
      const s = Math.min(1, u * 9, (1 - u) * 9);
      c.scale.set(
        7.4 * s,
        7.4 * s * ((texture.image as HTMLImageElement).height / (texture.image as HTMLImageElement).width),
        1,
      );
    });
    const r = ring.current;
    if (r && gen) {
      const u = ((t - SIGNAL) % 5) / 2.6;
      r.visible = t > SIGNAL && u < 1;
      r.position.set(gen.x, ground(gen.x, gen.z) + 2.5, gen.z);
      r.scale.setScalar(2 + u * 60);
      ringMat.opacity = (1 - u) * 0.9;
    }
  });
  return (
    <group ref={root} visible={false}>
      {GHOST_SITES.flatMap((g, k) =>
        Array.from({ length: PER_SITE }, (_, i) => (
          <sprite key={`${k}-${i}`} material={mats[g.x > 0 ? 1 : 0]} />
        )),
      )}
      <mesh ref={ring} material={ringMat} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.93, 1, 96]} />
      </mesh>
    </group>
  );
}
