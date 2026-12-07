import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls, OrthographicCamera, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneWithSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { STYLE_TOKENS, getPaletteHex } from '../style/tokens';
import { GRAPHICS_PRESETS, type GraphicsQualityPreset } from '../style/graphicsPresets';
import { configureMeshoptLoader } from '../render/gltfLoader';
import { computeIsometricFraming } from '../render/camera';
import { RebootLightingRig } from '../render/lighting';
import { applyRebootSurfaceStyle } from '../render/outlines';
import { RebootWorldMap } from '../world/RebootWorldMap';
import type { SelectedEntityRef } from '../world/LivingWorldScene';
import type { LivingWorldSim } from '../sim/sandboxWorld';
import { sampleWorldHeight } from '../world/mapTerrain';
import type { CameraPreset, CatalogAsset } from './types';

import { WORLD_LOCATIONS, type AssetVisualState, type WorldLocationId } from './sceneOptions';
import { FEEDBACK_COLORS } from '../style/feedbackColors';

function resolveConstructionUrl(asset: CatalogAsset): string {
  const dims = asset.export.dimensions;
  if (!dims) return '/models/wip-p2-construction-2x2.glb';
  if (dims.width >= 10 && dims.depth >= 10) return '/models/wip-p2-construction-3x3.glb';
  if (dims.width <= 5 && dims.depth <= 5) return '/models/wip-p2-construction-1x1.glb';
  if (Math.min(dims.width, dims.depth) <= 5) return '/models/wip-p2-construction-2x1.glb';
  return '/models/wip-p2-construction-2x2.glb';
}

function applyVisualStateMaterialOverrides(root: THREE.Object3D, state: AssetVisualState): () => void {
  if (state === 'operational' || state === 'construction') return () => {};
  const inactiveTint = new THREE.Color(FEEDBACK_COLORS.inactiveTint);
  const damagedTint = new THREE.Color(FEEDBACK_COLORS.damagedTint);
  const damagedEmissive = new THREE.Color(FEEDBACK_COLORS.damagedEmissive);
  const ownedMaterials: THREE.Material[] = [];
  const originals: Array<{ mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }> = [];

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
    originals.push({ mesh: obj, material: obj.material });
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const cloned = mats.map((m) => {
      if (!(m instanceof THREE.MeshStandardMaterial)) return m;
      const cm = m.clone();
      if (state === 'inactive') {
        cm.color.multiply(inactiveTint);
        cm.emissiveIntensity = 0;
        cm.roughness = Math.min(0.96, cm.roughness + 0.08);
      } else if (state === 'damaged') {
        cm.color.multiply(damagedTint);
        cm.roughness = Math.min(0.98, cm.roughness + 0.16);
        const hasEmissive = cm.emissive.r + cm.emissive.g + cm.emissive.b > 0.05;
        if (hasEmissive && cm.emissiveIntensity > 0) {
          cm.emissive.copy(damagedEmissive);
          cm.emissiveIntensity = 0.75;
        }
      }
      cm.needsUpdate = true;
      ownedMaterials.push(cm);
      return cm;
    });
    obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
  });

  return () => {
    for (const entry of originals) entry.mesh.material = entry.material;
    for (const material of ownedMaterials) material.dispose();
  };
}

interface LoadedModelProps {
  url: string;
  position?: [number, number, number];
  showOutline: boolean;
  turntable: boolean;
  visualState?: AssetVisualState;
  activeClip?: string | null;
  selected?: boolean;
  onSelect?: () => void;
  onBoundsReady?: (bounds: THREE.Box3) => void;
  onAnimationsReady?: (names: string[]) => void;
}

const DEFAULT_POSITION: [number, number, number] = [0, 0, 0];

