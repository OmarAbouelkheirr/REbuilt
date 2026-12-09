import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { configureMeshoptLoader } from '../render/gltfLoader';
import { buildSmoothSilhouetteGeometry, SHARED_SILHOUETTE_MAT } from '../render/outlines';
import { GRAPHICS_PRESETS, type GraphicsQualityConfig } from '../style/graphicsPresets';
import { STYLE_TOKENS } from '../style/tokens';
import { GrayboxSettlementOverlay } from './GrayboxSettlementOverlay';
import { Phase2WorldPreviewOverlay } from './Phase2WorldPreviewOverlay';
import { Phase3WorldPreviewOverlay } from './Phase3WorldPreviewOverlay';
import { LivingWorldScene, type SelectedEntityRef } from './LivingWorldScene';
import type { LivingWorldSim } from '../sim/sandboxWorld';
import type { CatalogAsset } from '../previewer/types';
import {
  fbm,
  generateWorldPlacements,
  HIGHWAY_SAMPLES,
  HIGHWAY_WIDTH,
  sampleHighwayDistance,
  sampleRegions,
  sampleTrailDistance,
  sampleWorldHeight,
  sampleWorldSlope,
  WORLD_SIZE,
  type WorldPlacement,
} from './mapTerrain';

interface ExtractedMesh {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  silhouetteGeo: THREE.BufferGeometry | null;
}

export interface GroundEvents {
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onPointerMove?: (e: ThreeEvent<PointerEvent>) => void;
  onContextMenu?: (e: ThreeEvent<MouseEvent>) => void;
}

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

const WIND_TIME_UNIFORM = { value: 0 };
const WIND_PATCHED_MATS = new WeakSet<THREE.Material>();

function WorldWindUpdater() {
  useFrame((_, delta) => {
    WIND_TIME_UNIFORM.value += Math.min(delta, 0.05);
  });
  return null;
}

