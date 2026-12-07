import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

interface LoadedGltfLike {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}
import { clone as cloneWithSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { configureMeshoptLoader } from '../render/gltfLoader';
import {
  applyRebootSurfaceStyle,
  buildSmoothSilhouetteGeometry,
  SHARED_SILHOUETTE_MAT,
} from '../render/outlines';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GRAPHICS_PRESETS, type GraphicsQualityConfig } from '../style/graphicsPresets';
import type { CatalogAsset } from '../previewer/types';
import {
  LivingWorldSim,
  type CharacterClipName,
  type SimBuilding,
  type SimPropNode,
  type SimUnit,
  type SimVehicle,
} from '../sim/sandboxWorld';
import { sampleWorldHeight } from './mapTerrain';
import { PHASE2_WORLD_PREVIEW_PLACEMENTS } from './phase2Placements';
import { buildLivingWorldWalkGrid } from './walkabilityBuilder';
import { LivingWorldVfx, type WaypointPulse } from './LivingWorldVfx';
import { getPaletteHex } from '../style/tokens';
import { FEEDBACK_COLORS } from '../style/feedbackColors';

export type SelectedEntityRef =
  | { kind: 'unit'; id: string }
  | { kind: 'vehicle'; id: string }
  | { kind: 'building'; id: string }
  | { kind: 'prop'; id: string };

const BUILDING_URLS = [...new Set(PHASE2_WORLD_PREVIEW_PLACEMENTS.map((p) => p.url))];

const CORE_PHASE3_IDS = new Set([
  'p3-programmer-hero',
  'p3-worker-builder',
  'p3-worker-technician',
  'p3-survivor-male',
  'p3-survivor-female',
  'p3-utility-truck',
  'p3-logistics-forklift',
  'p3-portable-terminal',
  'p3-resource-props-kit',
  'p3-tools-equipment-kit',
]);

const STATUS_COLOR_OPERATIONAL = new THREE.Color(getPaletteHex('tech-cyan'));
const STATUS_COLOR_STANDBY = new THREE.Color(getPaletteHex('steel-slate'));
const STATUS_COLOR_CONSTRUCTING = new THREE.Color(getPaletteHex('safety-amber'));

interface StaticBatch {
  geometry: THREE.BufferGeometry;
  silhouetteGeo: THREE.BufferGeometry | null;
  material: THREE.Material;
  castShadow: boolean;
}

interface BuildingTemplate {
  staticBatches: StaticBatch[];
  dynamicTemplate: THREE.Group | null;
}

const TEMPLATE_CACHE = new WeakMap<THREE.Object3D, BuildingTemplate>();

function normalizeToFloatNonIndexed(
  srcGeo: THREE.BufferGeometry,
  bakeColor?: THREE.Color,
): THREE.BufferGeometry {
  const nonIndexed = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
  const pos = nonIndexed.getAttribute('position');
  const count = pos.count;
  const out = new THREE.BufferGeometry();
  const toF32 = (attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, itemSize: number) => {
    const arr = new Float32Array(count * itemSize);
    for (let i = 0; i < count; i++) {
      arr[i * itemSize] = attr.getX(i);
      if (itemSize > 1) arr[i * itemSize + 1] = attr.getY(i);
      if (itemSize > 2) arr[i * itemSize + 2] = attr.getZ(i);
    }
    return new THREE.BufferAttribute(arr, itemSize);
  };
  out.setAttribute('position', toF32(pos, 3));
  const norm = nonIndexed.getAttribute('normal');
  if (norm) out.setAttribute('normal', toF32(norm, 3));
  else out.computeVertexNormals();
  const uv = nonIndexed.getAttribute('uv');
  if (uv) out.setAttribute('uv', toF32(uv, 2));
  else out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  const colorAttr = nonIndexed.getAttribute('color');
  const cr = bakeColor ? bakeColor.r : 1.0;
  const cg = bakeColor ? bakeColor.g : 1.0;
  const cb = bakeColor ? bakeColor.b : 1.0;
  if (colorAttr) {
    const cArr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cArr[i * 3] = colorAttr.getX(i) * cr;
      cArr[i * 3 + 1] = colorAttr.getY(i) * cg;
      cArr[i * 3 + 2] = colorAttr.getZ(i) * cb;
    }
    out.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
  } else {
    const cArr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cArr[i * 3] = cr;
      cArr[i * 3 + 1] = cg;
      cArr[i * 3 + 2] = cb;
    }
    out.setAttribute('color', new THREE.BufferAttribute(cArr, 3));
  }
  nonIndexed.dispose();
  return out;
}

const BAKED_STATIC_MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>();

function getBakedStaticMaterialKey(mat: THREE.Material): {
  sig: string;
  material: THREE.Material;
  bakeColor?: THREE.Color;
} {
  if (
    mat instanceof THREE.MeshStandardMaterial &&
    !mat.map &&
    !mat.normalMap &&
    !mat.roughnessMap &&
    !mat.aoMap &&
    !mat.metalnessMap &&
    !mat.emissiveMap &&
    mat.emissive.getHex() === 0 &&
    !mat.transparent
  ) {
    const r = Math.round(mat.roughness * 10) / 10;
    const m = Math.round(mat.metalness * 10) / 10;
    const key = `baked|${r.toFixed(1)}|${m.toFixed(1)}|${mat.side}`;
    let shared = BAKED_STATIC_MAT_CACHE.get(key);
    if (!shared) {
      shared = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: r,
        metalness: m,
        side: mat.side,
        vertexColors: true,
      });
      BAKED_STATIC_MAT_CACHE.set(key, shared);
    }
    return { sig: key, material: shared, bakeColor: mat.color };
  }
  if (!(mat instanceof THREE.MeshStandardMaterial)) {
    return { sig: `${mat.type}:${mat.uuid}`, material: mat };
  }
  const sig = [
    mat.type,
    mat.color.getHexString(),
    mat.emissive.getHexString(),
    mat.roughness.toFixed(2),
    mat.metalness.toFixed(2),
    mat.side,
    mat.transparent ? 1 : 0,
    mat.map?.uuid ?? '',
    mat.normalMap?.uuid ?? '',
    mat.roughnessMap?.uuid ?? '',
  ].join('|');
  return { sig, material: mat };
}