function LoadedModel({
  url,
  position = DEFAULT_POSITION,
  showOutline,
  turntable,
  visualState = 'operational',
  activeClip,
  selected,
  onSelect,
  onBoundsReady,
  onAnimationsReady,
}: LoadedModelProps) {
  const gltf = useGLTF(url, false, false, configureMeshoptLoader);
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const onAnimationsReadyRef = useRef(onAnimationsReady);
  useEffect(() => {
    onAnimationsReadyRef.current = onAnimationsReady;
  }, [onAnimationsReady]);
  const [px, py, pz] = position;

  const clonedScene = useMemo(() => cloneWithSkeleton(gltf.scene), [gltf.scene]);
  useLayoutEffect(
    () => applyVisualStateMaterialOverrides(clonedScene, visualState),
    [clonedScene, visualState],
  );
  useEffect(() => applyRebootSurfaceStyle(clonedScene, showOutline), [clonedScene, showOutline]);

  useEffect(() => {
    const names = (gltf.animations ?? []).map((c) => c.name);
    onAnimationsReadyRef.current?.(names);
  }, [gltf.animations]);

  useEffect(() => {
    if (!gltf.animations || gltf.animations.length === 0) return;
    if (visualState === 'inactive' || visualState === 'damaged') return;
    const mixer = new THREE.AnimationMixer(clonedScene);
    const chosen =
      (activeClip ? gltf.animations.find((c) => c.name === activeClip) : undefined) ??
      gltf.animations.find((c) => c.name === 'Idle_Loop') ??
      gltf.animations[0];
    if (chosen) {
      mixer.clipAction(chosen).reset().play();
    }
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedScene);
      mixerRef.current = null;
    };
  }, [clonedScene, gltf.animations, visualState, activeClip]);

  useEffect(() => {
    if (!onBoundsReady) return;
    clonedScene.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clonedScene);
    box.translate(new THREE.Vector3(px, py, pz));
    onBoundsReady(box);
  }, [clonedScene, px, py, pz, onBoundsReady]);

  useFrame((_, delta) => {
    if (turntable && groupRef.current) {
      groupRef.current.rotation.y += delta * 0.45;
    }
    mixerRef.current?.update(Math.min(delta, 0.05));
  });

  return (
    <group
      ref={groupRef}
      position={position}
      onClick={(e) => {
        if (onSelect) {
          e.stopPropagation();
          onSelect();
        }
      }}
    >
      <primitive object={clonedScene} />
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
          <ringGeometry args={[1.15, 1.32, 32]} />
          <meshBasicMaterial color={STYLE_TOKENS.palette['selection-green'].hex} transparent opacity={0.85} />
        </mesh>
      )}
    </group>
  );
}

function HumanScaleSilhouette({ position }: { position: [number, number, number] }) {
  const h = STYLE_TOKENS.scale['character-height'];
  return (
    <group position={position}>
      <mesh position={[-0.11, 0.42, 0]} castShadow>
        <boxGeometry args={[0.14, 0.84, 0.16]} />
        <meshStandardMaterial color={getPaletteHex('accent-teal')} roughness={0.85} transparent opacity={0.78} />
      </mesh>
      <mesh position={[0.11, 0.42, 0]} castShadow>
        <boxGeometry args={[0.14, 0.84, 0.16]} />
        <meshStandardMaterial color={getPaletteHex('accent-teal')} roughness={0.85} transparent opacity={0.78} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <boxGeometry args={[0.42, 0.62, 0.24]} />
        <meshStandardMaterial color={getPaletteHex('safety-amber')} roughness={0.8} transparent opacity={0.78} />
      </mesh>
      <mesh position={[0, h - 0.16, 0]} castShadow>
        <sphereGeometry args={[0.14, 12, 10]} />
        <meshStandardMaterial color={getPaletteHex('concrete-light')} roughness={0.8} transparent opacity={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <ringGeometry args={[0.38, 0.46, 24]} />
        <meshBasicMaterial color={STYLE_TOKENS.palette['selection-green'].hex} transparent opacity={0.75} />
      </mesh>
    </group>
  );
}

function CrateScaleReference({ position }: { position: [number, number, number] }) {
  const s = STYLE_TOKENS.scale['crate-size'];
  return (
    <mesh position={[position[0], s / 2, position[2]]} castShadow receiveShadow>
      <boxGeometry args={[s, s, s]} />
      <meshStandardMaterial color={getPaletteHex('wood-crate')} roughness={0.88} transparent opacity={0.55} />
    </mesh>
  );
}

const _panFwd = new THREE.Vector3();
const _panRight = new THREE.Vector3();
const _panUp = new THREE.Vector3(0, 1, 0);
const _panMove = new THREE.Vector3();
const _panNext = new THREE.Vector3();

function ShadowModeSync({ softShadows }: { softShadows: boolean }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const nextType = softShadows ? THREE.PCFShadowMap : THREE.BasicShadowMap;
    if (gl.shadowMap.type !== nextType) {
      gl.shadowMap.type = nextType;
      gl.shadowMap.needsUpdate = true;
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m.needsUpdate = true;
        }
      });
    }
  }, [gl, scene, softShadows]);
  return null;
}

