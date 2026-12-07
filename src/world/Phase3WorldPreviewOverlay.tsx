import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { clone as cloneWithSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { configureMeshoptLoader } from '../render/gltfLoader';
import { applyRebootSurfaceStyle } from '../render/outlines';
import type { CatalogAsset } from '../previewer/types';
import { sampleWorldHeight } from './mapTerrain';

interface Phase3Placement {
  id: string;
  assetId: string;
  x: number;
  z: number;
  rotYDeg?: number;
  clip?: string;
  extractSubnode?: string;
  socketAttachments?: Array<{
    socketName: string;
    sourceAssetId: string;
    subnodeName: string;
    offset?: [number, number, number];
    rotEuler?: [number, number, number];
    scale?: number;
  }>;
}

const PHASE3_PLACEMENTS: Phase3Placement[] = [
  // === CENTRAL SETTLEMENT VALLEY: HERO & COMMAND ===
  {
    id: 'p3w-hero-hub',
    assetId: 'p3-programmer-hero',
    x: 11.4,
    z: 9.8,
    rotYDeg: 0,
    clip: 'Interact',
  },
  {
    id: 'p3w-terminal-hub',
    assetId: 'p3-portable-terminal',
    x: 11.4,
    z: 10.65,
    rotYDeg: 180,
  },

  // === CENTRAL SETTLEMENT: WORKERS & SOCKET ATTACHMENTS ===
  {
    id: 'p3w-worker-carry',
    assetId: 'p3-worker-builder',
    x: 16.5,
    z: 2.2,
    rotYDeg: 85,
    clip: 'Walk_Carry_Loop',
    socketAttachments: [
      {
        socketName: 'socket_carry',
        sourceAssetId: 'p3-resource-props-kit',
        subnodeName: 'res_supply_crate',
        offset: [0, -0.22, 0.04],
        scale: 0.78,
      },
    ],
  },
  {
    id: 'p3w-tech-workshop',
    assetId: 'p3-worker-technician',
    x: -12.6,
    z: 3.4,
    rotYDeg: 180,
    clip: 'TreeChopping_Loop',
    socketAttachments: [
      {
        socketName: 'socket_hand_r',
        sourceAssetId: 'p3-tools-equipment-kit',
        subnodeName: 'tool_heavy_wrench',
        offset: [0, 0.02, 0.02],
        rotEuler: [Math.PI / 2, 0, 0],
        scale: 0.95,
      },
    ],
  },
  {
    id: 'p3w-builder-construct',
    assetId: 'p3-worker-builder',
    x: -10.2,
    z: -13.2,
    rotYDeg: -140,
    clip: 'Fixing_Kneeling',
  },
  {
    id: 'p3w-tech-substation',
    assetId: 'p3-worker-technician',
    x: 33.8,
    z: -14.2,
    rotYDeg: 0,
    clip: 'Interact',
  },
  {
    id: 'p3w-terminal-substation',
    assetId: 'p3-portable-terminal',
    x: 33.8,
    z: -13.4,
    rotYDeg: 180,
  },
  {
    id: 'p3w-survivor-fem-walk',
    assetId: 'p3-survivor-female',
    x: 3.5,
    z: 21.0,
    rotYDeg: 25,
    clip: 'Walk_Loop',
  },
  {
    id: 'p3w-survivor-fem-jog',
    assetId: 'p3-survivor-female',
    x: -18.5,
    z: 14.5,
    rotYDeg: -45,
    clip: 'Jog_Fwd_Loop',
  },
  {
    id: 'p3w-survivor-male-sit',
    assetId: 'p3-survivor-male',
    x: 4.5,
    z: 27.6,
    rotYDeg: 165,
    clip: 'Sitting_Idle_Loop',
  },
  {
    id: 'p3w-survivor-male-talk',
    assetId: 'p3-survivor-male',
    x: 23.2,
    z: 7.4,
    rotYDeg: -105,
    clip: 'Idle_Talking_Loop',
  },

  // === CENTRAL SETTLEMENT: VEHICLES WITH DRIVER & CARGO SOCKETS ===
  {
    id: 'p3w-truck-central',
    assetId: 'p3-utility-truck',
    x: 19.8,
    z: 10.5,
    rotYDeg: -70,
    clip: 'steer_turn',
    socketAttachments: [
      {
        socketName: 'socket_driver',
        sourceAssetId: 'p3-worker-technician',
        subnodeName: '__ROOT__',
        offset: [0, -0.78, -0.18],
        scale: 0.9,
      },
      {
        socketName: 'socket_cargo_1',
        sourceAssetId: 'p3-resource-props-kit',
        subnodeName: 'res_supply_crate',
        offset: [0, 0.04, 0],
      },
      {
        socketName: 'socket_cargo_2',
        sourceAssetId: 'p3-resource-props-kit',
        subnodeName: 'res_fuel_canister',
        offset: [0, 0.04, 0],
      },
    ],
  },
  {
    id: 'p3w-forklift-warehouse',
    assetId: 'p3-logistics-forklift',
    x: 25.4,
    z: 4.4,
    rotYDeg: -165,
    clip: 'fork_lift_cycle',
    socketAttachments: [
      {
        socketName: 'socket_pallet',
        sourceAssetId: 'p3-resource-props-kit',
        subnodeName: 'res_supply_crate',
        offset: [0, 0.02, 0],
      },
    ],
  },
  {
    id: 'p3w-cart-workshop',
    assetId: 'p3-utility-cart',
    x: -16.2,
    z: 3.8,
    rotYDeg: 40,
    clip: 'wheel_roll',
    socketAttachments: [
      {
        socketName: 'socket_cargo_1',
        sourceAssetId: 'p3-resource-props-kit',
        subnodeName: 'res_repair_kit',
        offset: [0, 0.02, 0],
      },
      {
        socketName: 'socket_cargo_2',
        sourceAssetId: 'p3-resource-props-kit',
        subnodeName: 'res_steel_ingots',
        offset: [0, 0.02, 0],
      },
    ],
  },
  {
    id: 'p3w-cart-hub',
    assetId: 'p3-utility-cart',
    x: 14.8,
    z: 9.8,
    rotYDeg: -35,
    clip: 'wheel_roll',
    socketAttachments: [
      {
        socketName: 'socket_cargo_1',
        sourceAssetId: 'p3-resource-props-kit',
        subnodeName: 'res_timber_bundle',
        offset: [0, 0.02, 0],
      },
    ],
  },

  // === RESOURCE STOCKPILES & FIELD TOOLS ===
  {
    id: 'p3w-res-scrap',
    assetId: 'p3-resource-props-kit',
    extractSubnode: 'res_scrap_metal',
    x: 29.2,
    z: 4.5,
    rotYDeg: 18,
  },
  {
    id: 'p3w-res-ingots',
    assetId: 'p3-resource-props-kit',
    extractSubnode: 'res_steel_ingots',
    x: 28.0,
    z: 6.2,
    rotYDeg: 5,
  },
  {
    id: 'p3w-res-pcb',
    assetId: 'p3-resource-props-kit',
    extractSubnode: 'res_electronics_pcb',
    x: 10.2,
    z: 9.6,
    rotYDeg: -20,
  },
  {
    id: 'p3w-res-timber',
    assetId: 'p3-resource-props-kit',
    extractSubnode: 'res_timber_bundle',
    x: -8.6,
    z: -13.0,
    rotYDeg: 32,
  },
  {
    id: 'p3w-res-fuel',
    assetId: 'p3-resource-props-kit',
    extractSubnode: 'res_fuel_canister',
    x: 22.8,
    z: -14.2,
    rotYDeg: 12,
  },
  {
    id: 'p3w-res-repair',
    assetId: 'p3-resource-props-kit',
    extractSubnode: 'res_repair_kit',
    x: -11.0,
    z: 3.4,
    rotYDeg: -10,
  },
  {
    id: 'p3w-tool-flood',
    assetId: 'p3-tools-equipment-kit',
    extractSubnode: 'tool_floodlight',
    x: -8.2,
    z: -14.8,
    rotYDeg: -130,
  },
  {
    id: 'p3w-tool-shovel',
    assetId: 'p3-tools-equipment-kit',
    extractSubnode: 'tool_shovel',
    x: -11.4,
    z: -14.0,
    rotYDeg: 15,
  },
  {
    id: 'p3w-tool-welder',
    assetId: 'p3-tools-equipment-kit',
    extractSubnode: 'tool_welder_torch',
    x: -14.2,
    z: 3.8,
    rotYDeg: 40,
  },

  // === EASTERN INDUSTRIAL BASIN VIGNETTE ===
  {
    id: 'p3w-east-truck',
    assetId: 'p3-utility-truck',
    x: 106.0,
    z: 14.0,
    rotYDeg: -20,
    clip: 'drive_roll',
    socketAttachments: [
      {
        socketName: 'socket_cargo_1',
        sourceAssetId: 'p3-resource-props-kit',
        subnodeName: 'res_steel_ingots',
        offset: [0, 0.04, 0],
      },
    ],
  },
  {
    id: 'p3w-east-forklift',
    assetId: 'p3-logistics-forklift',
    x: 112.5,
    z: 27.5,
    rotYDeg: 90,
    clip: 'fork_lift_cycle',
  },
  {
    id: 'p3w-east-builder',
    assetId: 'p3-worker-builder',
    x: 101.5,
    z: 3.5,
    rotYDeg: -60,
    clip: 'Walk_Loop',
  },
  {
    id: 'p3w-east-tech',
    assetId: 'p3-worker-technician',
    x: 96.0,
    z: -11.8,
    rotYDeg: 0,
    clip: 'Interact',
  },
  {
    id: 'p3w-east-terminal',
    assetId: 'p3-portable-terminal',
    x: 96.0,
    z: -11.0,
    rotYDeg: 180,
  },
];

function cloneSubnodeAtOrigin(scene: THREE.Object3D, subnodeName: string): THREE.Object3D | null {
  if (subnodeName === '__ROOT__') {
    const c = cloneWithSkeleton(scene);
    c.position.set(0, 0, 0);
    return c;
  }
  const found = scene.getObjectByName(subnodeName);
  if (!found) return null;
  const c = found.clone(true);
  c.position.set(0, 0, 0);
  c.rotation.set(0, 0, 0);
  return c;
}

function PlacedPhase3Entity({
  spec,
  gltfsByAsset,
  showOutline,
}: {
  spec: Phase3Placement;
  gltfsByAsset: Map<string, ReturnType<typeof useGLTF<string>>>;
  showOutline: boolean;
}) {
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const animAccumRef = useRef(0);
  const { camera } = useThree();
  const gltf = gltfsByAsset.get(spec.assetId);
  const groundY = useMemo(() => sampleWorldHeight(spec.x, spec.z), [spec.x, spec.z]);

  const { entityScene, subMixers } = useMemo(() => {
    if (!gltf) return { entityScene: new THREE.Group(), subMixers: [] as THREE.AnimationMixer[] };
    const extras: THREE.AnimationMixer[] = [];
    const baseObj = spec.extractSubnode
      ? (cloneSubnodeAtOrigin(gltf.scene, spec.extractSubnode) ?? cloneWithSkeleton(gltf.scene))
      : cloneWithSkeleton(gltf.scene);

    if (spec.socketAttachments?.length) {
      for (const att of spec.socketAttachments) {
        const sock = baseObj.getObjectByName(att.socketName);
        const srcGltf = gltfsByAsset.get(att.sourceAssetId);
        if (!sock || !srcGltf) continue;
        const child = cloneSubnodeAtOrigin(srcGltf.scene, att.subnodeName);
        if (!child) continue;
        if (att.offset) child.position.set(...att.offset);
        if (att.rotEuler) child.rotation.set(...att.rotEuler);
        if (att.scale) child.scale.setScalar(att.scale);
        sock.add(child);
        if (att.subnodeName === '__ROOT__' && srcGltf.animations?.length) {
          const driveClip =
            srcGltf.animations.find((c) => c.name === 'Driving_Loop') ?? srcGltf.animations[0];
          const sm = new THREE.AnimationMixer(child);
          sm.clipAction(driveClip).play();
          extras.push(sm);
        }
      }
    }
    return { entityScene: baseObj, subMixers: extras };
  }, [gltf, gltfsByAsset, spec]);

  useEffect(() => applyRebootSurfaceStyle(entityScene, showOutline), [entityScene, showOutline]);

  useEffect(() => {
    if (!gltf || spec.extractSubnode || !gltf.animations?.length) return;
    const mixer = new THREE.AnimationMixer(entityScene);
    const chosen =
      (spec.clip ? gltf.animations.find((c) => c.name === spec.clip) : undefined) ??
      gltf.animations.find((c) => c.name === 'Idle_Loop') ??
      gltf.animations[0];
    if (chosen) {
      const action = mixer.clipAction(chosen);
      action.reset().play();
      // Stagger start phases slightly so crowds aren't synchronized robotically
      action.time = Math.abs(spec.x * 0.37 + spec.z * 0.19) % Math.max(0.5, chosen.duration);
    }
    mixerRef.current = mixer;
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(entityScene);
      mixerRef.current = null;
      for (const sm of subMixers) sm.stopAllAction();
    };
  }, [entityScene, gltf, spec.clip, spec.extractSubnode, spec.x, spec.z, subMixers]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const dx = spec.x - (camera.position.x - 160);
    const dz = spec.z - (camera.position.z - 160);
    if (dx * dx + dz * dz > 75 * 75) {
      animAccumRef.current += dt;
      if (animAccumRef.current < 0.055) return;
      mixerRef.current?.update(animAccumRef.current);
      for (const sm of subMixers) sm.update(animAccumRef.current);
      animAccumRef.current = 0;
    } else {
      mixerRef.current?.update(dt);
      for (const sm of subMixers) sm.update(dt);
    }
  });

  return (
    <group
      name={spec.id}
      position={[spec.x, groundY + 0.04, spec.z]}
      rotation={[0, ((spec.rotYDeg ?? 0) * Math.PI) / 180, 0]}
    >
      <primitive object={entityScene} />
    </group>
  );
}

