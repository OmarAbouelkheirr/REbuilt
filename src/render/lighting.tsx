import { STYLE_TOKENS } from '../style/tokens';

export interface LightingRigProps {
  /** Expanded shadow frustum for large environment showcase scenes */
  shadowExtent?: number;
  /** Higher shadow map resolution (4096) for full 560m world map crispness */
  shadowMapSize?: number;
  /** Subtle warm sunlit atmospheric horizon depth for large world maps */
  enableHorizonFog?: boolean;
}

/**
 * Shared REBOOT daylight rig driven strictly by src/style/tokens.json.
 * Uses soft PCF shadows, normal bias (prevents acne on faceted rocks/cliffs),
 * and subtle warm earth bounce fill to match REBOOT's locked painterly daylight look.
 */
export function RebootLightingRig({
  shadowExtent = 26,
  shadowMapSize = 2048,
  enableHorizonFog = false,
}: LightingRigProps) {
  const { lighting } = STYLE_TOKENS;
  const [dx, dy, dz] = lighting.key.direction;
  const dist = Math.max(36, shadowExtent * 1.45);
  const keyPos: [number, number, number] = [dx * dist, dy * dist, dz * dist];
  const fillPos: [number, number, number] = [-dx * dist * 0.7, dy * dist * 0.45, -dz * dist * 0.7];

  return (
    <>
      <color attach="background" args={[lighting.background]} />
      {enableHorizonFog && <fog attach="fog" args={[lighting.background, 420, 980]} />}
      <ambientLight color={lighting.ambient.color} intensity={lighting.ambient.intensity} />
      <hemisphereLight
        args={[lighting.hemisphere.sky, lighting.hemisphere.ground, lighting.hemisphere.intensity]}
      />
      <directionalLight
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
        shadow-radius={2.8}
      />
      {/* Subtle warm earth bounce fill on shadowed rock & canopy undersides */}
      <directionalLight position={fillPos} color={lighting.hemisphere.ground} intensity={0.28} />
    </>
  );
}
