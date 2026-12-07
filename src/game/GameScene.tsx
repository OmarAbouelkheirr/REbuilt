import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, OrthographicCamera, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneWithSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { configureMeshoptLoader } from '../render/gltfLoader';
import { RebootLightingRig } from '../render/lighting';
import { applyRebootSurfaceStyle } from '../render/outlines';
import { BUILDING_CATALOG } from '../sim/game/buildingCatalog';
import type { RebootGameSim } from '../sim/game/gameEngine';
import type {
  BuildingBlueprintId,
  GameBuilding,
  GameUnit,
  GameVehicle,
  PlacementValidation,
  SalvageNode,
} from '../sim/game/types';
import type { CharacterClipName } from '../sim/sandboxWorld';
import { GRAPHICS_PRESETS, type GraphicsQualityPreset } from '../style/graphicsPresets';
import { STYLE_TOKENS } from '../style/tokens';
import { sampleWorldHeight, sampleWorldSlope } from '../world/mapTerrain';
import { extractPartMeshes, type ExtractedMesh } from '../world/partExtraction';
import { RebootWorldMap } from '../world/RebootWorldMap';
import { playUiSound } from './ui/audio';

export type GameSelection =
  | { kind: 'unit'; id: string }
  | { kind: 'building'; id: string }
  | { kind: 'node'; id: string }
  | null;

interface LoadedGltfLike {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const PHASE3_MODEL_URLS: Record<string, string> = {
  'p3-programmer-hero': '/models/review/p3-programmer-hero/import_9e096c5a-e9d5-446f-bcb7-5c521427b838.glb',
  'p3-worker-builder': '/models/review/p3-worker-builder/import_b1738192-234d-4e07-a76c-9437bac7adeb.glb',
  'p3-worker-builder-female':
    '/models/review/p3-worker-builder-female/import_45b644eb-d0eb-464a-89f4-88440f4178ee.glb',
  'p3-worker-technician':
    '/models/review/p3-worker-technician/import_6d038e7a-3f8f-46c7-9a98-6380b73240a2.glb',
  'p3-engineer-female': '/models/review/p3-engineer-female/import_aaf38908-4337-4965-91e1-2eb19a38bff9.glb',
  'p3-scout-female': '/models/review/p3-scout-female/import_7e264ae8-4850-43a4-8140-fa8e36f10551.glb',
  'p3-utility-truck': '/models/review/p3-utility-truck/import_182a443b-0464-4b0f-8773-d001fafe0e61.glb',
  'p3-resource-props-kit':
    '/models/review/p3-resource-props-kit/import_d24761e4-b2f5-43a0-95bc-5989b40b0984.glb',
  'p3-tools-equipment-kit':
    '/models/review/p3-tools-equipment-kit/import_20b6e3b3-2d00-471b-a774-52e00cd1fde6.glb',
};

const ALL_GAME_MODEL_URLS = [
  ...new Set([
    ...Object.values(BUILDING_CATALOG).map((b) => b.modelUrl),
    ...Object.values(BUILDING_CATALOG).map((b) => b.constructionUrl),
    ...Object.values(PHASE3_MODEL_URLS),
  ]),
];

const _panFwd = new THREE.Vector3();
const _panRight = new THREE.Vector3();
const _panUp = new THREE.Vector3(0, 1, 0);
const _panMove = new THREE.Vector3();
const _panNext = new THREE.Vector3();

interface PulseRing {
  x: number;
  y: number;
  z: number;
  createdAt: number;
  color: string;
}

function GameCameraController({
  focusTarget,
  worldFocusRef,
}: {
  focusTarget: { x: number; z: number; zoom?: number; ts: number } | null;
  worldFocusRef: React.MutableRefObject<THREE.Vector3>;
}) {
  const { camera } = useThree();
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const keysRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      keysRef.current.add(e.key.toLowerCase());
    };
    const onUp = (e: KeyboardEvent) => keysRef.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // Initial isometric framing centered on Central Valley starting settlement
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    const tx = 8;
    const ty = sampleWorldHeight(8, 2) + 1.0;
    const tz = 2;
    const elevRad = (STYLE_TOKENS.camera.elevationDeg * Math.PI) / 180;
    const azimRad = (45 * Math.PI) / 180;
    const dist = 280;
    const horiz = dist * Math.cos(elevRad);
    camera.position.set(
      tx + horiz * Math.cos(azimRad),
      ty + dist * Math.sin(elevRad),
      tz + horiz * Math.sin(azimRad),
    );
    camera.lookAt(tx, ty, tz);
    if (camera instanceof THREE.OrthographicCamera) {
      camera.zoom = 16;
      camera.updateProjectionMatrix();
    }
    if (controlsRef.current) {
      controlsRef.current.target.set(tx, ty, tz);
      controlsRef.current.update();
    }
    worldFocusRef.current.set(tx, ty, tz);
  }, [camera, worldFocusRef]);

  useEffect(() => {
    if (!focusTarget || !controlsRef.current) return;
    const ty = sampleWorldHeight(focusTarget.x, focusTarget.z) + 1.0;
    const next = new THREE.Vector3(focusTarget.x, ty, focusTarget.z);
    const delta = next.clone().sub(controlsRef.current.target);
    controlsRef.current.target.copy(next);
    camera.position.add(delta);
    if (camera instanceof THREE.OrthographicCamera && focusTarget.zoom) {
      camera.zoom = focusTarget.zoom;
      camera.updateProjectionMatrix();
    }
    controlsRef.current.update();
  }, [focusTarget, camera]);

  useFrame((_, delta) => {
    if (!controlsRef.current) return;

    // Keep left-drag / WASD pan target clamped inside playable 376x376m bounds
    const t = controlsRef.current.target;
    const clampedX = THREE.MathUtils.clamp(t.x, -185, 185);
    const clampedZ = THREE.MathUtils.clamp(t.z, -185, 185);
    if (clampedX !== t.x || clampedZ !== t.z) {
      const cx = clampedX - t.x;
      const cz = clampedZ - t.z;
      t.x = clampedX;
      t.z = clampedZ;
      camera.position.x += cx;
      camera.position.z += cz;
    }

    worldFocusRef.current.copy(t);
    if (keysRef.current.size === 0) return;

    const keys = keysRef.current;
    let mx = 0;
    let mz = 0;
    if (keys.has('w') || keys.has('arrowup')) mz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) mz += 1;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (mx === 0 && mz === 0) return;

    camera.getWorldDirection(_panFwd);
    _panFwd.y = 0;
    _panFwd.normalize();
    _panRight.crossVectors(_panFwd, _panUp).normalize();
    const zoomScale = camera instanceof THREE.OrthographicCamera ? Math.max(0.6, 22 / camera.zoom) : 1;
    const speed = 36 * zoomScale * Math.min(delta, 0.05);

    _panMove
      .set(0, 0, 0)
      .addScaledVector(_panRight, mx * speed)
      .addScaledVector(_panFwd, -mz * speed);

    _panNext.copy(controlsRef.current.target).add(_panMove);
    _panNext.x = THREE.MathUtils.clamp(_panNext.x, -185, 185);
    _panNext.z = THREE.MathUtils.clamp(_panNext.z, -185, 185);
    _panNext.sub(controlsRef.current.target);

    controlsRef.current.target.add(_panNext);
    camera.position.add(_panNext);
    controlsRef.current.update();
    worldFocusRef.current.copy(controlsRef.current.target);
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      enableZoom
      zoomSpeed={1.15}
      enablePan
      panSpeed={1.05}
      screenSpacePanning={false}
      minZoom={4}
      maxZoom={42}
      maxPolarAngle={Math.PI / 2 - 0.05}
      mouseButtons={{
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.PAN,
        RIGHT: THREE.MOUSE.ROTATE,
      }}
      touches={{
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      }}
    />
  );
}

