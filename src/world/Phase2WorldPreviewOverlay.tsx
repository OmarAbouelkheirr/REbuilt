import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { configureMeshoptLoader } from '../render/gltfLoader';
import { applyRebootSurfaceStyle } from '../render/outlines';
import { sampleWorldHeight } from './mapTerrain';

interface WorldBuildingPlacement {
  id: string;
  url: string;
  x: number;
  z: number;
  rotYDeg?: number;
  padW: number;
  padD: number;
}

/**
 * TEMPORARY, NON-PRODUCTION Gate 2 World Integration Preview.
 * OFF by default — toggled explicitly via `?p2preview=1` or the Previewer's
 * "Phase 2 WIP Preview" checkbox so the approved 560x560m pre-buildings world
 * remains untouched until Gate 2 approval.
 */
const PHASE2_WORLD_PREVIEW_PLACEMENTS: WorldBuildingPlacement[] = [
  // === 1. CENTRAL SETTLEMENT VALLEY ===
  { id: 'w-central-hub', url: '/models/wip-p2-central-hub.glb', x: 8, z: 0, rotYDeg: 0, padW: 12, padD: 12 },
  { id: 'w-workshop-1', url: '/models/wip-p2-maintenance-workshop.glb', x: -12, z: -2, rotYDeg: 0, padW: 8, padD: 8 },
  { id: 'w-storage-1', url: '/models/wip-p2-storage-warehouse.glb', x: 26, z: -2, rotYDeg: 180, padW: 8, padD: 8 },
  { id: 'w-power-1', url: '/models/wip-p2-power-generator.glb', x: 26, z: -18, rotYDeg: 180, padW: 8, padD: 8 },
  { id: 'w-substation-1', url: '/models/wip-p2-electrical-substation.glb', x: 38, z: -18, rotYDeg: 180, padW: 8, padD: 8 },
  { id: 'w-solar-1', url: '/models/wip-p2-solar-array-bank.glb', x: 5, z: -20, rotYDeg: 0, padW: 8, padD: 4 },
  { id: 'w-solar-2', url: '/models/wip-p2-solar-array-bank.glb', x: 14, z: -20, rotYDeg: 0, padW: 8, padD: 4 },
  { id: 'w-construct-1', url: '/models/wip-p2-construction-site-kit.glb', x: -12, z: -18, rotYDeg: 0, padW: 8, padD: 8 },
  { id: 'w-comms-1', url: '/models/wip-p2-communication-tower.glb', x: -2, z: -26, rotYDeg: 0, padW: 4, padD: 4 },
  { id: 'w-water-1', url: '/models/wip-p2-water-supply-station.glb', x: -24, z: 14, rotYDeg: 0, padW: 8, padD: 8 },
  { id: 'w-props-1', url: '/models/wip-p2-industrial-props-kit.glb', x: 34, z: 10, rotYDeg: 90, padW: 10, padD: 8 },
  { id: 'w-utils-1', url: '/models/wip-p2-utility-connections-kit.glb', x: -20, z: 26, rotYDeg: 0, padW: 10, padD: 6 },

  // Residential Terrace south of Central Valley
  { id: 'w-res-1', url: '/models/wip-p2-residential-shelter.glb', x: 4, z: 32, rotYDeg: 0, padW: 8, padD: 4 },
  { id: 'w-res-2', url: '/models/wip-p2-residential-shelter.glb', x: 16, z: 32, rotYDeg: 0, padW: 8, padD: 4 },
  { id: 'w-res-3', url: '/models/wip-p2-residential-shelter.glb', x: 28, z: 32, rotYDeg: 0, padW: 8, padD: 4 },
  { id: 'w-res-4', url: '/models/wip-p2-residential-shelter.glb', x: 4, z: 42, rotYDeg: 0, padW: 8, padD: 4 },
  { id: 'w-res-5', url: '/models/wip-p2-residential-shelter.glb', x: 16, z: 42, rotYDeg: 0, padW: 8, padD: 4 },

  // === 2. EASTERN INDUSTRIAL BASIN ===
  { id: 'w-ind-power-1', url: '/models/wip-p2-power-generator.glb', x: 96, z: -24, rotYDeg: 0, padW: 8, padD: 8 },
  { id: 'w-ind-power-2', url: '/models/wip-p2-power-generator.glb', x: 112, z: -24, rotYDeg: 0, padW: 8, padD: 8 },
  { id: 'w-ind-sub-1', url: '/models/wip-p2-electrical-substation.glb', x: 82, z: -24, rotYDeg: 0, padW: 8, padD: 8 },
  { id: 'w-ind-ws-1', url: '/models/wip-p2-maintenance-workshop.glb', x: 96, z: -6, rotYDeg: 0, padW: 8, padD: 8 },
  { id: 'w-ind-ws-2', url: '/models/wip-p2-maintenance-workshop.glb', x: 114, z: -6, rotYDeg: 0, padW: 8, padD: 8 },
  { id: 'w-ind-water-1', url: '/models/wip-p2-water-supply-station.glb', x: 82, z: 12, rotYDeg: 0, padW: 8, padD: 8 },
  { id: 'w-ind-construct-1', url: '/models/wip-p2-construction-site-kit.glb', x: 96, z: 12, rotYDeg: 90, padW: 8, padD: 8 },
  { id: 'w-ind-solar-1', url: '/models/wip-p2-solar-array-bank.glb', x: 92, z: 28, rotYDeg: 0, padW: 8, padD: 4 },
  { id: 'w-ind-solar-2', url: '/models/wip-p2-solar-array-bank.glb', x: 102, z: 28, rotYDeg: 0, padW: 8, padD: 4 },
  { id: 'w-ind-storage-1', url: '/models/wip-p2-storage-warehouse.glb', x: 120, z: 26, rotYDeg: 180, padW: 8, padD: 8 },
  { id: 'w-ind-storage-2', url: '/models/wip-p2-storage-warehouse.glb', x: 120, z: 40, rotYDeg: 180, padW: 8, padD: 8 },

  // === 3. NORTHERN HIGHLAND PLATEAU OUTPOST ===
  { id: 'w-north-comms', url: '/models/wip-p2-communication-tower.glb', x: -8, z: -98, rotYDeg: 0, padW: 4, padD: 4 },
  { id: 'w-north-solar', url: '/models/wip-p2-solar-array-bank.glb', x: 8, z: -100, rotYDeg: 0, padW: 8, padD: 4 },
  { id: 'w-north-storage', url: '/models/wip-p2-storage-warehouse.glb', x: -22, z: -100, rotYDeg: 0, padW: 8, padD: 8 },
];