function getBuildingTemplate(
  sourceScene: THREE.Object3D,
  animations: THREE.AnimationClip[],
): BuildingTemplate {
  const cached = TEMPLATE_CACHE.get(sourceScene);
  if (cached) return cached;

  const animTargetNames = new Set<string>();
  for (const clip of animations) {
    for (const track of clip.tracks) {
      const nodeName = track.name.split('.')[0];
      if (nodeName) animTargetNames.add(nodeName);
    }
  }

  const work = cloneWithSkeleton(sourceScene) as THREE.Group;
  work.updateMatrixWorld(true);
  const invRoot = work.matrixWorld.clone().invert();

  work.traverse((obj) => {
    const name = obj.name || '';
    const isDynamic =
      animTargetNames.has(name) ||
      obj instanceof THREE.SkinnedMesh ||
      /^(socket_|anchor_|hologram_|fx_|arm_|radar_|fan_|bay_|crane_|dish_|state_status_indicator)/i.test(
        name,
      );
    if (isDynamic) {
      obj.traverse((child) => {
        child.userData.__keepDynamic = true;
      });
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        cur.userData.__hasDynamicDescendant = true;
        cur = cur.parent;
      }
    }
  });

  const staticBuckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  const staticToRemove: THREE.Mesh[] = [];
  const tmpMat = new THREE.Matrix4();

  work.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry || obj.userData.__keepDynamic) return;
    staticToRemove.push(obj);
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!mat) return;
    const resolved = getBakedStaticMaterialKey(mat);
    const baked = normalizeToFloatNonIndexed(obj.geometry, resolved.bakeColor);
    tmpMat.multiplyMatrices(invRoot, obj.matrixWorld);
    baked.applyMatrix4(tmpMat);
    let bucket = staticBuckets.get(resolved.sig);
    if (!bucket) {
      bucket = { mat: resolved.material, geos: [] };
      staticBuckets.set(resolved.sig, bucket);
    }
    bucket.geos.push(baked);
  });

  for (const m of staticToRemove) m.parent?.remove(m);

  let hasDynamicMesh = false;
  const pruneEmpty = (node: THREE.Object3D): boolean => {
    for (let i = node.children.length - 1; i >= 0; i--) {
      if (!pruneEmpty(node.children[i])) node.remove(node.children[i]);
    }
    if (node instanceof THREE.Mesh) hasDynamicMesh = true;
    const keep = Boolean(node.userData.__keepDynamic || node.userData.__hasDynamicDescendant);
    delete node.userData.__keepDynamic;
    delete node.userData.__hasDynamicDescendant;
    return node === work || keep || node instanceof THREE.Mesh || node.children.length > 0;
  };
  pruneEmpty(work);

  const staticBatches: StaticBatch[] = [];
  for (const { mat, geos } of staticBuckets.values()) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) geos.forEach((g) => g.dispose());
    if (!merged) continue;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    const radius = merged.boundingSphere?.radius ?? 1;
    const isDoubleSided = (mat as THREE.Material).side === THREE.DoubleSide;
    const silhouetteGeo =
      !isDoubleSided && radius >= 0.85 ? buildSmoothSilhouetteGeometry(merged, 0.022) : null;
    staticBatches.push({
      geometry: merged,
      silhouetteGeo,
      material: mat,
      castShadow: radius >= 1.25,
    });
  }

  const result: BuildingTemplate = {
    staticBatches,
    dynamicTemplate: hasDynamicMesh && work.children.length > 0 ? work : null,
  };
  TEMPLATE_CACHE.set(sourceScene, result);
  return result;
}

const SHARED_SKIRT_MAT = new THREE.MeshStandardMaterial({
  color: FEEDBACK_COLORS.padSkirt,
  roughness: 0.92,
  metalness: 0.0,
});
const SHARED_UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

