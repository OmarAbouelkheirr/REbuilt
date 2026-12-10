import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getPaletteHex, STYLE_TOKENS } from '../style/tokens';

export interface LightingRigProps {
  /** Expanded shadow frustum for large environment showcase scenes */
  shadowExtent?: number;
  /** Shadow map resolution (768..2048) */
  shadowMapSize?: number;
  /** Subtle warm sunlit atmospheric horizon depth for large world maps */
  enableHorizonFog?: boolean;
  /** Optional world-space focus target so directional shadow frustum follows the camera without shimmer */
  shadowFocusRef?: React.MutableRefObject<THREE.Vector3>;
  /** Optional getter returning the current in-game clock hour (0..24) for smooth Day / Sunset / Moonlit Night lighting. */
  getHour?: () => number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Shared REBOOT daylight rig driven strictly by src/style/tokens.json.
 * Uses soft PCF shadows (or sharp texel-snapped frustum tracking in world mode)
 * and subtle warm earth bounce fill to match REBOOT's locked painterly daylight look.
 * When `getHour` is provided, smoothly interpolates Dawn -> Day -> Golden Sunset -> Readable Moonlit Night.
 */
/** Sun-height steps across the dawn/dusk dip (fewer steps, fewer shadow re-aims). */
const SUN_STEPS = 40;
const WORLD_UP = new THREE.Vector3(0, 1, 0);

export function RebootLightingRig({
  shadowExtent = 26,
  shadowMapSize = 2048,
  enableHorizonFog = false,
  shadowFocusRef,
  getHour,
}: LightingRigProps) {
  const { lighting } = STYLE_TOKENS;
  const [dx, dy, dz] = lighting.key.direction;
  const dist = Math.max(48, shadowExtent * 1.65);
  const keyPos: [number, number, number] = [dx * dist, dy * dist, dz * dist];
  const fillPos: [number, number, number] = [-dx * dist * 0.7, dy * dist * 0.45, -dz * dist * 0.7];

  const bgRef = useRef<THREE.Color | null>(null);
  const fogRef = useRef<THREE.Fog | null>(null);
  const ambRef = useRef<THREE.AmbientLight | null>(null);
  const hemiRef = useRef<THREE.HemisphereLight | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const fillLightRef = useRef<THREE.DirectionalLight | null>(null);
  const dirTarget = useMemo(() => new THREE.Object3D(), []);
  const dirOffset = useMemo(() => new THREE.Vector3(dx * dist, dy * dist, dz * dist), [dx, dy, dz, dist]);
  const snap = useMemo(
    () => ({
      offset: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      center: new THREE.Vector3(),
      lastElev: -1,
    }),
    [],
  );

  // Pre-allocated token-derived palette colors for zero-GC frame updates
  const cycleColors = useMemo(() => {
    const dayBg = new THREE.Color(lighting.background);
    const dayKey = new THREE.Color(lighting.key.color);
    const dayAmb = new THREE.Color(lighting.ambient.color);
    const daySky = new THREE.Color(lighting.hemisphere.sky);
    const dayGround = new THREE.Color(lighting.hemisphere.ground);

    const amber = new THREE.Color(getPaletteHex('safety-amber'));
    const slate = new THREE.Color(getPaletteHex('steel-slate'));
    const dark = new THREE.Color(getPaletteHex('steel-dark'));

    const duskBg = dayBg.clone().lerp(amber, 0.36);
    const duskKey = dayKey.clone().lerp(amber, 0.58);
    const duskAmb = dayAmb.clone().lerp(amber, 0.28);
    const duskSky = daySky.clone().lerp(amber, 0.42);

    const nightBg = dark.clone().lerp(slate, 0.35);
    const nightKey = slate.clone().lerp(daySky, 0.45);
    const nightAmb = dark.clone().lerp(slate, 0.65);
    const nightSky = slate.clone().lerp(dark, 0.35);
    const nightGround = dark.clone().lerp(dayGround, 0.22);

    return {
      dayBg,
      dayKey,
      dayAmb,
      daySky,
      dayGround,
      duskBg,
      duskKey,
      duskAmb,
      duskSky,
      nightBg,
      nightKey,
      nightAmb,
      nightSky,
      nightGround,
      tmp: new THREE.Color(),
    };
  }, [lighting]);

  useFrame(() => {
    const light = dirLightRef.current;

    // 1. Dynamic Day / Sunset / Moonlit Night cycle (game mode only)
    let elevScale = 1;
    if (getHour) {
      const h = ((getHour() % 24) + 24) % 24;
      // 1 during full daylight (08:00..16:30), 0 during full night (19:30..05:00)
      const dawnUp = smoothstep(5.0, 8.0, h);
      const duskDown = 1 - smoothstep(16.5, 19.5, h);
      const dayFactor = dawnUp * duskDown;
      const nightFactor = 1 - dayFactor;
      // Warm golden-hour peak around 06:15 (dawn) and 18:00 (sunset)
      const dawnWarm = Math.sin(smoothstep(5.0, 8.0, h) * Math.PI);
      const duskWarm = Math.sin(smoothstep(16.5, 19.5, h) * Math.PI);
      const warmFactor = Math.max(dawnWarm, duskWarm);

      // Sun height moves in coarse steps: re-aiming the shadow map every frame makes every
      // shadow edge crawl while the hour changes (dawn, dusk, the opening film).
      elevScale = Math.round((1 - warmFactor * 0.32) * SUN_STEPS) / SUN_STEPS;

      const c = cycleColors;
      if (bgRef.current) {
        c.tmp
          .copy(c.nightBg)
          .lerp(c.dayBg, dayFactor)
          .lerp(c.duskBg, warmFactor * 0.55);
        bgRef.current.copy(c.tmp);
        if (fogRef.current) fogRef.current.color.copy(c.tmp);
      }
      if (light) {
        light.color
          .copy(c.nightKey)
          .lerp(c.dayKey, dayFactor)
          .lerp(c.duskKey, warmFactor * 0.65);
        light.intensity = lighting.key.intensity * (0.58 + 0.42 * dayFactor) * (1 - warmFactor * 0.1);
      }
      if (ambRef.current) {
        ambRef.current.color
          .copy(c.nightAmb)
          .lerp(c.dayAmb, dayFactor)
          .lerp(c.duskAmb, warmFactor * 0.4);
        ambRef.current.intensity = lighting.ambient.intensity * (0.68 + 0.32 * dayFactor);
      }
      if (hemiRef.current) {
        hemiRef.current.color
          .copy(c.nightSky)
          .lerp(c.daySky, dayFactor)
          .lerp(c.duskSky, warmFactor * 0.5);
        hemiRef.current.groundColor.copy(c.nightGround).lerp(c.dayGround, dayFactor);
        hemiRef.current.intensity = lighting.hemisphere.intensity * (0.62 + 0.38 * dayFactor);
      }
      if (fillLightRef.current) {
        fillLightRef.current.color.copy(c.dayGround).lerp(c.nightSky, nightFactor * 0.75);
        fillLightRef.current.intensity = 0.28 * (0.62 + 0.38 * dayFactor);
      }
    }

    // 2. Shadow frustum follows the focus, snapped to whole shadow-map texels in the light's own
    //    view space so shadow edges stay still while the camera or hero moves.
    if (!light || !shadowFocusRef) return;
    const texel = (shadowExtent * 2) / Math.max(256, shadowMapSize);
    const off = snap.offset.set(dirOffset.x, dirOffset.y * elevScale, dirOffset.z);
    const fwd = snap.fwd.copy(off).negate().normalize();
    const right = snap.right.crossVectors(fwd, WORLD_UP).normalize();
    const up = snap.up.crossVectors(right, fwd);
    const f = shadowFocusRef.current;
    const r = Math.round(f.dot(right) / texel) * texel;
    const u = Math.round(f.dot(up) / texel) * texel;
    const d = f.dot(fwd);
    const center = snap.center.copy(right).multiplyScalar(r).addScaledVector(up, u).addScaledVector(fwd, d);
    if (dirTarget.position.distanceToSquared(center) > 1e-6 || Math.abs(snap.lastElev - elevScale) > 1e-6) {
      snap.lastElev = elevScale;
      dirTarget.position.copy(center);
      dirTarget.updateMatrixWorld();
      light.position.copy(center).add(off);
    }
  });

  return (
    <>
      <color ref={bgRef} attach="background" args={[lighting.background]} />
      {enableHorizonFog && <fog ref={fogRef} attach="fog" args={[lighting.background, 420, 980]} />}
      <ambientLight ref={ambRef} color={lighting.ambient.color} intensity={lighting.ambient.intensity} />
      <hemisphereLight
        ref={hemiRef}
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
      <directionalLight
        ref={fillLightRef}
        position={fillPos}
        color={lighting.hemisphere.ground}
        intensity={0.28}
      />
    </>
  );
}