function applyFoliageWindShader(mat: THREE.Material): void {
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

function extractPartMeshes(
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

  // Merge sub-primitives sharing the exact same material so each part issues minimum draw calls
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

/**
 * Continuous 560x560m (300x300 grid) sculpted RTS terrain with:
 * - High-res 1024x1024 hand-painted PBR ground & cliff textures
 * - World-space Tri-Planar Stratified Limestone Cliff projection on steep faces (zero UV stretching!)
 * - Clean intentional ground transitions (zero random meaningless dirt blotches inside buildable meadows!)
 * - Dual wheel-rut wear along natural dirt settlement roads + dusty highway shoulders
 * - Baked contact-shadow ambient occlusion beneath forest groves & monumental geological landmarks
 */
function WorldTerrainMesh({
  placements,
  qualityConfig,
  onGroundLeftClick,
  onGroundRightClick,
  groundEvents,
}: {
  placements: WorldPlacement[];
  qualityConfig: GraphicsQualityConfig;
  onGroundLeftClick?: () => void;
  onGroundRightClick?: (e: ThreeEvent<MouseEvent>) => void;
  groundEvents?: GroundEvents;
}) {
  const [grassMap, patchyMap, dirtMap, gravelMap, cliffMap, cityMap, grassNormal] = useTexture([
    '/textures/phase-1/ground-materials/grass-olive-albedo.png',
    '/textures/phase-1/ground-materials/grass-dirt-patchy-albedo.png',
    '/textures/phase-1/ground-materials/dirt-sandy-albedo.png',
    '/textures/phase-1/ground-materials/gravel-earth-grey-albedo.png',
    '/textures/phase-1/ground-materials/cliff-strata-rock-albedo.png',
    '/textures/phase-1/ground-materials/asphalt-old-city-albedo.png',
    '/textures/phase-1/ground-materials/grass-olive-normal.png',
  ]);
  const meshRef = useRef<THREE.Mesh | null>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (const tex of [grassMap, patchyMap, dirtMap, gravelMap, cliffMap, cityMap, grassNormal]) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = qualityConfig.anisotropy;
      tex.needsUpdate = true;
    }
    for (const tex of [grassMap, patchyMap, dirtMap, gravelMap, cliffMap, cityMap]) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    grassNormal.repeat.set(74, 74);

    const SEGMENTS = qualityConfig.terrainSegments;
    const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.getAttribute('position');
    const splatA = new Float32Array(pos.count * 3);
    const splatB = new Float32Array(pos.count * 3);

    const anchors = placements.filter((p) => p.kit !== 'veg' && p.kit !== 'roadside');

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleWorldHeight(x, z);
      pos.setY(i, y);

      const n = fbm(x * 1.1 + 31, z * 1.1 - 19);
      const nFine = fbm(x * 2.4 - 17, z * 2.4 + 43);
      const reg = sampleRegions(x, z);
      const slope = sampleWorldSlope(x, z);

      // Intentional worn dirt roads with feathered shoulders + dusty highway embankments
      const dTrail = sampleTrailDistance(x, z);
      const dHwy = sampleHighwayDistance(x, z);
      const trailW = THREE.MathUtils.clamp(1 - (dTrail - 1.25) / 2.8, 0, 1);
      const trailSmooth = trailW * trailW * (3 - 2 * trailW);
      const trailHalo = THREE.MathUtils.clamp(1 - (dTrail - 2.8) / 4.4, 0, 1);
      const hwyShoulder = THREE.MathUtils.clamp(1 - (dHwy - (HIGHWAY_WIDTH * 0.5 + 0.6)) / 4.2, 0, 1);

      // Subtle dual wheel-track wear inside dirt settlement roads
      const rutFactor =
        dTrail > 0.45 && dTrail < 2.0 ? 1 - Math.sin(((dTrail - 0.45) / 1.55) * Math.PI) * 0.085 : 1.0;

      // Keep buildable meadows clean & purposeful — NO meaningless random dirt blotches!
      const slopeSoil = THREE.MathUtils.clamp((slope - 0.17) * 1.15, 0, 0.46);
      const dirtWeight = Math.min(
        1,
        Math.max(trailSmooth, hwyShoulder * 0.86, reg.industrialBasin * 0.74, slopeSoil),
      );

      // Gentle painterly dry-meadow tonal breakup (stronger along road edges & industrial rims, restrained in build zones)
      const patchyWeight = THREE.MathUtils.clamp(
        (n - 0.42) * 1.35 * (1 - reg.centralValley * 0.35) +
          (nFine - 0.5) * 0.25 +
          trailHalo * 0.68 +
          hwyShoulder * 0.62 +
          reg.industrialBasin * 0.38,
        0,
        0.88,
      );

      // Contact-shadow AO beneath woodland groves & geological landmarks
      let ao = 1.0;
      for (let k = 0; k < anchors.length; k++) {
        const a = anchors[k];
        const r =
          a.kit === 'geoLandmarks'
            ? a.scale * 3.8
            : a.scale > 2.2
              ? a.scale * 2.1
              : a.kit === 'natureTrees'
                ? a.scale * 2.9
                : a.scale * 1.7;
        const dx = x - a.x;
        const dz = z - a.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < r * r) {
          const t = 1 - Math.sqrt(d2) / r;
          ao = Math.min(ao, 1 - t * t * 0.28);
        }
      }

      // Richer depth contrast between canyon depths, sunny valleys, and alpine mountain ridges
      const elevTone = THREE.MathUtils.clamp(0.94 + y * 0.007, 0.85, 1.08);

      splatA[i * 3] = dirtWeight;
      splatA[i * 3 + 1] = patchyWeight;
      splatA[i * 3 + 2] = ao * rutFactor * elevTone * (0.93 + n * 0.14);

      splatB[i * 3] = reg.oldCityTerrace;
      splatB[i * 3 + 1] = reg.dryGorge;
      splatB[i * 3 + 2] = reg.industrialBasin;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(splatA, 3));
    geo.setAttribute('aBiome', new THREE.BufferAttribute(splatB, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: STYLE_TOKENS.materials['matte-terrain'].roughness,
      metalness: 0,
      map: grassMap,
      normalMap: qualityConfig.terrainNormalMap ? grassNormal : null,
      normalScale: new THREE.Vector2(0.46, 0.46),
      vertexColors: true,
    });

    const macroMixCode = qualityConfig.terrainMacroBlend;

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassMap = { value: grassMap };
      shader.uniforms.uPatchyMap = { value: patchyMap };
      shader.uniforms.uDirtMap = { value: dirtMap };
      shader.uniforms.uGravelMap = { value: gravelMap };
      shader.uniforms.uCliffMap = { value: cliffMap };
      shader.uniforms.uCityMap = { value: cityMap };

      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           attribute vec3 aBiome;
           varying vec3 vWorldPos;
           varying vec3 vWorldNorm;
           varying vec3 vSplatA;
           varying vec3 vSplatB;`,
        )
        .replace(
          '#include <color_vertex>',
          `vSplatA = color.rgb;
           vSplatB = aBiome;`,
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>
           vWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
           vWorldNorm = normalize(mat3(modelMatrix) * objectNormal);`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform sampler2D uGrassMap;
           uniform sampler2D uPatchyMap;
           uniform sampler2D uDirtMap;
           uniform sampler2D uGravelMap;
           uniform sampler2D uCliffMap;
           uniform sampler2D uCityMap;
           varying vec3 vWorldPos;
           varying vec3 vWorldNorm;
           varying vec3 vSplatA;
           varying vec3 vSplatB;`,
        )
        .replace('#include <color_fragment>', `/* biome splats carried in vSplatA / vSplatB */`)
        .replace(
          '#include <map_fragment>',
          `vec2 uvD = vWorldPos.xz * 0.125;
           ${macroMixCode ? 'vec2 uvM = vWorldPos.xz * 0.025 + vec2(0.37, 0.19);' : ''}

           vec3 grassCol = ${
             macroMixCode
               ? 'mix(texture2D(uGrassMap, uvD).rgb, texture2D(uGrassMap, uvM).rgb, 0.28)'
               : 'texture2D(uGrassMap, uvD).rgb'
           };
           vec3 ground = grassCol;

           float patchyMix = vSplatA.g * 0.74;
           if (patchyMix > 0.01) {
             vec3 patchyCol = ${
               macroMixCode
                 ? 'mix(texture2D(uPatchyMap, uvD * 0.88).rgb, texture2D(uPatchyMap, uvM).rgb, 0.30)'
                 : 'texture2D(uPatchyMap, uvD * 0.88).rgb'
             };
             ground = mix(ground, patchyCol, patchyMix);
           }

           float dirtMix = smoothstep(0.08, 0.86, vSplatA.r);
           if (dirtMix > 0.01) {
             vec3 dirtCol = ${
               macroMixCode
                 ? 'mix(texture2D(uDirtMap, uvD * 1.02).rgb, texture2D(uDirtMap, uvM).rgb, 0.28)'
                 : 'texture2D(uDirtMap, uvD * 1.02).rgb'
             };
             ground = mix(ground, dirtCol, dirtMix);
           }

           float cityMix = smoothstep(0.18, 0.85, vSplatB.x);
           if (cityMix > 0.01) {
             vec3 cityCol = texture2D(uCityMap, uvD * 0.94).rgb;
             ground = mix(ground, cityCol, cityMix);
           }

           float talusMask = smoothstep(0.952, 0.83, vWorldNorm.y) * 0.65;
           float gorgeMix = smoothstep(0.15, 0.82, vSplatB.y);
           if (gorgeMix > 0.01 || talusMask > 0.01) {
             vec3 gravelCol = texture2D(uGravelMap, uvD * 1.15).rgb;
             if (gorgeMix > 0.01) ground = mix(ground, gravelCol, gorgeMix);
             if (talusMask > 0.01) ground = mix(ground, gravelCol, talusMask);
           }

           float cliffMask = smoothstep(0.90, 0.68, vWorldNorm.y);
           if (cliffMask > 0.01) {
             vec3 an = abs(vWorldNorm);
             float wX = an.x / max(0.001, an.x + an.z);
             vec2 uvCliffX = vec2(vWorldPos.z * 0.052, vWorldPos.y * 0.112);
             vec2 uvCliffZ = vec2(vWorldPos.x * 0.052, vWorldPos.y * 0.112);
             vec3 cliffCol = mix(texture2D(uCliffMap, uvCliffZ).rgb, texture2D(uCliffMap, uvCliffX).rgb, wX);
             ground = mix(ground, cliffCol, cliffMask);
           }

           diffuseColor.rgb *= ground * vSplatA.b;`,
        );
    };
    mat.customProgramCacheKey = () => `reboot-world-triplanar-cliff-v6-${macroMixCode ? 'hi' : 'lo'}`;

    const prevGeo = mesh.geometry;
    const prevMat = mesh.material;
    mesh.geometry = geo;
    mesh.material = mat;
    if (prevGeo && prevGeo !== EMPTY_PLACEHOLDER_GEO) prevGeo.dispose();
    if (prevMat && !Array.isArray(prevMat) && prevMat !== EMPTY_PLACEHOLDER_MAT) prevMat.dispose();

    return () => {
      mesh.geometry = EMPTY_PLACEHOLDER_GEO;
      mesh.material = EMPTY_PLACEHOLDER_MAT;
      geo.dispose();
      mat.dispose();
    };
  }, [
    grassMap,
    patchyMap,
    dirtMap,
    gravelMap,
    cliffMap,
    cityMap,
    grassNormal,
    placements,
    qualityConfig.anisotropy,
    qualityConfig.terrainSegments,
    qualityConfig.terrainNormalMap,
    qualityConfig.terrainMacroBlend,
  ]);

  return (
    <mesh
      ref={meshRef}
      geometry={EMPTY_PLACEHOLDER_GEO}
      material={EMPTY_PLACEHOLDER_MAT}
      receiveShadow
      onPointerMove={groundEvents?.onPointerMove}
      onClick={(e) => groundEvents?.onClick?.(e)}
      onPointerDown={(e) => {
        groundEvents?.onPointerDown?.(e);
        if (e.button === 0) onGroundLeftClick?.();
      }}
      onContextMenu={(e) => {
        groundEvents?.onContextMenu?.(e);
        onGroundRightClick?.(e);
      }}
    />
  );
}

/** Terrain-conforming Pre-Collapse 2-Lane Asphalt Highway Ribbon spanning edge-to-edge across the 560m map */
const EMPTY_PLACEHOLDER_GEO = new THREE.BufferGeometry();
const EMPTY_PLACEHOLDER_MAT = new THREE.MeshBasicMaterial();

function PreCollapseHighwayRibbon({
  qualityConfig,
  onGroundLeftClick,
  onGroundRightClick,
  groundEvents,
}: {
  qualityConfig: GraphicsQualityConfig;
  onGroundLeftClick?: () => void;
  onGroundRightClick?: (e: ThreeEvent<MouseEvent>) => void;
  groundEvents?: GroundEvents;
}) {
  const [albedo, normal, roughness] = useTexture([
    '/textures/phase-1/ground-materials/highway-asphalt-albedo.png',
    '/textures/phase-1/ground-materials/highway-asphalt-normal.png',
    '/textures/phase-1/ground-materials/highway-asphalt-roughness.png',
  ]);
  const meshRef = useRef<THREE.Mesh | null>(null);

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    for (const tex of [albedo, normal, roughness]) {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = Math.min(8, qualityConfig.anisotropy * 2);
      tex.needsUpdate = true;
    }
    albedo.colorSpace = THREE.SRGBColorSpace;

    const pts = HIGHWAY_SAMPLES;
    const halfW = HIGHWAY_WIDTH * 0.5;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let accumLen = 0;

    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i];
      const [px, pz] = pts[Math.max(0, i - 1)];
      const [nx, nz] = pts[Math.min(pts.length - 1, i + 1)];
      const tx = nx - px;
      const tz = nz - pz;
      const tLen = Math.hypot(tx, tz) || 1;
      const rx = -tz / tLen;
      const rz = tx / tLen;

      if (i > 0) accumLen += Math.hypot(x - px, z - pz);
      const vCoord = accumLen / 12.0;

      const offsets = [-halfW - 0.72, -halfW, halfW, halfW + 0.72];
      const uVals = [0.0, 0.08, 0.92, 1.0];
      const yLifts = [-0.05, 0.1, 0.1, -0.05];

      for (let s = 0; s < 4; s++) {
        const vx = x + rx * offsets[s];
        const vz = z + rz * offsets[s];
        const vy = sampleWorldHeight(vx, vz) + yLifts[s];
        positions.push(vx, vy, vz);
        uvs.push(uVals[s], vCoord);
      }

      if (i < pts.length - 1) {
        const row0 = i * 4;
        const row1 = (i + 1) * 4;
        for (let s = 0; s < 3; s++) {
          indices.push(row0 + s, row0 + s + 1, row1 + s);
          indices.push(row0 + s + 1, row1 + s + 1, row1 + s);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: albedo,
      normalMap: qualityConfig.terrainNormalMap ? normal : null,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: qualityConfig.terrainNormalMap ? roughness : null,
      roughness: 0.92,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    mesh.geometry = geo;
    mesh.material = mat;

    return () => {
      mesh.geometry = EMPTY_PLACEHOLDER_GEO;
      mesh.material = EMPTY_PLACEHOLDER_MAT;
      geo.dispose();
      mat.dispose();
    };
  }, [albedo, normal, roughness, qualityConfig.anisotropy, qualityConfig.terrainNormalMap]);

  return (
    <mesh
      ref={meshRef}
      geometry={EMPTY_PLACEHOLDER_GEO}
      material={EMPTY_PLACEHOLDER_MAT}
      receiveShadow
      name="pre_collapse_highway"
      onPointerMove={groundEvents?.onPointerMove}
      onClick={(e) => groundEvents?.onClick?.(e)}
      onPointerDown={(e) => {
        groundEvents?.onPointerDown?.(e);
        if (e.button === 0) onGroundLeftClick?.();
      }}
      onContextMenu={(e) => {
        groundEvents?.onContextMenu?.(e);
        onGroundRightClick?.(e);
      }}
    />
  );
}

function BatchedWorldEnvironment({
  grouped,
  kitNames,
  models,
  showOutline,
  qualityConfig,
  focusPosRef,
}: {
  grouped: Array<{ kit: WorldPlacement['kit']; part: string; list: WorldPlacement[] }>;
  kitNames: Array<WorldPlacement['kit']>;
  models: Array<{ scene: THREE.Group }>;
  showOutline: boolean;
  qualityConfig: GraphicsQualityConfig;
  focusPosRef: React.MutableRefObject<THREE.Vector3>;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const outlineBatchRef = useRef<THREE.BatchedMesh | null>(null);
  const instanceRecordsRef = useRef<
    Array<{
      batch: THREE.BatchedMesh;
      id: number;
      x: number;
      z: number;
      isSmallScrub: boolean;
    }>
  >([]);
  const lastCullRef = useRef<{ x: number; z: number; cullDist: number; scrubDist: number }>({
    x: 99999,
    z: 99999,
    cullDist: -1,
    scrubDist: -1,
  });

  useLayoutEffect(() => {
    const grp = groupRef.current;
    if (!grp) return;

    const extractedMap = new Map<string, ExtractedMesh[]>();
    const scenes = new Map(kitNames.map((kit, index) => [kit, models[index].scene]));
    for (const g of grouped) {
      const key = `${g.kit}:${g.part}`;
      const isLowScrubOrTinyRock =
        g.kit === 'veg' || g.kit === 'roadside' || /Bush|shrub|Rock_Small|Pebble|Sapling/i.test(g.part);
      const thickness = isLowScrubOrTinyRock
        ? 0
        : g.kit === 'rocks' || g.kit === 'natureRocks' || g.kit === 'geoLandmarks'
          ? 0.032
          : 0.024;
      const scene = scenes.get(g.kit);
      if (scene) extractedMap.set(key, extractPartMeshes(scene, g.part, thickness));
    }

    interface ItemPlacement {
      mesh: ExtractedMesh;
      p: WorldPlacement;
      isSmallScrub: boolean;
      castShadow: boolean;
      receiveShadow: boolean;
    }

    const byBucket = new Map<
      string,
      { material: THREE.Material; castShadow: boolean; receiveShadow: boolean; items: ItemPlacement[] }
    >();
    const outlineItems: ItemPlacement[] = [];

    for (const g of grouped) {
      const key = `${g.kit}:${g.part}`;
      const meshes = extractedMap.get(key);
      if (!meshes?.length) continue;
      const isSmallScrub = g.kit === 'veg' || /Pebble|Rock_Small|Bush/i.test(g.part);
      const castShadow = !isSmallScrub && g.kit !== 'roadside';
      const receiveShadow = g.kit !== 'veg';

      for (const m of meshes) {
        const bKey = `${m.material.uuid}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
        let bucket = byBucket.get(bKey);
        if (!bucket) {
          bucket = { material: m.material, castShadow, receiveShadow, items: [] };
          byBucket.set(bKey, bucket);
        }
        for (const p of g.list) {
          const item: ItemPlacement = { mesh: m, p, isSmallScrub, castShadow, receiveShadow };
          bucket.items.push(item);
          if (m.silhouetteGeo) outlineItems.push(item);
        }
      }
    }

    const dummy = new THREE.Object3D();
    const batches: THREE.BatchedMesh[] = [];
    const records: Array<{
      batch: THREE.BatchedMesh;
      id: number;
      x: number;
      z: number;
      isSmallScrub: boolean;
    }> = [];

    for (const bucket of byBucket.values()) {
      if (bucket.items.length === 0) continue;
      const geoMap = new Map<THREE.BufferGeometry, number>();
      let totalVerts = 0;
      for (const item of bucket.items) {
        if (!geoMap.has(item.mesh.geometry)) {
          geoMap.set(item.mesh.geometry, -1);
          totalVerts += item.mesh.geometry.getAttribute('position').count;
        }
      }
      const batch = new THREE.BatchedMesh(bucket.items.length, totalVerts, 0, bucket.material);
      batch.castShadow = bucket.castShadow;
      batch.receiveShadow = bucket.receiveShadow;
      batch.perObjectFrustumCulled = true;
      batch.sortObjects = false;

      for (const geo of geoMap.keys()) {
        geoMap.set(geo, batch.addGeometry(geo));
      }
      for (const item of bucket.items) {
        const gId = geoMap.get(item.mesh.geometry)!;
        const instId = batch.addInstance(gId);
        dummy.position.set(item.p.x, item.p.y, item.p.z);
        dummy.rotation.set(0, item.p.rotY, 0);
        dummy.scale.setScalar(item.p.scale);
        dummy.updateMatrix();
        batch.setMatrixAt(instId, dummy.matrix);
        records.push({ batch, id: instId, x: item.p.x, z: item.p.z, isSmallScrub: item.isSmallScrub });
      }
      batch.computeBoundingBox();
      batch.computeBoundingSphere();
      batches.push(batch);
    }

    let outBatch: THREE.BatchedMesh | null = null;
    if (outlineItems.length > 0) {
      const geoMap = new Map<THREE.BufferGeometry, number>();
      let totalVerts = 0;
      for (const item of outlineItems) {
        const sGeo = item.mesh.silhouetteGeo!;
        if (!geoMap.has(sGeo)) {
          geoMap.set(sGeo, -1);
          totalVerts += sGeo.getAttribute('position').count;
        }
      }
      outBatch = new THREE.BatchedMesh(outlineItems.length, totalVerts, 0, SHARED_SILHOUETTE_MAT);
      outBatch.name = '__reboot_outline';
      outBatch.castShadow = false;
      outBatch.receiveShadow = false;
      outBatch.perObjectFrustumCulled = true;
      outBatch.sortObjects = false;

      for (const geo of geoMap.keys()) {
        geoMap.set(geo, outBatch.addGeometry(geo));
      }
      for (const item of outlineItems) {
        const gId = geoMap.get(item.mesh.silhouetteGeo!)!;
        const instId = outBatch.addInstance(gId);
        dummy.position.set(item.p.x, item.p.y, item.p.z);
        dummy.rotation.set(0, item.p.rotY, 0);
        dummy.scale.setScalar(item.p.scale);
        dummy.updateMatrix();
        outBatch.setMatrixAt(instId, dummy.matrix);
        records.push({
          batch: outBatch,
          id: instId,
          x: item.p.x,
          z: item.p.z,
          isSmallScrub: item.isSmallScrub,
        });
      }
      outBatch.computeBoundingBox();
      outBatch.computeBoundingSphere();
    }

    // BatchedMesh copied geometry buffers internally; dispose temporary extracted main geometries safely
    for (const meshes of extractedMap.values()) {
      for (const m of meshes) m.geometry.dispose();
    }

    for (const b of batches) grp.add(b);
    if (outBatch) grp.add(outBatch);
    outlineBatchRef.current = outBatch;
    instanceRecordsRef.current = records;
    lastCullRef.current.x = 99999;

    return () => {
      outlineBatchRef.current = null;
      instanceRecordsRef.current = [];
      for (const b of batches) {
        grp.remove(b);
        b.dispose();
      }
      if (outBatch) {
        grp.remove(outBatch);
        outBatch.dispose();
      }
    };
  }, [grouped, kitNames, models]);

  useFrame(() => {
    const outlineBatch = outlineBatchRef.current;
    if (outlineBatch) {
      outlineBatch.visible = showOutline && qualityConfig.outlineScope === 'all';
    }
    const instanceRecords = instanceRecordsRef.current;
    if (instanceRecords.length === 0) return;

    const fx = focusPosRef.current.x;
    const fz = focusPosRef.current.z;
    const cullDist = qualityConfig.foliageCullDist;
    const scrubDist = qualityConfig.foliageLod1Dist * 0.92;
    const prev = lastCullRef.current;
    const movedSq = (fx - prev.x) * (fx - prev.x) + (fz - prev.z) * (fz - prev.z);
    if (movedSq < 36 && prev.cullDist === cullDist && prev.scrubDist === scrubDist) return;

    prev.x = fx;
    prev.z = fz;
    prev.cullDist = cullDist;
    prev.scrubDist = scrubDist;
    const cullSq = cullDist * cullDist;
    const scrubSq = scrubDist * scrubDist;

    for (let i = 0; i < instanceRecords.length; i++) {
      const r = instanceRecords[i];
      const dx = r.x - fx;
      const dz = r.z - fz;
      const limitSq = r.isSmallScrub ? scrubSq : cullSq;
      r.batch.setVisibleAt(r.id, dx * dx + dz * dz <= limitSq);
    }
  });

  return <group ref={groupRef} name="reboot_world_batched_props" />;
}

