import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildFloodlightScene } from '../../game/scene/meshes/floodlightMesh';
import { buildGarageScene } from '../../game/scene/meshes/garageMesh';
import { buildHydroFarmScene } from '../../game/scene/meshes/hydroFarmMesh';
import { mergedGltf, mergedTemplate, MERGED_OUTLINE } from '../../game/scene/mergedModel';
import { ASSETS, buildingUrl, characterUrl, cloneScene, useModel } from '../../game/scene/models';
import { BUILDING_DEFS, type BuildingType } from '../../game/sim/defs';
import { getPaletteHex, STYLE_TOKENS } from '../../style/tokens';
import {
  generateWorldPlacements,
  sampleHighwayDistance,
  sampleTrailDistance,
  sampleWorldSlope,
} from '../../world/mapTerrain';
import { buildingOf, ground, stage } from './director';

/**
 * The same town after months of play: whole districts made of the game's own buildings, with the
 * game's carts on the streets and its people on the pavements. Everything is instanced, so hundreds
 * of buildings cost about as much to draw as a dozen.
 */

export type Kind = Exclude<BuildingType, 'hub' | 'generator'>;

export interface Lot {
  type: Kind;
  x: number;
  z: number;
  yaw: number;
  /** 0..1: when it appears as the city grows outwards. */
  at: number;
}
interface Street {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  at: number;
}

export const rand = (n: number) => {
  const s = Math.sin(n * 91.345 + 47.853) * 43758.5453;
  return s - Math.floor(s);
};

/** Free, level ground around the first camp: [west, north, east, south], with streets between the blocks. */
const DISTRICTS: Array<[number, number, number, number]> = [
  [50, -46, 146, 86],
  [-14, 42, 50, 64],
  [-34, -52, 30, -30],
  [-64, 26, -32, 48],
  [-128, -36, -96, 30],
];
const STEP_X = 32;
const STEP_Z = 22;
const HOMES: Kind[] = ['shelter', 'shelter', 'shelter', 'shelter', 'farm', 'garage'];
const WORK: Kind[] = ['warehouse', 'workshop', 'water', 'solar', 'substation', 'farm', 'shelter', 'shelter'];

export const spread = (x: number, z: number) => Math.min(0.86, Math.hypot(x - 20, z - 8) / 145);

function layout(): { lots: Lot[]; streets: Street[] } {
  const solid = generateWorldPlacements().map((p) => ({ x: p.x, z: p.z }));
  const core = stage.world?.buildings ?? [];
  const nodes = stage.world?.nodes ?? [];
  const lots: Lot[] = [];
  const streets: Street[] = [];
  const free = (x: number, z: number, r: number) =>
    sampleWorldSlope(x, z) < 0.13 &&
    sampleHighwayDistance(x, z) > r + 6 &&
    sampleTrailDistance(x, z) > r + 2 &&
    !solid.some((p) => Math.hypot(p.x - x, p.z - z) < r) &&
    !nodes.some((p) => Math.hypot(p.x - x, p.z - z) < r + 4) &&
    !core.some((b) => Math.hypot(b.x - x, b.z - z) < r + 8) &&
    !lots.some((l) => l.type !== 'lamp' && Math.hypot(l.x - x, l.z - z) < 8.6);
  let n = 1;
  for (const [x0, z0, x1, z1] of DISTRICTS) {
    for (let bx = x0; bx + STEP_X <= x1 + 1; bx += STEP_X)
      for (let bz = z0; bz + STEP_Z <= z1 + 1; bz += STEP_Z) {
        const homes = rand(n * 3.1) > 0.35;
        for (const [ox, oz] of [
          [7.2, 6.4],
          [16, 6.4],
          [24.8, 6.4],
          [7.2, 15.6],
          [16, 15.6],
          [24.8, 15.6],
        ]) {
          n += 1;
          const x = bx + ox;
          const z = bz + oz;
          if (!free(x, z, 4.6)) continue;
          const pick = homes ? HOMES : WORK;
          lots.push({
            type: rand(n * 7.7) > 0.965 ? 'comms' : pick[Math.floor(rand(n) * pick.length)],
            x,
            z,
            yaw: oz < 10 ? Math.PI : 0,
            at: spread(x, z) + rand(n * 5) * 0.06,
          });
        }
        if (free(bx + 1.6, bz + 2.2, 1.2))
          lots.push({ type: 'lamp', x: bx + 1.6, z: bz + 2.2, yaw: 0, at: spread(bx, bz) });
      }
    for (let x = x0; x <= x1 + 1; x += STEP_X)
      streets.push({ ax: x, az: z0, bx: x, bz: z1, at: spread(x, (z0 + z1) / 2) });
    for (let z = z0; z <= z1 + 1; z += STEP_Z)
      streets.push({ ax: x0, az: z, bx: x1, bz: z, at: spread((x0 + x1) / 2, z) });
  }
  return { lots, streets };
}

