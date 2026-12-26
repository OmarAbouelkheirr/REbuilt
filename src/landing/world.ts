/**
 * The landing page's living background: the game's own buildings, cart and hero in one small valley.
 * Scrolling moves the camera, page controls power the buildings, and the last section brings the sunrise.
 */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import assets from '../game/content/gameAssets.json';
import { mergedTemplate, setOutlinesVisible } from '../game/scene/mergedModel';
import { buildHydroFarmScene } from '../game/scene/meshes/hydroFarmMesh';
import { cloneScene } from '../game/scene/models';
import { configureMeshoptLoader } from '../render/gltfLoader';
import { LANDING_GLOW as GLOW, LANDING_SKY as SKY } from '../style/landingColors';
import { CART_STOPS } from './stops';
import dirtUrl from './media/dirt.webp';
import grassUrl from './media/grass.webp';

type V3 = [number, number, number];
export type Site = 'hub' | 'water' | 'farm' | 'workshop' | 'solar' | 'warehouse' | 'shelter' | 'generator';

/** Something the camera can visit in the saved city. */
export type Place = Site | 'site' | 'cart';

export interface World {
  /** Scene position: 0 hero, 1 loop, 2 buildings, 3 condition, 4 the visitor's code, 5 finale. */
  scroll: number;
  /** 0..1 inside the finale: sunrise and the growing city. */
  dawn: number;
  /** False while solid sections cover the whole screen. */
  visible: boolean;
  power: Record<Site, number>;
  /** Materials delivered to the building site, 0..1: the shelter grows with it. */
  site: number;
  cart: {
    running: boolean;
    times: number;
    /** Free driving, for the visitor's own program. */
    free: boolean;
    loaded: boolean;
    moving: boolean;
    goTo(place: string | null): void;
  };
  /** The playground's window on the page (CSS px): the camera frames the city inside it. */
  view: { x: number; y: number; w: number; h: number } | null;
  /** Looking around the saved city in My Journey: what is in focus (null for all of it) and how far the visitor turned. */
  tour: { at: Place | null; turn: number } | null;
  /** Screen position (CSS px) above a building, or null when it is behind the camera. */
  above(site: Site | 'site' | 'cart'): { x: number; y: number } | null;
}

/** How much of the street the playground shows, side to side. */
const STREET = 54;
const PLOT: [number, number] = [-16, 32];

type Glowing = THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;

export interface CartEvent {
  line: number;
  trips: number;
  done: boolean;
}

const SITES: Record<Site, { at: [number, number]; rot?: number; top: number; glow: string; reach: number }> =
  {
    hub: { at: [0, 0], top: 15, glow: GLOW.hub, reach: 34 },
    water: { at: [-18, 1], top: 11, glow: GLOW.warm, reach: 22 },
    farm: { at: [-17, 15], top: 6, glow: GLOW.farm, reach: 20 },
    workshop: { at: [18, 1], top: 9, glow: GLOW.workshop, reach: 24 },
    solar: { at: [20, 15], top: 4, glow: GLOW.solar, reach: 14 },
    warehouse: { at: [-5, -21], top: 8, glow: GLOW.warm, reach: 20 },
    shelter: { at: [-22, -14], top: 6, glow: GLOW.warm, reach: 18 },
    generator: { at: [15, -17], rot: 180, top: 9, glow: GLOW.generator, reach: 20 },
  };
const NAMES = Object.keys(SITES) as Site[];

/** Buildings that rise from the ground during the sunrise: the city the player ends up with. */
const CITY: [Site, number, number, number][] = [
  ['shelter', 33, -6, 0],
  ['shelter', 34, -18, 90],
  ['warehouse', 30, -31, 0],
  ['shelter', -35, -4, 0],
  ['workshop', -34, -26, 0],
  ['shelter', -36, 10, 90],
  ['solar', 35, 8, 0],
  ['water', 12, -35, 0],
  ['shelter', -18, -33, 0],
  ['shelter', 0, -40, 90],
  ['solar', -48, -14, 0],
  ['generator', 46, -26, 0],
  ['shelter', 47, -8, 0],
  ['warehouse', -46, -33, 90],
  ['shelter', 24, -46, 0],
  ['shelter', -30, -46, 0],
];

const SHOTS: { eye: V3; look: V3; fov: number; aside: number }[] = [
  { eye: [-5, 4.6, 43], look: [0, 6.4, 0], fov: 42, aside: 0.2 },
  { eye: [15, 18, 50], look: [0.5, 2.4, 13], fov: 38, aside: 0.19 },
  { eye: [-38, 12, 38], look: [-16, 3.2, 7], fov: 40, aside: 0.2 },
  { eye: [37, 9, 24], look: [17, 3.4, 1], fov: 38, aside: 0.2 },
  { eye: [-3.5, 28, 74], look: [-2.5, 2.5, 16], fov: 40, aside: 0 },
  { eye: [0, 34, 82], look: [0, 6, -8], fov: 42, aside: 0 },
];

type Look = { [K in keyof (typeof SKY)['night']]: THREE.Color };
const LOOKS = Object.fromEntries(
  Object.entries(SKY).map(([k, v]) => [
    k,
    Object.fromEntries(Object.entries(v).map(([n, c]) => [n, new THREE.Color(c)])),
  ]),
) as Record<keyof typeof SKY, Look>;

const clamp = THREE.MathUtils.clamp;
const ramp = (v: number, a: number, b: number) => THREE.MathUtils.smoothstep(v, a, b);

