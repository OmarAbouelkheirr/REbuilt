import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { STYLE_TOKENS } from '../style/tokens';

export interface LightingRigProps {
  /** Expanded shadow frustum for large environment showcase scenes */
  shadowExtent?: number;
  /** Shadow map resolution (768..2048) */
  shadowMapSize?: number;
  /** Subtle warm sunlit atmospheric horizon depth for large world maps */
  enableHorizonFog?: boolean;
  /** Optional world-space focus target so directional shadow frustum follows the camera without shimmer */
  shadowFocusRef?: React.MutableRefObject<THREE.Vector3>;
}

/**
 * Shared REBOOT daylight rig driven strictly by src/style/tokens.json.
 * Uses soft PCF shadows (or sharp texel-snapped frustum tracking in world mode)
 * and subtle warm earth bounce fill to match REBOOT's locked painterly daylight look.
 */
export function RebootLightingRig({
  shadowExtent = 26,
  shadowMapSize = 2048,
  enableHorizonFog = false,
  shadowFocusRef,
}: LightingRigProps) {
  const { lighting } = STYLE_TOKENS;
  const [dx, dy, dz] = lighting.key.direction;
  const dist = Math.max(48, shadowExtent * 1.65);
  const keyPos: [number, number, number] = [dx * dist, dy * dist, dz * dist];
  const fillPos: [number, number, number] = [-dx * dist * 0.7, dy * dist * 0.45, -dz * dist * 0.7];

  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const dirTarget = useMemo(() => new THREE.Object3D(), []);
  const dirOffset = useMemo(() => new THREE.Vector3(dx * dist, dy * dist, dz * dist), [dx, dy, dz, dist]);

  useFrame(() => {
    const light = dirLightRef.current;
    if (!light || !shadowFocusRef) return;
    // Snap focus target to shadow-texel grid to prevent edge shimmer while tracking camera
    const texel = (shadowExtent * 2) / Math.max(256, shadowMapSize);
    const sx = Math.round(shadowFocusRef.current.x / texel) * texel;
    const sz = Math.round(shadowFocusRef.current.z / texel) * texel;
    if (Math.abs(dirTarget.position.x - sx) > 0.01 || Math.abs(dirTarget.position.z - sz) > 0.01) {
      dirTarget.position.set(sx, 0, sz);
      dirTarget.updateMatrixWorld();
      light.position.set(sx + dirOffset.x, dirOffset.y, sz + dirOffset.z);
    }
  });

  return (
    <>
      <color attach="background" args={[lighting.background]} />
      {enableHorizonFog && <fog attach="fog" args={[lighting.background, 420, 980]} />}
      <ambientLight color={lighting.ambient.color} intensity={lighting.ambient.intensity} />
      <hemisphereLight
        args={[lighting.hemisphere.sky, lighting.hemisphere.ground, lighting.hemisphere.intensity]}
      />
      <primitive object={dirTarget} />
      <directionalLight
        key={`dir-${shadowMapSize}-${shadowExtent}`}
        ref={dirLightRef}
        target={dirTarget}
        position={keyPos}
        color={lighting.key.color}
        intensity={lighting.key.intensity}
        castShadow
        shadow-mapSize={[shadowMapSize, shadowMapSize]}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-near={4}
        shadow-camera-far={dist * 3.5}
        shadow-bias={-0.0003}
        shadow-normalBias={0.05}
        shadow-radius={2.4}
      />
      {/* Subtle warm earth bounce fill on shadowed rock & canopy undersides */}
      <directionalLight position={fillPos} color={lighting.hemisphere.ground} intensity={0.28} />
    </>
  );
}
