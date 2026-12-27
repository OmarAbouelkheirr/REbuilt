import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mergedGltf } from '../../game/scene/mergedModel';
import { ASSETS, characterUrl, clonePart, cloneScene, useModel } from '../../game/scene/models';
import { getPaletteHex } from '../../style/tokens';
import { generateWorldPlacements, sampleHighwayDistance, sampleWorldSlope } from '../../world/mapTerrain';
import { CINE } from './cine';
import { ground, stage } from './director';
import {
  Buildings,
  CROWD,
  instanced,
  nightOf,
  piecesOf,
  rand,
  spread,
  SURFACE,
  walkFrames,
  type Kind,
  type Lot,
} from './Metropolis';

/**
 * The grown city for the trailer: one connected grid of paved streets with kerbs, lanes and crossings.
 * Every block has its own loop of traffic in the lane beside it. Loops only turn right and never cross,
 * so no two vehicles can meet.
 */
const XS = [-142, -110, -78, -46, -14, 18, 50, 82, 114, 146];
const ZS = [-70.5, -42, -13.5, 15, 43.5, 72, 100.5];
const ROAD = 3.1;
const WALK = 4.9;
/** The first camp keeps its own ground. */
const CORE = { x0: -41, x1: 45, z0: -64, z1: 38 };
const inCore = (x0: number, z0: number, x1: number, z1: number) =>
  x1 > CORE.x0 && x0 < CORE.x1 && z1 > CORE.z0 && z0 < CORE.z1;