const still = new THREE.Object3D();
const place = new THREE.Matrix4();
const grown = new THREE.Vector3();
const spot = new THREE.Vector3();
const turn = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/** 0..1 height of something that starts to appear at `at` (springs past full size and settles). */
export function growth(at: number): number {
  const t = THREE.MathUtils.clamp((stage.metro - at * 0.82) / 0.16, 0, 1);
  return t <= 0 || t >= 1 ? t : 1 - Math.cos(t * Math.PI * 2) * Math.exp(-t * 4.2);
}

interface Piece {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  local: THREE.Matrix4;
  cast: boolean;
}

/** Every visible mesh of a model, flattened, without the outline shells. */
export function piecesOf(root: THREE.Object3D): Piece[] {
  root.updateMatrixWorld(true);
  const out: Piece[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.SkinnedMesh) return;
    if (o.name === MERGED_OUTLINE || o.name === '__reboot_outline') return;
    out.push({
      geometry: o.geometry as THREE.BufferGeometry,
      material: o.material as THREE.Material,
      local: o.matrixWorld.clone(),
      cast: o.castShadow,
    });
  });
  return out;
}

export function instanced(p: Piece, count: number): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(p.geometry, p.material, count);
  m.castShadow = p.cast;
  m.receiveShadow = true;
  m.frustumCulled = false;
  m.raycast = () => undefined;
  return m;
}

const LAMP_KEY = {};
const FARM_KEY = {};
const GARAGE_KEY = {};
export const SURFACE = { outlineThickness: 0.09, shadowMinRadius: 0.7 };

export function nightOf(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 18.7 || h <= 5.6) return 1;
  if (h > 16.9) return (h - 16.9) / 1.8;
  if (h < 7.4) return 1 - (h - 5.6) / 1.8;
  return 0;
}