function CameraController({
  preset,
  trigger,
  focusBounds,
  isWorldMode,
  showLivingWorld,
  cameraFocusTarget,
  worldFocusRef,
}: {
  preset: CameraPreset;
  trigger: number;
  focusBounds: THREE.Box3;
  isWorldMode: boolean;
  showLivingWorld: boolean;
  cameraFocusTarget?: { x: number; z: number; ts: number } | null;
  worldFocusRef: React.MutableRefObject<THREE.Vector3>;
}) {
  const { camera, size } = useThree();
  const controlsRef = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const keysRef = useRef<Set<string>>(new Set());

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

  useEffect(() => {
    const fill = isWorldMode ? 0.64 : 0.46;
    const framing = computeIsometricFraming(focusBounds, size.width, size.height, preset, fill);
    // Pull orthographic camera far back in 560m world mode so tall perimeter mountains NEVER clip the near plane!
    if (isWorldMode) {
      const dir = framing.position.clone().sub(framing.target).normalize();
      framing.position.copy(framing.target).addScaledVector(dir, 340);
    }
    camera.position.copy(framing.position);
    camera.lookAt(framing.target);
    if (camera instanceof THREE.OrthographicCamera) {
      const radius = Math.max(0.45, focusBounds.getSize(new THREE.Vector3()).length() * 0.5);
      const minVp = Math.max(200, Math.min(size.width, size.height));
      const desiredZoom = isWorldMode
        ? THREE.MathUtils.clamp((minVp * fill) / (radius * 1.75), 2.5, 85)
        : framing.zoom;
      camera.zoom = desiredZoom;
      camera.updateProjectionMatrix();
    }
    if (controlsRef.current) {
      controlsRef.current.target.copy(framing.target);
      controlsRef.current.update();
    }
  }, [preset, trigger, focusBounds, isWorldMode, size.width, size.height, camera]);

  useEffect(() => {
    if (!isWorldMode || !cameraFocusTarget || !controlsRef.current) return;
    const ty = sampleWorldHeight(cameraFocusTarget.x, cameraFocusTarget.z) + 1.0;
    const nextTarget = new THREE.Vector3(cameraFocusTarget.x, ty, cameraFocusTarget.z);
    const delta = nextTarget.clone().sub(controlsRef.current.target);
    controlsRef.current.target.copy(nextTarget);
    camera.position.add(delta);
    if (camera instanceof THREE.OrthographicCamera && camera.zoom < 18) {
      camera.zoom = 24;
      camera.updateProjectionMatrix();
    }
    controlsRef.current.update();
  }, [cameraFocusTarget, isWorldMode, camera]);

  // Smooth WASD / Arrow-key RTS map panning along camera-relative XZ ground plane + live focus sync
  useFrame((_, delta) => {
    if (!isWorldMode || !controlsRef.current) return;
    worldFocusRef.current.copy(controlsRef.current.target);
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
    const zoomScale = camera instanceof THREE.OrthographicCamera ? Math.max(0.6, 26 / camera.zoom) : 1;
    const speed = 34 * zoomScale * Math.min(delta, 0.05);

    _panMove
      .set(0, 0, 0)
      .addScaledVector(_panRight, mx * speed)
      .addScaledVector(_panFwd, -mz * speed);

    // Clamp target inside playable 376x376m RTS world bounds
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
      minZoom={isWorldMode ? 2.5 : STYLE_TOKENS.camera.minZoom}
      maxZoom={isWorldMode ? 48 : STYLE_TOKENS.camera.maxZoom}
      maxPolarAngle={Math.PI / 2 - 0.04}
      mouseButtons={
        isWorldMode && showLivingWorld ? { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN } : undefined
      }
    />
  );
}

function RebootGround({ showGrid }: { showGrid: boolean }) {
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial
          color={STYLE_TOKENS.palette['ground-grass'].hex}
          roughness={0.95}
          metalness={0}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.008, 0]} receiveShadow>
        <planeGeometry args={[20, 20]} />
        <meshStandardMaterial
          color={STYLE_TOKENS.palette['ground-dirt'].hex}
          roughness={0.94}
          metalness={0}
        />
      </mesh>
      {showGrid && (
        <Grid
          position={[0, 0.004, 0]}
          args={[32, 32]}
          cellSize={1}
          cellThickness={0.5}
          cellColor={FEEDBACK_COLORS.gridCell}
          sectionSize={STYLE_TOKENS.scale['grid-tile']}
          sectionThickness={1.25}
          sectionColor={getPaletteHex('steel-dark')}
          fadeDistance={48}
          fadeStrength={1}
        />
      )}
    </group>
  );
}