const COLOR_DORMANT = new THREE.Color('#8A959E');
const COLOR_DAMAGED = new THREE.Color('#8A5C48');
const COLOR_FAULT_EMISSIVE = new THREE.Color('#D94A4A');
const COLOR_OP_EMISSIVE = new THREE.Color(STYLE_TOKENS.palette['tech-cyan'].hex);
const COLOR_CONSTRUCT_EMISSIVE = new THREE.Color(STYLE_TOKENS.palette['safety-amber'].hex);

function GameBuildingEntity({
  building,
  modelMap,
  showOutline,
  isSelected,
  broadcastActive,
  onSelect,
  onContext,
}: {
  building: GameBuilding;
  modelMap: Map<string, LoadedGltfLike>;
  showOutline: boolean;
  isSelected: boolean;
  broadcastActive: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>, id: string) => void;
  onContext: (e: ThreeEvent<MouseEvent>, id: string) => void;
}) {
  const bp = BUILDING_CATALOG[building.blueprintId];
  const isConstructing = building.state === 'constructing';
  const activeUrl = isConstructing ? bp.constructionUrl : bp.modelUrl;
  const gltf = modelMap.get(activeUrl);

  const groundY = useMemo(() => {
    const hw = building.padW * 0.5;
    const hd = building.padD * 0.5;
    return Math.max(
      sampleWorldHeight(building.x, building.z),
      sampleWorldHeight(building.x - hw, building.z - hd),
      sampleWorldHeight(building.x + hw, building.z - hd),
      sampleWorldHeight(building.x - hw, building.z + hd),
      sampleWorldHeight(building.x + hw, building.z + hd),
    );
  }, [building.x, building.z, building.padW, building.padD]);

  const clonedScene = useMemo(() => {
    if (!gltf) return new THREE.Group();
    const c = cloneWithSkeleton(gltf.scene) as THREE.Group;
    return c;
  }, [gltf]);

  useEffect(() => applyRebootSurfaceStyle(clonedScene, showOutline), [clonedScene, showOutline]);

  // Apply crisp visual evolution per state ("Keep It Fresh" + "Representation")
  useLayoutEffect(() => {
    const owned: THREE.Material[] = [];
    const originals: Array<{ mesh: THREE.Mesh; mat: THREE.Material | THREE.Material[] }> = [];
    const mode = building.state;

    clonedScene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh) || obj.name === '__reboot_outline' || !obj.material) return;
      originals.push({ mesh: obj, mat: obj.material });
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const nextMats = mats.map((m) => {
        if (!(m instanceof THREE.MeshStandardMaterial)) return m;
        const cm = m.clone();
        const isIndicator = /state_status_indicator/i.test(obj.name);
        if (mode === 'dormant' || mode === 'unpowered') {
          cm.color.multiply(COLOR_DORMANT);
          cm.emissiveIntensity = 0.05;
          if (isIndicator) {
            cm.color.copy(COLOR_CONSTRUCT_EMISSIVE);
            cm.emissive.copy(COLOR_CONSTRUCT_EMISSIVE);
            cm.emissiveIntensity = mode === 'dormant' ? 0.15 : 0.65;
          }
        } else if (mode === 'damaged') {
          cm.color.multiply(COLOR_DAMAGED);
          cm.roughness = Math.min(0.98, cm.roughness + 0.14);
          if (isIndicator || cm.emissiveIntensity > 0) {
            cm.emissive.copy(COLOR_FAULT_EMISSIVE);
            cm.emissiveIntensity = 1.4;
          }
        } else if (mode === 'operational') {
          if (isIndicator) {
            cm.color.copy(COLOR_OP_EMISSIVE);
            cm.emissive.copy(COLOR_OP_EMISSIVE);
            cm.emissiveIntensity = 1.6;
          }
        }
        cm.needsUpdate = true;
        owned.push(cm);
        return cm;
      });
      obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
    });

    return () => {
      for (const e of originals) e.mesh.material = e.mat;
      for (const m of owned) m.dispose();
    };
  }, [clonedScene, building.state]);

  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  useEffect(() => {
    if (!gltf?.animations?.length) return;
    const mixer = new THREE.AnimationMixer(clonedScene);
    for (const clip of gltf.animations) mixer.clipAction(clip).play();
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
      mixerRef.current = null;
    };
  }, [clonedScene, gltf]);

  useFrame((_, delta) => {
    if (!mixerRef.current) return;
    if (building.state !== 'operational' && building.state !== 'constructing') return;
    mixerRef.current.update(Math.min(delta, 0.05));
  });

  const ringRadius = Math.max(building.padW, building.padD) * 0.56;
  const ringColor =
    building.state === 'damaged'
      ? '#D94A4A'
      : building.state === 'unpowered' || building.state === 'dormant'
        ? '#E09F2D'
        : isSelected
          ? STYLE_TOKENS.palette['selection-green'].hex
          : '#4FD1E5';

  return (
    <group
      name={`game_bld_${building.id}`}
      position={[building.x, groundY + 0.04, building.z]}
      rotation={[0, (building.rotYDeg * Math.PI) / 180, 0]}
      onClick={(e) => {
        if (e.button === 0 && e.delta <= 6) {
          e.stopPropagation();
          onSelect(e, building.id);
        }
      }}
      onContextMenu={(e) => {
        e.stopPropagation();
        e.nativeEvent.preventDefault();
        onContext(e, building.id);
      }}
    >
      {/* Concrete ground foundation plinth so pads seat cleanly on gentle terrain */}
      <mesh position={[0, -0.32, 0]} receiveShadow>
        <boxGeometry args={[building.padW, 0.72, building.padD]} />
        <meshStandardMaterial color="#9E9789" roughness={0.92} metalness={0} />
      </mesh>

      {building.blueprintId === 'farm' && building.state !== 'constructing' ? (
        <group name={`farm_crops_${building.id}`}>
          {[-2.4, -0.8, 0.8, 2.4].map((rowZ) => (
            <group key={rowZ} position={[0, 0.08, rowZ]}>
              <mesh receiveShadow>
                <boxGeometry args={[6.4, 0.14, 0.9]} />
                <meshStandardMaterial color="#593B25" roughness={0.95} metalness={0} />
              </mesh>
              {[-2.4, -1.2, 0, 1.2, 2.4].map((colX) => {
                const st = building.farmStage ?? 'planted';
                const cropH = st === 'ready' ? 1.15 : st === 'growing' ? 0.65 : 0.24;
                const cropColor =
                  building.state === 'unpowered'
                    ? '#8A7E5B'
                    : st === 'ready'
                      ? '#E8B838'
                      : st === 'growing'
                        ? '#56B847'
                        : '#78C850';
                return (
                  <mesh key={colX} position={[colX, 0.08 + cropH * 0.5, 0]} castShadow>
                    <boxGeometry args={[0.42, cropH, 0.42]} />
                    <meshStandardMaterial color={cropColor} roughness={0.85} metalness={0} />
                  </mesh>
                );
              })}
            </group>
          ))}
        </group>
      ) : (
        <primitive object={clonedScene} />
      )}

      {building.blueprintId === 'granary' && building.state !== 'constructing' && (
        <mesh position={[0, 3.8, 0]} castShadow>
          <cylinderGeometry args={[1.1, 1.35, 0.55, 8]} />
          <meshStandardMaterial color="#E5A93C" roughness={0.65} metalness={0.1} />
        </mesh>
      )}

      {/* Physical state / selection ring */}
      {(isSelected || building.state === 'damaged' || building.state === 'dormant' || building.state === 'unpowered') && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
          <ringGeometry args={[ringRadius * 0.92, ringRadius, 36]} />
          <meshBasicMaterial color={ringColor} transparent opacity={0.85} />
        </mesh>
      )}

      {/* Dormant or Broadcast skyward beacon on hero Hub / Comms Tower */}
      {building.blueprintId === 'communication-tower' && (broadcastActive || building.state === 'operational') && (
        <mesh position={[0, broadcastActive ? 22 : 12, 0]}>
          <cylinderGeometry args={[broadcastActive ? 0.45 : 0.14, broadcastActive ? 1.1 : 0.3, broadcastActive ? 40 : 12, 12, 1, true]} />
          <meshBasicMaterial
            color="#4FD1E5"
            transparent
            opacity={broadcastActive ? 0.42 : 0.2}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}

function HarvestProgressBillboard({ x, y, z, progress, kind }: { x: number; y: number; z: number; progress: number; kind: SalvageNode['nodeCategory'] }) {
  const fillW = Math.max(0.05, Math.min(1, progress)) * 1.9;
  const fillColor = kind === 'rock' ? '#9FD3E8' : kind === 'tree' ? '#70DB5A' : '#FFCC42';
  return (
    <group position={[x, y, z]}>
      <mesh>
        <boxGeometry args={[2.04, 0.28, 0.08]} />
        <meshBasicMaterial color="#1F120A" />
      </mesh>
      <mesh position={[-(1.9 - fillW) * 0.5, 0, 0.05]}>
        <boxGeometry args={[fillW, 0.16, 0.04]} />
        <meshBasicMaterial color={fillColor} />
      </mesh>
    </group>
  );
}

function SalvageNodeEntity({
  node,
  resourceGltf,
  isSelected,
  onSelect,
  onContext,
}: {
  node: SalvageNode;
  resourceGltf?: LoadedGltfLike;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>, id: string) => void;
  onContext: (e: ThreeEvent<MouseEvent>, id: string) => void;
}) {
  const groupRef = useRef<THREE.Group | null>(null);
  const obj = useMemo(() => {
    if (!resourceGltf) return new THREE.Group();
    const found = resourceGltf.scene.getObjectByName(node.subnodeName);
    const clone = found ? found.clone(true) : new THREE.Group();
    clone.position.set(0, 0, 0);
    clone.rotation.set(0, 0, 0);
    return clone;
  }, [resourceGltf, node.subnodeName]);

  useEffect(() => applyRebootSurfaceStyle(obj, false, { shadowMinRadius: 0.4 }), [obj]);

  useFrame((state) => {
    const grp = groupRef.current;
    if (!grp) return;
    if (node.hitPulse > 0) {
      const wobble = Math.sin(state.clock.elapsedTime * 34) * 0.07 * node.hitPulse;
      grp.rotation.z = wobble;
    } else if (grp.rotation.z !== 0) {
      grp.rotation.z = 0;
    }
  });

  if (node.amount <= 0) return null;

  const y = sampleWorldHeight(node.x, node.z) + 0.04;
  const baseScale = node.scale ?? 1.0;
  const pop = node.spawnPopProgress !== undefined ? node.spawnPopProgress : 1;
  const fillScale = (0.72 + (node.amount / Math.max(1, node.maxAmount)) * 0.48) * baseScale * pop;
  const ringColor =
    node.kind === 'electronics' ? '#4FD1E5' : node.kind === 'timber' ? '#709850' : '#E09F2D';

  return (
    <group
      name={`game_node_${node.id}`}
      position={[node.x, y, node.z]}
      rotation={[0, (node.rotYDeg * Math.PI) / 180, 0]}
      onClick={(e) => {
        if (e.button === 0 && e.delta <= 6) {
          e.stopPropagation();
          onSelect(e, node.id);
        }
      }}
      onContextMenu={(e) => {
        e.stopPropagation();
        e.nativeEvent.preventDefault();
        onContext(e, node.id);
      }}
    >
      <group ref={groupRef} scale={[fillScale, fillScale, fillScale]}>
        <primitive object={obj} />
      </group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <ringGeometry args={[1.05, isSelected ? 1.38 : 1.24, 24]} />
        <meshBasicMaterial color={isSelected ? '#4FB373' : ringColor} transparent opacity={0.78} />
      </mesh>
      {node.harvestProgress > 0 && (
        <HarvestProgressBillboard x={0} y={2.4 * baseScale} z={0} progress={node.harvestProgress} kind={node.nodeCategory} />
      )}
    </group>
  );
}