function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 1, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.4, 'rgba(255,255,255,.4)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function Buildings({ lots, glow: glowAmount = 0.95 }: { lots: Lot[]; glow?: number }) {
  const shelter = useModel(buildingUrl('shelter'));
  const warehouse = useModel(buildingUrl('warehouse'));
  const workshop = useModel(buildingUrl('workshop'));
  const water = useModel(buildingUrl('water'));
  const solar = useModel(buildingUrl('solar'));
  const substation = useModel(buildingUrl('substation'));
  const comms = useModel(buildingUrl('comms'));
  const kit = useMemo(() => {
    const model: Record<Kind, THREE.Object3D> = {
      shelter: mergedGltf(shelter.scene, shelter.animations, SURFACE),
      warehouse: mergedGltf(warehouse.scene, warehouse.animations, SURFACE),
      workshop: mergedGltf(workshop.scene, workshop.animations, SURFACE),
      water: mergedGltf(water.scene, water.animations, SURFACE),
      solar: mergedGltf(solar.scene, solar.animations, SURFACE),
      substation: mergedGltf(substation.scene, substation.animations, SURFACE),
      comms: mergedGltf(comms.scene, comms.animations, SURFACE),
      farm: mergedTemplate(FARM_KEY, buildHydroFarmScene, [], SURFACE),
      lamp: mergedTemplate(LAMP_KEY, buildFloodlightScene, [], SURFACE),
      garage: mergedTemplate(GARAGE_KEY, buildGarageScene, [], SURFACE),
    };
    const group = new THREE.Group();
    const sets: Array<{ lots: Lot[]; meshes: Array<{ mesh: THREE.InstancedMesh; local: THREE.Matrix4 }> }> =
      [];
    for (const type of Object.keys(model) as Kind[]) {
      const mine = lots.filter((l) => l.type === type);
      if (!mine.length) continue;
      const meshes = piecesOf(cloneScene(model[type])).map((p) => {
        const mesh = instanced(p, mine.length);
        group.add(mesh);
        return { mesh, local: p.local };
      });
      sets.push({ lots: mine, meshes });
    }
    // Warm light on the ground beside each building once it gets dark.
    const lit = lots.filter((l) => l.type !== 'solar');
    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTexture(),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const glow = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      glowMat,
      lit.length,
    );
    const warm = new THREE.Color(getPaletteHex('safety-amber'));
    const cool = new THREE.Color(getPaletteHex('selection-green'));
    lit.forEach((l, i) => glow.setColorAt(i, l.type === 'farm' ? cool : warm));
    glow.frustumCulled = false;
    glow.raycast = () => undefined;
    // Lit windows, bright enough to bloom into dots from far away.
    const homes = lots.filter((l) => l.type === 'shelter' || l.type === 'workshop');
    const winMat = new THREE.MeshBasicMaterial({ color: warm, transparent: true, toneMapped: false });
    const win = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.62, 0.12), winMat, homes.length * 3);
    win.frustumCulled = false;
    win.raycast = () => undefined;
    group.add(glow, win);
    return { group, sets, glow, glowMat, lit, win, winMat, homes };
  }, [lots, shelter, warehouse, workshop, water, solar, substation, comms]);

  const shown = useRef(-1);
  useFrame(() => {
    const night = nightOf(stage.hour);
    kit.glowMat.opacity = night * glowAmount;
    kit.glow.visible = night > 0.02;
    kit.winMat.opacity = night;
    kit.win.visible = night > 0.05;
    if (shown.current === stage.metro) return;
    shown.current = stage.metro;
    for (const s of kit.sets) {
      s.lots.forEach((l, i) => {
        const g = Math.max(0.0001, growth(l.at));
        place.compose(
          spot.set(l.x, ground(l.x, l.z) + 0.02, l.z),
          turn.setFromAxisAngle(UP, l.yaw),
          grown.set(Math.min(1, g * 1.4), g, Math.min(1, g * 1.4)),
        );
        for (const m of s.meshes) {
          still.matrix.multiplyMatrices(place, m.local);
          m.mesh.setMatrixAt(i, still.matrix);
        }
      });
      for (const m of s.meshes) m.mesh.instanceMatrix.needsUpdate = true;
    }
    kit.lit.forEach((l, i) => {
      const s = growth(l.at) > 0.5 ? (l.type === 'lamp' ? 26 : 16) : 0.0001;
      place.compose(spot.set(l.x, ground(l.x, l.z) + 0.3, l.z), turn.identity(), grown.set(s, 1, s));
      kit.glow.setMatrixAt(i, place);
    });
    kit.glow.instanceMatrix.needsUpdate = true;
    kit.homes.forEach((l, i) => {
      const def = BUILDING_DEFS[l.type];
      const on = growth(l.at) > 0.5 ? 1 : 0.0001;
      for (let k = 0; k < 3; k++) {
        const side = (k - 1) * def.padW * 0.24;
        const front = Math.cos(l.yaw) * (def.padD / 2 - 0.55);
        place.compose(
          spot.set(l.x + side, ground(l.x, l.z) + 1.9, l.z + front),
          turn.identity(),
          grown.set(on, on, on),
        );
        kit.win.setMatrixAt(i * 3 + k, place);
      }
    });
    kit.win.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={kit.group} />;
}

/** Dirt streets that follow the ground and run out from the old camp as the city grows. */
function Streets({ streets }: { streets: Street[] }) {
  const mesh = useMemo(() => {
    const parts = streets.map((s) => {
      const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
      const cuts = Math.ceil(len / 3);
      const g = new THREE.PlaneGeometry(1, 1, 3, cuts).rotateX(-Math.PI / 2);
      const p = g.attributes.position as THREE.BufferAttribute;
      const start = new Float32Array(p.count);
      const alongX = s.az === s.bz;
      for (let i = 0; i < p.count; i++) {
        const side = p.getX(i) * 4.6;
        const u = p.getZ(i) + 0.5;
        const x = alongX ? s.ax + (s.bx - s.ax) * u : s.ax + side;
        const z = alongX ? s.az - side : s.az + (s.bz - s.az) * u;
        p.setXYZ(i, x, ground(x, z) + 0.14, z);
        start[i] = Math.min(0.9, Math.hypot(x - 20, z - 8) / 145);
      }
      g.setAttribute('aStart', new THREE.BufferAttribute(start, 1));
      g.computeVertexNormals();
      return g;
    });
    const mat = new THREE.MeshStandardMaterial({
      color: getPaletteHex('ground-dirt'),
      roughness: 1,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const grow = { value: 0 };
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uGrow = grow;
      sh.vertexShader = `attribute float aStart; varying float vStart;\n${sh.vertexShader}`.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvStart = aStart;',
      );
      sh.fragmentShader = `uniform float uGrow; varying float vStart;\n${sh.fragmentShader}`.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\nif (vStart > uGrow) discard;',
      );
    };
    const m = new THREE.Mesh(mergeGeometries(parts), mat);
    m.receiveShadow = true;
    m.raycast = () => undefined;
    return { m, grow };
  }, [streets]);
  useFrame(() => {
    mesh.grow.value = stage.metro * 1.02;
  });
  return <primitive object={mesh.m} />;
}

