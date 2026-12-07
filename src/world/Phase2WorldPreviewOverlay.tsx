import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clone as cloneWithSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { configureMeshoptLoader } from '../render/gltfLoader';
import {
  applyRebootSurfaceStyle,
  buildSmoothSilhouetteGeometry,
  SHARED_SILHOUETTE_MAT,
} from '../render/outlines';
import { sampleWorldHeight } from './mapTerrain';
import { PHASE2_WORLD_PREVIEW_PLACEMENTS, type WorldBuildingPlacement } from './phase2Placements';

const MODEL_URLS = [...new Set(PHASE2_WORLD_PREVIEW_PLACEMENTS.map((placement) => placement.url))];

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

const BUILDING_TEMPLATE_CACHE = new WeakMap<THREE.Object3D, BuildingTemplate>();

function normalizeToFloatNonIndexed(srcGeo: THREE.BufferGeometry): THREE.BufferGeometry {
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
  if (uv) {
    out.setAttribute('uv', toF32(uv, 2));
  } else {
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  nonIndexed.dispose();
  return out;
}

function getMaterialSignature(mat: THREE.Material): string {
  if (!(mat instanceof THREE.MeshStandardMaterial)) {
    return `${mat.type}:${mat.uuid}`;
  }
  const c = mat.color.getHexString();
  const e = mat.emissive.getHexString();
  return [
    mat.type,
    c,
    e,
    mat.roughness.toFixed(2),
    mat.metalness.toFixed(2),
    mat.side,
    mat.transparent ? 1 : 0,
    mat.opacity.toFixed(2),
    mat.map?.uuid ?? '',
    mat.normalMap?.uuid ?? '',
    mat.roughnessMap?.uuid ?? '',
    mat.metalnessMap?.uuid ?? '',
    mat.emissiveMap?.uuid ?? '',
  ].join('|');
}

/**
 * Splits a Phase 2 building into:
 * 1. Deduplicated, merged `staticBatches` (instanced across every placement sharing this URL).
 * 2. Minimal `dynamicTemplate` retaining only animated nodes & gameplay sockets.
 */
function getBuildingTemplate(
  sourceScene: THREE.Object3D,
  animations: THREE.AnimationClip[],
): BuildingTemplate {
  const cached = BUILDING_TEMPLATE_CACHE.get(sourceScene);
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
      /^(socket_|anchor_|hologram_|fx_|arm_|radar_|fan_|bay_|crane_|dish_)/i.test(name);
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
    const sig = getMaterialSignature(mat);
    const baked = normalizeToFloatNonIndexed(obj.geometry);
    tmpMat.multiplyMatrices(invRoot, obj.matrixWorld);
    baked.applyMatrix4(tmpMat);
    let bucket = staticBuckets.get(sig);
    if (!bucket) {
      bucket = { mat, geos: [] };
      staticBuckets.set(sig, bucket);
    }
    bucket.geos.push(baked);
  });

  for (const m of staticToRemove) {
    m.parent?.remove(m);
  }

  let hasDynamicMesh = false;
  const pruneEmpty = (node: THREE.Object3D): boolean => {
    for (let i = node.children.length - 1; i >= 0; i--) {
      if (!pruneEmpty(node.children[i])) {
        node.remove(node.children[i]);
      }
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
      !isDoubleSided && radius >= 0.32 ? buildSmoothSilhouetteGeometry(merged, 0.022) : null;
    staticBatches.push({
      geometry: merged,
      silhouetteGeo,
      material: mat,
      castShadow: radius >= 0.45,
    });
  }

  const result: BuildingTemplate = {
    staticBatches,
    dynamicTemplate: hasDynamicMesh && work.children.length > 0 ? work : null,
  };
  BUILDING_TEMPLATE_CACHE.set(sourceScene, result);
  return result;
}

const SHARED_SKIRT_MAT = new THREE.MeshStandardMaterial({
  color: '#9E9789',
  roughness: 0.92,
  metalness: 0.0,
});
const SHARED_UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

function computePlacementGroundY(spec: WorldBuildingPlacement): number {
  const quarterTurn = (spec.rotYDeg ?? 0) % 180 === 90;
  const hw = (quarterTurn ? spec.padD : spec.padW) * 0.5;
  const hd = (quarterTurn ? spec.padW : spec.padD) * 0.5;
  return Math.max(
    sampleWorldHeight(spec.x, spec.z),
    sampleWorldHeight(spec.x - hw, spec.z - hd),
    sampleWorldHeight(spec.x + hw, spec.z - hd),
    sampleWorldHeight(spec.x - hw, spec.z + hd),
    sampleWorldHeight(spec.x + hw, spec.z + hd),
  );
}

