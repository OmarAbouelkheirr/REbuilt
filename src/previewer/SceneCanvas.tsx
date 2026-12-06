import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Grid, OrbitControls, OrthographicCamera, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { STYLE_TOKENS } from '../style/tokens';
import { configureMeshoptLoader } from '../render/gltfLoader';
import { computeIsometricFraming } from '../render/camera';
import { RebootLightingRig } from '../render/lighting';
import { applyRebootSurfaceStyle } from '../render/outlines';
import { RebootWorldMap } from '../world/RebootWorldMap';
import type { CameraPreset, CatalogAsset } from './types';

export type WorldLocationId =
  | 'central'
  | 'north-plateau'
  | 'industrial'
  | 'old-city'
  | 'dry-gorge'
  | 'south-frontier'
  | 'closeup'
  | 'overview';

export const WORLD_LOCATIONS: Record<
  WorldLocationId,
  { label: string; target: [number, number, number]; halfSpan: number }
> = {
  central: { label: 'Central Valley', target: [2, 1.0, 10], halfSpan: 38.0 },
  'north-plateau': { label: 'Northern Plateau', target: [-4, 8.0, -76], halfSpan: 36.0 },
  industrial: { label: 'Industrial Basin', target: [84, 2.5, 6], halfSpan: 34.0 },
  'old-city': { label: 'Old City Terrace', target: [-98, 2.5, 6], halfSpan: 36.0 },
  'dry-gorge': { label: 'Southern Gorge', target: [-8, -1.5, 76], halfSpan: 34.0 },
  'south-frontier': { label: 'South Frontier', target: [14, 4.5, 114], halfSpan: 32.0 },
  closeup: { label: 'Highway & Cliff Close-Up', target: [-46, 3.0, -24], halfSpan: 15.0 },
  overview: { label: 'Full Map Overview', target: [0, 3.0, 0], halfSpan: 186.0 },
};

export type AssetVisualState = 'operational' | 'inactive' | 'damaged' | 'construction';

function resolveConstructionUrl(asset: CatalogAsset): string {
  const dims = asset.export.dimensions;
  if (!dims) return '/models/wip-p2-construction-2x2.glb';
  if (dims.width >= 10 && dims.depth >= 10) return '/models/wip-p2-construction-3x3.glb';
  if (dims.width <= 5 && dims.depth <= 5) return '/models/wip-p2-construction-1x1.glb';
  if (Math.min(dims.width, dims.depth) <= 5) return '/models/wip-p2-construction-2x1.glb';
  return '/models/wip-p2-construction-2x2.glb';
}

function applyVisualStateMaterialOverrides(root: THREE.Object3D, state: AssetVisualState): void {
  if (state === 'operational' || state === 'construction') return;
  const inactiveTint = new THREE.Color('#B5BFC7');
  const damagedTint = new THREE.Color('#8A6A58');
  const damagedEmissive = new THREE.Color('#A83A1E');

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.material) return;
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
      return cm;
    });
    obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
  });
}

interface LoadedModelProps {
  url: string;
  position?: [number, number, number];
  showOutline: boolean;
  turntable: boolean;
  visualState?: AssetVisualState;
  selected?: boolean;
  onSelect?: () => void;
  onBoundsReady?: (bounds: THREE.Box3) => void;
}

const DEFAULT_POSITION: [number, number, number] = [0, 0, 0];

function LoadedModel({
  url,
  position = DEFAULT_POSITION,
  showOutline,
  turntable,
  visualState = 'operational',
  selected,
  onSelect,
  onBoundsReady,
}: LoadedModelProps) {
  const gltf = useGLTF(url, false, false, configureMeshoptLoader);
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const [px, py, pz] = position;

  const clonedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    applyRebootSurfaceStyle(clone, showOutline);
    applyVisualStateMaterialOverrides(clone, visualState);
    return clone;
  }, [gltf.scene, showOutline, visualState]);

  useEffect(() => {
    if (!gltf.animations || gltf.animations.length === 0) return;
    if (visualState === 'inactive' || visualState === 'damaged') return;
    const mixer = new THREE.AnimationMixer(clonedScene);
    for (const clip of gltf.animations) {
      mixer.clipAction(clip).play();
    }
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixerRef.current = null;
    };
  }, [clonedScene, gltf.animations, visualState]);

  useEffect(() => {
    if (!onBoundsReady) return;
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
        <meshStandardMaterial color="#4C827D" roughness={0.85} transparent opacity={0.78} />
      </mesh>
      <mesh position={[0.11, 0.42, 0]} castShadow>
        <boxGeometry args={[0.14, 0.84, 0.16]} />
        <meshStandardMaterial color="#4C827D" roughness={0.85} transparent opacity={0.78} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <boxGeometry args={[0.42, 0.62, 0.24]} />
        <meshStandardMaterial color="#E09F2D" roughness={0.8} transparent opacity={0.78} />
      </mesh>
      <mesh position={[0, h - 0.16, 0]} castShadow>
        <sphereGeometry args={[0.14, 12, 10]} />
        <meshStandardMaterial color="#DDD6C7" roughness={0.8} transparent opacity={0.85} />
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
      <meshStandardMaterial color="#B68952" roughness={0.88} transparent opacity={0.55} />
    </mesh>
  );
}