function hill(x: number, z: number): number {
  const r = Math.hypot(x, z * 0.9);
  const wave = Math.sin(x * 0.045 + 1.3) * Math.cos(z * 0.05) + 0.6 * Math.sin((x + z) * 0.083);
  return ramp(r, 74, 150) * (13 + wave * 8);
}

function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Places copies of one kit part with a single draw call per mesh. */
function scatter(part: THREE.Object3D, spots: THREE.Matrix4[], shadows: boolean): THREE.Group {
  const out = new THREE.Group();
  const home = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  part.updateWorldMatrix(true, true);
  home.copy(part.matrixWorld).setPosition(0, 0, 0);
  const back = part.matrixWorld.clone().invert();
  part.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const local = home.clone().multiply(back).multiply(o.matrixWorld);
    const inst = new THREE.InstancedMesh(o.geometry, o.material, spots.length);
    spots.forEach((s, i) => inst.setMatrixAt(i, m.multiplyMatrices(s, local)));
    inst.castShadow = shadows;
    inst.receiveShadow = true;
    out.add(inst);
  });
  return out;
}

/** Phones: one picture and plain light per surface, in place of the game's four pictures and full reflections. */
function lighten(scene: THREE.Scene, glowing: { mat: Glowing }[]) {
  const made = new Map<THREE.Material, THREE.MeshLambertMaterial>();
  const plain = (m: THREE.Material) => {
    if (!(m instanceof THREE.MeshStandardMaterial)) return m;
    let l = made.get(m);
    if (!l) {
      l = new THREE.MeshLambertMaterial();
      THREE.Material.prototype.copy.call(l, m);
      l.clippingPlanes = m.clippingPlanes; // shared, because the shelter's cut moves
      l.color.copy(m.color);
      l.map = m.map;
      l.alphaMap = m.alphaMap;
      l.emissive.copy(m.emissive);
      l.emissiveMap = m.emissiveMap;
      l.emissiveIntensity = m.emissiveIntensity;
      made.set(m, l);
    }
    return l;
  };
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh)
      o.material = Array.isArray(o.material) ? o.material.map(plain) : plain(o.material);
  });
  for (const g of glowing) g.mat = plain(g.mat) as Glowing;
}