const NATURE_KIT_URLS = [
  '/models/p1-nature-trees-kit.glb',
  '/models/p1-nature-rocks-kit.glb',
  '/models/wip-p1-rocks-earth-details.glb',
] as const;

interface NatureInstancedBucket {
  mesh: THREE.InstancedMesh;
  nodes: SalvageNode[];
  maxCount: number;
  kit: string;
  part: string;
  yOffsetBase: number;
}

function DynamicNatureLayer({
  sim,
  selection,
  onSelect,
  onContext,
}: {
  sim: RebootGameSim;
  selection: GameSelection;
  onSelect: (e: ThreeEvent<MouseEvent>, id: string) => void;
  onContext: (e: ThreeEvent<MouseEvent>, id: string) => void;
}) {
  const [treesGltf, natureRocksGltf, rocksGltf] = useGLTF([...NATURE_KIT_URLS], false, false, configureMeshoptLoader);
  const groupRef = useRef<THREE.Group | null>(null);
  const stumpMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const stumpNodesRef = useRef<SalvageNode[]>([]);
  const bucketsRef = useRef<NatureInstancedBucket[]>([]);
  const syncedVersionRef = useRef(-1);
  const syncedCountRef = useRef(0);
  const activeAnimatingRef = useRef(new Set<string>());

  useLayoutEffect(() => {
    const grp = groupRef.current;
    if (!grp) return;

    const scenes: Record<string, THREE.Object3D> = {
      natureTrees: treesGltf.scene,
      natureRocks: natureRocksGltf.scene,
      rocks: rocksGltf.scene,
    };

    const byKey = new Map<string, { kit: string; part: string; list: SalvageNode[] }>();
    for (const n of sim.salvageNodes) {
      if (n.nodeCategory !== 'tree' && n.nodeCategory !== 'rock') continue;
      const kit = n.modelKit ?? (n.nodeCategory === 'tree' ? 'natureTrees' : 'natureRocks');
      const key = `${kit}:${n.subnodeName}`;
      let entry = byKey.get(key);
      if (!entry) {
        entry = { kit, part: n.subnodeName, list: [] };
        byKey.set(key, entry);
      }
      entry.list.push(n);
    }

    // Ensure every spawnable rock part has a pre-warmed bucket even if none started on map
    for (const [kit, part] of [
      ['natureRocks', 'Rock_Medium_1'],
      ['natureRocks', 'Rock_Medium_2'],
      ['natureRocks', 'Rock_Medium_3'],
      ['rocks', 'rock_medium_field_boulder'],
      ['rocks', 'rock_small_cluster'],
    ] as const) {
      const key = `${kit}:${part}`;
      if (!byKey.has(key)) byKey.set(key, { kit, part, list: [] });
    }

    const extracted = new Map<string, ExtractedMesh[]>();
    const createdBuckets: NatureInstancedBucket[] = [];

    for (const [key, group] of byKey.entries()) {
      const scene = scenes[group.kit];
      if (!scene) continue;
      const meshes = extractPartMeshes(scene, group.part, 0);
      if (meshes.length === 0) continue;
      extracted.set(key, meshes);

      const maxCount = Math.max(group.list.length + 120, 140);
      for (const m of meshes) {
        const inst = new THREE.InstancedMesh(m.geometry, m.material, maxCount);
        inst.castShadow = true;
        inst.receiveShadow = true;
        inst.frustumCulled = false;
        inst.count = group.list.length;
        inst.name = `dyn_nature_${group.kit}_${group.part}`;
        const bucket: NatureInstancedBucket = {
          mesh: inst,
          nodes: [...group.list],
          maxCount,
          kit: group.kit,
          part: group.part,
          yOffsetBase: group.kit === 'natureTrees' ? -0.18 : -0.22,
        };
        createdBuckets.push(bucket);
        grp.add(inst);
      }
    }

    // Dedicated stump mesh for chopped trees
    const stumpGeo = new THREE.CylinderGeometry(0.28, 0.4, 0.56, 7);
    stumpGeo.translate(0, 0.25, 0);
    const stumpMat = new THREE.MeshStandardMaterial({
      color: '#7A5234',
      roughness: 0.92,
      metalness: 0.0,
    });
    const stumpInst = new THREE.InstancedMesh(stumpGeo, stumpMat, 260);
    stumpInst.castShadow = true;
    stumpInst.receiveShadow = true;
    stumpInst.frustumCulled = false;
    stumpInst.count = 0;
    stumpInst.name = 'dyn_tree_stumps';
    grp.add(stumpInst);

    stumpMeshRef.current = stumpInst;
    bucketsRef.current = createdBuckets;
    syncedVersionRef.current = -1;
    syncedCountRef.current = sim.salvageNodes.length;

    return () => {
      stumpMeshRef.current = null;
      bucketsRef.current = [];
      grp.remove(stumpInst);
      stumpGeo.dispose();
      stumpMat.dispose();
      for (const b of createdBuckets) {
        grp.remove(b.mesh);
        b.mesh.dispose();
      }
      for (const list of extracted.values()) {
        for (const m of list) m.geometry.dispose();
      }
    };
  }, [sim, treesGltf, natureRocksGltf, rocksGltf]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state) => {
    const buckets = bucketsRef.current;
    const stumpMesh = stumpMeshRef.current;
    if (buckets.length === 0 || !stumpMesh) return;

    const totalLen = sim.salvageNodes.length;
    if (totalLen > syncedCountRef.current) {
      // Append newly spawned rocks (Step 4) cleanly into matching pre-allocated buckets
      for (let i = syncedCountRef.current; i < totalLen; i++) {
        const n = sim.salvageNodes[i];
        if (n.nodeCategory !== 'tree' && n.nodeCategory !== 'rock') continue;
        const kit = n.modelKit ?? 'natureRocks';
        const matching = buckets.filter((b) => b.kit === kit && b.part === n.subnodeName);
        for (const b of matching) {
          if (b.nodes.length < b.maxCount) {
            b.nodes.push(n);
            b.mesh.count = b.nodes.length;
          }
        }
      }
      syncedCountRef.current = totalLen;
      syncedVersionRef.current = -1;
    }

    const needsFullSync = syncedVersionRef.current !== sim.natureVisualVersion;
    const hasAnimating = activeAnimatingRef.current.size > 0;
    if (!needsFullSync && !hasAnimating) return;

    const now = state.clock.elapsedTime;
    const nextAnimating = new Set<string>();
    const stumpNodes: SalvageNode[] = [];
    let stumpCount = 0;

    for (const b of buckets) {
      let dirty = false;
      for (let i = 0; i < b.nodes.length; i++) {
        const n = b.nodes[i];
        const isAnimating =
          n.hitPulse > 0.01 ||
          n.harvestProgress > 0 ||
          (n.spawnPopProgress !== undefined && n.spawnPopProgress < 1);

        if (isAnimating) nextAnimating.add(n.id);

        if (!needsFullSync && !isAnimating) continue;

        const baseScale = n.scale ?? 1.2;
        if (
          (n.nodeCategory === 'rock' && n.amount <= 0) ||
          n.growthStage === 'stump' ||
          n.growthStage === 'cleared'
        ) {
          dummy.position.set(n.x, -50, n.z);
          dummy.scale.setScalar(0.0001);
          dummy.rotation.set(0, 0, 0);
        } else {
          const stageScale =
            n.growthStage === 'sapling'
              ? 0.36
              : n.growthStage === 'young'
                ? 0.68
                : 1.0;
          const amountRatio =
            n.growthStage === 'sapling' || n.maxAmount <= 0
              ? 1
              : 0.78 + 0.22 * (n.amount / n.maxAmount);
          const popScale = n.spawnPopProgress !== undefined ? n.spawnPopProgress : 1;
          const finalScale = baseScale * stageScale * amountRatio * popScale;
          const slope = sampleWorldSlope(n.x, n.z);
          const y = sampleWorldHeight(n.x, n.z) + b.yOffsetBase - slope * 0.45;
          const wobble = n.hitPulse > 0 ? Math.sin(now * 34) * 0.09 * n.hitPulse : 0;

          dummy.position.set(n.x, y, n.z);
          dummy.rotation.set(wobble, (n.rotYDeg * Math.PI) / 180, wobble * 0.6);
          dummy.scale.setScalar(finalScale);
        }
        dummy.updateMatrix();
        b.mesh.setMatrixAt(i, dummy.matrix);
        dirty = true;
      }
      if (dirty) {
        b.mesh.instanceMatrix.needsUpdate = true;
        if (needsFullSync) b.mesh.computeBoundingSphere();
      }
    }

    if (needsFullSync) {
      const seenStumps = new Set<string>();
      for (const n of sim.salvageNodes) {
        if (n.nodeCategory === 'tree' && n.growthStage === 'stump' && !seenStumps.has(n.id)) {
          seenStumps.add(n.id);
          if (stumpCount < 260) {
            const y = sampleWorldHeight(n.x, n.z) - 0.05;
            dummy.position.set(n.x, y, n.z);
            dummy.rotation.set(0, (n.rotYDeg * Math.PI) / 180, 0);
            dummy.scale.setScalar(Math.max(0.8, (n.scale ?? 1.2) * 0.78));
            dummy.updateMatrix();
            stumpMesh.setMatrixAt(stumpCount, dummy.matrix);
            stumpNodes.push(n);
            stumpCount += 1;
          }
        }
      }
      stumpMesh.count = stumpCount;
      stumpMesh.instanceMatrix.needsUpdate = true;
      stumpMesh.computeBoundingSphere();
      stumpNodesRef.current = stumpNodes;
    }

    activeAnimatingRef.current = nextAnimating;
    syncedVersionRef.current = sim.natureVisualVersion;
  });

  // Render minimal overlays only for selected or currently-being-harvested nature nodes
  const activeBarNodes = sim.salvageNodes.filter(
    (n) => (n.nodeCategory === 'tree' || n.nodeCategory === 'rock') && n.harvestProgress > 0,
  );
  const selectedNature =
    selection?.kind === 'node'
      ? sim.salvageNodes.find(
          (n) => n.id === selection.id && (n.nodeCategory === 'tree' || n.nodeCategory === 'rock'),
        )
      : undefined;

  return (
    <>
      <group
        ref={groupRef}
        name="dynamic_nature_layer"
        onClick={(e) => {
          if (e.button !== 0 || e.delta > 6 || e.instanceId === undefined) return;
          const instObj = e.object as THREE.InstancedMesh;
          if (instObj === stumpMeshRef.current) {
            const sn = stumpNodesRef.current[e.instanceId];
            if (sn) {
              e.stopPropagation();
              onSelect(e, sn.id);
            }
            return;
          }
          const bucket = bucketsRef.current.find((b) => b.mesh === instObj);
          const n = bucket?.nodes[e.instanceId];
          if (n && (n.amount > 0 || n.growthStage === 'stump')) {
            e.stopPropagation();
            onSelect(e, n.id);
          }
        }}
        onContextMenu={(e) => {
          if (e.instanceId === undefined) return;
          const instObj = e.object as THREE.InstancedMesh;
          const bucket = bucketsRef.current.find((b) => b.mesh === instObj);
          const n = bucket?.nodes[e.instanceId];
          if (n && n.amount > 0 && n.growthStage !== 'stump') {
            e.stopPropagation();
            e.nativeEvent.preventDefault();
            onContext(e, n.id);
          }
        }}
      />
      {selectedNature && (
        <mesh
          position={[selectedNature.x, sampleWorldHeight(selectedNature.x, selectedNature.z) + 0.08, selectedNature.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[1.3, 1.65, 24]} />
          <meshBasicMaterial color="#4FB373" transparent opacity={0.85} />
        </mesh>
      )}
      {activeBarNodes.map((n) => (
        <HarvestProgressBillboard
          key={`bar-${n.id}`}
          x={n.x}
          y={sampleWorldHeight(n.x, n.z) + (n.nodeCategory === 'tree' ? 4.2 : 2.6)}
          z={n.z}
          progress={n.harvestProgress}
          kind={n.nodeCategory}
        />
      ))}
    </>
  );
}