function LivingCharacterAgent({
  unit,
  gltf,
  resourceGltf,
  toolsGltf,
  showOutline,
  qualityConfig,
  focusPosRef,
  isSelected,
  onSelect,
  onContextCommand,
}: {
  unit: SimUnit;
  gltf: LoadedGltfLike;
  resourceGltf?: LoadedGltfLike;
  toolsGltf?: LoadedGltfLike;
  showOutline: boolean;
  qualityConfig: GraphicsQualityConfig;
  focusPosRef: React.MutableRefObject<THREE.Vector3>;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<PointerEvent>, unitId: string) => void;
  onContextCommand: (e: ThreeEvent<MouseEvent>, unitId: string) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<CharacterClipName, THREE.AnimationAction>>(new Map());
  const activeClipRef = useRef<CharacterClipName | null>(null);
  const animAccumRef = useRef(0);
  const cachedGroundRef = useRef<{ x: number; z: number; y: number }>({
    x: unit.x,
    z: unit.z,
    y: sampleWorldHeight(unit.x, unit.z),
  });

  const charRig = useMemo(() => {
    const cloned = cloneWithSkeleton(gltf.scene);
    let carryNode: THREE.Object3D | null = null;
    let toolNode: THREE.Object3D | null = null;
    // Attach modular carry crate & hand wrench sockets once cleanly
    const sockCarry = cloned.getObjectByName('socket_carry');
    if (sockCarry && resourceGltf) {
      const srcCrate = resourceGltf.scene.getObjectByName('res_supply_crate');
      if (srcCrate) {
        const c = srcCrate.clone(true);
        c.position.set(0, -0.2, 0.04);
        c.scale.setScalar(0.78);
        c.visible = false;
        sockCarry.add(c);
        carryNode = c;
      }
    }
    const sockHand = cloned.getObjectByName('socket_hand_r');
    if (sockHand && toolsGltf) {
      const toolName = unit.heldTool ?? 'tool_heavy_wrench';
      const srcTool = toolsGltf.scene.getObjectByName(toolName);
      if (srcTool) {
        const t = srcTool.clone(true);
        t.position.set(0, 0.02, 0.02);
        t.rotation.set(Math.PI / 2, 0, 0);
        t.scale.setScalar(0.95);
        t.visible = Boolean(unit.heldTool);
        sockHand.add(t);
        toolNode = t;
      }
    }
    return { scene: cloned, carryNode, toolNode };
  }, [gltf.scene, resourceGltf, toolsGltf, unit.heldTool]);

  // Keep crisp PBR shading without duplicating all 20 SkinnedMeshes (signature outline on Hero only)
  useEffect(() => {
    const clean = applyRebootSurfaceStyle(
      charRig.scene,
      showOutline && qualityConfig.outlineScope !== 'none' && unit.id === 'hero-1',
      { shadowMinRadius: 0.3 },
    );
    charRig.carryNode?.traverse((m) => {
      if (m instanceof THREE.Mesh) m.castShadow = false;
    });
    charRig.toolNode?.traverse((m) => {
      if (m instanceof THREE.Mesh) m.castShadow = false;
    });
    return clean;
  }, [charRig, showOutline, qualityConfig.outlineScope, unit.id]);

  useEffect(() => {
    const mixer = new THREE.AnimationMixer(charRig.scene);
    const map = new Map<CharacterClipName, THREE.AnimationAction>();
    for (const clip of gltf.animations ?? []) {
      const action = mixer.clipAction(clip);
      map.set(clip.name as CharacterClipName, action);
    }
    actionsRef.current = map;
    mixerRef.current = mixer;
    const initAction = map.get(unit.clip) ?? map.get('Idle_Loop');
    if (initAction) {
      initAction.reset().play();
      initAction.time = unit.clipPhaseOffset % Math.max(0.4, initAction.getClip().duration);
      activeClipRef.current = initAction.getClip().name as CharacterClipName;
    }
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(charRig.scene);
      actionsRef.current.clear();
      mixerRef.current = null;
    };
  }, [charRig.scene, gltf.animations, unit.clip, unit.clipPhaseOffset]);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    const mixer = mixerRef.current;
    if (!grp || !mixer) return;

    const dx = unit.x - focusPosRef.current.x;
    const dz = unit.z - focusPosRef.current.z;
    const distSq = dx * dx + dz * dz;
    const cullSq = qualityConfig.charCullDist * qualityConfig.charCullDist;
    if (!isSelected && distSq > cullSq) {
      grp.visible = false;
      return;
    }
    grp.visible = true;

    // Cache terrain sample while standing still; re-sample only when moving
    if (
      Math.abs(unit.x - cachedGroundRef.current.x) > 0.02 ||
      Math.abs(unit.z - cachedGroundRef.current.z) > 0.02
    ) {
      cachedGroundRef.current.x = unit.x;
      cachedGroundRef.current.z = unit.z;
      cachedGroundRef.current.y = sampleWorldHeight(unit.x, unit.z);
    }
    grp.position.set(unit.x, cachedGroundRef.current.y + 0.02, unit.z);
    grp.rotation.y = unit.yaw;

    if (charRig.carryNode) {
      charRig.carryNode.visible = Boolean(unit.carriedItem);
    }
    if (charRig.toolNode) {
      const showTool =
        Boolean(unit.heldTool) &&
        (unit.clip === 'Fixing_Kneeling' || unit.clip === 'TreeChopping_Loop' || unit.clip === 'Interact');
      charRig.toolNode.visible = showTool;
    }

    // Distance-based animation update throttling (near: full, mid: 20 Hz, far: 10 Hz)
    const clamped = Math.min(delta, 0.05);
    const nearSq = qualityConfig.charNearDist * qualityConfig.charNearDist;
    const midSq = qualityConfig.charMidDist * qualityConfig.charMidDist;
    const minInterval = isSelected || distSq <= nearSq ? 0 : distSq <= midSq ? 0.05 : 0.1;
    animAccumRef.current += clamped;
    if (minInterval > 0 && animAccumRef.current < minInterval) {
      return;
    }
    const stepDt = animAccumRef.current;
    animAccumRef.current = 0;

    // Smooth crossFade blending between animation clips (zero snaps)
    if (activeClipRef.current !== unit.clip) {
      const next = actionsRef.current.get(unit.clip) ?? actionsRef.current.get('Idle_Loop');
      const prev = activeClipRef.current ? actionsRef.current.get(activeClipRef.current) : undefined;
      if (next && next !== prev) {
        next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
        if (prev) prev.crossFadeTo(next, 0.24, true);
        activeClipRef.current = next.getClip().name as CharacterClipName;
      }
    }

    // Synchronize walk/run clip tempo with physical velocity to eliminate foot sliding
    const activeAction = activeClipRef.current ? actionsRef.current.get(activeClipRef.current) : undefined;
    if (activeAction) {
      if (unit.clip === 'Walk_Loop' || unit.clip === 'Walk_Carry_Loop') {
        activeAction.setEffectiveTimeScale(Math.max(0.65, Math.min(1.4, unit.speed / 1.55)));
      } else if (unit.clip === 'Jog_Fwd_Loop') {
        activeAction.setEffectiveTimeScale(Math.max(0.7, Math.min(1.35, unit.speed / 3.5)));
      } else {
        activeAction.setEffectiveTimeScale(1.0);
      }
    }

    mixer.update(stepDt);
  });

  return (
    <group
      ref={groupRef}
      name={`unit_${unit.id}`}
      position={[unit.x, sampleWorldHeight(unit.x, unit.z) + 0.02, unit.z]}
      onPointerDown={(e) => {
        if (e.button === 0) onSelect(e, unit.id);
      }}
      onContextMenu={(e) => onContextCommand(e, unit.id)}
    >
      <primitive object={charRig.scene} />
    </group>
  );
}