interface RebootPerfSnapshot {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  sceneMeshes: number;
  skinnedMeshes: number;
  outlineMeshes: number;
  instancedMeshes: number;
  shadowCasters: number;
  hasLivingWorld: boolean;
  hasPhase2Overlay: boolean;
  hasPhase3Overlay: boolean;
  sampleCount: number;
  avgFrameMs: number;
  p95FrameMs: number;
  fps: number;
}

declare global {
  interface Window {
    __REBOOT_PERF__?: RebootPerfSnapshot;
    __REBOOT_RESET_PERF__?: () => void;
  }
}

function PerfReporter() {
  const { gl, scene } = useThree();
  const samplesRef = useRef<number[]>([]);
  const lastSampleTime = useRef<number>(0);
  const frameAccum = useRef<number>(0);
  const resetArmed = useRef<boolean>(false);
  const lastRenderStats = useRef<{ calls: number; triangles: number }>({ calls: 0, triangles: 0 });

  useEffect(() => {
    window.__REBOOT_RESET_PERF__ = () => {
      samplesRef.current = [];
      lastSampleTime.current = 0;
      resetArmed.current = true;
    };
    const prevAfter = scene.onAfterRender;
    scene.onAfterRender = (renderer, sc, cam, geometry, material, group) => {
      if (typeof prevAfter === 'function')
        prevAfter.call(scene, renderer, sc, cam, geometry, material, group);
      lastRenderStats.current = {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
      };
      if (window.__REBOOT_PERF__) {
        window.__REBOOT_PERF__.calls = renderer.info.render.calls;
        window.__REBOOT_PERF__.triangles = renderer.info.render.triangles;
        window.__REBOOT_PERF__.geometries = renderer.info.memory.geometries;
        window.__REBOOT_PERF__.textures = renderer.info.memory.textures;
        window.__REBOOT_PERF__.programs = renderer.info.programs?.length ?? 0;
      }
    };
    return () => {
      scene.onAfterRender = prevAfter;
      delete window.__REBOOT_RESET_PERF__;
    };
  }, [scene]);

  const cachedCounts = useRef({
    sceneMeshes: 0,
    skinnedMeshes: 0,
    outlineMeshes: 0,
    instancedMeshes: 0,
    shadowCasters: 0,
    hasLivingWorld: false,
    hasPhase2Overlay: false,
    hasPhase3Overlay: false,
  });

  useFrame(() => {
    const now = performance.now();
    if (lastSampleTime.current > 0) {
      const dt = now - lastSampleTime.current;
      // Exclude initial unmounted startup frames before frame 4; keep all post-reset steady frames
      if (dt > 0 && (resetArmed.current || (dt < 1500 && frameAccum.current > 4))) {
        samplesRef.current.push(dt);
        if (samplesRef.current.length > 60) samplesRef.current.shift();
      }
    }
    lastSampleTime.current = now;
    frameAccum.current += 1;

    // Traverse scene graph sparingly (every 45 frames or on explicit reset) to avoid per-frame CPU overhead
    if (frameAccum.current === 6 || frameAccum.current % 45 === 0 || resetArmed.current) {
      let sceneMeshes = 0;
      let skinnedMeshes = 0;
      let outlineMeshes = 0;
      let instancedMeshes = 0;
      let shadowCasters = 0;
      scene.traverse((obj) => {
        if (obj instanceof THREE.InstancedMesh) instancedMeshes += 1;
        else if (obj instanceof THREE.SkinnedMesh) skinnedMeshes += 1;
        if (obj instanceof THREE.Mesh) {
          sceneMeshes += 1;
          if (obj.name === '__reboot_outline') outlineMeshes += 1;
          if (obj.castShadow) shadowCasters += 1;
        }
      });
      cachedCounts.current = {
        sceneMeshes,
        skinnedMeshes,
        outlineMeshes,
        instancedMeshes,
        shadowCasters,
        hasLivingWorld: Boolean(scene.getObjectByName('reboot_living_world_sandbox')),
        hasPhase2Overlay: Boolean(scene.getObjectByName('phase2_wip_world_preview_overlay')),
        hasPhase3Overlay: Boolean(scene.getObjectByName('phase3_wip_world_preview_overlay')),
      };
    }

    if (samplesRef.current.length > 0 && (frameAccum.current % 8 === 0 || resetArmed.current)) {
      resetArmed.current = false;
      const sorted = [...samplesRef.current].sort((a, b) => a - b);
      const avg = sorted.reduce((s, v) => s + v, 0) / sorted.length;
      const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))];
      window.__REBOOT_PERF__ = {
        calls: lastRenderStats.current.calls,
        triangles: lastRenderStats.current.triangles,
        geometries: gl.info.memory.geometries,
        textures: gl.info.memory.textures,
        programs: gl.info.programs?.length ?? 0,
        ...cachedCounts.current,
        sampleCount: samplesRef.current.length,
        avgFrameMs: Number(avg.toFixed(2)),
        p95FrameMs: Number(p95.toFixed(2)),
        fps: Number((1000 / Math.max(0.1, avg)).toFixed(1)),
      };
    }
  });
  return null;
}