function Phase3LoadedWorld({
  assetEntries,
  showOutline,
}: {
  assetEntries: Array<{ assetId: string; url: string }>;
  showOutline: boolean;
}) {
  const urls = useMemo(() => assetEntries.map((e) => e.url), [assetEntries]);
  const models = useGLTF(urls, false, false, configureMeshoptLoader);

  const gltfsByAsset = useMemo(() => {
    const m = new Map<string, ReturnType<typeof useGLTF<string>>>();
    assetEntries.forEach((e, i) => m.set(e.assetId, models[i]));
    return m;
  }, [assetEntries, models]);

  return (
    <group name="phase3_wip_world_preview_overlay">
      {PHASE3_PLACEMENTS.map((spec) =>
        gltfsByAsset.has(spec.assetId) ? (
          <PlacedPhase3Entity
            key={spec.id}
            spec={spec}
            gltfsByAsset={gltfsByAsset}
            showOutline={showOutline}
          />
        ) : null,
      )}
    </group>
  );
}

export function Phase3WorldPreviewOverlay({
  catalogAssets,
  showOutline,
}: {
  catalogAssets: CatalogAsset[];
  showOutline: boolean;
}) {
  const assetEntries = useMemo(() => {
    const neededIds = [
      ...new Set([
        ...PHASE3_PLACEMENTS.map((p) => p.assetId),
        ...PHASE3_PLACEMENTS.flatMap((p) => p.socketAttachments?.map((a) => a.sourceAssetId) ?? []),
      ]),
    ];
    const resolved: Array<{ assetId: string; url: string }> = [];
    for (const id of neededIds) {
      const found = catalogAssets.find((a) => a.id === id);
      if (found?.export.publicUrl) {
        resolved.push({ assetId: id, url: found.export.publicUrl });
      }
    }
    return resolved;
  }, [catalogAssets]);

  if (assetEntries.length === 0) return null;

  return <Phase3LoadedWorld assetEntries={assetEntries} showOutline={showOutline} />;
}