function LivingVehicleAgent({
  vehicle,
  gltf,
  driverGltf,
  cargoGltf,
  qualityConfig,
  focusPosRef,
  isSelected,
  onSelect,
}: {
  vehicle: SimVehicle;
  gltf: LoadedGltfLike;
  driverGltf?: LoadedGltfLike;
  cargoGltf?: LoadedGltfLike;
  qualityConfig: GraphicsQualityConfig;
  focusPosRef: React.MutableRefObject<THREE.Vector3>;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<PointerEvent>, vehicleId: string) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const cachedPoseRef = useRef<{ x: number; z: number; yaw: number; y: number; pitch: number }>({
    x: -9999,
    z: -9999,
    yaw: 0,
    y: sampleWorldHeight(vehicle.x, vehicle.z),
    pitch: 0,
  });

  const vehRig = useMemo(() => {
    const cloned = cloneWithSkeleton(gltf.scene);
    const wheels: THREE.Object3D[] = [];
    const steers: THREE.Object3D[] = [];
    cloned.traverse((obj) => {
      if (/^wheel_(fl|fr|bl|br)$/i.test(obj.name)) wheels.push(obj);
      if (/^steer_(fl|fr|bl|br)$/i.test(obj.name)) steers.push(obj);
    });
    const forkArm = cloned.getObjectByName('arm_fork') ?? null;

    // Attach visible SkinnedMesh operator on open-cab forklifts (closed trucks skip hidden interior skin)
    if (driverGltf && vehicle.driverAssetId && vehicle.assetId === 'p3-logistics-forklift') {
      const sockDriver = cloned.getObjectByName('socket_driver');
      if (sockDriver) {
        const driver = cloneWithSkeleton(driverGltf.scene);
        driver.position.set(0, -0.42, -0.02);
        driver.scale.setScalar(0.9);
        applyRebootSurfaceStyle(driver, false, { shadowMinRadius: 0.35 });
        const mixer = new THREE.AnimationMixer(driver);
        const driveClip = driverGltf.animations?.find((c) => c.name === 'Driving_Loop');
        if (driveClip) {
          mixer.clipAction(driveClip).play();
          mixer.update(0.2);
        }
        sockDriver.add(driver);
      }
    }

    const attachedCargo: THREE.Object3D[] = [];
    if (cargoGltf) {
      for (const sName of ['socket_cargo_1', 'socket_cargo_2', 'socket_pallet']) {
        const sock = cloned.getObjectByName(sName);
        if (!sock) continue;
        const srcCargo = cargoGltf.scene.getObjectByName(vehicle.cargoItem);
        if (srcCargo) {
          const c = srcCargo.clone(true);
          c.position.set(0, 0.03, 0);
          sock.add(c);
          attachedCargo.push(c);
        }
      }
    }
    return { scene: cloned, wheels, steers, forkArm, attachedCargo };
  }, [gltf.scene, driverGltf, cargoGltf, vehicle.driverAssetId, vehicle.cargoItem, vehicle.assetId]);

  useEffect(() => {
    const clean = applyRebootSurfaceStyle(vehRig.scene, false, { shadowMinRadius: 0.55 });
    for (const c of vehRig.attachedCargo) {
      c.traverse((m) => {
        if (m instanceof THREE.Mesh) m.castShadow = false;
      });
    }
    return clean;
  }, [vehRig]);

  useFrame(() => {
    const grp = groupRef.current;
    if (!grp) return;
    const dx = vehicle.x - focusPosRef.current.x;
    const dz = vehicle.z - focusPosRef.current.z;
    const cullLimit = qualityConfig.charCullDist + 45;
    if (!isSelected && dx * dx + dz * dz > cullLimit * cullLimit) {
      grp.visible = false;
      return;
    }
    grp.visible = true;

    const c = cachedPoseRef.current;
    if (
      Math.abs(vehicle.x - c.x) > 0.03 ||
      Math.abs(vehicle.z - c.z) > 0.03 ||
      Math.abs(vehicle.yaw - c.yaw) > 0.015
    ) {
      const hCenter = sampleWorldHeight(vehicle.x, vehicle.z);
      const fx = vehicle.x + Math.sin(vehicle.yaw) * 1.3;
      const fz = vehicle.z + Math.cos(vehicle.yaw) * 1.3;
      const hFront = sampleWorldHeight(fx, fz);
      const bx = vehicle.x - Math.sin(vehicle.yaw) * 1.3;
      const bz = vehicle.z - Math.cos(vehicle.yaw) * 1.3;
      const hBack = sampleWorldHeight(bx, bz);
      c.x = vehicle.x;
      c.z = vehicle.z;
      c.yaw = vehicle.yaw;
      c.y = hCenter;
      c.pitch = THREE.MathUtils.clamp(Math.atan2(hBack - hFront, 2.6), -0.35, 0.35);
    }

    grp.position.set(vehicle.x, c.y + 0.04, vehicle.z);
    grp.rotation.order = 'YXZ';
    grp.rotation.y = vehicle.yaw;
    grp.rotation.x = c.pitch;

    for (const w of vehRig.wheels) w.rotation.x = vehicle.wheelSpin;
    for (const s of vehRig.steers) {
      const sign = /^steer_b/i.test(s.name) ? -1 : 1;
      s.rotation.y = vehicle.steerAngle * sign;
    }
    if (vehRig.forkArm) {
      vehRig.forkArm.position.y = 0.06 + Math.sin(vehicle.forkCyclePhase * Math.PI) * 0.72;
    }
    for (const c of vehRig.attachedCargo) c.visible = vehicle.cargoLoaded;
  });

  return (
    <group
      ref={groupRef}
      name={`veh_${vehicle.id}`}
      position={[vehicle.x, sampleWorldHeight(vehicle.x, vehicle.z) + 0.04, vehicle.z]}
      onPointerDown={(e) => {
        if (e.button === 0) onSelect(e, vehicle.id);
      }}
    >
      <primitive object={vehRig.scene} />
    </group>
  );
}

