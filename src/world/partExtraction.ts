import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildSmoothSilhouetteGeometry } from '../render/outlines';

export interface ExtractedMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  silhouetteGeo: THREE.BufferGeometry | null;
}

export const WIND_TIME_UNIFORM = { value: 0 };
const WIND_PATCHED_MATS = new WeakSet<THREE.Material>();

function toNormalizedStaticGeo(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const nonIdx = source.index ? source.toNonIndexed() : source.clone();
  for (const attrName of ['position', 'normal', 'uv', 'color'] as const) {
    const attr = nonIdx.getAttribute(attrName);
    if (attr && (attr.itemSize > 3 || !(attr.array instanceof Float32Array))) {
      const targetSize = Math.min(3, attr.itemSize);
      const arr = new Float32Array(attr.count * targetSize);
      for (let i = 0; i < attr.count; i++) {
        const off = i * targetSize;
        arr[off] = attr.getX(i);
        if (targetSize > 1) arr[off + 1] = attr.getY(i);
        if (targetSize > 2) arr[off + 2] = attr.getZ(i);
      }
      nonIdx.setAttribute(attrName, new THREE.BufferAttribute(arr, targetSize));
    }
  }
  for (const key of Object.keys(nonIdx.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv' && key !== 'color') {
      nonIdx.deleteAttribute(key);
    }
  }
  const count = nonIdx.getAttribute('position').count;
  if (!nonIdx.getAttribute('normal')) nonIdx.computeVertexNormals();
  if (!nonIdx.getAttribute('uv')) {
    nonIdx.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  if (!nonIdx.getAttribute('color')) {
    const white = new Float32Array(count * 3);
    white.fill(1.0);
    nonIdx.setAttribute('color', new THREE.BufferAttribute(white, 3));
  }
  return nonIdx;
}

export function applyFoliageWindShader(mat: THREE.Material): void {
  if (WIND_PATCHED_MATS.has(mat) || !(mat instanceof THREE.MeshStandardMaterial)) return;
  WIND_PATCHED_MATS.add(mat);
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = WIND_TIME_UNIFORM;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWindTime;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_BATCHING
           vec3 instOrigin = vec3(batchingMatrix[3][0], batchingMatrix[3][1], batchingMatrix[3][2]);
           float swayMask = smoothstep(0.6, 3.2, position.y);
           float phase = instOrigin.x * 0.17 + instOrigin.z * 0.23;
           transformed.x += sin(uWindTime * 1.35 + phase) * 0.065 * swayMask;
           transformed.z += cos(uWindTime * 1.1 + phase * 1.3) * 0.045 * swayMask;
         #elif defined(USE_INSTANCING)
           vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
           float swayMask = smoothstep(0.6, 3.2, position.y);
           float phase = instOrigin.x * 0.17 + instOrigin.z * 0.23;
           transformed.x += sin(uWindTime * 1.35 + phase) * 0.065 * swayMask;
           transformed.z += cos(uWindTime * 1.1 + phase * 1.3) * 0.045 * swayMask;
         #endif`,
      );
  };
  mat.customProgramCacheKey = () => 'reboot-foliage-wind-v1';
  mat.needsUpdate = true;
}

export function extractPartMeshes(
  scene: THREE.Object3D,
  partName: string,
  outlineThickness: number,
): ExtractedMesh[] {
  const found = scene.getObjectByName(partName) ?? scene.getObjectByName(`Mesh_${partName}`);
  if (!found) return [];

  const clone = found.clone(true);
  clone.position.set(0, 0, 0);
  clone.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(clone);
  const offset = new THREE.Vector3();
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    offset.set(-center.x, -box.min.y, -center.z);
  }

  const buckets = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[] }>();
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat) return;
      const g = toNormalizedStaticGeo(obj.geometry);
      g.applyMatrix4(obj.matrixWorld);
      g.translate(offset.x, offset.y, offset.z);
      let bucket = buckets.get(mat.uuid);
      if (!bucket) {
        bucket = { mat, geos: [] };
        buckets.set(mat.uuid, bucket);
      }
      bucket.geos.push(g);
    }
  });

  const meshes: ExtractedMesh[] = [];
  for (const { mat, geos } of buckets.values()) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    if (geos.length > 1) geos.forEach((g) => g.dispose());
    if (!merged) continue;
    const stdMat = mat as THREE.MeshStandardMaterial;
    const isFoliageOrGrass = Boolean(
      stdMat &&
        (stdMat.side === THREE.DoubleSide ||
          stdMat.alphaTest > 0 ||
          stdMat.transparent ||
          /leaves|foliage|canopy|grass/i.test(stdMat.name ?? '')),
    );
    if (isFoliageOrGrass) {
      applyFoliageWindShader(mat);
    }
    const silhouetteGeo =
      !isFoliageOrGrass && outlineThickness > 0
        ? buildSmoothSilhouetteGeometry(merged, outlineThickness)
        : null;

    meshes.push({ geometry: merged, material: mat, silhouetteGeo });
  }
  return meshes;
}