export interface SceneCanvasProps {
  mode: 'single' | 'combined' | 'world';
  worldLocation: WorldLocationId;
  selectedAsset: CatalogAsset | null;
  combinedAssets: CatalogAsset[];
  onSelectAsset: (asset: CatalogAsset) => void;
  preset: CameraPreset;
  presetTrigger: number;
  showGrid: boolean;
  showScaleRefs: boolean;
  showOutline: boolean;
  showGraybox: boolean;
  showLivingWorld?: boolean;
  showPhase2Preview: boolean;
  showPhase3Preview?: boolean;
  showReferenceCandidates: boolean;
  catalogAssets: CatalogAsset[];
  visualState: AssetVisualState;
  activeClip?: string | null;
  onAnimationsReady?: (names: string[]) => void;
  turntable: boolean;
  selectedEntity?: SelectedEntityRef | null;
  onSelectEntity?: (sel: SelectedEntityRef | null) => void;
  onSimReady?: (sim: LivingWorldSim) => void;
  onHudPulse?: () => void;
  cameraFocusTarget?: { x: number; z: number; ts: number } | null;
  qualityPreset?: GraphicsQualityPreset;
}

export function SceneCanvas({
  mode,
  worldLocation,
  selectedAsset,
  combinedAssets,
  onSelectAsset,
  preset,
  presetTrigger,
  showGrid,
  showScaleRefs,
  showOutline,
  showGraybox,
  showLivingWorld = false,
  showPhase2Preview,
  showPhase3Preview = false,
  showReferenceCandidates,
  catalogAssets,
  visualState,
  activeClip,
  onAnimationsReady,
  turntable,
  selectedEntity = null,
  onSelectEntity,
  onSimReady,
  onHudPulse,
  cameraFocusTarget = null,
  qualityPreset = 'high',
}: SceneCanvasProps) {
  const qualityConfig = GRAPHICS_PRESETS[qualityPreset];
  const worldFocusRef = useRef(new THREE.Vector3(0, 0, 0));
  const [singleBounds, setSingleBounds] = useState<THREE.Box3>(
    () => new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1.5, 1)),
  );

  const handleSingleBounds = useCallback((box: THREE.Box3) => {
    setSingleBounds(box.clone());
  }, []);

  const placedCombined = useMemo(() => {
    const withGlb = combinedAssets.filter((a) => Boolean(a.export.publicUrl));
    const cols = Math.max(1, Math.ceil(Math.sqrt(withGlb.length)));
    const gap = STYLE_TOKENS.scale['grid-tile'];
    const rows = Math.ceil(withGlb.length / cols);
    const widths = Array<number>(cols).fill(gap);
    const depths = Array<number>(rows).fill(gap);
    withGlb.forEach((asset, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      widths[col] = Math.max(widths[col], asset.export.dimensions?.width ?? gap);
      depths[row] = Math.max(depths[row], asset.export.dimensions?.depth ?? gap);
    });
    function centers(sizes: number[]) {
      let edge = -(sizes.reduce((sum, size) => sum + size, 0) + Math.max(0, sizes.length - 1) * gap) / 2;
      return sizes.map((size) => {
        const center = edge + size / 2;
        edge += size + gap;
        return center;
      });
    }
    const xs = centers(widths);
    const zs = centers(depths);
    return withGlb.map((asset, index) => ({
      asset,
      position: [xs[index % cols], 0, zs[Math.floor(index / cols)]] as [number, number, number],
    }));
  }, [combinedAssets]);

  const activeFocusBounds = useMemo(() => {
    if (mode === 'world') {
      const loc = WORLD_LOCATIONS[worldLocation];
      const [tx, ty, tz] = loc.target;
      const hs = loc.halfSpan;
      return new THREE.Box3(
        new THREE.Vector3(tx - hs, Math.max(0, ty - 1), tz - hs),
        new THREE.Vector3(tx + hs, ty + 3.5, tz + hs),
      );
    }
    if (mode === 'single') {
      const b = singleBounds.clone();
      if (showScaleRefs) {
        b.expandByPoint(new THREE.Vector3(-2.6, 1.8, 1.8));
      }
      return b;
    }
    const combinedBox = new THREE.Box3(new THREE.Vector3(-2, 0, -2), new THREE.Vector3(2, 2, 2));
    for (const p of placedCombined) {
      const { width = 4, height = 3, depth = 4 } = p.asset.export.dimensions ?? {};
      combinedBox.expandByPoint(new THREE.Vector3(p.position[0] - width / 2, 0, p.position[2] - depth / 2));
      combinedBox.expandByPoint(
        new THREE.Vector3(p.position[0] + width / 2, height, p.position[2] + depth / 2),
      );
    }
    return combinedBox;
  }, [mode, worldLocation, singleBounds, showScaleRefs, placedCombined]);

  const findAsset = (id: string) => catalogAssets.find((asset) => asset.id === id);

  return (
    <Canvas
      shadows={{
        type: qualityConfig.softShadows ? THREE.PCFShadowMap : THREE.BasicShadowMap,
      }}
      dpr={qualityConfig.dpr}
      onContextMenu={(e) => {
        if (mode === 'world' && showLivingWorld) e.preventDefault();
      }}
      gl={{
        antialias: qualityPreset !== 'low',
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: STYLE_TOKENS.lighting.exposure,
      }}
    >
      <ShadowModeSync softShadows={qualityConfig.softShadows} />
      <OrthographicCamera
        makeDefault
        position={[180, 180, 180]}
        zoom={STYLE_TOKENS.camera.defaultZoom}
        near={STYLE_TOKENS.camera.near}
        far={1200}
      />
      <CameraController
        preset={preset}
        trigger={presetTrigger}
        focusBounds={activeFocusBounds}
        isWorldMode={mode === 'world'}
        showLivingWorld={showLivingWorld}
        cameraFocusTarget={cameraFocusTarget}
        worldFocusRef={worldFocusRef}
      />
      <RebootLightingRig
        shadowExtent={mode === 'world' ? qualityConfig.shadowExtent : 22}
        shadowMapSize={mode === 'world' ? qualityConfig.shadowMapSize : 2048}
        enableHorizonFog={mode === 'world'}
        shadowFocusRef={mode === 'world' ? worldFocusRef : undefined}
      />
      <PerfReporter />

      {mode !== 'world' && <RebootGround showGrid={showGrid} />}

      {mode !== 'world' && showScaleRefs && (
        <>
          <HumanScaleSilhouette position={[-2.0, 0, 1.6]} />
          <CrateScaleReference position={[-3.2, 0, 1.6]} />
        </>
      )}

      <Suspense fallback={null}>
        {mode === 'world' && (
          <RebootWorldMap
            showOutline={showOutline}
            qualityConfig={qualityConfig}
            focusPosRef={worldFocusRef}
            showGraybox={showGraybox}
            showLivingWorld={showLivingWorld}
            showPhase2Preview={showPhase2Preview}
            showPhase3Preview={showPhase3Preview}
            catalogAssets={catalogAssets}
            showReferenceCandidates={showReferenceCandidates}
            approvedLandmarks={findAsset('p1-geological-landmarks')?.approvals.reference.approved}
            approvedRoadside={findAsset('p1-roadside-infrastructure')?.approvals.reference.approved}
            natureTreesUrl={findAsset('p1-nature-trees-kit')?.export.publicUrl ?? undefined}
            natureRocksUrl={findAsset('p1-nature-rocks-kit')?.export.publicUrl ?? undefined}
            selectedEntity={selectedEntity}
            onSelectEntity={onSelectEntity}
            onSimReady={onSimReady}
            onHudPulse={onHudPulse}
          />
        )}

        {mode === 'single' && selectedAsset?.export.publicUrl && (
          <LoadedModel
            key={`${selectedAsset.id}-${visualState}-${selectedAsset.export.publicUrl}-${showOutline}`}
            url={
              visualState === 'construction'
                ? resolveConstructionUrl(selectedAsset)
                : selectedAsset.export.publicUrl
            }
            showOutline={showOutline}
            turntable={turntable}
            visualState={visualState}
            activeClip={activeClip}
            onBoundsReady={handleSingleBounds}
            onAnimationsReady={onAnimationsReady}
          />
        )}

        {mode === 'combined' &&
          placedCombined.map(({ asset, position }) => (
            <LoadedModel
              key={`${asset.id}-${asset.export.publicUrl}-${showOutline}`}
              url={asset.export.publicUrl!}
              position={position}
              showOutline={showOutline}
              turntable={false}
              selected={selectedAsset?.id === asset.id}
              onSelect={() => onSelectAsset(asset)}
            />
          ))}
      </Suspense>
    </Canvas>
  );
}