function LivingBuildingDynamic({
  simBuilding,
  gltf,
  dynamicTemplate,
  qualityConfig,
  focusPosRef,
  onSelect,
  onContextCommand,
}: {
  simBuilding: SimBuilding;
  gltf: LoadedGltfLike;
  dynamicTemplate: THREE.Group;
  qualityConfig: GraphicsQualityConfig;
  focusPosRef: React.MutableRefObject<THREE.Vector3>;
  onSelect: (e: ThreeEvent<PointerEvent>, buildingId: string) => void;
  onContextCommand: (e: ThreeEvent<MouseEvent>, buildingId: string) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const accumRef = useRef(0);

  const groundY = useMemo(() => {
    const q = (simBuilding.rotYDeg ?? 0) % 180 === 90;
    const hw = (q ? simBuilding.padD : simBuilding.padW) * 0.5;
    const hd = (q ? simBuilding.padW : simBuilding.padD) * 0.5;
    return Math.max(
      sampleWorldHeight(simBuilding.x, simBuilding.z),
      sampleWorldHeight(simBuilding.x - hw, simBuilding.z - hd),
      sampleWorldHeight(simBuilding.x + hw, simBuilding.z - hd),
      sampleWorldHeight(simBuilding.x - hw, simBuilding.z + hd),
      sampleWorldHeight(simBuilding.x + hw, simBuilding.z + hd),
    );
  }, [simBuilding.x, simBuilding.z, simBuilding.padW, simBuilding.padD, simBuilding.rotYDeg]);

  const dynRig = useMemo(() => {
    const cloned = cloneWithSkeleton(dynamicTemplate) as THREE.Group;
    const inds: THREE.Mesh[] = [];
    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = false;
        if (/state_status_indicator/i.test(obj.name)) {
          const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
          if (mat instanceof THREE.MeshStandardMaterial) {
            const uniqueMat = mat.clone();
            obj.material = uniqueMat;
            inds.push(obj);
          }
        }
      }
    });
    return { scene: cloned, indicators: inds };
  }, [dynamicTemplate]);

  useEffect(() => applyRebootSurfaceStyle(dynRig.scene, false), [dynRig.scene]);

  useEffect(() => {
    if (!gltf.animations?.length) return;
    const mixer = new THREE.AnimationMixer(dynRig.scene);
    for (const clip of gltf.animations) mixer.clipAction(clip).play();
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(dynRig.scene);
      mixerRef.current = null;
    };
  }, [dynRig.scene, gltf.animations]);

  useFrame((_, delta) => {
    const grp = groupRef.current;
    const dx = simBuilding.x - focusPosRef.current.x;
    const dz = simBuilding.z - focusPosRef.current.z;
    const distSq = dx * dx + dz * dz;
    const cullSq = qualityConfig.buildingDynDist * qualityConfig.buildingDynDist;
    if (grp) {
      if (distSq > cullSq) {
        grp.visible = false;
        return;
      }
      grp.visible = true;
    }

    const indColor =
      simBuilding.state === 'operational'
        ? STATUS_COLOR_OPERATIONAL
        : simBuilding.state === 'constructing'
          ? STATUS_COLOR_CONSTRUCTING
          : STATUS_COLOR_STANDBY;
    const emissiveMult = simBuilding.pulseTimer > 0 ? 2.4 : simBuilding.state === 'standby' ? 0.15 : 1.3;
    for (const mesh of dynRig.indicators) {
      const m = mesh.material as THREE.MeshStandardMaterial;
      m.color.copy(indColor);
      m.emissive.copy(indColor);
      m.emissiveIntensity = emissiveMult;
    }

    const mixer = mixerRef.current;
    if (!mixer || simBuilding.state === 'standby') return;
    const clamped = Math.min(delta, 0.05);
    if (distSq > 75 * 75) {
      accumRef.current += clamped;
      if (accumRef.current < 0.08) return;
      mixer.update(accumRef.current);
      accumRef.current = 0;
    } else {
      mixer.update(clamped);
    }
  });

  return (
    <group
      ref={groupRef}
      name={`bld_dyn_${simBuilding.id}`}
      position={[simBuilding.x, groundY + 0.04, simBuilding.z]}
      rotation={[0, (simBuilding.rotYDeg * Math.PI) / 180, 0]}
      onPointerDown={(e) => {
        if (e.button === 0) onSelect(e, simBuilding.id);
      }}
      onContextMenu={(e) => onContextCommand(e, simBuilding.id)}
    >
      <primitive object={dynRig.scene} />
    </group>
  );
}

function LivingPropEntity({
  prop,
  gltf,
  focusPosRef,
  cullDist,
  isSelected,
  onSelect,
  onContextCommand,
}: {
  prop: SimPropNode;
  gltf?: LoadedGltfLike;
  focusPosRef: React.MutableRefObject<THREE.Vector3>;
  cullDist: number;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<PointerEvent>, propId: string) => void;
  onContextCommand: (e: ThreeEvent<MouseEvent>, propId: string) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const propObj = useMemo(() => {
    if (!gltf) return new THREE.Group();
    const out = prop.subnodeName
      ? (gltf.scene.getObjectByName(prop.subnodeName)?.clone(true) ?? new THREE.Group())
      : cloneWithSkeleton(gltf.scene);
    out.position.set(0, 0, 0);
    out.rotation.set(0, 0, 0);
    if (prop.assetId === 'p3-tools-equipment-kit') {
      out.traverse((m) => {
        if (m instanceof THREE.Mesh) m.castShadow = false;
      });
    }
    return out;
  }, [gltf, prop.subnodeName, prop.assetId]);

  useEffect(() => applyRebootSurfaceStyle(propObj, false, { shadowMinRadius: 0.55 }), [propObj]);

  useFrame(() => {
    const grp = groupRef.current;
    if (!grp) return;
    const dx = prop.x - focusPosRef.current.x;
    const dz = prop.z - focusPosRef.current.z;
    grp.visible = isSelected || dx * dx + dz * dz <= cullDist * cullDist;
  });

  return (
    <group
      ref={groupRef}
      name={`prop_${prop.id}`}
      position={[prop.x, sampleWorldHeight(prop.x, prop.z) + 0.04, prop.z]}
      rotation={[0, (prop.rotYDeg * Math.PI) / 180, 0]}
      onPointerDown={(e) => {
        if (e.button === 0) onSelect(e, prop.id);
      }}
      onContextMenu={(e) => onContextCommand(e, prop.id)}
    >
      <primitive object={propObj} />
    </group>
  );
}