function InstancedBuildingGroup({
  url,
  placements,
  gltf,
  showOutline,
}: {
  url: string;
  placements: Array<{ spec: WorldBuildingPlacement; groundY: number; matrix: THREE.Matrix4 }>;
  gltf: ReturnType<typeof useGLTF<string>>;
  showOutline: boolean;
}) {
  const template = useMemo(
    () => getBuildingTemplate(gltf.scene, gltf.animations ?? []),
    [gltf.scene, gltf.animations],
  );

  const staticMeshes = useMemo(() => {
    const out: THREE.InstancedMesh[] = [];
    for (const batch of template.staticBatches) {
      const main = new THREE.InstancedMesh(batch.geometry, batch.material, placements.length);
      for (let i = 0; i < placements.length; i++) {
        main.setMatrixAt(i, placements[i].matrix);
      }
      main.instanceMatrix.needsUpdate = true;
      main.castShadow = batch.castShadow;
      main.receiveShadow = true;
      main.computeBoundingSphere();
      out.push(main);

      if (showOutline && batch.silhouetteGeo) {
        const hull = new THREE.InstancedMesh(batch.silhouetteGeo, SHARED_SILHOUETTE_MAT, placements.length);
        for (let i = 0; i < placements.length; i++) {
          hull.setMatrixAt(i, placements[i].matrix);
        }
        hull.instanceMatrix.needsUpdate = true;
        hull.name = '__reboot_outline';
        hull.castShadow = false;
        hull.receiveShadow = false;
        hull.computeBoundingSphere();
        out.push(hull);
      }
    }
    return out;
  }, [template.staticBatches, placements, showOutline]);

  useEffect(() => {
    return () => {
      for (const m of staticMeshes) m.dispose();
    };
  }, [staticMeshes]);

  return (
    <group name={`instanced_${url.split('/').pop() ?? 'building'}`}>
      {staticMeshes.map((m, idx) => (
        <primitive key={idx} object={m} />
      ))}
      {template.dynamicTemplate &&
        placements.map(({ spec, groundY }) => (
          <PlacedPhase2Dynamic
            key={spec.id}
            spec={spec}
            groundY={groundY}
            dynamicTemplate={template.dynamicTemplate!}
            animations={gltf.animations ?? []}
            showOutline={showOutline}
          />
        ))}
    </group>
  );
}

function PlacedPhase2Dynamic({
  spec,
  groundY,
  dynamicTemplate,
  animations,
  showOutline,
}: {
  spec: WorldBuildingPlacement;
  groundY: number;
  dynamicTemplate: THREE.Group;
  animations: THREE.AnimationClip[];
  showOutline: boolean;
}) {
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const animAccumRef = useRef(0);
  const { camera } = useThree();

  const dynScene = useMemo(() => cloneWithSkeleton(dynamicTemplate) as THREE.Group, [dynamicTemplate]);
  useEffect(() => applyRebootSurfaceStyle(dynScene, showOutline), [dynScene, showOutline]);

  useEffect(() => {
    if (animations.length === 0) return;
    const mixer = new THREE.AnimationMixer(dynScene);
    for (const clip of animations) {
      mixer.clipAction(clip).play();
    }
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(dynScene);
      mixerRef.current = null;
    };
  }, [dynScene, animations]);

  useFrame((_, delta) => {
    const mixer = mixerRef.current;
    if (!mixer) return;
    const clamped = Math.min(delta, 0.05);
    const dx = spec.x - (camera.position.x - 160);
    const dz = spec.z - (camera.position.z - 160);
    if (dx * dx + dz * dz > 85 * 85) {
      animAccumRef.current += clamped;
      if (animAccumRef.current < 0.066) return;
      mixer.update(animAccumRef.current);
      animAccumRef.current = 0;
    } else {
      mixer.update(clamped);
    }
  });

  return (
    <group
      name={spec.id}
      position={[spec.x, groundY + 0.04, spec.z]}
      rotation={[0, ((spec.rotYDeg ?? 0) * Math.PI) / 180, 0]}
    >
      <primitive object={dynScene} />
    </group>
  );
}

export function Phase2WorldPreviewOverlay({ showOutline }: { showOutline: boolean }) {
  const models = useGLTF(MODEL_URLS, false, false, configureMeshoptLoader);

  const { groups, skirtInst } = useMemo(() => {
    const byUrl = new Map<
      string,
      Array<{ spec: WorldBuildingPlacement; groundY: number; matrix: THREE.Matrix4 }>
    >();
    const dummy = new THREE.Object3D();
    const skirts = new THREE.InstancedMesh(
      SHARED_UNIT_BOX,
      SHARED_SKIRT_MAT,
      PHASE2_WORLD_PREVIEW_PLACEMENTS.length,
    );

    PHASE2_WORLD_PREVIEW_PLACEMENTS.forEach((spec, idx) => {
      const groundY = computePlacementGroundY(spec);
      const rotRad = ((spec.rotYDeg ?? 0) * Math.PI) / 180;
      dummy.position.set(spec.x, groundY + 0.04, spec.z);
      dummy.rotation.set(0, rotRad, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      const matrix = dummy.matrix.clone();

      let list = byUrl.get(spec.url);
      if (!list) {
        list = [];
        byUrl.set(spec.url, list);
      }
      list.push({ spec, groundY, matrix });

      dummy.position.set(spec.x, groundY + 0.04 - 0.35, spec.z);
      dummy.rotation.set(0, rotRad, 0);
      dummy.scale.set(spec.padW, 0.72, spec.padD);
      dummy.updateMatrix();
      skirts.setMatrixAt(idx, dummy.matrix);
    });
    skirts.instanceMatrix.needsUpdate = true;
    skirts.receiveShadow = true;
    skirts.castShadow = false;
    skirts.computeBoundingSphere();

    return {
      groups: [...byUrl.entries()].map(([url, placements]) => ({
        url,
        placements,
        gltf: models[MODEL_URLS.indexOf(url)],
      })),
      skirtInst: skirts,
    };
  }, [models]);

  useEffect(() => {
    return () => {
      skirtInst.dispose();
    };
  }, [skirtInst]);

  return (
    <group name="phase2_wip_world_preview_overlay">
      <primitive object={skirtInst} />
      {groups.map((g) => (
        <InstancedBuildingGroup
          key={g.url}
          url={g.url}
          placements={g.placements}
          gltf={g.gltf}
          showOutline={showOutline}
        />
      ))}
    </group>
  );
}