function GameUnitEntity({
  unit,
  charGltf,
  resourceGltf,
  toolsGltf,
  showOutline,
  isSelected,
  onSelect,
}: {
  unit: GameUnit;
  charGltf?: LoadedGltfLike;
  resourceGltf?: LoadedGltfLike;
  toolsGltf?: LoadedGltfLike;
  showOutline: boolean;
  isSelected: boolean;
  onSelect: (e: ThreeEvent<MouseEvent>, id: string) => void;
}) {
  const grpRef = useRef<THREE.Group | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<CharacterClipName, THREE.AnimationAction>>(new Map());
  const activeClipRef = useRef<CharacterClipName | null>(null);

  const rig = useMemo(() => {
    if (!charGltf) return null;
    const cloned = cloneWithSkeleton(charGltf.scene) as THREE.Group;
    let carryNode: THREE.Object3D | null = null;
    let toolNode: THREE.Object3D | null = null;
    const sockCarry = cloned.getObjectByName('socket_carry');
    if (sockCarry && resourceGltf) {
      const crate = resourceGltf.scene.getObjectByName('res_supply_crate');
      if (crate) {
        const c = crate.clone(true);
        c.position.set(0, -0.2, 0.04);
        c.scale.setScalar(0.76);
        c.visible = false;
        sockCarry.add(c);
        carryNode = c;
      }
    }
    const sockHand = cloned.getObjectByName('socket_hand_r');
    if (sockHand && toolsGltf && unit.heldTool) {
      const tool = toolsGltf.scene.getObjectByName(unit.heldTool);
      if (tool) {
        const t = tool.clone(true);
        t.position.set(0, 0.02, 0.02);
        t.rotation.set(Math.PI / 2, 0, 0);
        t.scale.setScalar(0.95);
        t.visible = false;
        sockHand.add(t);
        toolNode = t;
      }
    }
    return { scene: cloned, carryNode, toolNode };
  }, [charGltf, resourceGltf, toolsGltf, unit.heldTool]);

  useEffect(() => {
    if (!rig) return;
    return applyRebootSurfaceStyle(rig.scene, showOutline && unit.isHero, { shadowMinRadius: 0.3 });
  }, [rig, showOutline, unit.isHero]);

  useEffect(() => {
    if (!rig || !charGltf?.animations?.length) return;
    const mixer = new THREE.AnimationMixer(rig.scene);
    const map = new Map<CharacterClipName, THREE.AnimationAction>();
    for (const clip of charGltf.animations) {
      map.set(clip.name as CharacterClipName, mixer.clipAction(clip));
    }
    actionsRef.current = map;
    mixerRef.current = mixer;
    const init = map.get(unit.clip) ?? map.get('Idle_Loop');
    if (init) {
      init.reset().play();
      activeClipRef.current = init.getClip().name as CharacterClipName;
    }
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(rig.scene);
      actionsRef.current.clear();
      mixerRef.current = null;
    };
  }, [rig, charGltf, unit.clip]);

  useFrame((_, delta) => {
    const grp = grpRef.current;
    const mixer = mixerRef.current;
    if (!grp || !mixer || !rig) return;

    const y = sampleWorldHeight(unit.x, unit.z) + 0.02;
    grp.position.set(unit.x, y, unit.z);
    grp.rotation.y = unit.yaw;

    if (rig.carryNode) rig.carryNode.visible = Boolean(unit.carriedKind);
    if (rig.toolNode) {
      rig.toolNode.visible = unit.clip === 'Fixing_Kneeling' || unit.clip === 'TreeChopping_Loop';
    }

    if (activeClipRef.current !== unit.clip) {
      const next = actionsRef.current.get(unit.clip) ?? actionsRef.current.get('Idle_Loop');
      const prev = activeClipRef.current ? actionsRef.current.get(activeClipRef.current) : undefined;
      if (next && next !== prev) {
        next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
        if (prev) prev.crossFadeTo(next, 0.2, true);
        activeClipRef.current = next.getClip().name as CharacterClipName;
      }
    }

    const activeAction = activeClipRef.current ? actionsRef.current.get(activeClipRef.current) : undefined;
    if (activeAction) {
      if (unit.clip === 'Walk_Loop' || unit.clip === 'Walk_Carry_Loop') {
        activeAction.setEffectiveTimeScale(Math.max(0.7, Math.min(1.5, unit.speed / 1.55)));
      } else if (unit.clip === 'Jog_Fwd_Loop') {
        activeAction.setEffectiveTimeScale(Math.max(0.75, Math.min(1.5, unit.speed / 3.4)));
      } else {
        activeAction.setEffectiveTimeScale(1.0);
      }
    }
    mixer.update(Math.min(delta, 0.05));
  });

  if (!rig) return null;

  return (
    <group
      ref={grpRef}
      name={`game_unit_${unit.id}`}
      position={[unit.x, sampleWorldHeight(unit.x, unit.z) + 0.02, unit.z]}
      onClick={(e) => {
        if (e.button === 0 && e.delta <= 6) {
          e.stopPropagation();
          onSelect(e, unit.id);
        }
      }}
    >
      <primitive object={rig.scene} />
      {(isSelected || unit.isHero) && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <ringGeometry args={[0.52, isSelected ? 0.7 : 0.62, 24]} />
          <meshBasicMaterial
            color={isSelected ? STYLE_TOKENS.palette['selection-green'].hex : '#4FD1E5'}
            transparent
            opacity={isSelected ? 0.9 : 0.55}
          />
        </mesh>
      )}
    </group>
  );
}