/** Goes up and down a street; `lane` keeps traffic on its own side. */
function along(s: Street, dist: number, lane: number): { x: number; z: number; yaw: number } {
  const len = Math.hypot(s.bx - s.ax, s.bz - s.az);
  const d = ((dist % (len * 2)) + len * 2) % (len * 2);
  const back = d > len;
  const u = (back ? len * 2 - d : d) / len;
  const dx = ((s.bx - s.ax) / len) * (back ? -1 : 1);
  const dz = ((s.bz - s.az) / len) * (back ? -1 : 1);
  return {
    x: s.ax + (s.bx - s.ax) * u - dz * lane,
    z: s.az + (s.bz - s.az) * u + dx * lane,
    yaw: Math.atan2(dx, dz),
  };
}

const CARTS = 60;
function Traffic({ streets }: { streets: Street[] }) {
  const gltf = useModel(ASSETS.props.cart);
  const kit = useMemo(() => {
    const src = cloneScene(gltf.scene);
    src.scale.setScalar(0.9);
    const group = new THREE.Group();
    const meshes = piecesOf(mergedGltf(src as THREE.Group, [], SURFACE)).map((p) => {
      const mesh = instanced(p, CARTS);
      group.add(mesh);
      return { mesh, local: p.local };
    });
    const beamMat = new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: STYLE_TOKENS.lighting.key.color,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(4.4, 8).rotateX(-Math.PI / 2).translate(0, 0.35, 5),
      beamMat,
      CARTS,
    );
    beam.frustumCulled = false;
    beam.raycast = () => undefined;
    group.add(beam);
    const plan = Array.from({ length: CARTS }, (_, i) => ({
      street: streets[Math.floor(rand(i * 3.3) * streets.length)],
      from: rand(i * 9.1) * 200,
      speed: 4.2 + rand(i * 4.7) * 2.4,
    }));
    return { group, meshes, beam, beamMat, plan };
  }, [gltf.scene, streets]);
  useFrame(({ clock }) => {
    kit.group.visible = stage.metro > 0.3;
    if (!kit.group.visible) return;
    kit.beamMat.opacity = nightOf(stage.hour) * 0.75;
    kit.plan.forEach((p, i) => {
      const at = along(p.street, p.from + clock.elapsedTime * p.speed, 1.15);
      const on = stage.metro > p.street.at + 0.12 ? 1 : 0.0001;
      place.compose(
        spot.set(at.x, ground(at.x, at.z) + 0.16, at.z),
        turn.setFromAxisAngle(UP, at.yaw),
        grown.set(on, on, on),
      );
      kit.beam.setMatrixAt(i, place);
      for (const m of kit.meshes) {
        still.matrix.multiplyMatrices(place, m.local);
        m.mesh.setMatrixAt(i, still.matrix);
      }
    });
    kit.beam.instanceMatrix.needsUpdate = true;
    for (const m of kit.meshes) m.mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={kit.group} />;
}

const FRAMES = 10;
const PER_GROUP = 34;

/** One character's walk cycle as ready-posed meshes, so a crowd needs no skeletons. */
export function walkFrames(
  scene: THREE.Object3D,
  clips: THREE.AnimationClip[],
): Array<{ frames: THREE.BufferGeometry[]; material: THREE.Material }> {
  const root = cloneScene(scene);
  const clip = clips.find((c) => c.name === 'Walk_Loop') ?? clips[0];
  const mixer = new THREE.AnimationMixer(root);
  if (clip) mixer.clipAction(clip).play();
  const skins: THREE.SkinnedMesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) skins.push(o);
  });
  const out = skins.map((s) => ({
    frames: [] as THREE.BufferGeometry[],
    material: s.material as THREE.Material,
  }));
  const v = new THREE.Vector3();
  for (let f = 0; f < FRAMES; f++) {
    if (clip) mixer.setTime((clip.duration * f) / FRAMES);
    root.updateMatrixWorld(true);
    skins.forEach((s, k) => {
      const src = s.geometry as THREE.BufferGeometry;
      const pos = src.attributes.position;
      const arr = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        s.getVertexPosition(i, v)
          .applyMatrix4(s.matrixWorld)
          .toArray(arr, i * 3);
      }
      const g = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(src.attributes))
        if (!/^(position|normal|tangent|skin)/.test(name)) g.setAttribute(name, a);
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      if (src.index) g.setIndex(src.index);
      g.computeVertexNormals();
      out[k].frames.push(g);
    });
  }
  mixer.stopAllAction();
  return out;
}