interface Block {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  at: number;
}
interface Seg {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

const HOMES: Kind[] = ['shelter', 'shelter', 'farm', 'shelter', 'solar', 'shelter'];
const WORK: Kind[] = ['warehouse', 'workshop', 'water', 'garage', 'substation', 'farm'];

const level = (x: number, z: number) => sampleWorldSlope(x, z) < 0.24 && sampleHighwayDistance(x, z) > 10;

/** A town clears its building land: trees and loose rocks inside the grid go before the valley is drawn. */
function clearLand(): void {
  const props = generateWorldPlacements();
  const keep = props.filter((p) => {
    if (p.kit === 'geoLandmarks') return true;
    for (let i = 0; i + 1 < XS.length; i++)
      for (let j = 0; j + 1 < ZS.length; j++) {
        if (inCore(XS[i], ZS[j], XS[i + 1], ZS[j + 1])) continue;
        if (p.x < XS[i] - 6 || p.x > XS[i + 1] + 6 || p.z < ZS[j] - 6 || p.z > ZS[j + 1] + 6) continue;
        const cx = (XS[i] + XS[i + 1]) / 2;
        const cz = (ZS[j] + ZS[j + 1]) / 2;
        if ([XS[i], cx, XS[i + 1]].every((x) => [ZS[j], cz, ZS[j + 1]].every((z) => level(x, z))))
          return false;
      }
    return true;
  });
  props.splice(0, props.length, ...keep);
}
if (CINE) clearLand();

function plan() {
  const props = generateWorldPlacements();
  const big = props.filter((p) => p.kit === 'geoLandmarks' || p.kit === 'rocks' || p.kit === 'natureRocks');
  const trees = props.filter((p) => p.kit === 'natureTrees');
  const nodes = stage.world?.nodes ?? [];
  const near = (list: Array<{ x: number; z: number }>, x: number, z: number, r: number) =>
    list.some((p) => Math.hypot(p.x - x, p.z - z) < r);
  const roadOk = (s: Seg) => {
    for (let i = 0; i <= 16; i++) {
      const x = s.ax + ((s.bx - s.ax) * i) / 16;
      const z = s.az + ((s.bz - s.az) * i) / 16;
      if (!level(x, z)) return false;
      if (near(big, x, z, 5.4) || near(trees, x, z, 4) || near(nodes, x, z, 3.4)) return false;
    }
    return true;
  };
  const blocks: Block[] = [];
  const segs = new Map<string, Seg>();
  const lots: Lot[] = [];
  let n = 1;
  for (let i = 0; i + 1 < XS.length; i++)
    for (let j = 0; j + 1 < ZS.length; j++) {
      const [x0, x1, z0, z1] = [XS[i], XS[i + 1], ZS[j], ZS[j + 1]];
      if (inCore(x0, z0, x1, z1)) continue;
      const edges: Seg[] = [
        { ax: x0, az: z0, bx: x1, bz: z0 },
        { ax: x0, az: z1, bx: x1, bz: z1 },
        { ax: x0, az: z0, bx: x0, bz: z1 },
        { ax: x1, az: z0, bx: x1, bz: z1 },
      ];
      if (!edges.every(roadOk)) continue;
      const at = spread((x0 + x1) / 2, (z0 + z1) / 2);
      const homes = rand(i * 7 + j * 3.1) > 0.4;
      const mine: Lot[] = [];
      for (const [ox, oz] of [
        [9.8, 9.6],
        [22.2, 9.6],
        [9.8, 18.9],
        [22.2, 18.9],
      ]) {
        n += 1;
        const x = x0 + ox;
        const z = z0 + oz;
        if (sampleWorldSlope(x, z) > 0.2 || near(big, x, z, 6) || near(trees, x, z, 4.6)) continue;
        const pick = homes ? HOMES : WORK;
        mine.push({
          type: rand(n * 7.7) > 0.95 ? 'comms' : pick[Math.floor(rand(n * 1.3) * pick.length)],
          x,
          z,
          yaw: oz < 12 ? Math.PI : 0,
          at: at + rand(n * 5) * 0.06,
        });
      }
      if (mine.length < 2) continue;
      lots.push(...mine);
      blocks.push({ x0, z0, x1, z1, at });
      for (const e of edges) segs.set(`${e.ax},${e.az},${e.bx},${e.bz}`, e);
    }
  return { blocks, segs: [...segs.values()], lots };
}

const place = new THREE.Matrix4();
const still = new THREE.Matrix4();
const spot = new THREE.Vector3();
const size = new THREE.Vector3();
const turn = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
/** 0..1: how built this place is. */
const built = (at: number) => THREE.MathUtils.smoothstep(stage.metro, at * 0.82 + 0.04, at * 0.82 + 0.16);

/** One surface for all streets. Distances to the street lines are baked once; the shader draws the rest. */
function Streets({ segs }: { segs: Seg[] }) {
  const [map, normalMap] = useTexture([
    '/textures/phase-1/ground-materials/asphalt-old-city-albedo.png',
    '/textures/phase-1/ground-materials/asphalt-old-city-normal.png',
  ]);
  const kit = useMemo(() => {
    const x0 = Math.min(...segs.map((s) => s.ax)) - 8;
    const z0 = Math.min(...segs.map((s) => s.az)) - 8;
    const x1 = Math.max(...segs.map((s) => s.bx)) + 8;
    const z1 = Math.max(...segs.map((s) => s.bz)) + 8;
    const res = 4;
    const w = Math.round((x1 - x0) * res);
    const h = Math.round((z1 - z0) * res);
    const data = new Uint16Array(w * h * 4);
    const half = THREE.DataUtils.toHalfFloat;
    const dist = (s: Seg, x: number, z: number) => {
      const dx = s.bx - s.ax;
      const dz = s.bz - s.az;
      const t = THREE.MathUtils.clamp(((x - s.ax) * dx + (z - s.az) * dz) / (dx * dx + dz * dz), 0, 1);
      return Math.hypot(x - s.ax - dx * t, z - s.az - dz * t);
    };
    const flat = segs.filter((s) => s.az === s.bz);
    const tall = segs.filter((s) => s.ax === s.bx);
    const least = (list: Seg[], x: number, z: number) => {
      let d = 20;
      for (const s of list) d = Math.min(d, dist(s, x, z));
      return d;
    };
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const x = x0 + (i + 0.5) / res;
        const z = z0 + (j + 0.5) / res;
        const k = (j * w + i) * 4;
        data[k] = half(least(flat, x, z));
        data[k + 1] = half(least(tall, x, z));
        data[k + 3] = half(1);
      }
    const lines = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
    lines.minFilter = lines.magFilter = THREE.LinearFilter;
    lines.needsUpdate = true;

    // Only the ground near a street gets geometry.
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const ids = new Map<string, number>();
    const vert = (x: number, z: number) => {
      const key = `${x},${z}`;
      let id = ids.get(key);
      if (id === undefined) {
        id = pos.length / 3;
        ids.set(key, id);
        pos.push(x, ground(x, z) + 0.17, z);
        uv.push(x / 9, z / 9);
      }
      return id;
    };
    for (let x = x0; x < x1; x++)
      for (let z = z0; z < z1; z++) {
        if (least(segs, x + 0.5, z + 0.5) > 8) continue;
        const [a, b, c, d] = [vert(x, z), vert(x, z + 1), vert(x + 1, z + 1), vert(x + 1, z)];
        index.push(a, b, c, a, c, d);
      }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    geo.computeVertexNormals();

    for (const t of [map, normalMap]) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = 16;
      t.needsUpdate = true;
    }
    map.colorSpace = THREE.SRGBColorSpace;
    const uniforms = {
      uLines: { value: lines },
      uBox: { value: new THREE.Vector4(x0, z0, x1 - x0, z1 - z0) },
      uGrow: { value: 0 },
      uAsphalt: { value: new THREE.Color(getPaletteHex('ground-asphalt')) },
      uKerb: { value: new THREE.Color(getPaletteHex('concrete-light')) },
      uSlab: { value: new THREE.Color(getPaletteHex('concrete-mid')) },
      uDirt: { value: new THREE.Color(getPaletteHex('ground-dirt')) },
      uPaint: { value: new THREE.Color(getPaletteHex('concrete-light')) },
      uLane: { value: new THREE.Color(getPaletteHex('safety-amber')) },
    };
    const mat = new THREE.MeshStandardMaterial({
      map,
      normalMap,
      normalScale: new THREE.Vector2(0.5, 0.5),
      roughness: 0.86,
      transparent: true,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = `varying vec2 vXZ;\n${sh.vertexShader}`.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvXZ = position.xz;',
      );
      sh.fragmentShader = `
uniform sampler2D uLines; uniform vec4 uBox; uniform float uGrow;
uniform vec3 uAsphalt, uKerb, uSlab, uDirt, uPaint, uLane;
varying vec2 vXZ;
float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n21(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
/** 1 inside [a, b], with edges as soft as a pixel. */
float band(float v, float a, float b) { float w = max(fwidth(v), 0.004); return smoothstep(a - w, a + w, v) * (1.0 - smoothstep(b - w, b + w, v)); }
${sh.fragmentShader}`.replace(
        '#include <map_fragment>',
        `
#include <map_fragment>
{
  vec2 d2 = texture2D(uLines, (vXZ - uBox.xy) / uBox.zw).rg;
  // Street corners are rounded, as a kerb is.
  float k = 3.2, hh = clamp(0.5 + 0.5 * (d2.y - d2.x) / k, 0.0, 1.0);
  float d = mix(d2.y, d2.x, hh) - k * hh * (1.0 - hh);
  float wear = n21(vXZ * 0.35), fine = n21(vXZ * 3.1);
  float away = distance(vXZ, vec2(20.0, 8.0)) / 145.0;
  float grown = smoothstep(0.0, 0.03, uGrow - min(0.9, away) - (wear - 0.5) * 0.05);
  if (grown < 0.01 || d > ${(WALK + 1.4).toFixed(1)}) discard;

  float grain = dot(diffuseColor.rgb, vec3(0.333));
  vec3 road = uAsphalt * (0.74 + grain * 0.8) * (0.86 + wear * 0.22);
  // Tyres polish two tracks in each lane; oil darkens the middle of it.
  float lane = abs(d - 1.6);
  road *= 1.0 - 0.13 * exp(-pow((lane - 0.75) / 0.28, 2.0));
  bool across = d2.x < d2.y;
  float mine = across ? d2.x : d2.y, other = across ? d2.y : d2.x;
  float runs = across ? vXZ.x : vXZ.y, side = across ? vXZ.y : vXZ.x;
  float worn = 0.62 + 0.38 * smoothstep(0.25, 0.6, fine * 0.6 + wear * 0.5);
  float open = step(6.6, other);
  float dash = band(mod(runs, 5.0), 0.6, 3.2) * (1.0 - smoothstep(0.07, 0.11, mine)) * open;
  road = mix(road, uLane * 0.95, dash * worn);
  road = mix(road, uPaint * 0.86, band(mine, 2.66, 2.78) * open * worn * 0.8);
  float zebra = band(other, 4.3, 6.3) * band(mod(side, 0.95), 0.2, 0.68) * (1.0 - step(2.7, mine));
  road = mix(road, uPaint * 0.9, zebra * worn);

  // Pavement: slabs with joints, a pale kerb stone and its shadow line in the gutter.
  vec2 cell = vXZ / 1.25;
  vec2 g = abs(fract(cell) - 0.5);
  float joint = smoothstep(0.455, 0.49, max(g.x, g.y));
  vec3 walk = uSlab * (0.82 + 0.16 * h21(floor(cell)) + 0.08 * fine) * (1.0 - 0.32 * joint);
  float edge = ${ROAD.toFixed(2)};
  vec3 c = mix(road, walk, smoothstep(edge + 0.34, edge + 0.38, d));
  c = mix(c, uKerb * (0.94 + 0.06 * fine), band(d, edge, edge + 0.36));
  c *= 1.0 - 0.45 * band(d, edge - 0.22, edge) - 0.25 * band(d, edge + 0.36, edge + 0.44);
  // Sand gathers beside the pavement and in the gutter.
  float dust = smoothstep(${(WALK - 0.9).toFixed(2)}, ${(WALK + 0.25).toFixed(2)}, d + (wear - 0.5) * 1.3);
  c = mix(c, uDirt * (0.8 + 0.25 * fine), dust * 0.95);
  c = mix(c, uDirt * 0.75, 0.22 * smoothstep(edge - 0.9, edge, d) * (1.0 - step(edge, d)) * wear);
  diffuseColor.rgb = c;
  diffuseColor.a = grown * (1.0 - smoothstep(${WALK.toFixed(2)}, ${(WALK + 1.3).toFixed(2)}, d + (fine - 0.5) * 0.7));
}`,
      );
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.renderOrder = 1;
    mesh.raycast = () => undefined;
    return { mesh, uniforms };
  }, [segs, map, normalMap]);
  useFrame(() => {
    kit.uniforms.uGrow.value = stage.metro * 1.05;
  });
  return <primitive object={kit.mesh} />;
}

