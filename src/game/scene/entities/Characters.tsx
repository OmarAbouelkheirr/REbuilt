import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { applyRebootSurfaceStyle } from '../../../render/outlines';
import { getPaletteHex, STYLE_TOKENS } from '../../../style/tokens';
import { filmGroundHeight, onCitySet } from '../../cinematic/ground';
import type { ResourceKind } from '../../../script';
import type { CharacterClip, Mover } from '../../sim/types';
import { useGame } from '../../store';
import { ASSETS, characterUrl, clonePart, cloneScene, useModel } from '../models';
import { PooledLight, type LightHandle } from '../effects/lightPool';

const HERO_RING_COLOR = new THREE.Color(getPaletteHex('safety-amber'));
const HERO_LANTERN_COLOR = new THREE.Color(STYLE_TOKENS.lighting.key.color).lerp(HERO_RING_COLOR, 0.32);

function heroNightFactor(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 18.75 || h <= 5.5) return 1;
  if (h > 16.75 && h < 18.75) return (h - 16.75) / 2;
  if (h > 5.5 && h < 7.5) return 1 - (h - 5.5) / 2;
  return 0;
}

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
  isHero = false,
  toolPart = null,
  torch = false,
  hidden,
  getHour,
  onPointerDown,
  onClick,
  onContextMenu,
}: {
  entity: CharacterEntity;
  modelId: string;
  outline: boolean;
  isHero?: boolean;
  /** Tool always held in the right hand (a settler's job tool); hidden while carrying goods. */
  toolPart?: string | null;
  /** Carries a hand torch that lights up at night (Scout). */
  torch?: boolean;
  /** Hides the character (e.g. Nadia while she drives the Scout Truck). */
  hidden?: () => boolean;
  getHour?: () => number;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onContextMenu?: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const gltf = useModel(characterUrl(modelId));
  const resources = useModel(ASSETS.props.resources);
  const tools = useModel(ASSETS.props.tools);
  const group = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const markerRef = useRef<THREE.Mesh>(null);
  const lanternRef = useRef<LightHandle | null>(null);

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
      tool = clonePart(tools.scene, toolPart ?? 'tool_heavy_wrench');
      tool.position.set(0, 0.02, 0.02);
      tool.rotation.set(Math.PI / 2, 0, 0);
      tool.visible = false;
      hand.add(tool);
    }
    return { scene, carry, tool };
  }, [gltf.scene, resources.scene, tools.scene, toolPart]);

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

  useFrame(({ clock }, delta) => {
    const g = group.current;
    if (!g || !anim.current) return;
    const { mixer, actions } = anim.current;
    g.visible = !hidden?.();
    const filmOn = useGame.getState().cinematic?.kind === 'film';
    g.position.set(entity.x, filmGroundHeight(entity.x, entity.z) + 0.02, entity.z);
    g.rotation.y = entity.yaw;
    if (isHero) {
      if (ringRef.current) ringRef.current.visible = !filmOn;
      if (markerRef.current) markerRef.current.visible = !filmOn;
      const pulse = 1 + Math.sin(clock.elapsedTime * 3.6) * 0.08;
      if (ringRef.current) ringRef.current.scale.set(pulse, pulse, 1);
      if (markerRef.current) {
        markerRef.current.position.y = 2.65 + Math.sin(clock.elapsedTime * 3.2) * 0.14;
        markerRef.current.rotation.y = clock.elapsedTime * 1.8;
      }
    }
    if (lanternRef.current) {
      const night = getHour ? heroNightFactor(getHour()) : 0;
      // On the film's city set the street is lit by lamps and windows; a full lantern would flood it.
      const dim = filmOn && onCitySet(entity.z) ? 0.12 : 1;
      lanternRef.current.intensity = night * (isHero ? 26 : 34) * dim;
    }
    for (const kind of Object.keys(rig.carry) as ResourceKind[]) {
      rig.carry[kind]!.visible = entity.carrying?.kind === kind;
    }
    if (rig.tool) rig.tool.visible = toolPart ? !entity.carrying : entity.clip === 'Fixing_Kneeling';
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
      <group scale={isHero ? 1.12 : 1}>
        <primitive object={rig.scene} />
      </group>
      {isHero && (
        <>
          <mesh
            ref={ringRef}
            position={[0, 0.08, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            raycast={() => undefined}
          >
            <ringGeometry args={[0.78, 1.08, 28]} />
            <meshBasicMaterial color={HERO_RING_COLOR} transparent opacity={0.9} depthWrite={false} />
          </mesh>
          <mesh ref={markerRef} position={[0, 2.65, 0]} raycast={() => undefined}>
            <octahedronGeometry args={[0.24, 0]} />
            <meshStandardMaterial
              color={HERO_RING_COLOR}
              emissive={HERO_RING_COLOR}
              emissiveIntensity={1.6}
              roughness={0.25}
            />
          </mesh>
          <PooledLight
            ref={lanternRef}
            position={[0, 2.1, 0]}
            color={HERO_LANTERN_COLOR}
            intensity={0}
            distance={15}
            decay={1.45}
          />
        </>
      )}
      {torch && !isHero && (
        <PooledLight
          ref={lanternRef}
          position={[0, 1.6, 0.9]}
          color={HERO_LANTERN_COLOR}
          intensity={0}
          distance={18}
          decay={1.3}
        />
      )}
    </group>
  );
}