export const CROWD = [
  'p3-survivor-male',
  'p3-survivor-female',
  'p3-worker-builder',
  'p3-medic-female',
  'p3-operator-female',
] as const;

/** About 340 people walking along the streets, half of each kind out of step with the other half. */
function Crowd({ model, seed, streets }: { model: string; seed: number; streets: Street[] }) {
  const gltf = useModel(characterUrl(model));
  const kit = useMemo(() => {
    const skins = walkFrames(gltf.scene, gltf.animations);
    const group = new THREE.Group();
    const halves = [0, 1].map((h) => ({
      meshes: skins.map((s) => {
        const mesh = instanced(
          { geometry: s.frames[0], material: s.material, local: new THREE.Matrix4(), cast: true },
          PER_GROUP,
        );
        group.add(mesh);
        return { mesh, frames: s.frames };
      }),
      plan: Array.from({ length: PER_GROUP }, (_, i) => {
        const n = seed * 200 + h * 100 + i;
        return {
          street: streets[Math.floor(rand(n * 1.7) * streets.length)],
          from: rand(n * 2.9) * 220,
          lane: 3 + rand(n * 6.1) * 1.1,
        };
      }),
    }));
    return { group, halves };
  }, [gltf, seed, streets]);
  useFrame(({ clock }) => {
    kit.group.visible = stage.metro > 0.3;
    if (!kit.group.visible) return;
    const t = clock.elapsedTime;
    kit.halves.forEach((h, k) => {
      const f = Math.floor((t * 0.95 + k * 0.5 + seed * 0.13) * FRAMES) % FRAMES;
      h.plan.forEach((p, i) => {
        const at = along(p.street, p.from + t * 1.45, p.lane);
        const on = stage.metro > p.street.at + 0.14 ? 1 : 0.0001;
        place.compose(
          spot.set(at.x, ground(at.x, at.z) + 0.04, at.z),
          turn.setFromAxisAngle(UP, at.yaw),
          grown.set(on, on, on),
        );
        for (const m of h.meshes) m.mesh.setMatrixAt(i, place);
      });
      for (const m of h.meshes) {
        m.mesh.geometry = m.frames[f];
        m.mesh.instanceMatrix.needsUpdate = true;
      }
    });
  });
  return <primitive object={kit.group} />;
}

export function Metropolis() {
  const root = useRef<THREE.Group>(null);
  const { lots, streets } = useMemo(() => {
    // The camp must exist first: districts keep clear of it.
    void buildingOf('hub');
    return layout();
  }, []);
  useFrame(() => {
    if (root.current) root.current.visible = stage.metro > 0.001;
  });
  return (
    <group ref={root} visible={false}>
      <Streets streets={streets} />
      <Buildings lots={lots} />
      <Traffic streets={streets} />
      {CROWD.map((m, i) => (
        <Crowd key={m} model={m} seed={i + 1} streets={streets} />
      ))}
    </group>
  );
}
