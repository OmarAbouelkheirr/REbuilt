import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getPaletteHex } from '../../../style/tokens';
import type { ResourceKind } from '../../../script';
import {
  AVENUE_TILES,
  CITY_BUILDINGS,
  CROSS_TILES,
  CROSS_XS,
  DISTRICT_COUNT,
  PARKED_CARS,
  POWER_STATION,
  STREET_LAMPS,
  STREET_TREES,
  WATER_PUMP,
  carPoses,
  districtOf,
  farCityBlocks,
  pumpYardBlocks,
  haulerPose,
  pedestrianPoses,
  toWorld,
} from '../../cinematic/city';
import { CITY_ORIGIN } from '../../cinematic/ground';
import { OPENING_FILM } from '../../cinematic/opening';
import { filmElapsed, filmRuntime } from '../../cinematic/runtime';
import { sampleCutscene } from '../../cinematic/sample';
import type { CharacterClip } from '../../sim/types';
import { useGame } from '../../store';
import { CharacterAgent } from '../entities/Characters';
import { FarCity, Hills } from './CityBackdrop';
import { LAMP_HEAD, LAMP_POLE, LAMP_REACH, POOL_TEXTURE, WINDOW_WARM, makeDistrictLights } from './cityLooks';
import { ASSETS, boundsOf, clonePart, cloneScene, useModel } from '../models';
import { PooledLight, type LightHandle } from '../effects/lightPool';

/** Window materials that show a lit room; each district gets its own copy so it can go dark alone. */
const LIT_WINDOWS = new Set(['MI_FakeInterior_1', 'MI_FakeInterior_2', 'MI_FakeInterior_3']);
const DARK_WINDOW = 'MI_FakeInterior_4';
const CAR_SCALE = 1.4;
const TREE_PARTS = ['CommonTree_1', 'CommonTree_2', 'CommonTree_3', 'CommonTree_4', 'CommonTree_5'];

const hex = (t: Parameters<typeof getPaletteHex>[0]) => new THREE.Color(getPaletteHex(t));

/**
 * Generates a rich 2x2 urban-block CanvasTexture (roads, crosswalks, sidewalks, plazas,
 * parking lots, and park courtyards) using REBOOT palette tokens so the city floor never
 * reads as a flat gray slab from aerial angles.
 */
function makeCityFloorTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const asphalt = getPaletteHex('ground-asphalt');
  const concreteDark = getPaletteHex('steel-dark');
  const concreteMid = getPaletteHex('concrete-mid');
  const concreteLight = getPaletteHex('concrete-light');
  const grass = getPaletteHex('ground-grass');
  const dirt = getPaletteHex('ground-dirt');

  // Base asphalt street grid
  ctx.fillStyle = asphalt;
  ctx.fillRect(0, 0, size, size);

  const half = size / 2; // 512px per city block
  const roadW = 56; // road margin around each block
  const walkW = 22; // sidewalk frame

  // Dashed lane markings along roads
  ctx.strokeStyle = concreteLight;
  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 18]);
  for (const offset of [0, half]) {
    ctx.beginPath();
    ctx.moveTo(0, offset);
    ctx.lineTo(size, offset);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(offset, 0);
    ctx.lineTo(offset, size);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Zebra crosswalk bars at each intersection
  ctx.fillStyle = concreteLight;
  ctx.globalAlpha = 0.24;
  for (const ix of [0, half]) {
    for (const iy of [0, half]) {
      for (let s = -18; s <= 18; s += 9) {
        ctx.fillRect(ix + roadW * 0.55, iy + s - 2, 14, 4);
        ctx.fillRect(ix + s - 2, iy + roadW * 0.55, 4, 14);
      }
    }
  }
  ctx.globalAlpha = 1;

  // Draw 4 varied city block interiors (park, parking lot, paved plaza, mixed courtyard)
  const blocks: Array<{ bx: number; by: number; kind: 'park' | 'parking' | 'plaza' | 'courtyard' }> = [
    { bx: 0, by: 0, kind: 'park' },
    { bx: half, by: 0, kind: 'parking' },
    { bx: 0, by: half, kind: 'plaza' },
    { bx: half, by: half, kind: 'courtyard' },
  ];

  for (const b of blocks) {
    const x0 = b.bx + roadW / 2;
    const y0 = b.by + roadW / 2;
    const bw = half - roadW;
    const bh = half - roadW;

    // Raised concrete sidewalk border
    ctx.fillStyle = concreteLight;
    ctx.fillRect(x0, y0, bw, bh);
    ctx.strokeStyle = concreteDark;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 3;
    ctx.strokeRect(x0 + 1.5, y0 + 1.5, bw - 3, bh - 3);
    ctx.globalAlpha = 1;

    const ix = x0 + walkW;
    const iy = y0 + walkW;
    const iw = bw - walkW * 2;
    const ih = bh - walkW * 2;

    if (b.kind === 'park') {
      ctx.fillStyle = grass;
      ctx.fillRect(ix, iy, iw, ih);
      // Diagonal concrete park paths + central paved square
      ctx.strokeStyle = concreteMid;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(ix, iy + ih / 2);
      ctx.lineTo(ix + iw, iy + ih / 2);
      ctx.moveTo(ix + iw / 2, iy);
      ctx.lineTo(ix + iw / 2, iy + ih);
      ctx.stroke();
      ctx.fillStyle = concreteLight;
      ctx.fillRect(ix + iw / 2 - 44, iy + ih / 2 - 44, 88, 88);
    } else if (b.kind === 'parking') {
      ctx.fillStyle = concreteDark;
      ctx.fillRect(ix, iy, iw, ih);
      // Parking stall lines
      ctx.strokeStyle = concreteLight;
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 2.5;
      for (let px = ix + 24; px < ix + iw - 16; px += 28) {
        ctx.beginPath();
        ctx.moveTo(px, iy + 14);
        ctx.lineTo(px, iy + 68);
        ctx.moveTo(px, iy + ih - 68);
        ctx.lineTo(px, iy + ih - 14);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Central green planter divider
      ctx.fillStyle = grass;
      ctx.fillRect(ix + 24, iy + ih / 2 - 14, iw - 48, 28);
    } else if (b.kind === 'plaza') {
      ctx.fillStyle = concreteMid;
      ctx.fillRect(ix, iy, iw, ih);
      // Subtle courtyard tile grid
      ctx.strokeStyle = concreteDark;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = 2;
      for (let t = 44; t < iw; t += 44) {
        ctx.beginPath();
        ctx.moveTo(ix + t, iy);
        ctx.lineTo(ix + t, iy + ih);
        ctx.moveTo(ix, iy + t);
        ctx.lineTo(ix + iw, iy + t);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Two small corner lawn beds
      ctx.fillStyle = grass;
      ctx.fillRect(ix + 18, iy + 18, 92, 64);
      ctx.fillRect(ix + iw - 110, iy + ih - 82, 92, 64);
    } else {
      ctx.fillStyle = dirt;
      ctx.fillRect(ix, iy, iw, ih);
      ctx.fillStyle = grass;
      ctx.fillRect(ix + 14, iy + 14, iw - 28, ih - 28);
      ctx.fillStyle = concreteMid;
      ctx.fillRect(ix + 54, iy + 54, iw - 108, ih - 108);
    }
  }

  // Subtle weathering grain so the floor feels painterly & grounded
  ctx.fillStyle = concreteDark;
  for (let i = 0; i < 650; i++) {
    const gx = (i * 733) % size;
    const gy = (i * 419) % size;
    ctx.globalAlpha = 0.05 + (i % 4) * 0.015;
    ctx.fillRect(gx, gy, 3 + (i % 5), 3 + (i % 4));
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 12);
  tex.anisotropy = 8;
  return tex;
}

/** Film time, read the same way the film camera reads it (also drives the Title Screen reel). */
function filmTime(): number | null {
  const st = useGame.getState();
  const c = st.cinematic;
  if (c && c.kind === 'film' && Number.isFinite(c.started)) return filmElapsed(c.started);
  if (st.screen === 'title' && !c && filmRuntime.titleFilmTime !== null) return filmRuntime.titleFilmTime;
  return null;
}

/** Wraps a kit part so its footprint is centred on the origin and it stands on y = 0. */
function centred(part: THREE.Object3D): THREE.Group {
  const b = boundsOf(part);
  const g = new THREE.Group();
  part.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
  g.add(part);
  return g;
}

/** One instanced mesh per mesh of `part`, placed at every matrix (for trees, parked cars, tiles). */
function instancesOf(part: THREE.Object3D, placements: THREE.Matrix4[], castShadow = true): THREE.Group {
  const g = new THREE.Group();
  const tmp = new THREE.Matrix4();
  part.updateMatrixWorld(true);
  part.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || placements.length === 0) return;
    const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, placements.length);
    placements.forEach((m, i) => inst.setMatrixAt(i, tmp.multiplyMatrices(m, mesh.matrixWorld)));
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    g.add(inst);
  });
  return g;
}