/** A point on the rounded loop `inset` metres inside a block's street lines, going clockwise. */
function loop(b: Block, inset: number, dist: number): { x: number; z: number; yaw: number } {
  const r = 3.4;
  const x0 = b.x0 + inset;
  const x1 = b.x1 - inset;
  const z0 = b.z0 + inset;
  const z1 = b.z1 - inset;
  const w = x1 - x0 - r * 2;
  const h = z1 - z0 - r * 2;
  const arc = (Math.PI / 2) * r;
  const total = 2 * (w + h) + 4 * arc;
  let d = ((dist % total) + total) % total;
  // Each side: a straight, then a quarter turn to the right.
  const sides: Array<[number, number, number, number, number]> = [
    [x0 + r, z0, 1, 0, w],
    [x1, z0 + r, 0, 1, h],
    [x1 - r, z1, -1, 0, w],
    [x0, z1 - r, 0, -1, h],
  ];
  for (const [x, z, dx, dz, len] of sides) {
    if (d <= len) return { x: x + dx * d, z: z + dz * d, yaw: Math.atan2(dx, dz) };
    d -= len;
    if (d <= arc) {
      const a = d / r;
      const [ex, ez] = [x + dx * len, z + dz * len];
      const [rx, rz] = [-dz, dx];
      const fx = dx * Math.cos(a) + rx * Math.sin(a);
      const fz = dz * Math.cos(a) + rz * Math.sin(a);
      return {
        x: ex + dx * r * Math.sin(a) + rx * r * (1 - Math.cos(a)),
        z: ez + dz * r * Math.sin(a) + rz * r * (1 - Math.cos(a)),
        yaw: Math.atan2(fx, fz),
      };
    }
    d -= arc;
  }
  return { x: x0 + r, z: z0, yaw: Math.PI / 2 };
}

