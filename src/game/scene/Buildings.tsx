import { useEffect, useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import * as THREE from 'three';
import { applyRebootSurfaceStyle } from '../../render/outlines';
import { FEEDBACK_COLORS } from '../../style/feedbackColors';
import { getPaletteHex } from '../../style/tokens';
import { sampleWorldHeight } from '../../world/mapTerrain';
import { BUILDING_DEFS } from '../sim/defs';
import type { Building } from '../sim/types';
import { useGame } from '../store';
import { buildHydroFarmScene } from './hydroFarmMesh';
import { ASSETS, boundsOf, buildingUrl, cloneScene, useModel } from './models';

function padGroundY(x: number, z: number, hw: number, hd: number): number {
  return Math.max(
    sampleWorldHeight(x, z),
    sampleWorldHeight(x - hw, z - hd),
    sampleWorldHeight(x + hw, z - hd),
    sampleWorldHeight(x - hw, z + hd),
    sampleWorldHeight(x + hw, z + hd),
  );
}

const DAMAGED_TINT = new THREE.Color(FEEDBACK_COLORS.damagedTint);
const SKIRT_MAT = new THREE.MeshStandardMaterial({ color: FEEDBACK_COLORS.padSkirt, roughness: 0.95 });
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const BEACON_GEO = new THREE.SphereGeometry(0.28, 12, 12);
const BEACON_CYAN = new THREE.Color(getPaletteHex('tech-cyan'));
const BEACON_AMBER = new THREE.Color(getPaletteHex('safety-amber'));
const BEACON_GREEN = new THREE.Color(getPaletteHex('selection-green'));
const BEACON_RUST = new THREE.Color(getPaletteHex('accent-rust'));

/** A building with its construction, damaged and operational looks. */
export function BuildingView({
  b,
  outline,
  onPointerDown,
  onClick,
  onContextMenu,
}: {
  b: Building;
  outline: boolean;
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
    const scene = b.type === 'farm' ? buildHydroFarmScene() : cloneScene(gltf.scene);
    const originals = new Map<THREE.Material, THREE.Color>();
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const mats = (Array.isArray(o.material) ? o.material : [o.material]).map((m: THREE.Material) => {
          const c = m.clone();
          c.clippingPlanes = [clipPlane];
          if ('color' in c && c.color instanceof THREE.Color) originals.set(c, c.color.clone());
          return c;
        });
        o.material = Array.isArray(o.material) ? mats : mats[0];
      }
    });
    const bb = b.type === 'farm' ? new THREE.Box3(new THREE.Vector3(-3.7, 0, -2.7), new THREE.Vector3(3.7, 3.2, 2.7)) : boundsOf(gltf.scene);
    const height = Math.max(2, bb.max.y);
    const skirtW = Math.min(def.padW, Math.max(2.4, (bb.max.x - bb.min.x) * 0.98));
    const skirtD = Math.min(def.padD, Math.max(2.4, (bb.max.z - bb.min.z) * 0.98));
    return { scene, originals, height, skirtW, skirtD };
  }, [b.type, gltf.scene, clipPlane, def.padW, def.padD]);

  const siteModel = useMemo(() => {
    const s = cloneScene(site.scene);
    const bb = boundsOf(site.scene);
    const sx = (def.padW * 0.95) / Math.max(1, bb.max.x - bb.min.x);
    const sz = (def.padD * 0.95) / Math.max(1, bb.max.z - bb.min.z);
    s.scale.set(sx, Math.min(sx, sz, 1.2), sz);
    return s;
  }, [site.scene, def.padW, def.padD]);

  // Outlines are not clipped, so they appear once the building is finished.
  const showOutline = outline && b.state !== 'construction';
  useEffect(
    () =>
      applyRebootSurfaceStyle(model.scene, showOutline, {
        outlineThickness: 0.09,
        shadowMinRadius: 0.4,
      }),
    [model, showOutline],
  );
  useEffect(
    () =>
      applyRebootSurfaceStyle(siteModel, outline, {
        outlineThickness: 0.06,
        shadowMinRadius: 0.4,
      }),
    [siteModel, outline],
  );

  // Created in an effect so StrictMode's remount gets a playing mixer, not a stopped one.
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  useEffect(() => {
    const m = new THREE.AnimationMixer(model.scene);
    for (const clip of gltf.animations) m.clipAction(clip).play();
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
  const hasBeacon =
    b.type === 'hub' ||
    b.type === 'generator' ||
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
      const hoverBoost = hovered.current ? 1.022 : 1;
      const sy = (1 + bounce) * hoverBoost;
      const sxz = (1 - bounce * 0.45) * hoverBoost;
      g.scale.set(sxz, sy, sxz);
    }

    // Live pulsing status beacon
    const bm = beaconMesh.current;
    if (bm && hasBeacon) {
      const online = b.state === 'operational' && (b.powered || def.powerKw < 0);
      bm.visible = b.state !== 'construction';
      const col = !online
        ? BEACON_RUST
        : b.type === 'hub' || b.type === 'comms'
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

    if (b.state === 'operational' && (b.powered || def.powerKw < 0))
      mixerRef.current?.update(dt);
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
      <group ref={bodyRef} position={[b.x, groundY + 0.04, b.z]} rotation={[0, (b.rotDeg * Math.PI) / 180, 0]}>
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