function CameraController({
  preset,
  trigger,
  focusBounds,
  isWorldMode,
}: {
  preset: CameraPreset;
  trigger: number;
  focusBounds: THREE.Box3;
  isWorldMode: boolean;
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

  // Smooth WASD / Arrow-key RTS map panning along camera-relative XZ ground plane
  useFrame((_, delta) => {
    if (!isWorldMode || !controlsRef.current || keysRef.current.size === 0) return;
    const keys = keysRef.current;
    let mx = 0;
    let mz = 0;
    if (keys.has('w') || keys.has('arrowup')) mz -= 1;
    if (keys.has('s') || keys.has('arrowdown')) mz += 1;
    if (keys.has('a') || keys.has('arrowleft')) mx -= 1;
    if (keys.has('d') || keys.has('arrowright')) mx += 1;
    if (mx === 0 && mz === 0) return;

    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
    const zoomScale = camera instanceof THREE.OrthographicCamera ? Math.max(0.6, 26 / camera.zoom) : 1;
    const speed = 34 * zoomScale * Math.min(delta, 0.05);

    const move = new THREE.Vector3()
      .addScaledVector(right, mx * speed)
      .addScaledVector(fwd, -mz * speed);

    // Clamp target inside playable 376x376m RTS world bounds
    const nextTarget = controlsRef.current.target.clone().add(move);
    nextTarget.x = THREE.MathUtils.clamp(nextTarget.x, -185, 185);
    nextTarget.z = THREE.MathUtils.clamp(nextTarget.z, -185, 185);
    const actualMove = nextTarget.sub(controlsRef.current.target);

    controlsRef.current.target.add(actualMove);
    camera.position.add(actualMove);
    controlsRef.current.update();
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minZoom={isWorldMode ? 2.5 : STYLE_TOKENS.camera.minZoom}
      maxZoom={isWorldMode ? 85 : STYLE_TOKENS.camera.maxZoom}
      maxPolarAngle={Math.PI / 2 - 0.04}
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
          cellColor="#6E6A58"
          sectionSize={STYLE_TOKENS.scale['grid-tile']}
          sectionThickness={1.25}
          sectionColor="#3B4148"
          fadeDistance={48}
          fadeStrength={1}
        />
      )}
    </group>
  );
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
  showPhase2Preview: boolean;
  visualState: AssetVisualState;
  turntable: boolean;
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
  showPhase2Preview,
  visualState,
  turntable,
}: SceneCanvasProps) {
  const [singleBounds, setSingleBounds] = useState<THREE.Box3>(
    () => new THREE.Box3(new THREE.Vector3(-1, 0, -1), new THREE.Vector3(1, 1.5, 1)),
  );

  const handleSingleBounds = useCallback((box: THREE.Box3) => {
    setSingleBounds(box.clone());
  }, []);

  const placedCombined = useMemo(() => {
    const withGlb = combinedAssets.filter((a) => Boolean(a.export.publicUrl));
    const cols = Math.max(1, Math.ceil(Math.sqrt(withGlb.length)));
    const spacing = STYLE_TOKENS.scale['grid-tile'] * 1.5;
    return withGlb.map((asset, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - (cols - 1) / 2) * spacing;
      const z = (row - (Math.ceil(withGlb.length / cols) - 1) / 2) * spacing;
      return { asset, position: [x, 0, z] as [number, number, number] };
    });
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
      combinedBox.expandByPoint(new THREE.Vector3(p.position[0] - 2, 0, p.position[2] - 2));
      combinedBox.expandByPoint(new THREE.Vector3(p.position[0] + 2, 3, p.position[2] + 2));
    }
    return combinedBox;
  }, [mode, worldLocation, singleBounds, showScaleRefs, placedCombined]);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{
        antialias: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: STYLE_TOKENS.lighting.exposure,
      }}
    >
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
      />
      <RebootLightingRig
        shadowExtent={mode === 'world' ? 205 : 22}
        shadowMapSize={mode === 'world' ? 4096 : 2048}
        enableHorizonFog={mode === 'world'}
      />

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
            showGraybox={showGraybox}
            showPhase2Preview={showPhase2Preview}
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
            onBoundsReady={handleSingleBounds}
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
