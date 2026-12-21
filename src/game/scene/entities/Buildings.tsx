import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { SHARED_SILHOUETTE_MAT } from '../../../render/outlines';
import { FEEDBACK_COLORS } from '../../../style/feedbackColors';
import { getPaletteHex, STYLE_TOKENS } from '../../../style/tokens';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import { BUILDING_DEFS } from '../../sim/defs';
import type { Building } from '../../sim/types';
import { useGame } from '../../store';
import { buildFloodlightScene } from '../meshes/floodlightMesh';
import { buildGarageScene } from '../meshes/garageMesh';
import { buildHydroFarmScene } from '../meshes/hydroFarmMesh';
import { ASSETS, boundsOf, buildingUrl, cloneScene, useModel } from '../models';
import { buildingTops } from '../objectiveMarker';
import { PooledLight, type LightHandle } from '../effects/lightPool';
import { mergedGltf, mergedTemplate, setOutlinesVisible } from '../mergedModel';

/** Smooth 0..1 night-light factor: fades in across sunset (16:45..18:45), fades out at dawn (05:30..07:30). */
function nightLightFactor(hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (h >= 18.75 || h <= 5.5) return 1;
  if (h > 16.75 && h < 18.75) {
    const t = (h - 16.75) / 2;
    return t * t * (3 - 2 * t);
  }
  if (h > 5.5 && h < 7.5) {
    const t = 1 - (h - 5.5) / 2;
    return t * t * (3 - 2 * t);
  }
  return 0;
}

