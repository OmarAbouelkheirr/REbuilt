// The game's own valley, grown Metropolis, buildings, cart and characters, posed for the roll-up banner.
// ?shot=w1&pass=full | hero (player and cart only, transparent) | cut (no sky, transparent)
import { Suspense, useMemo, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { filmRuntime } from '../../../../src/game/cinematic/runtime';
import { FilmValley } from '../../../../src/game/scene/city/FilmValley';
import { LightPool } from '../../../../src/game/scene/effects/lightPool';
import { EnableClipping } from '../../../../src/game/scene/effects/Overlays';
import { BuildingView } from '../../../../src/game/scene/entities/Buildings';
import { MachineView } from '../../../../src/game/scene/entities/Machines';
import { NodeView } from '../../../../src/game/scene/entities/Nodes';
import { ASSETS, characterUrl, clonePart, cloneScene, useModel } from '../../../../src/game/scene/models';
import { useGame } from '../../../../src/game/store';
import { ensureCity, ground, stage } from '../../../../src/presentation/stage/director';
import { RebootLightingRig } from '../../../../src/render/lighting';
import { applyRebootSurfaceStyle, SHARED_SILHOUETTE_MAT } from '../../../../src/render/outlines';
import { GRAPHICS_PRESETS } from '../../../../src/style/graphicsPresets';
import { STYLE_TOKENS } from '../../../../src/style/tokens';
import { RebootWorldMap } from '../../../../src/world/RebootWorldMap';
import { SHOTS, type P2, type Path, type Person } from './shots';
import { bake } from './bake';
import { road } from './tiles';
import { ways } from './ways';
import { trails } from './ways2';
import { signs } from './ways3';
import { island } from './island';
import { island2 } from './island2';
import { sand } from './sand';

const q0 = new URLSearchParams(location.search);
const shotId = q0.get('shot') ?? 'r1';
const shot = SHOTS[shotId];
const pass = q0.get('pass') ?? 'full';
const nothing = () => undefined;
useGame.setState((s) => ({ settings: { ...s.settings, quality: 'high', reducedMotion: false } }));
const world = ensureCity();
stage.hour = stage.hourGoal = filmRuntime.hour = shot.hour;
stage.rise = stage.riseGoal = 1;
world.setClockTo(shot.hour);
world.paused = true;

// The game's own buildings and carts, moved to the places this picture needs.
const pool = [...world.buildings];
const buildings = shot.camp.map(([type, x, z, rot], i) => {
  const at = pool.findIndex((b) => b.type === type);
  const src = at >= 0 ? pool.splice(at, 1)[0] : world.buildings.find((b) => b.type === type)!;
  return { ...src, id: `banner-${i}`, x, z, rotDeg: rot ?? 0, ...(shot.rising?.[i] ? { state: 'construction' as const, progress: shot.rising[i] } : {}) };
});
world.buildings.splice(0, world.buildings.length, ...buildings);
const carts = shot.carts.map((c, i) => ({ ...world.machines[i % world.machines.length], id: `cart-${i}`, x: c.at[0], z: c.at[1], yaw: c.yaw }));
const nodes = (shot.nodes ?? []).map(([name, x, z], i) => ({ ...(world.nodes.find((n) => n.name === name) ?? world.nodes[0]), id: `node-${i}`, x, z }));
if (carts[0] && shot.route) Object.assign(carts[0], { cargo: 4, cargoKind: 'materials' });
const hour = () => shot.hour;
SHARED_SILHOUETTE_MAT.visible = false;

function SkyDome() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uZenith: { value: new THREE.Color(shot.sky.zenith) },
          uMid: { value: new THREE.Color(shot.sky.mid) },
          uHorizon: { value: new THREE.Color(shot.sky.horizon) },
          uGround: { value: new THREE.Color(shot.sky.ground) },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uZenith;
          uniform vec3 uMid;
          uniform vec3 uHorizon;
          uniform vec3 uGround;
          varying vec3 vDir;
          void main() {
            float h = vDir.y;
            vec3 col;
            if (h >= 0.0) {
              float t1 = smoothstep(0.0, 0.22, h);
              float t2 = smoothstep(0.18, 0.65, h);
              col = mix(uHorizon, uMid, t1);
              col = mix(col, uZenith, t2);
            } else {
              col = mix(uHorizon, uGround, smoothstep(0.0, -0.18, h));
            }
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  );

  const stars = useMemo(() => {
    if (!shot.sky.stars) return null;
    const pts: number[] = [];
    for (let i = 0; i < 200; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453;
      const b = Math.sin(i * 78.233) * 43758.5453;
      const r1 = a - Math.floor(a);
      const r2 = b - Math.floor(b);
      const theta = r1 * Math.PI * 2;
      const phi = Math.acos(0.24 + r2 * 0.76);
      const R = 760;
      pts.push(
        R * Math.sin(phi) * Math.cos(theta),
        R * Math.cos(phi),
        R * Math.sin(phi) * Math.sin(theta),
      );
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);

  return (
    <group>
      <mesh material={mat} renderOrder={-10}>
        <sphereGeometry args={[820, 48, 32]} />
      </mesh>
      {stars && (
        <points geometry={stars} renderOrder={-9}>
          <pointsMaterial color="#EBF4FF" size={2.2} sizeAttenuation={false} transparent opacity={0.68} depthWrite={false} fog={false} />
        </points>
      )}
    </group>
  );
}

function Actor({ p }: { p: Person }) {
  const gltf = useModel(characterUrl(p.model));
  const scene = useMemo(() => {
    const s = cloneScene(gltf.scene);
    applyRebootSurfaceStyle(s, false, { outlineThickness: 0.05, shadowMinRadius: 0.1 });
    const mixer = new THREE.AnimationMixer(s);
    const clip = gltf.animations.find((c) => c.name === p.clip) ?? gltf.animations[0];
    mixer.clipAction(clip).play();
    mixer.setTime((p.t ?? 0.4) * clip.duration);
    if (p.child) {
      s.updateMatrixWorld(true);
      s.traverse((o) => {
        if (/head/i.test(o.name) && !/end|top|hair/i.test(o.name) && (o as THREE.Bone).isBone) {
          o.scale.multiplyScalar(1.35);
        }
      });
    }
    return s;
  }, [gltf, p]);
  return (
    <group position={[p.at[0], ground(...p.at) + 0.02 + (p.lift ?? 0), p.at[1]]} rotation-y={p.yaw} scale={1.12 * (p.scale ?? 1)}>
      <primitive object={scene} />
    </group>
  );
}

const AMBER = '#E09F2D', TEAL = '#4C827D', CREAM = '#DDD6C7', RUST = '#B85D3B', INK = '#1B2026', CYAN = '#4FD1E5';

function cardTexture(i: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#F3EEE0'; g.fillRect(0, 0, 512, 512);
  g.fillStyle = [TEAL, AMBER, RUST][i % 3];
  g.beginPath(); g.roundRect(44, 44, 424, 424, 60); g.fill();
  g.strokeStyle = g.fillStyle = '#F8F4E8'; g.lineWidth = 46; g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (i % 3 === 0) { g.moveTo(256, 380); g.lineTo(256, 140); g.moveTo(156, 236); g.lineTo(256, 136); g.lineTo(356, 236); g.stroke(); }
  else if (i % 3 === 1) { g.roundRect(146, 176, 220, 190, 18); g.moveTo(146, 256); g.lineTo(366, 256); g.lineWidth = 34; g.stroke(); }
  else { g.moveTo(256, 130); g.lineTo(256, 300); g.moveTo(176, 226); g.lineTo(256, 306); g.lineTo(336, 226); g.moveTo(146, 380); g.lineTo(366, 380); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

/** A command block as seen in the editor, lying on the ground: notch behind, tab in front. */
function blockGeometry(w: number, d: number): THREE.ExtrudeGeometry {
  const a = -w / 2, n = w * 0.16, k = d * 0.16;
  const s = new THREE.Shape();
  s.moveTo(a, 0); s.lineTo(a + n, 0); s.lineTo(a + n * 1.4, k); s.lineTo(a + n * 2.4, k); s.lineTo(a + n * 2.8, 0); s.lineTo(w / 2, 0);
  s.lineTo(w / 2, d); s.lineTo(a + n * 2.8, d); s.lineTo(a + n * 2.4, d + k); s.lineTo(a + n * 1.4, d + k); s.lineTo(a + n, d); s.lineTo(a, d); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3 });
  g.translate(0, -d / 2, 0); g.rotateX(-Math.PI / 2);
  return g;
}

function roundedSlab(w: number, d: number, h: number, r: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape(); const x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 });
  g.rotateX(-Math.PI / 2);
  return g;
}

