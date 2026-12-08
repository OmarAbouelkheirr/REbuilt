import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { applyRebootSurfaceStyle } from '../../render/outlines';
import { sampleWorldHeight } from '../../world/mapTerrain';
import type { ResourceKind } from '../../script';
import type { CharacterClip, Mover } from '../sim/types';
import { ASSETS, characterUrl, clonePart, cloneScene, useModel } from './models';

interface CharacterEntity extends Mover {
  clip: CharacterClip;
  carrying: { kind: ResourceKind; amount: number } | null;
}

const CARRY_PART: Record<ResourceKind, string> = {
  materials: 'res_scrap_metal',
  supplies: 'res_supply_crate',
  repairKits: 'res_repair_kit',
};

/** A skinned character (hero or settler) driven by the simulation, with crossfaded clips. */
export function CharacterAgent({
  entity,
  modelId,
  outline,
  onPointerDown,
  onClick,
  onContextMenu,
}: {
  entity: CharacterEntity;
  modelId: string;
  outline: boolean;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onContextMenu?: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const gltf = useModel(characterUrl(modelId));
  const resources = useModel(ASSETS.props.resources);
  const tools = useModel(ASSETS.props.tools);
  const group = useRef<THREE.Group>(null);

  const rig = useMemo(() => {
    const scene = cloneScene(gltf.scene);
    const carry: Partial<Record<ResourceKind, THREE.Object3D>> = {};
    const sockCarry = scene.getObjectByName('socket_carry');
    if (sockCarry) {
      for (const kind of Object.keys(CARRY_PART) as ResourceKind[]) {
        const part = clonePart(resources.scene, CARRY_PART[kind]);
        part.position.set(0, -0.2, 0.04);
        part.scale.setScalar(0.72);
        part.visible = false;
        sockCarry.add(part);
        carry[kind] = part;
      }
    }
    let tool: THREE.Object3D | null = null;
    const hand = scene.getObjectByName('socket_hand_r');
    if (hand) {
      tool = clonePart(tools.scene, 'tool_heavy_wrench');
      tool.position.set(0, 0.02, 0.02);
      tool.rotation.set(Math.PI / 2, 0, 0);
      tool.visible = false;
      hand.add(tool);
    }
    return { scene, carry, tool };
  }, [gltf.scene, resources.scene, tools.scene]);

  useEffect(
    () =>
      applyRebootSurfaceStyle(rig.scene, outline, {
        outlineThickness: 0.05,
        shadowMinRadius: 0.3,
      }),
    [rig, outline],
  );

  // The mixer lives in an effect so StrictMode's mount → unmount → mount cycle gets a fresh one
  // (uncacheRoot in cleanup would otherwise break actions created during render).
  const anim = useRef<{ mixer: THREE.AnimationMixer; actions: Map<string, THREE.AnimationAction> } | null>(
    null,
  );
  const active = useRef<string | null>(null);

  useEffect(() => {
    const mixer = new THREE.AnimationMixer(rig.scene);
    const actions = new Map<string, THREE.AnimationAction>();
    for (const clip of gltf.animations) actions.set(clip.name, mixer.clipAction(clip));
    anim.current = { mixer, actions };
    active.current = null;
    return () => {
      anim.current = null;
      mixer.stopAllAction();
      mixer.uncacheRoot(rig.scene);
    };
  }, [gltf.animations, rig.scene]);

  useFrame((_, delta) => {
    const g = group.current;
    if (!g || !anim.current) return;
    const { mixer, actions } = anim.current;
    g.position.set(entity.x, sampleWorldHeight(entity.x, entity.z) + 0.02, entity.z);
    g.rotation.y = entity.yaw;
    for (const kind of Object.keys(rig.carry) as ResourceKind[]) {
      rig.carry[kind]!.visible = entity.carrying?.kind === kind;
    }
    if (rig.tool) rig.tool.visible = entity.clip === 'Fixing_Kneeling';
    const want = actions.has(entity.clip) ? entity.clip : 'Idle_Loop';
    if (active.current !== want) {
      const next = actions.get(want);
      const prev = active.current ? actions.get(active.current) : undefined;
      if (next) {
        next.reset().setEffectiveWeight(1).play();
        if (prev) prev.crossFadeTo(next, 0.22, true);
        active.current = want;
      }
    }
    const act = active.current ? actions.get(active.current) : undefined;
    if (act) {
      if (want === 'Walk_Loop' || want === 'Walk_Carry_Loop')
        act.setEffectiveTimeScale(THREE.MathUtils.clamp(entity.speed / 1.5, 0.6, 1.5));
      else if (want === 'Jog_Fwd_Loop')
        act.setEffectiveTimeScale(THREE.MathUtils.clamp(entity.speed / 3.4, 0.6, 1.3));
      else act.setEffectiveTimeScale(1);
    }
    mixer.update(Math.min(delta, 0.05));
  });

  return (
    <group ref={group} onPointerDown={onPointerDown} onClick={onClick} onContextMenu={onContextMenu}>
      <primitive object={rig.scene} />
    </group>
  );
}