const onGround = (x: number, z: number) => ground(x, z) + 0.17;

function Traffic({ blocks }: { blocks: Block[] }) {
  const gltf = useModel(ASSETS.props.cart);
  const kit = useMemo(() => {
    // One vehicle per block, a second one half a lap behind on some.
    const cars = blocks.flatMap((b, i) =>
      Array.from({ length: rand(i * 5.3) > 0.62 ? 2 : 1 }, (_, k) => ({
        b,
        from: rand(i * 9.1) * 90 + k * 53,
        speed: 6 + rand(i * 4.7) * 1.2,
      })),
    );
    const src = cloneScene(gltf.scene);
    src.scale.setScalar(0.9);
    const group = new THREE.Group();
    const meshes = piecesOf(mergedGltf(src as THREE.Group, [], SURFACE)).map((p) => {
      const mesh = instanced(p, cars.length);
      group.add(mesh);
      return { mesh, local: p.local };
    });
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 7, 4.4), toneMapped: false });
    const lamps = new THREE.InstancedMesh(
      mergeGeometries([
        new THREE.SphereGeometry(0.11, 8, 6).translate(0.5, 0.78, 1.72),
        new THREE.SphereGeometry(0.11, 8, 6).translate(-0.5, 0.78, 1.72),
      ]),
      lampMat,
      cars.length,
    );
    lamps.frustumCulled = false;
    group.add(lamps);
    return { group, meshes, cars, lamps };
  }, [gltf.scene, blocks]);
  useFrame(({ clock }) => {
    kit.lamps.visible = nightOf(stage.hour) > 0.25;
    kit.cars.forEach((c, i) => {
      const at = loop(c.b, 1.62, c.from + clock.elapsedTime * c.speed);
      const on = Math.max(0.0001, built(c.b.at + 0.06));
      place.compose(
        spot.set(at.x, onGround(at.x, at.z), at.z),
        turn.setFromAxisAngle(UP, at.yaw),
        size.setScalar(on),
      );
      kit.lamps.setMatrixAt(i, place);
      for (const m of kit.meshes) m.mesh.setMatrixAt(i, still.multiplyMatrices(place, m.local));
    });
    kit.lamps.instanceMatrix.needsUpdate = true;
    for (const m of kit.meshes) m.mesh.instanceMatrix.needsUpdate = true;
  });
  return <primitive object={kit.group} />;
}