function PlacedPhase2Building({
  spec,
  showOutline,
}: {
  spec: WorldBuildingPlacement;
  showOutline: boolean;
}) {
  const gltf = useGLTF(spec.url, false, false, configureMeshoptLoader);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);

  const groundY = useMemo(() => {
    const hw = spec.padW * 0.45;
    const hd = spec.padD * 0.45;
    return Math.max(
      sampleWorldHeight(spec.x, spec.z),
      sampleWorldHeight(spec.x - hw, spec.z - hd),
      sampleWorldHeight(spec.x + hw, spec.z - hd),
      sampleWorldHeight(spec.x - hw, spec.z + hd),
      sampleWorldHeight(spec.x + hw, spec.z + hd),
    );
  }, [spec.x, spec.z, spec.padW, spec.padD]);

  const clonedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    applyRebootSurfaceStyle(clone, showOutline);
    return clone;
  }, [gltf.scene, showOutline]);

  useEffect(() => {
    if (!gltf.animations || gltf.animations.length === 0) return;
    const mixer = new THREE.AnimationMixer(clonedScene);
    for (const clip of gltf.animations) {
      mixer.clipAction(clip).play();
    }
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixerRef.current = null;
    };
  }, [clonedScene, gltf.animations]);

  useFrame((_, delta) => {
    mixerRef.current?.update(Math.min(delta, 0.05));
  });

  return (
    <group
      name={spec.id}
      position={[spec.x, groundY + 0.04, spec.z]}
      rotation={[0, ((spec.rotYDeg ?? 0) * Math.PI) / 180, 0]}
    >
      {/* Grounded concrete foundation skirt so zero slab corners ever float on gentle terrain */}
      <mesh position={[0, -0.35, 0]} receiveShadow>
        <boxGeometry args={[spec.padW + 0.16, 0.72, spec.padD + 0.16]} />
        <meshStandardMaterial color="#9E9789" roughness={0.92} metalness={0.0} />
      </mesh>
      <primitive object={clonedScene} />
    </group>
  );
}

export function Phase2WorldPreviewOverlay({ showOutline }: { showOutline: boolean }) {
  return (
    <group name="phase2_wip_world_preview_overlay">
      {PHASE2_WORLD_PREVIEW_PLACEMENTS.map((spec) => (
        <PlacedPhase2Building key={spec.id} spec={spec} showOutline={showOutline} />
      ))}
    </group>
  );
}