export function RebootWorldMap({
  showOutline,
  qualityConfig = GRAPHICS_PRESETS.high,
  focusPosRef,
  showGraybox = false,
  showLivingWorld = false,
  showPhase2Preview = false,
  showPhase3Preview = false,
  catalogAssets,
  showReferenceCandidates = false,
  approvedLandmarks = false,
  approvedRoadside = false,
  natureTreesUrl,
  natureRocksUrl,
  selectedEntity = null,
  onSelectEntity,
  onSimReady,
  onHudPulse,
  groundEvents,
}: {
  showOutline: boolean;
  qualityConfig?: GraphicsQualityConfig;
  focusPosRef?: React.MutableRefObject<THREE.Vector3>;
  showGraybox?: boolean;
  showLivingWorld?: boolean;
  showPhase2Preview?: boolean;
  showPhase3Preview?: boolean;
  catalogAssets?: CatalogAsset[];
  showReferenceCandidates?: boolean;
  approvedLandmarks?: boolean;
  approvedRoadside?: boolean;
  natureTreesUrl?: string;
  natureRocksUrl?: string;
  selectedEntity?: SelectedEntityRef | null;
  onSelectEntity?: (sel: SelectedEntityRef | null) => void;
  onSimReady?: (sim: LivingWorldSim) => void;
  onHudPulse?: () => void;
  /** Pointer events on the terrain and highway, used by the game for orders and placement. */
  groundEvents?: GroundEvents;
}) {
  const fallbackFocusRef = useRef(new THREE.Vector3(0, 0, 0));
  const activeFocusRef = focusPosRef ?? fallbackFocusRef;
  const groundContextHandlerRef = useRef<((x: number, z: number, shiftKey: boolean) => void) | null>(null);
  const includeLandmarks = approvedLandmarks || showReferenceCandidates;
  const includeRoadside = approvedRoadside || showReferenceCandidates;
  const kits = useMemo(
    () =>
      ({
        rocks: '/models/wip-p1-rocks-earth-details.glb',
        natureRocks: natureRocksUrl ?? '/models/p1-nature-rocks-kit.glb',
        natureTrees: natureTreesUrl ?? '/models/p1-nature-trees-kit.glb',
        veg: '/models/wip-p1-low-vegetation-details.glb',
        ...(includeLandmarks ? { geoLandmarks: '/models/wip-p1-geological-landmarks.glb' } : {}),
        ...(includeRoadside ? { roadside: '/models/wip-p1-roadside-infrastructure.glb' } : {}),
      }) satisfies Partial<Record<WorldPlacement['kit'], string>>,
    [includeLandmarks, includeRoadside, natureTreesUrl, natureRocksUrl],
  );
  const kitNames = useMemo(() => Object.keys(kits) as Array<keyof typeof kits>, [kits]);
  const models = useGLTF(Object.values(kits), false, false, configureMeshoptLoader);
  const placements = useMemo(
    () =>
      generateWorldPlacements().filter(
        (placement) =>
          (includeLandmarks || placement.kit !== 'geoLandmarks') &&
          (includeRoadside || placement.kit !== 'roadside'),
      ),
    [includeLandmarks, includeRoadside],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, { kit: WorldPlacement['kit']; part: string; list: WorldPlacement[] }>();
    for (const p of placements) {
      const key = `${p.kit}:${p.part}`;
      let g = map.get(key);
      if (!g) {
        g = { kit: p.kit, part: p.part, list: [] };
        map.set(key, g);
      }
      g.list.push(p);
    }
    return [...map.values()];
  }, [placements]);

  const handleTerrainRightClick = (e: ThreeEvent<MouseEvent>) => {
    if (!showLivingWorld || !groundContextHandlerRef.current) return;
    e.stopPropagation();
    e.nativeEvent.preventDefault();
    groundContextHandlerRef.current(e.point.x, e.point.z, e.nativeEvent.shiftKey);
  };

  const handleTerrainLeftClick = () => {
    if (showLivingWorld && onSelectEntity) {
      onSelectEntity(null);
    }
  };

  return (
    <group name="reboot_world_map">
      <WorldWindUpdater />
      <WorldTerrainMesh
        placements={placements}
        qualityConfig={qualityConfig}
        onGroundLeftClick={handleTerrainLeftClick}
        onGroundRightClick={handleTerrainRightClick}
        groundEvents={groundEvents}
      />
      <PreCollapseHighwayRibbon
        qualityConfig={qualityConfig}
        onGroundLeftClick={handleTerrainLeftClick}
        onGroundRightClick={handleTerrainRightClick}
        groundEvents={groundEvents}
      />
      <BatchedWorldEnvironment
        grouped={grouped}
        kitNames={kitNames}
        models={models}
        showOutline={showOutline}
        qualityConfig={qualityConfig}
        focusPosRef={activeFocusRef}
      />
      {showGraybox && !showLivingWorld && !showPhase2Preview && !showPhase3Preview && (
        <GrayboxSettlementOverlay />
      )}
      {showLivingWorld && catalogAssets && (
        <Suspense fallback={null}>
          <LivingWorldScene
            catalogAssets={catalogAssets}
            showOutline={showOutline}
            qualityConfig={qualityConfig}
            focusPosRef={activeFocusRef}
            selected={selectedEntity}
            onSelectEntity={onSelectEntity}
            onSimReady={onSimReady}
            onHudPulse={onHudPulse}
            groundContextHandlerRef={groundContextHandlerRef}
          />
        </Suspense>
      )}
      {!showLivingWorld && (showPhase2Preview || showPhase3Preview) && (
        <Suspense fallback={null}>
          <Phase2WorldPreviewOverlay showOutline={showOutline} />
        </Suspense>
      )}
      {!showLivingWorld && showPhase3Preview && catalogAssets && (
        <Suspense fallback={null}>
          <Phase3WorldPreviewOverlay catalogAssets={catalogAssets} showOutline={showOutline} />
        </Suspense>
      )}
    </group>
  );
}