const PER = 18;
/** People on the pavements, all walking the same way round their block. */
function Walkers({ model, seed, blocks }: { model: string; seed: number; blocks: Block[] }) {
  const gltf = useModel(characterUrl(model));
  const kit = useMemo(() => {
    const skins = walkFrames(gltf.scene, gltf.animations);
    const group = new THREE.Group();
    const meshes = skins.map((s) => {
      const mesh = instanced(
        { geometry: s.frames[0], material: s.material, local: new THREE.Matrix4(), cast: true },
        PER,
      );
      group.add(mesh);
      return { mesh, frames: s.frames };
    });
    const people = Array.from({ length: PER }, (_, i) => {
      const n = seed * 100 + i;
      return {
        b: blocks[(i * 5 + seed * 3) % blocks.length],
        from: seed * 19 + i * 37 + rand(n) * 8,
        lane: 3.8 + rand(n * 6.1) * 0.7,
      };
    });
    return { group, meshes, people };
  }, [gltf, seed, blocks]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    kit.people.forEach((p, i) => {
      const at = loop(p.b, p.lane, p.from + t * 1.45);
      const on = Math.max(0.0001, built(p.b.at + 0.08));
      place.compose(
        spot.set(at.x, onGround(at.x, at.z), at.z),
        turn.setFromAxisAngle(UP, at.yaw),
        size.setScalar(on),
      );
      for (const m of kit.meshes) m.mesh.setMatrixAt(i, place);
    });
    for (const m of kit.meshes) {
      m.mesh.geometry = m.frames[Math.floor((t * 0.95 + seed * 0.13) * m.frames.length) % m.frames.length];
      m.mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return <primitive object={kit.group} />;
}

/** Street lamps at the kerb and trees behind the pavement. */
function Furniture({ blocks, lots }: { blocks: Block[]; lots: Lot[] }) {
  const trees = useModel(ASSETS.environment.natureTrees);
  const kit = useMemo(() => {
    const group = new THREE.Group();
    const posts = blocks.flatMap((b) => {
      const mid = (b.x0 + b.x1) / 2;
      return [
        { x: b.x0 + 9, z: b.z0 + 3.9, yaw: Math.PI, at: b.at },
        { x: b.x1 - 9, z: b.z0 + 3.9, yaw: Math.PI, at: b.at },
        { x: mid, z: b.z1 - 3.9, yaw: 0, at: b.at },
        { x: b.x0 + 3.9, z: (b.z0 + b.z1) / 2, yaw: -Math.PI / 2, at: b.at },
        { x: b.x1 - 3.9, z: (b.z0 + b.z1) / 2, yaw: Math.PI / 2, at: b.at },
      ];
    });
    const post = new THREE.InstancedMesh(
      mergeGeometries([
        new THREE.CylinderGeometry(0.2, 0.28, 0.5, 8).translate(0, 0.25, 0),
        new THREE.CylinderGeometry(0.08, 0.11, 5.4, 8).translate(0, 2.7, 0),
        new THREE.BoxGeometry(0.12, 0.12, 1.7).translate(0, 5.35, 0.75),
        new THREE.BoxGeometry(0.42, 0.16, 0.8).translate(0, 5.36, 1.55),
      ]),
      new THREE.MeshStandardMaterial({ color: getPaletteHex('steel-dark'), roughness: 0.6, metalness: 0.3 }),
      posts.length,
    );
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
    const bulb = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.32, 0.06, 0.66).translate(0, 5.26, 1.55),
      bulbMat,
      posts.length,
    );
    post.castShadow = true;
    group.add(post, bulb);

    const parts = ['CommonTree_1', 'CommonTree_3', 'CommonTree_5'];
    const spots = blocks.flatMap((b, i) =>
      [
        [b.x0 + 16, b.z0 + 6.3],
        [b.x0 + 16, b.z1 - 6.3],
        [b.x0 + 16, (b.z0 + b.z1) / 2],
        [b.x1 - 6, (b.z0 + b.z1) / 2 + 0.2],
      ]
        .filter(
          ([x, z], k) =>
            rand(i * 11 + k * 3.7) > 0.25 && !lots.some((l) => Math.hypot(l.x - x, l.z - z) < 4.6),
        )
        .map(([x, z], k) => ({
          x,
          z,
          part: Math.floor(rand(i * 13 + k) * 3),
          yaw: rand(i + k * 9) * 6.28,
          s: 0.62 + rand(i * 3 + k * 5) * 0.3,
          at: b.at,
        })),
    );
    const woods = parts.map((name, k) => {
      const mine = spots.filter((s) => s.part === k);
      const meshes = piecesOf(clonePart(trees.scene, name)).map((p) => {
        const mesh = instanced({ ...p, cast: true }, Math.max(1, mine.length));
        mesh.count = mine.length;
        group.add(mesh);
        return { mesh, local: p.local };
      });
      return { mine, meshes };
    });
    group.traverse((o) => {
      o.frustumCulled = false;
    });
    return { group, posts, post, bulb, bulbMat, woods };
  }, [blocks, lots, trees.scene]);
  const shown = useRef(-1);
  useFrame(() => {
    const n = nightOf(stage.hour);
    kit.bulbMat.color.setRGB(0.6 + 8 * n, 0.55 + 5.6 * n, 0.5 + 2.9 * n);
    if (shown.current === stage.metro) return;
    shown.current = stage.metro;
    kit.posts.forEach((p, i) => {
      const s = Math.max(0.0001, built(p.at + 0.03));
      place.compose(
        spot.set(p.x, onGround(p.x, p.z), p.z),
        turn.setFromAxisAngle(UP, p.yaw),
        size.setScalar(s),
      );
      kit.post.setMatrixAt(i, place);
      kit.bulb.setMatrixAt(i, place);
    });
    kit.post.instanceMatrix.needsUpdate = kit.bulb.instanceMatrix.needsUpdate = true;
    for (const w of kit.woods) {
      w.mine.forEach((t, i) => {
        place.compose(
          spot.set(t.x, ground(t.x, t.z), t.z),
          turn.setFromAxisAngle(UP, t.yaw),
          size.setScalar(Math.max(0.0001, t.s * built(t.at + 0.04))),
        );
        for (const m of w.meshes) m.mesh.setMatrixAt(i, still.multiplyMatrices(place, m.local));
      });
      for (const m of w.meshes) m.mesh.instanceMatrix.needsUpdate = true;
    }
  });
  return <primitive object={kit.group} />;
}

export function CineCity() {
  const root = useRef<THREE.Group>(null);
  const { blocks, segs, lots } = useMemo(() => plan(), []);
  useFrame(() => {
    if (root.current) root.current.visible = stage.metro > 0.001;
  });
  if (!blocks.length) return null;
  return (
    <group ref={root} visible={false} userData={{ blocks: blocks.length, lots: lots.length }}>
      <Streets segs={segs} />
      <Buildings lots={lots} glow={0.3} />
      <Traffic blocks={blocks} />
      <Furniture blocks={blocks} lots={lots} />
      {CROWD.map((m, i) => (
        <Walkers key={m} model={m} seed={i + 1} blocks={blocks} />
      ))}
    </group>
  );
}