function GameVehicleEntity({
  vehicle,
  truckGltf,
  cargoGltf,
}: {
  vehicle: GameVehicle;
  truckGltf?: LoadedGltfLike;
  cargoGltf?: LoadedGltfLike;
}) {
  const grpRef = useRef<THREE.Group | null>(null);

  const rig = useMemo(() => {
    if (!truckGltf) return null;
    const cloned = cloneWithSkeleton(truckGltf.scene) as THREE.Group;
    const wheels: THREE.Object3D[] = [];
    const steers: THREE.Object3D[] = [];
    cloned.traverse((obj) => {
      if (/^wheel_(fl|fr|bl|br)$/i.test(obj.name)) wheels.push(obj);
      if (/^steer_(fl|fr|bl|br)$/i.test(obj.name)) steers.push(obj);
    });
    const cargoMeshes: THREE.Object3D[] = [];
    if (cargoGltf) {
      for (const sName of ['socket_cargo_1', 'socket_cargo_2']) {
        const sock = cloned.getObjectByName(sName);
        const crate = cargoGltf.scene.getObjectByName('res_supply_crate');
        if (sock && crate) {
          const c = crate.clone(true);
          c.position.set(0, 0.03, 0);
          sock.add(c);
          cargoMeshes.push(c);
        }
      }
    }
    return { scene: cloned, wheels, steers, cargoMeshes };
  }, [truckGltf, cargoGltf]);

  useEffect(() => {
    if (!rig) return;
    return applyRebootSurfaceStyle(rig.scene, false, { shadowMinRadius: 0.55 });
  }, [rig]);

  useFrame(() => {
    const grp = grpRef.current;
    if (!grp || !rig) return;
    const y = sampleWorldHeight(vehicle.x, vehicle.z) + 0.04;
    grp.position.set(vehicle.x, y, vehicle.z);
    grp.rotation.y = vehicle.yaw;
    for (const w of rig.wheels) w.rotation.x = vehicle.wheelSpin;
    for (const s of rig.steers) s.rotation.y = vehicle.steerAngle;
    for (const c of rig.cargoMeshes) c.visible = vehicle.cargoLoaded;
  });

  if (!rig) return null;
  return (
    <group ref={grpRef} name={`game_veh_${vehicle.id}`}>
      <primitive object={rig.scene} />
    </group>
  );
}