export async function createWorld(
  canvas: HTMLCanvasElement,
  opts: { still: boolean; onProgress: (part: number) => void; onCart: (e: CartEvent) => void },
): Promise<World> {
  const phone = Math.min(innerWidth, innerHeight) < 600 || navigator.maxTouchPoints > 1;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: phone, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.localClippingEnabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(SKY.night.fog, 0.0095);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 600);

  // ── Light and sky ──
  const hemi = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 220 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.05;
  if (phone) renderer.shadowMap.autoUpdate = false; // redrawn a few times a second, in the loop below
  scene.add(hemi, sun, sun.target);
  const sky = {
    top: { value: new THREE.Color() },
    mid: { value: new THREE.Color() },
    low: { value: new THREE.Color() },
    glow: { value: new THREE.Color() },
    sunDir: { value: new THREE.Vector3() },
    stars: { value: 1 },
    glowAmt: { value: 0 },
  };
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(400, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: sky,
      vertexShader: `varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 top, mid, low, glow, sunDir; uniform float stars, glowAmt; varying vec3 d;
        float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
        void main(){
          vec3 n = normalize(d);
          vec3 c = mix(low, mid, smoothstep(0.0, 0.16, n.y));
          c = mix(c, top, smoothstep(0.1, 0.55, n.y));
          float s = max(dot(n, sunDir), 0.0);
          c += glow * glowAmt * (pow(s, 6.0) * 0.35 + pow(s, 60.0) * 0.8 + smoothstep(0.9992, 0.9996, s) * 3.0);
          vec3 q = n * 150.0; vec3 cell = floor(q);
          float star = step(0.992, hash(cell)) * smoothstep(0.42, 0.05, length(fract(q) - 0.5));
          c += vec3(0.8, 0.92, 1.0) * star * stars * smoothstep(0.08, 0.4, n.y) * 1.6;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  scene.add(dome);

  // ── Files ──
  const manager = new THREE.LoadingManager();
  const loader = new GLTFLoader(manager);
  configureMeshoptLoader(loader);
  const textures = new THREE.TextureLoader(manager);
  // Every file reports its own share, so the bar moves while a big one is still arriving.
  const JOBS = 15;
  const parts: number[] = [];
  const track = <T>(ask: (step: (e: ProgressEvent) => void) => Promise<T>): Promise<T> => {
    const i = parts.push(0) - 1;
    const set = (v: number) => {
      parts[i] = Math.max(parts[i], v);
      opts.onProgress(parts.reduce((a, b) => a + b, 0) / JOBS);
    };
    return ask((e) => e.lengthComputable && set((e.loaded / e.total) * 0.95)).then((v) => {
      set(1);
      return v;
    });
  };
  const glb = (url: string): Promise<GLTF> => track((step) => loader.loadAsync(url, step));
  /** Files the city can live without. */
  const extra = (url: string): Promise<GLTF | null> => glb(url).catch(() => null);
  /** Lets the page draw and answer taps between two heavy steps. */
  const breathe = () => new Promise<void>((go) => setTimeout(go));
  const kinds = NAMES.filter((n): n is Exclude<Site, 'farm'> => n !== 'farm');
  const [buildings, cartFile, heroFile, scrapFile, rocksFile, grass, dirt, kitFile, treesFile] =
    await Promise.all([
      Promise.all(kinds.map((n) => glb((assets.buildings as Record<string, string>)[n]))),
      glb(assets.props.cart),
      glb(assets.characters['p3-programmer-hero']),
      glb(assets.props.resources),
      glb(assets.environment.natureRocks),
      track(() => textures.loadAsync(grassUrl)),
      track(() => textures.loadAsync(dirtUrl)),
      extra(assets.props.construction),
      extra(assets.environment.natureTrees),
    ]);

  // ── Ground ──
  for (const [t, n] of [
    [grass, 44],
    [dirt, 22],
  ] as const) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(n);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
  }
  const land = new THREE.PlaneGeometry(520, 520, 104, 104).rotateX(-Math.PI / 2);
  const pos = land.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, hill(pos.getX(i), pos.getZ(i)));
  land.computeVertexNormals();
  const field = new THREE.Mesh(land, new THREE.MeshStandardMaterial({ map: grass, roughness: 1 }));
  field.receiveShadow = true;
  scene.add(field);

  const loop = new THREE.CatmullRomCurve3(
    (
      [
        [8, 27],
        [6, 21],
        [4, 15],
        [1.2, 10.6],
        [-3.4, 13],
        [-4.6, 19],
        [-1, 25.5],
        [4, 29],
      ] as const
    ).map(([x, z]) => new THREE.Vector3(x, 0, z)),
    true,
  );
  const PATCH = 130;
  const paint = document.createElement('canvas');
  paint.width = paint.height = 1024;
  const g = paint.getContext('2d')!;
  const px = (v: number) => ((v + PATCH / 2) / PATCH) * 1024;
  g.fillRect(0, 0, 1024, 1024);
  g.filter = 'blur(7px)';
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = g.fillStyle = '#fff';
  const stroke = (pts: { x: number; z: number }[], w: number, a: number) => {
    g.globalAlpha = a;
    g.lineWidth = (w / PATCH) * 1024;
    g.beginPath();
    pts.forEach((p, i) => (i ? g.lineTo(px(p.x), px(p.z)) : g.moveTo(px(p.x), px(p.z))));
    g.stroke();
  };
  stroke([...loop.getPoints(60)], 5, 0.95);
  for (const n of NAMES) {
    const [x, z] = SITES[n].at;
    stroke(
      [
        { x: 0, z: 0 },
        { x: x * 0.55, z: z * 0.35 },
        { x, z },
      ],
      4,
      0.7,
    );
    stroke(
      [
        { x, z },
        { x: x + 0.1, z },
      ],
      n === 'hub' ? 23 : 13,
      0.85,
    );
  }
  if (!('filter' in g)) {
    // Safari has no canvas blur: shrink the drawing and stretch it back for the same soft edges.
    const small = document.createElement('canvas');
    small.width = small.height = 128;
    small.getContext('2d')!.drawImage(paint, 0, 0, 128, 128);
    const soft = paint.getContext('2d')!;
    soft.globalAlpha = 1;
    soft.drawImage(small, 0, 0, 1024, 1024);
  }
  const mask = new THREE.CanvasTexture(paint);
  const roads = new THREE.Mesh(
    new THREE.PlaneGeometry(PATCH, PATCH).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map: dirt,
      alphaMap: mask,
      transparent: true,
      roughness: 1,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  roads.position.y = 0.03;
  roads.receiveShadow = true;
  scene.add(roads);

  // ── Buildings ──
  const SURFACE = { outlineThickness: 0.09, shadowMinRadius: 0.4 };
  const mixers: THREE.AnimationMixer[] = [];
  const template = new Map<Site, THREE.Object3D>();
  for (const [i, n] of kinds.entries()) {
    template.set(
      n,
      mergedTemplate(buildings[i].scene, () => buildings[i].scene, buildings[i].animations, SURFACE),
    );
    await breathe();
  }
  template.set('farm', mergedTemplate({}, buildHydroFarmScene, [], SURFACE));

  /** A building whose lit parts follow its power (0 off, 1 on). */
  function raise(name: Site, x: number, z: number, rot: number) {
    const body = cloneScene(template.get(name)!);
    setOutlinesVisible(body, false);
    const lit: { mat: Glowing; full: number }[] = [];
    const made = new Map<THREE.Material, THREE.Material>();
    body.traverse((o) => {
      if (!(o instanceof THREE.Mesh) || !(o.material instanceof THREE.MeshStandardMaterial)) return;
      const src = o.material;
      if (src.emissive.getHex() === 0) return;
      if (!made.has(src)) {
        const mat = src.clone();
        made.set(src, mat);
        lit.push({ mat, full: Math.max(1, mat.emissiveIntensity) });
      }
      o.material = made.get(src)!;
    });
    body.position.set(x, 0.05, z);
    body.rotation.y = THREE.MathUtils.degToRad(rot);
    scene.add(body);
    return { body, lit };
  }

  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const k = c.getContext('2d')!;
    const r = k.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,.9)');
    r.addColorStop(0.4, 'rgba(255,255,255,.35)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    k.fillStyle = r;
    k.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  })();
  const additive = (color: string, map?: THREE.Texture) =>
    new THREE.MeshBasicMaterial({
      color,
      map: map ?? null,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

  const time = { value: 0 };
  const sites = Object.fromEntries(
    NAMES.map((n) => {
      const s = SITES[n];
      const { body, lit } = raise(n, s.at[0], s.at[1], s.rot ?? 0);
      const clips = n === 'farm' ? [] : buildings[kinds.indexOf(n)].animations;
      let mixer: THREE.AnimationMixer | null = null;
      if (clips.length && !opts.still) {
        mixer = new THREE.AnimationMixer(body);
        for (const c of clips) {
          const tracks = c.tracks.filter((t) =>
            body.getObjectByName(THREE.PropertyBinding.parseTrackName(t.name).nodeName),
          );
          if (tracks.length) mixer.clipAction(new THREE.AnimationClip(c.name, c.duration, tracks)).play();
        }
        mixers.push(mixer);
      }
      const lamp = new THREE.PointLight(s.glow, 0, s.reach, 1.5);
      lamp.position.set(s.at[0], n === 'hub' ? 8 : 5, s.at[1] + (n === 'hub' ? 9 : 5.5));
      const pool = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
        additive(s.glow, glowTex),
      );
      pool.position.set(s.at[0], 0.09, s.at[1]);
      pool.scale.setScalar(s.reach * 1.25);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2),
        additive(GLOW.ring),
      );
      ring.position.set(s.at[0], 0.12, s.at[1]);
      scene.add(pool, ring);
      // Every lamp costs each pixel of the picture, so phones light only the buildings the page talks about.
      if (!phone || ['hub', 'water', 'farm', 'workshop'].includes(n)) scene.add(lamp);

      // The cable that carries the command from the hub.
      let cable: THREE.ShaderMaterial | null = null;
      if (n !== 'hub') {
        const a = new THREE.Vector2(0, 0);
        const b = new THREE.Vector2(...s.at);
        const len = a.distanceTo(b);
        cable = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          uniforms: { p: { value: 0 }, t: time, len: { value: len }, dim: { value: 1 } },
          vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
          fragmentShader: `uniform float p, t, len, dim; varying vec2 v;
            void main(){ float edge = 1.0 - smoothstep(0.25, 1.0, abs(v.y * 2.0 - 1.0));
              float dash = smoothstep(0.55, 0.0, abs(fract(v.x * len * 0.22 - t * 1.1) - 0.5) * 2.0);
              float on = step(v.x, p); float head = smoothstep(0.08, 0.0, abs(v.x - p)) * step(p, 0.99);
              gl_FragColor = vec4(vec3(0.31, 0.86, 0.96) * (0.45 + dash * 1.6 + head * 3.0), edge * on * dim * 0.85); }`,
        });
        const strip = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.7).rotateX(-Math.PI / 2), cable);
        strip.position.set(b.x / 2, 0.14, b.y / 2);
        strip.rotation.y = -Math.atan2(b.y, b.x);
        scene.add(strip);
      }
      return [n, { body, lit, mixer, lamp, pool, ring, cable, now: 0, pop: 1 }];
    }),
  ) as unknown as Record<
    Site,
    {
      body: THREE.Object3D;
      lit: { mat: Glowing; full: number }[];
      mixer: THREE.AnimationMixer | null;
      lamp: THREE.PointLight;
      pool: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
      cable: THREE.ShaderMaterial | null;
      now: number;
      pop: number;
    }
  >;

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 0.5, 90, 24, 1, true).translate(0, 45, 0),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { a: { value: 0 } },
      vertexShader: `varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float a; varying vec2 v; void main(){ gl_FragColor = vec4(0.36, 0.85, 0.95, a * pow(1.0 - v.y, 2.2) * 0.34); }`,
    }),
  );
  beam.position.y = 13.5;
  scene.add(beam);

  const city = CITY.slice(0, phone ? 8 : CITY.length).map(([n, x, z, rot]) => {
    const b = raise(n, x, z, rot);
    b.body.visible = false;
    return b;
  });

  // ── The building site the visitor's program supplies ──
  const plot = new THREE.Group();
  const cut = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const home = raise('shelter', PLOT[0], PLOT[1], 0);
  const HOME_TOP = 7;
  home.body.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return;
    o.material = o.material.clone();
    o.material.clippingPlanes = [cut];
    o.material.clipShadows = true;
    if (o.material instanceof THREE.MeshStandardMaterial && o.material.emissive.getHex() !== 0)
      home.lit.push({ mat: o.material, full: 1 });
  });
  const homeLamp = new THREE.PointLight(GLOW.warm, 0, 24, 1.5);
  homeLamp.position.set(PLOT[0] + 2, 5, PLOT[1] + 6);
  const homeRing = new THREE.Mesh(
    new THREE.RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2),
    additive(GLOW.ring),
  );
  homeRing.position.set(PLOT[0], 0.12, PLOT[1]);
  scene.add(plot, homeRing);
  if (!phone) scene.add(homeLamp);
  let homeNow = 0;
  let homePop = 1;
  if (kitFile) {
    const kit = cloneScene(mergedTemplate(kitFile.scene, () => kitFile.scene, kitFile.animations, SURFACE));
    setOutlinesVisible(kit, false);
    const size = new THREE.Box3().setFromObject(kit).getSize(new THREE.Vector3());
    kit.scale.set(11 / Math.max(1, size.x), 0.8, 9 / Math.max(1, size.z));
    kit.position.set(PLOT[0], 0.05, PLOT[1]);
    plot.add(kit);
    await breathe();
  }

  // ── Rocks, scrap, trees ──
  const rnd = seeded(77);
  const spots = (count: number, near: number, far: number, size: [number, number]) => {
    const out: THREE.Matrix4[] = [];
    while (out.length < count) {
      const a = rnd() * Math.PI * 2;
      const r = near + (far - near) * rnd();
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (z > 8 && Math.abs(x) < 62) continue; // keep the camera's ground clear
      if (CITY.some(([, cx, cz]) => Math.hypot(cx - x, cz - z) < 9)) continue;
      const s = size[0] + (size[1] - size[0]) * rnd();
      out.push(
        new THREE.Matrix4().compose(
          new THREE.Vector3(x, hill(x, z) - 0.15, z),
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 7),
          new THREE.Vector3(s, s, s),
        ),
      );
    }
    return out;
  };
  for (const rock of rocksFile.scene.children)
    scene.add(scatter(rock, spots(phone ? 8 : 16, 58, 135, [1.4, 4.6]), true));
  const pile = scrapFile.scene.getObjectByName('res_scrap_metal');
  const heap = new THREE.Group();
  if (pile) {
    for (const [x, z, r, s] of [
      [0, 0, 0, 3.4],
      [1.7, 0.7, 2, 2.8],
      [-1.4, 0.9, 4, 2.6],
      [0.4, -1.5, 1, 2.8],
    ]) {
      const c = pile.clone(true);
      c.position.set(x, 0, z);
      c.rotation.set(0, r, 0);
      c.scale.multiplyScalar(s);
      heap.add(c);
    }
    heap.position.set(11.5, 0, 28);
    heap.traverse((o) => (o.castShadow = true));
    scene.add(heap);
  }
  if (treesFile) {
    for (const n of ['CommonTree_1', 'CommonTree_3', 'Pine_1', 'Pine_4', 'TwistedTree_2']) {
      const part = treesFile.scene.getObjectByName(n);
      if (part) scene.add(scatter(part, spots(phone ? 10 : 26, 52, 140, [0.9, 1.7]), !phone));
    }
    await breathe();
  }

  // ── Cart and hero ──
  const cart = new THREE.Group();
  const truck = cartFile.scene;
  truck.scale.setScalar(0.95);
  const wheels: THREE.Object3D[] = [];
  truck.traverse((o) => {
    if (/^wheel_/.test(o.name)) wheels.push(o);
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  cart.add(truck);
  const load = new THREE.Group();
  if (pile) {
    const c = pile.clone(true);
    c.position.set(0, 0, 0);
    c.scale.multiplyScalar(2);
    load.add(c);
  }
  (truck.getObjectByName('socket_cargo_1') ?? truck).add(load);
  const beamLight = new THREE.SpotLight(GLOW.headlight, 0, 26, 0.5, 0.7, 1.2);
  beamLight.position.set(0, 1.6, 1.6);
  beamLight.target.position.set(0, 0, 12);
  cart.add(beamLight, beamLight.target);
  scene.add(cart);

  const hero = heroFile.scene;
  hero.position.set(-2.3, 0.03, 30);
  hero.rotation.y = Math.PI - 0.15;
  hero.scale.setScalar(1.25);
  hero.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = true;
  });
  scene.add(hero);
  const heroMixer = new THREE.AnimationMixer(hero);
  const idle = heroFile.animations.find((a) => a.name === 'Idle_FoldArms_Loop') ?? heroFile.animations[0];
  if (idle) heroMixer.clipAction(idle).play();
  heroMixer.update(0.5);
  const heroLamp = new THREE.PointLight(GLOW.hero, 14, 12, 1.4);
  heroLamp.position.set(-5, 4.5, 32.5);
  scene.add(heroLamp);

  // ── The page's program: repeat N times: go to scrap pile, pick up, go to hub, drop all ──
  const PICK = 0;
  const DROP = 3 / 8;
  const run = { step: 0, at: 0.6, wait: 0, trips: 0, loaded: false, last: '' };
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const length = loop.getLength();
  const tell = (line: number, done = false) => {
    const key = `${line}:${run.trips}:${done}`;
    if (key === run.last) return;
    run.last = key;
    opts.onCart({ line, trips: run.trips, done });
  };
  const place = () => {
    loop.getPointAt(run.at % 1, point);
    loop.getTangentAt(run.at % 1, tangent);
    cart.position.copy(point);
    cart.rotation.y = Math.atan2(tangent.x, tangent.z);
    load.visible = run.loaded;
  };
  function drive(dt: number, times: number) {
    if (run.wait > 0) {
      run.wait -= dt;
      if (run.wait > 0) return;
      if (run.step === 1) {
        run.loaded = true;
        run.step = 2;
      } else if (run.step === 3) {
        run.loaded = false;
        run.trips++;
        if (run.trips >= times) {
          run.step = 4;
          run.wait = 4.5;
          tell(-1, true);
          return;
        }
        run.step = 0;
      } else if (run.step === 4) {
        run.trips = 0;
        run.step = 0;
      }
    }
    const goal = run.step === 0 ? 1 : DROP;
    tell(run.step + 1);
    if (run.step === 0 && run.at === PICK) {
      run.step = 1;
      run.wait = 0.8;
      tell(2);
      return;
    }
    const left = (goal - run.at) * length;
    const go = Math.min(left, dt * (3 + 8 * Math.min(1, left / 5)));
    run.at += go / length;
    for (const w of wheels) w.rotation.x += go / 0.48;
    if (left - go < 0.05) {
      run.at = goal === 1 ? PICK : DROP;
      run.step = run.step === 0 ? 1 : 3;
      run.wait = 0.8;
      tell(run.step + 1);
    }
  }
  // Free driving: a curve that leaves along the cart's heading and swings past the open middle.
  const trip = { path: null as THREE.CubicBezierCurve3 | null, at: 0, len: 1 };
  const spot = new THREE.Vector3(0.5, 0, 20);
  let heading = 0;
  let wasFree = false;
  function goTo(place: string | null) {
    const to = place ? CART_STOPS[place] : null;
    trip.path = null;
    if (!to) return;
    const end = new THREE.Vector3(to[0], 0, to[1]);
    const dist = end.distanceTo(spot);
    if (dist < 0.5) return;
    if (opts.still) {
      spot.copy(end);
      return;
    }
    const lead = Math.min(6, dist * 0.45);
    const c1 = new THREE.Vector3(Math.sin(heading) * lead, 0, Math.cos(heading) * lead).add(spot);
    const c2 = spot
      .clone()
      .lerp(end, 0.65)
      .lerp(new THREE.Vector3(0, 0, 21), 0.4);
    trip.path = new THREE.CubicBezierCurve3(spot.clone(), c1, c2, end);
    trip.len = trip.path.getLength();
    trip.at = 0;
  }
  function roam(dt: number) {
    if (trip.path) {
      const left = (1 - trip.at) * trip.len;
      const go = Math.min(left, dt * (2.5 + 10 * Math.min(1, left / 5, (trip.at * trip.len + 1.2) / 4)));
      trip.at = Math.min(1, trip.at + go / trip.len);
      trip.path.getPointAt(trip.at, spot);
      trip.path.getTangentAt(trip.at, tangent);
      heading = Math.atan2(tangent.x, tangent.z);
      for (const w of wheels) w.rotation.x += go / 0.48;
      if (trip.at >= 0.999) trip.path = null;
    }
    cart.position.copy(spot);
    cart.rotation.y = heading;
    load.visible = world.cart.loaded;
  }
  const socketsAt = NAMES.map(
    (n) => [n, new THREE.Vector3(SITES[n].at[0], SITES[n].top, SITES[n].at[1])] as const,
  );
  const anchors = new Map(socketsAt);

  // ── Picture ──
  let composer: EffectComposer | null = null;
  let bloom: UnrealBloomPass | null = null;
  if (!phone) {
    composer = new EffectComposer(
      renderer,
      new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }),
    );
    bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.5, 1);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }
  let w = 1;
  let h = 1;
  // A phone that cannot keep up draws fewer pixels, then fewer frames, so the page still scrolls freely.
  const DETAIL = [1.35, 1.15, 1];
  let detail = 0;
  const resize = () => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio, phone ? DETAIL[detail] : 1.6);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    composer?.setPixelRatio(ratio);
    composer?.setSize(w, h);
    camera.aspect = w / h;
  };
  new ResizeObserver(resize).observe(canvas);
  resize();

  const world: World = {
    scroll: 0,
    dawn: 0,
    visible: true,
    power: { hub: 0, water: 0, farm: 0, workshop: 0, solar: 0, warehouse: 0, shelter: 0, generator: 0 },
    site: 0,
    view: null,
    tour: null,
    cart: {
      running: false,
      times: 4,
      free: false,
      loaded: false,
      get moving() {
        return trip.path !== null;
      },
      goTo,
    },
    above(site) {
      const p = (
        site === 'cart'
          ? cart.position.clone().setY(3.2)
          : site === 'site'
            ? new THREE.Vector3(PLOT[0], 8, PLOT[1])
            : anchors.get(site)!.clone()
      ).project(camera);
      return p.z > 1 ? null : { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
    },
  };

  const eye = new THREE.Vector3();
  const look = new THREE.Vector3();
  const eyeGoal = new THREE.Vector3();
  const lookGoal = new THREE.Vector3();
  const v = new THREE.Vector3();
  let aside = SHOTS[0].aside;
  let dawn = 0;
  let guided = 0;
  let first = true;
  const now: Look = Object.fromEntries(Object.keys(SKY.night).map((k) => [k, new THREE.Color()])) as Look;

  function frame(dt: number, t: number) {
    time.value = t;
    // Camera: rest on each shot, travel between them.
    const i = Math.min(SHOTS.length - 2, Math.floor(world.scroll));
    const f = i === 3 ? ramp(world.scroll - i, 0.15, 0.62) : ramp(world.scroll - i, 0.22, 0.86);
    const [a, b] = [SHOTS[i], SHOTS[i + 1]];
    const tall = w / h < 0.85;
    eyeGoal.set(...a.eye).lerp(v.set(...b.eye), f);
    lookGoal.set(...a.look).lerp(v.set(...b.look), f);
    if (tall)
      eyeGoal
        .sub(lookGoal)
        .multiplyScalar(
          world.scroll > 4.5
            ? 1.25
            : 1.42 + 0.3 * Math.max(0, 1 - Math.abs(world.scroll - 1)) - 0.42 * ramp(world.scroll, 3.2, 3.7),
        )
        .add(lookGoal);
    const up = ramp(world.scroll, 4.5, 5) * world.dawn;
    eyeGoal.y += up * 7;
    eyeGoal.z += up * 10;
    if (!opts.still) {
      eyeGoal.x += Math.sin(t * 0.16) * 0.9;
      eyeGoal.y += Math.sin(t * 0.21) * 0.35;
    }
    const k = first || opts.still ? 1 : 1 - Math.exp(-dt * 4.5);
    if (!world.tour) {
      eye.lerp(eyeGoal, k);
      look.lerp(lookGoal, k);
    }
    const fov = a.fov + (b.fov - a.fov) * f;
    aside += (a.aside + (b.aside - a.aside) * f - aside) * k;
    // My Journey: circle the saved city, or the one part the visitor opened.
    const touring = world.tour !== null;
    guided += ((touring ? 1 : 0) - guided) * k;
    if (world.tour) {
      const { at, turn } = world.tour;
      if (at === 'cart') lookGoal.copy(cart.position).setY(1.5);
      else if (at === 'site') lookGoal.set(PLOT[0], 2.5, PLOT[1]);
      else if (at) lookGoal.set(SITES[at].at[0], SITES[at].top * 0.42, SITES[at].at[1]);
      else lookGoal.set(0, 2.5, 5);
      const far = at === 'cart' ? 26 : at === 'hub' ? 46 : at ? 32 : 74;
      const yaw = turn - 0.18 + (opts.still ? 0 : Math.sin(t * 0.12) * 0.14);
      const tilt = at ? 0.36 : 0.44;
      eyeGoal
        .set(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), Math.cos(yaw) * Math.cos(tilt))
        .multiplyScalar(far)
        .add(lookGoal);
      eye.lerp(eyeGoal, k);
      look.lerp(lookGoal, k);
    }
    camera.fov = tall ? fov * 1.12 : fov;
    camera.position.copy(eye);
    camera.lookAt(look);
    // Leave room for the words: beside the scene on wide screens, under it on phones.
    if (tall) camera.setViewOffset(w, h, 0, h * aside * 1.35, w, h);
    else camera.setViewOffset(w, h, w * aside, 0, w, h);
    // The playground: centre the city in its window and fit the whole street across it.
    const lab = world.view
      ? Math.max(guided, touring ? 0 : ramp(world.scroll, 3.2, 3.65) * (1 - ramp(world.scroll, 4.3, 4.7)))
      : 0;
    if (lab > 0 && world.view) {
      const { x, y, w: vw, h: vh } = world.view;
      const fit =
        (2 *
          Math.atan((touring || world.scroll > 4.5 ? 0.36 : STREET / 2 / eye.distanceTo(look)) * (h / vw)) *
          180) /
        Math.PI;
      camera.fov += (Math.min(100, fit) - camera.fov) * lab;
      camera.setViewOffset(
        w,
        h,
        (w / 2 - x - vw / 2) * lab + (tall ? 0 : w * aside * (1 - lab)),
        (h / 2 - y - vh / 2) * lab + (tall ? h * aside * 1.35 * (1 - lab) : 0),
        w,
        h,
      );
    }

    // Night, sunrise, day.
    const early = 0.1 * clamp(world.scroll / 3, 0, 1);
    dawn += (Math.max(early, world.dawn) - dawn) * k;
    const s1 = ramp(dawn, 0.05, 0.5);
    const s2 = ramp(dawn, 0.5, 1);
    for (const key of Object.keys(now) as (keyof Look)[])
      now[key].copy(LOOKS.night[key]).lerp(LOOKS.dawn[key], s1).lerp(LOOKS.day[key], s2);
    sky.top.value.copy(now.top);
    sky.mid.value.copy(now.mid);
    sky.low.value.copy(now.low);
    sky.glow.value.copy(now.sun);
    sky.glowAmt.value = s1 * (1 - s2 * 0.5);
    sky.stars.value = 1 - s1;
    fog.color.copy(now.fog);
    fog.density = 0.0095 - s1 * 0.0052 - s2 * 0.0025;
    hemi.color.copy(now.hemi);
    hemi.groundColor.copy(now.ground);
    hemi.intensity = 0.62 + s1 * 0.2 + s2 * 0.15;
    sun.color.copy(now.sun);
    sun.intensity = 0.95 + s1 * 1.6 + s2 * 0.5;
    // The moon stands behind the city; the sun comes up over the hills on the left.
    v.set(-0.5, 0.75, -0.6)
      .lerp(new THREE.Vector3(-0.72, 0.2 + s2 * 0.6, -0.55 + s2 * 1.0), ramp(dawn, 0.02, 0.2))
      .normalize();
    sky.sunDir.value.copy(v);
    sun.position.copy(v).multiplyScalar(110);
    renderer.toneMappingExposure = phone ? 1.5 - s1 * 0.38 - s2 * 0.1 : 1.12 - s2 * 0.1;
    const dark = 1 - s1 * 0.55 - s2 * 0.4;

    for (const n of NAMES) {
      const s = sites[n];
      const goal = clamp(world.power[n], 0, 1);
      if (goal > 0.6 && s.now < 0.3 && s.pop >= 1) s.pop = 0;
      s.now += (goal - s.now) * (first ? 1 : 1 - Math.exp(-dt * 2.6));
      // The command runs down the cable first, then the building answers.
      const on = n === 'hub' ? s.now : ramp(s.now, 0.55, 0.95);
      const flicker = on > 0.05 && on < 0.9 ? 0.6 + 0.4 * Math.sin(t * 40) : 1;
      for (const { mat, full } of s.lit)
        mat.emissiveIntensity = full * (0.03 + on * flicker * (0.35 + dark * 0.75));
      s.lamp.intensity = on * flicker * dark * (n === 'hub' ? 95 : 70);
      s.pool.material.opacity = on * dark * 0.26;
      if (s.cable) {
        s.cable.uniforms.p.value = ramp(s.now, 0, 0.6);
        s.cable.uniforms.dim.value = dark;
      }
      if (s.pop < 1) s.pop = Math.min(1, s.pop + dt * 0.8);
      const wave = ramp(s.pop, 0.12, 1);
      s.ring.scale.setScalar(4 + wave * SITES[n].reach * 0.75);
      s.ring.material.opacity = s.pop < 1 && !opts.still ? Math.sin(Math.PI * wave) * 0.9 : 0;
      s.body.scale.y =
        1 + (opts.still || s.pop >= 1 ? 0 : Math.sin(s.pop * 16) * Math.exp(-s.pop * 6) * 0.07);
      s.mixer?.update(dt * (0.05 + on * 0.95));
    }
    (beam.material as THREE.ShaderMaterial).uniforms.a.value = sites.hub.now * dark;

    city.forEach(({ body, lit }, j) => {
      const p = clamp((world.dawn - 0.12 - (j / city.length) * 0.55) / 0.2, 0, 1);
      body.visible = p > 0;
      if (!body.visible) return;
      const back = 1 + 2.2 * (p - 1) ** 3 + 1.2 * (p - 1) ** 2;
      body.scale.set(1, Math.max(0.01, back), 1);
      for (const { mat, full } of lit) mat.emissiveIntensity = full * p * (0.4 + dark);
    });

    const target = Math.max(touring || world.scroll > 4.6 ? 1 : world.site, ramp(world.dawn, 0.1, 0.35));
    const before = homeNow;
    homeNow += (target - homeNow) * (first || opts.still ? 1 : 1 - Math.exp(-dt * 1.8));
    if (before < 0.97 && homeNow >= 0.97 && target >= 1) homePop = 0;
    if (homePop < 1) homePop = Math.min(1, homePop + dt * 0.7);
    plot.visible = world.scroll > 3.3 && homeNow < 0.97;
    home.body.visible = world.scroll > 3.3 && homeNow > 0.01;
    cut.constant = homeNow > 0.97 ? 1e5 : homeNow * HOME_TOP;
    const lived = ramp(homeNow, 0.9, 1);
    for (const { mat, full } of home.lit) mat.emissiveIntensity = full * lived * (0.35 + dark * 0.9);
    homeLamp.intensity = lived * dark * 38;
    homeRing.scale.setScalar(4 + homePop * 20);
    homeRing.material.opacity = homePop < 1 && !opts.still ? Math.sin(Math.PI * homePop) : 0;

    if (world.cart.free) {
      if (!wasFree) {
        trip.path = null;
        spot.set(0.5, 0, 20);
        heading = 0.9;
      }
      roam(dt);
    } else {
      if (world.cart.running && !opts.still) drive(dt, world.cart.times);
      place();
    }
    wasFree = world.cart.free;
    beamLight.intensity = 260 * dark;
    heroLamp.intensity = 16 * dark;
    if (!opts.still) heroMixer.update(dt);
    if (bloom) bloom.strength = 0.1 + dark * 0.2;
    if (composer) composer.render(dt);
    else renderer.render(scene, camera);
    first = false;
  }

  if (phone)
    lighten(scene, [...NAMES.flatMap((n) => sites[n].lit), ...city.flatMap((c) => c.lit), ...home.lit]);

  // Build the shaders in the background first: drawing straight away would freeze the page for seconds.
  plot.visible = home.body.visible = true;
  for (const { body } of city) body.visible = true;
  sun.shadow.camera.updateProjectionMatrix();
  if (composer) renderer.setRenderTarget(composer.renderTarget1);
  await renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await breathe();
  // Draw every scene once behind the loading screen, so nothing stutters on its first scroll into view.
  for (const [scroll, light] of [
    [1, 0],
    [2, 0],
    [3, 0],
    [4, 0],
    [5, 1],
    [0, 0],
  ]) {
    world.scroll = scroll;
    world.dawn = light;
    first = true;
    renderer.shadowMap.needsUpdate = true;
    frame(0, 0);
    await breathe();
  }
  let last = performance.now();
  let clock = 0;
  let hidden = false;
  let shaded = 0;
  let slow = 0;
  let quick = 0;
  let drawn = 0;
  renderer.setAnimationLoop(() => {
    const at = performance.now();
    // The lowest detail also draws at most 30 times a second.
    if (phone && detail === DETAIL.length - 1 && at - last < 30) return;
    const gap = at - last;
    const dt = Math.min(0.05, gap / 1000);
    last = at;
    if (!world.visible || document.hidden) {
      hidden = true;
      return;
    }
    if (phone) {
      if (hidden || at - shaded > 120) {
        renderer.shadowMap.needsUpdate = true;
        shaded = at;
      }
      // Judge the last 40 pictures; one long pause says nothing.
      if (!hidden && gap < 400) {
        drawn++;
        if (gap > 24) slow++;
        else quick++;
      }
      if (drawn >= 40) {
        if (slow > quick && detail < DETAIL.length - 1) {
          detail++;
          resize();
        }
        drawn = slow = quick = 0;
      }
    }
    if (hidden) first = true; // nobody saw the camera while the page covered it
    hidden = false;
    clock += dt;
    frame(dt, clock);
  });
  return world;
}