let cachedGlowTex: THREE.CanvasTexture | null = null;
function getGlowTexture(): THREE.CanvasTexture | null {
  if (cachedGlowTex) return cachedGlowTex;
  if (typeof document === 'undefined') return null;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  g.addColorStop(0.35, 'rgba(255, 240, 200, 0.52)');
  g.addColorStop(0.7, 'rgba(255, 220, 160, 0.16)');
  g.addColorStop(1, 'rgba(255, 220, 160, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  cachedGlowTex = tex;
  return tex;
}

const GLOW_PLANE_GEO = new THREE.PlaneGeometry(1, 1);
const LIGHT_WARM = new THREE.Color(getPaletteHex('safety-amber')).lerp(
  new THREE.Color(STYLE_TOKENS.lighting.key.color),
  0.52,
);
const LIGHT_CYAN = new THREE.Color(getPaletteHex('tech-cyan')).lerp(
  new THREE.Color(STYLE_TOKENS.lighting.key.color),
  0.35,
);
const LIGHT_GREEN = new THREE.Color(getPaletteHex('selection-green')).lerp(
  new THREE.Color(STYLE_TOKENS.lighting.key.color),
  0.35,
);

function padGroundY(x: number, z: number, hw: number, hd: number): number {
  return Math.max(
    sampleWorldHeight(x, z),
    sampleWorldHeight(x - hw, z - hd),
    sampleWorldHeight(x + hw, z - hd),
    sampleWorldHeight(x - hw, z + hd),
    sampleWorldHeight(x + hw, z + hd),
  );
}

const BODY_SURFACE = { outlineThickness: 0.09, shadowMinRadius: 0.4 };
const SITE_SURFACE = { outlineThickness: 0.06, shadowMinRadius: 0.4 };
/** Stable cache keys and builders for the code-built building models. */
const PROCEDURAL_KEYS = { farm: {}, lamp: {}, garage: {} } as const;
const PROCEDURAL_BUILD = {
  farm: buildHydroFarmScene,
  lamp: buildFloodlightScene,
  garage: buildGarageScene,
} as const;
const DAMAGED_TINT = new THREE.Color(FEEDBACK_COLORS.damagedTint);
const SKIRT_MAT = new THREE.MeshStandardMaterial({ color: FEEDBACK_COLORS.padSkirt, roughness: 0.95 });
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const BEACON_GEO = new THREE.SphereGeometry(0.28, 12, 12);
const BEACON_CYAN = new THREE.Color(getPaletteHex('tech-cyan'));
const BEACON_AMBER = new THREE.Color(getPaletteHex('safety-amber'));
const BEACON_GREEN = new THREE.Color(getPaletteHex('selection-green'));
const BEACON_RUST = new THREE.Color(getPaletteHex('accent-rust'));

/** A building with its construction, damaged, operational and nighttime lit looks. */
export function BuildingView({
  b,
  outline,
  getHour,
  focusRef,
  onPointerDown,
  onClick,
  onContextMenu,
}: {
  b: Building;
  outline: boolean;
  getHour?: () => number;
  focusRef?: React.MutableRefObject<THREE.Vector3>;
  onPointerDown?: (e: ThreeEvent<PointerEvent>) => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
  onContextMenu: (e: ThreeEvent<MouseEvent>) => void;
}) {
  const def = BUILDING_DEFS[b.type];
  const movingThis = useGame((s) => s.placing?.moveId === b.id);
  const gltf = useModel(buildingUrl(def.model));
  const site = useModel(ASSETS.props.construction);
  const quarter = b.rotDeg % 180 !== 0;
  const hw = (quarter ? def.padD : def.padW) / 2;
  const hd = (quarter ? def.padW : def.padD) / 2;
  const groundY = useMemo(() => padGroundY(b.x, b.z, hw, hd), [b.x, b.z, hw, hd]);

  const clipPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), []);
  const model = useMemo(() => {
    // Merged once per building type (same look, a few dozen draw calls instead of hundreds).
    const template =
      b.type === 'farm' || b.type === 'lamp' || b.type === 'garage'
        ? mergedTemplate(PROCEDURAL_KEYS[b.type], PROCEDURAL_BUILD[b.type], [], BODY_SURFACE)
        : mergedGltf(gltf.scene, gltf.animations, BODY_SURFACE);
    const scene = cloneScene(template);
    const originals = new Map<THREE.Material, THREE.Color>();
    const lampLenses: THREE.MeshStandardMaterial[] = [];
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const mats = (Array.isArray(o.material) ? o.material : [o.material]).map((m: THREE.Material) => {
          // Outline shells share one material and are never clipped.
          if (m === SHARED_SILHOUETTE_MAT) return m;
          const c = m.clone();
          c.clippingPlanes = [clipPlane];
          if ('color' in c && c.color instanceof THREE.Color) originals.set(c, c.color.clone());
          if (c instanceof THREE.MeshStandardMaterial && c.name === 'floodlight_lens') lampLenses.push(c);
          return c;
        });
        o.material = Array.isArray(o.material) ? mats : mats[0];
      }
    });
    const bb =
      b.type === 'farm'
        ? new THREE.Box3(new THREE.Vector3(-3.9, 0, -2.9), new THREE.Vector3(3.9, 4.25, 2.9))
        : b.type === 'lamp'
          ? new THREE.Box3(new THREE.Vector3(-1.2, 0, -1.2), new THREE.Vector3(1.2, 6.2, 1.2))
          : boundsOf(gltf.scene);
    const height = Math.max(2, bb.max.y);
    const skirtW = Math.min(def.padW, Math.max(2.2, (bb.max.x - bb.min.x) * 0.98));
    const skirtD = Math.min(def.padD, Math.max(2.2, (bb.max.z - bb.min.z) * 0.98));
    return { scene, originals, lampLenses, height, skirtW, skirtD };
  }, [b.type, gltf.scene, gltf.animations, clipPlane, def.padW, def.padD]);
  useEffect(() => {
    buildingTops.set(b.type, model.height);
  }, [b.type, model.height]);

  const siteModel = useMemo(() => {
    const s = cloneScene(mergedGltf(site.scene, site.animations, SITE_SURFACE));
    const bb = boundsOf(site.scene);
    const sx = (def.padW * 0.95) / Math.max(1, bb.max.x - bb.min.x);
    const sz = (def.padD * 0.95) / Math.max(1, bb.max.z - bb.min.z);
    s.scale.set(sx, Math.min(sx, sz, 1.2), sz);
    return s;
  }, [site.scene, site.animations, def.padW, def.padD]);

  // Outlines are not clipped, so they appear once the building is finished.
  const showOutline = outline && b.state !== 'construction';
  useEffect(() => setOutlinesVisible(model.scene, showOutline), [model, showOutline]);
  useEffect(() => setOutlinesVisible(siteModel, outline), [siteModel, outline]);

  // Created in an effect so StrictMode's remount gets a playing mixer, not a stopped one.
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  useEffect(() => {
    const m = new THREE.AnimationMixer(model.scene);
    // Some models ship tracks for nodes they no longer contain (radar_main, RoofFan): skip those
    // tracks so three.js doesn't warn on every mount (F41).
    for (const clip of gltf.animations) {
      const tracks = clip.tracks.filter((t) => {
        const node = THREE.PropertyBinding.parseTrackName(t.name).nodeName;
        return !node || !!model.scene.getObjectByName(node);
      });
      if (tracks.length === 0) continue;
      const playable = tracks.length === clip.tracks.length ? clip : new THREE.AnimationClip(clip.name, clip.duration, tracks);
      m.clipAction(playable).play();
    }
    mixerRef.current = m;
    return () => {
      mixerRef.current = null;
      m.stopAllAction();
      m.uncacheRoot(model.scene);
    };
  }, [model.scene, gltf.animations]);

  const skirt = useMemo(() => {
    const m = new THREE.Mesh(UNIT_BOX, SKIRT_MAT);
    m.receiveShadow = true;
    m.raycast = () => undefined;
    return m;
  }, []);

  const lastState = useRef<string>('');
  const lastPos = useRef<string>(`${b.x},${b.z},${b.rotDeg}`);
  const popTimer = useRef(1);
  const hovered = useRef(false);
  const hoverAmt = useRef(0);
  const bodyRef = useRef<THREE.Group>(null);
  const beaconMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: BEACON_CYAN,
        emissive: BEACON_CYAN,
        emissiveIntensity: 1.8,
        roughness: 0.3,
      }),
    [],
  );
  const beaconMesh = useRef<THREE.Mesh>(null);
  const nightLightRef = useRef<LightHandle | null>(null);
  const glowMeshRef = useRef<THREE.Mesh | null>(null);
  const glowSpec = useMemo(() => {
    const color =
      b.type === 'farm'
        ? LIGHT_GREEN
        : b.type === 'substation' || b.type === 'comms'
          ? LIGHT_CYAN
          : LIGHT_WARM;
    const maxIntensity =
      b.type === 'lamp' ? 95 : b.type === 'hub' ? 75 : b.type === 'solar' ? 0 : b.type === 'farm' ? 48 : 44;
    const distance = b.type === 'lamp' ? 38 : b.type === 'hub' ? 32 : 22;
    const poolSize =
      b.type === 'lamp'
        ? 24
        : b.type === 'hub'
          ? 22
          : b.type === 'solar'
            ? 0
            : Math.max(def.padW, def.padD) * 1.9 + 5;
    const maxOpacity = b.type === 'lamp' ? 0.56 : b.type === 'hub' ? 0.42 : 0.34;
    return { color, maxIntensity, distance, poolSize, maxOpacity };
  }, [b.type, def.padW, def.padD]);
  const glowMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: getGlowTexture(),
        color: glowSpec.color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [glowSpec.color],
  );
  const hasBeacon =
    b.type === 'hub' ||
    b.type === 'generator' ||
    b.type === 'substation' ||
    b.type === 'water' ||
    b.type === 'farm' ||
    b.type === 'workshop' ||
    b.type === 'comms';

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.05);
    const building = b.state === 'construction';
    clipPlane.constant = building ? groundY + 0.05 + model.height * Math.max(0.02, b.progress) : 1e6;
    siteModel.visible = building;
    const key = `${b.state}`;
    if (key !== lastState.current) {
      if (lastState.current !== '' && b.state === 'operational') popTimer.current = 0;
      lastState.current = key;
      for (const [mat, orig] of model.originals) {
        const c = (mat as THREE.MeshStandardMaterial).color;
        c.copy(orig);
        if (b.state === 'damaged') c.lerp(DAMAGED_TINT, 0.35).multiplyScalar(0.7);
      }
    }

    const posKey = `${b.x},${b.z},${b.rotDeg}`;
    if (posKey !== lastPos.current) {
      lastPos.current = posKey;
      popTimer.current = 0;
    }

    // Elastic pop-in bounce on completion/repair/move + subtle interactive hover scale
    if (popTimer.current < 1) popTimer.current = Math.min(1, popTimer.current + dt * 2.1);
    const g = bodyRef.current;
    if (g) {
      const t = popTimer.current;
      const bounce = t < 1 ? Math.sin(t * Math.PI * 2.5) * Math.exp(-t * 3.8) * 0.14 : 0;
      // Eased, so hovering never snaps the building's size from one frame to the next.
      hoverAmt.current += ((hovered.current ? 1 : 0) - hoverAmt.current) * Math.min(1, dt * 12);
      const hoverBoost = 1 + hoverAmt.current * 0.022;
      const sy = (1 + bounce) * hoverBoost;
      const sxz = (1 - bounce * 0.45) * hoverBoost;
      g.scale.set(sxz, sy, sxz);
    }

    // Live pulsing status beacon
    const online = b.state === 'operational' && !b.switchedOff && (b.powered || def.powerKw <= 0);
    const bm = beaconMesh.current;
    if (bm && hasBeacon) {
      bm.visible = b.state !== 'construction';
      const col = !online
        ? BEACON_RUST
        : b.type === 'hub' || b.type === 'comms' || b.type === 'substation'
          ? BEACON_CYAN
          : b.type === 'farm' || b.type === 'water'
            ? BEACON_GREEN
            : BEACON_AMBER;
      beaconMat.color.copy(col);
      beaconMat.emissive.copy(col);
      const pulse = online
        ? 1.4 + Math.sin(clock.elapsedTime * 3.2) * 0.55
        : Math.sin(clock.elapsedTime * 6) > 0
          ? 2.2
          : 0.25;
      beaconMat.emissiveIntensity = pulse;
      bm.scale.setScalar(online ? 0.9 + Math.sin(clock.elapsedTime * 3.2) * 0.15 : 0.85);
    }

    // Automatic nighttime building & floodlight illumination (turns off immediately during a blackout!)
    const night = getHour ? nightLightFactor(getHour()) : 0;
    const lit = online ? night : 0;
    if (nightLightRef.current) {
      let rangeFade = 1;
      if (focusRef && lit > 0.01) {
        const dx = b.x - focusRef.current.x;
        const dz = b.z - focusRef.current.z;
        const d2 = dx * dx + dz * dz;
        // Smooth distance culling: full WebGL pointLight near camera, fades cleanly past 42..64m
        if (d2 > 64 * 64) rangeFade = 0;
        else if (d2 > 42 * 42) rangeFade = 1 - (Math.sqrt(d2) - 42) / 22;
      }
      nightLightRef.current.intensity = glowSpec.maxIntensity * lit * rangeFade;
    }
    if (glowMeshRef.current) {
      glowMeshRef.current.visible = lit > 0.02 && glowSpec.poolSize > 0;
      glowMat.opacity = glowSpec.maxOpacity * lit;
    }
    if (model.lampLenses.length > 0) {
      const lensIntensity = online ? 0.25 + lit * 3.5 : 0.05;
      for (const lm of model.lampLenses) lm.emissiveIntensity = lensIntensity;
    }

    if (b.state === 'operational' && (b.powered || def.powerKw < 0)) mixerRef.current?.update(dt);
  });

  return (
    <group
      visible={!movingThis}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onContextMenu={onContextMenu}
      onPointerOver={(e) => {
        e.stopPropagation();
        hovered.current = true;
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        hovered.current = false;
        document.body.style.cursor = 'auto';
      }}
    >
      <primitive
        object={skirt}
        position={[b.x, groundY - 0.32, b.z]}
        rotation={[0, (b.rotDeg * Math.PI) / 180, 0]}
        scale={[model.skirtW, 0.72, model.skirtD]}
      />
      {glowSpec.poolSize > 0 && (
        <mesh
          ref={glowMeshRef}
          visible={false}
          geometry={GLOW_PLANE_GEO}
          material={glowMat}
          position={[b.x, groundY + 0.09, b.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[glowSpec.poolSize, glowSpec.poolSize, 1]}
          raycast={() => undefined}
        />
      )}
      {b.state === 'operational' && Boolean(b.codeSource) && (
        <mesh
          position={[b.x, groundY + 0.07, b.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={2}
          raycast={() => undefined}
        >
          <ringGeometry
            args={[
              Math.max(model.skirtW, model.skirtD) * 0.56,
              Math.max(model.skirtW, model.skirtD) * 0.63,
              40,
            ]}
          />
          <meshBasicMaterial
            color={b.lastLiveWrong ? BEACON_RUST : BEACON_GREEN}
            transparent
            opacity={b.lastLiveWrong ? 0.85 : 0.62}
            depthWrite={false}
          />
        </mesh>
      )}
      {glowSpec.maxIntensity > 0 && (
        <PooledLight
          ref={nightLightRef}
          position={[b.x, groundY + Math.min(model.height + 1.2, 6.4), b.z]}
          color={glowSpec.color}
          intensity={0}
          distance={glowSpec.distance}
          decay={1.45}
        />
      )}
      <group
        ref={bodyRef}
        position={[b.x, groundY + 0.04, b.z]}
        rotation={[0, (b.rotDeg * Math.PI) / 180, 0]}
      >
        <primitive object={model.scene} />
        <primitive object={siteModel} />
        {hasBeacon && (
          <mesh
            ref={beaconMesh}
            geometry={BEACON_GEO}
            material={beaconMat}
            position={[0, model.height + 0.55, 0]}
          />
        )}
      </group>
    </group>
  );
}
