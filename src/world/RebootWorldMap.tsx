import { useEffect, useMemo } from 'react';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { configureMeshoptLoader } from '../render/gltfLoader';
import { buildSmoothSilhouetteGeometry, SHARED_SILHOUETTE_MAT } from '../render/outlines';
import { STYLE_TOKENS } from '../style/tokens';
import { GrayboxSettlementOverlay } from './GrayboxSettlementOverlay';
import { Phase2WorldPreviewOverlay } from './Phase2WorldPreviewOverlay';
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

  const meshes: ExtractedMesh[] = [];
  clone.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.geometry) {
      const g = obj.geometry.clone();
      // Ensure POSITION & NORMAL are Float32 before matrix/translate ops (prevents Int16 quantization clamping!)
      for (const attrName of ['position', 'normal'] as const) {
        const attr = g.getAttribute(attrName);
        if (attr && !(attr.array instanceof Float32Array)) {
          const arr = new Float32Array(attr.count * attr.itemSize);
          for (let i = 0; i < attr.count; i++) {
            arr[i * 3] = attr.getX(i);
            arr[i * 3 + 1] = attr.getY(i);
            arr[i * 3 + 2] = attr.getZ(i);
          }
          g.setAttribute(attrName, new THREE.BufferAttribute(arr, 3));
        }
      }
      g.applyMatrix4(obj.matrixWorld);
      g.translate(offset.x, offset.y, offset.z);

      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      const stdMat = mat as THREE.MeshStandardMaterial | undefined;
      const isFoliageCard = Boolean(
        stdMat && (stdMat.side === THREE.DoubleSide || stdMat.alphaTest > 0 || stdMat.transparent),
      );
      const silhouetteGeo =
        !isFoliageCard && outlineThickness > 0 ? buildSmoothSilhouetteGeometry(g, outlineThickness) : null;

      meshes.push({ geometry: g, material: mat, silhouetteGeo });
    }
  });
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
function WorldTerrainMesh({ placements }: { placements: WorldPlacement[] }) {
  const [grassMap, patchyMap, dirtMap, gravelMap, cliffMap, cityMap, grassNormal] = useTexture([
    '/textures/phase-1/ground-materials/grass-olive-albedo.png',
    '/textures/phase-1/ground-materials/grass-dirt-patchy-albedo.png',
    '/textures/phase-1/ground-materials/dirt-sandy-albedo.png',
    '/textures/phase-1/ground-materials/gravel-earth-grey-albedo.png',
    '/textures/phase-1/ground-materials/cliff-strata-rock-albedo.png',
    '/textures/phase-1/ground-materials/asphalt-old-city-albedo.png',
    '/textures/phase-1/ground-materials/grass-olive-normal.png',
  ]);

  const { geometry, material } = useMemo(() => {
    for (const tex of [grassMap, patchyMap, dirtMap, gravelMap, cliffMap, cityMap, grassNormal]) {
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 8;
      tex.needsUpdate = true;
    }
    for (const tex of [grassMap, patchyMap, dirtMap, gravelMap, cliffMap, cityMap]) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    grassNormal.repeat.set(74, 74);

    const SEGMENTS = 300;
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
      normalMap: grassNormal,
      normalScale: new THREE.Vector2(0.46, 0.46),
      vertexColors: true,
    });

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
           vec2 uvM = vWorldPos.xz * 0.025 + vec2(0.37, 0.19);

           vec3 grassCol  = mix(texture2D(uGrassMap, uvD).rgb, texture2D(uGrassMap, uvM).rgb, 0.28);
           vec3 patchyCol = mix(texture2D(uPatchyMap, uvD * 0.88).rgb, texture2D(uPatchyMap, uvM).rgb, 0.30);
           vec3 dirtCol   = mix(texture2D(uDirtMap, uvD * 1.02).rgb, texture2D(uDirtMap, uvM).rgb, 0.28);
           vec3 gravelCol = mix(texture2D(uGravelMap, uvD * 1.15).rgb, texture2D(uGravelMap, uvM).rgb, 0.28);
           vec3 cityCol   = mix(texture2D(uCityMap, uvD * 0.94).rgb, texture2D(uCityMap, uvM).rgb, 0.28);

           vec3 ground = mix(grassCol, patchyCol, vSplatA.g * 0.74);
           ground = mix(ground, dirtCol, smoothstep(0.08, 0.86, vSplatA.r));
           ground = mix(ground, cityCol, smoothstep(0.18, 0.85, vSplatB.x));
           ground = mix(ground, gravelCol, smoothstep(0.15, 0.82, vSplatB.y));

           // Rocky gravel talus skirt transitioning smoothly into steep mountain slopes
           float talusMask = smoothstep(0.952, 0.83, vWorldNorm.y) * 0.65;
           ground = mix(ground, gravelCol, talusMask);

           // World-space TRI-PLANAR STRATIFIED LIMESTONE CLIFF projection on steep terrain walls!
           vec3 an = abs(vWorldNorm);
           float wX = an.x / max(0.001, an.x + an.z);
           vec2 uvCliffX = vec2(vWorldPos.z * 0.052, vWorldPos.y * 0.112);
           vec2 uvCliffZ = vec2(vWorldPos.x * 0.052, vWorldPos.y * 0.112);
           vec3 cliffCol = mix(texture2D(uCliffMap, uvCliffZ).rgb, texture2D(uCliffMap, uvCliffX).rgb, wX);

           float cliffMask = smoothstep(0.90, 0.68, vWorldNorm.y);
           ground = mix(ground, cliffCol, cliffMask);

           diffuseColor.rgb *= ground * vSplatA.b;`,
        );
    };
    mat.customProgramCacheKey = () => 'reboot-world-triplanar-cliff-v5';

    return { geometry: geo, material: mat };
  }, [grassMap, patchyMap, dirtMap, gravelMap, cliffMap, cityMap, grassNormal, placements]);

  useEffect(() => {
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return <mesh geometry={geometry} material={material} receiveShadow />;
}

/** Terrain-conforming Pre-Collapse 2-Lane Asphalt Highway Ribbon spanning edge-to-edge across the 560m map */
function PreCollapseHighwayRibbon() {
  const [albedo, normal, roughness] = useTexture([
    '/textures/phase-1/ground-materials/highway-asphalt-albedo.png',
    '/textures/phase-1/ground-materials/highway-asphalt-normal.png',
    '/textures/phase-1/ground-materials/highway-asphalt-roughness.png',
  ]);

  const { roadGeo, roadMat } = useMemo(() => {
    for (const tex of [albedo, normal, roughness]) {
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 8;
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
      const yLifts = [-0.05, 0.10, 0.10, -0.05];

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
      normalMap: normal,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughnessMap: roughness,
      roughness: 0.92,
      metalness: 0.0,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    return { roadGeo: geo, roadMat: mat };
  }, [albedo, normal, roughness]);

  useEffect(() => {
    return () => {
      roadGeo.dispose();
      roadMat.dispose();
    };
  }, [roadGeo, roadMat]);

  return <mesh geometry={roadGeo} material={roadMat} receiveShadow name="pre_collapse_highway" />;
}

function InstancedPartGroup({
  extracted,
  instances,
  showOutline,
  castShadow = true,
}: {
  extracted: ExtractedMesh[];
  instances: WorldPlacement[];
  showOutline: boolean;
  castShadow?: boolean;
}) {
  const matrices = useMemo(() => {
    const dummy = new THREE.Object3D();
    return instances.map((p) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.rotY, 0);
      dummy.scale.setScalar(p.scale);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    });
  }, [instances]);

  if (extracted.length === 0 || instances.length === 0) return null;

  return (
    <>
      {extracted.map((mesh, idx) => (
        <group key={idx}>
          <InstancedDrawCall
            geometry={mesh.geometry}
            material={mesh.material}
            matrices={matrices}
            castShadow={castShadow}
            receiveShadow
          />
          {showOutline && mesh.silhouetteGeo && (
            <InstancedDrawCall
              geometry={mesh.silhouetteGeo}
              material={SHARED_SILHOUETTE_MAT}
              matrices={matrices}
              castShadow={false}
              receiveShadow={false}
            />
          )}
        </group>
      ))}
    </>
  );
}

function InstancedDrawCall({
  geometry,
  material,
  matrices,
  castShadow,
  receiveShadow,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  matrices: THREE.Matrix4[];
  castShadow: boolean;
  receiveShadow: boolean;
}) {
  const inst = useMemo(() => {
    const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      mesh.setMatrixAt(i, matrices[i]);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.frustumCulled = false;
    return mesh;
  }, [geometry, material, matrices, castShadow, receiveShadow]);

  useEffect(() => {
    return () => {
      inst.dispose();
    };
  }, [inst]);

  return <primitive object={inst} />;
}

export function RebootWorldMap({
  showOutline,
  showGraybox = false,
  showPhase2Preview = false,
}: {
  showOutline: boolean;
  showGraybox?: boolean;
  showPhase2Preview?: boolean;
}) {
  const rocksGltf = useGLTF('/models/wip-p1-rocks-earth-details.glb', false, false, configureMeshoptLoader);
  const natureRocksGltf = useGLTF('/models/p1-nature-rocks-kit.glb', false, false, configureMeshoptLoader);
  const natureTreesGltf = useGLTF('/models/p1-nature-trees-kit.glb', false, false, configureMeshoptLoader);
  const geoLandmarksGltf = useGLTF('/models/wip-p1-geological-landmarks.glb', false, false, configureMeshoptLoader);
  const roadsideGltf = useGLTF('/models/wip-p1-roadside-infrastructure.glb', false, false, configureMeshoptLoader);
  const vegGltf = useGLTF('/models/wip-p1-low-vegetation-details.glb', false, false, configureMeshoptLoader);

  const placements = useMemo(() => generateWorldPlacements(), []);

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

  const extractedMap = useMemo(() => {
    const out = new Map<string, ExtractedMesh[]>();
    const scenes: Record<WorldPlacement['kit'], THREE.Object3D> = {
      rocks: rocksGltf.scene,
      natureRocks: natureRocksGltf.scene,
      natureTrees: natureTreesGltf.scene,
      geoLandmarks: geoLandmarksGltf.scene,
      roadside: roadsideGltf.scene,
      veg: vegGltf.scene,
    };
    for (const g of grouped) {
      const key = `${g.kit}:${g.part}`;
      const thickness =
        g.kit === 'veg'
          ? 0
          : g.kit === 'rocks' || g.kit === 'natureRocks' || g.kit === 'geoLandmarks'
            ? 0.032
            : g.kit === 'roadside'
              ? 0.022
              : 0.024;
      out.set(key, extractPartMeshes(scenes[g.kit], g.part, thickness));
    }
    return out;
  }, [
    grouped,
    rocksGltf.scene,
    natureRocksGltf.scene,
    natureTreesGltf.scene,
    geoLandmarksGltf.scene,
    roadsideGltf.scene,
    vegGltf.scene,
  ]);

  useEffect(() => {
    return () => {
      for (const meshes of extractedMap.values()) {
        for (const m of meshes) {
          m.geometry.dispose();
          m.silhouetteGeo?.dispose();
        }
      }
    };
  }, [extractedMap]);

  return (
    <group name="reboot_world_map">
      <WorldTerrainMesh placements={placements} />
      <PreCollapseHighwayRibbon />
      {grouped.map((g) => {
        const key = `${g.kit}:${g.part}`;
        return (
          <InstancedPartGroup
            key={key}
            extracted={extractedMap.get(key) ?? []}
            instances={g.list}
            showOutline={showOutline}
            castShadow={g.kit !== 'veg'}
          />
        );
      })}
      {showGraybox && !showPhase2Preview && <GrayboxSettlementOverlay />}
      {showPhase2Preview && <Phase2WorldPreviewOverlay showOutline={showOutline} />}
    </group>
  );
}