function Way({ p }: { p: Path }) {
  const node = useMemo(() => {
    const root = new THREE.Group();
    const w = p.width ?? 3;
    const lift = p.lift ?? 0.08;
    const curve = new THREE.CatmullRomCurve3(p.pts.map(([x, z]: P2) => new THREE.Vector3(x, 0, z)));
    const at = (u: number) => { const v = curve.getPointAt(u); v.y = ground(v.x, v.z); return v; };
    const len = curve.getLength();
    if (p.kind === 'lane') {
      // A smooth ribbon that follows the ground: pale edge, one flat colour inside.
      for (const [k, y, color] of [[1.16, 0.1, '#F6F0E2'], [1, 0.14, p.color ?? AMBER]] as const) {
        const n = 160, cross = 6, pos: number[] = [], idx: number[] = [];
        for (let i = 0; i <= n; i++) {
          const v = curve.getPointAt(i / n), t = curve.getTangentAt(i / n), half = (THREE.MathUtils.lerp(w, p.far ?? w, i / n) / 2) * k;
          for (let j = 0; j <= cross; j++) {
            const o = ((j / cross) * 2 - 1) * half, x = v.x - t.z * o, z = v.z + t.x * o;
            pos.push(x, ground(x, z) + y, z);
            if (i < n && j < cross) { const a = i * (cross + 1) + j, b = a + cross + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        const up = g.getAttribute('normal').getY(0) > 0;
        if (!up) { g.setIndex(idx.reverse()); g.computeVertexNormals(); }
        const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.85 }));
        m.receiveShadow = true; root.add(m);
      }
      return root;
    }
    if (p.kind === 'light') {
      for (const [half, baseOp, y] of [[w * 0.36, 1, 0.22], [w * 0.85, 0.5, 0.18], [w * 1.65, 0.22, 0.15], [w * 2.6, 0.09, 0.12]] as const) {
        const n = 280, pos: number[] = [], uv: number[] = [], idx: number[] = [];
        for (let i = 0; i <= n; i++) {
          const u = i / n;
          const v = at(u), t = curve.getTangentAt(u);
          for (const s of [-1, 1]) {
            pos.push(v.x - t.z * half * s, v.y + y, v.z + t.x * half * s);
            uv.push(s * 0.5 + 0.5, u);
          }
          if (i < n) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        const m = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uColor: { value: new THREE.Color(CYAN).multiplyScalar(baseOp === 1 ? 1.8 : 1.2) },
            uOp: { value: baseOp },
          },
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
          `,
          fragmentShader: /* glsl */ `
            uniform vec3 uColor;
            uniform float uOp;
            varying vec2 vUv;
            void main() {
              float edge = smoothstep(0.0, 0.25, vUv.x) * (1.0 - smoothstep(0.75, 1.0, vUv.x));
              float startFade = smoothstep(0.0, 0.04, vUv.y);
              float endFade = 1.0 - smoothstep(0.86, 1.0, vUv.y);
              gl_FragColor = vec4(uColor, uOp * edge * startFade * endFade);
            }
          `,
        });
        root.add(new THREE.Mesh(g, m));
      }
      return root;
    }
    const step = p.kind === 'cards' ? w * 1.12 : p.kind === 'blocks' ? w * 0.65 : w * 0.68;
    const n = Math.max(2, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, v = at(u), t = curve.getTangentAt(u);
      const g = new THREE.Group();
      g.position.set(v.x, v.y + lift, v.z);
      g.rotation.y = Math.atan2(-t.x, -t.z);
      const solid = (geo: THREE.BufferGeometry, color: string, rough = 0.7) => {
        const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough }));
        m.castShadow = m.receiveShadow = true; g.add(m); return m;
      };
      if (p.kind === 'cards') {
        solid(roundedSlab(w * 0.94, w * 0.94, 0.16, 0.35), '#F3EEE0');
        const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, w * 0.86), new THREE.MeshStandardMaterial({ map: cardTexture(i), roughness: 0.75 }));
        face.rotation.x = -Math.PI / 2; face.position.y = 0.225; face.receiveShadow = true; g.add(face);
      } else if (p.kind === 'blocks') {
        solid(blockGeometry(w, (len / n) * 0.97), [AMBER, TEAL, AMBER, CREAM, TEAL][i % 5]);
      } else {
        // Neat dark code slab with clean thin indented strokes and gaps between them.
        const slabD = (len / n) * 0.86;
        solid(roundedSlab(w, slabD, 0.12, 0.12), INK, 0.45);
        const layouts: [number, number, string][][] = [
          [[0.08, 0.22, '#FFC760'], [0.36, 0.30, CYAN]],
          [[0.18, 0.38, CYAN], [0.62, 0.15, '#E8F2FF']],
          [[0.18, 0.20, '#E8F2FF'], [0.44, 0.24, '#FFC760']],
          [[0.08, 0.30, CYAN]],
        ];
        const parts = layouts[i % layouts.length];
        for (const [start, lenFrac, col] of parts) {
          const barW = w * lenFrac;
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(barW, 0.035, 0.095),
            new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(1.15), toneMapped: false }),
          );
          bar.position.set(-w / 2 + w * start + barW / 2, 0.195, 0);
          g.add(bar);
        }
      }
      root.add(g);
    }
    return root;
  }, [p]);
  return <primitive object={node} />;
}

type Program = NonNullable<(typeof shot)['programs']>[number];
const STEPS: [string, string, string, string][] = [
  // Arabic step, card edge colour, block colour, icon path (32 x 32)
  ['كرّر 4 مرات', '#4FA396', '#BE6610', 'M5 14v-1a5 5 0 0 1 5-5h16m-5-5 5 5-5 5M27 18v1a5 5 0 0 1-5 5H6m5 5-5-5 5-5'],
  ['روح كومة الخردة', '#C9663F', '#3378C6', 'M16 29C9 20 6 16 6 12a10 10 0 0 1 20 0c0 4-3 8-10 17zM16 9a3 3 0 1 0 .01 0'],
  ['شيل مواد', '#E9A93A', '#008778', 'M5 17h22v11H5zM16 13V3m-5 5 5-5 5 5'],
  ['روح المركز', '#C9663F', '#3378C6', 'M4 27V17a12 10 0 0 1 24 0v10zM16 7V3M12 27v-8h8v8'],
  ['نزّل الكل', '#E9A93A', '#008778', 'M5 17h22v11H5zM16 3v10m-5-5 5 5 5-5'],
];
const CODE: [string, string][][] = [
  [['repeat ', '#7FD6C8'], ['4', '#F29A78'], [' times:', '#7FD6C8']],
  [[' go to ', '#F2C66A'], ['pile', '#EDE8DC']],
  [[' pick up', '#F2C66A']],
  [[' go to ', '#F2C66A'], ['hub', '#EDE8DC']],
  [[' drop ', '#F2C66A'], ['all', '#EDE8DC']],
];

function stepTexture(kind: Program['kind'], step: number, ratio: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1400; c.height = Math.round(1400 * ratio);
  const g = c.getContext('2d')!, W = c.width, H = c.height;
  g.textBaseline = 'middle';
  if (kind === 'code') {
    // The longest line sets one size for the whole program, so the indents stay true.
    g.font = `800 100px BannerMono`;
    const longest = Math.max(...CODE.map((l) => g.measureText(l.map((p) => p[0]).join('')).width));
    g.font = `800 ${Math.min(H * 0.62, (100 * W * 0.9) / longest)}px BannerMono`;
    let x = W * 0.06;
    for (const [s, col] of CODE[step]) { g.fillStyle = col; g.fillText(s, x, H * 0.52); x += g.measureText(s).width; }
  } else {
    const [text, edge, , icon] = STEPS[step];
    const card = kind === 'cards';
    if (card) {
      g.fillStyle = '#FBF6EA'; g.beginPath(); g.roundRect(0, 0, W, H, H * 0.16); g.fill();
      g.save(); g.clip(); g.fillStyle = edge; g.fillRect(W - W * 0.2, 0, W * 0.2, H); g.restore();
      g.save(); const k = (H * 0.66) / 32; g.translate(W - W * 0.1 - 16 * k, H / 2 - 16 * k); g.scale(k, k);
      g.strokeStyle = '#fff'; g.lineWidth = 3; g.lineCap = g.lineJoin = 'round'; g.stroke(new Path2D(icon)); g.restore();
    }
    g.direction = 'rtl'; g.textAlign = 'center'; g.fillStyle = card ? '#24272B' : '#fff';
    const room = card ? W * 0.72 : W * 0.88, mid = card ? W * 0.4 : W * 0.5;
    let size = H * 0.6; g.font = `900 ${size}px BannerArabic`;
    const wide = g.measureText(text).width; if (wide > room) { size *= room / wide; g.font = `900 ${size}px BannerArabic`; }
    g.fillText(text, mid, H * 0.5);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

/** A road whose stones are the steps of one program, read from the far end toward the viewer. */
function ProgramRoad({ p }: { p: Program }) {
  const node = useMemo(() => {
    const root = new THREE.Group(), ratio = 0.46;
    const curve = new THREE.CatmullRomCurve3(p.pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const len = curve.getLength(), tex = STEPS.map((_, i) => stepTexture(p.kind, i, ratio * 0.88));
    let s = 0;
    for (let k = 0; ; k++) {
      const w = THREE.MathUtils.lerp(p.near, p.far, s / len), d = w * ratio;
      if (s + d > len) break;
      const u = (s + d / 2) / len, v = curve.getPointAt(u), t = curve.getTangentAt(u), step = 4 - (k % 5);
      const g = new THREE.Group();
      g.position.set(v.x, ground(v.x, v.z) + 0.1, v.z); g.rotation.y = Math.atan2(-t.x, -t.z);
      const color = p.kind === 'blocks' ? STEPS[step][2] : p.kind === 'cards' ? '#E6DFCF' : '#1B2026';
      const geo = p.kind === 'blocks' ? blockGeometry(w * 0.94, d * 0.98) : roundedSlab(w * 0.94, d * (p.kind === 'code' ? 0.98 : 0.86), 0.3, 0.3);
      const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.6 }));
      body.castShadow = body.receiveShadow = true; g.add(body);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.92, d * 0.84), new THREE.MeshStandardMaterial({ map: tex[step], transparent: true, roughness: 0.7, emissive: '#ffffff', emissiveMap: tex[step], emissiveIntensity: p.kind === 'code' ? 0.75 : 0.18 }));
      face.rotation.x = -Math.PI / 2; face.position.y = p.kind === 'blocks' ? 0.51 : 0.37; face.receiveShadow = true; g.add(face);
      root.add(g); s += d;
    }
    return root;
  }, [p]);
  return <primitive object={node} />;
}

/** Softens the cliff behind the city, so the hub stands out. */
function Mist({ z, high }: { z: number; high: number }) {
  const map = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 0, 256);
    for (const [at, a] of [[0, 0], [0.35, 0.62], [0.7, 0.7], [1, 0]]) l.addColorStop(at, `rgba(214,219,178,${a})`);
    g.fillStyle = l; g.fillRect(0, 0, 4, 256);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }, []);
  return <mesh position={[8, ground(8, z) + high / 2 - 3, z]}><planeGeometry args={[260, high]} /><meshBasicMaterial map={map} transparent depthWrite={false} fog={false} toneMapped={false} /></mesh>;
}

function Tiles({ t }: { t: NonNullable<(typeof shot)['tiles']>[number] }) {
  const node = useMemo(() => road(t, ground), [t]);
  return <primitive object={node} />;
}

function TrailsView() {
  const node = useMemo(() => trails(shot.trails!, shot.eye, ground), []);
  return <primitive object={node} />;
}

function IslandView() {
  const node = useMemo(() => (shot.chunky ? island2 : island)(shot.island!, ground), []);
  return <primitive object={node} />;
}

function SandView() {
  const node = useMemo(() => sand(ground), []);
  return <primitive object={node} />;
}

function SignsView() {
  const node = useMemo(() => signs(shot.signs!, shot.eye, ground), []);
  return <primitive object={node} />;
}

/** The game's truck with its bed full of the game's own scrap, and without its floating beacon. */
function LoadedTruck({ x, z, yaw, scale }: { x: number; z: number; yaw: number; scale: number }) {
  const gltf = useModel(ASSETS.props.cart), res = useModel(ASSETS.props.resources);
  const node = useMemo(() => {
    const s = cloneScene(gltf.scene); s.scale.setScalar(0.9);
    const beacons = s.getObjectByName('truck_safety_beacons'); if (beacons) beacons.visible = false;
    // The tow block floats behind the bumper from this high camera: fold it away.
    const rack = s.getObjectByName('truck_roll_rack') as THREE.Mesh | undefined; s.updateMatrixWorld(true);
    rack?.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry = m.geometry.clone(); const p = m.geometry.getAttribute('position'), v = new THREE.Vector3(); let k = -1; for (let i = 0; i < p.count; i++) if (v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).z < -1.75) { if (k < 0) k = i; p.setXYZ(i, p.getX(k), p.getY(k), p.getZ(k)); } });
    applyRebootSurfaceStyle(s, false, { outlineThickness: 0.05, shadowMinRadius: 0.1 });
    const root = new THREE.Group(); root.add(s);
    [[-0.4, -0.75, 0.3], [0.42, -0.95, 1.9], [0, -1.25, 0.5], [0.05, -1.05, 5]].forEach(([px, pz, r], i) => {
      const c = clonePart(res.scene, 'res_scrap_metal'), size = new THREE.Box3().setFromObject(c).getSize(new THREE.Vector3());
      c.scale.multiplyScalar(1.05 / Math.max(size.x, size.y, size.z)); c.position.set(px, i === 3 ? 1.65 : 1.2, pz); c.rotation.y = r; root.add(c);
    });
    return root;
  }, [gltf, res]);
  return <group position={[x, ground(x, z) + 0.05, z]} rotation-y={yaw} scale={scale}><primitive object={node} /></group>;
}

function WaysView() {
  const node = useMemo(() => ways({ ...shot.ways!, eye: shot.eye }, ground), []);
  return <primitive object={node} />;
}

/** Dots along the cart's trip. */
function Route({ pts }: { pts: P2[] }) {
  const dots = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
    const n = Math.round(curve.getLength() / (shot.dot ? shot.dot * 3.6 : 1.5));
    return Array.from({ length: n + 1 }, (_, i) => { const v = curve.getPointAt(i / n); return [v.x, ground(v.x, v.z) + 0.12, v.z] as [number, number, number]; });
  }, [pts]);
  return <>{dots.map((d, i) => <mesh key={i} position={d} rotation-x={-Math.PI / 2}><circleGeometry args={[shot.dot ?? 0.36, 24]} /><meshBasicMaterial color="#FFC760" toneMapped={false} /></mesh>)}</>;
}

/** A lit ring on the ground around a building that runs a program. */
function Halo({ x, z, r, color }: { x: number; z: number; r: number; color: string }) {
  const node = useMemo(() => {
    const root = new THREE.Group();
    for (const [from, to, opacity] of [[0, 1, 0.22], [0.95, 1.03, 1], [1.03, 1.16, 0.3]] as const) {
      const pos: number[] = [], idx: number[] = [], n = 96;
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2;
        for (const k of [from, to]) { const px = x + Math.cos(a) * r * k, pz = z + Math.sin(a) * r * k; pos.push(px, ground(px, pz) + 0.14 + opacity * 0.04, pz); }
        if (i < n) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      root.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false, side: THREE.DoubleSide })));
    }
    return root;
  }, [x, z, r, color]);
  return <primitive object={node} />;
}

/** Earth sides of the cut piece, following the ground along its edge. */
function TileSides() {
  const mesh = useMemo(() => {
    const [cx, cz, r] = shot.tile!;
    const root = new THREE.Group();
    const corners: P2[] = [[cx - r, cz - r], [cx + r, cz - r], [cx + r, cz + r], [cx - r, cz + r]];
    const bands: [number, number, string][] = [[0, 1.1, '#7C7A4C'], [1.1, 3.6, '#9A7A54'], [3.6, 6.4, '#6B5644']];
    for (const [from, to, color] of bands) {
      const pos: number[] = [], idx: number[] = [];
      corners.forEach((a, k) => {
        const b = corners[(k + 1) % 4], n = 60, base = pos.length / 3;
        for (let i = 0; i <= n; i++) {
          const x = a[0] + ((b[0] - a[0]) * i) / n, z = a[1] + ((b[1] - a[1]) * i) / n, y = ground(x, z) + 0.03;
          const wave = (d: number) => (d === 0 || d > 6 ? 0 : Math.sin(x * 0.55 + z * 0.4 + d) * 0.22);
          pos.push(x, y - from + wave(from), z, x, (to > 6 ? -to : y - to) + wave(to), z);
          if (i < n) { const j = base + i * 2; idx.push(j, j + 2, j + 1, j + 1, j + 2, j + 3); }
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
      root.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide })));
    }
    return root;
  }, []);
  return <primitive object={mesh} />;
}

const tilePlanes = shot.tile
  ? (([cx, cz, r]) => [
      new THREE.Plane(new THREE.Vector3(1, 0, 0), -(cx - r) + 0.02), new THREE.Plane(new THREE.Vector3(-1, 0, 0), cx + r + 0.02),
      new THREE.Plane(new THREE.Vector3(0, 0, 1), -(cz - r) + 0.02), new THREE.Plane(new THREE.Vector3(0, 0, -1), cz + r + 0.02),
    ])(shot.tile)
  : shot.edge ? [new THREE.Plane(new THREE.Vector3(-1, 0, 0), shot.edge)] : [];

function Shoot({ focus, sky, set, hero }: Record<'sky' | 'set' | 'hero', React.RefObject<THREE.Group | null>> & { focus: React.MutableRefObject<THREE.Vector3> }) {
  const n = useRef(0);
  useFrame(({ gl, scene, camera, size }) => {
    stage.rise = stage.riseGoal = 1;
    const c = camera as THREE.PerspectiveCamera;
    const [ex, ey, ez] = shot.eye, [lx, ly, lz] = shot.look;
    c.position.set(ex, ground(ex, ez) + ey, ez);
    c.lookAt(lx, ground(lx, lz) + ly, lz);
    c.fov = shot.fov; c.near = 0.5; c.far = 1800; c.aspect = size.width / size.height;
    if (shot.up) c.setViewOffset(size.width, size.height, 0, shot.up, size.width, size.height);
    c.updateProjectionMatrix();
    focus.current.set((ex + lx) / 2, 0, lz + (ez - lz) * 0.55);
    // The game's selection rings and beacons are interface, not scenery.
    set.current?.traverse((o) => {
      const g = (o as THREE.Mesh).geometry as (THREE.BufferGeometry & { parameters?: { radius?: number } }) | undefined;
      if (g?.type === 'RingGeometry' || (g?.type === 'SphereGeometry' && (g.parameters?.radius ?? 1) < 0.3)) o.visible = false;
    });
    set.current?.parent?.traverse((o) => { if (o.name === 'truck_safety_beacons') o.visible = false; });
    if (sky.current) sky.current.visible = pass === 'full' && !shot.tile;
    if (set.current) set.current.visible = pass !== 'hero';
    if (hero.current) hero.current.visible = true;
    if (pass === 'full' && !shot.tile) {
      if (scene.fog instanceof THREE.Fog || scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(shot.sky.fog);
        if (shot.haze && scene.fog instanceof THREE.Fog) [scene.fog.near, scene.fog.far] = shot.haze;
      }
      scene.background = new THREE.Color(shot.sky.horizon);
    } else {
      scene.background = null;
      scene.fog = null;
      gl.setClearColor(0, 0);
    }
    gl.clippingPlanes = tilePlanes;
    gl.render(scene, c);
    n.current += 1;
    const w = window as unknown as { __frames: number; __bake?: () => Promise<string> };
    if (shot.polish) w.__bake ??= () => bake(gl, scene, c, size, shot.up ?? 0, shot.polish!);
    w.__frames = n.current;
  }, 1);
  return null;
}

function Scene() {
  const focus = useRef(new THREE.Vector3(8, 0, 20));
  const sky = useRef<THREE.Group>(null), set = useRef<THREE.Group>(null), hero = useRef<THREE.Group>(null);
  const q = { ...GRAPHICS_PRESETS.high };
  return (
    <>
      <EnableClipping />
      <RebootLightingRig shadowExtent={q.shadowExtent} shadowMapSize={4096} enableHorizonFog shadowFocusRef={focus} getHour={hour} />
      {shot.fill && <hemisphereLight args={['#EAF3F5', '#A79B78', shot.fill]} />}
      <LightPool focusRef={focus} />
      {shot.lights?.map(([c, i, x, h, z, d], k) => (
        <pointLight key={k} color={c} intensity={i} position={[x, ground(x, z) + h, z]} distance={d} decay={1.6} />
      ))}
      <Suspense fallback={null}>
        <group ref={sky}><SkyDome /></group>
        <group ref={set}>
          {!shot.island && <FilmValley />}
          {shot.island && <IslandView />}
          {shot.sand && <SandView />}
          {!shot.island && <RebootWorldMap showOutline={false} qualityConfig={q} focusPosRef={focus} natureTreesUrl={ASSETS.environment.natureTrees} natureRocksUrl={ASSETS.environment.natureRocks} />}
          {buildings.map((b, i) => { const k = shot.campScale?.[i] ?? 1; return <group key={b.id} position={[b.x * (1 - k), ground(b.x, b.z) * (1 - k), b.z * (1 - k)]} scale={k}><BuildingView b={b} outline={false} getHour={hour} focusRef={focus} onContextMenu={nothing} /></group>; })}
          {nodes.map((n) => <NodeView key={n.id} n={n} onClick={nothing} onContextMenu={nothing} />)}
          {shot.tiles?.map((t) => <Tiles key={t.kind} t={t} />)}
          {shot.ways && <WaysView />}
          {shot.trails && <TrailsView />}
          {shot.signs && <SignsView />}
          {shot.mist && <Mist z={shot.mist[0]} high={shot.mist[1]} />}
          {shot.rings?.map(([x, z, r, c], i) => <Halo key={i} x={x} z={z} r={r} color={c} />)}
          {shot.route && <Route pts={shot.route} />}
          {shot.tile && <TileSides />}
          {shot.paths.map((p, i) => <Way key={i} p={p} />)}
        </group>
        <group ref={hero}>
          {(shot.ways || shot.trails || shot.signs || shot.island) && carts.map((m, i) => <LoadedTruck key={m.id} x={m.x} z={m.z} yaw={m.yaw} scale={shot.carts[i].scale ?? 1} />)}
          {!shot.ways && !shot.trails && !shot.signs && !shot.island && carts.map((m, i) => (
            <group
              key={m.id}
              position={[m.x * (1 - (shot.carts[i].scale ?? 1)), ground(m.x, m.z) * (1 - (shot.carts[i].scale ?? 1)) + (shot.carts[i].lift ?? 0), m.z * (1 - (shot.carts[i].scale ?? 1))]}
              scale={shot.carts[i].scale ?? 1}
            >
              <MachineView m={m} getHour={hour} onContextMenu={nothing} />
            </group>
          ))}
          {shot.people.map((p, i) => <Actor key={i} p={p} />)}
        </group>
        <Shoot focus={focus} sky={sky} set={set} hero={hero} />
      </Suspense>
    </>
  );
}

// Canvas text needs the fonts before the first frame.
await Promise.all(
  [['BannerArabic', 'cairo-arabic', '200 1000'], ['BannerMono', 'jetbrains-mono-latin', '100 800'], ['BannerLatin', 'fredoka-latin', '300 700']].map(async ([name, file, weight]) => {
    document.fonts.add(await new FontFace(name, `url(../refs/${file}.woff2)`, { weight }).load());
  }),
);
createRoot(document.getElementById('root')!).render(
  <Canvas shadows={{ type: THREE.PCFShadowMap }} dpr={window.devicePixelRatio}
    gl={{ antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance', toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: STYLE_TOKENS.lighting.exposure }}>
    <Scene />
  </Canvas>,
);