function NetworkConduitLayer({ sim }: { sim: RebootGameSim }) {
  const linksKey = sim.networkLinks.map((l) => `${l.id}:${l.overloaded ? 1 : 0}`).join('|');
  const conduits = useMemo(() => {
    return sim.networkLinks.map((link) => {
      const y1 = sampleWorldHeight(link.fromX, link.fromZ) + (link.kind === 'comms' ? 8.5 : 0.45);
      const y2 = sampleWorldHeight(link.toX, link.toZ) + (link.kind === 'comms' ? 5.5 : 0.45);
      const mx = (link.fromX + link.toX) * 0.5;
      const mz = (link.fromZ + link.toZ) * 0.5;
      const my = Math.max(y1, y2) + (link.kind === 'comms' ? 4.0 : 0.6);
      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(link.fromX, y1, link.fromZ),
        new THREE.Vector3(mx, my, mz),
        new THREE.Vector3(link.toX, y2, link.toZ),
      );
      const geo = new THREE.TubeGeometry(curve, 14, link.kind === 'comms' ? 0.14 : 0.11, 6, false);
      const color =
        link.overloaded
          ? '#E09F2D'
          : link.kind === 'water'
            ? '#38B6FF'
            : link.kind === 'comms'
              ? '#A6F0FF'
              : '#4FD1E5';
      return { id: link.id, geo, color };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linksKey]);

  useEffect(() => {
    return () => {
      for (const c of conduits) c.geo.dispose();
    };
  }, [conduits]);

  return (
    <group name="game_network_conduits">
      {conduits.map((c) => (
        <mesh key={c.id} geometry={c.geo}>
          <meshBasicMaterial color={c.color} transparent opacity={0.62} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function PlacementGhost({
  blueprintId,
  cursorPos,
  validation,
  sim,
}: {
  blueprintId: BuildingBlueprintId;
  cursorPos: { x: number; z: number };
  validation: PlacementValidation;
  sim: RebootGameSim;
}) {
  const bp = BUILDING_CATALOG[blueprintId];
  const snapped = sim.snapToGrid(cursorPos.x, cursorPos.z);
  const y = sampleWorldHeight(snapped.x, snapped.z) + 0.18;

  const color = !validation.valid
    ? '#D94A4A'
    : (bp.powerKw < 0 && !validation.connectedToGrid) || (bp.waterSupply < 0 && !validation.connectedToWater)
      ? '#E09F2D'
      : STYLE_TOKENS.palette['selection-green'].hex;

  const radius = bp.powerRadius > 0 ? bp.powerRadius : bp.waterRadius > 0 ? bp.waterRadius : 0;

  return (
    <group position={[snapped.x, y, snapped.z]}>
      <mesh>
        <boxGeometry args={[bp.width, 0.35, bp.depth]} />
        <meshBasicMaterial color={color} transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
        <ringGeometry args={[Math.max(bp.width, bp.depth) * 0.52, Math.max(bp.width, bp.depth) * 0.58, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} depthWrite={false} />
      </mesh>
      {radius > 0 && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
          <ringGeometry args={[radius - 0.35, radius, 48]} />
          <meshBasicMaterial
            color={bp.waterRadius > 0 ? '#38B6FF' : '#4FD1E5'}
            transparent
            opacity={0.45}
            depthWrite={false}
          />
        </mesh>
      )}
      {validation.blockingHarvestIds?.map((id) => {
        const bNode = sim.getSalvageNode(id);
        if (!bNode) return null;
        return (
          <mesh
            key={`blk-${id}`}
            position={[bNode.x - snapped.x, sampleWorldHeight(bNode.x, bNode.z) - y + 0.25, bNode.z - snapped.z]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <ringGeometry args={[1.25, 1.75, 24]} />
            <meshBasicMaterial color="#FF9F1C" transparent opacity={0.92} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

function FlowCorridorMarkers() {
  const markers: Array<{ label: string; x: number; z: number; color: string }> = [
    { label: 'Old City Spur', x: -74, z: 22, color: '#4FD1E5' },
    { label: 'Industrial Road', x: 58, z: 10, color: '#E09F2D' },
    { label: 'Gorge Ford', x: -7, z: 72, color: '#38B6FF' },
    { label: 'North Plateau Pass', x: 42, z: -46, color: '#4FB373' },
  ];
  return (
    <group name="game_flow_markers">
      {markers.map((m) => (
        <mesh
          key={m.label}
          position={[m.x, sampleWorldHeight(m.x, m.z) + 0.14, m.z]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <ringGeometry args={[1.4, 2.0, 16]} />
          <meshBasicMaterial color={m.color} transparent opacity={0.42} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

function GameWorldInner({
  sim,
  qualityPreset,
  showOutline,
  buildMode,
  hoverGround,
  hoverValidation,
  selection,
  broadcastActive,
  focusTarget,
  pulsesRef,
  onHoverGround,
  onPlaceAt,
  onSelect,
  onContextGround,
  onContextBuilding,
  onContextNode,
  onTickUi,
}: {
  sim: RebootGameSim;
  qualityPreset: GraphicsQualityPreset;
  showOutline: boolean;
  buildMode: BuildingBlueprintId | null;
  hoverGround: { x: number; z: number } | null;
  hoverValidation: PlacementValidation | null;
  selection: GameSelection;
  broadcastActive: boolean;
  focusTarget: { x: number; z: number; zoom?: number; ts: number } | null;
  pulsesRef: React.MutableRefObject<PulseRing[]>;
  onHoverGround: (pos: { x: number; z: number }) => void;
  onPlaceAt: (x: number, z: number) => void;
  onSelect: (sel: GameSelection) => void;
  onContextGround: (x: number, z: number, shift: boolean) => void;
  onContextBuilding: (buildingId: string) => void;
  onContextNode: (nodeId: string) => void;
  onTickUi: () => void;
}) {
  const qualityConfig = GRAPHICS_PRESETS[qualityPreset];
  const worldFocusRef = useRef(new THREE.Vector3(8, 1, 2));
  const pulseRingRef = useRef<THREE.Mesh | null>(null);
  const rightDownPosRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (e.button === 2) rightDownPosRef.current = { x: e.clientX, y: e.clientY };
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, []);

  const isRightDrag = (e: ThreeEvent<MouseEvent>): boolean => {
    const start = rightDownPosRef.current;
    if (!start) return false;
    return Math.hypot(e.nativeEvent.clientX - start.x, e.nativeEvent.clientY - start.y) > 6;
  };

  const loadedModels = useGLTF(ALL_GAME_MODEL_URLS, false, false, configureMeshoptLoader);
  const modelMap = useMemo(() => {
    const map = new Map<string, LoadedGltfLike>();
    ALL_GAME_MODEL_URLS.forEach((url, i) => {
      map.set(url, loadedModels[i]);
    });
    return map;
  }, [loadedModels]);

  const resourceGltf = modelMap.get(PHASE3_MODEL_URLS['p3-resource-props-kit']);
  const toolsGltf = modelMap.get(PHASE3_MODEL_URLS['p3-tools-equipment-kit']);

  const hudClock = useRef(0);
  useFrame((_state, delta) => {
    sim.advanceFrame(Math.min(delta, 0.1));
    const sounds = sim.consumeSoundEvents();
    for (const sfx of sounds) {
      playUiSound(sfx === 'harvest' ? 'confirm' : sfx);
    }
    hudClock.current += delta;
    if (hudClock.current >= 0.25) {
      hudClock.current = 0;
      onTickUi();
    }

    if (pulseRingRef.current) {
      const latest = pulsesRef.current[pulsesRef.current.length - 1];
      if (latest) {
        const age = performance.now() / 1000 - latest.createdAt;
        if (age >= 0 && age < 0.75) {
          const t = age / 0.75;
          pulseRingRef.current.visible = true;
          pulseRingRef.current.position.set(latest.x, latest.y + 0.12, latest.z);
          pulseRingRef.current.scale.setScalar(0.5 + t * 1.9);
          (pulseRingRef.current.material as THREE.MeshBasicMaterial).color.set(latest.color);
          (pulseRingRef.current.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.85;
        } else {
          pulseRingRef.current.visible = false;
        }
      } else {
        pulseRingRef.current.visible = false;
      }
    }
  });

  return (
    <>
      <OrthographicCamera makeDefault position={[140, 120, 140]} zoom={16} near={-400} far={1400} />
      <RebootLightingRig
        shadowExtent={qualityConfig.shadowExtent}
        shadowMapSize={qualityConfig.shadowMapSize}
        enableHorizonFog
        shadowFocusRef={worldFocusRef}
      />
      <GameCameraController
        focusTarget={focusTarget}
        worldFocusRef={worldFocusRef}
      />

      <RebootWorldMap
        showOutline={showOutline}
        qualityConfig={qualityConfig}
        focusPosRef={worldFocusRef}
        approvedLandmarks
        approvedRoadside
        excludePlacementKeys={sim.excludedWorldPlacementKeys}
        onExternalGroundPointerMove={(e) => {
          if (buildMode) onHoverGround({ x: e.point.x, z: e.point.z });
        }}
        onExternalGroundClick={(e) => {
          if (buildMode) {
            onPlaceAt(e.point.x, e.point.z);
          } else {
            onSelect(null);
          }
        }}
        onExternalGroundRightClick={(e) => {
          e.stopPropagation();
          e.nativeEvent.preventDefault();
          if (isRightDrag(e)) return;
          onContextGround(e.point.x, e.point.z, e.nativeEvent.shiftKey);
        }}
      >
        <FlowCorridorMarkers />
        <NetworkConduitLayer sim={sim} />

        {sim.buildings.map((b) => (
          <GameBuildingEntity
            key={b.id}
            building={b}
            modelMap={modelMap}
            showOutline={showOutline}
            isSelected={selection?.kind === 'building' && selection.id === b.id}
            broadcastActive={broadcastActive}
            onSelect={(_e, id) => onSelect({ kind: 'building', id })}
            onContext={(e, id) => {
              if (!isRightDrag(e)) onContextBuilding(id);
            }}
          />
        ))}

        {sim.salvageNodes
          .filter((n) => n.nodeCategory === 'cache' || n.nodeCategory === 'scrap-pile')
          .map((n) => (
            <SalvageNodeEntity
              key={n.id}
              node={n}
              resourceGltf={resourceGltf}
              isSelected={selection?.kind === 'node' && selection.id === n.id}
              onSelect={(_e, id) => onSelect({ kind: 'node', id })}
              onContext={(e, id) => {
                if (!isRightDrag(e)) onContextNode(id);
              }}
            />
          ))}

        <DynamicNatureLayer
          sim={sim}
          selection={selection}
          onSelect={(_e, id) => onSelect({ kind: 'node', id })}
          onContext={(e, id) => {
            if (!isRightDrag(e)) onContextNode(id);
          }}
        />

        {sim.units.map((u) => (
          <GameUnitEntity
            key={u.id}
            unit={u}
            charGltf={modelMap.get(PHASE3_MODEL_URLS[u.assetId])}
            resourceGltf={resourceGltf}
            toolsGltf={toolsGltf}
            showOutline={showOutline}
            isSelected={selection?.kind === 'unit' && selection.id === u.id}
            onSelect={(_e, id) => onSelect({ kind: 'unit', id })}
          />
        ))}

        {sim.vehicles.map((v) => (
          <GameVehicleEntity
            key={v.id}
            vehicle={v}
            truckGltf={modelMap.get(PHASE3_MODEL_URLS[v.assetId])}
            cargoGltf={resourceGltf}
          />
        ))}

        {buildMode && hoverGround && hoverValidation && (
          <PlacementGhost
            blueprintId={buildMode}
            cursorPos={hoverGround}
            validation={hoverValidation}
            sim={sim}
          />
        )}

        <mesh ref={pulseRingRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
          <ringGeometry args={[0.75, 1.0, 28]} />
          <meshBasicMaterial color="#4FD1E5" transparent opacity={0.8} depthWrite={false} />
        </mesh>
      </RebootWorldMap>
    </>
  );
}

export function GameScene({
  sim,
  qualityPreset,
  showOutline,
  buildMode,
  hoverGround,
  hoverValidation,
  selection,
  broadcastActive,
  focusTarget,
  pulsesRef,
  onHoverGround,
  onPlaceAt,
  onSelect,
  onContextGround,
  onContextBuilding,
  onContextNode,
  onTickUi,
}: {
  sim: RebootGameSim;
  qualityPreset: GraphicsQualityPreset;
  showOutline: boolean;
  buildMode: BuildingBlueprintId | null;
  hoverGround: { x: number; z: number } | null;
  hoverValidation: PlacementValidation | null;
  selection: GameSelection;
  broadcastActive: boolean;
  focusTarget: { x: number; z: number; zoom?: number; ts: number } | null;
  pulsesRef: React.MutableRefObject<PulseRing[]>;
  onHoverGround: (pos: { x: number; z: number }) => void;
  onPlaceAt: (x: number, z: number) => void;
  onSelect: (sel: GameSelection) => void;
  onContextGround: (x: number, z: number, shift: boolean) => void;
  onContextBuilding: (buildingId: string) => void;
  onContextNode: (nodeId: string) => void;
  onTickUi: () => void;
}) {
  const qualityConfig = GRAPHICS_PRESETS[qualityPreset];
  return (
    <Canvas
      shadows
      dpr={qualityConfig.dpr}
      gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.04 }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Suspense fallback={null}>
        <GameWorldInner
          sim={sim}
          qualityPreset={qualityPreset}
          showOutline={showOutline}
          buildMode={buildMode}
          hoverGround={hoverGround}
          hoverValidation={hoverValidation}
          selection={selection}
          broadcastActive={broadcastActive}
          focusTarget={focusTarget}
          pulsesRef={pulsesRef}
          onHoverGround={onHoverGround}
          onPlaceAt={onPlaceAt}
          onSelect={onSelect}
          onContextGround={onContextGround}
          onContextBuilding={onContextBuilding}
          onContextNode={onContextNode}
          onTickUi={onTickUi}
        />
      </Suspense>
    </Canvas>
  );
}