const place = (x: number, z: number, yaw = 0, scale = 1, y = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
    new THREE.Vector3(scale, scale, scale),
  );

function nightFactor(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 19 || h <= 5) return 1;
  if (h > 16.5 && h < 19) return (h - 16.5) / 2.5;
  if (h > 5 && h < 7) return 1 - (h - 5) / 2;
  return 0;
}

interface DistrictLook {
  windows: THREE.MeshStandardMaterial[];
  lit: Map<THREE.MeshStandardMaterial, THREE.Texture | null>;
  lampHead: THREE.MeshStandardMaterial;
  lampPool: THREE.MeshBasicMaterial;
}

/**
 * The opening film's city (shots 1–8): a street grid around the main avenue with three blocks of
 * buildings on each side, the rest of the city out to the hills, trees, lamps, parked cars,
 * traffic and people, a power station and the broken water pump. A district's windows, lamps and
 * far buildings go dark when its server crashes.
 */
export function CitySet() {
  const city = useModel(ASSETS.film.city);
  const cars = useModel(ASSETS.film.cars);
  const cart = useModel(ASSETS.props.cart);
  const water = useModel(ASSETS.buildings.water);
  const substation = useModel(ASSETS.buildings.substation);
  const generator = useModel(ASSETS.buildings.generator);
  const comms = useModel(ASSETS.buildings.comms);
  const industrial = useModel(ASSETS.props.industrial);
  const trees = useModel(ASSETS.environment.natureTrees);

  const root = useRef<THREE.Group>(null);
  const carRefs = useRef<(THREE.Object3D | null)[]>([]);
  const haulerRef = useRef<THREE.Group>(null);
  const sparkRef = useRef<LightHandle>(null);
  const sparkMesh = useRef<THREE.Mesh>(null);

  const farLights = useMemo(() => makeDistrictLights(), []);
  const farBlocks = useMemo(() => farCityBlocks(), []);
  const yardBlocks = useMemo(() => pumpYardBlocks(), []);
  // Behind the title the city is a backdrop: the pump (a story prop) gives way to more town.
  const onTitle = useGame((g) => g.screen === 'title');

  const set = useMemo(() => {
    const group = new THREE.Group();
    let darkMap: THREE.Texture | null = null;
    city.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (m && !Array.isArray(m) && m.name === DARK_WINDOW) darkMap = m.map;
    });
    const districts: DistrictLook[] = Array.from({ length: DISTRICT_COUNT }, () => ({
      windows: [],
      lit: new Map(),
      lampHead: new THREE.MeshStandardMaterial({
        color: WINDOW_WARM,
        emissive: WINDOW_WARM,
        emissiveIntensity: 0,
      }),
      lampPool: new THREE.MeshBasicMaterial({
        color: WINDOW_WARM,
        map: POOL_TEXTURE,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    }));
    const perDistrict = Array.from(
      { length: DISTRICT_COUNT },
      () => new Map<string, THREE.MeshStandardMaterial>(),
    );
    const windowMat = (src: THREE.MeshStandardMaterial, d: number) => {
      let m = perDistrict[d].get(src.name);
      if (!m) {
        m = src.clone();
        m.emissive = new THREE.Color(0xffffff);
        m.emissiveMap = src.map;
        m.emissiveIntensity = 0;
        perDistrict[d].set(src.name, m);
        districts[d].windows.push(m);
        districts[d].lit.set(m, src.map);
      }
      return m;
    };

    city.scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (m && !Array.isArray(m) && m.name === 'MI_StreetDecals') {
        m.polygonOffset = true;
        m.polygonOffsetFactor = -2;
        m.polygonOffsetUnits = -4;
      }
    });

    // Buildings.
    for (const b of CITY_BUILDINGS) {
      const piece = centred(clonePart(city.scene, b.part));
      const d = districtOf(b.x, b.z);
      piece.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const swap = (m: THREE.Material) =>
          LIT_WINDOWS.has(m.name) ? windowMat(m as THREE.MeshStandardMaterial, d) : m;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
      });
      piece.position.set(b.x, 0, b.z);
      piece.rotation.y = b.rot;
      piece.scale.setScalar(b.scale);
      group.add(piece);
      // A few rooftop units on the near rows.
      if (b.scale === 1) {
        const ac = centred(clonePart(city.scene, 'city_prop_ac'));
        const top = boundsOf(piece).max.y;
        ac.position.set(b.x + 3, top, b.z);
        ac.scale.setScalar(2.2);
        group.add(ac);
      }
    }

    // Streets: the avenue, the cross streets and their intersections.
    const avenue = AVENUE_TILES.map((x) => place(x, 0, 0, 1, 0.02));
    const cross = CROSS_TILES.map((t) => place(t.x, t.z, Math.PI / 2, 1, 0.02));
    group.add(instancesOf(centred(clonePart(city.scene, 'city_street_4lane')), [...avenue, ...cross], false));
    group.add(
      instancesOf(
        centred(clonePart(city.scene, 'city_street_cross')),
        CROSS_XS.map((x) => place(x, 0, 0, 1, 0.02)),
        false,
      ),
    );

    // Street trees.
    TREE_PARTS.forEach((name, kind) => {
      const mine = STREET_TREES.filter((t) => t.kind === kind);
      const part = centred(clonePart(trees.scene, name));
      group.add(
        instancesOf(
          part,
          mine.map((t) => place(t.x, t.z, t.x * 0.37, 0.72 + kind * 0.04)),
        ),
      );
    });

    // Extra urban park & courtyard trees filling the empty lots around the main avenue
    const parkPlots: Array<[number, number, number]> = [];
    for (let px = -140; px <= 140; px += 22) {
      for (let pz = -135; pz <= 135; pz += 22) {
        // Skip the hero avenue & main building corridor
        if (Math.abs(pz) < 42 && px > -125 && px < 115) continue;
        // Skip cross-street lanes
        if (CROSS_XS.some((cx) => Math.abs(px - cx) < 12)) continue;
        // Skip far-city building footprints
        if (
          farBlocks.some(
            (fb) => Math.abs(px - fb.x) < fb.w * 0.55 + 5 && Math.abs(pz - fb.z) < fb.d * 0.55 + 5,
          )
        )
          continue;
        const hash = Math.abs(Math.sin(px * 12.9898 + pz * 78.233) * 43758.5453) % 1;
        if (hash > 0.42) continue;
        parkPlots.push([
          px + (hash - 0.2) * 8,
          pz + (((hash * 7) % 1) - 0.5) * 8,
          Math.floor(hash * 20) % TREE_PARTS.length,
        ]);
      }
    }
    TREE_PARTS.forEach((name, kind) => {
      const mine = parkPlots.filter((p) => p[2] === kind);
      if (mine.length === 0) return;
      const part = centred(clonePart(trees.scene, name));
      group.add(
        instancesOf(
          part,
          mine.map(([tx, tz]) => place(tx, tz, (tx + tz) * 0.41, 0.85 + (kind % 3) * 0.14)),
        ),
      );
    });

    // Street lamps: poles for all, heads and light pools per district.
    const poleMat = new THREE.MeshStandardMaterial({
      color: hex('steel-dark'),
      roughness: 0.6,
      metalness: 0.4,
    });
    const poles = new THREE.InstancedMesh(LAMP_POLE, poleMat, STREET_LAMPS.length);
    STREET_LAMPS.forEach((l, i) => poles.setMatrixAt(i, place(l.x, l.z, l.yaw)));
    poles.castShadow = true;
    poles.computeBoundingSphere();
    group.add(poles);
    const poolGeom = new THREE.CircleGeometry(4.2, 24).rotateX(-Math.PI / 2);
    districts.forEach((look, d) => {
      const mine = STREET_LAMPS.filter((l) => l.district === d);
      const heads = new THREE.InstancedMesh(LAMP_HEAD, look.lampHead, mine.length);
      const pools = new THREE.InstancedMesh(poolGeom, look.lampPool, mine.length);
      mine.forEach((l, i) => {
        heads.setMatrixAt(i, place(l.x, l.z, l.yaw));
        const rx = l.x + Math.cos(l.yaw) * LAMP_REACH;
        const rz = l.z - Math.sin(l.yaw) * LAMP_REACH;
        pools.setMatrixAt(i, place(rx, rz, 0, 1, 0.09));
      });
      heads.computeBoundingSphere();
      pools.computeBoundingSphere();
      pools.renderOrder = 2;
      group.add(heads, pools);
    });

    // Parked cars along the cross streets (they stay after everyone has gone).
    const carKinds = [...new Set(PARKED_CARS.map((c) => c.part))];
    for (const kind of carKinds) {
      const part = centred(clonePart(cars.scene, kind));
      const mine = PARKED_CARS.filter((c) => c.part === kind).map((c) => place(c.x, c.z, c.yaw, CAR_SCALE));
      group.add(instancesOf(part, mine));
    }

    // Power station past the east end of the avenue (it goes dark with its district; it is not the cause).
    const station = new THREE.Group();
    const sub = cloneScene(substation.scene);
    sub.scale.setScalar(1.8);
    const gen = cloneScene(generator.scene);
    gen.scale.setScalar(1.8);
    gen.position.set(0, 0, -16);
    const gen2 = cloneScene(generator.scene);
    gen2.scale.setScalar(1.8);
    gen2.position.set(16, 0, -16);
    station.add(sub, gen, gen2);
    for (let i = 0; i < 4; i++) {
      const tank = clonePart(industrial.scene, 'Prop_Tank_Large');
      tank.position.set(16, 0, -2 + i * 5);
      tank.scale.setScalar(1.6);
      station.add(tank);
    }
    station.position.set(POWER_STATION.x, 0, POWER_STATION.z);
    station.rotation.y = -Math.PI / 2;
    group.add(station);

    // The water pump at the west edge, with its relay mast leaning where the footing gave way.
    const pump = new THREE.Group();
    pump.add(cloneScene(water.scene));
    const antenna = centred(cloneScene(comms.scene));
    antenna.scale.setScalar(0.42);
    antenna.position.set(6, 0, 1);
    antenna.rotation.set(0.04, 0, -0.2);
    pump.add(antenna);
    for (let i = 0; i < 3; i++) {
      const crate = clonePart(industrial.scene, i % 2 ? 'Prop_Barrel_Rust' : 'Prop_Crate_Steel_A');
      crate.position.set(-5 + i * 1.6, 0, 4.5);
      pump.add(crate);
    }
    pump.position.set(WATER_PUMP.x, 0, WATER_PUMP.z);
    pump.rotation.y = Math.PI;
    group.add(pump);

    group.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh && !(mesh as THREE.InstancedMesh).isInstancedMesh) mesh.receiveShadow = true;
    });

    const carModels = carPoses(0).map((c) => {
      const g = centred(clonePart(cars.scene, c.part));
      g.scale.setScalar(CAR_SCALE);
      g.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      return g;
    });
    const hauler = cloneScene(cart.scene);
    hauler.traverse((o) => ((o as THREE.Mesh).castShadow = true));

    group.updateMatrixWorld(true);
    const tipBox = new THREE.Box3().setFromObject(antenna);
    const tip = new THREE.Vector3(
      (tipBox.min.x + tipBox.max.x) / 2,
      tipBox.max.y - 0.4,
      (tipBox.min.z + tipBox.max.z) / 2,
    );
    return { group, pump, districts, darkMap: darkMap as THREE.Texture | null, carModels, hauler, tip };
  }, [city, cars, cart, water, substation, generator, comms, industrial, trees, farBlocks]);

  // Pedestrians are plain mutable objects that CharacterAgent reads every frame.
  const people = useMemo(
    () =>
      pedestrianPoses(0).map((p) => ({
        model: p.model,
        entity: {
          x: 0,
          z: 0,
          yaw: 0,
          path: [],
          speed: 0,
          clip: 'Walk_Loop' as CharacterClip,
          carrying: null as { kind: ResourceKind; amount: number } | null,
        },
      })),
    [],
  );
  const floors = useMemo(
    () => ({
      city: hex('concrete-light'),
      cityMap: makeCityFloorTexture(),
      plain: hex('ground-dirt').lerp(hex('ground-grass'), 0.45),
    }),
    [],
  );

  const lastLit = useRef<boolean[]>([]);
  useFrame(({ clock }) => {
    const t = filmTime();
    const g = root.current;
    if (!g) return;
    if (t === null) {
      g.visible = false;
      return;
    }
    const f = sampleCutscene(OPENING_FILM, t);
    g.visible = f.onCity;
    if (!f.onCity) return;

    const night = nightFactor(filmRuntime.hour ?? 12);
    const lampsOn = THREE.MathUtils.smoothstep(night, 0.25, 0.6);
    set.districts.forEach((d, i) => {
      const on = f.districtsOn[i];
      if (lastLit.current[i] !== on) {
        for (const m of d.windows) m.map = on ? (d.lit.get(m) ?? m.map) : (set.darkMap ?? m.map);
        lastLit.current[i] = on;
      }
      for (const m of d.windows) m.emissiveIntensity = on ? 0.15 + night * 1.7 : 0;
      d.lampHead.emissiveIntensity = on ? lampsOn * 2.4 : 0;
      d.lampPool.opacity = on ? lampsOn * 0.32 : 0;
      farLights[i].lit.value = on ? 1 : 0;
      farLights[i].night.value = 0.08 + night * 1.6;
    });

    carPoses(t).forEach((c, i) => {
      const o = carRefs.current[i];
      if (!o) return;
      o.position.set(c.x, 0, c.z);
      o.rotation.y = c.yaw;
    });
    if (haulerRef.current) {
      const h = haulerPose(t);
      haulerRef.current.visible = t >= 44.5;
      haulerRef.current.position.set(h.x, 0, h.z);
      haulerRef.current.rotation.y = h.yaw;
    }
    pedestrianPoses(t).forEach((p, i) => {
      const e = people[i].entity;
      const w = toWorld(p.x, p.z);
      e.x = w.x;
      e.z = w.z;
      e.yaw = p.yaw;
      e.clip = p.clip;
      e.speed = p.speed;
      e.carrying = p.carrying ? { kind: 'supplies', amount: 1 } : null;
    });

    // The broken mast sparks while the pump is still talking to its server.
    const sparking = t > 30 && t < 37;
    const flick = sparking && Math.sin(clock.elapsedTime * 47) * Math.sin(clock.elapsedTime * 13) > 0.35;
    if (sparkRef.current) sparkRef.current.intensity = flick ? 60 : 0;
    if (sparkMesh.current) {
      sparkMesh.current.visible = flick;
      sparkMesh.current.rotation.set(clock.elapsedTime * 9, clock.elapsedTime * 7, 0);
    }
  });

  const tip = set.tip;
  useEffect(() => {
    set.pump.visible = !onTitle;
  }, [set, onTitle]);
  const cyan = getPaletteHex('tech-cyan');

  return (
    <group ref={root} position={[CITY_ORIGIN.x, 0, CITY_ORIGIN.z]}>
      {/* The plain the city stands on, then the city's paved floor. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, 0]} receiveShadow>
        <circleGeometry args={[1300, 64]} />
        <meshStandardMaterial color={floors.plain} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.14, 0]} receiveShadow>
        <planeGeometry args={[1060, 900]} />
        <meshStandardMaterial
          color={floors.cityMap ? undefined : floors.city}
          map={floors.cityMap ?? undefined}
          roughness={0.94}
        />
      </mesh>
      <Hills />
      <FarCity blocks={farBlocks} lights={farLights} />
      {onTitle && <FarCity blocks={yardBlocks} lights={farLights} />}
      <primitive object={set.group} />
      {set.carModels.map((m, i) => (
        <primitive
          key={i}
          object={m}
          ref={(o: THREE.Object3D | null) => {
            carRefs.current[i] = o;
          }}
        />
      ))}
      <group ref={haulerRef}>
        <primitive object={set.hauler} />
      </group>
      <PooledLight
        ref={sparkRef}
        position={[tip.x, tip.y, tip.z]}
        color={cyan}
        distance={16}
        decay={2}
        intensity={0}
      />
      <mesh ref={sparkMesh} position={[tip.x, tip.y, tip.z]} visible={false}>
        <octahedronGeometry args={[0.35, 0]} />
        <meshBasicMaterial color={cyan} toneMapped={false} />
      </mesh>
      {/* CharacterAgent works in world coordinates: undo the set's offset. */}
      <group position={[-CITY_ORIGIN.x, 0, -CITY_ORIGIN.z]}>
        {people.map((p, i) => (
          <CharacterAgent key={i} entity={p.entity} modelId={p.model} outline={false} />
        ))}
      </group>
    </group>
  );
}