export function LivingWorldScene({
  catalogAssets,
  showOutline,
  qualityConfig = GRAPHICS_PRESETS.high,
  focusPosRef,
  selected,
  onSelectEntity,
  onSimReady,
  onHudPulse,
  groundContextHandlerRef,
}: {
  catalogAssets: CatalogAsset[];
  showOutline: boolean;
  qualityConfig?: GraphicsQualityConfig;
  focusPosRef?: React.MutableRefObject<THREE.Vector3>;
  selected: SelectedEntityRef | null;
  onSelectEntity?: (sel: SelectedEntityRef | null) => void;
  onSimReady?: (sim: LivingWorldSim) => void;
  onHudPulse?: () => void;
  groundContextHandlerRef: React.MutableRefObject<((x: number, z: number, shiftKey: boolean) => void) | null>;
}) {
  const fallbackFocusRef = useRef(new THREE.Vector3(0, 0, 0));
  const activeFocusRef = focusPosRef ?? fallbackFocusRef;
  const pulsesRef = useRef<WaypointPulse[]>([]);
  const simReportedRef = useRef<LivingWorldSim | null>(null);
  const [secondaryModels, setSecondaryModels] = useState<Map<string, LoadedGltfLike>>(() => new Map());

  // Resolve Phase 3 GLB URLs dynamically, splitting into Core (immediate load) and Secondary (progressive background stream)
  const assetUrlMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of catalogAssets) {
      if (a.phase === 'phase-3' && a.export.publicUrl) {
        map.set(a.id, a.export.publicUrl);
      }
    }
    return map;
  }, [catalogAssets]);

  const { coreEntries, secondaryEntries } = useMemo(() => {
    const core: Array<[string, string]> = [];
    const extra: Array<[string, string]> = [];
    for (const entry of assetUrlMap.entries()) {
      if (CORE_PHASE3_IDS.has(entry[0])) core.push(entry);
      else extra.push(entry);
    }
    return { coreEntries: core, secondaryEntries: extra };
  }, [assetUrlMap]);

  const allCoreUrls = useMemo(() => [...BUILDING_URLS, ...coreEntries.map(([, u]) => u)], [coreEntries]);
  const allCoreModels = useGLTF(allCoreUrls, false, false, configureMeshoptLoader);
  const buildingModels = useMemo(() => allCoreModels.slice(0, BUILDING_URLS.length), [allCoreModels]);
  const corePhase3Models = useMemo(() => allCoreModels.slice(BUILDING_URLS.length), [allCoreModels]);

  // Progressively stream remaining 12 specialized variants after first playable render without stalling Suspense
  useEffect(() => {
    if (secondaryEntries.length === 0) return;
    let cancelled = false;
    const startTimer = window.setTimeout(() => {
      if (cancelled) return;
      const loader = new GLTFLoader();
      configureMeshoptLoader(loader);

      (async () => {
        const BATCH_SIZE = 3;
        for (let i = 0; i < secondaryEntries.length; i += BATCH_SIZE) {
          if (cancelled) return;
          const slice = secondaryEntries.slice(i, i + BATCH_SIZE);
          const loaded = await Promise.all(
            slice.map(async ([id, url]) => {
              try {
                const gltf = await loader.loadAsync(url);
                return [id, gltf] as const;
              } catch {
                return null;
              }
            }),
          );
          if (cancelled) return;
          setSecondaryModels((prev) => {
            const next = new Map(prev);
            for (const item of loaded) {
              if (item) next.set(item[0], item[1]);
            }
            return next;
          });
          await new Promise((r) => requestAnimationFrame(r));
        }
      })();
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(startTimer);
    };
  }, [secondaryEntries]);

  const gltfsByAsset = useMemo(() => {
    const m = new Map<string, LoadedGltfLike>();
    coreEntries.forEach(([id], i) => {
      m.set(id, corePhase3Models[i]);
    });
    for (const [id, gltf] of secondaryModels.entries()) {
      m.set(id, gltf);
    }
    return m;
  }, [coreEntries, corePhase3Models, secondaryModels]);

  // Build deterministic walkability grid & pure-TS LivingWorldSim once
  const sim = useMemo(() => {
    const walkGrid = buildLivingWorldWalkGrid();
    return new LivingWorldSim(walkGrid, PHASE2_WORLD_PREVIEW_PLACEMENTS);
  }, []);

  useEffect(() => {
    if (simReportedRef.current !== sim) {
      simReportedRef.current = sim;
      onSimReady?.(sim);
    }
  }, [sim, onSimReady]);

  // Instanced Phase 2 static building geometry (no per-batch DataTexture bloat) + 1 unified outline BatchedMesh
  const { instancedGroups, outlineItems, skirtInst, buildingTemplates } = useMemo(() => {
    const byUrl = new Map<string, Array<{ b: SimBuilding; groundY: number; matrix: THREE.Matrix4 }>>();
    const dummy = new THREE.Object3D();
    const skirts = new THREE.InstancedMesh(SHARED_UNIT_BOX, SHARED_SKIRT_MAT, sim.buildings.length);

    sim.buildings.forEach((b, idx) => {
      const q = b.rotYDeg % 180 === 90;
      const hw = (q ? b.padD : b.padW) * 0.5;
      const hd = (q ? b.padW : b.padD) * 0.5;
      const groundY = Math.max(
        sampleWorldHeight(b.x, b.z),
        sampleWorldHeight(b.x - hw, b.z - hd),
        sampleWorldHeight(b.x + hw, b.z - hd),
        sampleWorldHeight(b.x - hw, b.z + hd),
        sampleWorldHeight(b.x + hw, b.z + hd),
      );
      const rotRad = (b.rotYDeg * Math.PI) / 180;
      dummy.position.set(b.x, groundY + 0.04, b.z);
      dummy.rotation.set(0, rotRad, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      const matrix = dummy.matrix.clone();

      let list = byUrl.get(b.assetUrl);
      if (!list) {
        list = [];
        byUrl.set(b.assetUrl, list);
      }
      list.push({ b, groundY, matrix });

      dummy.position.set(b.x, groundY + 0.04 - 0.35, b.z);
      dummy.rotation.set(0, rotRad, 0);
      dummy.scale.set(b.padW, 0.72, b.padD);
      dummy.updateMatrix();
      skirts.setMatrixAt(idx, dummy.matrix);
    });
    skirts.instanceMatrix.needsUpdate = true;
    skirts.receiveShadow = true;
    skirts.castShadow = false;
    skirts.computeBoundingSphere();

    const templates = new Map<string, BuildingTemplate>();
    BUILDING_URLS.forEach((url, idx) => {
      const gltf = buildingModels[idx];
      templates.set(url, getBuildingTemplate(gltf.scene, gltf.animations ?? []));
    });

    const outlineItems: Array<{ geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }> = [];
    const groups = [...byUrl.entries()].map(([url, entries]) => {
      const tmpl = templates.get(url)!;
      const staticMeshes: THREE.InstancedMesh[] = [];
      for (const batch of tmpl.staticBatches) {
        const main = new THREE.InstancedMesh(batch.geometry, batch.material, entries.length);
        entries.forEach((e, i) => {
          main.setMatrixAt(i, e.matrix);
          if (batch.silhouetteGeo) outlineItems.push({ geometry: batch.silhouetteGeo, matrix: e.matrix });
        });
        main.instanceMatrix.needsUpdate = true;
        main.castShadow = batch.castShadow;
        main.receiveShadow = true;
        main.computeBoundingSphere();
        staticMeshes.push(main);
      }
      return { url, gltf: buildingModels[BUILDING_URLS.indexOf(url)], entries, staticMeshes };
    });

    return {
      instancedGroups: groups,
      outlineItems,
      skirtInst: skirts,
      buildingTemplates: templates,
    };
  }, [buildingModels, sim.buildings]);

  const outlineGroupRef = useRef<THREE.Group | null>(null);

  useLayoutEffect(() => {
    const grp = outlineGroupRef.current;
    if (!grp || outlineItems.length === 0) return;
    const geoIdMap = new Map<THREE.BufferGeometry, number>();
    let totalVerts = 0;
    for (const item of outlineItems) {
      if (!geoIdMap.has(item.geometry)) {
        geoIdMap.set(item.geometry, -1);
        totalVerts += item.geometry.getAttribute('position').count;
      }
    }
    const outMesh = new THREE.BatchedMesh(outlineItems.length, totalVerts, 0, SHARED_SILHOUETTE_MAT);
    outMesh.name = '__reboot_outline';
    outMesh.castShadow = false;
    outMesh.receiveShadow = false;
    outMesh.perObjectFrustumCulled = true;
    outMesh.sortObjects = false;
    for (const geo of geoIdMap.keys()) {
      geoIdMap.set(geo, outMesh.addGeometry(geo));
    }
    for (const item of outlineItems) {
      const instId = outMesh.addInstance(geoIdMap.get(item.geometry)!);
      outMesh.setMatrixAt(instId, item.matrix);
    }
    outMesh.computeBoundingBox();
    outMesh.computeBoundingSphere();
    grp.add(outMesh);

    return () => {
      grp.remove(outMesh);
      outMesh.dispose();
    };
  }, [outlineItems]);

  // Advance deterministic 20 Hz simulation each frame & periodically refresh DOM HUD stats (no 3D tree re-renders)
  const hudTimer = useRef(0);
  useFrame((_, delta) => {
    sim.advanceFrame(Math.min(delta, 0.1));
    hudTimer.current += delta;
    if (hudTimer.current >= 0.45 || sim.pendingEvents.length > 0) {
      hudTimer.current = 0;
      sim.drainEvents();
      onHudPulse?.();
    }
  });

  // Left-click building selection directly via instanced mesh instanceId
  const handleInstancedBuildingClick = (e: ThreeEvent<PointerEvent>, entries: Array<{ b: SimBuilding }>) => {
    if (e.button !== 0 || e.instanceId === undefined) return;
    e.stopPropagation();
    const hit = entries[e.instanceId];
    if (hit) {
      onSelectEntity?.({ kind: 'building', id: hit.b.id });
    }
  };

  const handleBuildingContext = (e: ThreeEvent<MouseEvent>, buildingId: string) => {
    e.stopPropagation();
    e.nativeEvent.preventDefault();
    if (selected?.kind === 'unit') {
      const ok = sim.commandInteractBuilding(selected.id, buildingId);
      const b = sim.getBuilding(buildingId);
      if (ok && b) {
        pulsesRef.current.push({
          x: b.accessX,
          y: sampleWorldHeight(b.accessX, b.accessZ),
          z: b.accessZ,
          createdAt: -1,
          color: getPaletteHex('safety-amber'),
        });
        onHudPulse?.();
      }
    } else {
      sim.toggleBuildingState(buildingId);
      onHudPulse?.();
    }
  };

  useEffect(() => {
    groundContextHandlerRef.current = (x: number, z: number, shiftKey: boolean) => {
      if (!selected || (selected.kind !== 'unit' && selected.kind !== 'vehicle')) return;
      const ok = sim.commandMove(selected.id, x, z, shiftKey);
      if (ok) {
        pulsesRef.current.push({
          x,
          y: sampleWorldHeight(x, z),
          z,
          createdAt: -1,
          color: shiftKey ? getPaletteHex('safety-amber') : getPaletteHex('tech-cyan'),
        });
        onHudPulse?.();
      }
    };
    return () => {
      groundContextHandlerRef.current = null;
    };
  }, [groundContextHandlerRef, selected, sim, onHudPulse]);

  const handleUnitSelect = (e: ThreeEvent<PointerEvent>, unitId: string) => {
    e.stopPropagation();
    onSelectEntity?.({ kind: 'unit', id: unitId });
  };

  const handleUnitContext = (e: ThreeEvent<MouseEvent>, targetUnitId: string) => {
    e.stopPropagation();
    e.nativeEvent.preventDefault();
    if (selected?.kind === 'unit' && selected.id !== targetUnitId) {
      const ok = sim.commandTalkToUnit(selected.id, targetUnitId);
      const u = sim.getUnit(targetUnitId);
      if (ok && u) {
        pulsesRef.current.push({
          x: u.x,
          y: sampleWorldHeight(u.x, u.z),
          z: u.z,
          createdAt: -1,
          color: getPaletteHex('tech-cyan'),
        });
        onHudPulse?.();
      }
    }
  };

  const handlePropSelect = (e: ThreeEvent<PointerEvent>, propId: string) => {
    e.stopPropagation();
    onSelectEntity?.({ kind: 'prop', id: propId });
  };

  const handlePropContext = (e: ThreeEvent<MouseEvent>, propId: string) => {
    e.stopPropagation();
    e.nativeEvent.preventDefault();
    if (selected?.kind === 'unit') {
      const ok = sim.commandInteractProp(selected.id, propId);
      const p = sim.getProp(propId);
      if (ok && p) {
        pulsesRef.current.push({
          x: p.x,
          y: sampleWorldHeight(p.x, p.z),
          z: p.z,
          createdAt: -1,
          color: getPaletteHex('safety-amber'),
        });
        onHudPulse?.();
      }
    } else {
      sim.togglePropActive(propId);
      onHudPulse?.();
    }
  };

  const resourceGltf = gltfsByAsset.get('p3-resource-props-kit');
  const toolsGltf = gltfsByAsset.get('p3-tools-equipment-kit');

  return (
    <group name="reboot_living_world_sandbox">
      {/* Instanced Phase 2 pads + BatchedMesh building hulls & unified outline pass */}
      <primitive
        object={skirtInst}
        onPointerDown={(e: ThreeEvent<PointerEvent>) => {
          if (e.button === 0 && e.instanceId !== undefined && sim.buildings[e.instanceId]) {
            e.stopPropagation();
            onSelectEntity?.({ kind: 'building', id: sim.buildings[e.instanceId].id });
          }
        }}
        onContextMenu={(e: ThreeEvent<MouseEvent>) => {
          if (e.instanceId !== undefined && sim.buildings[e.instanceId]) {
            handleBuildingContext(e, sim.buildings[e.instanceId].id);
          }
        }}
      />
      {instancedGroups.map((g) => {
        const tmpl = buildingTemplates.get(g.url);
        return (
          <group key={g.url} name={`bld_group_${g.url.split('/').pop() ?? 'b'}`}>
            {g.staticMeshes.map((m, idx) => (
              <primitive
                key={idx}
                object={m}
                onPointerDown={(e: ThreeEvent<PointerEvent>) => handleInstancedBuildingClick(e, g.entries)}
                onContextMenu={(e: ThreeEvent<MouseEvent>) => {
                  if (e.instanceId !== undefined && g.entries[e.instanceId]) {
                    handleBuildingContext(e, g.entries[e.instanceId].b.id);
                  }
                }}
              />
            ))}
            {tmpl?.dynamicTemplate &&
              g.entries.map(({ b }) => (
                <LivingBuildingDynamic
                  key={b.id}
                  simBuilding={b}
                  gltf={g.gltf}
                  dynamicTemplate={tmpl.dynamicTemplate!}
                  qualityConfig={qualityConfig}
                  focusPosRef={activeFocusRef}
                  onSelect={(e, id) => {
                    e.stopPropagation();
                    onSelectEntity?.({ kind: 'building', id });
                  }}
                  onContextCommand={handleBuildingContext}
                />
              ))}
          </group>
        );
      })}
      <group
        ref={outlineGroupRef}
        name="reboot_building_outlines"
        visible={showOutline && qualityConfig.outlineScope !== 'none'}
      />

      {/* All 20 living characters across 16 distinct visual variants (with progressive Stage-2 fallback) */}
      {sim.units.map((u) => {
        const charGltf =
          gltfsByAsset.get(u.assetId) ??
          gltfsByAsset.get(u.assetId.includes('female') ? 'p3-survivor-female' : 'p3-worker-builder');
        if (!charGltf) return null;
        return (
          <LivingCharacterAgent
            key={u.id}
            unit={u}
            gltf={charGltf}
            resourceGltf={resourceGltf}
            toolsGltf={toolsGltf}
            showOutline={showOutline}
            qualityConfig={qualityConfig}
            focusPosRef={activeFocusRef}
            isSelected={selected?.kind === 'unit' && selected.id === u.id}
            onSelect={handleUnitSelect}
            onContextCommand={handleUnitContext}
          />
        );
      })}

      {/* All 5 moving, steering, loading vehicles & cargo carts */}
      {sim.vehicles.map((v) => {
        const vehGltf = gltfsByAsset.get(v.assetId);
        if (!vehGltf) return null;
        const driverGltf = v.driverAssetId
          ? (gltfsByAsset.get(v.driverAssetId) ?? gltfsByAsset.get('p3-worker-builder'))
          : undefined;
        return (
          <LivingVehicleAgent
            key={v.id}
            vehicle={v}
            gltf={vehGltf}
            driverGltf={driverGltf}
            cargoGltf={resourceGltf}
            qualityConfig={qualityConfig}
            focusPosRef={activeFocusRef}
            isSelected={selected?.kind === 'vehicle' && selected.id === v.id}
            onSelect={(e, id) => {
              e.stopPropagation();
              onSelectEntity?.({ kind: 'vehicle', id });
            }}
          />
        );
      })}

      {/* Interactive terminals, resource stockpiles, and floodlights */}
      {sim.props.map((p) => (
        <LivingPropEntity
          key={p.id}
          prop={p}
          gltf={gltfsByAsset.get(p.assetId)}
          focusPosRef={activeFocusRef}
          cullDist={qualityConfig.charCullDist + 20}
          isSelected={selected?.kind === 'prop' && selected.id === p.id}
          onSelect={handlePropSelect}
          onContextCommand={handlePropContext}
        />
      ))}

      {/* Single-draw-call pooled smoke/sparks/dust/holo VFX + selection & path overlays */}
      <LivingWorldVfx
        sim={sim}
        pulsesRef={pulsesRef}
        selected={selected}
        maxParticles={qualityConfig.maxParticles}
      />
    </group>
  );
}
